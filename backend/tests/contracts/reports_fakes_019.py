"""Fakes travados de 019-historico-pdf-residente. Não editar: a implementação cumpre.

- `InMemoryReportTaskStore`: o store das tarefas com observações (015) e doses (017) juntos;
- `InMemoryReportReader`: a leitura do relatório (`app.reports.store.ReportReader`);
- `InMemoryReportStore`: o rastro da geração (`ReportStore`), um evento por `request_id`.
"""

from datetime import date

from app.reports.store import ReportEvent
from tests.contracts.medication_fakes_017 import InMemoryDoseTaskStore
from tests.contracts.variable_fakes_015 import InMemoryObservedTaskStore


class InMemoryReportTaskStore(InMemoryObservedTaskStore, InMemoryDoseTaskStore):
    pass


class InMemoryReportReader:
    def __init__(self, tasks: InMemoryReportTaskStore) -> None:
        self.store = tasks

    async def tasks(self, resident_id: str, *, start: date, end: date):
        found = [
            t
            for t in self.store.tasks.values()
            if t.resident_id == resident_id and start <= t.day <= end
        ]
        return sorted(found, key=lambda t: (t.scheduled_at, t.id))

    async def corrections(self, task_ids):
        found = {task_id: await self.store.corrections(task_id) for task_id in task_ids}
        return {task_id: rows for task_id, rows in found.items() if rows}

    async def observations(self, resident_id: str, *, start: date, end: date):
        ids = {t.id for t in await self.tasks(resident_id, start=start, end=end)}
        found = [o for o in self.store.observations if o.task_id in ids and o.superseded_at is None]
        return sorted(found, key=lambda o: (o.measured_at, o.id))


class InMemoryReportStore:
    def __init__(self) -> None:
        self.events: list[ReportEvent] = []

    async def add_event(self, event: ReportEvent) -> bool:
        if any(saved.request_id == event.request_id for saved in self.events):
            return False
        self.events.append(event)
        return True
