"""Partida dos materiais (018): habilitação e montagem do serviço.

Regras em plan.md (D-009) e data-model.md ("Configuração"). Nada aqui fala com o banco na partida.
Configuração inválida recusa a partida citando só o NOME da variável, nunca o valor.

O módulo liga só com: store (injeção ou o PostgreSQL do acesso), Residentes ligados e
`SUPPLIES_ENABLED` permitindo (prévia ligada, produção desligada). Sem banco e sem injeção fica
desligado: é assim que os contratos travados antigos rodam.
"""

import os
from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any

from app.access import utc_now
from app.access.runtime import AccessRuntime
from app.supplies import SuppliesSettings
from app.supplies.service import SuppliesService
from app.supplies.store import SupplyStore


class SuppliesConfigError(ValueError):
    pass


class SuppliesRuntime:
    def __init__(self, service: SuppliesService | None, *, enabled: bool) -> None:
        self._service = service
        self.enabled = enabled

    @property
    def service(self) -> SuppliesService | None:
        return self._service if self.enabled else None


def _enabled(settings: SuppliesSettings, stage: str, env: Mapping[str, str]) -> bool:
    if settings.enabled is not None:
        return settings.enabled
    raw = env.get("SUPPLIES_ENABLED", "").strip().lower()
    if raw not in ("", "true", "false"):
        raise SuppliesConfigError("SUPPLIES_ENABLED deve ser true ou false")
    if raw:
        return raw == "true"
    return stage == "preview"  # produção desligada por padrão


def build_supplies_runtime(
    settings: SuppliesSettings | None,
    access: AccessRuntime,
    residents: Any,
    *,
    stage: str,
    environ: Mapping[str, str] | None = None,
) -> SuppliesRuntime:
    env = os.environ if environ is None else environ
    settings = settings or SuppliesSettings()
    enabled = _enabled(settings, stage, env)
    residents_service = residents.service if residents is not None else None
    store: SupplyStore | None = settings.store
    if store is None and access.pool is not None:
        from app.supplies.postgres import PostgresSupplyStore

        store = PostgresSupplyStore(access.pool)
    if store is None or residents_service is None:
        return SuppliesRuntime(None, enabled=False)
    access_settings = access.settings
    clock: Callable[[], datetime] = access_settings.clock if access_settings else utc_now
    service = SuppliesService(store, residents=residents_service, clock=clock)
    return SuppliesRuntime(service, enabled=enabled)
