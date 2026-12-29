"""Plantões configuráveis (feature 020, US4): regras puras e porta de persistência.

Regras em
.sdd/specs/020-complementos-registro/logic/plantoes.md; espelho da VALIDAÇÃO em
`frontend/src/features/care/shifts/shifts.ts` (os dois rodam
`backend/tests/fixtures/shift_cases_020.json`). O agrupamento da Rotina é calculado aqui, no
servidor (cada linha ganha `shift`), e a tela só agrupa pelo que recebe (D-011).

Regras que o executor erra sem saber:

* horas `HH:MM` de 00:00 a 23:59, no fuso da casa (`app.care.schedule.HOUSE_TZ`), nunca UTC;
* um plantão pode virar a meia-noite (início > fim) e PERTENCE AO DIA EM QUE COMEÇA: a tarefa
  das 02:00 de 23/12 é do "Noturno de 22/12" (FR-023);
* o conjunto cobre as 24 h sem buraco nem sobreposição; o erro diz o horário (`at`) e os
  plantões envolvidos;
* sem plantões configurados, nada muda: as linhas da Rotina NÃO ganham `shift`.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any, Literal, Protocol

from app.care.definitions import name_key
from app.care.models import CareEvent
from app.care.schedule import HOUSE_TZ

MIN_SHIFTS = 1
MAX_SHIFTS = 4
NAME_MAX = 30
DAY = 24 * 60
_HHMM = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")

ShiftError = Literal[
    "count",  # menos de 1 ou mais de 4
    "name",  # vazio, longo demais ou repetido (sem acento e sem maiúsculas)
    "time",  # hora fora de HH:MM
    "empty",  # início igual ao fim
    "gap",  # buraco: `at` = primeira hora descoberta
    "overlap",  # sobreposição: `at` = primeira hora em dois plantões
]


@dataclass(frozen=True, slots=True)
class Shift:
    key: str  # estável: "s1".."s4" na ordem do dia, a partir do que começa mais cedo
    name: str
    start: time
    end: time  # exclusivo; end <= start = vira a meia-noite


@dataclass(frozen=True, slots=True)
class ShiftConfig:
    shifts: tuple[Shift, ...]  # vazio = sem plantões (Rotina por Manhã/Tarde/Noite)
    version: int  # 0 = nunca configurado; sobe a cada gravação (versão otimista)
    at: datetime | None
    by_name: str | None


class InvalidShifts(ValueError):
    def __init__(self, reason: ShiftError, *, at: str | None = None, names=()) -> None:
        super().__init__(reason)
        self.reason = reason
        self.at = at  # "HH:MM"
        self.names = tuple(names)


def parse_shifts(raw: Any) -> tuple[Shift, ...]:
    """Lista `[{name, start, end}]` -> plantões validados e ordenados pelo início (vazio
    permitido: "Remover todos"). Recusa com `InvalidShifts`."""
    if not isinstance(raw, list) or len(raw) > MAX_SHIFTS:
        raise InvalidShifts("count")
    if not raw:
        return ()
    parsed: list[tuple[str, time, time]] = []
    for item in raw:
        if not isinstance(item, dict):
            raise InvalidShifts("name")
        name = item.get("name")
        name = " ".join(name.split()) if isinstance(name, str) else ""
        if not name or len(name) > NAME_MAX:
            raise InvalidShifts("name", names=(name,) if name else ())
        start, end = _clock(item.get("start")), _clock(item.get("end"))
        if start is None or end is None:
            raise InvalidShifts("time", names=(name,))
        if start == end and len(raw) > 1:
            raise InvalidShifts("empty", names=(name,))
        parsed.append((name, start, end))
    keys = [name_key(name) for name, _start, _end in parsed]
    for index, key in enumerate(keys):
        if key in keys[:index]:
            raise InvalidShifts("name", names=(parsed[index][0],))
    parsed.sort(key=lambda item: item[1])
    _cover(parsed)
    return tuple(Shift(f"s{i}", name, start, end) for i, (name, start, end) in enumerate(parsed, 1))


def _clock(value: Any) -> time | None:
    if not isinstance(value, str) or not _HHMM.fullmatch(value):
        return None
    return time(int(value[:2]), int(value[3:]))


def _minute(value: time) -> int:
    return value.hour * 60 + value.minute


def _hhmm(minute: int) -> str:
    return f"{minute // 60:02d}:{minute % 60:02d}"


def _cover(parsed: list[tuple[str, time, time]]) -> None:
    """As 24 h cobertas uma vez: a sobreposição é conferida antes do buraco, desde 00:00."""
    marks: list[list[str]] = [[] for _ in range(DAY)]
    for name, start, end in parsed:
        first, last = _minute(start), _minute(end)
        if last <= first:
            last += DAY
        for minute in range(first, last):
            marks[minute % DAY].append(name)
    for minute, names in enumerate(marks):
        if len(names) > 1:
            raise InvalidShifts("overlap", at=_hhmm(minute), names=names)
    for minute, names in enumerate(marks):
        if not names:
            after = next(m for step in range(1, DAY) if (m := marks[(minute + step) % DAY]))
            before = next(m for step in range(1, DAY) if (m := marks[(minute - step) % DAY]))
            raise InvalidShifts("gap", at=_hhmm(minute), names=tuple(dict.fromkeys(before + after)))


def shift_of(shifts: Sequence[Shift], day: date, at: time) -> tuple[Shift, date] | None:
    """Plantão e DIA DO PLANTÃO de uma hora prevista do dia `day` (a das 02:00 de 23/12 num
    noturno 19-07 devolve `(noturno, 22/12)`). `None` sem plantões."""
    for shift in shifts:
        wraps = shift.end <= shift.start
        inside = at >= shift.start or at < shift.end if wraps else shift.start <= at < shift.end
        if inside:
            return shift, day - timedelta(days=1) if wraps and at < shift.end else day
    return None


def window(shift: Shift, day: date) -> tuple[datetime, datetime]:
    """[início, fim) do plantão do dia `day` em instantes com fuso (filtro do relatório 019)."""
    last = day + timedelta(days=1) if shift.end <= shift.start else day
    return (
        datetime.combine(day, shift.start, HOUSE_TZ),
        datetime.combine(last, shift.end, HOUSE_TZ),
    )


def shifts_json(config: ShiftConfig) -> dict[str, Any]:
    """`{shifts: [{key, name, start, end}], version, at, by}` da API."""
    return {
        "shifts": [shift_json(shift) for shift in config.shifts],
        "version": config.version,
        "at": None if config.at is None else config.at.isoformat(),
        "by": None if config.by_name is None else {"name": config.by_name},
    }


def shift_json(shift: Shift) -> dict[str, str]:
    return {
        "key": shift.key,
        "name": shift.name,
        "start": f"{shift.start:%H:%M}",
        "end": f"{shift.end:%H:%M}",
    }


def describe(shifts: Sequence[Shift]) -> str:
    """Texto curto do evento de Logs."""
    if not shifts:
        return "Manhã, Tarde e Noite"
    return ", ".join(f"{s.name} {s.start:%H:%M}–{s.end:%H:%M}" for s in shifts)


class ShiftStore(Protocol):
    async def current(self) -> ShiftConfig: ...

    async def save(
        self,
        shifts: tuple[Shift, ...],
        *,
        expected_version: int,
        at: datetime,
        actor_id: str,
        actor_name: str,
        event: CareEvent,
    ) -> ShiftConfig:
        """Anexa a configuração nova (só de anexar; a mais recente vale) e o evento
        `shifts_changed` em `care_events`, numa transação. `ShiftsConflict` na versão errada;
        `RequestReplayed` (de `app.care.store`) no reenvio."""
        ...


class ShiftsConflict(Exception):
    def __init__(self, current: ShiftConfig) -> None:
        super().__init__("shifts-changed")
        self.current = current
