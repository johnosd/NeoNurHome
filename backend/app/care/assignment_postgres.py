"""`AssignmentStore` sobre PostgreSQL (011), no MESMO pool do acesso da equipe.

Implementa exatamente o Protocol de `assignment_store.py`; o fake travado é a especificação
(`tests/test_care_assignment_store_conformance.py` roda os mesmos casos nos dois):

* uma transação por operação: mudança e evento em `care_events` juntos (Constitution V);
* `request_id` já aplicado (do catálogo ou daqui) → `RequestReplayed` antes de tudo;
* `SELECT … FOR UPDATE` da associação em toda escrita: versão sem corrida;
* um cuidado por residente pelo índice parcial `care_assignments_pair_unique` → `AlreadyAssigned`;
* agendamentos em jsonb, já normalizados pelo serviço (`schedule.schedule_json`).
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

from app.care.assignment_models import AssignmentRecord, AssignmentState, NewAssignment
from app.care.assignment_store import AlreadyAssigned, AssignmentConflict, AssignmentNotFound
from app.care.models import CareEvent
from app.care.postgres import REQUEST_CONSTRAINT, PostgresCareStore, _insert_event
from app.care.schedule import schedule_from_json, schedule_json
from app.care.store import RequestReplayed

PAIR_CONSTRAINT = "care_assignments_pair_unique"
_COLUMNS = (
    "id, resident_id, template_id, template_version, starts_on, ends_on, ended_at, notes,"
    " paused_on, resume_on, schedules, version, created_at, updated_at, updated_by_name"
)


def _record(row: Mapping[str, Any]) -> AssignmentRecord:
    return AssignmentRecord(
        id=str(row["id"]),
        resident_id=str(row["resident_id"]),
        template_id=str(row["template_id"]),
        version=row["version"],
        state=AssignmentState(
            template_version=row["template_version"],
            starts_on=row["starts_on"],
            ends_on=row["ends_on"],
            ended_at=row["ended_at"],
            notes=row["notes"],
            paused_on=row["paused_on"],
            resume_on=row["resume_on"],
            schedules=tuple(schedule_from_json(s) for s in row["schedules"]),
        ),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        updated_by_name=row["updated_by_name"],
    )


def _state_values(state: AssignmentState) -> tuple[Any, ...]:
    return (
        state.template_version,
        state.starts_on,
        state.ends_on,
        state.ended_at,
        state.notes,
        state.paused_on,
        state.resume_on,
        Jsonb([schedule_json(s) for s in state.schedules]),
    )


async def _locked(conn: AsyncConnection, assignment_id: str) -> AssignmentRecord:
    cursor = await conn.execute(
        f"SELECT {_COLUMNS} FROM care_assignments WHERE id = %s AND deleted_at IS NULL FOR UPDATE",
        (assignment_id,),
    )
    row = await cursor.fetchone()
    if row is None:
        raise AssignmentNotFound(assignment_id)
    return _record(row)


class PostgresAssignmentStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool
        self._events = PostgresCareStore(pool)  # mesmo registro de eventos (find_request)

    # Apoio ----------------------------------------------------------------------------------
    async def _replayed(self, event: CareEvent) -> None:
        if event.request_id is None:
            return
        found = await self._events.find_request(event.request_id)
        if found is not None:
            raise RequestReplayed(found)

    async def _on_unique(self, exc: UniqueViolation, new: NewAssignment | None, event: CareEvent):
        constraint = exc.diag.constraint_name
        if constraint == REQUEST_CONSTRAINT and event.request_id is not None:
            found = await self._events.find_request(event.request_id)
            if found is not None:
                raise RequestReplayed(found) from None
        if constraint == PAIR_CONSTRAINT and new is not None:
            async with self._pool.connection() as conn:
                cursor = await conn.execute(
                    "SELECT id FROM care_assignments WHERE resident_id = %s AND template_id = %s"
                    " AND deleted_at IS NULL",
                    (new.resident_id, new.template_id),
                )
                row = await cursor.fetchone()
            raise AlreadyAssigned("" if row is None else str(row["id"])) from None
        raise exc

    # Protocol -------------------------------------------------------------------------------
    async def list_for_resident(self, resident_id: str) -> list[AssignmentRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_assignments"
                " WHERE resident_id = %s AND deleted_at IS NULL ORDER BY created_at, id",
                (resident_id,),
            )
            rows = await cursor.fetchall()
        found = [_record(row) for row in rows]
        return sorted(found, key=lambda r: (r.created_at, r.id))

    async def get(self, assignment_id: str) -> AssignmentRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_assignments WHERE id = %s AND deleted_at IS NULL",
                (assignment_id,),
            )
            row = await cursor.fetchone()
        return None if row is None else _record(row)

    async def assignments_by_id(self, ids: Collection[str]) -> dict[str, AssignmentRecord]:
        """Leitura em lote da Rotina (021); fora do Protocol, travado antes dela."""
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_assignments"
                " WHERE id = ANY(%s::uuid[]) AND deleted_at IS NULL",
                (list(ids),),
            )
            return {str(row["id"]): _record(row) for row in await cursor.fetchall()}

    async def create(self, new: NewAssignment, event: CareEvent) -> AssignmentRecord:
        await self._replayed(event)
        assignment_id = str(uuid.uuid4())
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "INSERT INTO care_assignments (id, resident_id, template_id, template_version,"
                    " starts_on, ends_on, ended_at, notes, paused_on, resume_on, schedules,"
                    " version, created_at, updated_at, updated_by_name)"
                    " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 1, %s, %s, %s)"
                    f" RETURNING {_COLUMNS}",
                    (
                        assignment_id,
                        new.resident_id,
                        new.template_id,
                        *_state_values(new.state),
                        new.at,
                        new.at,
                        new.actor_name,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                await _insert_event(conn, replace(event, assignment_id=assignment_id))
        except UniqueViolation as exc:
            await self._on_unique(exc, new, event)
            raise
        return _record(row)

    async def save(
        self,
        assignment_id: str,
        *,
        expected_version: int,
        state: AssignmentState,
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> AssignmentRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked(conn, assignment_id)
                if current.version != expected_version:
                    raise AssignmentConflict(current)
                cursor = await conn.execute(
                    "UPDATE care_assignments SET template_version = %s, starts_on = %s,"
                    " ends_on = %s, ended_at = %s, notes = %s, paused_on = %s, resume_on = %s,"
                    " schedules = %s, version = version + 1, updated_at = %s,"
                    f" updated_by_name = %s WHERE id = %s RETURNING {_COLUMNS}",
                    (*_state_values(state), at, actor_name, assignment_id),
                )
                row = await cursor.fetchone()
                assert row is not None
                await _insert_event(conn, replace(event, assignment_id=assignment_id))
        except UniqueViolation as exc:
            await self._on_unique(exc, None, event)
            raise
        return _record(row)

    async def delete(self, assignment_id: str, *, event: CareEvent) -> None:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                await _locked(conn, assignment_id)
                await conn.execute(
                    "UPDATE care_assignments SET deleted_at = %s WHERE id = %s",
                    (event.at, assignment_id),
                )
                await _insert_event(conn, replace(event, assignment_id=assignment_id))
        except UniqueViolation as exc:
            await self._on_unique(exc, None, event)
            raise

    async def usage(self) -> Mapping[str, int]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT template_id, count(*) AS n FROM care_assignments"
                " WHERE deleted_at IS NULL GROUP BY template_id"
            )
            rows = await cursor.fetchall()
        return {str(row["template_id"]): row["n"] for row in rows}
