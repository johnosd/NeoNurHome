"""`SupplyStore` sobre PostgreSQL (018), no MESMO pool do acesso.

Implementa exatamente o Protocol de `store.py`; o fake travado `supplies_fakes_018.py` é a
especificação (`tests/test_supplies_store_conformance.py` roda os mesmos casos nos dois):

* uma transação por operação: a mudança e o evento em `supply_events` juntos;
* `request_id` já aplicado → `RequestReplayed` antes de tudo (e pela violação do índice único);
* `supply_uses`, `supply_item_changes` e `supply_events` são só de anexar (trigger); o uso
  vigente é o que nenhum outro substitui (`replaced_by_id` calculado na leitura).
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import datetime
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.supplies.models import (
    ItemChange,
    ItemRecord,
    ItemSnapshot,
    ItemState,
    NewItem,
    NewUse,
    SupplyEvent,
    UseRecord,
)
from app.supplies.store import (
    ItemCodeTaken,
    ItemConflict,
    ItemInUse,
    ItemNameTaken,
    ItemNotFound,
    RequestReplayed,
    UseChanged,
    UseNotFound,
)

_ITEM = (
    "id, name, name_key, code, category, unit, price_cents, active, version, deleted_at,"
    " created_at, created_by_name, updated_at, updated_by_name"
)
_USE = (
    "u.id, u.resident_id, u.item_id, u.item_name, u.item_code, u.item_category, u.item_unit,"
    " u.quantity, u.unit_price_cents, u.used_at, u.recorded_at, u.actor_id, u.actor_name,"
    " u.request_id, u.replaces_id, u.voided, u.void_reason,"
    " (SELECT b.id FROM supply_uses b WHERE b.replaces_id = u.id) AS replaced_by_id"
)
_EVENT = (
    "type, at, actor_id, actor_name, item_id, item_name, resident_id, use_id, request_id, detail"
)
_EVENT_REQUEST = "supply_events_request_id_key"
_USE_REQUEST = "supply_uses_request_id_key"
_USE_REPLACES = "supply_uses_replaces_id_key"
_NAME_INDEX = "supply_items_name_key"
_CODE_INDEX = "supply_items_code"


def _id(value: Any) -> str | None:
    return None if value is None else str(value)


def _item(row: Mapping[str, Any]) -> ItemRecord:
    return ItemRecord(
        id=str(row["id"]),
        version=row["version"],
        state=ItemState(
            name=row["name"],
            category=row["category"],
            unit=row["unit"],
            price_cents=row["price_cents"],
            active=row["active"],
            code=row["code"],
        ),
        name_key=row["name_key"],
        deleted=row["deleted_at"] is not None,
        created_at=row["created_at"],
        created_by_name=row["created_by_name"],
        updated_at=row["updated_at"],
        updated_by_name=row["updated_by_name"],
    )


def _use(row: Mapping[str, Any]) -> UseRecord:
    return UseRecord(
        id=str(row["id"]),
        resident_id=str(row["resident_id"]),
        item_id=str(row["item_id"]),
        snapshot=ItemSnapshot(
            row["item_name"], row["item_category"], row["item_unit"], row["item_code"]
        ),
        quantity=row["quantity"],
        unit_price_cents=row["unit_price_cents"],
        used_at=row["used_at"],
        recorded_at=row["recorded_at"],
        actor_id=str(row["actor_id"]),
        actor_name=row["actor_name"],
        request_id=str(row["request_id"]),
        replaces_id=_id(row["replaces_id"]),
        voided=row["voided"],
        void_reason=row["void_reason"],
        replaced_by_id=_id(row["replaced_by_id"]),
    )


def _event(row: Mapping[str, Any]) -> SupplyEvent:
    return SupplyEvent(
        type=row["type"],
        at=row["at"],
        actor_id=_id(row["actor_id"]) or "",
        actor_name=row["actor_name"],
        item_id=_id(row["item_id"]),
        item_name=row["item_name"],
        resident_id=_id(row["resident_id"]),
        use_id=_id(row["use_id"]),
        request_id=_id(row["request_id"]),
        detail=row["detail"],
    )


async def _insert_event(conn: AsyncConnection, event: SupplyEvent) -> None:
    await conn.execute(
        f"INSERT INTO supply_events ({_EVENT}) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
        (
            event.type,
            event.at,
            event.actor_id or None,
            event.actor_name,
            event.item_id,
            event.item_name,
            event.resident_id,
            event.use_id,
            event.request_id,
            event.detail,
        ),
    )


async def _locked_item(conn: AsyncConnection, item_id: str) -> ItemRecord:
    cursor = await conn.execute(
        f"SELECT {_ITEM} FROM supply_items WHERE id = %s AND deleted_at IS NULL FOR UPDATE",
        (item_id,),
    )
    row = await cursor.fetchone()
    if row is None:
        raise ItemNotFound(item_id)
    return _item(row)


def _unique(exc: UniqueViolation) -> None:
    constraint = exc.diag.constraint_name
    if constraint == _NAME_INDEX:
        raise ItemNameTaken() from None
    if constraint == _CODE_INDEX:
        raise ItemCodeTaken() from None


class PostgresSupplyStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    # Apoio ------------------------------------------------------------------------------------
    async def _many(self, query: str, args: Sequence[Any]) -> list[Mapping[str, Any]]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(query, args)
            return list(await cursor.fetchall())

    async def _one(self, query: str, args: Sequence[Any]) -> Mapping[str, Any] | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(query, args)
            return await cursor.fetchone()

    async def _replayed(self, event: SupplyEvent) -> None:
        if event.request_id is None:
            return
        found = await self.find_request(event.request_id)
        if found is not None:
            raise RequestReplayed(found)

    async def _on_unique(self, exc: UniqueViolation, event: SupplyEvent) -> None:
        if exc.diag.constraint_name in (_EVENT_REQUEST, _USE_REQUEST) and event.request_id:
            found = await self.find_request(event.request_id)
            if found is not None:
                raise RequestReplayed(found) from None
        _unique(exc)
        raise exc

    # Eventos ----------------------------------------------------------------------------------
    async def find_request(self, request_id: str) -> SupplyEvent | None:
        row = await self._one(
            f"SELECT {_EVENT} FROM supply_events WHERE request_id = %s", (request_id,)
        )
        return None if row is None else _event(row)

    # Materiais --------------------------------------------------------------------------------
    async def list_items(self) -> list[ItemRecord]:
        rows = await self._many(
            f"SELECT {_ITEM} FROM supply_items WHERE deleted_at IS NULL ORDER BY name_key, id", ()
        )
        return [_item(r) for r in rows]

    async def get_item(self, item_id: str) -> ItemRecord | None:
        row = await self._one(
            f"SELECT {_ITEM} FROM supply_items WHERE id = %s AND deleted_at IS NULL", (item_id,)
        )
        return None if row is None else _item(row)

    async def create_item(
        self, new: NewItem, *, at: datetime, actor_name: str, event: SupplyEvent
    ) -> ItemRecord:
        await self._replayed(event)
        state = new.state
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "INSERT INTO supply_items (id, name, name_key, code, category, unit,"
                    " price_cents, active, version, created_at, created_by_name, updated_at,"
                    " updated_by_name) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 1, %s, %s, %s, %s)"
                    f" RETURNING {_ITEM}",
                    (
                        str(uuid.uuid4()),
                        state.name,
                        new.name_key,
                        state.code,
                        state.category,
                        state.unit,
                        state.price_cents,
                        state.active,
                        at,
                        actor_name,
                        at,
                        actor_name,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                record = _item(row)
                await _insert_event(conn, _with(event, item_id=record.id))
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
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
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked_item(conn, item_id)
                if current.version != expected_version:
                    raise ItemConflict(current)
                cursor = await conn.execute(
                    "UPDATE supply_items SET name = %s, name_key = %s, code = %s, category = %s,"
                    " unit = %s, price_cents = %s, active = %s, version = version + 1,"
                    f" updated_at = %s, updated_by_name = %s WHERE id = %s RETURNING {_ITEM}",
                    (
                        state.name,
                        name_key,
                        state.code,
                        state.category,
                        state.unit,
                        state.price_cents,
                        state.active,
                        at,
                        actor_name,
                        item_id,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                await conn.execute(
                    'INSERT INTO supply_item_changes (item_id, at, actor_name, "before",'
                    ' "after", request_id) VALUES (%s, %s, %s, %s, %s, %s)',
                    (
                        item_id,
                        at,
                        actor_name,
                        Jsonb(dict(before)),
                        Jsonb(dict(after)),
                        event.request_id,
                    ),
                )
                await _insert_event(conn, _with(event, item_id=item_id))
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return _item(row)

    async def delete_item(
        self,
        item_id: str,
        *,
        expected_version: int,
        at: datetime,
        actor_name: str,
        event: SupplyEvent,
    ) -> ItemRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked_item(conn, item_id)
                if current.version != expected_version:
                    raise ItemConflict(current)
                cursor = await conn.execute(
                    "SELECT 1 FROM supply_uses WHERE item_id = %s LIMIT 1", (item_id,)
                )
                if await cursor.fetchone() is not None:
                    raise ItemInUse(item_id)
                cursor = await conn.execute(
                    "UPDATE supply_items SET deleted_at = %s, version = version + 1,"
                    f" updated_at = %s, updated_by_name = %s WHERE id = %s RETURNING {_ITEM}",
                    (at, at, actor_name, item_id),
                )
                row = await cursor.fetchone()
                assert row is not None
                await _insert_event(conn, _with(event, item_id=item_id))
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return _item(row)

    async def item_changes(self, item_id: str) -> list[ItemChange]:
        rows = await self._many(
            'SELECT item_id, at, actor_name, "before", "after", request_id'
            " FROM supply_item_changes WHERE item_id = %s ORDER BY id",
            (item_id,),
        )
        return [
            ItemChange(
                item_id=str(r["item_id"]),
                at=r["at"],
                actor_name=r["actor_name"],
                before=r["before"],
                after=r["after"],
                request_id=_id(r["request_id"]),
            )
            for r in rows
        ]

    # Usos -------------------------------------------------------------------------------------
    async def _insert_use(self, conn: AsyncConnection, new: NewUse) -> UseRecord:
        use_id = str(uuid.uuid4())
        snap = new.snapshot
        await conn.execute(
            "INSERT INTO supply_uses (id, resident_id, item_id, item_name, item_code,"
            " item_category, item_unit, quantity, unit_price_cents, used_at, recorded_at,"
            " actor_id, actor_name, request_id, replaces_id, voided, void_reason)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (
                use_id,
                new.resident_id,
                new.item_id,
                snap.name,
                snap.code,
                snap.category,
                snap.unit,
                new.quantity,
                new.unit_price_cents,
                new.used_at,
                new.recorded_at,
                new.actor_id,
                new.actor_name,
                new.request_id,
                new.replaces_id,
                new.voided,
                new.void_reason,
            ),
        )
        cursor = await conn.execute(f"SELECT {_USE} FROM supply_uses u WHERE u.id = %s", (use_id,))
        row = await cursor.fetchone()
        assert row is not None
        return _use(row)

    async def add_use(self, new: NewUse, *, event: SupplyEvent) -> UseRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                record = await self._insert_use(conn, _no_replaces(new))
                await _insert_event(
                    conn,
                    _with(
                        event,
                        use_id=record.id,
                        resident_id=record.resident_id,
                        item_id=record.item_id,
                    ),
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return record

    async def find_use(self, request_id: str) -> UseRecord | None:
        row = await self._one(
            f"SELECT {_USE} FROM supply_uses u WHERE u.request_id = %s", (request_id,)
        )
        return None if row is None else _use(row)

    async def get_use(self, use_id: str) -> UseRecord | None:
        row = await self._one(f"SELECT {_USE} FROM supply_uses u WHERE u.id = %s", (use_id,))
        return None if row is None else _use(row)

    async def replace_use(self, current_id: str, new: NewUse, *, event: SupplyEvent) -> UseRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    f"SELECT {_USE} FROM supply_uses u WHERE u.id = %s FOR UPDATE", (current_id,)
                )
                row = await cursor.fetchone()
                if row is None:
                    raise UseNotFound(current_id)
                current = _use(row)
                if current.replaced_by_id is not None:
                    raise UseChanged(current)
                record = await self._insert_use(conn, _replacing(new, current_id))
                await _insert_event(
                    conn,
                    _with(
                        event,
                        use_id=record.id,
                        resident_id=record.resident_id,
                        item_id=record.item_id,
                    ),
                )
        except UniqueViolation as exc:
            if exc.diag.constraint_name == _USE_REPLACES:
                found = await self.get_use(current_id)
                if found is not None:
                    raise UseChanged(found) from None
            await self._on_unique(exc, event)
            raise
        return record

    async def current_uses(
        self, *, since: datetime, until: datetime, resident_id: str | None = None
    ) -> list[UseRecord]:
        query = (
            f"SELECT {_USE} FROM supply_uses u WHERE u.used_at >= %s AND u.used_at < %s"
            " AND NOT EXISTS (SELECT 1 FROM supply_uses b WHERE b.replaces_id = u.id)"
        )
        args: list[Any] = [since, until]
        if resident_id is not None:
            query += " AND u.resident_id = %s"
            args.append(resident_id)
        rows = await self._many(query + " ORDER BY u.used_at, u.id", args)
        return [_use(r) for r in rows]

    async def last_use(self, resident_id: str) -> UseRecord | None:
        row = await self._one(
            f"SELECT {_USE} FROM supply_uses u WHERE u.resident_id = %s AND NOT u.voided"
            " AND NOT EXISTS (SELECT 1 FROM supply_uses b WHERE b.replaces_id = u.id)"
            " ORDER BY u.used_at DESC, u.recorded_at DESC LIMIT 1",
            (resident_id,),
        )
        return None if row is None else _use(row)


def _with(event: SupplyEvent, **changes: Any) -> SupplyEvent:
    return replace(event, **changes)


def _no_replaces(new: NewUse) -> NewUse:
    return replace(new, replaces_id=None)


def _replacing(new: NewUse, current_id: str) -> NewUse:
    return replace(new, replaces_id=current_id)
