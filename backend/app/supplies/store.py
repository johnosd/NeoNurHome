"""Porta de persistência dos materiais (018). Congelada pelo fake travado
`backend/tests/contracts/supplies_fakes_018.py`: mude os dois juntos só com emenda aprovada.

Toda escrita é condicional, numa transação, e grava o seu `SupplyEvent` junto (FR-024). O
`request_id` é único entre todos os eventos: reenviar o mesmo envio levanta `RequestReplayed`
com o evento já gravado (FR-008)."""

from collections.abc import Mapping
from datetime import datetime
from typing import Any, Protocol

from app.supplies.models import (
    ItemChange,
    ItemRecord,
    ItemState,
    NewItem,
    NewUse,
    SupplyEvent,
    UseRecord,
)


class RequestReplayed(Exception):
    def __init__(self, event: SupplyEvent) -> None:
        super().__init__(event.request_id)
        self.event = event


class ItemNameTaken(Exception):
    pass


class ItemCodeTaken(Exception):
    """Código já usado por outro material não excluído (PostgreSQL; o serviço checa antes)."""


class ItemNotFound(Exception):
    pass


class ItemConflict(Exception):
    def __init__(self, current: ItemRecord) -> None:
        super().__init__(current.id)
        self.current = current


class ItemInUse(Exception):
    pass


class UseNotFound(Exception):
    pass


class UseChanged(Exception):
    """O uso já foi corrigido ou anulado por outra escrita: só a linha vigente muda."""

    def __init__(self, current: UseRecord) -> None:
        super().__init__(current.id)
        self.current = current


class SupplyStore(Protocol):
    # Eventos e reenvio --------------------------------------------------------------------------
    async def find_request(self, request_id: str) -> SupplyEvent | None: ...

    # Materiais ------------------------------------------------------------------------------------
    async def list_items(self) -> list[ItemRecord]:
        """Todos os não excluídos, ativos e inativos, por nome."""
        ...

    async def get_item(self, item_id: str) -> ItemRecord | None: ...

    async def create_item(
        self, new: NewItem, *, at: datetime, actor_name: str, event: SupplyEvent
    ) -> ItemRecord:
        """`ItemNameTaken` se o `name_key` já existe entre os não excluídos."""
        ...

    async def update_item(
        self,
        item_id: str,
        *,
        expected_version: int,
        state: ItemState,
        name_key: str,
        at: datetime,
        actor_name: str,
        event: SupplyEvent,
        before: Mapping[str, Any],
        after: Mapping[str, Any],
    ) -> ItemRecord:
        """Grava o `ItemChange` (antes e depois) junto. `ItemConflict`, `ItemNotFound`,
        `ItemNameTaken`."""
        ...

    async def delete_item(
        self,
        item_id: str,
        *,
        expected_version: int,
        at: datetime,
        actor_name: str,
        event: SupplyEvent,
    ) -> ItemRecord:
        """Exclusão lógica. `ItemInUse` se há qualquer uso do material (FR-003)."""
        ...

    async def item_changes(self, item_id: str) -> list[ItemChange]:
        """Do mais antigo ao mais recente."""
        ...

    # Usos ---------------------------------------------------------------------------------------
    async def add_use(self, new: NewUse, *, event: SupplyEvent) -> UseRecord: ...

    async def find_use(self, request_id: str) -> UseRecord | None: ...

    async def get_use(self, use_id: str) -> UseRecord | None: ...

    async def replace_use(self, current_id: str, new: NewUse, *, event: SupplyEvent) -> UseRecord:
        """Correção ou anulação: grava `new` (com `replaces_id = current_id`) e marca o atual
        como substituído. `UseNotFound`; `UseChanged` se o atual já foi substituído."""
        ...

    async def current_uses(
        self, *, since: datetime, until: datetime, resident_id: str | None = None
    ) -> list[UseRecord]:
        """Linhas vigentes (sem substituta), INCLUSIVE as anuladas, com `since <= used_at <
        until`, ordenadas por `used_at` e `id`."""
        ...

    async def last_use(self, resident_id: str) -> UseRecord | None:
        """O uso vigente e não anulado mais recente do residente (por `used_at`, depois
        `recorded_at`), para a sugestão da ação rápida (FR-010)."""
        ...
