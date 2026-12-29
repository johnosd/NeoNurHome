"""`AssessmentStore` sobre PostgreSQL (020, US3), no pool do acesso.

Versões e medidas são só de anexar (triggers da `0010`). Cada escrita grava a versão, as medidas e
o evento de `resident_history` numa transação; o `request_id` repetido desfaz tudo.
"""

import uuid
from collections.abc import Mapping
from datetime import date, datetime, time
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.residents.assessments import (
    HOUSE_TZ,
    AssessmentConflict,
    AssessmentNotFound,
    AssessmentRecord,
    AssessmentVersion,
    Measure,
    NewAssessment,
)
from app.residents.models import HistoryEvent
from app.residents.postgres import PostgresResidentsStore, _insert_history
from app.residents.store import RequestReplayed

_SELECT = (
    "SELECT a.id AS assessment_id, a.resident_id, a.created_at, a.created_by_name,"
    " v.version, v.assessed_on, v.data, v.actor_id, v.actor_name, v.actor_registration,"
    " v.recorded_at, v.request_id FROM nursing_assessments a"
    " JOIN nursing_assessment_versions v ON v.assessment_id = a.id"
)


def _version(row: Mapping[str, Any], measures: tuple[Measure, ...] = ()) -> AssessmentVersion:
    return AssessmentVersion(
        assessment_id=str(row["assessment_id"]),
        version=row["version"],
        assessed_on=row["assessed_on"],
        data=row["data"],
        measures=measures,
        actor_id=str(row["actor_id"]),
        actor_name=row["actor_name"],
        actor_registration=row["actor_registration"],
        recorded_at=row["recorded_at"],
        request_id=None if row["request_id"] is None else str(row["request_id"]),
    )


def _record(row: Mapping[str, Any]) -> AssessmentRecord:
    return AssessmentRecord(
        id=str(row["assessment_id"]),
        resident_id=str(row["resident_id"]),
        current=_version(row),
        created_at=row["created_at"],
        created_by_name=row["created_by_name"],
    )


async def _insert_version(
    conn: AsyncConnection,
    resident_id: str,
    version: AssessmentVersion,
    event: HistoryEvent,
) -> None:
    await conn.execute(
        "INSERT INTO nursing_assessment_versions (assessment_id, version, assessed_on, data,"
        " actor_id, actor_name, actor_registration, recorded_at, request_id)"
        " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
        (
            version.assessment_id,
            version.version,
            version.assessed_on,
            Jsonb(dict(version.data)),
            version.actor_id,
            version.actor_name,
            version.actor_registration,
            version.recorded_at,
            version.request_id,
        ),
    )
    measured_at = datetime.combine(version.assessed_on, time(12), HOUSE_TZ)
    for measure in version.measures:
        await conn.execute(
            "INSERT INTO nursing_assessment_measures (assessment_id, version, resident_id,"
            " variable_code, value_number, unit, measured_at) VALUES (%s, %s, %s, %s, %s, %s, %s)",
            (
                version.assessment_id,
                version.version,
                resident_id,
                measure.variable_code,
                measure.value,
                measure.unit,
                measured_at,
            ),
        )
    await _insert_history(conn, event)


class PostgresAssessmentStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool
        self._history = PostgresResidentsStore(pool)

    async def _many(self, where: str, params: tuple[Any, ...]) -> list[dict[str, Any]]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(f"{_SELECT} {where}", params)
            return await cursor.fetchall()

    async def list_for_resident(self, resident_id: str) -> list[AssessmentRecord]:
        rows = await self._many(
            "AND v.version = a.version WHERE a.resident_id = %s", (resident_id,)
        )
        return [_record(row) for row in rows]

    async def get(self, assessment_id: str) -> AssessmentRecord | None:
        rows = await self._many("AND v.version = a.version WHERE a.id = %s", (assessment_id,))
        return _record(rows[0]) if rows else None

    async def versions(self, assessment_id: str) -> list[AssessmentVersion]:
        rows = await self._many("WHERE a.id = %s ORDER BY v.version", (assessment_id,))
        return [_version(row) for row in rows]

    async def find_request(self, request_id: str) -> AssessmentRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT assessment_id FROM nursing_assessment_versions WHERE request_id = %s",
                (request_id,),
            )
            row = await cursor.fetchone()
        return None if row is None else await self.get(str(row["assessment_id"]))

    async def _duplicated(self, error: UniqueViolation, event: HistoryEvent) -> None:
        found = await self._history.find_request(event.request_id or "")
        if found is not None:
            raise RequestReplayed(found) from None
        raise error

    async def create(self, new: NewAssessment, *, event: HistoryEvent) -> AssessmentRecord:
        version = AssessmentVersion(
            assessment_id=str(uuid.uuid4()),
            version=1,
            assessed_on=new.assessed_on,
            data=new.data,
            measures=new.measures,
            actor_id=new.actor_id,
            actor_name=new.actor_name,
            actor_registration=new.actor_registration,
            recorded_at=new.recorded_at,
            request_id=new.request_id,
        )
        try:
            async with self._pool.connection() as conn, conn.transaction():
                await conn.execute(
                    "INSERT INTO nursing_assessments (id, resident_id, version, assessed_on,"
                    " created_at, created_by_id, created_by_name, updated_at, updated_by_name)"
                    " VALUES (%s, %s, 1, %s, %s, %s, %s, %s, %s)",
                    (
                        version.assessment_id,
                        new.resident_id,
                        new.assessed_on,
                        new.recorded_at,
                        new.actor_id,
                        new.actor_name,
                        new.recorded_at,
                        new.actor_name,
                    ),
                )
                await _insert_version(conn, new.resident_id, version, event)
        except UniqueViolation as error:
            await self._duplicated(error, event)
        return AssessmentRecord(
            id=version.assessment_id,
            resident_id=new.resident_id,
            current=version,
            created_at=new.recorded_at,
            created_by_name=new.actor_name,
        )

    async def correct(
        self,
        assessment_id: str,
        *,
        expected_version: int,
        assessed_on: date,
        data: Mapping[str, Any],
        measures: tuple[Measure, ...],
        actor_id: str,
        actor_name: str,
        actor_registration: str | None,
        recorded_at: datetime,
        request_id: str,
        event: HistoryEvent,
    ) -> AssessmentRecord:
        version = AssessmentVersion(
            assessment_id=assessment_id,
            version=expected_version + 1,
            assessed_on=assessed_on,
            data=data,
            measures=measures,
            actor_id=actor_id,
            actor_name=actor_name,
            actor_registration=actor_registration,
            recorded_at=recorded_at,
            request_id=request_id,
        )
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "SELECT resident_id, version FROM nursing_assessments WHERE id = %s FOR UPDATE",
                    (assessment_id,),
                )
                row = await cursor.fetchone()
                if row is None:
                    raise AssessmentNotFound(assessment_id)
                stale = row["version"] != expected_version
                if not stale:
                    await conn.execute(
                        "UPDATE nursing_assessments SET version = %s, assessed_on = %s,"
                        " updated_at = %s, updated_by_name = %s WHERE id = %s",
                        (version.version, assessed_on, recorded_at, actor_name, assessment_id),
                    )
                    await _insert_version(conn, str(row["resident_id"]), version, event)
        except UniqueViolation as error:
            await self._duplicated(error, event)
        current = await self.get(assessment_id)
        assert current is not None
        if stale:
            raise AssessmentConflict(current)
        return current
