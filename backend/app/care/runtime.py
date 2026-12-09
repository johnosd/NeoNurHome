"""Partida do catálogo de cuidados (010): habilitação e store. Nada aqui fala com o banco.

Configuração inválida recusa a partida citando só o NOME da variável. Ver logic/catalog.md §1.
Os modelos prontos NÃO são gravados aqui: o serviço os grava antes da primeira operação.
"""

import os
from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any

from app.access import utc_now
from app.access.runtime import AccessRuntime
from app.care import CareSettings
from app.care.assignment_service import AssignmentService
from app.care.assignment_store import AssignmentStore
from app.care.service import CareService
from app.care.store import CareStore


class CareConfigError(ValueError):
    pass


class CareRuntime:
    def __init__(
        self,
        service: CareService | None,
        *,
        enabled: bool,
        assignments: AssignmentService | None = None,
    ) -> None:
        self._service = service
        self._assignments = assignments
        self.enabled = enabled

    @property
    def service(self) -> CareService | None:
        return self._service if self.enabled else None

    @property
    def assignments(self) -> AssignmentService | None:
        """Associações a residentes (011); somem com o módulo desligado."""
        return self._assignments if self.enabled else None


def _enabled(settings: CareSettings, stage: str, env: Mapping[str, str]) -> bool:
    if settings.enabled is not None:
        return settings.enabled
    raw = env.get("CARE_ENABLED", "").strip().lower()
    if raw not in ("", "true", "false"):
        raise CareConfigError("CARE_ENABLED deve ser true ou false")
    if raw:
        return raw == "true"
    return stage == "preview"  # produção desligada por padrão (FR-001)


def build_care_runtime(
    settings: CareSettings | None,
    access: AccessRuntime,
    *,
    stage: str,
    environ: Mapping[str, str] | None = None,
    residents: Any = None,
) -> CareRuntime:
    env = os.environ if environ is None else environ
    settings = settings or CareSettings()
    enabled = _enabled(settings, stage, env)
    store: CareStore | None = settings.store
    if store is None and access.pool is not None:
        from app.care.postgres import PostgresCareStore

        store = PostgresCareStore(access.pool)
    if store is None:
        return CareRuntime(None, enabled=enabled)
    access_settings = access.settings
    clock: Callable[[], datetime] = access_settings.clock if access_settings else utc_now
    assignments_store: AssignmentStore | None = settings.assignments
    if assignments_store is None and access.pool is not None:
        from app.care.assignment_postgres import PostgresAssignmentStore

        assignments_store = PostgresAssignmentStore(access.pool)
    usage = assignments_store.usage if assignments_store is not None else None
    service = CareService(store, clock=clock, usage=usage)
    assignments = None
    if assignments_store is not None:

        def residents_store():
            # Residentes (006) ligados e com store; senão, `residents-unavailable`.
            found = residents.service if residents is not None else None
            return found.store if found is not None else None

        assignments = AssignmentService(
            assignments_store, store, residents=residents_store, ready=service.ready, clock=clock
        )
    return CareRuntime(service, enabled=enabled, assignments=assignments)
