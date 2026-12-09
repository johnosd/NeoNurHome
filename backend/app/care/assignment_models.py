"""Associação de um modelo de cuidado a um residente e os seus agendamentos (011).

Dados puros: sem FastAPI e sem banco. Regras em .sdd/specs/011-associacao-cuidados/logic/
(schedule.md: recorrência, situação e próximos horários; assignments.md: ciclo de vida).
Datas e horas são do fuso da casa (America/Sao_Paulo); `ended_at` é um instante (UTC).
"""

from dataclasses import dataclass
from datetime import date, datetime, time
from typing import Literal

ScheduleKind = Literal["daily", "weekly", "monthly", "once"]
SCHEDULE_KINDS: tuple[ScheduleKind, ...] = ("daily", "weekly", "monthly", "once")
MAX_SCHEDULES = 10
MAX_TIMES = 12
MAX_NOTES = 500


@dataclass(frozen=True, slots=True)
class Schedule:
    kind: ScheduleKind
    times: tuple[time, ...]  # horas exatas, sem repetir, em ordem crescente (FR-010)
    weekdays: tuple[int, ...] = ()  # só weekly: 1 = segunda ... 7 = domingo (ISO), crescente
    month_days: tuple[int, ...] = ()  # só monthly: 1..31, crescente (FR-009: 29-31 viram o último)
    on_date: date | None = None  # só once (FR-013)


@dataclass(frozen=True, slots=True)
class AssignmentState:
    """Tudo o que muda numa associação; cada gravação substitui o estado inteiro."""

    template_version: int  # versão do modelo usada pelo residente (FR-019)
    starts_on: date
    ends_on: date | None  # fim planejado, inclusive (FR-007)
    ended_at: datetime | None  # encerramento explícito (FR-016); reabrir volta a None
    notes: str | None
    paused_on: date | None  # pausa (FR-015): de paused_on (inclusive) até resume_on (exclusive)
    resume_on: date | None
    schedules: tuple[Schedule, ...]


@dataclass(frozen=True, slots=True)
class NewAssignment:
    resident_id: str
    template_id: str
    state: AssignmentState
    at: datetime
    actor_name: str


@dataclass(frozen=True, slots=True)
class AssignmentRecord:
    id: str  # UUID
    resident_id: str
    template_id: str
    version: int  # controle de edição (FR-025); começa em 1 e sobe a cada gravação
    state: AssignmentState
    created_at: datetime
    updated_at: datetime
    updated_by_name: str
