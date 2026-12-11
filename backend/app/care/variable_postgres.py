"""`VariableStore` e `ObservationStore` sobre PostgreSQL (015), no MESMO pool do acesso.

O fake travado `tests/contracts/variable_fakes_015.py` é a especificação
(`tests/test_care_variable_store_conformance.py` roda os mesmos casos nos dois):

* uma transação por operação: mudança, versão e evento juntos (Constitution V);
* `SELECT … FOR UPDATE` da variável em toda escrita; o uso é conferido com a linha travada;
* nome único por `care_variables_name_unique`, `request_id` único nos eventos;
* a regra "vigente e variável em vigor" mora só na visão `care_observation_series` (D-012).
"""

import itertools
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import datetime
from decimal import Decimal
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.care.definitions import name_key
from app.care.models import CareEvent
from app.care.postgres import PostgresCareStore, _insert_event
from app.care.store import RequestReplayed
from app.care.task_models import TaskRecord
from app.care.variable_models import (
    FieldLink,
    NewObservation,
    NewVariable,
    Observation,
    OutOfRange,
    VariableContent,
    VariableOption,
    VariableRecord,
    VariableVersion,
)
from app.care.variable_store import (
    VariableConflict,
    VariableInUse,
    VariableNameTaken,
    VariableNotFound,
)

NAME_CONSTRAINT = "care_variables_name_unique"
CODE_CONSTRAINT = "care_variables_pkey"

# "Usada" olha qualquer versão de modelo e qualquer vínculo (D-011); "usada por", só o atual. Os
# conjuntos saem de uma passada só: a consulta roda em toda leitura de formulário.
_SELECT = """
WITH current_links AS (
  SELECT DISTINCT ON (template_id, field_key) template_id, field_key, variable_code
    FROM care_variable_links ORDER BY template_id, field_key, id DESC
), used_codes AS (
  SELECT variable_code AS code FROM care_variable_links
  UNION
  SELECT f->>'variable' FROM care_template_versions tv,
         jsonb_array_elements(tv.definition->'fields') f
   WHERE f->>'variable' IS NOT NULL
), templates_by_code AS (
  SELECT COALESCE(f->>'variable', l.variable_code) AS code, count(DISTINCT t.id) AS total
    FROM care_templates t
   CROSS JOIN LATERAL jsonb_array_elements(t.definition->'fields') f
    LEFT JOIN current_links l ON l.template_id = t.id AND l.field_key = f->>'key'
   WHERE t.deleted_at IS NULL
   GROUP BY 1
)
SELECT v.code, v.version, v.name, v.name_key, v.type, v.unit, v.range_min, v.range_max, v.options,
       v.active, v.built_in, v.created_at, v.updated_at, v.updated_by_name,
       EXISTS (SELECT 1 FROM used_codes u WHERE u.code = v.code) AS used,
       COALESCE(c.total, 0) AS used_by
  FROM care_variables v
  LEFT JOIN templates_by_code c ON c.code = v.code
"""


async def _select(conn: AsyncConnection, where: str = "", args: Sequence[Any] = ()):
    """Dentro de uma transação. O PostgreSQL superestima o custo de abrir o jsonb e liga o JIT,
    que custa centenas de ms numa consulta de menos de 1 ms (medido em 2026-12-11)."""
    await conn.execute("SET LOCAL jit = off")
    return await conn.execute(_SELECT + where, args)


def _options_json(options: Sequence[VariableOption]) -> list[dict[str, Any]]:
    return [{"label": o.label, "active": o.active} for o in options]


def _options(raw: Any) -> tuple[VariableOption, ...]:
    return tuple(VariableOption(o["label"], o["active"]) for o in raw)


def _text(value: Decimal | None) -> str | None:
    return None if value is None else str(value)


def _content_json(content: VariableContent, active: bool) -> dict[str, Any]:
    return {
        "name": content.name,
        "type": content.type,
        "unit": content.unit,
        "min": _text(content.min),
        "max": _text(content.max),
        "options": _options_json(content.options),
        "active": active,
    }


def _content_of(data: Mapping[str, Any]) -> VariableContent:
    return VariableContent(
        name=data["name"],
        name_key=name_key(data["name"]),
        type=data["type"],
        unit=data["unit"],
        min=None if data["min"] is None else Decimal(data["min"]),
        max=None if data["max"] is None else Decimal(data["max"]),
        options=_options(data["options"]),
    )


def _record(row: Mapping[str, Any]) -> VariableRecord:
    return VariableRecord(
        code=row["code"],
        version=row["version"],
        active=row["active"],
        built_in=row["built_in"],
        content=VariableContent(
            name=row["name"],
            name_key=row["name_key"],
            type=row["type"],
            unit=row["unit"],
            min=row["range_min"],
            max=row["range_max"],
            options=_options(row["options"]),
        ),
        used=row["used"],
        used_by=row["used_by"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        updated_by_name=row["updated_by_name"],
    )


async def _fetch(conn: AsyncConnection, code: str, *, lock: bool = False) -> VariableRecord | None:
    if lock:  # trava antes de ler: a contagem de uso sai de uma leitura nova, já com a trava
        await conn.execute("SELECT 1 FROM care_variables WHERE code = %s FOR UPDATE", (code,))
    cursor = await _select(conn, " WHERE v.code = %s", (code,))
    row = await cursor.fetchone()
    return None if row is None else _record(row)


async def _locked(conn: AsyncConnection, code: str) -> VariableRecord:
    record = await _fetch(conn, code, lock=True)
    if record is None:
        raise VariableNotFound(code)
    return record


async def _insert_version(
    conn: AsyncConnection,
    code: str,
    number: int,
    content: VariableContent,
    active: bool,
    at: datetime,
    actor_name: str,
    summary: Mapping[str, Any],
) -> None:
    await conn.execute(
        "INSERT INTO care_variable_versions (code, number, content, at, actor_name, summary)"
        " VALUES (%s, %s, %s, %s, %s, %s)",
        (
            code,
            number,
            Jsonb(_content_json(content, active)),
            at,
            actor_name,
            Jsonb(dict(summary)),
        ),
    )


async def _free_code(conn: AsyncConnection, base: str) -> str:
    cursor = await conn.execute(
        "SELECT code FROM care_variables WHERE starts_with(code, %s)", (base,)
    )
    taken = {row["code"] for row in await cursor.fetchall()}
    candidates = itertools.chain([base], (f"{base}_{n}" for n in itertools.count(2)))
    return next(code for code in candidates if code not in taken)


async def _insert_variable(conn: AsyncConnection, new: NewVariable) -> str:
    code = await _free_code(conn, new.code)
    content = new.content
    await conn.execute(
        "INSERT INTO care_variables (code, version, name, name_key, type, unit, range_min,"
        " range_max, options, active, built_in, created_at, updated_at, updated_by_name)"
        " VALUES (%s, 1, %s, %s, %s, %s, %s, %s, %s, true, %s, %s, %s, %s)",
        (
            code,
            content.name,
            content.name_key,
            content.type,
            content.unit,
            content.min,
            content.max,
            Jsonb(_options_json(content.options)),
            new.built_in,
            new.at,
            new.at,
            new.actor_name,
        ),
    )
    await _insert_version(conn, code, 1, content, True, new.at, new.actor_name, {"created": True})
    return code


async def _insert_link(conn: AsyncConnection, link: FieldLink) -> None:
    await conn.execute(
        "INSERT INTO care_variable_links (template_id, field_key, variable_code, at, actor_id,"
        " actor_name) VALUES (%s, %s, %s, %s, %s, %s)",
        (
            link.template_id,
            link.field_key,
            link.variable,
            link.at,
            link.actor_id,
            link.actor_name,
        ),
    )


class PostgresVariableStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool
        self._events = PostgresCareStore(pool)  # mesmo registro de eventos (find_request)

    # Apoio ----------------------------------------------------------------------------------
    async def _replayed(self, event: CareEvent) -> None:
        if event.request_id is None:
            return
        found = await self._events.find_request(event.request_id)
        if found is not None:
            raise RequestReplayed(found)

    async def _on_unique(self, exc: UniqueViolation, event: CareEvent) -> None:
        # Duplo toque simultâneo esbarra no nome antes do `request_id`: o reenvio vem primeiro.
        await self._replayed(event)
        if exc.diag.constraint_name == NAME_CONSTRAINT:
            raise VariableNameTaken("name-taken") from None
        raise exc

    async def _next(
        self,
        conn: AsyncConnection,
        current: VariableRecord,
        content: VariableContent,
        active: bool,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        """Versão seguinte e evento, com a linha já travada."""
        number = current.version + 1
        await conn.execute(
            "UPDATE care_variables SET version = %s, name = %s, name_key = %s, type = %s,"
            " unit = %s, range_min = %s, range_max = %s, options = %s, active = %s,"
            " updated_at = %s, updated_by_name = %s WHERE code = %s",
            (
                number,
                content.name,
                content.name_key,
                content.type,
                content.unit,
                content.min,
                content.max,
                Jsonb(_options_json(content.options)),
                active,
                at,
                actor_name,
                current.code,
            ),
        )
        await _insert_version(conn, current.code, number, content, active, at, actor_name, summary)
        await _insert_event(conn, replace(event, variable_code=current.code, version=number))
        record = await _fetch(conn, current.code)
        assert record is not None
        return record

    # Protocol -------------------------------------------------------------------------------
    async def seed(self, variables: Sequence[NewVariable], links: Sequence[FieldLink]) -> bool:
        async with self._pool.connection() as conn, conn.transaction():
            at = variables[0].at if variables else datetime.now().astimezone()
            cursor = await conn.execute(
                "INSERT INTO care_variables_seed (singleton, seeded_at) VALUES (true, %s)"
                " ON CONFLICT DO NOTHING RETURNING singleton",
                (at,),
            )
            if await cursor.fetchone() is None:
                return False  # outro processo (ou uma partida anterior) já gravou
            for new in variables:
                await _insert_variable(conn, new)
            for link in links:
                await _insert_link(conn, link)
        return True

    async def list_variables(self) -> list[VariableRecord]:
        async with self._pool.connection() as conn, conn.transaction():
            cursor = await _select(conn)
            rows = await cursor.fetchall()
        return sorted((_record(row) for row in rows), key=lambda r: r.content.name_key)

    async def get_variable(self, code: str) -> VariableRecord | None:
        async with self._pool.connection() as conn, conn.transaction():
            return await _fetch(conn, code)

    async def create(self, new: NewVariable, event: CareEvent) -> VariableRecord:
        await self._replayed(event)
        for attempt in itertools.count(1):
            try:
                async with self._pool.connection() as conn, conn.transaction():
                    code = await _insert_variable(conn, new)
                    await _insert_event(conn, replace(event, variable_code=code, version=1))
                    record = await _fetch(conn, code)
            except UniqueViolation as exc:
                # Dois nomes diferentes com o mesmo código, ao mesmo tempo: tenta o próximo sufixo.
                if exc.diag.constraint_name == CODE_CONSTRAINT and attempt < 5:
                    continue
                await self._on_unique(exc, event)
                raise
            assert record is not None
            return record
        raise AssertionError("inalcançável")

    async def save(
        self,
        code: str,
        *,
        expected_version: int,
        content: VariableContent,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked(conn, code)
                if current.version != expected_version:
                    raise VariableConflict(current)
                if current.used:
                    before = current.content
                    if content.type != before.type:
                        raise VariableInUse("type")
                    if content.unit != before.unit:
                        raise VariableInUse("unit")
                    if not {o.label for o in before.options} <= {o.label for o in content.options}:
                        raise VariableInUse("options")
                return await self._next(
                    conn, current, content, current.active, summary, at, actor_name, event
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise

    async def set_active(
        self,
        code: str,
        *,
        expected_version: int,
        active: bool,
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked(conn, code)
                if current.active == active:
                    return current  # nada muda, nem evento
                if current.version != expected_version:
                    raise VariableConflict(current)
                summary = {"active": active}
                return await self._next(
                    conn, current, current.content, active, summary, at, actor_name, event
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise

    async def versions(self, code: str) -> list[VariableVersion]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT code, number, content, at, actor_name, summary"
                " FROM care_variable_versions WHERE code = %s ORDER BY number DESC",
                (code,),
            )
            rows = await cursor.fetchall()
        return [
            VariableVersion(
                code=row["code"],
                number=row["number"],
                content=_content_of(row["content"]),
                active=row["content"]["active"],
                at=row["at"],
                actor_name=row["actor_name"],
                summary=row["summary"],
            )
            for row in rows
        ]

    async def links(self) -> Mapping[tuple[str, str], str]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT DISTINCT ON (template_id, field_key) template_id, field_key, variable_code"
                " FROM care_variable_links ORDER BY template_id, field_key, id DESC"
            )
            rows = await cursor.fetchall()
        return {(str(r["template_id"]), r["field_key"]): r["variable_code"] for r in rows}

    async def link(self, link: FieldLink, event: CareEvent) -> None:
        await self._replayed(event)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                await _insert_link(conn, link)
                await _insert_event(conn, replace(event, variable_code=link.variable))
        except UniqueViolation as exc:
            await self._on_unique(exc, event)
            raise


# Observações -----------------------------------------------------------------------------------
async def insert_observations(
    conn: AsyncConnection,
    record: TaskRecord,
    items: Sequence[NewObservation],
    *,
    at: datetime,
    actor_id: str,
    actor_name: str,
) -> None:
    """Uma linha por valor, na transação de quem chama. `measured_at` é a conclusão da tarefa."""
    if not items:
        return
    async with conn.cursor() as cursor:
        await cursor.executemany(
            "INSERT INTO care_observations (task_id, resident_id, template_id, template_version,"
            " measured_at, recorded_at, recorded_by_id, recorded_by_name, field_key, field_label,"
            " field_type, variable_code, via_link, kind, value_number, value_text, value_bool,"
            " value_time, unit, range_min, range_max, alert) VALUES (%s, %s, %s, %s, %s, %s, %s,"
            " %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            [
                (
                    record.id,
                    record.resident_id,
                    record.template_id,
                    record.template_version,
                    record.done_at,
                    at,
                    actor_id,
                    actor_name,
                    item.field_key,
                    item.field_label,
                    item.field_type,
                    item.variable,
                    item.via_link,
                    item.kind,
                    item.number,
                    item.text,
                    item.flag,
                    item.moment,
                    item.unit,
                    item.range_min,
                    item.range_max,
                    item.alert,
                )
                for item in items
            ],
        )


async def supersede_observations(
    conn: AsyncConnection,
    task_id: str,
    field_keys: Sequence[str],
    *,
    at: datetime,
    actor_id: str,
    actor_name: str,
) -> None:
    """Marca como substituídas as vigentes desses campos (só de anexar, FR-024)."""
    if not field_keys:
        return
    await conn.execute(
        "INSERT INTO care_observation_supersessions (observation_id, at, actor_id, actor_name)"
        " SELECT o.id, %s, %s, %s FROM care_observations o"
        " WHERE o.task_id = %s AND o.field_key = ANY(%s) AND NOT EXISTS ("
        " SELECT 1 FROM care_observation_supersessions s WHERE s.observation_id = o.id)",
        (at, actor_id, actor_name, task_id, list(field_keys)),
    )


def _observation(row: Mapping[str, Any]) -> Observation:
    return Observation(
        id=row["id"],
        task_id=str(row["task_id"]),
        resident_id=str(row["resident_id"]),
        template_id=None if row["template_id"] is None else str(row["template_id"]),
        template_version=row["template_version"],
        measured_at=row["measured_at"],
        recorded_at=row["recorded_at"],
        recorded_by_id=str(row["recorded_by_id"]),
        recorded_by_name=row["recorded_by_name"],
        data=NewObservation(
            field_key=row["field_key"],
            field_label=row["field_label"],
            field_type=row["field_type"],
            variable=row["variable_code"],
            via_link=row["via_link"],
            kind=row["kind"],
            number=row["value_number"],
            text=row["value_text"],
            flag=row["value_bool"],
            moment=row["value_time"],
            unit=row["unit"],
            range_min=row["range_min"],
            range_max=row["range_max"],
            alert=row["alert"],
        ),
        superseded_at=row["superseded_at"],
        superseded_by_name=row["superseded_by_name"],
    )


class PostgresObservationStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def series(
        self, resident_id: str, variable: str, *, since: datetime, until: datetime
    ) -> list[Observation]:
        # A visão decide quais valem; a tabela só completa a fotografia gravada (D-012).
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT o.*, NULL AS superseded_at, NULL AS superseded_by_name"
                " FROM care_observation_series s JOIN care_observations o ON o.id = s.id"
                " WHERE s.resident_id = %s AND s.variable_code = %s"
                " AND s.measured_at >= %s AND s.measured_at < %s ORDER BY s.measured_at, s.id",
                (resident_id, variable, since, until),
            )
            return [_observation(row) for row in await cursor.fetchall()]

    async def out_of_range(self, variable: str, *, since: datetime, until: datetime) -> OutOfRange:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT count(DISTINCT resident_id) FILTER (WHERE alert = 'high') AS high,"
                " count(DISTINCT resident_id) FILTER (WHERE alert = 'low') AS low"
                " FROM care_observation_series WHERE variable_code = %s"
                " AND measured_at >= %s AND measured_at < %s",
                (variable, since, until),
            )
            row = await cursor.fetchone()
        assert row is not None
        return OutOfRange(high=row["high"], low=row["low"])

    async def for_task(self, task_id: str) -> list[Observation]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT o.*, s.at AS superseded_at, s.actor_name AS superseded_by_name"
                " FROM care_observations o"
                " LEFT JOIN care_observation_supersessions s ON s.observation_id = o.id"
                " WHERE o.task_id = %s ORDER BY o.id",
                (task_id,),
            )
            return [_observation(row) for row in await cursor.fetchall()]
