"""`TaskStore` sobre PostgreSQL (012), no MESMO pool do acesso da equipe.

Implementa exatamente o Protocol de `task_store.py`; o fake travado é a especificação
(`tests/test_care_task_store_conformance.py` roda os mesmos casos nos dois):

* uma transação por operação: mudança e evento em `care_events` juntos (Constitution V);
* `request_id` já aplicado → `RequestReplayed` antes de tudo (e pela violação do índice único,
  se dois envios iguais correrem juntos);
* `SELECT … FOR UPDATE` da tarefa em toda escrita: reserva atômica (SC-002) e versão sem corrida;
* geração idempotente: `ON CONFLICT DO NOTHING` na chave (associação, dia, horário).
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.care.models import CareEvent
from app.care.postgres import REQUEST_CONSTRAINT, PostgresCareStore, _insert_event
from app.care.store import RequestReplayed
from app.care.task_models import (
    Correction,
    Lock,
    NewAdhocTask,
    NewTask,
    NoteChange,
    SkipReason,
    TaskRecord,
)
from app.care.task_store import NotHolder, TaskClosed, TaskConflict, TaskNotFound, TaskTaken
from app.care.variable_models import NewObservation
from app.care.variable_postgres import insert_observations, supersede_observations

_COLUMNS = (
    'id, kind, resident_id, assignment_id, template_id, template_version, title, day, "time",'
    " scheduled_at, status, lock_holder_id, lock_holder_name, lock_started_at, lock_seen_at,"
    ' "values", alerts, done_by_id, done_by_name, done_at, skip_reason, skip_note,'
    " added_by_id, added_by_name, cancel_reason, version, created_at, updated_at,"
    " note, note_by_id, note_by_name, note_at, note_version, guidance_text, guidance_source,"
    " medication_id"
)
NOTES_REQUEST_CONSTRAINT = "care_task_notes_request_id_key"  # 013: mesmo request_id do evento


def _id(value: Any) -> str | None:
    return None if value is None else str(value)


def _record(row: Mapping[str, Any]) -> TaskRecord:
    lock = None
    if row["lock_holder_id"] is not None:
        lock = Lock(
            holder_id=str(row["lock_holder_id"]),
            holder_name=row["lock_holder_name"],
            started_at=row["lock_started_at"],
            seen_at=row["lock_seen_at"],
        )
    return TaskRecord(
        id=str(row["id"]),
        resident_id=str(row["resident_id"]),
        assignment_id=_id(row["assignment_id"]),
        template_id=_id(row["template_id"]),
        template_version=row["template_version"],
        day=row["day"],
        time=row["time"],
        scheduled_at=row["scheduled_at"],
        status=row["status"],
        lock=lock,
        values=row["values"],
        alerts=row["alerts"] or {},
        done_by_id=_id(row["done_by_id"]),
        done_by_name=row["done_by_name"],
        done_at=row["done_at"],
        skip_reason=row["skip_reason"],
        skip_note=row["skip_note"],
        version=row["version"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        kind=row["kind"],
        title=row["title"],
        added_by_id=_id(row["added_by_id"]),
        added_by_name=row["added_by_name"],
        cancel_reason=row["cancel_reason"],
        note=row["note"],
        note_by_id=_id(row["note_by_id"]),
        note_by_name=row["note_by_name"],
        note_at=row["note_at"],
        note_version=row["note_version"],
        guidance_text=row["guidance_text"],
        guidance_source=row["guidance_source"],
        medication_id=_id(row["medication_id"]),
    )


def _active(record: TaskRecord, now: datetime, ttl: timedelta) -> Lock | None:
    lock = record.lock
    return lock if lock is not None and now < lock.seen_at + ttl else None


async def _locked(conn: AsyncConnection, task_id: str) -> TaskRecord:
    cursor = await conn.execute(
        f"SELECT {_COLUMNS} FROM care_tasks WHERE id = %s FOR UPDATE", (task_id,)
    )
    row = await cursor.fetchone()
    if row is None:
        raise TaskNotFound(task_id)
    return _record(row)


# Sem alvo no ON CONFLICT: serve às duas chaves (associação, dia, horário) e, na dose de
# medicamento (017), (medicamento, dia, horário) pelo índice parcial `care_tasks_dose_unique`.
_INSERT = (
    "INSERT INTO care_tasks (id, kind, resident_id, assignment_id, template_id, template_version,"
    ' title, day, "time", scheduled_at, status, version, created_at, updated_at, medication_id)'
    " VALUES (%s, %s, %s, %s, %s, %s, NULL, %s, %s, %s, 'pending', 1, %s, %s, %s)"
    " ON CONFLICT DO NOTHING"
)


def _insert_args(new: NewTask, at: datetime) -> tuple[Any, ...]:
    return (
        str(uuid.uuid4()),
        "scheduled" if new.medication_id is None else "medication",
        new.resident_id,
        new.assignment_id,
        new.template_id,
        new.template_version,
        new.day,
        new.time,
        new.scheduled_at,
        at,
        at,
        new.medication_id,
    )


def _open_for(record: TaskRecord, actor_id: str, now: datetime, ttl: timedelta) -> None:
    if record.status != "pending":
        raise TaskClosed(record)
    lock = _active(record, now, ttl)
    if lock is not None and lock.holder_id != actor_id:
        raise TaskTaken(record)


async def _guidance(conn: AsyncConnection, record: TaskRecord) -> dict[str, Any]:
    """FR-012 (013): a orientação que vale agora: a deste horário, senão a da associação viva."""
    if record.note is not None:
        return {"guidance_text": record.note, "guidance_source": "task"}
    if record.assignment_id is not None:
        cursor = await conn.execute(
            "SELECT notes FROM care_assignments WHERE id = %s AND deleted_at IS NULL",
            (record.assignment_id,),
        )
        row = await cursor.fetchone()
        if row is not None and row["notes"]:
            return {"guidance_text": row["notes"], "guidance_source": "assignment"}
    return {"guidance_text": None, "guidance_source": None}


def _event_of(event: CareEvent, record: TaskRecord) -> CareEvent:
    return replace(
        event,
        resident_id=record.resident_id,
        assignment_id=record.assignment_id,
        task_id=record.id,
    )


class PostgresTaskStore:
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

    async def _on_unique(self, exc: UniqueViolation, event: CareEvent) -> None:
        constraint = exc.diag.constraint_name
        if constraint in (REQUEST_CONSTRAINT, NOTES_REQUEST_CONSTRAINT) and event.request_id:
            found = await self._events.find_request(event.request_id)
            if found is not None:
                raise RequestReplayed(found) from None
        raise exc

    async def _update(
        self, conn: AsyncConnection, record: TaskRecord, at: datetime, **changes: Any
    ) -> TaskRecord:
        """Grava as colunas pedidas, versão + 1, e devolve a linha nova."""
        columns = {"updated_at": at, **changes}
        assignments = ", ".join(f'"{name}" = %s' for name in columns)
        values = [
            Jsonb(v) if name in ("values", "alerts") and v is not None else v
            for name, v in columns.items()
        ]
        cursor = await conn.execute(
            f"UPDATE care_tasks SET {assignments}, version = version + 1 WHERE id = %s"
            f" RETURNING {_COLUMNS}",
            (*values, record.id),
        )
        row = await cursor.fetchone()
        assert row is not None
        return _record(row)

    async def _write(self, event: CareEvent, change) -> TaskRecord:
        """Transação com a tarefa travada; `change(conn, record)` devolve a linha nova ou None
        (nada a registrar). O evento entra junto quando houve mudança."""
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                result = await change(conn)
                if result is not None and result[1]:
                    await _insert_event(conn, _event_of(event, result[0]))
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return result[0]

    # Geração --------------------------------------------------------------------------------
    async def last_materialized(self) -> date | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute("SELECT max(day) AS day FROM care_task_days")
            row = await cursor.fetchone()
        return None if row is None else row["day"]

    async def materialize(self, day: date, tasks: Sequence[NewTask], *, at: datetime) -> None:
        async with self._pool.connection() as conn, conn.transaction():
            if tasks:
                async with conn.cursor() as cursor:
                    await cursor.executemany(_INSERT, [_insert_args(t, at) for t in tasks])
            await conn.execute(
                "INSERT INTO care_task_days (day, materialized_at) VALUES (%s, %s)"
                " ON CONFLICT (day) DO NOTHING",
                (day, at),
            )

    async def reconcile(
        self,
        assignment_id: str,
        *,
        after: datetime,
        now: datetime,
        ttl: timedelta,
        desired: Sequence[NewTask],
    ) -> None:
        await self._reconcile("assignment_id", assignment_id, after, now, ttl, desired)

    async def reconcile_doses(
        self,
        medication_id: str,
        *,
        after: datetime,
        now: datetime,
        ttl: timedelta,
        desired: Sequence[NewTask],
    ) -> None:
        """017: o mesmo `reconcile` para as doses de um medicamento."""
        await self._reconcile("medication_id", medication_id, after, now, ttl, desired)

    async def _reconcile(
        self,
        column: str,
        owner: str,
        after: datetime,
        now: datetime,
        ttl: timedelta,
        desired: Sequence[NewTask],
    ) -> None:
        assert column in ("assignment_id", "medication_id")
        wanted = {(n.day, n.time): n for n in desired if n.scheduled_at > after}
        async with self._pool.connection() as conn, conn.transaction():
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_tasks WHERE {column} = %s"
                " AND scheduled_at > %s ORDER BY scheduled_at FOR UPDATE",
                (owner, after),
            )
            for record in [_record(row) for row in await cursor.fetchall()]:
                if record.status not in ("pending", "cancelled") or _active(record, now, ttl):
                    wanted.pop((record.day, record.time), None)
                    continue
                new = wanted.pop((record.day, record.time), None)
                if new is not None:
                    if (
                        record.status != "pending"
                        or record.template_version != new.template_version
                    ):
                        await self._update(
                            conn,
                            record,
                            now,
                            status="pending",
                            template_version=new.template_version,
                            template_id=new.template_id,
                        )
                elif record.status == "pending":
                    await self._update(
                        conn,
                        record,
                        now,
                        status="cancelled",
                        lock_holder_id=None,
                        lock_holder_name=None,
                        lock_started_at=None,
                        lock_seen_at=None,
                    )
            for new in wanted.values():
                await conn.execute(_INSERT, _insert_args(new, now))

    # Leitura --------------------------------------------------------------------------------
    async def list_day(self, day: date) -> list[TaskRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_tasks WHERE day = %s ORDER BY scheduled_at, id::text",
                (day,),
            )
            rows = await cursor.fetchall()
        return [_record(row) for row in rows]

    async def doses(self, resident_id: str, *, start: date, end: date) -> list[TaskRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_tasks WHERE resident_id = %s"
                " AND kind = 'medication' AND day BETWEEN %s AND %s"
                " ORDER BY scheduled_at, id::text",
                (resident_id, start, end),
            )
            rows = await cursor.fetchall()
        return [_record(row) for row in rows]

    async def get(self, task_id: str) -> TaskRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_tasks WHERE id = %s", (task_id,)
            )
            row = await cursor.fetchone()
        return None if row is None else _record(row)

    async def records_for_resident(
        self, resident_id: str, *, before: tuple[datetime, str] | None, limit: int
    ) -> list[TaskRecord]:
        # 017: as doses de medicamento ficam fora da aba Cuidados
        query = (
            f"SELECT {_COLUMNS} FROM care_tasks WHERE resident_id = %s AND kind <> 'medication'"
            " AND status IN ('completed','skipped') AND done_at IS NOT NULL"
        )
        args: list[Any] = [resident_id]
        if before is not None:
            query += " AND (done_at, id::text) < (%s, %s)"
            args += [before[0], before[1]]
        query += " ORDER BY done_at DESC, id::text DESC LIMIT %s"
        args.append(limit)
        async with self._pool.connection() as conn:
            cursor = await conn.execute(query, args)
            rows = await cursor.fetchall()
        return [_record(row) for row in rows]

    async def corrections(self, task_id: str) -> list[Correction]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                'SELECT task_id, at, actor_id, actor_name, "before", "after"'
                " FROM care_task_corrections WHERE task_id = %s ORDER BY id",
                (task_id,),
            )
            rows = await cursor.fetchall()
        return [
            Correction(
                task_id=str(r["task_id"]),
                at=r["at"],
                actor_id=str(r["actor_id"]),
                actor_name=r["actor_name"],
                before=r["before"],
                after=r["after"],
            )
            for r in rows
        ]

    # Escritas condicionais ------------------------------------------------------------------
    async def claim(
        self,
        task_id: str,
        *,
        actor_id: str,
        actor_name: str,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            _open_for(record, actor_id, now, ttl)
            if _active(record, now, ttl) is not None:  # renovação: sem evento
                return await self._update(conn, record, now, lock_seen_at=now), False
            updated = await self._update(
                conn,
                record,
                now,
                lock_holder_id=actor_id,
                lock_holder_name=actor_name,
                lock_started_at=now,
                lock_seen_at=now,
            )
            return updated, True

        return await self._write(event, change)

    async def release(
        self,
        task_id: str,
        *,
        holder_id: str | None,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            held = _active(record, now, ttl)
            if held is None:
                return record, False
            if holder_id is not None and held.holder_id != holder_id:
                raise NotHolder(task_id)
            updated = await self._update(
                conn,
                record,
                now,
                lock_holder_id=None,
                lock_holder_name=None,
                lock_started_at=None,
                lock_seen_at=None,
            )
            return updated, True

        return await self._write(event, change)

    async def complete(
        self,
        task_id: str,
        *,
        actor_id: str,
        actor_name: str,
        now: datetime,
        ttl: timedelta,
        values: Mapping[str, Any],
        alerts: Mapping[str, str],
        event: CareEvent,
        observations: Sequence[NewObservation] = (),
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            _open_for(record, actor_id, now, ttl)
            updated = await self._update(
                conn,
                record,
                now,
                status="completed",
                lock_holder_id=None,
                lock_holder_name=None,
                lock_started_at=None,
                lock_seen_at=None,
                values=dict(values),
                alerts=dict(alerts),
                done_by_id=actor_id,
                done_by_name=actor_name,
                done_at=now,
                **await _guidance(conn, record),
            )
            await insert_observations(  # 015: na mesma transação (FR-021)
                conn, updated, observations, at=now, actor_id=actor_id, actor_name=actor_name
            )
            return updated, True

        return await self._write(event, change)

    async def skip(
        self,
        task_id: str,
        *,
        actor_id: str,
        actor_name: str,
        now: datetime,
        ttl: timedelta,
        reason: SkipReason,
        note: str | None,
        event: CareEvent,
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            _open_for(record, actor_id, now, ttl)
            updated = await self._update(
                conn,
                record,
                now,
                status="skipped",
                lock_holder_id=None,
                lock_holder_name=None,
                lock_started_at=None,
                lock_seen_at=None,
                done_by_id=actor_id,
                done_by_name=actor_name,
                done_at=now,
                skip_reason=reason,
                skip_note=note,
                **await _guidance(conn, record),
            )
            return updated, True

        return await self._write(event, change)

    async def undo_skip(
        self, task_id: str, *, expected_version: int, now: datetime, event: CareEvent
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            if record.status != "skipped":
                raise TaskClosed(record)
            if record.version != expected_version:
                raise TaskConflict(record)
            updated = await self._update(
                conn,
                record,
                now,
                status="pending",
                done_by_id=None,
                done_by_name=None,
                done_at=None,
                skip_reason=None,
                skip_note=None,
                guidance_text=None,
                guidance_source=None,
            )
            return updated, True

        return await self._write(event, change)

    async def correct(
        self,
        task_id: str,
        *,
        expected_version: int,
        actor_id: str,
        actor_name: str,
        now: datetime,
        values: Mapping[str, Any],
        alerts: Mapping[str, str],
        event: CareEvent,
        observations: Sequence[NewObservation] = (),
        replaced: Sequence[str] = (),
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            if record.status != "completed":
                raise TaskClosed(record)
            if record.version != expected_version:
                raise TaskConflict(record)
            await conn.execute(
                "INSERT INTO care_task_corrections (task_id, at, actor_id, actor_name,"
                ' "before", "after") VALUES (%s, %s, %s, %s, %s, %s)',
                (
                    task_id,
                    now,
                    actor_id,
                    actor_name,
                    Jsonb(dict(record.values or {})),
                    Jsonb(dict(values)),
                ),
            )
            updated = await self._update(
                conn, record, now, values=dict(values), alerts=dict(alerts)
            )
            # 015: `done_at` não muda, então a medida continua no lugar dela na série
            who = {"at": now, "actor_id": actor_id, "actor_name": actor_name}
            await supersede_observations(conn, task_id, replaced, **who)
            await insert_observations(conn, updated, observations, **who)
            return updated, True

        return await self._write(event, change)

    # Observação por horário (013) -----------------------------------------------------------
    async def set_note(
        self,
        task_id: str,
        *,
        expected_version: int,
        text: str | None,
        actor_id: str,
        actor_name: str,
        now: datetime,
        event: CareEvent,
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            if record.status != "pending":
                raise TaskClosed(record)
            if record.note_version != expected_version:
                raise TaskConflict(record)
            await conn.execute(
                'INSERT INTO care_task_notes (task_id, at, actor_id, actor_name, "before",'
                ' "after", request_id) VALUES (%s, %s, %s, %s, %s, %s, %s)',
                (record.id, now, actor_id, actor_name, record.note, text, event.request_id),
            )
            updated = await self._update(
                conn,
                record,
                now,
                note=text,
                note_by_id=actor_id if text is not None else None,
                note_by_name=actor_name if text is not None else None,
                note_at=now if text is not None else None,
                note_version=record.note_version + 1,
            )
            return updated, True

        return await self._write(event, change)

    async def note_changes(self, task_id: str) -> list[NoteChange]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                'SELECT task_id, at, actor_id, actor_name, "before", "after", request_id'
                " FROM care_task_notes WHERE task_id = %s ORDER BY id",
                (task_id,),
            )
            rows = await cursor.fetchall()
        return [
            NoteChange(
                task_id=str(r["task_id"]),
                at=r["at"],
                actor_id=str(r["actor_id"]),
                actor_name=r["actor_name"],
                before=r["before"],
                after=r["after"],
                request_id=_id(r["request_id"]),
            )
            for r in rows
        ]

    # Atividade pontual (US9) ----------------------------------------------------------------
    async def add_adhoc(self, new: NewAdhocTask, *, at: datetime, event: CareEvent) -> TaskRecord:
        await self._replayed(event)
        task_id = str(uuid.uuid4())
        lock = (new.added_by_id, new.added_by_name, at, at) if new.claim else (None,) * 4
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "INSERT INTO care_tasks (id, kind, resident_id, assignment_id, template_id,"
                    ' template_version, title, day, "time", scheduled_at, status,'
                    " lock_holder_id, lock_holder_name, lock_started_at, lock_seen_at,"
                    " added_by_id, added_by_name, version, created_at, updated_at)"
                    " VALUES (%s, 'adhoc', %s, NULL, %s, %s, %s, %s, %s, %s, 'pending',"
                    f" %s, %s, %s, %s, %s, %s, 1, %s, %s) RETURNING {_COLUMNS}",
                    (
                        task_id,
                        new.resident_id,
                        new.template_id,
                        new.template_version,
                        new.title,
                        new.day,
                        new.time,
                        new.scheduled_at,
                        *lock,
                        new.added_by_id,
                        new.added_by_name,
                        at,
                        at,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                record = _record(row)
                await _insert_event(conn, _event_of(event, record))
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return record

    async def cancel_adhoc(
        self,
        task_id: str,
        *,
        actor_id: str,
        now: datetime,
        ttl: timedelta,
        reason: str,
        event: CareEvent,
    ) -> TaskRecord:
        async def change(conn):
            record = await _locked(conn, task_id)
            if record.kind != "adhoc":
                raise TaskClosed(record)
            _open_for(record, actor_id, now, ttl)
            updated = await self._update(
                conn,
                record,
                now,
                status="cancelled",
                cancel_reason=reason,
                lock_holder_id=None,
                lock_holder_name=None,
                lock_started_at=None,
                lock_seen_at=None,
            )
            return updated, True

        return await self._write(event, change)

    async def open_adhoc(self, resident_id: str, *, after: datetime) -> list[TaskRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_tasks WHERE resident_id = %s AND kind = 'adhoc'"
                " AND status = 'pending' AND scheduled_at > %s ORDER BY scheduled_at, id",
                (resident_id, after),
            )
            return [_record(row) for row in await cursor.fetchall()]
