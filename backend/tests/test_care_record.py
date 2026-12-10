"""Regras do registro (012): roda `fixtures/record_cases_012.json` em `app.care.record`.

O mesmo arquivo roda na tela (`frontend/tests/unit/care-record.test.ts`): os dois lados precisam
dar o mesmo resultado (logic/record.md).
"""

import json
from pathlib import Path
from typing import Any

import pytest

from app.care.definitions import parse_definition
from app.care.record import (
    FREE_ACTIVITY,
    RecordError,
    alerts,
    changes,
    parse_reason,
    parse_skip,
    parse_title,
    parse_values,
)

CASES = json.loads(
    (Path(__file__).parent / "fixtures" / "record_cases_012.json").read_text("utf-8")
)
FIELDS = [{k: v for k, v in f.items() if v is not None} for f in CASES["fields"]]
DEFINITION = parse_definition({"name": "Caso de teste", "fields": FIELDS})


def expand(value: Any) -> Any:
    if isinstance(value, str) and value.startswith("@repeat:"):
        _, char, count = value.split(":")
        return char * int(count)
    if isinstance(value, dict):
        return {k: expand(v) for k, v in value.items()}
    if isinstance(value, list):
        return [expand(v) for v in value]
    return value


@pytest.mark.parametrize("case", CASES["values"], ids=lambda c: c["name"])
def test_valores(case):
    raw = expand(case["input"])
    if "error" in case:
        with pytest.raises(RecordError) as caught:
            parse_values(DEFINITION, raw)
        assert {"field": caught.value.field, "reason": caught.value.reason} == case["error"]
        return
    values = parse_values(DEFINITION, raw)
    assert list(values) == [f["key"] for f in CASES["fields"]]  # todos, na ordem do modelo
    if "expect" in case:
        assert values == case["expect"]
    if "expect_key" in case:
        key, expected = case["expect_key"]
        assert values[key] == expected
    if "alerts" in case:
        assert alerts(DEFINITION, values) == case["alerts"]


@pytest.mark.parametrize("case", CASES["free"], ids=lambda c: c["name"])
def test_atividade_livre(case):
    values = parse_values(FREE_ACTIVITY, case["input"])
    assert values == case["expect"]
    assert alerts(FREE_ACTIVITY, values) == case["alerts"]


@pytest.mark.parametrize("case", CASES["skip"], ids=lambda c: json.dumps(c["input"])[:40])
def test_nao_realizado(case):
    raw = expand(case["input"])
    if "error" in case:
        with pytest.raises(RecordError) as caught:
            parse_skip(raw)
        assert {"field": caught.value.field, "reason": caught.value.reason} == case["error"]
        return
    assert list(parse_skip(raw)) == case["expect"]


def test_motivo_e_titulo():
    assert parse_reason("  Consulta   remarcada ") == "Consulta remarcada"
    assert parse_title(" Acompanhar  ao médico") == "Acompanhar ao médico"
    for raw, reason in ((None, "required"), ("  ", "required"), ("x" * 201, "too-long")):
        with pytest.raises(RecordError) as caught:
            parse_reason(raw)
        assert (caught.value.field, caught.value.reason) == ("reason", reason)
    with pytest.raises(RecordError) as caught:
        parse_title("x" * 101)
    assert (caught.value.field, caught.value.reason) == ("title", "too-long")


def test_mudancas_da_correcao_so_o_que_mudou_na_ordem():
    before = parse_values(DEFINITION, {"temperature": "38.2", "heartRate": 70, "obs": "a"})
    after = parse_values(DEFINITION, {"temperature": "36.2", "heartRate": 70, "obs": "b"})
    assert changes(DEFINITION, before, after) == [
        {"key": "temperature", "label": "Temperatura", "before": "38.2", "after": "36.2"},
        {"key": "obs", "label": "Observação curta", "before": "a", "after": "b"},
    ]
