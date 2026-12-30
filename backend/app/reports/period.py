"""Período do relatório (019): datas ou plantão (logic/report.md §3). Puro."""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from app.care.routine import house_instant
from app.care.schedule import local_now
from app.care.service import CareError
from app.care.shifts import Shift, window

MAX_DAYS = 93
MIN_YEAR = 1900  # antes disso é erro de digitação, e o ano 1 estoura a conta de datas
_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


def br_date(day: date) -> str:
    return day.strftime("%d/%m/%Y")


@dataclass(frozen=True, slots=True)
class Period:
    since: date  # `from` pedido (no plantão, o dia em que ele começa)
    until: date  # último dia com registro possível
    start: datetime  # [start, end) em instantes com fuso
    end: datetime
    shift: Shift | None = None

    def holds(self, at: datetime) -> bool:
        return self.start <= at < self.end

    def holds_day(self, day: date) -> bool:
        """Registro que só tem data (avaliação): no plantão, o dia em que ele começa."""
        return day == self.since if self.shift else self.since <= day <= self.until

    @property
    def days(self) -> list[date]:
        return [self.since + timedelta(days=n) for n in range((self.until - self.since).days + 1)]

    @property
    def label(self) -> str:
        if self.shift is None:
            return f"{br_date(self.since)} a {br_date(self.until)}"
        return (
            f"Plantão {self.shift.name} de {br_date(self.since)}"
            f" ({self.shift.start:%H:%M} a {self.shift.end:%H:%M})"
        )


def _invalid(field: str, reason: str) -> CareError:
    return CareError("invalid-field", field=field, reason=reason)


def _date(raw: object, field: str) -> date:
    if isinstance(raw, str) and _DATE.fullmatch(raw):
        try:
            day = date.fromisoformat(raw)
        except ValueError:
            raise _invalid(field, "invalid") from None
        if day.year >= MIN_YEAR:
            return day
    raise _invalid(field, "invalid")


def parse_period(
    since: object, until: object, shift_key: object, shifts: Sequence[Shift], now: datetime
) -> Period:
    today = local_now(now).date()
    first = _date(since, "from")
    if first > today:
        raise _invalid("from", "future")
    if shift_key not in (None, ""):
        shift = next((s for s in shifts if s.key == shift_key), None)
        if shift is None:
            raise _invalid("shift", "invalid")
        start, end = window(shift, first)
        return Period(first, local_now(end - timedelta(minutes=1)).date(), start, end, shift)
    last = _date(until, "to")
    if last > today:
        raise _invalid("to", "future")
    if last < first:
        raise _invalid("from", "inverted")
    if (last - first).days >= MAX_DAYS:
        raise _invalid("from", "too-long")
    return Period(
        first,
        last,
        house_instant(first, time.min),
        house_instant(last + timedelta(days=1), time.min),
    )
