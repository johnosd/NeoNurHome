"""`ResidentsStore` sobre PostgreSQL (006), no MESMO pool do acesso da equipe.

Implementa exatamente o Protocol de `store.py`; o fake travado é a especificação
(`tests/test_residents_store_conformance.py` roda os mesmos casos nos dois). Semântica em
.sdd/specs/006-residentes-cadastro-qr/logic/store-semantics.md:

* uma transação por operação: mudança e evento do histórico juntos (Constitution V);
* `SELECT … FOR UPDATE` do residente em edição e em anexos: versão e contagem sem corrida;
* CPF único pelo índice `residents_cpf_unique` (inclusive arquivados) e `request_id` único no
  histórico; a violação desfaz a transação e vira `CpfTaken`/`RequestReplayed`;
* o tempo vem sempre da aplicação; a URL do banco nunca aparece em log.
"""

import uuid
from collections.abc import Collection, Mapping
from dataclasses import replace
from datetime import datetime
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.access.models import Role
from app.residents.catalog import CONFIGURABLE_ROLES
from app.residents.models import (
    FileRecord,
    HistoryEvent,
    HistoryRecord,
    NewResident,
    ResidentRecord,
)
from app.residents.store import (
    CpfTaken,
    FileLimit,
    FileNotFound,
    RequestReplayed,
    ResidentNotFound,
    VersionConflict,
)

_RESIDENT_COLUMNS = (
    "id, version, data, archived, created_at, created_by_name, updated_at, updated_by_name,"
    " record_number"
)
_FILE_COLUMNS = (
    "id, resident_id, category, name, content_type, size, object_key, uploaded_at, uploaded_by_name"
)
_HISTORY_COLUMNS = "id, at, type, actor_id, actor_name, resident_id, changes, request_id"
CPF_CONSTRAINT = "residents_cpf_unique"
REQUEST_CONSTRAINT = "resident_history_request_id_key"


def _resident(row: Mapping[str, Any]) -> ResidentRecord:
    return ResidentRecord(
        id=str(row["id"]),
        version=row["version"],
        data=row["data"],
        archived=row["archived"],
        created_at=row["created_at"],
        created_by_name=row["created_by_name"],
        updated_at=row["updated_at"],
        updated_by_name=row["updated_by_name"],
        record_number=row["record_number"],  # 020: atribuído pelo banco (R-014)
    )


def _file(row: Mapping[str, Any]) -> FileRecord:
    return FileRecord(
        id=str(row["id"]),
        resident_id=str(row["resident_id"]),
        category=row["category"],
        name=row["name"],
        content_type=row["content_type"],
        size=row["size"],
        object_key=row["object_key"],
        uploaded_at=row["uploaded_at"],
        uploaded_by_name=row["uploaded_by_name"],
    )


def _history(row: Mapping[str, Any]) -> HistoryRecord:
    return HistoryRecord(
        id=row["id"],
        event=HistoryEvent(
            type=row["type"],
            at=row["at"],
            actor_id=str(row["actor_id"]),
            actor_name=row["actor_name"],
            resident_id=None if row["resident_id"] is None else str(row["resident_id"]),
            changes=row["changes"],
            request_id=None if row["request_id"] is None else str(row["request_id"]),
        ),
    )


async def _insert_history(conn: AsyncConnection, event: HistoryEvent) -> None:
    await conn.execute(
        "INSERT INTO resident_history"
        " (at, type, actor_id, actor_name, resident_id, changes, request_id)"
        " VALUES (%s, %s, %s, %s, %s, %s, %s)",
        (
            event.at,
            event.type,
            event.actor_id,
            event.actor_name,
            event.resident_id,
            Jsonb(dict(event.changes)),
            event.request_id,
        ),
    )


def _constraint(exc: UniqueViolation) -> str | None:
    return exc.diag.constraint_name


class PostgresResidentsStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def ping(self) -> None:
        async with self._pool.connection() as conn:
            await conn.execute("SELECT 1")

    # Apoio ----------------------------------------------------------------------------------
    async def _cpf_owner(self, cpf: str) -> ResidentRecord:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_RESIDENT_COLUMNS} FROM residents WHERE cpf = %s", (cpf,)
            )
            row = await cursor.fetchone()
        assert row is not None  # a violação acabou de acontecer
        return _resident(row)

    async def _replayed(self, request_id: str | None) -> None:
        if request_id is None:
            return
        found = await self.find_request(request_id)
        if found is not None:
            raise RequestReplayed(found)

    async def _on_unique(self, exc: UniqueViolation, data: Mapping[str, Any] | None, event):
        name = _constraint(exc)
        if name == REQUEST_CONSTRAINT and event.request_id is not None:
            found = await self.find_request(event.request_id)
            if found is not None:
                raise RequestReplayed(found) from None
        if name == CPF_CONSTRAINT and data is not None and data.get("cpf"):
            raise CpfTaken(await self._cpf_owner(str(data["cpf"]))) from None
        raise exc

    # Residentes -----------------------------------------------------------------------------
    async def list_residents(self, *, archived: bool) -> list[ResidentRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_RESIDENT_COLUMNS} FROM residents WHERE archived = %s",
                (archived,),
            )
            rows = await cursor.fetchall()
        found = [_resident(row) for row in rows]
        return sorted(found, key=lambda r: (str(r.data.get("name", "")).casefold(), r.id))

    async def get_resident(self, resident_id: str) -> ResidentRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_RESIDENT_COLUMNS} FROM residents WHERE id = %s", (resident_id,)
            )
            row = await cursor.fetchone()
        return None if row is None else _resident(row)

    async def residents_by_id(self, ids: Collection[str]) -> dict[str, ResidentRecord]:
        """Leitura em lote da Rotina (021); fora do Protocol, travado antes dela."""
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_RESIDENT_COLUMNS} FROM residents WHERE id = ANY(%s::uuid[])",
                (list(ids),),
            )
            return {str(row["id"]): _resident(row) for row in await cursor.fetchall()}

    async def photo_ids(self, resident_ids: Collection[str]) -> dict[str, str]:
        """Id da foto de cada residente que tem uma: a primeira na ordem de `list_files`."""
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT DISTINCT ON (resident_id) resident_id, id FROM resident_files"
                " WHERE resident_id = ANY(%s::uuid[]) AND category = 'photo'"
                " ORDER BY resident_id, uploaded_at, id",
                (list(resident_ids),),
            )
            return {str(row["resident_id"]): str(row["id"]) for row in await cursor.fetchall()}

    async def create_resident(self, new: NewResident, event: HistoryEvent) -> ResidentRecord:
        await self._replayed(event.request_id)
        resident_id = str(uuid.uuid4())
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "INSERT INTO residents (id, version, data, archived, created_at,"
                    " created_by_name, updated_at, updated_by_name)"
                    " VALUES (%s, 1, %s, false, %s, %s, %s, %s)"
                    f" RETURNING {_RESIDENT_COLUMNS}",
                    (
                        resident_id,
                        Jsonb(dict(new.data)),
                        new.created_at,
                        new.actor_name,
                        new.created_at,
                        new.actor_name,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                await _insert_history(conn, replace(event, resident_id=resident_id))
        except UniqueViolation as exc:
            await self._on_unique(exc, new.data, event)
            raise
        return _resident(row)

    async def update_resident(
        self,
        resident_id: str,
        *,
        expected_version: int,
        data: Mapping[str, Any],
        archived: bool,
        now: datetime,
        actor_name: str,
        event: HistoryEvent,
    ) -> ResidentRecord:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    f"SELECT {_RESIDENT_COLUMNS} FROM residents WHERE id = %s FOR UPDATE",
                    (resident_id,),
                )
                current = await cursor.fetchone()
                if current is None:
                    raise ResidentNotFound
                if current["version"] != expected_version:
                    raise VersionConflict(_resident(current))
                cursor = await conn.execute(
                    "UPDATE residents SET version = version + 1, data = %s, archived = %s,"
                    " updated_at = %s, updated_by_name = %s WHERE id = %s"
                    f" RETURNING {_RESIDENT_COLUMNS}",
                    (Jsonb(dict(data)), archived, now, actor_name, resident_id),
                )
                row = await cursor.fetchone()
                assert row is not None
                await _insert_history(conn, event)
        except UniqueViolation as exc:
            await self._on_unique(exc, data, event)
            raise
        return _resident(row)

    # Anexos ---------------------------------------------------------------------------------
    async def list_files(self, resident_id: str) -> list[FileRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_FILE_COLUMNS} FROM resident_files WHERE resident_id = %s"
                " ORDER BY uploaded_at, id",
                (resident_id,),
            )
            return [_file(row) for row in await cursor.fetchall()]

    async def get_file(self, resident_id: str, file_id: str) -> FileRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_FILE_COLUMNS} FROM resident_files WHERE id = %s AND resident_id = %s",
                (file_id, resident_id),
            )
            row = await cursor.fetchone()
        return None if row is None else _file(row)

    async def add_file(
        self, file: FileRecord, *, max_per_category: int, replace: bool, event: HistoryEvent
    ) -> list[FileRecord]:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "SELECT id FROM residents WHERE id = %s FOR UPDATE", (file.resident_id,)
                )
                if await cursor.fetchone() is None:
                    raise ResidentNotFound
                cursor = await conn.execute(
                    f"SELECT {_FILE_COLUMNS} FROM resident_files"
                    " WHERE resident_id = %s AND category = %s",
                    (file.resident_id, file.category),
                )
                same = [_file(row) for row in await cursor.fetchall()]
                if replace and same:
                    await conn.execute(
                        "DELETE FROM resident_files WHERE resident_id = %s AND category = %s",
                        (file.resident_id, file.category),
                    )
                elif not replace and len(same) >= max_per_category:
                    raise FileLimit
                await conn.execute(
                    f"INSERT INTO resident_files ({_FILE_COLUMNS})"
                    " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
                    (
                        file.id,
                        file.resident_id,
                        file.category,
                        file.name,
                        file.content_type,
                        file.size,
                        file.object_key,
                        file.uploaded_at,
                        file.uploaded_by_name,
                    ),
                )
                await _insert_history(conn, event)
        except UniqueViolation as exc:
            await self._on_unique(exc, None, event)
            raise
        return same if replace else []

    async def remove_file(self, resident_id: str, file_id: str, event: HistoryEvent) -> FileRecord:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    f"DELETE FROM resident_files WHERE id = %s AND resident_id = %s"
                    f" RETURNING {_FILE_COLUMNS}",
                    (file_id, resident_id),
                )
                row = await cursor.fetchone()
                if row is None:
                    raise FileNotFound
                await _insert_history(conn, event)
        except UniqueViolation as exc:
            await self._on_unique(exc, None, event)
            raise
        return _file(row)

    # Visibilidade -----------------------------------------------------------------------------
    async def get_hidden(self) -> dict[Role, frozenset[str]]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute("SELECT role, item FROM resident_visibility")
            rows = await cursor.fetchall()
        hidden: dict[Role, set[str]] = {role: set() for role in CONFIGURABLE_ROLES}
        for row in rows:
            hidden.setdefault(row["role"], set()).add(row["item"])
        return {role: frozenset(items) for role, items in hidden.items()}

    async def set_visibility(
        self, role: Role, item: str, visible: bool, event: HistoryEvent
    ) -> None:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                if visible:
                    await conn.execute(
                        "DELETE FROM resident_visibility WHERE role = %s AND item = %s",
                        (role, item),
                    )
                else:
                    await conn.execute(
                        "INSERT INTO resident_visibility (role, item) VALUES (%s, %s)"
                        " ON CONFLICT DO NOTHING",
                        (role, item),
                    )
                await _insert_history(conn, event)
        except UniqueViolation as exc:
            await self._on_unique(exc, None, event)
            raise

    # Histórico -----------------------------------------------------------------------------
    async def find_request(self, request_id: str) -> HistoryRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_HISTORY_COLUMNS} FROM resident_history WHERE request_id = %s",
                (request_id,),
            )
            row = await cursor.fetchone()
        return None if row is None else _history(row)

    async def list_history(
        self, resident_id: str | None, *, before_id: int | None, limit: int
    ) -> list[HistoryRecord]:
        where = (
            "resident_id = %(rid)s" if resident_id is not None else ("type = 'visibility_changed'")
        )
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_HISTORY_COLUMNS} FROM resident_history WHERE {where}"
                " AND (%(before)s::bigint IS NULL OR id < %(before)s::bigint)"
                " ORDER BY id DESC LIMIT %(limit)s",
                {"rid": resident_id, "before": before_id, "limit": limit},
            )
            return [_history(row) for row in await cursor.fetchall()]
