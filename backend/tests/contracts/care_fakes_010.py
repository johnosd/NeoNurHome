"""Fakes em memória do CareStore e dos Logs com cuidados (010). TRAVADO: não editar.

O fake do store é a especificação executável de `app/care/store.py`: o `PostgresCareStore`
precisa passar nos mesmos casos de conformidade (`tests/test_care_store_conformance.py`).
Semântica em .sdd/specs/010-catalogo-cuidados/logic/catalog.md.
"""

import itertools
import uuid
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import datetime
from typing import Any

from app.care.models import (
    CareEvent,
    CareEventRecord,
    Definition,
    NewTemplate,
    TemplateRecord,
    VersionRecord,
)
from app.care.store import (
    NameTaken,
    RequestReplayed,
    TemplateInUse,
    TemplateNotFound,
    VersionConflict,
)
from app.logs.store import LogEntry, LogQuery
from tests.contracts.logs_fakes_009 import InMemoryLogsStore


class InMemoryCareStore:
    def __init__(self) -> None:
        self.templates: dict[str, TemplateRecord] = {}
        self.deleted: set[str] = set()
        self.versions: dict[str, list[VersionRecord]] = {}
        self.events: list[CareEventRecord] = []
        self.used: set[str] = set()
        self.seeded = False
        self._ids = itertools.count(1)

    # Apoio de teste: "usado" vem das features de associação e rotina (ainda não existem).
    def mark_used(self, template_id: str) -> None:
        self.used.add(template_id)

    # Apoio interno ------------------------------------------------------------------------
    def _replayed(self, event: CareEvent) -> None:
        if event.request_id is None:
            return
        for record in self.events:
            if record.event.request_id == event.request_id:
                raise RequestReplayed(record)

    def _append(self, event: CareEvent) -> None:
        self.events.append(CareEventRecord(next(self._ids), event))

    def _live(self, template_id: str) -> TemplateRecord:
        record = self.templates.get(template_id)
        if record is None or template_id in self.deleted:
            raise TemplateNotFound(template_id)
        return replace(record, used=template_id in self.used)

    def _name_owner(self, name_key: str, *, other_than: str | None) -> str | None:
        for template_id, record in self.templates.items():
            if template_id == other_than or template_id in self.deleted:
                continue
            if record.definition.name_key == name_key:
                return template_id
        return None

    def _insert(self, new: NewTemplate) -> TemplateRecord:
        record = TemplateRecord(
            id=str(uuid.uuid4()),
            version=1,
            active=True,
            built_in=new.built_in,
            used=False,
            definition=new.definition,
            created_at=new.at,
            updated_at=new.at,
            updated_by_name=new.actor_name,
        )
        self.templates[record.id] = record
        self.versions[record.id] = [
            VersionRecord(
                template_id=record.id,
                number=1,
                definition=new.definition,
                at=new.at,
                actor_name=new.actor_name,
                summary={"created": True},
            )
        ]
        return record

    # Protocol -----------------------------------------------------------------------------
    async def ping(self) -> None:
        return None

    async def seed(self, templates: Sequence[NewTemplate]) -> bool:
        if self.seeded:
            return False
        self.seeded = True
        for new in templates:
            record = self._insert(new)
            self._append(
                CareEvent(
                    type="template_created",
                    at=new.at,
                    actor_id=None,
                    actor_name=new.actor_name,
                    template_id=record.id,
                    template_name=new.definition.name,
                    version=1,
                )
            )
        return True

    async def list_templates(self) -> list[TemplateRecord]:
        found = [self._live(t) for t in self.templates if t not in self.deleted]
        return sorted(found, key=lambda r: (r.definition.name_key, r.id))

    async def get_template(self, template_id: str) -> TemplateRecord | None:
        try:
            return self._live(template_id)
        except TemplateNotFound:
            return None

    async def create_template(self, new: NewTemplate, event: CareEvent) -> TemplateRecord:
        self._replayed(event)
        owner = self._name_owner(new.definition.name_key, other_than=None)
        if owner is not None:
            raise NameTaken(owner)
        record = self._insert(new)
        self._append(replace(event, template_id=record.id, version=1))
        return record

    async def save_version(
        self,
        template_id: str,
        *,
        expected_version: int,
        definition: Definition,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> TemplateRecord:
        self._replayed(event)
        current = self._live(template_id)
        if current.version != expected_version:
            raise VersionConflict(current)
        owner = self._name_owner(definition.name_key, other_than=template_id)
        if owner is not None:
            raise NameTaken(owner)
        number = current.version + 1
        record = replace(
            self.templates[template_id],
            version=number,
            definition=definition,
            updated_at=at,
            updated_by_name=actor_name,
        )
        self.templates[template_id] = record
        self.versions[template_id].append(
            VersionRecord(template_id, number, definition, at, actor_name, dict(summary))
        )
        self._append(replace(event, template_id=template_id, version=number))
        return self._live(template_id)

    async def set_active(
        self, template_id: str, *, active: bool, at: datetime, actor_name: str, event: CareEvent
    ) -> TemplateRecord:
        self._replayed(event)
        current = self._live(template_id)
        if current.active == active:
            return current
        self.templates[template_id] = replace(
            self.templates[template_id], active=active, updated_at=at, updated_by_name=actor_name
        )
        self._append(replace(event, template_id=template_id, version=current.version))
        return self._live(template_id)

    async def delete_template(self, template_id: str, *, event: CareEvent) -> None:
        self._replayed(event)
        current = self._live(template_id)
        if current.used:
            raise TemplateInUse(template_id)
        self.deleted.add(template_id)
        self._append(replace(event, template_id=template_id, version=current.version))

    async def list_versions(self, template_id: str) -> list[VersionRecord]:
        if template_id not in self.templates or template_id in self.deleted:
            return []
        return list(reversed(self.versions[template_id]))

    async def get_version(self, template_id: str, number: int) -> VersionRecord | None:
        for version in await self.list_versions(template_id):
            if version.number == number:
                return version
        return None

    async def find_request(self, request_id: str) -> CareEventRecord | None:
        for record in self.events:
            if record.event.request_id == request_id:
                return record
        return None


class InMemoryLogsStore010:
    """Logs da 009 mais os eventos do catálogo, como a consulta PostgreSQL com `care_events`."""

    def __init__(self, base: InMemoryLogsStore, care: InMemoryCareStore) -> None:
        self.base = base
        self.care = care

    def _care_entries(self) -> list[LogEntry]:
        return [
            LogEntry(
                source="care",
                id=record.id,
                at=record.event.at,
                type=record.event.type,
                actor_id=record.event.actor_id,
                actor_name=record.event.actor_name,
                actor_username=None,
                target_username=None,
                resident_id=None,
                resident_name=None,
                care={
                    "id": record.event.template_id,
                    "name": record.event.template_name,
                    "version": record.event.version,
                },
            )
            for record in self.care.events
        ]

    async def list_logs(self, query: LogQuery) -> list[LogEntry]:
        entries = await self.base.list_logs(replace(query, limit=10**6))

        def keep(entry: LogEntry) -> bool:
            if not query.include_care:
                return False
            if query.kind not in ("all", "care"):
                return False
            if query.resident_id is not None:
                return False
            if query.account_id is not None and entry.actor_id != query.account_id:
                return False
            if query.since is not None and entry.at < query.since:
                return False
            if query.until is not None and entry.at > query.until:
                return False
            return query.before is None or entry.cursor < query.before

        entries += [entry for entry in self._care_entries() if keep(entry)]
        return sorted(entries, key=lambda entry: entry.cursor, reverse=True)[: query.limit]
