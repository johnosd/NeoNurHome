"""020: o esquema da avaliação no frontend espelha o do backend (chaves, tipos e opções)."""

import json
from pathlib import Path

from app.residents import assessment_schema as schema

TS = (
    Path(__file__).resolve().parents[2] / "frontend/src/features/residents/assessment/schema.ts"
).read_text("utf-8")


def _field(spec: schema.Field) -> dict:
    out: dict = {"key": spec.key, "label": spec.label, "type": spec.type}
    if spec.options:
        out["options"] = list(spec.options)
    if spec.when:
        out["when"] = [spec.when[0], list(spec.when[1])]
    if spec.columns:
        out["columns"] = [[key, label, list(options)] for key, label, options in spec.columns]
    return out


def test_esquema_igual():
    found = json.loads(TS.split("/* schema:begin */")[1].split("/* schema:end */")[0])
    expected = {
        key: {"title": title, "fields": [_field(f) for f in fields]}
        for key, (title, fields) in schema.SECTIONS.items()
    }
    for spec in (schema.MEDICATIONS, schema.NOTES):
        expected[spec.key] = {"title": spec.label, "fields": [_field(spec)]}
    assert found == expected
