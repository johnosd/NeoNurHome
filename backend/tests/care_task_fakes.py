"""Extensão NÃO travada do fake das tarefas (012, US9; R-012).

A atividade pontual veio depois da trava: o fake travado `tests/contracts/task_fakes_012.py` não
tem `add_adhoc`/`cancel_adhoc`/`open_adhoc`. Esta subclasse os acrescenta com as mesmas regras do
`PostgresTaskStore`; os casos de `test_care_adhoc.py` rodam nos dois.
"""

import uuid
from datetime import datetime, timedelta

from app.care.models import CareEvent
from app.care.task_models import Lock, NewAdhocTask, TaskRecord
from app.care.task_store import TaskClosed
from tests.contracts.task_fakes_012 import InMemoryTaskStore


class InMemoryAdhocTaskStore(InMemoryTaskStore):
    async def add_adhoc(self, new: NewAdhocTask, *, at: datetime, event: CareEvent) -> TaskRecord:
        self.care._replayed(event)
        lock = (
            Lock(
                holder_id=new.added_by_id,
                holder_name=new.added_by_name,
                started_at=at,
                seen_at=at,
            )
            if new.claim
            else None
        )
        record = TaskRecord(
            id=str(uuid.uuid4()),
            resident_id=new.resident_id,
            assignment_id=None,
            template_id=new.template_id,
            template_version=new.template_version,
            day=new.day,
            time=new.time,
            scheduled_at=new.scheduled_at,
            status="pending",
            lock=lock,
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
            kind="adhoc",
            title=new.title,
            added_by_id=new.added_by_id,
            added_by_name=new.added_by_name,
        )
        self.tasks[record.id] = record
        self._log(event, record)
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
        self.care._replayed(event)
        record = self._task(task_id)
        if record.kind != "adhoc":
            raise TaskClosed(record)
        self._open_for(record, actor_id, now, ttl)
        updated = self._put(record, now, status="cancelled", cancel_reason=reason, lock=None)
        self._log(event, updated)
        return updated

    async def open_adhoc(self, resident_id: str, *, after: datetime) -> list[TaskRecord]:
        found = [
            r
            for r in self.tasks.values()
            if r.resident_id == resident_id
            and r.kind == "adhoc"
            and r.status == "pending"
            and r.scheduled_at > after
        ]
        return sorted(found, key=lambda r: (r.scheduled_at, r.id))
