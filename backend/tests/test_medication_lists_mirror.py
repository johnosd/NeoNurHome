"""Espelho das listas da medicação (017, T028): `FORMS`/`ROUTES` do servidor e as chaves dos rótulos
em `frontend/src/features/medication/labels.ts`."""

import re
from pathlib import Path

from app.medication.models import FORMS, ROUTES

LABELS = Path(__file__).resolve().parents[2] / "frontend/src/features/medication/labels.ts"


def _keys(block: str) -> list[str]:
    source = LABELS.read_text("utf-8")
    match = re.search(rf"export const {block}[^=]*= \{{(.*?)\}};", source, re.S)
    assert match, block
    return re.findall(r"^\s*([a-z_]+):", match.group(1), re.M)


def test_formas_iguais_nos_dois_lados():
    assert _keys("FORM_LABELS") == list(FORMS)


def test_vias_iguais_nos_dois_lados():
    assert _keys("ROUTE_LABELS") == list(ROUTES)
