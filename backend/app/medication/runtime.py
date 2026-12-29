"""Partida da medicação (017): habilitação, vias do cuidador, store e ganchos na Rotina.

Regras em plan.md (D-010) e data-model.md ("Configuração"). Nada aqui fala com o banco na
partida. Configuração inválida recusa a partida citando só o NOME da variável, nunca o valor.

O módulo liga só com: store (injeção ou o PostgreSQL das tarefas da Rotina), Cuidados com a Rotina
ligados, Residentes ligados e `MEDICATION_ENABLED` permitindo (prévia ligada, produção desligada).
Sem banco e sem injeção fica desligado: é assim que os contratos travados antigos rodam (R-002).
"""

import os
from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any

from app.access import utc_now
from app.access.runtime import AccessRuntime
from app.medication import MedicationSettings
from app.medication.hooks import MedicationDoseHooks, MedicationTaskSource
from app.medication.models import DEFAULT_CAREGIVER_ROUTES, ROUTES
from app.medication.service import MedicationService
from app.medication.store import MedicationStore


class MedicationConfigError(ValueError):
    pass


class MedicationRuntime:
    def __init__(self, service: MedicationService | None, *, enabled: bool) -> None:
        self._service = service
        self.enabled = enabled

    @property
    def service(self) -> MedicationService | None:
        return self._service if self.enabled else None


def _enabled(settings: MedicationSettings, stage: str, env: Mapping[str, str]) -> bool:
    if settings.enabled is not None:
        return settings.enabled
    raw = env.get("MEDICATION_ENABLED", "").strip().lower()
    if raw not in ("", "true", "false"):
        raise MedicationConfigError("MEDICATION_ENABLED deve ser true ou false")
    if raw:
        return raw == "true"
    return stage == "preview"  # produção desligada por padrão


def caregiver_routes(settings: MedicationSettings, env: Mapping[str, str]) -> tuple[str, ...]:
    """FR-019: configuração institucional (ADR-012); vazio = o cuidador não registra nenhuma."""
    if settings.caregiver_routes is not None:
        found = tuple(settings.caregiver_routes)
    else:
        raw = env.get("MEDICATION_CAREGIVER_ROUTES")
        if raw is None:
            return DEFAULT_CAREGIVER_ROUTES
        found = tuple(part.strip() for part in raw.split(",") if part.strip())
    if any(route not in ROUTES for route in found) or len(set(found)) != len(found):
        raise MedicationConfigError(
            "MEDICATION_CAREGIVER_ROUTES deve listar vias conhecidas, sem repetir"
        )
    return found


def _postgres_store(care: Any) -> MedicationStore | None:
    """O mesmo banco das tarefas da Rotina; nunca misturar fake injetado com o banco."""
    tasks = care.tasks if care is not None else None
    if tasks is None:
        return None
    from app.care.task_postgres import PostgresTaskStore

    store = tasks.tasks
    if not isinstance(store, PostgresTaskStore):
        return None
    from app.medication.postgres import PostgresMedicationStore

    return PostgresMedicationStore(store._pool)


def build_medication_runtime(
    settings: MedicationSettings | None,
    access: AccessRuntime,
    care: Any,
    residents: Any,
    *,
    stage: str,
    environ: Mapping[str, str] | None = None,
) -> MedicationRuntime:
    env = os.environ if environ is None else environ
    settings = settings or MedicationSettings()
    enabled = _enabled(settings, stage, env)
    routes = caregiver_routes(settings, env)
    tasks = care.tasks if care is not None else None
    residents_service = residents.service if residents is not None else None
    store = settings.store if settings.store is not None else _postgres_store(care)
    if store is None or tasks is None or residents_service is None or care.service is None:
        return MedicationRuntime(None, enabled=False)
    access_settings = access.settings
    clock: Callable[[], datetime] = access_settings.clock if access_settings else utc_now
    source = MedicationTaskSource(store, tasks.sync)
    service = MedicationService(
        store,
        care=care.service.store,
        tasks=tasks,
        source=source,
        residents=residents_service,
        clock=clock,
        caregiver_routes=routes,
        # 020, D-007: com store injetado (contratos da 017) o motivo não é exigido
        require_reason=settings.store is None
        if settings.require_reason is None
        else settings.require_reason,
    )
    if enabled:  # só com o módulo ligado a Rotina conhece as doses (FR-030)
        tasks.sync.sources.append(source)
        tasks.doses = MedicationDoseHooks(store, routes)
    return MedicationRuntime(service, enabled=enabled)
