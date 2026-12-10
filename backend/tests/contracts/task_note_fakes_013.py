"""Fakes travados de 013-observacao-por-horario. Não editar: a implementação cumpre.

`InMemoryNoteTaskStore` acrescenta ao store das tarefas (012 + extensão da atividade pontual) a
observação deste horário, com as mesmas regras que o `PostgresTaskStore` precisa seguir:

- `set_note` só em tarefa `pending` (qualquer reserva), versão própria (`note_version`),
  rastro só de anexar (`NoteChange`) e um evento `task_note_changed` na mesma operação;
- `note_changes(task_id)` devolve o rastro na ordem em que foi gravado;
- concluir ou marcar não realizado fotografa a orientação que valia (FR-012): a observação deste
  horário, senão a da associação viva; desfazer o não realizado apaga a fotografia.

`InMemoryLogsStore013` mostra o texto anterior e o novo no `detail` dos eventos
`task_note_changed` (Configurações › Logs) e aplica o filtro por residente também aos eventos de
cuidados, como o PostgreSQL (o fake da 010 os descartava com o filtro; emenda R-006, 2026-12-10).
"""

from dataclasses import replace
from datetime import datetime

from app.care.models import CareEvent
from app.care.task_models import NoteChange, TaskRecord
from app.care.task_store import TaskClosed, TaskConflict
from app.logs.store import LogEntry, LogQuery
from tests.care_task_fakes import InMemoryAdhocTaskStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore, InMemoryLogsStore011


class InMemoryNoteTaskStore(InMemoryAdhocTaskStore):
    def __init__(self, care, assignments: InMemoryAssignmentStore) -> None:
        super().__init__(care)
        self.assignments = assignments
        self.changes: list[NoteChange] = []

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
        self.care._replayed(event)
        record = self._task(task_id)
        if record.status != "pending":
            raise TaskClosed(record)
        if record.note_version != expected_version:
            raise TaskConflict(record)
        updated = self._put(
            record,
            now,
            note=text,
            note_by_id=actor_id if text is not None else None,
            note_by_name=actor_name if text is not None else None,
            note_at=now if text is not None else None,
            note_version=record.note_version + 1,
        )
        self.changes.append(
            NoteChange(
                task_id=record.id,
                at=now,
                actor_id=actor_id,
                actor_name=actor_name,
                before=record.note,
                after=text,
                request_id=event.request_id,
            )
        )
        self._log(event, updated)
        return updated

    async def note_changes(self, task_id: str) -> list[NoteChange]:
        return [change for change in self.changes if change.task_id == task_id]

    async def _guided(self, record: TaskRecord) -> TaskRecord:
        if record.note is not None:
            text, source = record.note, "task"
        else:
            assignment = (
                await self.assignments.get(record.assignment_id) if record.assignment_id else None
            )
            text = assignment.state.notes if assignment else None
            source = "assignment" if text else None
        updated = replace(record, guidance_text=text, guidance_source=source)
        self.tasks[record.id] = updated
        return updated

    async def complete(self, task_id: str, **kwargs) -> TaskRecord:
        return await self._guided(await super().complete(task_id, **kwargs))

    async def skip(self, task_id: str, **kwargs) -> TaskRecord:
        return await self._guided(await super().skip(task_id, **kwargs))

    async def undo_skip(self, task_id: str, **kwargs) -> TaskRecord:
        record = await super().undo_skip(task_id, **kwargs)
        updated = replace(record, guidance_text=None, guidance_source=None)
        self.tasks[record.id] = updated
        return updated


class InMemoryLogsStore013(InMemoryLogsStore011):
    """Logs da 011 com o texto anterior e o novo em `task_note_changed`."""

    def __init__(self, base, care, residents, tasks: InMemoryNoteTaskStore) -> None:
        super().__init__(base, care, residents)
        self.tasks = tasks

    def _care_entries(self) -> list[LogEntry]:
        entries = []
        for entry, record in zip(super()._care_entries(), self.care.events, strict=True):
            if record.event.type != "task_note_changed":
                entries.append(entry)
                continue
            change = next(c for c in self.tasks.changes if c.request_id == record.event.request_id)
            entries.append(replace(entry, detail={"before": change.before, "after": change.after}))
        return entries

    async def list_logs(self, query: LogQuery) -> list[LogEntry]:
        if query.resident_id is None:
            return await super().list_logs(query)
        found = await super().list_logs(replace(query, resident_id=None, limit=10**6))
        return [entry for entry in found if entry.resident_id == query.resident_id][: query.limit]
