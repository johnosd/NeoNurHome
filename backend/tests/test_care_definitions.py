"""Regras puras do catálogo (010): a fixture compartilhada com a tela, mais comparação e resumo."""

import json
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from app.care.definitions import (
    DefinitionError,
    definition_view,
    name_key,
    parse_definition,
    same_content,
    summarize,
)

FIXTURE = Path(__file__).parent / "fixtures" / "care_definition_cases_010.json"
CASES = json.loads(FIXTURE.read_text("utf-8"))


def expand(value: Any) -> Any:
    """Geradores descritos em `_macros` da fixture (iguais aos da tela)."""
    if isinstance(value, dict):
        return {k: expand(v) for k, v in value.items()}
    if isinstance(value, list):
        return [expand(v) for v in value]
    if isinstance(value, str) and value.startswith("@"):
        kind, _, rest = value[1:].partition(":")
        if kind == "repeat":
            char, _, count = rest.partition(":")
            return char * int(count)
        if kind == "fields":
            return [
                {"key": f"k{i}", "label": "Campo", "type": "nada" if i == 0 else "text"}
                for i in range(int(rest))
            ]
        if kind == "options":
            return [f"Opção {i}" for i in range(1, int(rest) + 1)]
    return value


@pytest.mark.parametrize(("raw", "expected"), CASES["nameKey"])
def test_name_key(raw, expected):
    assert name_key(raw) == expected


@pytest.mark.parametrize("case", CASES["valid"], ids=lambda c: c["name"])
def test_definicoes_validas(case):
    assert definition_view(parse_definition(expand(case["input"]))) == case["expected"]


@pytest.mark.parametrize("case", CASES["invalid"], ids=lambda c: c["name"])
def test_definicoes_invalidas(case):
    with pytest.raises(DefinitionError) as info:
        parse_definition(expand(case["input"]))
    assert {"field": info.value.field, "reason": info.value.reason} == case["error"]


def field(key: str, label: str, **extra: Any) -> dict[str, Any]:
    return {"key": key, "label": label, "type": "integer", **extra}


def test_mesmo_conteudo_compara_numeros_por_valor():
    dec = {"type": "decimal"}
    a = parse_definition({"name": "X", "fields": [field("a", "A", min=35, max="36,90", **dec)]})
    b = parse_definition({"name": " X ", "fields": [field("a", "A", min="35.0", max=36.9, **dec)]})
    assert a.fields[0].min == Decimal("35")
    assert same_content(a, b)
    c = parse_definition({"name": "X", "fields": [field("a", "A", min=35, max=37, **dec)]})
    assert not same_content(a, c)
    d = parse_definition({"name": "X", "description": "nova", "fields": [field("a", "A")]})
    assert not same_content(parse_definition({"name": "X", "fields": [field("a", "A")]}), d)


def test_resumo_por_chave_sem_contar_a_posicao():
    before = parse_definition(
        {
            "name": "Sinais",
            "fields": [field("t", "Temperatura"), field("s", "Saturação"), field("x", "Velho")],
        }
    )
    after = parse_definition(
        {
            "name": "Sinais vitais",
            "description": "nova",
            "fields": [
                field("s", "Saturação", min=92),
                field("n", "Novo"),
                field("t", "Temperatura"),
            ],
        }
    )
    assert summarize(before, after) == {
        "added": ["Novo"],
        "removed": ["Velho"],
        "changed": ["Saturação"],
        "reordered": True,
        "renamed": True,
        "description": True,
    }


def test_resumo_renomear_campo_mantem_identidade():
    before = parse_definition({"name": "X", "fields": [field("a", "Antes"), field("b", "B")]})
    after = parse_definition({"name": "X", "fields": [field("a", "Depois"), field("b", "B")]})
    summary = summarize(before, after)
    assert summary["changed"] == ["Depois"] and summary["added"] == summary["removed"] == []
    assert summary["reordered"] is False and summary["renamed"] is False
