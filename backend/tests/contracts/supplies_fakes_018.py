"""Fake em memória do `SupplyStore` (018). TRAVADO: é a especificação executável da porta de
persistência dos insumos. A implementação PostgreSQL deve se comportar igual (conformidade).

Regras que o fake fixa:
- `request_id` único entre todos os eventos; reenvio levanta `RequestReplayed` com o evento salvo;
- nome único pelo `name_key` entre os não excluídos;
- exclusão lógica, recusada com qualquer uso do insumo;
- uso só de anexar: correção e anulação gravam uma linha nova que substitui a vigente.
"""

import uuid
from collections.abc import Mapping
from dataclasses import replace
from datetime import datetime
from typing import Any

from app.supplies.models import (
    ItemChange,
    ItemRecord,
    ItemState,
    NewItem,
    NewUse,
    SupplyEvent,
    UseRecord,
)
from app.supplies.store import (
    ItemConflict,
    ItemInUse,
    ItemNameTaken,
    ItemNotFound,
    RequestReplayed,
    UseChanged,
    UseNotFound,
)


class InMemorySupplyStore:
    def __init__(self) -> None:
        self.items: dict[str, ItemRecord] = {}
        self.changes: list[ItemChange] = []
        self.uses: dict[str, UseRecord] = {}
        self.events: list[SupplyEvent] = []

    # Apoio ------------------------------------------------------------------------------------
    def _replayed(self, event: SupplyEvent) -> None:
        if event.request_id is None:
            return
        for saved in self.events:
            if saved.request_id == event.request_id:
                raise RequestReplayed(saved)

    def _record(self, event: SupplyEvent) -> None:
        self.events.append(event)

    def _name_taken(self, name_key: str, *, except_id: str | None = None) -> bool:
        return any(
            i.name_key == name_key and not i.deleted and i.id != except_id
            for i in self.items.values()
        )

    def _item(self, item_id: str) -> ItemRecord:
        found = self.items.get(item_id)
        if found is None or found.deleted:
            raise ItemNotFound(item_id)
        return found

    # Eventos ----------------------------------------------------------------------------------
    async def find_request(self, request_id: str) -> SupplyEvent | None:
        return next((e for e in self.events if e.request_id == request_id), None)

    # Insumos ----------------------------------------------------------------------------------
    async def list_items(self) -> list[ItemRecord]:
        found = [i for i in self.items.values() if not i.deleted]
        return sorted(found, key=lambda i: (i.name_key, i.id))

    async def get_item(self, item_id: str) -> ItemRecord | None:
        found = self.items.get(item_id)
        return None if found is None or found.deleted else found

    async def create_item(
        self, new: NewItem, *, at: datetime, actor_name: str, event: SupplyEvent
    ) -> ItemRecord:
        self._replayed(event)
        if self._name_taken(new.name_key):
            raise ItemNameTaken(new.name_key)
        record = ItemRecord(
            id=str(uuid.uuid4()),
            version=1,
            state=new.state,
            name_key=new.name_key,
            deleted=False,
            created_at=at,
            created_by_name=actor_name,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.items[record.id] = record
        self._record(replace(event, item_id=record.id))
        return record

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
        self._replayed(event)
        current = self._item(item_id)
        if current.version != expected_version:
            raise ItemConflict(current)
        if self._name_taken(name_key, except_id=item_id):
            raise ItemNameTaken(name_key)
        updated = replace(
            current,
            version=current.version + 1,
            state=state,
            name_key=name_key,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.items[item_id] = updated
        self.changes.append(
            ItemChange(item_id, at, actor_name, dict(before), dict(after), event.request_id)
        )
        self._record(replace(event, item_id=item_id))
        return updated

    async def delete_item(
        self,
        item_id: str,
        *,
        expected_version: int,
        at: datetime,
        actor_name: str,
        event: SupplyEvent,
    ) -> ItemRecord:
        self._replayed(event)
        current = self._item(item_id)
        if current.version != expected_version:
            raise ItemConflict(current)
        if any(u.item_id == item_id for u in self.uses.values()):
            raise ItemInUse(item_id)
        deleted = replace(
            current,
            version=current.version + 1,
            deleted=True,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.items[item_id] = deleted
        self._record(replace(event, item_id=item_id))
        return deleted

    async def item_changes(self, item_id: str) -> list[ItemChange]:
        return [c for c in self.changes if c.item_id == item_id]

    # Usos -------------------------------------------------------------------------------------
    def _new_record(self, new: NewUse) -> UseRecord:
        return UseRecord(
            id=str(uuid.uuid4()),
            resident_id=new.resident_id,
            item_id=new.item_id,
            snapshot=new.snapshot,
            quantity=new.quantity,
            unit_price_cents=new.unit_price_cents,
            used_at=new.used_at,
            recorded_at=new.recorded_at,
            actor_id=new.actor_id,
            actor_name=new.actor_name,
            request_id=new.request_id,
            replaces_id=new.replaces_id,
            voided=new.voided,
            void_reason=new.void_reason,
            replaced_by_id=None,
        )

    async def add_use(self, new: NewUse, *, event: SupplyEvent) -> UseRecord:
        self._replayed(event)
        record = self._new_record(replace(new, replaces_id=None))
        self.uses[record.id] = record
        self._record(
            replace(event, use_id=record.id, resident_id=record.resident_id, item_id=new.item_id)
        )
        return record

    async def find_use(self, request_id: str) -> UseRecord | None:
        return next((u for u in self.uses.values() if u.request_id == request_id), None)

    async def get_use(self, use_id: str) -> UseRecord | None:
        return self.uses.get(use_id)

    async def replace_use(self, current_id: str, new: NewUse, *, event: SupplyEvent) -> UseRecord:
        self._replayed(event)
        current = self.uses.get(current_id)
        if current is None:
            raise UseNotFound(current_id)
        if current.replaced_by_id is not None:
            raise UseChanged(current)
        record = self._new_record(replace(new, replaces_id=current_id))
        self.uses[record.id] = record
        self.uses[current_id] = replace(current, replaced_by_id=record.id)
        self._record(
            replace(event, use_id=record.id, resident_id=record.resident_id, item_id=new.item_id)
        )
        return record

    async def current_uses(
        self, *, since: datetime, until: datetime, resident_id: str | None = None
    ) -> list[UseRecord]:
        found = [
            u
            for u in self.uses.values()
            if u.replaced_by_id is None
            and since <= u.used_at < until
            and (resident_id is None or u.resident_id == resident_id)
        ]
        return sorted(found, key=lambda u: (u.used_at, u.id))

    async def last_use(self, resident_id: str) -> UseRecord | None:
        found = [
            u
            for u in self.uses.values()
            if u.resident_id == resident_id and u.replaced_by_id is None and not u.voided
        ]
        return max(found, key=lambda u: (u.used_at, u.recorded_at), default=None)
