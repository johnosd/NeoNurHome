"""Ganchos da medicação na Rotina (017, D-001): fonte de doses e blocos para as linhas.

`app.care` só conhece os Protocols `TaskSource` e `DoseHooks` (`task_service.py`); estes objetos os
cumprem e são acoplados pelo runtime da medicação SÓ com o módulo ligado. Regras em
.sdd/specs/017-medicacao-residente/logic/doses.md §1 a §3 e logic/lifecycle.md §5.
"""

from collections.abc import Collection, Mapping, Sequence
from datetime import date, datetime, time
from typing import Any

from app.care.routine import LOCK_TTL, PausePeriod, house_instant
from app.care.schedule import local_now
from app.care.task_models import NewTask
from app.care.task_service import TaskSync
from app.medication import doses
from app.medication.models import MedRecord
from app.medication.rules import dose_record, nurse_only
from app.medication.store import MedicationStore


class MedicationTaskSource:
    """Doses dos medicamentos de horários fixos com agendamento ativo (FR-015)."""

    def __init__(self, store: MedicationStore, sync: TaskSync) -> None:
        self.store = store
        self.sync = sync

    async def _active(self, resident_id: str, cache: dict[str, bool]) -> bool:
        """Residente existe e não está arquivado (FR-029)."""
        if resident_id not in cache:
            resident = await self.sync.residents_store().get_resident(resident_id)
            cache[resident_id] = resident is not None and not resident.archived
        return cache[resident_id]

    async def desired(self, day: date, pauses: Sequence[PausePeriod]) -> list[NewTask]:
        found: list[NewTask] = []
        cache: dict[str, bool] = {}
        for med in await self.store.scheduled():
            if await self._active(med.resident_id, cache):
                found += doses.desired(med, day, after=med.created_at, pauses=pauses)
        return found

    async def reconcile(self, med: MedRecord, now: datetime) -> None:
        """Depois de criar, editar ou ligar o agendamento: só o que vem depois de agora."""
        desired: list[NewTask] = []
        if await self._active(med.resident_id, {}):
            today = local_now(now).date()
            after = max(now, med.created_at)
            desired = doses.desired(med, today, after=after, pauses=await self.sync.pauses())
        await self.sync.tasks.reconcile_doses(
            med.id, after=now, now=now, ttl=LOCK_TTL, desired=desired
        )

    async def close_today(self, med: MedRecord, now: datetime) -> None:
        """Encerrar hoje e desligar o agendamento (R-006): cancela as doses de hoje ainda
        pendentes OU atrasadas, sem reserva ativa; as registradas não mudam."""
        midnight = house_instant(local_now(now).date(), time(0, 0))
        await self.sync.tasks.reconcile_doses(
            med.id, after=midnight, now=now, ttl=LOCK_TTL, desired=[]
        )

    async def reconcile_resident(self, resident_id: str, now: datetime) -> None:
        """Arquivar (cancela as futuras) ou reativar (gera de novo a partir de agora)."""
        for med in await self.store.list_for_resident(resident_id):
            if med.state.kind == "scheduled":
                await self.reconcile(med, now)

    async def reconcile_all(self, now: datetime) -> None:
        """Pausa geral e retomada (US8)."""
        for med in await self.store.scheduled():
            await self.reconcile(med, now)


def block(med: MedRecord, caregiver_routes: Collection[str]) -> dict[str, Any]:
    state = med.state
    return {
        "id": med.id,
        "name": state.name,
        "strength": state.strength,
        "dose": state.dose,
        "route": state.route,
        "form": state.form,
        "nurseOnly": nurse_only(state.route, caregiver_routes),
    }


class MedicationDoseHooks:
    """Blocos `medication` das linhas da Rotina, pelo estado ATUAL do medicamento."""

    def __init__(self, store: MedicationStore, caregiver_routes: Collection[str]) -> None:
        self.store = store
        self.caregiver_routes = tuple(caregiver_routes)

    async def records(self, medication_ids: Collection[str]) -> list[MedRecord]:
        many = getattr(self.store, "many", None)  # PostgreSQL: uma consulta por lista (R-007)
        if many is not None:
            return list(await many(list(medication_ids)))
        found = [await self.store.get(i) for i in medication_ids]
        return [m for m in found if m is not None]

    async def blocks(self, medication_ids: Collection[str]) -> Mapping[str, dict[str, Any]]:
        return {m.id: block(m, self.caregiver_routes) for m in await self.records(medication_ids)}

    async def dose_records(self, task_ids: Collection[str]) -> Mapping[str, dict[str, Any]]:
        """020 (D-012): dose aplicada e motivo do registro vigente de cada dose."""
        many = getattr(self.store, "current_of_tasks", None)  # PostgreSQL: uma consulta só
        if many is not None:
            found = await many(list(task_ids))
        else:
            found = [
                a
                for i in task_ids
                for a in await self.store.administrations_of_task(i)
                if a.replaced_by_id is None
            ]
        return {a.task_id: value for a in found if a.task_id and (value := dose_record(a))}
