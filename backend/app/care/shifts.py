"""Plantões configuráveis (feature 020, US4): regras puras e porta de persistência.

STUB do sdd-plan: tipos e Protocol são o ponto de partida; as funções com `NotImplementedError`
são escritas nas tasks da fase US4. Regras em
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

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time
from typing import Any, Literal, Protocol

from app.care.models import CareEvent

MIN_SHIFTS = 1
MAX_SHIFTS = 4
NAME_MAX = 30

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
    raise NotImplementedError


def shift_of(shifts: Sequence[Shift], day: date, at: time) -> tuple[Shift, date] | None:
    """Plantão e DIA DO PLANTÃO de uma hora prevista do dia `day` (a das 02:00 de 23/12 num
    noturno 19-07 devolve `(noturno, 22/12)`). `None` sem plantões."""
    raise NotImplementedError


def window(shift: Shift, day: date) -> tuple[datetime, datetime]:
    """[início, fim) do plantão do dia `day` em instantes com fuso (filtro do relatório 019)."""
    raise NotImplementedError


def shifts_json(config: ShiftConfig) -> dict[str, Any]:
    """`{shifts: [{key, name, start, end}], version, at, by}` da API."""
    raise NotImplementedError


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
