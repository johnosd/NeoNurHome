"""Fakes travados de 017-medicacao-residente. Não editar: a implementação cumpre.

`InMemoryDoseTaskStore` acrescenta às tarefas da Rotina (012 + pontual + 013) as doses de
medicamento, com as mesmas regras que o `PostgresTaskStore` precisa seguir:

- `materialize` grava `NewTask` com `medication_id` como tarefa `kind="medication"`, chave
  (medication_id, dia, hora), sem associação nem modelo (`template_version` 0);
- `reconcile_doses(medication_id, ...)` é o `reconcile` da 012 para as doses de um medicamento;
- `doses(resident_id, start, end)` lista as doses do residente no intervalo de dias;
- `records_for_resident` NÃO devolve doses (a aba Cuidados não as lista).

`InMemoryMedicationStore` é a especificação executável de `app/medication/store.py`. Os eventos
entram no mesmo registro do catálogo (`InMemoryCareStore.events`, como `care_events`): `request_id`
único entre todos. Registrar uma dose muda a tarefa da Rotina na mesma operação: "Sim" ->
`completed` com `values={"administered": True}`; "Não" -> `skipped` com `skip_reason="other"` e
`skip_note` = observação. A correção só vale para o registro vigente, grava um registro novo com
`replaces_id` e ajusta a situação da tarefa; autor e instante do primeiro registro ficam na tarefa.
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import date, datetime, timedelta

from app.care.models import CareEvent, CareEventRecord
from app.care.task_models import NewTask, TaskRecord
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
from tests.contracts.task_note_fakes_013 import InMemoryNoteTaskStore


def _active(record: TaskRecord, now: datetime, ttl: timedelta) -> bool:
    return record.lock is not None and now < record.lock.seen_at + ttl


class InMemoryDoseTaskStore(InMemoryNoteTaskStore):
    def _dose_key(self, medication_id: str, day: date, moment) -> TaskRecord | None:
        for record in self.tasks.values():
            if (record.medication_id, record.day, record.time) == (medication_id, day, moment):
                return record
        return None

    def _insert(self, new: NewTask, at: datetime) -> None:
        if new.medication_id is None:
            super()._insert(new, at)
            return
        if self._dose_key(new.medication_id, new.day, new.time) is not None:
            return
        record = TaskRecord(
            id=str(uuid.uuid4()),
            resident_id=new.resident_id,
            assignment_id=None,
            template_id=None,
            template_version=0,
            day=new.day,
            time=new.time,
            scheduled_at=new.scheduled_at,
            status="pending",
            lock=None,
            values=None,
            alerts={},
            done_by_id=None,
            done_by_name=None,
            done_at=None,
            skip_reason=None,
            skip_note=None,
            version=1,
            created_at=at,
            updated_at=at,
            kind="medication",
            medication_id=new.medication_id,
        )
        self.tasks[record.id] = record

    async def reconcile_doses(
        self,
        medication_id: str,
        *,
        after: datetime,
        now: datetime,
        ttl: timedelta,
        desired: Sequence[NewTask],
    ) -> None:
        wanted = {(n.day, n.time): n for n in desired if n.scheduled_at > after}
        for record in list(self.tasks.values()):
            if record.medication_id != medication_id or record.scheduled_at <= after:
                continue
            if record.status not in ("pending", "cancelled") or _active(record, now, ttl):
                wanted.pop((record.day, record.time), None)
                continue
            new = wanted.pop((record.day, record.time), None)
            if new is not None:
                if record.status != "pending":
                    self._put(record, now, status="pending")
            elif record.status == "pending":
                self._put(record, now, status="cancelled", lock=None)
        for new in wanted.values():
            self._insert(new, now)

    async def doses(self, resident_id: str, *, start: date, end: date) -> list[TaskRecord]:
        found = [
            r
            for r in self.tasks.values()
            if r.kind == "medication" and r.resident_id == resident_id and start <= r.day <= end
        ]
        return sorted(found, key=lambda r: (r.scheduled_at, r.id))

    async def records_for_resident(
        self, resident_id: str, *, before: tuple[datetime, str] | None, limit: int
    ) -> list[TaskRecord]:
        found = [
            r
            for r in self.tasks.values()
            if r.resident_id == resident_id
            and r.kind != "medication"
            and r.status in ("completed", "skipped")
            and r.done_at is not None
            and (before is None or (r.done_at, r.id) < before)
        ]
        found.sort(key=lambda r: (r.done_at, r.id), reverse=True)
        return found[:limit]


class InMemoryMedicationStore:
    def __init__(self, care, tasks: InMemoryDoseTaskStore) -> None:
        self.care = care
        self.tasks = tasks
        self.meds: dict[str, MedRecord] = {}
        self.prescriptions_by_id: dict[str, PrescriptionRecord] = {}
        self.files: dict[str, PrescriptionFile] = {}
        self.file_requests: dict[str, str] = {}
        self.admins: dict[str, AdministrationRecord] = {}  # em ordem de gravação
        self.changes_log: list[MedChange] = []

    # Apoio interno ------------------------------------------------------------------------
    def _log(self, event: CareEvent, **refs) -> None:
        self.care._append(replace(event, **refs))

    def _med(self, medication_id: str) -> MedRecord:
        record = self.meds.get(medication_id)
        if record is None:
            raise MedNotFound(medication_id)
        return record

    def _check_prescription(self, resident_id: str, prescription_id: str | None) -> None:
        if prescription_id is None:
            return
        found = self.prescriptions_by_id.get(prescription_id)
        if found is None or found.deleted or found.resident_id != resident_id:
            raise PrescriptionNotFound(prescription_id)

    def _view(self, record: AdministrationRecord) -> AdministrationRecord:
        by = next((a.id for a in self.admins.values() if a.replaces_id == record.id), None)
        return replace(record, replaced_by_id=by)

    def _admin(self, new: NewAdministration) -> AdministrationRecord:
        record = AdministrationRecord(
            id=str(uuid.uuid4()),
            medication_id=new.medication_id,
            resident_id=new.resident_id,
            task_id=new.task_id,
            scheduled_at=new.scheduled_at,
            given_at=new.given_at,
            outcome=new.outcome,
            note=new.note,
            actor_id=new.actor_id,
            actor_name=new.actor_name,
            recorded_at=new.recorded_at,
            snapshot=new.snapshot,
            request_id=new.request_id,
            replaces_id=new.replaces_id,
            replaced_by_id=None,
        )
        self.admins[record.id] = record
        return record

    @staticmethod
    def _order(found: list[AdministrationRecord]) -> list[AdministrationRecord]:
        return sorted(found, key=lambda a: (a.given_at, a.recorded_at))

    # Leitura ------------------------------------------------------------------------------
    async def list_for_resident(self, resident_id: str) -> list[MedRecord]:
        found = [m for m in self.meds.values() if m.resident_id == resident_id]
        return sorted(found, key=lambda m: m.created_at)

    async def get(self, medication_id: str) -> MedRecord | None:
        return self.meds.get(medication_id)

    async def scheduled(self) -> list[MedRecord]:
        return [m for m in self.meds.values() if m.state.kind == "scheduled" and m.state.in_routine]

    async def history(self, medication_id: str) -> list[CareEventRecord]:
        found = [r for r in self.care.events if r.event.medication_id == medication_id]
        return list(reversed(found))

    async def changes(self, medication_id: str) -> list[MedChange]:
        return [c for c in self.changes_log if c.medication_id == medication_id]

    async def prescriptions(self, resident_id: str) -> list[PrescriptionRecord]:
        found = [
            p
            for p in self.prescriptions_by_id.values()
            if p.resident_id == resident_id and not p.deleted
        ]
        return sorted(found, key=lambda p: p.state.issued_on, reverse=True)

    async def get_prescription(self, prescription_id: str) -> PrescriptionRecord | None:
        return self.prescriptions_by_id.get(prescription_id)

    async def get_file(self, file_id: str) -> PrescriptionFile | None:
        return self.files.get(file_id)

    async def administrations_for_medication(
        self, medication_id: str
    ) -> list[AdministrationRecord]:
        found = [self._view(a) for a in self.admins.values() if a.medication_id == medication_id]
        return self._order(found)

    async def administrations_for_resident(
        self, resident_id: str, *, since: datetime, until: datetime
    ) -> list[AdministrationRecord]:
        found = [
            self._view(a)
            for a in self.admins.values()
            if a.resident_id == resident_id and since <= a.given_at < until
        ]
        return self._order(found)

    async def administrations_of_task(self, task_id: str) -> list[AdministrationRecord]:
        return [self._view(a) for a in self.admins.values() if a.task_id == task_id]

    async def get_administration(self, administration_id: str) -> AdministrationRecord | None:
        found = self.admins.get(administration_id)
        return self._view(found) if found is not None else None

    async def find_administration(self, request_id: str) -> AdministrationRecord | None:
        for record in self.admins.values():
            if record.request_id == request_id:
                return self._view(record)
        return None

    # Escritas: arquivos e medicamentos ----------------------------------------------------
    async def add_file(
        self, new: NewPrescriptionFile, *, request_id: str
    ) -> tuple[PrescriptionFile, bool]:
        existing = self.file_requests.get(request_id)
        if existing is not None:
            return self.files[existing], False
        record = PrescriptionFile(
            id=new.id,
            resident_id=new.resident_id,
            content_type=new.content_type,
            size=new.size,
            uploaded_at=new.uploaded_at,
            uploaded_by_name=new.uploaded_by_name,
        )
        self.files[record.id] = record
        self.file_requests[request_id] = record.id
        return record, True

    async def create(
        self, new: NewMedication, *, at: datetime, actor_name: str, event: CareEvent
    ) -> MedRecord:
        self.care._replayed(event)
        self._check_prescription(new.resident_id, new.state.prescription_id)
        record = MedRecord(
            id=str(uuid.uuid4()),
            resident_id=new.resident_id,
            version=1,
            state=new.state,
            replaces_id=new.replaces_id,
            replaced_by_id=None,
            created_at=at,
            created_by_name=actor_name,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.meds[record.id] = record
        self._log(event, resident_id=record.resident_id, medication_id=record.id)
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
        self.care._replayed(event)
        current = self._med(medication_id)
        if current.version != expected_version:
            raise MedConflict(current)
        self._check_prescription(current.resident_id, state.prescription_id)
        updated = replace(
            current,
            version=current.version + 1,
            state=state,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.meds[medication_id] = updated
        self.changes_log.append(
            MedChange(
                medication_id=medication_id,
                prescription_id=None,
                at=at,
                actor_name=actor_name,
                before=dict(before),
                after=dict(after),
                request_id=event.request_id,
            )
        )
        self._log(event, resident_id=updated.resident_id, medication_id=medication_id)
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
        self.care._replayed(create_event)
        self.care._replayed(end_event)
        current = self._med(medication_id)
        if current.version != expected_version:
            raise MedConflict(current)
        self._check_prescription(current.resident_id, new.state.prescription_id)
        created = MedRecord(
            id=str(uuid.uuid4()),
            resident_id=current.resident_id,
            version=1,
            state=new.state,
            replaces_id=current.id,
            replaced_by_id=None,
            created_at=at,
            created_by_name=actor_name,
            updated_at=at,
            updated_by_name=actor_name,
        )
        old = replace(
            current,
            version=current.version + 1,
            state=ended,
            replaced_by_id=created.id,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.meds[old.id] = old
        self.meds[created.id] = created
        self._log(end_event, resident_id=old.resident_id, medication_id=old.id)
        self._log(create_event, resident_id=created.resident_id, medication_id=created.id)
        return old, created

    # Escritas: receitas -------------------------------------------------------------------
    async def add_prescription(
        self, new: NewPrescription, *, at: datetime, actor_name: str, event: CareEvent
    ) -> PrescriptionRecord:
        self.care._replayed(event)
        file = self.files.get(new.file_id)
        if file is None or file.resident_id != new.resident_id:
            raise PrescriptionFileMissing(new.file_id)
        record = PrescriptionRecord(
            id=str(uuid.uuid4()),
            resident_id=new.resident_id,
            file_id=new.file_id,
            version=1,
            state=new.state,
            deleted=False,
            created_at=at,
            created_by_name=actor_name,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.prescriptions_by_id[record.id] = record
        self._log(event, resident_id=record.resident_id, prescription_id=record.id)
        return record

    def _live_prescription(self, prescription_id: str) -> PrescriptionRecord:
        found = self.prescriptions_by_id.get(prescription_id)
        if found is None or found.deleted:
            raise PrescriptionNotFound(prescription_id)
        return found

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
        self.care._replayed(event)
        current = self._live_prescription(prescription_id)
        if current.version != expected_version:
            raise PrescriptionConflict(current)
        file = self.files.get(file_id)
        if file is None or file.resident_id != current.resident_id:
            raise PrescriptionFileMissing(file_id)
        updated = replace(
            current,
            version=current.version + 1,
            state=state,
            file_id=file_id,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.prescriptions_by_id[prescription_id] = updated
        self.changes_log.append(
            MedChange(
                medication_id=None,
                prescription_id=prescription_id,
                at=at,
                actor_name=actor_name,
                before=dict(before),
                after=dict(after),
                request_id=event.request_id,
            )
        )
        self._log(event, resident_id=updated.resident_id, prescription_id=prescription_id)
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
        self.care._replayed(event)
        current = self._live_prescription(prescription_id)
        if current.version != expected_version:
            raise PrescriptionConflict(current)
        if any(m.state.prescription_id == prescription_id for m in self.meds.values()):
            raise PrescriptionInUse(prescription_id)
        updated = replace(
            current,
            version=current.version + 1,
            deleted=True,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.prescriptions_by_id[prescription_id] = updated
        self._log(event, resident_id=updated.resident_id, prescription_id=prescription_id)
        return updated

    # Escritas: registros de dose ----------------------------------------------------------
    def _mirror(self, task: TaskRecord, outcome: str, note: str | None, at: datetime, **who):
        """Situação da tarefa da Rotina conforme o resultado vigente."""
        if outcome == "given":
            return self.tasks._put(
                task,
                at,
                status="completed",
                lock=None,
                values={"administered": True},
                skip_reason=None,
                skip_note=None,
                **who,
            )
        return self.tasks._put(
            task,
            at,
            status="skipped",
            lock=None,
            values=None,
            skip_reason="other",
            skip_note=note,
            **who,
        )

    async def record_dose(
        self,
        task_id: str,
        new: NewAdministration,
        *,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> AdministrationRecord:
        self.care._replayed(event)
        task = self.tasks._task(task_id)
        self.tasks._open_for(task, new.actor_id, now, ttl)
        record = self._admin(new)
        self._mirror(
            task,
            new.outcome,
            new.note,
            now,
            done_by_id=new.actor_id,
            done_by_name=new.actor_name,
            done_at=now,
        )
        self._log(
            event,
            resident_id=task.resident_id,
            medication_id=new.medication_id,
            task_id=task.id,
        )
        return self._view(record)

    async def record_prn(self, new: NewAdministration, *, event: CareEvent) -> AdministrationRecord:
        self.care._replayed(event)
        self._med(new.medication_id)
        record = self._admin(new)
        self._log(event, resident_id=new.resident_id, medication_id=new.medication_id)
        return self._view(record)

    async def correct(
        self,
        administration_id: str,
        new: NewAdministration,
        *,
        now: datetime,
        event: CareEvent,
    ) -> AdministrationRecord:
        self.care._replayed(event)
        current = self.admins.get(administration_id)
        if current is None:
            raise AdministrationNotFound(administration_id)
        current = self._view(current)
        if current.replaced_by_id is not None:
            raise AdministrationChanged(current)
        record = self._admin(replace(new, replaces_id=current.id))
        if current.task_id is not None:
            task = self.tasks._task(current.task_id)
            self._mirror(task, new.outcome, new.note, now)
        self._log(
            event,
            resident_id=current.resident_id,
            medication_id=current.medication_id,
            task_id=current.task_id,
        )
        return self._view(record)
