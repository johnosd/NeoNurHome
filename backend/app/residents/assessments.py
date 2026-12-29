"""Avaliação de enfermagem do residente (feature 020, US3): modelos e porta de persistência.

Esquema dos campos (grupos e opções do papel de admissão) em `assessment_schema.py` e em
.sdd/specs/020-complementos-registro/logic/avaliacao.md.

Regras que o executor erra sem saber:

* o TIPO não é gravado: "Admissão" é a de menor (`assessed_on`, `created_at`, `id`) do residente,
  as demais são "Reavaliação" (uma admissão transcrita depois com data antiga vira a Admissão);
* a correção grava uma versão nova (só de anexar) com versão otimista e `requestId`;
* as medidas (peso, altura, PA, FC, FR, pulso, temperatura) vão também para
  `nursing_assessment_measures`, lidas pela visão `resident_measurement_series` (FR-020, D-008);
* o evento vai para `resident_history` com `changes = {"nursingAssessment": {...}}`, para a
  projeção da 006 mascará-lo como `"hidden"` quando o item estiver oculto para o perfil.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any, Protocol
from zoneinfo import ZoneInfo

from app.residents import assessment_schema as schema
from app.residents.models import HistoryEvent

# Fuso da casa, para "hoje" e para o instante das medidas (mesmo valor de `care/schedule.py`;
# residentes não importam cuidados, Constitution II).
HOUSE_TZ = ZoneInfo("America/Sao_Paulo")

ITEM = "nursingAssessment"  # item de visibilidade em "Perfis de acesso" (seção Saúde, FR-015)


@dataclass(frozen=True, slots=True)
class Measure:
    """Uma medida numérica da avaliação, já com o código da variável (logic/avaliacao.md §3)."""

    variable_code: str  # "peso", "altura", "pressao_sistolica", ...
    value: str  # decimal canônico ("72.5")
    unit: str


@dataclass(frozen=True, slots=True)
class AssessmentVersion:
    assessment_id: str
    version: int  # começa em 1
    assessed_on: date
    data: Mapping[str, Any]  # já validado e normalizado por `parse_assessment`
    measures: tuple[Measure, ...]
    actor_id: str
    actor_name: str
    actor_registration: str | None  # cópia do rótulo "COREN 123456 MG" no momento (FR-009)
    recorded_at: datetime
    request_id: str | None


@dataclass(frozen=True, slots=True)
class AssessmentRecord:
    id: str
    resident_id: str
    current: AssessmentVersion  # a versão vigente
    created_at: datetime
    created_by_name: str


@dataclass(frozen=True, slots=True)
class NewAssessment:
    resident_id: str
    assessed_on: date
    data: Mapping[str, Any]
    measures: tuple[Measure, ...]
    actor_id: str
    actor_name: str
    actor_registration: str | None
    recorded_at: datetime
    request_id: str


class AssessmentNotFound(LookupError):
    pass


class AssessmentConflict(Exception):
    """Versão otimista diferente."""

    def __init__(self, current: AssessmentRecord) -> None:
        super().__init__("assessment-changed")
        self.current = current


class InvalidAssessment(ValueError):
    """`field` no formato do corpo ("assessedOn", "vitals.weight", "medications.0.name")."""

    def __init__(self, field: str, reason: str = "invalid") -> None:
        super().__init__(field)
        self.field = field
        self.reason = reason


def parse_assessment(raw: Any, *, today: date) -> tuple[date, dict[str, Any], tuple[Measure, ...]]:
    """`(assessedOn, data, medidas)` do corpo. Data obrigatória e nunca futura (FR-016); todo o
    resto opcional; chave desconhecida recusada (logic/avaliacao.md §2)."""
    if not isinstance(raw, Mapping):
        raise InvalidAssessment("body")
    assessed_on = _date(raw.get("assessedOn"), "assessedOn", today, required=True)
    assert assessed_on is not None
    source = raw.get("data", {})
    if not isinstance(source, Mapping):
        raise InvalidAssessment("data")
    data: dict[str, Any] = {}
    for key, value in source.items():
        if key in schema.SECTIONS:
            found = _section(key, value, today)
        elif key == schema.MEDICATIONS.key:
            found = _list(schema.MEDICATIONS, value, key, required="name")
        elif key == schema.NOTES.key:
            found = _words(value, key, schema.AREA_MAX)
        else:
            raise InvalidAssessment(str(key))
        if found:
            data[key] = found
    vitals = data.get("vitals", {})
    if ("systolic" in vitals) != ("diastolic" in vitals):
        missing = "diastolic" if "systolic" in vitals else "systolic"
        raise InvalidAssessment(f"vitals.{missing}", "paired")
    measures = tuple(
        Measure(code, vitals[key], unit)
        for key, (code, unit, *_limits) in schema.MEASURES.items()
        if key in vitals
    )
    order = [*schema.SECTIONS, schema.MEDICATIONS.key, schema.NOTES.key]
    return assessed_on, {key: data[key] for key in order if key in data}, measures


def _date(value: Any, field: str, today: date, *, required: bool = False) -> date | None:
    if value is None or value == "":
        if required:
            raise InvalidAssessment(field, "required")
        return None
    if not isinstance(value, str) or len(value) != 10:
        raise InvalidAssessment(field)
    try:
        found = date.fromisoformat(value)
    except ValueError:
        raise InvalidAssessment(field) from None
    if found > today:
        raise InvalidAssessment(field, "future")
    if found.year < 1900:
        raise InvalidAssessment(field)
    return found


def _words(value: Any, field: str, limit: int) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        raise InvalidAssessment(field)
    text = value.strip()
    if len(text) > limit:
        raise InvalidAssessment(field, "too-long")
    return text


def _number(key: str, value: Any, field: str) -> str | None:
    if value is None or value == "":
        return None
    _code, _unit, low, high, places = schema.MEASURES[key]
    if isinstance(value, bool) or not isinstance(value, int | float | str):
        raise InvalidAssessment(field)
    try:
        number = Decimal(str(value).strip())
    except InvalidOperation:
        raise InvalidAssessment(field) from None
    if not number.is_finite() or not Decimal(low) <= number <= Decimal(high):
        raise InvalidAssessment(field, "out-of-range")
    if number != number.quantize(Decimal(1).scaleb(-places)):
        raise InvalidAssessment(field)
    return format(number.normalize(), "f")


def _choices(value: Any, options: tuple[str, ...], field: str) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, list) or any(item not in options for item in value):
        raise InvalidAssessment(field)
    return [option for option in options if option in value]


def _list(spec: schema.Field, value: Any, path: str, *, required: str = "") -> list[dict]:
    if value is None:
        return []
    if not isinstance(value, list) or len(value) > schema.LIST_MAX:
        raise InvalidAssessment(path)
    columns = {key: options for key, _label, options in spec.columns}
    items: list[dict[str, str]] = []
    for index, row in enumerate(value):
        if not isinstance(row, Mapping) or set(row) - set(columns):
            raise InvalidAssessment(f"{path}.{index}")
        item: dict[str, str] = {}
        for key, options in columns.items():
            is_note = spec is schema.MEDICATIONS and key == "notes"
            limit = schema.NOTE_CELL_MAX if is_note else schema.CELL_MAX
            text = _words(row.get(key), f"{path}.{index}.{key}", limit)
            if text and options and text not in options:
                raise InvalidAssessment(f"{path}.{index}.{key}")
            if text:
                item[key] = text
        if not item:
            continue
        if required and required not in item:
            raise InvalidAssessment(f"{path}.{index}.{required}", "required")
        items.append(item)
    return items


def _value(section: str, spec: schema.Field, value: Any, today: date) -> Any:
    path = f"{section}.{spec.key}"
    if spec.type == "num":
        return _number(spec.key, value, path)
    if spec.type == "one":
        if value is None or value == "":
            return None
        if value not in spec.options:
            raise InvalidAssessment(path)
        return value
    if spec.type == "level":
        if value is None:
            return None
        if type(value) is not int or not 0 <= value < len(spec.options):
            raise InvalidAssessment(path)
        return value
    if spec.type in ("many", "side"):
        return _choices(value, spec.options, path) or None
    if spec.type == "date":
        found = _date(value, path, today)
        return None if found is None else found.isoformat()
    if spec.type == "list":
        return _list(spec, value, path) or None
    return _words(value, path, schema.TEXT_MAX) or None


def _section(name: str, raw: Any, today: date) -> dict[str, Any]:
    if raw is None:
        return {}
    if not isinstance(raw, Mapping):
        raise InvalidAssessment(name)
    fields = {spec.key: spec for spec in schema.SECTIONS[name][1]}
    for key in raw:
        if key not in fields:
            raise InvalidAssessment(f"{name}.{key}")
    found: dict[str, Any] = {}
    for key, spec in fields.items():
        if spec.when is not None:
            chosen = raw.get(spec.when[0])
            chosen = chosen if isinstance(chosen, list) else [chosen]
            if not any(option in chosen for option in spec.when[1]):
                continue  # condicional que não vale: descartado, não é erro
        value = _value(name, spec, raw.get(key), today)
        if value is not None:
            found[key] = value
    return found


class AssessmentStore(Protocol):
    async def list_for_resident(self, resident_id: str) -> list[AssessmentRecord]:
        """Todas as do residente, sem ordem garantida (o serviço ordena)."""
        ...

    async def get(self, assessment_id: str) -> AssessmentRecord | None: ...

    async def versions(self, assessment_id: str) -> list[AssessmentVersion]:
        """Da versão 1 à vigente."""
        ...

    async def find_request(self, request_id: str) -> AssessmentRecord | None:
        """Reenvio de criação ou correção (idempotência)."""
        ...

    async def create(self, new: NewAssessment, *, event: HistoryEvent) -> AssessmentRecord:
        """Grava a avaliação, a versão 1, as medidas e o evento de `resident_history`, numa
        transação. `RequestReplayed` (de `app.residents.store`) no reenvio."""
        ...

    async def correct(
        self,
        assessment_id: str,
        *,
        expected_version: int,
        assessed_on: date,
        data: Mapping[str, Any],
        measures: tuple[Measure, ...],
        actor_id: str,
        actor_name: str,
        actor_registration: str | None,
        recorded_at: datetime,
        request_id: str,
        event: HistoryEvent,
    ) -> AssessmentRecord:
        """Versão nova com as medidas dela (as anteriores deixam de valer na visão) e o evento.
        `AssessmentConflict` / `AssessmentNotFound`."""
        ...
