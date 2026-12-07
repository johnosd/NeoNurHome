"""O catálogo do frontend espelha o do backend (006): chaves, rótulos, seções e opções."""

import re
from pathlib import Path

from app.residents.catalog import ADDRESS_FIELDS, ITEMS, OPTIONS, SECTIONS

TS = (Path(__file__).resolve().parents[2] / "frontend/src/features/residents/catalog.ts").read_text(
    "utf-8"
)


def block(name: str) -> str:
    match = re.search(
        rf"export const {name}[^=]*=\s*(\{{.*?\n\}});|export const {name}[^=]*=\s*(\[.*?\n\]);",
        TS,
        re.S,
    )
    assert match, name
    return match.group(1) or match.group(2)


def test_itens_e_rotulos_iguais():
    found = dict(
        (key, (section, label))
        for key, section, label in re.findall(
            r"^\s*(\w+): \['(\w+)', '([^']+)'\],", block("ITEMS"), re.M
        )
    )
    assert found == ITEMS


def test_secoes_iguais():
    found = re.findall(r"\['(\w+)', '([^']+)', '([^']+)'\]", block("SECTIONS"))
    assert tuple(found) == SECTIONS


def test_opcoes_iguais():
    text = block("OPTIONS")
    found = {}
    for key, body in re.findall(r"^\s*(\w+): \[(.*?)\],", text, re.M | re.S):
        found[key] = tuple(re.findall(r"'([^']+)'", body))
    assert found == OPTIONS


def test_campos_de_endereco_iguais():
    found = tuple(re.findall(r"\['(\w+)', '[^']+'\]", block("ADDRESS_FIELDS")))
    assert found == ADDRESS_FIELDS
