"""Fakes em memória das associações de cuidado e dos Logs com residente (011). TRAVADO: não editar.

O fake do store é a especificação executável de `app/care/assignment_store.py`: o
`PostgresAssignmentStore` precisa passar nos mesmos casos de conformidade. Os eventos entram no
mesmo registro do catálogo (`InMemoryCareStore.events`), como em `care_events` no PostgreSQL:
o `request_id` é único entre os eventos do catálogo e das associações, e os ids são da mesma
sequência. "Usado" (FR-023 da 011, FR-030 da 010) acompanha as associações não excluídas.
"""

import uuid
from collections.abc import Mapping
from dataclasses import replace
from datetime import datetime

from app.care.assignment_models import AssignmentRecord, AssignmentState, NewAssignment
from app.care.assignment_store import AlreadyAssigned, AssignmentConflict, AssignmentNotFound
from app.care.models import CareEvent
from app.logs.store import LogEntry
from tests.contracts.care_fakes_010 import InMemoryCareStore, InMemoryLogsStore010
from tests.contracts.residents_fakes_006 import InMemoryResidentsStore


class InMemoryAssignmentStore:
    def __init__(self, care: InMemoryCareStore) -> None:
        self.care = care
        self.items: dict[str, AssignmentRecord] = {}
        self.deleted: set[str] = set()

    # Apoio interno ------------------------------------------------------------------------
    def _live(self) -> list[AssignmentRecord]:
        return [r for i, r in self.items.items() if i not in self.deleted]

    def _refresh_used(self, template_id: str) -> None:
        if any(r.template_id == template_id for r in self._live()):
            self.care.used.add(template_id)
        else:
            self.care.used.discard(template_id)

    def _record(self, assignment_id: str) -> AssignmentRecord:
        record = self.items.get(assignment_id)
        if record is None or assignment_id in self.deleted:
            raise AssignmentNotFound(assignment_id)
        return record

    # AssignmentStore ----------------------------------------------------------------------
    async def list_for_resident(self, resident_id: str) -> list[AssignmentRecord]:
        found = [r for r in self._live() if r.resident_id == resident_id]
        return sorted(found, key=lambda r: (r.created_at, r.id))

    async def get(self, assignment_id: str) -> AssignmentRecord | None:
        if assignment_id in self.deleted:
            return None
        return self.items.get(assignment_id)

    async def create(self, new: NewAssignment, event: CareEvent) -> AssignmentRecord:
        self.care._replayed(event)
        for record in self._live():
            if record.resident_id == new.resident_id and record.template_id == new.template_id:
                raise AlreadyAssigned(record.id)
        record = AssignmentRecord(
            id=str(uuid.uuid4()),
            resident_id=new.resident_id,
            template_id=new.template_id,
            version=1,
            state=new.state,
            created_at=new.at,
            updated_at=new.at,
            updated_by_name=new.actor_name,
        )
        self.items[record.id] = record
        self.care._append(replace(event, assignment_id=record.id))
        self._refresh_used(record.template_id)
        return record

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
        self.care._replayed(event)
        current = self._record(assignment_id)
        if current.version != expected_version:
            raise AssignmentConflict(current)
        record = replace(
            current,
            version=current.version + 1,
            state=state,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.items[assignment_id] = record
        self.care._append(replace(event, assignment_id=assignment_id))
        return record

    async def delete(self, assignment_id: str, *, event: CareEvent) -> None:
        self.care._replayed(event)
        record = self._record(assignment_id)
        self.deleted.add(assignment_id)
        self.care._append(replace(event, assignment_id=assignment_id))
        self._refresh_used(record.template_id)

    async def usage(self) -> Mapping[str, int]:
        counts: dict[str, int] = {}
        for record in self._live():
            counts[record.template_id] = counts.get(record.template_id, 0) + 1
        return counts


class InMemoryLogsStore011(InMemoryLogsStore010):
    """Logs da 010 com o residente nos eventos de associação (nome atual do cadastro)."""

    def __init__(self, base, care: InMemoryCareStore, residents: InMemoryResidentsStore) -> None:
        super().__init__(base, care)
        self.residents = residents

    def _care_entries(self) -> list[LogEntry]:
        entries = []
        for entry, record in zip(super()._care_entries(), self.care.events, strict=True):
            resident_id = record.event.resident_id
            if resident_id is None:
                entries.append(entry)
                continue
            resident = self.residents.residents.get(resident_id)
            name = resident.data.get("name") if resident else None
            entries.append(replace(entry, resident_id=resident_id, resident_name=name))
        return entries
