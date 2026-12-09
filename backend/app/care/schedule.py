"""Regras puras dos agendamentos de cuidado (011): validação, resumo, situação e próximos horários.

Uma só implementação no servidor, espelhada em `frontend/src/features/care/assignments/schedule.ts`;
as duas rodam `backend/tests/fixtures/schedule_cases_011.json`. Regras em
.sdd/specs/011-associacao-cuidados/logic/schedule.md. Sem FastAPI e sem banco.

Tempo: "agora" vem SEMPRE do relógio injetado, convertido para o fuso da casa (`local_now`);
nunca `date.today()` nem UTC cru.
"""

import calendar
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any, Literal
from zoneinfo import ZoneInfo

from app.care.assignment_models import (
    MAX_NOTES,
    MAX_SCHEDULES,
    MAX_TIMES,
    SCHEDULE_KINDS,
    AssignmentState,
    Schedule,
)

HOUSE_TZ = ZoneInfo("America/Sao_Paulo")
NEXT_COUNT = 5
HORIZON_DAYS = 400
Status = Literal["future", "active", "paused", "ended"]

_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_TIME = re.compile(r"^(\d{1,2}):(\d{2})$")
WEEKDAY_NAMES = ("segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo")


class ScheduleError(Exception):
    """Entrada inválida; `field` é o caminho (ex.: `schedules.0.times.1`)."""

    def __init__(self, field: str, reason: str) -> None:
        super().__init__(f"{field}: {reason}")
        self.field = field
        self.reason = reason


@dataclass(frozen=True, slots=True)
class AssignmentInput:
    starts_on: date
    ends_on: date | None
    notes: str | None
    schedules: tuple[Schedule, ...]


# Tempo ----------------------------------------------------------------------------------------
def local_now(now: datetime) -> datetime:
    """Instante do relógio no fuso da casa (aceita só datetime com fuso)."""
    return now.astimezone(HOUSE_TZ)


# Entrada --------------------------------------------------------------------------------------
def parse_date(raw: Any, field: str) -> date:
    if not isinstance(raw, str) or not _DATE.match(raw):
        raise ScheduleError(field, "invalid")
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise ScheduleError(field, "invalid") from None


def _optional_date(raw: Any, field: str) -> date | None:
    return None if raw is None else parse_date(raw, field)


def _notes(raw: Any) -> str | None:
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise ScheduleError("notes", "invalid")
    text = " ".join(raw.split())
    if not text:
        return None
    if len(text) > MAX_NOTES:
        raise ScheduleError("notes", "too-long")
    return text


def _days(raw: Any, field: str, high: int) -> tuple[int, ...]:
    if not isinstance(raw, list):
        raise ScheduleError(field, "invalid")
    for value in raw:
        if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= high:
            raise ScheduleError(field, "invalid")
    if not raw:
        raise ScheduleError(field, "no-days")
    return tuple(sorted(set(raw)))


def _times(raw: Any, field: str) -> tuple[time, ...]:
    if not isinstance(raw, list):
        raise ScheduleError(field, "invalid")
    if not raw:
        raise ScheduleError(field, "no-times")
    if len(raw) > MAX_TIMES:
        raise ScheduleError(field, "too-many-times")
    seen: set[time] = set()
    for index, value in enumerate(raw):
        match = _TIME.match(value) if isinstance(value, str) else None
        hour, minute = (int(match[1]), int(match[2])) if match else (-1, -1)
        if not (0 <= hour <= 23 and 0 <= minute <= 59):
            raise ScheduleError(f"{field}.{index}", "invalid-time")
        parsed = time(hour, minute)
        if parsed in seen:
            raise ScheduleError(f"{field}.{index}", "duplicate-time")
        seen.add(parsed)
    return tuple(sorted(seen))


def parse_schedule(raw: Any, index: int, *, today: date) -> Schedule:
    path = f"schedules.{index}"
    if not isinstance(raw, Mapping):
        raise ScheduleError(path, "invalid")
    kind = raw.get("kind")
    if kind not in SCHEDULE_KINDS:
        raise ScheduleError(f"{path}.kind", "invalid")
    weekdays: tuple[int, ...] = ()
    month_days: tuple[int, ...] = ()
    on_date: date | None = None
    if kind == "weekly":
        weekdays = _days(raw.get("weekdays"), f"{path}.weekdays", 7)
    elif kind == "monthly":
        month_days = _days(raw.get("monthDays"), f"{path}.monthDays", 31)
    elif kind == "once":
        if raw.get("onDate") is None:
            raise ScheduleError(f"{path}.onDate", "required")
        on_date = parse_date(raw.get("onDate"), f"{path}.onDate")
        if on_date < today:
            raise ScheduleError(f"{path}.onDate", "past-date")
    times = _times(raw.get("times"), f"{path}.times")
    return Schedule(kind, times, weekdays, month_days, on_date)


def parse_assignment_input(raw: Mapping[str, Any], *, today: date) -> AssignmentInput:
    """Vigência, observações e agendamentos (logic/schedule.md §2; `templateId` fica de fora)."""
    starts_on = today if raw.get("startsOn") is None else parse_date(raw["startsOn"], "startsOn")
    ends_on = _optional_date(raw.get("endsOn"), "endsOn")
    if ends_on is not None and ends_on < starts_on:
        raise ScheduleError("endsOn", "before-start")
    notes = _notes(raw.get("notes"))
    schedules = raw.get("schedules")
    if not isinstance(schedules, list):
        raise ScheduleError("schedules", "invalid")
    if not schedules:
        raise ScheduleError("schedules", "no-schedules")
    if len(schedules) > MAX_SCHEDULES:
        raise ScheduleError("schedules", "too-many-schedules")
    parsed = tuple(parse_schedule(item, i, today=today) for i, item in enumerate(schedules))
    return AssignmentInput(starts_on, ends_on, notes, parsed)


def parse_resume_on(raw: Any, *, today: date) -> date | None:
    """Retomada opcional da pausa: posterior ao dia da pausa (hoje)."""
    resume_on = _optional_date(raw, "resumeOn")
    if resume_on is not None and resume_on <= today:
        raise ScheduleError("resumeOn", "before-pause")
    return resume_on


# Formato JSON (API e jsonb) -------------------------------------------------------------------
def hhmm(value: time) -> str:
    return f"{value.hour:02d}:{value.minute:02d}"


def schedule_json(schedule: Schedule) -> dict[str, Any]:
    return {
        "kind": schedule.kind,
        "times": [hhmm(t) for t in schedule.times],
        "weekdays": list(schedule.weekdays),
        "monthDays": list(schedule.month_days),
        "onDate": None if schedule.on_date is None else schedule.on_date.isoformat(),
    }


def schedule_from_json(data: Mapping[str, Any]) -> Schedule:
    """Inverso de `schedule_json` para dados já normalizados (gravados pelo serviço)."""
    return Schedule(
        kind=data["kind"],
        times=tuple(time.fromisoformat(t) for t in data["times"]),
        weekdays=tuple(data.get("weekdays") or ()),
        month_days=tuple(data.get("monthDays") or ()),
        on_date=None if data.get("onDate") is None else date.fromisoformat(data["onDate"]),
    )


# Resumo ---------------------------------------------------------------------------------------
def _join(parts: Sequence[str]) -> str:
    if len(parts) < 2:
        return "".join(parts)
    return ", ".join(parts[:-1]) + " e " + parts[-1]


def summarize_schedule(schedule: Schedule) -> str:
    times = _join([hhmm(t) for t in schedule.times])
    if schedule.kind == "daily" or (schedule.kind == "weekly" and len(schedule.weekdays) == 7):
        return f"Todos os dias às {times}"
    if schedule.kind == "weekly":
        days = _join([WEEKDAY_NAMES[d - 1] for d in schedule.weekdays])
        return f"{days[:1].upper()}{days[1:]} às {times}"
    if schedule.kind == "monthly":
        return f"Todo dia {_join([str(d) for d in schedule.month_days])} do mês às {times}"
    assert schedule.on_date is not None
    return f"Em {schedule.on_date.strftime('%d/%m/%Y')} às {times}"


def summary(schedules: Iterable[Schedule]) -> str:
    return " · ".join(summarize_schedule(s) for s in schedules)


# Situação e próximos --------------------------------------------------------------------------
def status(state: AssignmentState, today: date) -> Status:
    if state.ended_at is not None or (state.ends_on is not None and state.ends_on < today):
        return "ended"
    if state.starts_on > today:
        return "future"
    if _paused_on_day(state, today):
        return "paused"
    return "active"


def _paused_on_day(state: AssignmentState, day: date) -> bool:
    return (
        state.paused_on is not None
        and state.paused_on <= day
        and (state.resume_on is None or day < state.resume_on)
    )


def applies(schedule: Schedule, day: date) -> bool:
    """O agendamento vale neste dia? (dia 29 a 31 em mês curto vale no último dia, FR-009)"""
    if schedule.kind == "daily":
        return True
    if schedule.kind == "weekly":
        return day.isoweekday() in schedule.weekdays
    if schedule.kind == "monthly":
        last = calendar.monthrange(day.year, day.month)[1]
        return day.day in schedule.month_days or (
            day.day == last and any(d > last for d in schedule.month_days)
        )
    return schedule.on_date == day


def times_on(schedules: Iterable[Schedule], day: date) -> list[time]:
    """Horários do dia, sem repetir entre agendamentos (FR-011), em ordem."""
    return sorted({t for s in schedules if applies(s, day) for t in s.times})


def next_occurrences(state: AssignmentState, now: datetime, count: int = NEXT_COUNT) -> list[str]:
    """Próximos `count` horários `YYYY-MM-DDTHH:MM` (locais) a partir de `now` (com fuso)."""
    if state.ended_at is not None:
        return []
    local = local_now(now)
    today, current = local.date(), time(local.hour, local.minute)
    found: list[str] = []
    day = max(today, state.starts_on)
    for _ in range(HORIZON_DAYS):
        if len(found) >= count or (state.ends_on is not None and day > state.ends_on):
            break
        if not _paused_on_day(state, day):
            for moment in times_on(state.schedules, day):
                if day == today and moment <= current:
                    continue
                found.append(f"{day.isoformat()}T{hhmm(moment)}")
                if len(found) == count:
                    break
        day += timedelta(days=1)
    return found


# Sobreposição (a tela avisa, FR-011) ----------------------------------------------------------
def _can_meet(a: Schedule, b: Schedule) -> bool:
    if a.kind == "once" and b.kind == "once":
        return a.on_date == b.on_date
    if a.kind == "once":
        return a.on_date is not None and applies(b, a.on_date)
    if b.kind == "once":
        return b.on_date is not None and applies(a, b.on_date)
    if "daily" in (a.kind, b.kind):
        return True
    if a.kind == b.kind == "weekly":
        return bool(set(a.weekdays) & set(b.weekdays))
    if a.kind == b.kind == "monthly":
        return bool(set(a.month_days) & set(b.month_days))
    return True  # semanal × mensal sempre podem cair no mesmo dia


def overlaps(schedules: Sequence[Schedule]) -> list[str]:
    found: set[time] = set()
    for i, first in enumerate(schedules):
        for second in schedules[i + 1 :]:
            if _can_meet(first, second):
                found |= set(first.times) & set(second.times)
    return [hhmm(t) for t in sorted(found)]
