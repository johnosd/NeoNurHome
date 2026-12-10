"""Fake em memória das tarefas da Rotina (012). TRAVADO: não editar.

É a especificação executável de `app/care/task_store.py`: o `PostgresTaskStore` precisa passar
nos mesmos casos de conformidade. Os eventos entram no mesmo registro do catálogo e das
associações (`InMemoryCareStore.events`), como em `care_events`: `request_id` único entre todos,
ids da mesma sequência. A reserva é "ativa" enquanto `now < lock.seen_at + ttl`.
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import Any

from app.care.models import CareEvent
from app.care.task_models import Correction, Lock, NewTask, SkipReason, TaskRecord
from app.care.task_store import NotHolder, TaskClosed, TaskConflict, TaskNotFound, TaskTaken
from tests.contracts.care_fakes_010 import InMemoryCareStore


def _active(record: TaskRecord, now: datetime, ttl: timedelta) -> Lock | None:
    lock = record.lock
    return lock if lock is not None and now < lock.seen_at + ttl else None


class InMemoryTaskStore:
    def __init__(self, care: InMemoryCareStore) -> None:
        self.care = care
        self.tasks: dict[str, TaskRecord] = {}
        self.days: set[date] = set()
        self.history: list[Correction] = []

    # Apoio interno ------------------------------------------------------------------------
    def _key(self, assignment_id: str, day: date, moment) -> TaskRecord | None:
        for record in self.tasks.values():
            if (record.assignment_id, record.day, record.time) == (assignment_id, day, moment):
                return record
        return None

    def _insert(self, new: NewTask, at: datetime) -> None:
        if self._key(new.assignment_id, new.day, new.time) is not None:
            return
        record = TaskRecord(
            id=str(uuid.uuid4()),
            resident_id=new.resident_id,
            assignment_id=new.assignment_id,
            template_id=new.template_id,
            template_version=new.template_version,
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
        )
        self.tasks[record.id] = record

    def _task(self, task_id: str) -> TaskRecord:
        record = self.tasks.get(task_id)
        if record is None:
            raise TaskNotFound(task_id)
        return record

    def _put(self, record: TaskRecord, at: datetime, **changes: Any) -> TaskRecord:
        updated = replace(record, version=record.version + 1, updated_at=at, **changes)
        self.tasks[record.id] = updated
        return updated

    def _log(self, event: CareEvent, record: TaskRecord) -> None:
        self.care._append(
            replace(
                event,
                resident_id=record.resident_id,
                assignment_id=record.assignment_id,
                task_id=record.id,
            )
        )

    def _open_for(self, record: TaskRecord, actor_id: str, now: datetime, ttl: timedelta) -> None:
        if record.status != "pending":
            raise TaskClosed(record)
        lock = _active(record, now, ttl)
        if lock is not None and lock.holder_id != actor_id:
            raise TaskTaken(record)

    # Geração ------------------------------------------------------------------------------
    async def last_materialized(self) -> date | None:
        return max(self.days) if self.days else None

    async def materialize(self, day: date, tasks: Sequence[NewTask], *, at: datetime) -> None:
        for new in tasks:
            self._insert(new, at)
        self.days.add(day)

    async def reconcile(
        self,
        assignment_id: str,
        *,
        after: datetime,
        now: datetime,
        ttl: timedelta,
        desired: Sequence[NewTask],
    ) -> None:
        wanted = {(n.day, n.time): n for n in desired if n.scheduled_at > after}
        for record in list(self.tasks.values()):
            if record.assignment_id != assignment_id or record.scheduled_at <= after:
                continue
            if record.status not in ("pending", "cancelled") or _active(record, now, ttl):
                wanted.pop((record.day, record.time), None)
                continue
            new = wanted.pop((record.day, record.time), None)
            if new is not None:
                if record.status != "pending" or record.template_version != new.template_version:
                    self._put(
                        record,
                        now,
                        status="pending",
                        template_version=new.template_version,
                        template_id=new.template_id,
                    )
            elif record.status == "pending":
                self._put(record, now, status="cancelled", lock=None)
        for new in wanted.values():
            self._insert(new, now)

    # Leitura ------------------------------------------------------------------------------
    async def list_day(self, day: date) -> list[TaskRecord]:
        found = [r for r in self.tasks.values() if r.day == day]
        return sorted(found, key=lambda r: (r.scheduled_at, r.id))

    async def get(self, task_id: str) -> TaskRecord | None:
        return self.tasks.get(task_id)

    async def records_for_resident(
        self, resident_id: str, *, before: tuple[datetime, str] | None, limit: int
    ) -> list[TaskRecord]:
        found = [
            r
            for r in self.tasks.values()
            if r.resident_id == resident_id
            and r.status in ("completed", "skipped")
            and r.done_at is not None
            and (before is None or (r.done_at, r.id) < before)
        ]
        found.sort(key=lambda r: (r.done_at, r.id), reverse=True)
        return found[:limit]

    async def corrections(self, task_id: str) -> list[Correction]:
        return [c for c in self.history if c.task_id == task_id]

    # Escritas condicionais ----------------------------------------------------------------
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
        record = self._task(task_id)
        self._open_for(record, actor_id, now, ttl)
        held = _active(record, now, ttl)
        if held is not None:  # renovação: o mesmo dono, sem evento
            return self._put(record, now, lock=replace(held, seen_at=now))
        self.care._replayed(event)
        lock = Lock(holder_id=actor_id, holder_name=actor_name, started_at=now, seen_at=now)
        updated = self._put(record, now, lock=lock)
        self._log(event, updated)
        return updated

    async def release(
        self,
        task_id: str,
        *,
        holder_id: str | None,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> TaskRecord:
        record = self._task(task_id)
        held = _active(record, now, ttl)
        if held is None:
            return record
        if holder_id is not None and held.holder_id != holder_id:
            raise NotHolder(task_id)
        self.care._replayed(event)
        updated = self._put(record, now, lock=None)
        self._log(event, updated)
        return updated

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
    ) -> TaskRecord:
        self.care._replayed(event)
        record = self._task(task_id)
        self._open_for(record, actor_id, now, ttl)
        updated = self._put(
            record,
            now,
            status="completed",
            lock=None,
            values=dict(values),
            alerts=dict(alerts),
            done_by_id=actor_id,
            done_by_name=actor_name,
            done_at=now,
        )
        self._log(event, updated)
        return updated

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
        self.care._replayed(event)
        record = self._task(task_id)
        self._open_for(record, actor_id, now, ttl)
        updated = self._put(
            record,
            now,
            status="skipped",
            lock=None,
            done_by_id=actor_id,
            done_by_name=actor_name,
            done_at=now,
            skip_reason=reason,
            skip_note=note,
        )
        self._log(event, updated)
        return updated

    async def undo_skip(
        self, task_id: str, *, expected_version: int, now: datetime, event: CareEvent
    ) -> TaskRecord:
        self.care._replayed(event)
        record = self._task(task_id)
        if record.status != "skipped":
            raise TaskClosed(record)
        if record.version != expected_version:
            raise TaskConflict(record)
        updated = self._put(
            record,
            now,
            status="pending",
            done_by_id=None,
            done_by_name=None,
            done_at=None,
            skip_reason=None,
            skip_note=None,
        )
        self._log(event, updated)
        return updated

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
    ) -> TaskRecord:
        self.care._replayed(event)
        record = self._task(task_id)
        if record.status != "completed":
            raise TaskClosed(record)
        if record.version != expected_version:
            raise TaskConflict(record)
        self.history.append(
            Correction(
                task_id=task_id,
                at=now,
                actor_id=actor_id,
                actor_name=actor_name,
                before=dict(record.values or {}),
                after=dict(values),
            )
        )
        updated = self._put(record, now, values=dict(values), alerts=dict(alerts))
        self._log(event, updated)
        return updated
