"""Catálogo de cuidados (feature 010): modelos de formulário configuráveis, com versões.

`CareSettings` é a porta de configuração e injeção de `create_app(care=…)`, como
`ResidentsSettings` na 006. Sem injeção, a partida escolhe pelo ambiente (logic/catalog.md):

* store: PostgreSQL do mesmo pool do acesso (exige `DATABASE_URL`);
* habilitação: prévia ligada; produção DESLIGADA salvo `CARE_ENABLED=true` (spec FR-001).
"""

from dataclasses import dataclass
from typing import TYPE_CHECKING

from app.care.assignment_store import AssignmentStore
from app.care.store import CareStore
from app.care.task_store import TaskStore
from app.care.variable_store import ObservationStore, VariableStore

if TYPE_CHECKING:
    from app.care.routine_state import RoutineStateStore
    from app.care.shifts import ShiftStore


@dataclass(frozen=True, slots=True)
class CareSettings:
    store: CareStore | None = None  # None: PostgreSQL do acesso (se houver banco)
    enabled: bool | None = None  # None: pelo estágio e por CARE_ENABLED
    # 011: associações de cuidado a residentes. None: PostgreSQL do acesso (se houver banco).
    assignments: AssignmentStore | None = None
    # 012: tarefas da Rotina. None: PostgreSQL do acesso (se houver banco).
    tasks: TaskStore | None = None
    # 012 (US8): pausa geral e dias não gerados. None: PostgreSQL do acesso; sem banco, memória.
    routine: RoutineStateStore | None = None
    # 015: variáveis e observações. None: PostgreSQL do acesso; sem banco e sem injeção, o
    # recurso fica desligado e os formulários são exatamente os da 010 (plan.md, D-009).
    variables: VariableStore | None = None
    observations: ObservationStore | None = None
    # 020 (US4): plantões. None: PostgreSQL do acesso; sem banco e sem injeção, o recurso fica
    # desligado (rotas 404) e a Rotina é exatamente a de antes (D-009).
    shifts: ShiftStore | None = None
