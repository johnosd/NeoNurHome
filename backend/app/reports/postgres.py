"""`ReportStore` e `ReportReader` sobre PostgreSQL (019), no pool do acesso.

Cumpre os mesmos casos do fake travado (`tests/test_reports_store_conformance.py`). A leitura
reusa o mapeamento da Rotina e das observações; a variável em vigor vem da visão
`care_observation_series` (015), que já ignora as substituídas.
"""

from collections.abc import Collection, Mapping, Sequence
from dataclasses import replace
from datetime import date

from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.care.task_models import Correction, TaskRecord
from app.care.task_postgres import _COLUMNS, _record
from app.care.variable_models import Observation
from app.care.variable_postgres import _observation
from app.reports.store import ReportEvent


class PostgresReportStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def add_event(self, event: ReportEvent) -> bool:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "INSERT INTO report_events (at, actor_id, actor_name, resident_id, date_from,"
                " date_to, shift_name, blocks, request_id)"
                " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)"
                " ON CONFLICT (request_id) DO NOTHING",
                (
                    event.at,
                    event.actor_id,
                    event.actor_name,
                    event.resident_id,
                    event.date_from,
                    event.date_to,
                    event.shift_name,
                    Jsonb(list(event.blocks)),
                    event.request_id,
                ),
            )
            return cursor.rowcount == 1


class PostgresReportReader:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def tasks(self, resident_id: str, *, start: date, end: date) -> list[TaskRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM care_tasks WHERE resident_id = %s"
                " AND day >= %s AND day <= %s ORDER BY scheduled_at, id",
                (resident_id, start, end),
            )
            return [_record(row) for row in await cursor.fetchall()]

    async def corrections(self, task_ids: Collection[str]) -> Mapping[str, Sequence[Correction]]:
        if not task_ids:
            return {}
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                'SELECT task_id, at, actor_id, actor_name, "before", "after"'
                " FROM care_task_corrections WHERE task_id = ANY(%s::uuid[]) ORDER BY id",
                (list(task_ids),),
            )
            rows = await cursor.fetchall()
        found: dict[str, list[Correction]] = {}
        for row in rows:
            task_id = str(row["task_id"])
            found.setdefault(task_id, []).append(
                Correction(
                    task_id=task_id,
                    at=row["at"],
                    actor_id=str(row["actor_id"]),
                    actor_name=row["actor_name"],
                    before=row["before"],
                    after=row["after"],
                )
            )
        return found

    async def observations(self, resident_id: str, *, start: date, end: date) -> list[Observation]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT o.*, s.variable_code AS effective_code, NULL AS superseded_at,"
                " NULL AS superseded_by_name FROM care_observation_series s"
                " JOIN care_observations o ON o.id = s.id"
                " JOIN care_tasks t ON t.id = o.task_id"
                " WHERE t.resident_id = %s AND t.day >= %s AND t.day <= %s"
                " ORDER BY o.measured_at, o.id",
                (resident_id, start, end),
            )
            rows = await cursor.fetchall()
        found = []
        for row in rows:
            observation = _observation(row)
            data = replace(observation.data, variable=row["effective_code"])
            found.append(replace(observation, data=data))
        return found
