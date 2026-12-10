"""Regras puras do registro de atendimento (012): valores do formulário e alertas de faixa.

Sem FastAPI e sem banco. Regras em .sdd/specs/012-rotina-cuidados/logic/record.md; o espelho da
tela é `frontend/src/features/care/routine/record.ts` (mantenha os dois em sincronia). Os dois
lados rodam `backend/tests/fixtures/record_cases_012.json`.
"""

import re
from collections.abc import Mapping
from decimal import Decimal, InvalidOperation
from typing import Any

from app.care.definitions import clean
from app.care.models import Definition, FieldDef
from app.care.task_models import SKIP_REASONS

TEXT_MAX = 200
TEXTAREA_MAX = 2000
NOTE_MAX = 500  # observação do Não realizado
REASON_MAX = 200  # motivo do cancelamento de pontual e da pausa geral
TITLE_MAX = 100  # título da Atividade livre
INT_LIMIT = 99_999_999

_INT_TEXT = re.compile(r"-?\d{1,8}")
_DEC_TEXT = re.compile(r"-?\d{1,8}(?:[.,]\d{1,2})?")
_TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d")

# Formulário fixo da Atividade livre (D-015): uma observação opcional, sem alertas.
FREE_ACTIVITY = Definition(
    name="Atividade livre",
    name_key="atividade livre",
    description=None,
    fields=(FieldDef(key="note", label="Observação", type="textarea"),),
)


class RecordError(ValueError):
    """`field` é `values.<key>` (ou `note`/`reason` no não realizado); `reason`, o código."""

    def __init__(self, field: str, reason: str) -> None:
        super().__init__(f"{field}: {reason}")
        self.field = field
        self.reason = reason


def _empty(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return value.strip() == ""
    return isinstance(value, list) and not value


def canonical_decimal(value: Decimal) -> str:
    """Ponto decimal, sem zeros à direita na fração, sem expoente: 36.90 -> "36.9"."""
    text = format(value, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def _integer(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if abs(value) <= INT_LIMIT else None
    if isinstance(value, float):
        return int(value) if value.is_integer() and abs(value) <= INT_LIMIT else None
    if isinstance(value, str) and _INT_TEXT.fullmatch(value.strip()):
        return int(value.strip())
    return None


def _decimal(value: Any) -> str | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        try:
            number = Decimal(str(value))
        except InvalidOperation:
            return None
        if number != number.quantize(Decimal("0.01")) or abs(number) > INT_LIMIT:
            return None
        return canonical_decimal(number)
    if isinstance(value, str) and _DEC_TEXT.fullmatch(value.strip()):
        return canonical_decimal(Decimal(value.strip().replace(",", ".")))
    return None


def _value(field: FieldDef, value: Any) -> Any:
    """Normaliza um valor não vazio; `None` = inválido."""
    kind = field.type
    if kind == "integer":
        return _integer(value)
    if kind == "decimal":
        return _decimal(value)
    if kind == "text":
        if not isinstance(value, str):
            return None
        text = clean(value)
        return text if len(text) <= TEXT_MAX else None
    if kind == "textarea":
        if not isinstance(value, str):
            return None
        text = value.strip()
        return text if len(text) <= TEXTAREA_MAX else None
    if kind == "yesno":
        return value if isinstance(value, bool) else None
    if kind == "single":
        return value if isinstance(value, str) and value in field.options else None
    if kind == "multiple":
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            return None
        if len(set(value)) != len(value) or any(v not in field.options for v in value):
            return None
        return [o for o in field.options if o in value]
    if kind == "time":
        return value if isinstance(value, str) and _TIME.fullmatch(value) else None
    return None


def parse_values(definition: Definition, raw: Any) -> dict[str, Any]:
    """Valida e normaliza os valores (ordem dos campos do modelo). Ausente/vazio = None.
    Levanta `RecordError` no primeiro campo inválido, na ordem dos campos."""
    if not isinstance(raw, Mapping):
        raise RecordError("values", "invalid")
    result: dict[str, Any] = {}
    for field in definition.fields:
        value = raw.get(field.key)
        if _empty(value):
            if field.required:
                raise RecordError(f"values.{field.key}", "required")
            result[field.key] = None
            continue
        normalized = _value(field, value)
        if normalized is None:
            raise RecordError(f"values.{field.key}", "invalid")
        result[field.key] = normalized
    return result


def alerts(definition: Definition, values: Mapping[str, Any]) -> dict[str, str]:
    """Campos numéricos fora da faixa: `low` (< min) ou `high` (> max). Limite não alerta."""
    found: dict[str, str] = {}
    for field in definition.fields:
        if field.type not in ("integer", "decimal"):
            continue
        value = values.get(field.key)
        if value is None:
            continue
        number = Decimal(str(value))
        if field.min is not None and number < field.min:
            found[field.key] = "low"
        elif field.max is not None and number > field.max:
            found[field.key] = "high"
    return found


def _reason_text(raw: Any, field: str, limit: int, *, required: bool) -> str | None:
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        if required:
            raise RecordError(field, "required")
        return None
    if not isinstance(raw, str):
        raise RecordError(field, "invalid")
    text = clean(raw)
    if len(text) > limit:
        raise RecordError(field, "too-long")
    return text


def parse_skip(raw: Mapping[str, Any]) -> tuple[str, str | None]:
    """Motivo da lista e observação (espaços reduzidos); "other" exige observação."""
    reason = raw.get("reason")
    if reason not in SKIP_REASONS:
        raise RecordError("reason", "invalid")
    note = _reason_text(raw.get("note"), "note", NOTE_MAX, required=reason == "other")
    return reason, note


def parse_reason(raw: Any) -> str:
    """Motivo obrigatório de 1 a 200 caracteres (cancelar pontual, pausa geral)."""
    text = _reason_text(raw, "reason", REASON_MAX, required=True)
    assert text is not None
    return text


def parse_title(raw: Any) -> str:
    """Título da Atividade livre: 1 a 100 caracteres, espaços reduzidos."""
    text = _reason_text(raw, "title", TITLE_MAX, required=True)
    assert text is not None
    return text


def changes(
    definition: Definition, before: Mapping[str, Any], after: Mapping[str, Any]
) -> list[dict[str, Any]]:
    """Diferenças de uma correção, na ordem dos campos (visão `corrections[].changes`)."""
    return [
        {
            "key": f.key,
            "label": f.label,
            "before": before.get(f.key),
            "after": after.get(f.key),
        }
        for f in definition.fields
        if before.get(f.key) != after.get(f.key)
    ]
