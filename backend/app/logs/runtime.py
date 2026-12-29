"""Partida dos logs (009): escolhe o store. Sem banco não há logs (`503 access-unavailable`)."""

from app.access.runtime import AccessRuntime
from app.care.runtime import CareRuntime
from app.logs import LogsSettings
from app.logs.service import LogsService
from app.logs.store import LogsStore
from app.residents.runtime import ResidentsRuntime


def build_logs_runtime(
    settings: LogsSettings | None,
    access: AccessRuntime,
    residents: ResidentsRuntime,
    care: CareRuntime | None = None,
    *,
    medication_enabled: bool = False,
    supplies_enabled: bool = False,
    reports_enabled: bool = False,
) -> LogsService | None:
    store: LogsStore | None = settings.store if settings else None
    if store is None and access.pool is not None:
        from app.logs.postgres import PostgresLogsStore

        store = PostgresLogsStore(access.pool)  # o mesmo pool do acesso
    if store is None:
        return None
    return LogsService(
        store,
        residents_enabled=residents.enabled,
        care_enabled=care is not None and care.service is not None,
        medication_enabled=medication_enabled,
        supplies_enabled=supplies_enabled,
        reports_enabled=reports_enabled,
    )
