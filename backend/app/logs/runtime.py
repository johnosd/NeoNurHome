"""Partida dos logs (009): escolhe o store. Sem banco não há logs (`503 access-unavailable`)."""

from app.access.runtime import AccessRuntime
from app.logs import LogsSettings
from app.logs.service import LogsService
from app.logs.store import LogsStore
from app.residents.runtime import ResidentsRuntime


def build_logs_runtime(
    settings: LogsSettings | None, access: AccessRuntime, residents: ResidentsRuntime
) -> LogsService | None:
    store: LogsStore | None = settings.store if settings else None
    if store is None and access.pool is not None:
        from app.logs.postgres import PostgresLogsStore

        store = PostgresLogsStore(access.pool)  # o mesmo pool do acesso
    if store is None:
        return None
    return LogsService(store, residents_enabled=residents.enabled)
