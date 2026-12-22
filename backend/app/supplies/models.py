"""Dados puros dos materiais (018). Sem FastAPI e sem banco. Regras em
.sdd/specs/018-insumos-fechamento-mensal/logic/supplies.md; tabelas em data-model.md."""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal

Period = Literal["morning", "afternoon", "night"]
PERIODS: tuple[Period, ...] = ("morning", "afternoon", "night")

NAME_MAX = 100
CODE_MAX = 40  # código opcional para um ERP futuro (FR-002a, D-013)
CATEGORY_MAX = 60
UNIT_MAX = 30
REASON_MAX = 200
QUANTITY_MAX = 99
PRICE_MAX_CENTS = 999_999  # R$ 9.999,99

SupplyEventType = Literal[
    "supply_item_created",
    "supply_item_updated",
    "supply_item_deactivated",
    "supply_item_activated",
    "supply_item_deleted",
    "supply_used",
    "supply_use_corrected",
    "supply_use_voided",
]


@dataclass(frozen=True, slots=True)
class ItemState:
    name: str
    category: str
    unit: str
    price_cents: int
    active: bool = True
    code: str | None = None  # opcional; único quando informado (FR-002a)


@dataclass(frozen=True, slots=True)
class NewItem:
    state: ItemState
    name_key: str  # nome sem acentos e em minúsculas: unicidade (FR-002)


@dataclass(frozen=True, slots=True)
class ItemRecord:
    id: str
    version: int
    state: ItemState
    name_key: str
    deleted: bool
    created_at: datetime
    created_by_name: str
    updated_at: datetime
    updated_by_name: str


@dataclass(frozen=True, slots=True)
class ItemChange:
    item_id: str
    at: datetime
    actor_name: str
    before: Mapping[str, Any]
    after: Mapping[str, Any]
    request_id: str | None


@dataclass(frozen=True, slots=True)
class ItemSnapshot:
    """Cópia do material no momento do uso (FR-007): o cadastro pode mudar depois."""

    name: str
    category: str
    unit: str
    code: str | None = None


@dataclass(frozen=True, slots=True)
class NewUse:
    resident_id: str
    item_id: str
    snapshot: ItemSnapshot
    quantity: int
    unit_price_cents: int  # preço do momento do registro (FR-007, FR-020)
    used_at: datetime  # quando foi usado (conta o dia e o período, FR-018)
    recorded_at: datetime  # quando foi gravado
    actor_id: str
    actor_name: str
    request_id: str
    replaces_id: str | None = None  # correção ou anulação: o registro que esta linha substitui
    voided: bool = False  # anulação (FR-014): a linha vigente sai dos totais
    void_reason: str | None = None


@dataclass(frozen=True, slots=True)
class UseRecord:
    id: str
    resident_id: str
    item_id: str
    snapshot: ItemSnapshot
    quantity: int
    unit_price_cents: int
    used_at: datetime
    recorded_at: datetime
    actor_id: str
    actor_name: str
    request_id: str
    replaces_id: str | None
    voided: bool
    void_reason: str | None
    replaced_by_id: str | None  # preenchido quando uma correção ou anulação a substitui


@dataclass(frozen=True, slots=True)
class SupplyEvent:
    type: SupplyEventType
    at: datetime
    actor_id: str
    actor_name: str
    item_id: str | None
    item_name: str
    resident_id: str | None = None
    use_id: str | None = None
    request_id: str | None = None
    detail: str | None = None  # só o motivo da anulação; nunca preço (FR-024)
