"""`ShiftStore` sobre PostgreSQL (020, US4): configuração só de anexar, a maior versão vale."""

from datetime import datetime, time
from typing import Any

from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.care.models import CareEvent
from app.care.postgres import PostgresCareStore, _insert_event
from app.care.shifts import Shift, ShiftConfig, ShiftsConflict, shift_json
from app.care.store import RequestReplayed

_SELECT = (
    "SELECT version, shifts, at, actor_name FROM care_shift_configs ORDER BY version DESC LIMIT 1"
)


def _config(row: dict[str, Any] | None) -> ShiftConfig:
    if row is None:
        return ShiftConfig(shifts=(), version=0, at=None, by_name=None)
    shifts = tuple(
        Shift(
            item["key"],
            item["name"],
            time.fromisoformat(item["start"]),
            time.fromisoformat(item["end"]),
        )
        for item in row["shifts"]
    )
    return ShiftConfig(shifts, row["version"], row["at"], row["actor_name"])


class PostgresShiftStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool
        self._care = PostgresCareStore(pool)

    async def current(self) -> ShiftConfig:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(_SELECT)
            return _config(await cursor.fetchone())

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
        stale = False
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(_SELECT)
                stale = _config(await cursor.fetchone()).version != expected_version
                if not stale:
                    await conn.execute(
                        "INSERT INTO care_shift_configs"
                        " (version, shifts, at, actor_id, actor_name, request_id)"
                        " VALUES (%s, %s, %s, %s, %s, %s)",
                        (
                            expected_version + 1,
                            Jsonb([shift_json(shift) for shift in shifts]),
                            at,
                            actor_id,
                            actor_name,
                            event.request_id,
                        ),
                    )
                    await _insert_event(conn, event)
        except UniqueViolation:
            found = await self._care.find_request(event.request_id or "")
            if found is not None:
                raise RequestReplayed(found) from None
            stale = True  # outra gravação ficou com o número da versão
        current = await self.current()
        if stale:
            raise ShiftsConflict(current)
        return current
