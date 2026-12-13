"""Porta de persistência da medicação (017). Protocol congelado pelo fake travado
`backend/tests/contracts/medication_fakes_017.py`: o `PostgresMedicationStore` cumpre os mesmos
casos (teste de conformidade nos dois).

O store não valida campos nem calcula agendamento, janela, via ou etiqueta: recebe do serviço o
que gravar e garante, em UMA transação, a condição de cada escrita (versão otimista, reserva da
dose, idempotência por `request_id` no mesmo `care_events` dos cuidados). Os eventos de medicação
entram em `care_events` (Logs, origem "care"); o store preenche `resident_id`, `medication_id`,
`prescription_id` e `task_id` do evento. Regras em logic/lifecycle.md e logic/doses.md.
"""

from collections.abc import Mapping
from datetime import datetime, timedelta
from typing import Protocol

from app.care.models import CareEvent, CareEventRecord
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


class MedNotFound(LookupError):
    pass


class MedConflict(Exception):
    """Versão otimista diferente."""

    def __init__(self, current: MedRecord) -> None:
        super().__init__("medication-changed")
        self.current = current


class PrescriptionNotFound(LookupError):
    """Receita inexistente, excluída ou de outro residente."""


class PrescriptionConflict(Exception):
    def __init__(self, current: PrescriptionRecord) -> None:
        super().__init__("prescription-changed")
        self.current = current


class PrescriptionInUse(Exception):
    """Receita com medicamento ligado não é excluída (FR-006)."""


class PrescriptionFileMissing(LookupError):
    """Arquivo inexistente ou de outro residente."""


class AdministrationNotFound(LookupError):
    pass


class AdministrationChanged(Exception):
    """O registro já foi corrigido por outro (só o vigente se corrige)."""

    def __init__(self, current: AdministrationRecord) -> None:
        super().__init__("administration-changed")
        self.current = current


class MedicationStore(Protocol):
    # Leitura -----------------------------------------------------------------------------
    async def list_for_resident(self, resident_id: str) -> list[MedRecord]:
        """Todos os medicamentos do residente (ativos, futuros e encerrados), por criação."""
        ...

    async def get(self, medication_id: str) -> MedRecord | None: ...

    async def scheduled(self) -> list[MedRecord]:
        """Todos os de horários fixos com agendamento ativo, de qualquer residente. Quem chama
        filtra residente arquivado, período e encerramento (logic/doses.md §1)."""
        ...

    async def history(self, medication_id: str) -> list[CareEventRecord]:
        """Eventos com este `medication_id`, do mais recente ao mais antigo (FR-025)."""
        ...

    async def changes(self, medication_id: str) -> list[MedChange]:
        """Antes e depois das mudanças deste medicamento, na ordem gravada."""
        ...

    async def prescriptions(self, resident_id: str) -> list[PrescriptionRecord]:
        """Receitas não excluídas do residente, por emissão decrescente."""
        ...

    async def get_prescription(self, prescription_id: str) -> PrescriptionRecord | None:
        """Também a excluída (`deleted`), para o histórico."""
        ...

    async def get_file(self, file_id: str) -> PrescriptionFile | None: ...

    async def administrations_for_medication(
        self, medication_id: str
    ) -> list[AdministrationRecord]:
        """Todos os registros (vigentes e substituídos), por (`given_at`, `recorded_at`)."""
        ...

    async def administrations_for_resident(
        self, resident_id: str, *, since: datetime, until: datetime
    ) -> list[AdministrationRecord]:
        """Registros com `since <= given_at < until` (grade do mês), na mesma ordem."""
        ...

    async def administrations_of_task(self, task_id: str) -> list[AdministrationRecord]:
        """O registro da dose e as correções, do mais antigo ao vigente."""
        ...

    async def get_administration(self, administration_id: str) -> AdministrationRecord | None: ...

    async def find_administration(self, request_id: str) -> AdministrationRecord | None:
        """Reenvio de registro ou correção (idempotência)."""
        ...

    # Escritas ----------------------------------------------------------------------------
    async def add_file(
        self, new: NewPrescriptionFile, *, request_id: str
    ) -> tuple[PrescriptionFile, bool]:
        """Grava o arquivo enviado; o mesmo `request_id` devolve o primeiro (`False`)."""
        ...

    async def create(
        self, new: NewMedication, *, at: datetime, actor_name: str, event: CareEvent
    ) -> MedRecord:
        """Cria (versão 1). Receita informada precisa existir, não excluída, do mesmo
        residente (`PrescriptionNotFound`)."""
        ...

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
        """Substitui o estado (editar, encerrar, ligar/desligar o agendamento), mais um
        `MedChange` e o evento, numa transação. `MedConflict` / `MedNotFound` /
        `PrescriptionNotFound`."""
        ...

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
        """Trocar dose (FR-011): grava `ended` no atual, cria o novo com `replaces_id` e liga
        `replaced_by_id`, numa transação. Devolve (antigo, novo)."""
        ...

    async def add_prescription(
        self, new: NewPrescription, *, at: datetime, actor_name: str, event: CareEvent
    ) -> PrescriptionRecord:
        """Arquivo do mesmo residente (`PrescriptionFileMissing`)."""
        ...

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
    ) -> PrescriptionRecord: ...

    async def delete_prescription(
        self,
        prescription_id: str,
        *,
        expected_version: int,
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> PrescriptionRecord:
        """Exclusão lógica; `PrescriptionInUse` se algum medicamento (mesmo encerrado) aponta
        para ela."""
        ...

    async def record_dose(
        self,
        task_id: str,
        new: NewAdministration,
        *,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> AdministrationRecord:
        """Dose da Rotina: tarefa `medication` `pending` e sem reserva ativa de outro
        (`TaskClosed`/`TaskTaken` de `app.care.task_store`) -> grava o registro e põe a tarefa em
        `completed` ("Sim") ou `skipped` ("Não"), reserva desfeita, numa transação."""
        ...

    async def record_prn(self, new: NewAdministration, *, event: CareEvent) -> AdministrationRecord:
        """Dose "se necessário" (sem tarefa)."""
        ...

    async def correct(
        self, administration_id: str, new: NewAdministration, *, now: datetime, event: CareEvent
    ) -> AdministrationRecord:
        """Só o registro vigente (`AdministrationChanged`). Grava o novo com `replaces_id` e,
        se houver tarefa, ajusta a situação dela ao novo resultado, numa transação."""
        ...
