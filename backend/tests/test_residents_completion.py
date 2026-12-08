"""Percentual de preenchimento (008): casos compartilhados com o espelho da tela.

Os mesmos casos de `fixtures/completion_cases_008.json` rodam no Vitest contra
`frontend/src/features/residents/completion.ts` (residents-completion.test.ts).
"""

import json
from pathlib import Path

import pytest

from app.residents.catalog import ITEMS
from app.residents.completion import COUNTED, ESSENTIALS, TOTAL, completion, summary

CASES = json.loads(
    (Path(__file__).parent / "fixtures" / "completion_cases_008.json").read_text(encoding="utf-8")
)
TOTALS = {"personal": 7, "health": 7, "contacts": 3, "admission": 8, "files": 0}


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_casos_compartilhados(case):
    got = completion(case["data"], has_photo=case["hasPhoto"], hidden=frozenset(case["hidden"]))
    expected = case["expected"]
    assert got["percent"] == expected["percent"]
    assert got["incomplete"] == expected["incomplete"]
    assert got["missing"] == expected["missing"]
    assert got["missingHidden"] == expected["missingHidden"]
    for section, (filled, hidden_filled) in expected["sections"].items():
        assert got["sections"][section] == {
            "filled": filled,
            "total": TOTALS[section],
            "hiddenFilled": hidden_filled,
        }
    assert summary(case["data"], has_photo=case["hasPhoto"]) == {
        "percent": expected["percent"],
        "incomplete": expected["incomplete"],
    }


def test_os_25_itens_existem_no_catalogo_e_o_resto_e_opcional():
    counted = [item for items in COUNTED.values() for item in items]
    assert TOTAL == len(counted) == len(set(counted)) == 25
    assert set(counted) <= set(ITEMS)
    for section, items in COUNTED.items():
        assert all(ITEMS[item][0] == section for item in items)
    assert set(ESSENTIALS) - {"contact"} <= set(counted)


def test_a_saida_nunca_traz_valores():
    data = {"name": "Maria", "cpf": "52998224725", "paymentDay": 10}
    text = json.dumps(completion(data, has_photo=False, hidden=frozenset({"cpf", "paymentDay"})))
    assert "52998224725" not in text and "Maria" not in text
