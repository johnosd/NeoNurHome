"""Fakes travados de 015-variaveis-cuidado. Não editar: a implementação cumpre.

São a especificação executável de `app/care/variable_store.py` e dos parâmetros novos de
`TaskStore.complete`/`correct`: as versões PostgreSQL passam nos mesmos casos de conformidade.

- `InMemoryVariableStore`: variáveis, versões e vínculos (só de anexar), com os eventos no mesmo
  registro do catálogo (`InMemoryCareStore.events`), `request_id` único entre todos;
- `InMemoryObservedTaskStore`: as tarefas da 013 mais as observações, gravadas só quando a
  conclusão ou a correção vale;
- `InMemoryObservationStore`: leitura das vigentes, resolvendo os vínculos em vigor.
"""

import itertools
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import datetime
from typing import Any

from app.care.models import CareEvent
from app.care.task_models import TaskRecord
from app.care.variable_models import (
    FieldLink,
    NewObservation,
    NewVariable,
    Observation,
    OutOfRange,
    VariableContent,
    VariableRecord,
    VariableVersion,
)
from app.care.variable_store import (
    VariableConflict,
    VariableInUse,
    VariableNameTaken,
    VariableNotFound,
)
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.task_note_fakes_013 import InMemoryNoteTaskStore


class InMemoryVariableStore:
    def __init__(self, care: InMemoryCareStore) -> None:
        self.care = care
        self.records: dict[str, VariableRecord] = {}
        self.history: dict[str, list[VariableVersion]] = {}
        self.trail: list[FieldLink] = []
        self.seeded = False

    # Apoio interno ------------------------------------------------------------------------
    def current_links(self) -> dict[tuple[str, str], str]:
        return {(link.template_id, link.field_key): link.variable for link in self.trail}

    def _shown(self, record: VariableRecord) -> VariableRecord:
        links = self.current_links()
        used = any(link.variable == record.code for link in self.trail) or any(
            f.variable == record.code
            for versions in self.care.versions.values()
            for version in versions
            for f in version.definition.fields
        )
        used_by = sum(
            1
            for template_id, template in self.care.templates.items()
            if template_id not in self.care.deleted
            and any(
                (f.variable or links.get((template_id, f.key))) == record.code
                for f in template.definition.fields
            )
        )
        return replace(record, used=used, used_by=used_by)

    def _get(self, code: str) -> VariableRecord:
        if code not in self.records:
            raise VariableNotFound(code)
        return self._shown(self.records[code])

    def _name_free(self, name_key: str, *, other_than: str | None = None) -> None:
        for code, record in self.records.items():
            if code != other_than and record.content.name_key == name_key:
                raise VariableNameTaken(name_key)

    def _insert(self, new: NewVariable) -> VariableRecord:
        code = new.code
        for suffix in itertools.count(2):
            if code not in self.records:
                break
            code = f"{new.code}_{suffix}"
        record = VariableRecord(
            code=code,
            version=1,
            active=True,
            built_in=new.built_in,
            content=new.content,
            used=False,
            used_by=0,
            created_at=new.at,
            updated_at=new.at,
            updated_by_name=new.actor_name,
        )
        self.records[code] = record
        self.history[code] = [
            VariableVersion(code, 1, new.content, True, new.at, new.actor_name, {"created": True})
        ]
        return record

    def _next(
        self,
        current: VariableRecord,
        content: VariableContent,
        active: bool,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        number = current.version + 1
        self.records[current.code] = replace(
            current,
            version=number,
            content=content,
            active=active,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.history[current.code].append(
            VariableVersion(current.code, number, content, active, at, actor_name, dict(summary))
        )
        self.care._append(replace(event, variable_code=current.code, version=number))
        return self._get(current.code)

    # Protocol -----------------------------------------------------------------------------
    async def seed(self, variables: Sequence[NewVariable], links: Sequence[FieldLink]) -> bool:
        if self.seeded:
            return False
        self.seeded = True
        for new in variables:
            self._insert(new)
        self.trail.extend(links)
        return True

    async def list_variables(self) -> list[VariableRecord]:
        return sorted(
            (self._shown(r) for r in self.records.values()), key=lambda r: r.content.name_key
        )

    async def get_variable(self, code: str) -> VariableRecord | None:
        return self._shown(self.records[code]) if code in self.records else None

    async def create(self, new: NewVariable, event: CareEvent) -> VariableRecord:
        self.care._replayed(event)
        self._name_free(new.content.name_key)
        record = self._insert(new)
        self.care._append(replace(event, variable_code=record.code, version=1))
        return record

    async def save(
        self,
        code: str,
        *,
        expected_version: int,
        content: VariableContent,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        self.care._replayed(event)
        current = self._get(code)
        if current.version != expected_version:
            raise VariableConflict(current)
        if current.used:
            before = current.content
            if content.type != before.type:
                raise VariableInUse("type")
            if content.unit != before.unit:
                raise VariableInUse("unit")
            if not {o.label for o in before.options} <= {o.label for o in content.options}:
                raise VariableInUse("options")
        self._name_free(content.name_key, other_than=code)
        return self._next(current, content, current.active, summary, at, actor_name, event)

    async def set_active(
        self,
        code: str,
        *,
        expected_version: int,
        active: bool,
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        self.care._replayed(event)
        current = self._get(code)
        if current.active == active:
            return current
        if current.version != expected_version:
            raise VariableConflict(current)
        return self._next(
            current, current.content, active, {"active": active}, at, actor_name, event
        )

    async def versions(self, code: str) -> list[VariableVersion]:
        return list(reversed(self.history.get(code, [])))

    async def links(self) -> Mapping[tuple[str, str], str]:
        return self.current_links()

    async def link(self, link: FieldLink, event: CareEvent) -> None:
        self.care._replayed(event)
        self.trail.append(link)
        self.care._append(replace(event, variable_code=link.variable))


class InMemoryObservedTaskStore(InMemoryNoteTaskStore):
    def __init__(self, care, assignments) -> None:
        super().__init__(care, assignments)
        self.observations: list[Observation] = []

    def _observe(
        self,
        record: TaskRecord,
        items: Sequence[NewObservation],
        now: datetime,
        actor_id: str,
        actor_name: str,
    ) -> None:
        assert record.done_at is not None
        for data in items:
            self.observations.append(
                Observation(
                    id=len(self.observations) + 1,
                    task_id=record.id,
                    resident_id=record.resident_id,
                    template_id=record.template_id,
                    template_version=record.template_version,
                    measured_at=record.done_at,
                    recorded_at=now,
                    recorded_by_id=actor_id,
                    recorded_by_name=actor_name,
                    data=data,
                )
            )

    async def complete(self, task_id: str, *, observations=(), **kwargs) -> TaskRecord:
        record = await super().complete(task_id, **kwargs)
        self._observe(record, observations, kwargs["now"], kwargs["actor_id"], kwargs["actor_name"])
        return record

    async def correct(self, task_id: str, *, observations=(), replaced=(), **kwargs) -> TaskRecord:
        record = await super().correct(task_id, **kwargs)
        now, name = kwargs["now"], kwargs["actor_name"]
        self.observations = [
            replace(o, superseded_at=now, superseded_by_name=name)
            if o.task_id == task_id and o.data.field_key in replaced and o.superseded_at is None
            else o
            for o in self.observations
        ]
        self._observe(record, observations, now, kwargs["actor_id"], name)
        return record


class InMemoryObservationStore:
    def __init__(self, tasks: InMemoryObservedTaskStore, variables: InMemoryVariableStore) -> None:
        self.tasks = tasks
        self.variables = variables

    def _variable(self, o: Observation) -> str | None:
        """Vínculo em vigor para o campo livre ou vinculado; o código gravado para os demais."""
        if o.data.variable is None or o.data.via_link:
            linked = self.variables.current_links().get((o.template_id or "", o.data.field_key))
            return linked or o.data.variable
        return o.data.variable

    def _valid(self, variable: str, since: datetime, until: datetime) -> list[Observation]:
        return [
            o
            for o in self.tasks.observations
            if o.superseded_at is None
            and since <= o.measured_at < until
            and self._variable(o) == variable
        ]

    async def series(
        self, resident_id: str, variable: str, *, since: datetime, until: datetime
    ) -> list[Observation]:
        found = [o for o in self._valid(variable, since, until) if o.resident_id == resident_id]
        return sorted(found, key=lambda o: (o.measured_at, o.id))

    async def out_of_range(self, variable: str, *, since: datetime, until: datetime) -> OutOfRange:
        found = self._valid(variable, since, until)
        return OutOfRange(
            high=len({o.resident_id for o in found if o.data.alert == "high"}),
            low=len({o.resident_id for o in found if o.data.alert == "low"}),
        )

    async def for_task(self, task_id: str) -> list[Observation]:
        return [o for o in self.tasks.observations if o.task_id == task_id]
