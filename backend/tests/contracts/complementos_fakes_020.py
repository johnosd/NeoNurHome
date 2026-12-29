"""Fakes travados de 020-complementos-registro. Não editar: a implementação cumpre.

Estendem os fakes TRAVADOS das features anteriores por herança, sem editá-los:

- `InMemoryMedicationStore020`: o registro de dose guarda também a dose aplicada, a unidade e o
  motivo (os campos novos de `NewAdministration`); o resto é o fake da 017.
- `InMemoryResidentsStore020`: a criação atribui o prontuário sequencial (1, 2, 3...), que a
  edição, o arquivamento e a reativação preservam (`replace` do fake da 006).
- `InMemoryRegistrationStore`: registro profissional só de anexar por conta, com o evento
  `registration_changed` no mesmo `audit` do fake da 004.
- `InMemoryAssessmentStore`: avaliações de enfermagem com versões só de anexar; os eventos
  entram no `history` do fake de residentes (mesmo espaço de `request_id`).
- `InMemoryShiftStore`: configuração de plantões só de anexar; o evento `shifts_changed` entra
  nos `events` do fake de cuidados (mesmo espaço de `request_id`).
"""

import uuid
from collections.abc import Mapping
from dataclasses import replace
from datetime import date, datetime
from typing import Any

from app.access.models import AuditEvent
from app.access.registrations import Registration, RegistrationRecord
from app.care.models import CareEvent
from app.care.shifts import Shift, ShiftConfig, ShiftsConflict
from app.medication.models import AdministrationRecord, NewAdministration
from app.residents.assessments import (
    AssessmentConflict,
    AssessmentNotFound,
    AssessmentRecord,
    AssessmentVersion,
    Measure,
    NewAssessment,
)
from app.residents.models import HistoryEvent, NewResident, ResidentRecord
from tests.contracts.access_fakes_004 import InMemoryAccessStore
from tests.contracts.medication_fakes_017 import InMemoryMedicationStore
from tests.contracts.residents_fakes_006 import InMemoryResidentsStore


class InMemoryMedicationStore020(InMemoryMedicationStore):
    def _admin(self, new: NewAdministration) -> AdministrationRecord:
        record = replace(
            super()._admin(new),
            applied_amount=new.applied_amount,
            applied_unit=new.applied_unit,
            reason=new.reason,
        )
        self.admins[record.id] = record
        return record


class InMemoryResidentsStore020(InMemoryResidentsStore):
    def __init__(self) -> None:
        super().__init__()
        self.last_number = 0

    async def create_resident(self, new: NewResident, event: HistoryEvent) -> ResidentRecord:
        record = await super().create_resident(new, event)
        self.last_number += 1
        numbered = replace(record, record_number=self.last_number)
        self.residents[record.id] = numbered
        return numbered


class InMemoryRegistrationStore:
    def __init__(self, accounts: InMemoryAccessStore) -> None:
        self.accounts = accounts
        self.rows: list[RegistrationRecord] = []

    def _latest(self, account_id: str) -> RegistrationRecord | None:
        found = [r for r in self.rows if r.account_id == account_id]
        return found[-1] if found else None

    async def current(self, account_ids: list[str] | None = None) -> Mapping[str, Registration]:
        result: dict[str, Registration] = {}
        for row in self.rows:
            if account_ids is None or row.account_id in account_ids:
                if row.registration is None:
                    result.pop(row.account_id, None)
                else:
                    result[row.account_id] = row.registration
        return result

    async def at(self, account_id: str, instant: datetime) -> Registration | None:
        found = [r for r in self.rows if r.account_id == account_id and r.at <= instant]
        return found[-1].registration if found else None

    async def history(self, account_id: str) -> list[RegistrationRecord]:
        return [r for r in self.rows if r.account_id == account_id]

    async def set(
        self,
        account_id: str,
        registration: Registration | None,
        *,
        at: datetime,
        actor_id: str,
        actor_name: str,
        audit: AuditEvent,
    ) -> RegistrationRecord:
        latest = self._latest(account_id)
        if (latest.registration if latest else None) == registration:
            # sem mudança: nada gravado, nada auditado
            return latest or RegistrationRecord(account_id, None, at, actor_id, actor_name)
        row = RegistrationRecord(account_id, registration, at, actor_id, actor_name)
        self.rows.append(row)
        await self.accounts.append_audit(audit)
        return row


class InMemoryAssessmentStore:
    def __init__(self, residents: InMemoryResidentsStore) -> None:
        self.residents = residents
        self.records: dict[str, AssessmentRecord] = {}
        self.all_versions: dict[str, list[AssessmentVersion]] = {}

    async def list_for_resident(self, resident_id: str) -> list[AssessmentRecord]:
        return [r for r in self.records.values() if r.resident_id == resident_id]

    async def get(self, assessment_id: str) -> AssessmentRecord | None:
        return self.records.get(assessment_id)

    async def versions(self, assessment_id: str) -> list[AssessmentVersion]:
        return list(self.all_versions.get(assessment_id, []))

    async def find_request(self, request_id: str) -> AssessmentRecord | None:
        for assessment_id, versions in self.all_versions.items():
            if any(v.request_id == request_id for v in versions):
                return self.records[assessment_id]
        return None

    async def create(self, new: NewAssessment, *, event: HistoryEvent) -> AssessmentRecord:
        self.residents._replayed(event)
        assessment_id = str(uuid.uuid4())
        version = AssessmentVersion(
            assessment_id=assessment_id,
            version=1,
            assessed_on=new.assessed_on,
            data=dict(new.data),
            measures=tuple(new.measures),
            actor_id=new.actor_id,
            actor_name=new.actor_name,
            actor_registration=new.actor_registration,
            recorded_at=new.recorded_at,
            request_id=new.request_id,
        )
        record = AssessmentRecord(
            id=assessment_id,
            resident_id=new.resident_id,
            current=version,
            created_at=new.recorded_at,
            created_by_name=new.actor_name,
        )
        self.records[assessment_id] = record
        self.all_versions[assessment_id] = [version]
        self.residents._append(event)
        return record

    async def correct(
        self,
        assessment_id: str,
        *,
        expected_version: int,
        assessed_on: date,
        data: Mapping[str, Any],
        measures: tuple[Measure, ...],
        actor_id: str,
        actor_name: str,
        actor_registration: str | None,
        recorded_at: datetime,
        request_id: str,
        event: HistoryEvent,
    ) -> AssessmentRecord:
        self.residents._replayed(event)
        current = self.records.get(assessment_id)
        if current is None:
            raise AssessmentNotFound(assessment_id)
        if current.current.version != expected_version:
            raise AssessmentConflict(current)
        version = AssessmentVersion(
            assessment_id=assessment_id,
            version=expected_version + 1,
            assessed_on=assessed_on,
            data=dict(data),
            measures=tuple(measures),
            actor_id=actor_id,
            actor_name=actor_name,
            actor_registration=actor_registration,
            recorded_at=recorded_at,
            request_id=request_id,
        )
        record = replace(current, current=version)
        self.records[assessment_id] = record
        self.all_versions[assessment_id].append(version)
        self.residents._append(event)
        return record


class InMemoryShiftStore:
    def __init__(self, care) -> None:
        self.care = care  # InMemoryCareStore (010)
        self.configs: list[ShiftConfig] = []

    async def current(self) -> ShiftConfig:
        if not self.configs:
            return ShiftConfig(shifts=(), version=0, at=None, by_name=None)
        return self.configs[-1]

    async def save(
        self,
        shifts: tuple[Shift, ...],
        *,
        expected_version: int,
        at: datetime,
        actor_id: str,
        actor_name: str,
        event: CareEvent,
    ) -> ShiftConfig:
        self.care._replayed(event)
        current = await self.current()
        if current.version != expected_version:
            raise ShiftsConflict(current)
        config = ShiftConfig(
            shifts=tuple(shifts), version=current.version + 1, at=at, by_name=actor_name
        )
        self.configs.append(config)
        self.care._append(event)
        return config
