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
from app.care.shift_service import ShiftService
from app.care.store import CareStore
from app.care.task_service import TaskService, TaskSync
from app.care.task_store import TaskStore
from app.care.variable_service import VariableService
from app.care.variable_store import ObservationStore, VariableStore


class CareConfigError(ValueError):
    pass


class CareRuntime:
    def __init__(
        self,
        service: CareService | None,
        *,
        enabled: bool,
        assignments: AssignmentService | None = None,
        tasks: TaskService | None = None,
        variables: VariableService | None = None,
        observations: ObservationStore | None = None,
        shifts: ShiftService | None = None,
    ) -> None:
        self._shifts = shifts
        self._service = service
        self._assignments = assignments
        self._tasks = tasks
        self._variables = variables
        self._observations = observations
        self.enabled = enabled

    @property
    def service(self) -> CareService | None:
        return self._service if self.enabled else None

    @property
    def assignments(self) -> AssignmentService | None:
        """Associações a residentes (011); somem com o módulo desligado."""
        return self._assignments if self.enabled else None

    @property
    def tasks(self) -> TaskService | None:
        """Rotina (012); some com o módulo desligado."""
        return self._tasks if self.enabled else None

    @property
    def variables(self) -> VariableService | None:
        """Catálogo de variáveis (015); some com o módulo desligado."""
        return self._variables if self.enabled else None

    @property
    def observations(self) -> ObservationStore | None:
        """Leitura das observações (015, FR-026): sem tela e sem rota nesta etapa."""
        return self._observations if self.enabled else None

    @property
    def shifts(self) -> ShiftService | None:
        """Plantões (020); somem com o módulo desligado."""
        return self._shifts if self.enabled else None

    @property
    def sync(self) -> TaskSync | None:
        """Sincronização das tarefas, para os ganchos (arquivamento do residente, D-004)."""
        return self._tasks.sync if self._tasks is not None else None


def _enabled(settings: CareSettings, stage: str, env: Mapping[str, str]) -> bool:
    if settings.enabled is not None:
        return settings.enabled
    raw = env.get("CARE_ENABLED", "").strip().lower()
    if raw not in ("", "true", "false"):
        raise CareConfigError("CARE_ENABLED deve ser true ou false")
    if raw:
        return raw == "true"
    return stage == "preview"  # produção desligada por padrão (FR-001)


def _state(settings: CareSettings, access: AccessRuntime):
    """Pausa geral (US8): injeção, PostgreSQL do acesso ou, sem banco, memória do app (R-010)."""
    if settings.routine is not None:
        return settings.routine
    if access.pool is not None:
        from app.care.routine_state import PostgresRoutineStateStore

        return PostgresRoutineStateStore(access.pool)
    from app.care.routine_state import InMemoryRoutineStateStore

    return InMemoryRoutineStateStore()


def _variables(
    settings: CareSettings, access: AccessRuntime
) -> tuple[VariableStore | None, ObservationStore | None]:
    """Injeção ou, com o catálogo no PostgreSQL do acesso, o mesmo banco. Sem os dois, desligado
    (D-009): um catálogo injetado sem variáveis não pode misturar fake e banco."""
    if settings.variables is not None or settings.store is not None or access.pool is None:
        return settings.variables, settings.observations
    from app.care.variable_postgres import PostgresObservationStore, PostgresVariableStore

    return PostgresVariableStore(access.pool), PostgresObservationStore(access.pool)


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
    variable_store, observations = _variables(settings, access)
    service = CareService(store, clock=clock, usage=usage, variables=variable_store)
    variables = None
    if variable_store is not None:
        variables = VariableService(variable_store, store, ready=service.ready, clock=clock)
    assignments = None
    tasks = None
    # 020 (D-009): injeção ou, com o catálogo no PostgreSQL do acesso, o mesmo banco.
    shift_store = settings.shifts
    if shift_store is None and settings.store is None and access.pool is not None:
        from app.care.shift_postgres import PostgresShiftStore

        shift_store = PostgresShiftStore(access.pool)
    shifts = None
    if shift_store is not None:
        shifts = ShiftService(shift_store, store, ready=service.ready, clock=clock)
    if assignments_store is not None:

        def residents_store():
            # Residentes (006) ligados e com store; senão, `residents-unavailable`.
            found = residents.service if residents is not None else None
            return found.store if found is not None else None

        tasks_store: TaskStore | None = settings.tasks
        if tasks_store is None and access.pool is not None:
            from app.care.task_postgres import PostgresTaskStore

            tasks_store = PostgresTaskStore(access.pool)
        sync = None
        if tasks_store is not None:
            sync = TaskSync(
                tasks_store,
                assignments_store,
                residents=residents_store,
                state=_state(settings, access),
            )
            tasks = TaskService(
                sync,
                store,
                ready=service.ready,
                clock=clock,
                variables=variable_store,
                shifts=shift_store,
            )
        assignments = AssignmentService(
            assignments_store,
            store,
            residents=residents_store,
            ready=service.ready,
            clock=clock,
            tasks=sync,
        )
    return CareRuntime(
        service,
        enabled=enabled,
        assignments=assignments,
        tasks=tasks,
        variables=variables,
        observations=observations,
        shifts=shifts,
    )
