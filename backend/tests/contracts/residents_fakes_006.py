"""Fakes em memória do ResidentsStore e do FileStorage (006). TRAVADO: não editar.

O fake do store é a especificação executável de `app/residents/store.py`: o
`PostgresResidentsStore` precisa passar nos mesmos casos de conformidade
(`tests/test_residents_store_conformance.py`). Semântica em logic/store-semantics.md.
"""

import copy
import itertools
import uuid
from collections.abc import Mapping
from dataclasses import replace
from datetime import datetime
from typing import Any

from app.access.models import Role
from app.residents.catalog import CONFIGURABLE_ROLES, DEFAULT_HIDDEN
from app.residents.files import StoredFileMissing
from app.residents.models import (
    FileRecord,
    HistoryEvent,
    HistoryRecord,
    NewResident,
    ResidentRecord,
)
from app.residents.store import (
    CpfTaken,
    FileLimit,
    FileNotFound,
    RequestReplayed,
    ResidentNotFound,
    VersionConflict,
)


def _cpf(data: Mapping[str, Any]) -> str | None:
    value = data.get("cpf")
    return value or None


class InMemoryResidentsStore:
    def __init__(self) -> None:
        self.residents: dict[str, ResidentRecord] = {}
        self.files: dict[str, FileRecord] = {}
        self.history: list[HistoryRecord] = []
        self.hidden: dict[Role, set[str]] = {
            role: set(DEFAULT_HIDDEN) for role in CONFIGURABLE_ROLES
        }
        self._ids = itertools.count(1)

    # Apoio interno ------------------------------------------------------------------------
    def _replayed(self, event: HistoryEvent) -> None:
        if event.request_id is None:
            return
        for record in self.history:
            if record.event.request_id == event.request_id:
                raise RequestReplayed(record)

    def _append(self, event: HistoryEvent) -> None:
        stored = replace(event, changes=copy.deepcopy(dict(event.changes)))
        self.history.append(HistoryRecord(next(self._ids), stored))

    def _cpf_owner(self, cpf: str | None, *, other_than: str | None) -> ResidentRecord | None:
        if cpf is None:
            return None
        for record in self.residents.values():
            if record.id != other_than and _cpf(record.data) == cpf:
                return record
        return None

    # Protocol -----------------------------------------------------------------------------
    async def ping(self) -> None:
        return None

    async def list_residents(self, *, archived: bool) -> list[ResidentRecord]:
        found = [r for r in self.residents.values() if r.archived == archived]
        return sorted(found, key=lambda r: (str(r.data.get("name", "")).casefold(), r.id))

    async def get_resident(self, resident_id: str) -> ResidentRecord | None:
        return self.residents.get(resident_id)

    async def create_resident(self, new: NewResident, event: HistoryEvent) -> ResidentRecord:
        self._replayed(event)
        owner = self._cpf_owner(_cpf(new.data), other_than=None)
        if owner is not None:
            raise CpfTaken(owner)
        record = ResidentRecord(
            id=str(uuid.uuid4()),
            version=1,
            data=copy.deepcopy(dict(new.data)),
            archived=False,
            created_at=new.created_at,
            created_by_name=new.actor_name,
            updated_at=new.created_at,
            updated_by_name=new.actor_name,
        )
        self.residents[record.id] = record
        self._append(replace(event, resident_id=record.id))
        return record

    async def update_resident(
        self,
        resident_id: str,
        *,
        expected_version: int,
        data: Mapping[str, Any],
        archived: bool,
        now: datetime,
        actor_name: str,
        event: HistoryEvent,
    ) -> ResidentRecord:
        self._replayed(event)
        current = self.residents.get(resident_id)
        if current is None:
            raise ResidentNotFound
        if current.version != expected_version:
            raise VersionConflict(current)
        owner = self._cpf_owner(_cpf(data), other_than=resident_id)
        if owner is not None:
            raise CpfTaken(owner)
        record = replace(
            current,
            version=current.version + 1,
            data=copy.deepcopy(dict(data)),
            archived=archived,
            updated_at=now,
            updated_by_name=actor_name,
        )
        self.residents[resident_id] = record
        self._append(event)
        return record

    async def list_files(self, resident_id: str) -> list[FileRecord]:
        found = [f for f in self.files.values() if f.resident_id == resident_id]
        return sorted(found, key=lambda f: (f.uploaded_at, f.id))

    async def get_file(self, resident_id: str, file_id: str) -> FileRecord | None:
        found = self.files.get(file_id)
        return found if found is not None and found.resident_id == resident_id else None

    async def add_file(
        self, file: FileRecord, *, max_per_category: int, replace: bool, event: HistoryEvent
    ) -> list[FileRecord]:
        self._replayed(event)
        if file.resident_id not in self.residents:
            raise ResidentNotFound
        same = [
            f
            for f in self.files.values()
            if f.resident_id == file.resident_id and f.category == file.category
        ]
        removed: list[FileRecord] = []
        if replace:
            for old in same:
                removed.append(self.files.pop(old.id))
        elif len(same) >= max_per_category:
            raise FileLimit
        self.files[file.id] = file
        self._append(event)
        return removed

    async def remove_file(self, resident_id: str, file_id: str, event: HistoryEvent) -> FileRecord:
        self._replayed(event)
        found = self.files.get(file_id)
        if found is None or found.resident_id != resident_id:
            raise FileNotFound
        del self.files[file_id]
        self._append(event)
        return found

    async def get_hidden(self) -> dict[Role, frozenset[str]]:
        return {role: frozenset(items) for role, items in self.hidden.items()}

    async def set_visibility(
        self, role: Role, item: str, visible: bool, event: HistoryEvent
    ) -> None:
        self._replayed(event)
        items = self.hidden.setdefault(role, set())
        if visible:
            items.discard(item)
        else:
            items.add(item)
        self._append(event)

    async def find_request(self, request_id: str) -> HistoryRecord | None:
        for record in self.history:
            if record.event.request_id == request_id:
                return record
        return None

    async def list_history(
        self, resident_id: str | None, *, before_id: int | None, limit: int
    ) -> list[HistoryRecord]:
        found = [
            r
            for r in self.history
            if (
                r.event.resident_id == resident_id
                if resident_id is not None
                else r.event.type == "visibility_changed"
            )
            and (before_id is None or r.id < before_id)
        ]
        return sorted(found, key=lambda r: r.id, reverse=True)[:limit]


class InMemoryFileStorage:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        if key in self.objects:
            raise FileExistsError(key)
        self.objects[key] = (bytes(data), content_type)

    async def get(self, key: str) -> bytes:
        if key not in self.objects:
            raise StoredFileMissing(key)
        return self.objects[key][0]

    async def delete(self, key: str) -> None:
        self.objects.pop(key, None)
