"""Regras puras das doses (017): ocorrências, doses desejadas, "Hoje" da aba e grade do mês.

Sem FastAPI e sem banco. Regras em .sdd/specs/017-medicacao-residente/logic/doses.md. As
ocorrências reusam `schedule.times_on` e `routine.house_instant`/`in_pause` da 011/012 (uma regra
só); a dose prevista é uma `NewTask` com `medication_id` (D-002).
"""

from collections.abc import Callable, Sequence
from dataclasses import replace
from datetime import date, datetime, time, timedelta
from typing import Any

from app.care.routine import PausePeriod, house_instant, in_pause, task_status
from app.care.schedule import hhmm, local_now, times_on
from app.care.task_models import NewTask, TaskRecord
from app.medication.models import AdministrationRecord, MedRecord


def occurrences(med: MedRecord, day: date) -> list[time]:
    """Horários da dose neste dia (logic/doses.md §1). Não olha a criação nem o residente."""
    state = med.state
    if state.kind != "scheduled" or not state.in_routine or state.schedule is None:
        return []
    if day < state.starts_on or (state.ends_on is not None and day > state.ends_on):
        return []
    found = times_on((state.schedule,), day)
    if state.ended_at is not None:
        found = [t for t in found if house_instant(day, t) <= state.ended_at]
    return found


def desired(
    med: MedRecord, day: date, *, after: datetime, pauses: Sequence[PausePeriod] = ()
) -> list[NewTask]:
    """Doses desejadas do dia com `scheduled_at > after`, fora das pausas gerais (US8)."""
    tasks = []
    for moment in occurrences(med, day):
        at = house_instant(day, moment)
        if at <= after or in_pause(at, pauses):
            continue
        tasks.append(
            NewTask(
                resident_id=med.resident_id,
                assignment_id=None,
                template_id=None,
                template_version=0,
                day=day,
                time=moment,
                scheduled_at=at,
                medication_id=med.id,
            )
        )
    return tasks


def today_counts(tasks: Sequence[TaskRecord], now: datetime) -> dict[str, int]:
    """Contagem do "Hoje" da aba (FR-024): doses de hoje, sem as canceladas."""
    shown = [task_status(t, now) for t in tasks if t.status != "cancelled"]
    return {
        "recorded": sum(1 for s in shown if s in ("done", "skipped")),
        "total": len(shown),
        "late": sum(1 for s in shown if s == "late"),
    }


# Grade do mês (logic/doses.md §8) --------------------------------------------------------------
def month_days(month: date) -> list[date]:
    """Todos os dias do mês de `month`."""
    first = month.replace(day=1)
    following = (first + timedelta(days=32)).replace(day=1)
    return [first + timedelta(days=i) for i in range((following - first).days)]


def _crosses(med: MedRecord, first: date, last: date) -> bool:
    state = med.state
    return state.starts_on <= last and (state.ends_on is None or state.ends_on >= first)


def _mark(task: TaskRecord, now: datetime) -> str:
    if task.status == "completed":
        return "given"
    if task.status == "skipped":
        return "not_given"
    if task.status == "cancelled":
        return "none"
    # reservada ou não, o que a grade mostra é se o horário já passou do prazo (30 min)
    return "late" if task_status(replace(task, lock=None), now) == "late" else "pending"


def grid(
    meds: Sequence[MedRecord],
    tasks: Sequence[TaskRecord],
    administrations: Sequence[AdministrationRecord],
    month: date,
    now: datetime,
    *,
    entry: Callable[[AdministrationRecord], dict[str, Any]],
) -> list[dict[str, Any]]:
    """Linhas "medicamento × horário" (e uma por "se necessário"), na ordem do protótipo: horário,
    nome, início; os "se necessário" no fim."""
    days = month_days(month)
    first, last = days[0], days[-1]
    today = local_now(now).date()
    by_id = {m.id: m for m in meds}
    in_month = [t for t in tasks if first <= t.day <= last and t.medication_id in by_id]
    current = [a for a in administrations if a.replaced_by_id is None]
    of_task = {a.task_id: a for a in current if a.task_id is not None}

    slots = {(t.medication_id, t.time): {} for t in in_month if t.status != "cancelled"}
    for med in meds:
        state = med.state
        if state.kind == "scheduled" and state.in_routine and state.schedule is not None:
            if _crosses(med, first, last):
                for moment in state.schedule.times:
                    slots.setdefault((med.id, moment), {})
    for task in in_month:
        cells = slots.get((task.medication_id, task.time))
        if cells is not None:
            cells[task.day] = task

    rows: list[tuple[tuple, dict[str, Any]]] = []
    for (medication_id, moment), found in slots.items():
        med = by_id[medication_id]
        cells = []
        for day in days:
            task = found.get(day)
            cell: dict[str, Any] = {"day": day.day, "mark": "none"}
            if task is not None:
                cell["mark"] = _mark(task, now)
                if cell["mark"] != "none":
                    cell["taskId"] = task.id
                    if task.id in of_task:
                        cell["administrationId"] = of_task[task.id].id
            elif day > today and moment in occurrences(med, day):
                cell["mark"] = "pending"  # previsão pelo agendamento atual
            cells.append(cell)
        rows.append(
            ((0, moment, med.state.name, med.state.starts_on), _row(med, moment, today, cells))
        )

    for med in meds:
        if med.state.kind != "prn":
            continue
        mine = [
            a
            for a in current
            if a.medication_id == med.id
            and a.task_id is None
            and first <= local_now(a.given_at).date() <= last
        ]
        if not mine and not _crosses(med, first, last):
            continue
        cells = []
        for day in days:
            of_day = sorted(
                (a for a in mine if local_now(a.given_at).date() == day),
                key=lambda a: (a.given_at, a.recorded_at),
            )
            cell = {"day": day.day, "mark": "none"}
            if of_day:
                cell["count"] = sum(1 for a in of_day if a.outcome == "given")
                cell["entries"] = [entry(a) for a in of_day]
            cells.append(cell)
        rows.append(
            ((1, time(0, 0), med.state.name, med.state.starts_on), _row(med, None, today, cells))
        )

    return [row for _key, row in sorted(rows, key=lambda pair: pair[0])]


def _row(
    med: MedRecord, moment: time | None, today: date, cells: list[dict[str, Any]]
) -> dict[str, Any]:
    state = med.state
    ended = state.ends_on is not None and (state.ends_on < today or state.ended_at is not None)
    return {
        "medicationId": med.id,
        "name": state.name,
        "strength": state.strength,
        "dose": state.dose,
        "kind": state.kind,
        # 020: só na dose variável (a correção do "se necessário" pede a dose aplicada)
        **({"doseUnit": state.dose_unit} if state.dose_variable else {}),
        "time": None if moment is None else hhmm(moment),
        "ended": ended,
        "endsOn": None if state.ends_on is None else state.ends_on.isoformat(),
        "cells": cells,
    }
