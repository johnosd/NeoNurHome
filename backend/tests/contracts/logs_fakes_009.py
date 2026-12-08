"""Fake em memória do LogsStore (009), travado junto com os contratos. Não editar.

Lê os registros dos fakes travados do acesso (004) e dos residentes (006), exatamente como a
implementação PostgreSQL lê `access_audit` e `resident_history` (logic/logs.md).
"""

from app.logs.store import LogEntry, LogQuery
from tests.contracts.access_fakes_004 import InMemoryAccessStore
from tests.contracts.residents_fakes_006 import InMemoryResidentsStore


class InMemoryLogsStore:
    def __init__(self, access: InMemoryAccessStore, residents: InMemoryResidentsStore) -> None:
        self.access = access
        self.residents = residents

    def _entries(self) -> list[LogEntry]:
        entries: list[LogEntry] = []
        for record in self.access.audit:
            actor = self.access.accounts.get(record.event.actor_id or "")
            entries.append(
                LogEntry(
                    source="access",
                    id=record.id,
                    at=record.event.at,
                    type=record.event.type,
                    actor_id=record.event.actor_id,
                    actor_name=actor.full_name if actor else None,
                    actor_username=record.actor_username,
                    target_username=record.target_username,
                    resident_id=None,
                    resident_name=None,
                    detail=dict(record.event.detail),
                )
            )
        for record in self.residents.history:
            event = record.event
            resident = self.residents.residents.get(event.resident_id or "")
            entries.append(
                LogEntry(
                    source="residents",
                    id=record.id,
                    at=event.at,
                    type=event.type,
                    actor_id=event.actor_id,
                    actor_name=event.actor_name,
                    actor_username=None,
                    target_username=None,
                    resident_id=event.resident_id,
                    resident_name=str(resident.data.get("name")) if resident else None,
                    changes={key: dict(value) for key, value in event.changes.items()},
                )
            )
        return entries

    def _target_id(self, entry: LogEntry) -> str | None:
        for record in self.access.audit:
            if record.id == entry.id:
                return record.event.target_id
        return None

    async def list_logs(self, query: LogQuery) -> list[LogEntry]:
        def keep(entry: LogEntry) -> bool:
            if entry.source == "residents" and not query.include_residents:
                return False
            if query.kind != "all" and entry.source != query.kind:
                return False
            if query.resident_id is not None and entry.resident_id != query.resident_id:
                return False
            if query.account_id is not None:
                people = {entry.actor_id}
                if entry.source == "access":
                    people.add(self._target_id(entry))
                if query.account_id not in people:
                    return False
            if query.since is not None and entry.at < query.since:
                return False
            if query.until is not None and entry.at > query.until:
                return False
            return query.before is None or entry.cursor < query.before

        found = [entry for entry in self._entries() if keep(entry)]
        return sorted(found, key=lambda entry: entry.cursor, reverse=True)[: query.limit]
