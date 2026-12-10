"""Estado geral da Rotina (012, US8): pausa geral e dias não gerados (D-013, D-014, R-010).

Store próprio, fora do Protocol travado do `TaskStore`. Regras em
.sdd/specs/012-rotina-cuidados/logic/tasks.md › Pausa geral; tabelas `care_routine_pauses` e
`care_routine_not_generated` da `0005`. Os eventos `routine_paused`/`routine_resumed` vão para
`care_events` na MESMA transação da mudança, sem modelo e sem residente (R-011).

Há duas implementações: PostgreSQL (nuvem e conformidade) e uma em memória **no app**, usada só
quando não há banco nem injeção (testes com os fakes das outras features).
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import date, datetime, time
from typing import TYPE_CHECKING, Any, Protocol

from app.care.models import CareEvent
from app.care.routine import PausePeriod, house_instant

if TYPE_CHECKING:
    from psycopg_pool import AsyncConnectionPool


@dataclass(frozen=True, slots=True)
class RoutinePause:
    id: str
    started_at: datetime
    started_by_id: str
    started_by_name: str
    reason: str
    resume_on: date | None = None
    ended_at: datetime | None = None
    ended_by_id: str | None = None
    ended_by_name: str | None = None


def pause_end(pause: RoutinePause) -> datetime | None:
    """Fim do período: retomada manual, 00:00 da data de retorno, ou None (até retomar)."""
    if pause.ended_at is not None:
        return pause.ended_at
    if pause.resume_on is not None:
        return house_instant(pause.resume_on, time(0, 0))
    return None


def active_at(pause: RoutinePause, moment: datetime) -> bool:
    end = pause_end(pause)
    return pause.started_at <= moment and (end is None or moment < end)


def periods(pauses: Sequence[RoutinePause]) -> list[PausePeriod]:
    return [(p.started_at, pause_end(p)) for p in pauses]


class RoutineStateStore(Protocol):
    async def pauses(self) -> list[RoutinePause]:
        """Todas as pausas, da mais antiga para a mais nova."""
        ...

    async def start_pause(self, pause: RoutinePause, *, event: CareEvent) -> bool:
        """Abre a pausa e grava o evento. False (nada gravado) se o `request_id` já foi usado ou
        se já há uma pausa ativa em `pause.started_at`. Uma pausa aberta já vencida pela data é
        fechada antes, em `pause_end`, sem evento."""
        ...

    async def end_pause(
        self, *, now: datetime, actor_id: str, actor_name: str, event: CareEvent
    ) -> bool:
        """Fecha a pausa ativa em `now` e grava o evento. False sem pausa ativa ou reenvio."""
        ...

    async def find_request(self, request_id: str) -> bool: ...

    async def mark_not_generated(self, days: Sequence[date], *, at: datetime) -> None: ...

    async def not_generated(self, day: date) -> bool: ...


class InMemoryRoutineStateStore:
    """Implementação em memória do app (R-010): só sem banco e sem injeção."""

    def __init__(self) -> None:
        self.items: list[RoutinePause] = []
        self.events: list[CareEvent] = []
        self.days: dict[date, datetime] = {}

    async def pauses(self) -> list[RoutinePause]:
        return sorted(self.items, key=lambda p: p.started_at)

    async def find_request(self, request_id: str) -> bool:
        return any(e.request_id == request_id for e in self.events)

    def _open(self) -> int | None:
        return next((i for i, p in enumerate(self.items) if p.ended_at is None), None)

    async def start_pause(self, pause: RoutinePause, *, event: CareEvent) -> bool:
        if event.request_id is not None and await self.find_request(event.request_id):
            return False
        index = self._open()
        if index is not None:
            current = self.items[index]
            if active_at(current, pause.started_at):
                return False
            self.items[index] = replace(current, ended_at=pause_end(current))
        self.items.append(pause)
        self.events.append(event)
        return True

    async def end_pause(
        self, *, now: datetime, actor_id: str, actor_name: str, event: CareEvent
    ) -> bool:
        if event.request_id is not None and await self.find_request(event.request_id):
            return False
        index = self._open()
        if index is None or not active_at(self.items[index], now):
            return False
        self.items[index] = replace(
            self.items[index], ended_at=now, ended_by_id=actor_id, ended_by_name=actor_name
        )
        self.events.append(event)
        return True

    async def mark_not_generated(self, days: Sequence[date], *, at: datetime) -> None:
        for day in days:
            self.days.setdefault(day, at)

    async def not_generated(self, day: date) -> bool:
        return day in self.days


_PAUSE_COLUMNS = (
    "id::text AS id, started_at, started_by_id::text AS started_by_id, started_by_name, reason,"
    " resume_on, ended_at, ended_by_id::text AS ended_by_id, ended_by_name"
)


def _pause(row) -> RoutinePause:
    return RoutinePause(**row)


class PostgresRoutineStateStore:
    """Uma transação por operação; a tabela das pausas fica travada durante abrir e fechar, para
    que duas ações simultâneas do gestor não abram duas pausas nem gravem dois eventos."""

    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def _guarded(self, event: CareEvent, change) -> bool:
        """Transação de abrir/fechar; um reenvio simultâneo (índice único do `request_id`) vira
        "nada gravado"."""
        from psycopg.errors import UniqueViolation

        from app.care.postgres import REQUEST_CONSTRAINT, _insert_event

        try:
            async with self._pool.connection() as conn, conn.transaction():
                fresh, current = await self._locked(conn, event.request_id)
                if not fresh or not await change(conn, current):
                    return False
                await _insert_event(conn, event)
        except UniqueViolation as exc:
            if exc.diag.constraint_name == REQUEST_CONSTRAINT:
                return False
            raise
        return True

    async def pauses(self) -> list[RoutinePause]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_PAUSE_COLUMNS} FROM care_routine_pauses ORDER BY started_at, id"
            )
            return [_pause(row) for row in await cursor.fetchall()]

    async def find_request(self, request_id: str) -> bool:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT 1 FROM care_events WHERE request_id = %s", (request_id,)
            )
            return await cursor.fetchone() is not None

    async def _locked(self, conn: Any, request_id: str | None):
        await conn.execute("LOCK TABLE care_routine_pauses IN SHARE ROW EXCLUSIVE MODE")
        if request_id is not None:
            cursor = await conn.execute(
                "SELECT 1 FROM care_events WHERE request_id = %s", (request_id,)
            )
            if await cursor.fetchone() is not None:
                return False, None
        cursor = await conn.execute(
            f"SELECT {_PAUSE_COLUMNS} FROM care_routine_pauses WHERE ended_at IS NULL"
        )
        row = await cursor.fetchone()
        return True, None if row is None else _pause(row)

    async def start_pause(self, pause: RoutinePause, *, event: CareEvent) -> bool:
        async def change(conn, current: RoutinePause | None) -> bool:
            if current is not None:
                if active_at(current, pause.started_at):
                    return False
                await conn.execute(
                    "UPDATE care_routine_pauses SET ended_at = %s WHERE id = %s",
                    (pause_end(current), current.id),
                )
            await conn.execute(
                "INSERT INTO care_routine_pauses (id, started_at, started_by_id,"
                " started_by_name, reason, resume_on) VALUES (%s, %s, %s, %s, %s, %s)",
                (
                    pause.id,
                    pause.started_at,
                    pause.started_by_id,
                    pause.started_by_name,
                    pause.reason,
                    pause.resume_on,
                ),
            )
            return True

        return await self._guarded(event, change)

    async def end_pause(
        self, *, now: datetime, actor_id: str, actor_name: str, event: CareEvent
    ) -> bool:
        async def change(conn, current: RoutinePause | None) -> bool:
            if current is None or not active_at(current, now):
                return False
            await conn.execute(
                "UPDATE care_routine_pauses SET ended_at = %s, ended_by_id = %s,"
                " ended_by_name = %s WHERE id = %s",
                (now, actor_id, actor_name, current.id),
            )
            return True

        return await self._guarded(event, change)

    async def mark_not_generated(self, days: Sequence[date], *, at: datetime) -> None:
        if not days:
            return
        async with self._pool.connection() as conn, conn.transaction():
            async with conn.cursor() as cursor:
                await cursor.executemany(
                    "INSERT INTO care_routine_not_generated (day, marked_at) VALUES (%s, %s)"
                    " ON CONFLICT (day) DO NOTHING",
                    [(day, at) for day in days],
                )

    async def not_generated(self, day: date) -> bool:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT 1 FROM care_routine_not_generated WHERE day = %s", (day,)
            )
            return await cursor.fetchone() is not None


def new_pause_id() -> str:
    return str(uuid.uuid4())
