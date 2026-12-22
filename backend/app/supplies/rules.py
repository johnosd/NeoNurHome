"""Regras puras dos materiais (018): validação, nome normalizado, período e dia, janela de correção
e vistas. Sem FastAPI e sem banco. Regras em .sdd/specs/018-insumos-fechamento-mensal/
logic/supplies.md; formato em contracts/supplies-api.md.

"Agora" e "hoje" chegam do chamador (relógio injetado convertido por `schedule.local_now`); nunca
`date.today()`. O dinheiro é sempre centavos inteiros, e as vistas do cuidador NUNCA levam preço
nem valor (D-006).
"""

import re
import unicodedata
from collections.abc import Mapping
from datetime import date, datetime, time, timedelta
from typing import Any

from app.care.routine import house_instant
from app.care.schedule import HOUSE_TZ, local_now
from app.care.service import CareError
from app.supplies.models import (
    CATEGORY_MAX,
    CODE_MAX,
    NAME_MAX,
    PRICE_MAX_CENTS,
    QUANTITY_MAX,
    REASON_MAX,
    UNIT_MAX,
    ItemRecord,
    ItemState,
    Period,
    UseRecord,
)

MORNING = time(7, 0)
AFTERNOON = time(12, 0)
NIGHT = time(19, 0)
CODE_RE = re.compile(r"^[A-Za-z0-9._-]+$")
MONEY_KEYS = ("priceCents", "unitPriceCents", "valueCents")


def invalid(field: str, reason: str) -> CareError:
    return CareError("invalid-field", field=field, reason=reason)


def moment(value: datetime) -> str:
    """Instante -> `YYYY-MM-DDTHH:MM` local da casa (formato da API)."""
    return local_now(value).strftime("%Y-%m-%dT%H:%M")


# Entrada --------------------------------------------------------------------------------------
def text(raw: Any, field: str, *, limit: int, required: bool = True) -> str | None:
    if raw is None:
        value = ""
    elif isinstance(raw, str):
        value = " ".join(raw.split())
    else:
        raise invalid(field, "invalid")
    if not value:
        if required:
            raise invalid(field, "required")
        return None
    if len(value) > limit:
        raise invalid(field, "too-long")
    return value


def name_key(name: str) -> str:
    """Nome sem acentos, minúsculo e com os espaços normalizados (FR-002)."""
    decomposed = unicodedata.normalize("NFKD", name)
    plain = "".join(c for c in decomposed if not unicodedata.combining(c))
    return " ".join(plain.casefold().split())


def code(raw: Any) -> str | None:
    """Código opcional (FR-002a): letras, números, ponto, hífen e sublinhado; até 40."""
    value = text(raw, "code", limit=CODE_MAX, required=False)
    if value is not None and not CODE_RE.match(value):
        raise invalid("code", "invalid")
    return value


def integer(raw: Any, field: str, *, low: int, high: int) -> int:
    if isinstance(raw, bool) or not isinstance(raw, int) or not low <= raw <= high:
        raise invalid(field, "invalid")
    return raw


def parse_item(body: Mapping[str, Any], *, active: bool = True) -> ItemState:
    name = text(body.get("name"), "name", limit=NAME_MAX)
    assert name is not None
    category = text(body.get("category"), "category", limit=CATEGORY_MAX)
    unit = text(body.get("unit"), "unit", limit=UNIT_MAX)
    assert category is not None and unit is not None
    price = integer(body.get("priceCents"), "priceCents", low=0, high=PRICE_MAX_CENTS)
    return ItemState(name, category, unit, price, active, code(body.get("code")))


def quantity(raw: Any) -> int:
    return 1 if raw is None else integer(raw, "quantity", low=1, high=QUANTITY_MAX)


def used_at(raw: Any, *, now: datetime, senior: bool) -> datetime:
    """`YYYY-MM-DDTHH:MM` local; padrão agora; nunca no futuro; o cuidador só desde 00:00 de
    ontem (FR-009). Gestor e enfermeiro, qualquer passado."""
    if raw is None:
        return now
    try:
        if not isinstance(raw, str) or len(raw) != 16:
            raise ValueError
        local = datetime.strptime(raw, "%Y-%m-%dT%H:%M").replace(tzinfo=HOUSE_TZ)
    except ValueError:
        raise invalid("usedAt", "invalid") from None
    if local > now:
        raise invalid("usedAt", "future")
    if not senior:
        yesterday = local_now(now).date() - timedelta(days=1)
        if local < house_instant(yesterday, time(0, 0)):
            raise invalid("usedAt", "too-old")
    return local


def reason(raw: Any) -> str | None:
    return text(raw, "reason", limit=REASON_MAX, required=False)


def month(raw: Any, today: date) -> date:
    """`YYYY-MM` -> primeiro dia do mês; ausente = o mês de hoje."""
    if raw is None or raw == "":
        return today.replace(day=1)
    try:
        if not isinstance(raw, str) or len(raw) != 7:
            raise ValueError
        return datetime.strptime(raw, "%Y-%m").date()
    except ValueError:
        raise invalid("month", "bad-month") from None


def day(raw: Any) -> date:
    try:
        if not isinstance(raw, str) or len(raw) != 10:
            raise ValueError
        return datetime.strptime(raw, "%Y-%m-%d").date()
    except ValueError:
        raise invalid("date", "bad-date") from None


def month_bounds(first: date) -> tuple[datetime, datetime]:
    """[00:00 do dia 1, 00:00 do dia 1 do mês seguinte) no fuso da casa."""
    following = (first.replace(day=1) + timedelta(days=32)).replace(day=1)
    return house_instant(first, time(0, 0)), house_instant(following, time(0, 0))


def day_bounds(value: date) -> tuple[datetime, datetime]:
    return house_instant(value, time(0, 0)), house_instant(value + timedelta(days=1), time(0, 0))


def month_days(first: date) -> int:
    following = (first.replace(day=1) + timedelta(days=32)).replace(day=1)
    return (following - first.replace(day=1)).days


# Período e dia (FR-017, FR-018) ----------------------------------------------------------------
def day_of(value: datetime) -> date:
    return local_now(value).date()


def period_of(value: datetime) -> Period:
    """Manhã 07–12, tarde 12–19, noite 19–07 (início incluso, fim excluso). A madrugada conta no
    próprio dia (contrato §3): uma troca às 02h do dia 4 é a noite do dia 4."""
    clock = local_now(value).time()
    if MORNING <= clock < AFTERNOON:
        return "morning"
    if AFTERNOON <= clock < NIGHT:
        return "afternoon"
    return "night"


# Correção (FR-013) ----------------------------------------------------------------------------
def author_window_open(record: UseRecord, now: datetime) -> bool:
    """O autor corrige até o fim do dia seguinte ao dia em que o material foi usado."""
    return local_now(now).date() <= day_of(record.used_at) + timedelta(days=1)


def can_correct(record: UseRecord, *, actor_id: str, senior: bool, now: datetime) -> bool:
    if record.replaced_by_id is not None or record.voided:
        return False
    if senior:
        return True
    return record.actor_id == actor_id and author_window_open(record, now)


# Vistas ---------------------------------------------------------------------------------------
def item_json(state: ItemState) -> dict[str, Any]:
    """Campos editáveis com os nomes da API (antes e depois do histórico)."""
    return {
        "name": state.name,
        "code": state.code,
        "category": state.category,
        "unit": state.unit,
        "priceCents": state.price_cents,
        "active": state.active,
    }


def diff(before: Mapping[str, Any], after: Mapping[str, Any]) -> tuple[dict, dict]:
    keys = [k for k in after if before.get(k) != after.get(k)]
    return {k: before.get(k) for k in keys}, {k: after.get(k) for k in keys}


def item_view(record: ItemRecord) -> dict[str, Any]:
    """Só gestor e enfermeiro chegam aqui (FR-023)."""
    return {
        "id": record.id,
        "version": record.version,
        **item_json(record.state),
        "createdBy": {"name": record.created_by_name},
        "createdAt": moment(record.created_at),
        "updatedBy": {"name": record.updated_by_name},
        "updatedAt": moment(record.updated_at),
    }


def choice_view(record: ItemRecord, *, senior: bool) -> dict[str, Any]:
    view: dict[str, Any] = {
        "id": record.id,
        "name": record.state.name,
        "category": record.state.category,
        "unit": record.state.unit,
    }
    if record.state.code:
        view["code"] = record.state.code
    if senior:
        view["priceCents"] = record.state.price_cents
    return view


def _snapshot_view(snap) -> dict[str, Any]:
    """A cópia do material da época. `code` só quando informado (o contrato compara o objeto)."""
    view = {"name": snap.name, "category": snap.category, "unit": snap.unit}
    if snap.code:
        view["code"] = snap.code
    return view


def use_view(
    record: UseRecord,
    *,
    senior: bool,
    actor_id: str,
    now: datetime,
    resident_name: str | None = None,
) -> dict[str, Any]:
    snap = record.snapshot
    view: dict[str, Any] = {
        "id": record.id,
        "residentId": record.resident_id,
        "itemId": record.item_id,
        "item": _snapshot_view(snap),
        "quantity": record.quantity,
        "usedAt": moment(record.used_at),
        "recordedAt": moment(record.recorded_at),
        "day": day_of(record.used_at).isoformat(),
        "period": period_of(record.used_at),
        "by": {"name": record.actor_name},
        "corrected": record.replaces_id is not None,
        "voided": record.voided,
        "canCorrect": can_correct(record, actor_id=actor_id, senior=senior, now=now),
    }
    if resident_name is not None:
        view["residentName"] = resident_name
    if senior:
        view["unitPriceCents"] = record.unit_price_cents
        view["valueCents"] = record.quantity * record.unit_price_cents
    return view


def amount(quantity_: int, value: int, *, senior: bool) -> dict[str, int]:
    return {"quantity": quantity_, "valueCents": value} if senior else {"quantity": quantity_}
