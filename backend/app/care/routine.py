"""Regras puras da Rotina (012): ocorrências do dia, situação exibida e janela de registro.

Sem FastAPI e sem banco. Regras em .sdd/specs/012-rotina-cuidados/logic/tasks.md. "Agora" é
sempre o relógio injetado convertido para `America/Sao_Paulo` (`schedule.local_now`), nunca
`date.today()`. As ocorrências reusam `schedule.times_on` e a pausa da 011 (uma regra só).
"""

from collections.abc import Sequence
from datetime import date, datetime, time, timedelta
from typing import Literal

from app.care.assignment_models import AssignmentRecord
from app.care.schedule import HOUSE_TZ, local_now, times_on
from app.care.task_models import NewTask, TaskRecord

LATE_AFTER = timedelta(minutes=30)  # FR-008: Pendente vira Atrasado
LOCK_TTL = timedelta(minutes=15)  # FR-015: reserva sem atividade expira
SKIP_NOTE_MAX = 500

ShownStatus = Literal["pending", "late", "in_progress", "done", "skipped", "cancelled"]
# Período de pausa geral: [início, fim); fim None = ainda pausada (US8).
PausePeriod = tuple[datetime, datetime | None]


def house_instant(day: date, moment: time) -> datetime:
    """Data e horário locais da casa -> instante com fuso (zoneinfo; sem somar horas à mão)."""
    return datetime.combine(day, moment, tzinfo=HOUSE_TZ)


def _paused_on_day(record: AssignmentRecord, day: date) -> bool:
    state = record.state
    return (
        state.paused_on is not None
        and state.paused_on <= day
        and (state.resume_on is None or day < state.resume_on)
    )


def occurrences_on(record: AssignmentRecord, day: date) -> list[time]:
    """Horários da associação neste dia: vigência, encerramento (`ended_at`), pausa e
    agendamentos da 011; sem repetir. Não olha a criação nem o residente (o chamador filtra)."""
    state = record.state
    if day < state.starts_on or (state.ends_on is not None and day > state.ends_on):
        return []
    if _paused_on_day(record, day):
        return []
    found = times_on(state.schedules, day)
    if state.ended_at is not None:
        found = [t for t in found if house_instant(day, t) <= state.ended_at]
    return found


def in_pause(moment: datetime, pauses: Sequence[PausePeriod]) -> bool:
    """O instante cai dentro de algum período de pausa geral? (US8)"""
    return any(start <= moment and (end is None or moment < end) for start, end in pauses)


def desired_tasks(
    record: AssignmentRecord,
    day: date,
    *,
    after: datetime,
    pauses: Sequence[PausePeriod] = (),
) -> list[NewTask]:
    """Tarefas desejadas do dia com `scheduled_at > after` (FR-005: `after` >= criação),
    fora de qualquer pausa geral."""
    tasks = []
    for moment in occurrences_on(record, day):
        at = house_instant(day, moment)
        if at <= after or in_pause(at, pauses):
            continue
        tasks.append(
            NewTask(
                resident_id=record.resident_id,
                assignment_id=record.id,
                template_id=record.template_id,
                template_version=record.state.template_version,
                day=day,
                time=moment,
                scheduled_at=at,
            )
        )
    return tasks


def lock_active(task: TaskRecord, now: datetime) -> bool:
    return task.lock is not None and now < task.lock.seen_at + LOCK_TTL


def task_status(task: TaskRecord, now: datetime) -> ShownStatus:
    """Situação exibida: reserva ativa -> in_progress; pendente 30 min depois -> late."""
    if task.status == "completed":
        return "done"
    if task.status in ("skipped", "cancelled"):
        return task.status
    if lock_active(task, now):
        return "in_progress"
    if now > task.scheduled_at + LATE_AFTER:
        return "late"
    return "pending"


def window_open(task: TaskRecord, now: datetime) -> bool:
    """Registrar (iniciar/concluir/desfazer não realizado) até o fim do dia seguinte (FR-021)."""
    return local_now(now).date() <= task.day + timedelta(days=1)


def late_record(task: TaskRecord, done_at: datetime) -> bool:
    """Registro depois da tolerância de atraso -> marca "registrado depois" (FR-021)."""
    return done_at > task.scheduled_at + LATE_AFTER
