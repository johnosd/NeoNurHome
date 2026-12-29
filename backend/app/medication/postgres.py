"""`MedicationStore` sobre PostgreSQL (017), no MESMO pool do acesso e da Rotina.

Implementa exatamente o Protocol de `store.py`; o fake travado `medication_fakes_017.py` é a
especificação (`tests/test_medication_store_conformance.py` roda os mesmos casos nos dois):

* uma transação por operação: mudança, `med_changes` e evento em `care_events` juntos;
* `request_id` já aplicado → `RequestReplayed` antes de tudo (e pela violação do índice único);
* registrar e corrigir uma dose travam a tarefa (`SELECT … FOR UPDATE`) e a atualizam na mesma
  transação, com as condições de `claim`/`complete` da 012 (D-003);
* `med_administrations` e `med_changes` são só de anexar (trigger); o registro vigente é o que
  nenhum outro substitui (`replaced_by_id` calculado na leitura).
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import datetime, timedelta
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.care.models import CareEvent, CareEventRecord
from app.care.postgres import _EVENT_COLUMNS, REQUEST_CONSTRAINT, PostgresCareStore, _insert_event
from app.care.postgres import _event as _event_record
from app.care.schedule import schedule_from_json, schedule_json
from app.care.store import RequestReplayed
from app.care.task_models import TaskRecord
from app.care.task_postgres import _locked, _open_for
from app.medication.models import (
    AdministrationRecord,
    MedChange,
    MedRecord,
    MedState,
    NewAdministration,
    NewMedication,
    NewPrescription,
    NewPrescriptionFile,
    PrescriptionFile,
    PrescriptionRecord,
    PrescriptionState,
    Snapshot,
)
from app.medication.store import (
    AdministrationChanged,
    AdministrationNotFound,
    MedConflict,
    MedNotFound,
    PrescriptionConflict,
    PrescriptionFileMissing,
    PrescriptionInUse,
    PrescriptionNotFound,
)

_MED = (
    "id, resident_id, prescription_id, name, strength, form, route, dose, kind, schedule,"
    " in_routine, prn_when, prn_limit, starts_on, ends_on, ended_at, end_reason, guidance,"
    " dose_variable, dose_unit, dose_rule,"
    " replaces_id, replaced_by_id, version, created_at, created_by_name, updated_at,"
    " updated_by_name"
)
_STATE_COLUMNS = (
    "prescription_id",
    "name",
    "strength",
    "form",
    "route",
    "dose",
    "kind",
    "schedule",
    "in_routine",
    "prn_when",
    "prn_limit",
    "starts_on",
    "ends_on",
    "ended_at",
    "end_reason",
    "guidance",
    "dose_variable",
    "dose_unit",
    "dose_rule",
)
_PRESCRIPTION = (
    "id, resident_id, file_id, doctor, crm, issued_on, valid_until, notes, version, deleted_at,"
    " created_at, created_by_name, updated_at, updated_by_name"
)
_FILE = "id, resident_id, content_type, size, uploaded_at, uploaded_by_name"
_ADMIN = (
    "a.id, a.medication_id, a.resident_id, a.task_id, a.scheduled_at, a.given_at, a.outcome,"
    " a.note, a.actor_id, a.actor_name, a.recorded_at, a.med_name, a.med_strength, a.med_form,"
    " a.med_route, a.med_dose, a.request_id, a.replaces_id, a.applied_amount, a.applied_unit,"
    " a.reason,"
    " (SELECT b.id FROM med_administrations b WHERE b.replaces_id = a.id) AS replaced_by_id"
)
_ADMIN_REQUEST = "med_administrations_request_id_key"
_ADMIN_REPLACES = "med_administrations_replaces_id_key"


def _id(value: Any) -> str | None:
    return None if value is None else str(value)


def _state(row: Mapping[str, Any]) -> MedState:
    return MedState(
        name=row["name"],
        strength=row["strength"],
        form=row["form"],
        route=row["route"],
        dose=row["dose"],
        kind=row["kind"],
        schedule=None if row["schedule"] is None else schedule_from_json(row["schedule"]),
        in_routine=row["in_routine"],
        prn_when=row["prn_when"],
        prn_limit=row["prn_limit"],
        starts_on=row["starts_on"],
        ends_on=row["ends_on"],
        ended_at=row["ended_at"],
        end_reason=row["end_reason"],
        guidance=row["guidance"],
        prescription_id=_id(row["prescription_id"]),
        dose_variable=row["dose_variable"],
        dose_unit=row["dose_unit"],
        dose_rule=row["dose_rule"],
    )


def _med(row: Mapping[str, Any]) -> MedRecord:
    return MedRecord(
        id=str(row["id"]),
        resident_id=str(row["resident_id"]),
        version=row["version"],
        state=_state(row),
        replaces_id=_id(row["replaces_id"]),
        replaced_by_id=_id(row["replaced_by_id"]),
        created_at=row["created_at"],
        created_by_name=row["created_by_name"],
        updated_at=row["updated_at"],
        updated_by_name=row["updated_by_name"],
    )


def _state_values(state: MedState) -> list[Any]:
    return [
        state.prescription_id,
        state.name,
        state.strength,
        state.form,
        state.route,
        state.dose,
        state.kind,
        None if state.schedule is None else Jsonb(schedule_json(state.schedule)),
        state.in_routine,
        state.prn_when,
        state.prn_limit,
        state.starts_on,
        state.ends_on,
        state.ended_at,
        state.end_reason,
        state.guidance,
        state.dose_variable,
        state.dose_unit,
        state.dose_rule,
    ]


def _prescription(row: Mapping[str, Any]) -> PrescriptionRecord:
    return PrescriptionRecord(
        id=str(row["id"]),
        resident_id=str(row["resident_id"]),
        file_id=str(row["file_id"]),
        version=row["version"],
        state=PrescriptionState(
            doctor=row["doctor"],
            crm=row["crm"],
            issued_on=row["issued_on"],
            valid_until=row["valid_until"],
            notes=row["notes"],
        ),
        deleted=row["deleted_at"] is not None,
        created_at=row["created_at"],
        created_by_name=row["created_by_name"],
        updated_at=row["updated_at"],
        updated_by_name=row["updated_by_name"],
    )


def _file(row: Mapping[str, Any]) -> PrescriptionFile:
    return PrescriptionFile(
        id=str(row["id"]),
        resident_id=str(row["resident_id"]),
        content_type=row["content_type"],
        size=row["size"],
        uploaded_at=row["uploaded_at"],
        uploaded_by_name=row["uploaded_by_name"],
    )


def _admin(row: Mapping[str, Any]) -> AdministrationRecord:
    return AdministrationRecord(
        id=str(row["id"]),
        medication_id=str(row["medication_id"]),
        resident_id=str(row["resident_id"]),
        task_id=_id(row["task_id"]),
        scheduled_at=row["scheduled_at"],
        given_at=row["given_at"],
        outcome=row["outcome"],
        note=row["note"],
        actor_id=str(row["actor_id"]),
        actor_name=row["actor_name"],
        recorded_at=row["recorded_at"],
        snapshot=Snapshot(
            name=row["med_name"],
            strength=row["med_strength"],
            form=row["med_form"],
            route=row["med_route"],
            dose=row["med_dose"],
        ),
        request_id=_id(row["request_id"]),
        replaces_id=_id(row["replaces_id"]),
        replaced_by_id=_id(row["replaced_by_id"]),
        applied_amount=row["applied_amount"],
        applied_unit=row["applied_unit"],
        reason=row["reason"],
    )


def _chain(found: list[AdministrationRecord]) -> list[AdministrationRecord]:
    """Ordem de gravação sem coluna de sequência: cada registro antes de quem o substitui (no
    mesmo instante, `recorded_at` empata)."""
    by_id = {a.id: a for a in found}
    ordered: list[AdministrationRecord] = []
    for start in (a for a in found if a.replaces_id not in by_id):
        current: AdministrationRecord | None = start
        while current is not None and current not in ordered:
            ordered.append(current)
            current = by_id.get(current.replaced_by_id or "")
    return ordered + [a for a in found if a not in ordered]


async def _check_prescription(
    conn: AsyncConnection, resident_id: str, prescription_id: str | None
) -> None:
    if prescription_id is None:
        return
    cursor = await conn.execute(
        "SELECT resident_id, deleted_at FROM med_prescriptions WHERE id = %s", (prescription_id,)
    )
    row = await cursor.fetchone()
    if row is None or row["deleted_at"] is not None or str(row["resident_id"]) != resident_id:
        raise PrescriptionNotFound(prescription_id)


async def _check_file(conn: AsyncConnection, resident_id: str, file_id: str) -> None:
    cursor = await conn.execute(
        "SELECT resident_id FROM med_prescription_files WHERE id = %s", (file_id,)
    )
    row = await cursor.fetchone()
    if row is None or str(row["resident_id"]) != resident_id:
        raise PrescriptionFileMissing(file_id)


async def _insert_med(conn: AsyncConnection, new: NewMedication, at: datetime, name: str):
    columns = ", ".join(_STATE_COLUMNS)
    marks = ", ".join(["%s"] * len(_STATE_COLUMNS))
    cursor = await conn.execute(
        f"INSERT INTO med_requests (id, resident_id, replaces_id, version, created_at,"
        f" created_by_name, updated_at, updated_by_name, {columns})"
        f" VALUES (%s, %s, %s, 1, %s, %s, %s, %s, {marks}) RETURNING {_MED}",
        (
            str(uuid.uuid4()),
            new.resident_id,
            new.replaces_id,
            at,
            name,
            at,
            name,
            *_state_values(new.state),
        ),
    )
    row = await cursor.fetchone()
    assert row is not None
    return _med(row)


async def _locked_med(conn: AsyncConnection, medication_id: str) -> MedRecord:
    cursor = await conn.execute(
        f"SELECT {_MED} FROM med_requests WHERE id = %s FOR UPDATE", (medication_id,)
    )
    row = await cursor.fetchone()
    if row is None:
        raise MedNotFound(medication_id)
    return _med(row)


async def _update_med(
    conn: AsyncConnection,
    medication_id: str,
    state: MedState,
    at: datetime,
    actor_name: str,
    **extra: Any,
) -> MedRecord:
    columns = {**dict(zip(_STATE_COLUMNS, _state_values(state), strict=True)), **extra}
    assignments = ", ".join(f"{name} = %s" for name in columns)
    cursor = await conn.execute(
        f"UPDATE med_requests SET {assignments}, version = version + 1, updated_at = %s,"
        f" updated_by_name = %s WHERE id = %s RETURNING {_MED}",
        (*columns.values(), at, actor_name, medication_id),
    )
    row = await cursor.fetchone()
    assert row is not None
    return _med(row)


async def _insert_change(
    conn: AsyncConnection,
    *,
    medication_id: str | None,
    prescription_id: str | None,
    event: CareEvent,
    before: Mapping[str, object],
    after: Mapping[str, object],
) -> None:
    await conn.execute(
        "INSERT INTO med_changes (medication_id, prescription_id, at, actor_id, actor_name,"
        ' "before", "after", request_id) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)',
        (
            medication_id,
            prescription_id,
            event.at,
            event.actor_id,
            event.actor_name,
            Jsonb(dict(before)),
            Jsonb(dict(after)),
            event.request_id,
        ),
    )


async def _insert_admin(conn: AsyncConnection, new: NewAdministration) -> str:
    admin_id = str(uuid.uuid4())
    snap = new.snapshot
    await conn.execute(
        "INSERT INTO med_administrations (id, medication_id, resident_id, task_id, scheduled_at,"
        " given_at, outcome, note, actor_id, actor_name, recorded_at, med_name, med_strength,"
        " med_form, med_route, med_dose, replaces_id, request_id, applied_amount, applied_unit,"
        " reason) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,"
        " %s, %s, %s)",
        (
            admin_id,
            new.medication_id,
            new.resident_id,
            new.task_id,
            new.scheduled_at,
            new.given_at,
            new.outcome,
            new.note,
            new.actor_id,
            new.actor_name,
            new.recorded_at,
            snap.name,
            snap.strength,
            snap.form,
            snap.route,
            snap.dose,
            new.replaces_id,
            new.request_id,
            new.applied_amount,
            new.applied_unit,
            new.reason,
        ),
    )
    return admin_id


async def _read_admin(conn: AsyncConnection, admin_id: str) -> AdministrationRecord:
    cursor = await conn.execute(
        f"SELECT {_ADMIN} FROM med_administrations a WHERE a.id = %s", (admin_id,)
    )
    row = await cursor.fetchone()
    assert row is not None
    return _admin(row)


async def _mirror(
    conn: AsyncConnection,
    task: TaskRecord,
    outcome: str,
    note: str | None,
    at: datetime,
    who: tuple[str, str, datetime] | None,
) -> None:
    """Situação da tarefa da Rotina conforme o resultado vigente (D-003). `who` (autor e
    instante) só no primeiro registro; a correção mantém os do primeiro."""
    given = outcome == "given"
    columns: dict[str, Any] = {
        "status": "completed" if given else "skipped",
        "lock_holder_id": None,
        "lock_holder_name": None,
        "lock_started_at": None,
        "lock_seen_at": None,
        "values": Jsonb({"administered": True}) if given else None,
        "skip_reason": None if given else "other",
        "skip_note": None if given else note,
        "updated_at": at,
    }
    if who is not None:
        columns |= {"done_by_id": who[0], "done_by_name": who[1], "done_at": who[2]}
    assignments = ", ".join(f'"{name}" = %s' for name in columns)
    await conn.execute(
        f"UPDATE care_tasks SET {assignments}, version = version + 1 WHERE id = %s",
        (*columns.values(), task.id),
    )


class PostgresMedicationStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool
        self._events = PostgresCareStore(pool)  # mesmo registro de eventos (find_request)

    # Apoio ----------------------------------------------------------------------------------
    async def _replayed(self, *events: CareEvent) -> None:
        for event in events:
            if event.request_id is None:
                continue
            found = await self._events.find_request(event.request_id)
            if found is not None:
                raise RequestReplayed(found)

    async def _on_unique(self, exc: UniqueViolation, *events: CareEvent) -> None:
        constraint = exc.diag.constraint_name
        if constraint in (REQUEST_CONSTRAINT, _ADMIN_REQUEST):
            for event in events:
                if event.request_id is None:
                    continue
                found = await self._events.find_request(event.request_id)
                if found is not None:
                    raise RequestReplayed(found) from None
        raise exc

    async def _many(self, query: str, args: Sequence[Any]) -> list[Mapping[str, Any]]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(query, args)
            return list(await cursor.fetchall())

    async def _one(self, query: str, args: Sequence[Any]) -> Mapping[str, Any] | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(query, args)
            return await cursor.fetchone()

    # Leitura --------------------------------------------------------------------------------
    async def list_for_resident(self, resident_id: str) -> list[MedRecord]:
        rows = await self._many(
            f"SELECT {_MED} FROM med_requests WHERE resident_id = %s ORDER BY created_at, id",
            (resident_id,),
        )
        return [_med(r) for r in rows]

    async def get(self, medication_id: str) -> MedRecord | None:
        row = await self._one(f"SELECT {_MED} FROM med_requests WHERE id = %s", (medication_id,))
        return None if row is None else _med(row)

    async def many(self, medication_ids: Sequence[str]) -> list[MedRecord]:
        """Extra do PostgreSQL (não está no Protocol): os blocos da Rotina numa consulta (R-007)."""
        if not medication_ids:
            return []
        rows = await self._many(
            f"SELECT {_MED} FROM med_requests WHERE id = ANY(%s::uuid[])",
            (list(medication_ids),),
        )
        return [_med(r) for r in rows]

    async def scheduled(self) -> list[MedRecord]:
        rows = await self._many(
            f"SELECT {_MED} FROM med_requests WHERE kind = 'scheduled' AND in_routine"
            " ORDER BY created_at, id",
            (),
        )
        return [_med(r) for r in rows]

    async def history(self, medication_id: str) -> list[CareEventRecord]:
        rows = await self._many(
            f"SELECT {_EVENT_COLUMNS} FROM care_events WHERE medication_id = %s ORDER BY id DESC",
            (medication_id,),
        )
        return [_event_record(r) for r in rows]

    async def changes(self, medication_id: str) -> list[MedChange]:
        rows = await self._many(
            'SELECT medication_id, prescription_id, at, actor_name, "before", "after",'
            " request_id FROM med_changes WHERE medication_id = %s ORDER BY id",
            (medication_id,),
        )
        return [
            MedChange(
                medication_id=_id(r["medication_id"]),
                prescription_id=_id(r["prescription_id"]),
                at=r["at"],
                actor_name=r["actor_name"],
                before=r["before"],
                after=r["after"],
                request_id=_id(r["request_id"]),
            )
            for r in rows
        ]

    async def prescriptions(self, resident_id: str) -> list[PrescriptionRecord]:
        rows = await self._many(
            f"SELECT {_PRESCRIPTION} FROM med_prescriptions WHERE resident_id = %s"
            " AND deleted_at IS NULL ORDER BY issued_on DESC, created_at DESC",
            (resident_id,),
        )
        return [_prescription(r) for r in rows]

    async def get_prescription(self, prescription_id: str) -> PrescriptionRecord | None:
        row = await self._one(
            f"SELECT {_PRESCRIPTION} FROM med_prescriptions WHERE id = %s", (prescription_id,)
        )
        return None if row is None else _prescription(row)

    async def get_file(self, file_id: str) -> PrescriptionFile | None:
        row = await self._one(
            f"SELECT {_FILE} FROM med_prescription_files WHERE id = %s", (file_id,)
        )
        return None if row is None else _file(row)

    async def administrations_for_medication(
        self, medication_id: str
    ) -> list[AdministrationRecord]:
        rows = await self._many(
            f"SELECT {_ADMIN} FROM med_administrations a WHERE a.medication_id = %s"
            " ORDER BY a.given_at, a.recorded_at, a.replaces_id IS NOT NULL",
            (medication_id,),
        )
        return [_admin(r) for r in rows]

    async def administrations_for_resident(
        self, resident_id: str, *, since: datetime, until: datetime
    ) -> list[AdministrationRecord]:
        rows = await self._many(
            f"SELECT {_ADMIN} FROM med_administrations a WHERE a.resident_id = %s"
            " AND a.given_at >= %s AND a.given_at < %s"
            " ORDER BY a.given_at, a.recorded_at, a.replaces_id IS NOT NULL",
            (resident_id, since, until),
        )
        return [_admin(r) for r in rows]

    async def administrations_of_task(self, task_id: str) -> list[AdministrationRecord]:
        rows = await self._many(
            f"SELECT {_ADMIN} FROM med_administrations a WHERE a.task_id = %s"
            " ORDER BY a.recorded_at, a.id",
            (task_id,),
        )
        return _chain([_admin(r) for r in rows])

    async def current_of_tasks(self, task_ids: Sequence[str]) -> list[AdministrationRecord]:
        """Extra do PostgreSQL (não está no Protocol): o registro vigente de cada dose da Rotina
        numa consulta (020, D-012)."""
        if not task_ids:
            return []
        rows = await self._many(
            f"SELECT {_ADMIN} FROM med_administrations a WHERE a.task_id = ANY(%s::uuid[])"
            " AND NOT EXISTS (SELECT 1 FROM med_administrations b WHERE b.replaces_id = a.id)",
            (list(task_ids),),
        )
        return [_admin(r) for r in rows]

    async def get_administration(self, administration_id: str) -> AdministrationRecord | None:
        row = await self._one(
            f"SELECT {_ADMIN} FROM med_administrations a WHERE a.id = %s", (administration_id,)
        )
        return None if row is None else _admin(row)

    async def find_administration(self, request_id: str) -> AdministrationRecord | None:
        row = await self._one(
            f"SELECT {_ADMIN} FROM med_administrations a WHERE a.request_id = %s", (request_id,)
        )
        return None if row is None else _admin(row)

    # Escritas: arquivos e medicamentos --------------------------------------------------------
    async def add_file(
        self, new: NewPrescriptionFile, *, request_id: str
    ) -> tuple[PrescriptionFile, bool]:
        async with self._pool.connection() as conn, conn.transaction():
            cursor = await conn.execute(
                "INSERT INTO med_prescription_files (id, resident_id, content_type, size,"
                " request_id, uploaded_at, uploaded_by_name) VALUES (%s, %s, %s, %s, %s, %s, %s)"
                f" ON CONFLICT (request_id) DO NOTHING RETURNING {_FILE}",
                (
                    new.id,
                    new.resident_id,
                    new.content_type,
                    new.size,
                    request_id,
                    new.uploaded_at,
                    new.uploaded_by_name,
                ),
            )
            row = await cursor.fetchone()
            if row is not None:
                return _file(row), True
            cursor = await conn.execute(
                f"SELECT {_FILE} FROM med_prescription_files WHERE request_id = %s", (request_id,)
            )
            row = await cursor.fetchone()
        assert row is not None
        return _file(row), False

    async def create(
        self, new: NewMedication, *, at: datetime, actor_name: str, event: CareEvent
    ) -> MedRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                await _check_prescription(conn, new.resident_id, new.state.prescription_id)
                record = await _insert_med(conn, new, at, actor_name)
                await _insert_event(
                    conn, replace(event, resident_id=record.resident_id, medication_id=record.id)
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return record

    async def update(
        self,
        medication_id: str,
        *,
        expected_version: int,
        state: MedState,
        at: datetime,
        actor_name: str,
        event: CareEvent,
        before: Mapping[str, object],
        after: Mapping[str, object],
    ) -> MedRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked_med(conn, medication_id)
                if current.version != expected_version:
                    raise MedConflict(current)
                await _check_prescription(conn, current.resident_id, state.prescription_id)
                updated = await _update_med(conn, medication_id, state, at, actor_name)
                await _insert_change(
                    conn,
                    medication_id=medication_id,
                    prescription_id=None,
                    event=event,
                    before=before,
                    after=after,
                )
                await _insert_event(
                    conn, replace(event, resident_id=updated.resident_id, medication_id=updated.id)
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return updated

    async def replace(
        self,
        medication_id: str,
        *,
        expected_version: int,
        ended: MedState,
        new: NewMedication,
        at: datetime,
        actor_name: str,
        end_event: CareEvent,
        create_event: CareEvent,
    ) -> tuple[MedRecord, MedRecord]:
        await self._replayed(create_event, end_event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked_med(conn, medication_id)
                if current.version != expected_version:
                    raise MedConflict(current)
                await _check_prescription(conn, current.resident_id, new.state.prescription_id)
                created = await _insert_med(
                    conn,
                    NewMedication(current.resident_id, new.state, replaces_id=current.id),
                    at,
                    actor_name,
                )
                old = await _update_med(
                    conn, current.id, ended, at, actor_name, replaced_by_id=created.id
                )
                await _insert_event(
                    conn, replace(end_event, resident_id=old.resident_id, medication_id=old.id)
                )
                await _insert_event(
                    conn,
                    replace(
                        create_event, resident_id=created.resident_id, medication_id=created.id
                    ),
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, create_event, end_event)
            raise
        return old, created

    # Escritas: receitas -----------------------------------------------------------------------
    async def add_prescription(
        self, new: NewPrescription, *, at: datetime, actor_name: str, event: CareEvent
    ) -> PrescriptionRecord:
        await self._replayed(event)
        state = new.state
        try:
            async with self._pool.connection() as conn, conn.transaction():
                await _check_file(conn, new.resident_id, new.file_id)
                cursor = await conn.execute(
                    "INSERT INTO med_prescriptions (id, resident_id, file_id, doctor, crm,"
                    " issued_on, valid_until, notes, version, created_at, created_by_name,"
                    " updated_at, updated_by_name) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 1,"
                    f" %s, %s, %s, %s) RETURNING {_PRESCRIPTION}",
                    (
                        str(uuid.uuid4()),
                        new.resident_id,
                        new.file_id,
                        state.doctor,
                        state.crm,
                        state.issued_on,
                        state.valid_until,
                        state.notes,
                        at,
                        actor_name,
                        at,
                        actor_name,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                record = _prescription(row)
                await _insert_event(
                    conn,
                    replace(event, resident_id=record.resident_id, prescription_id=record.id),
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return record

    async def _locked_prescription(
        self, conn: AsyncConnection, prescription_id: str
    ) -> PrescriptionRecord:
        cursor = await conn.execute(
            f"SELECT {_PRESCRIPTION} FROM med_prescriptions WHERE id = %s FOR UPDATE",
            (prescription_id,),
        )
        row = await cursor.fetchone()
        if row is None or row["deleted_at"] is not None:
            raise PrescriptionNotFound(prescription_id)
        return _prescription(row)

    async def update_prescription(
        self,
        prescription_id: str,
        *,
        expected_version: int,
        state: PrescriptionState,
        file_id: str,
        at: datetime,
        actor_name: str,
        event: CareEvent,
        before: Mapping[str, object],
        after: Mapping[str, object],
    ) -> PrescriptionRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await self._locked_prescription(conn, prescription_id)
                if current.version != expected_version:
                    raise PrescriptionConflict(current)
                await _check_file(conn, current.resident_id, file_id)
                cursor = await conn.execute(
                    "UPDATE med_prescriptions SET file_id = %s, doctor = %s, crm = %s,"
                    " issued_on = %s, valid_until = %s, notes = %s, version = version + 1,"
                    " updated_at = %s, updated_by_name = %s WHERE id = %s"
                    f" RETURNING {_PRESCRIPTION}",
                    (
                        file_id,
                        state.doctor,
                        state.crm,
                        state.issued_on,
                        state.valid_until,
                        state.notes,
                        at,
                        actor_name,
                        prescription_id,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                updated = _prescription(row)
                await _insert_change(
                    conn,
                    medication_id=None,
                    prescription_id=prescription_id,
                    event=event,
                    before=before,
                    after=after,
                )
                await _insert_event(
                    conn,
                    replace(event, resident_id=updated.resident_id, prescription_id=updated.id),
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return updated

    async def delete_prescription(
        self,
        prescription_id: str,
        *,
        expected_version: int,
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> PrescriptionRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await self._locked_prescription(conn, prescription_id)
                if current.version != expected_version:
                    raise PrescriptionConflict(current)
                cursor = await conn.execute(
                    "SELECT 1 FROM med_requests WHERE prescription_id = %s LIMIT 1",
                    (prescription_id,),
                )
                if await cursor.fetchone() is not None:
                    raise PrescriptionInUse(prescription_id)
                cursor = await conn.execute(
                    "UPDATE med_prescriptions SET deleted_at = %s, version = version + 1,"
                    " updated_at = %s, updated_by_name = %s WHERE id = %s"
                    f" RETURNING {_PRESCRIPTION}",
                    (at, at, actor_name, prescription_id),
                )
                row = await cursor.fetchone()
                assert row is not None
                updated = _prescription(row)
                await _insert_event(
                    conn,
                    replace(event, resident_id=updated.resident_id, prescription_id=updated.id),
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return updated

    # Escritas: registros de dose --------------------------------------------------------------
    async def record_dose(
        self,
        task_id: str,
        new: NewAdministration,
        *,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> AdministrationRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                task = await _locked(conn, task_id)
                _open_for(task, new.actor_id, now, ttl)  # TaskClosed / TaskTaken
                admin_id = await _insert_admin(conn, new)
                await _mirror(
                    conn, task, new.outcome, new.note, now, (new.actor_id, new.actor_name, now)
                )
                await _insert_event(
                    conn,
                    replace(
                        event,
                        resident_id=task.resident_id,
                        medication_id=new.medication_id,
                        task_id=task.id,
                    ),
                )
                record = await _read_admin(conn, admin_id)
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return record

    async def record_prn(self, new: NewAdministration, *, event: CareEvent) -> AdministrationRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "SELECT 1 FROM med_requests WHERE id = %s", (new.medication_id,)
                )
                if await cursor.fetchone() is None:
                    raise MedNotFound(new.medication_id)
                admin_id = await _insert_admin(conn, new)
                await _insert_event(
                    conn,
                    replace(event, resident_id=new.resident_id, medication_id=new.medication_id),
                )
                record = await _read_admin(conn, admin_id)
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise
        return record

    async def correct(
        self,
        administration_id: str,
        new: NewAdministration,
        *,
        now: datetime,
        event: CareEvent,
    ) -> AdministrationRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    f"SELECT {_ADMIN} FROM med_administrations a WHERE a.id = %s FOR UPDATE",
                    (administration_id,),
                )
                row = await cursor.fetchone()
                if row is None:
                    raise AdministrationNotFound(administration_id)
                current = _admin(row)
                if current.replaced_by_id is not None:
                    raise AdministrationChanged(current)
                admin_id = await _insert_admin(conn, replace(new, replaces_id=current.id))
                if current.task_id is not None:
                    task = await _locked(conn, current.task_id)
                    await _mirror(conn, task, new.outcome, new.note, now, None)
                await _insert_event(
                    conn,
                    replace(
                        event,
                        resident_id=current.resident_id,
                        medication_id=current.medication_id,
                        task_id=current.task_id,
                    ),
                )
                record = await _read_admin(conn, admin_id)
        except UniqueViolation as exc:
            if exc.diag.constraint_name == _ADMIN_REPLACES:
                found = await self.get_administration(administration_id)
                assert found is not None
                raise AdministrationChanged(found) from None
            await self._on_unique(exc, event)
            raise
        return record
