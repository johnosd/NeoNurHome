"""`CareStore` sobre PostgreSQL (010), no MESMO pool do acesso da equipe.

Implementa exatamente o Protocol de `store.py`; o fake travado é a especificação
(`tests/test_care_store_conformance.py` roda os mesmos casos nos dois). Semântica em
.sdd/specs/010-catalogo-cuidados/logic/catalog.md:

* uma transação por operação: mudança e evento juntos (Constitution V);
* `SELECT … FOR UPDATE` do modelo em toda escrita: versão sem corrida;
* nome único pelo índice parcial `care_templates_name_unique` e `request_id` único nos eventos;
  a violação desfaz a transação e vira `NameTaken`/`RequestReplayed`;
* modelos prontos uma vez por banco: marcador `care_catalog_seed` na mesma transação;
* números da definição guardados como texto decimal no jsonb (não perdem casas);
* `used` = existe associação (011) não excluída; exclusão de modelo usado é recusada.
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import datetime
from decimal import Decimal
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.care.definitions import name_key as normalized_name
from app.care.models import (
    CareEvent,
    CareEventRecord,
    Definition,
    FieldDef,
    NewTemplate,
    TemplateRecord,
    VersionRecord,
)
from app.care.store import (
    NameTaken,
    RequestReplayed,
    TemplateInUse,
    TemplateNotFound,
    VersionConflict,
)

_TEMPLATE_COLUMNS = (
    "id, version, definition, name_key, active, built_in, created_at, updated_at, updated_by_name,"
    # 011: "usado" = existe associação não excluída (FR-023); qualificado por causa do RETURNING
    " EXISTS (SELECT 1 FROM care_assignments a WHERE a.template_id = care_templates.id"
    " AND a.deleted_at IS NULL) AS used"
)
_EVENT_COLUMNS = (
    "id, at, type, actor_id, actor_name, template_id, template_name, version, request_id,"
    " resident_id, assignment_id, task_id, detail, variable_code, medication_id, prescription_id"
)
NAME_CONSTRAINT = "care_templates_name_unique"
REQUEST_CONSTRAINT = "care_events_request_id_key"


def _number(value: Decimal | None) -> str | None:
    return None if value is None else str(value)


def definition_json(definition: Definition) -> dict[str, Any]:
    """`Definition` → jsonb (o único lugar da conversão, com `definition_of`)."""
    return {
        "name": definition.name,
        "description": definition.description,
        "fields": [
            {
                "key": f.key,
                "label": f.label,
                "type": f.type,
                "unit": f.unit,
                "group": f.group,
                "required": f.required,
                "min": _number(f.min),
                "max": _number(f.max),
                "options": list(f.options),
                # 015: só quando há variável; ausente = campo livre
                **({} if f.variable is None else {"variable": f.variable}),
            }
            for f in definition.fields
        ],
    }


def definition_of(data: Mapping[str, Any], name_key: str) -> Definition:
    return Definition(
        name=data["name"],
        name_key=name_key,
        description=data.get("description"),
        fields=tuple(
            FieldDef(
                key=f["key"],
                label=f["label"],
                type=f["type"],
                unit=f.get("unit"),
                group=f.get("group"),
                required=bool(f.get("required", False)),
                min=None if f.get("min") is None else Decimal(f["min"]),
                max=None if f.get("max") is None else Decimal(f["max"]),
                options=tuple(f.get("options") or ()),
                variable=f.get("variable"),
            )
            for f in data["fields"]
        ),
    )


def _template(row: Mapping[str, Any]) -> TemplateRecord:
    return TemplateRecord(
        id=str(row["id"]),
        version=row["version"],
        active=row["active"],
        built_in=row["built_in"],
        used=row["used"],
        definition=definition_of(row["definition"], row["name_key"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        updated_by_name=row["updated_by_name"],
    )


def _version(row: Mapping[str, Any]) -> VersionRecord:
    return VersionRecord(
        template_id=str(row["template_id"]),
        number=row["number"],
        definition=definition_of(row["definition"], normalized_name(row["definition"]["name"])),
        at=row["at"],
        actor_name=row["actor_name"],
        summary=row["summary"],
    )


def _event(row: Mapping[str, Any]) -> CareEventRecord:
    return CareEventRecord(
        id=row["id"],
        event=CareEvent(
            type=row["type"],
            at=row["at"],
            actor_id=None if row["actor_id"] is None else str(row["actor_id"]),
            actor_name=row["actor_name"],
            template_id=None if row["template_id"] is None else str(row["template_id"]),
            template_name=row["template_name"],
            version=row["version"],
            request_id=None if row["request_id"] is None else str(row["request_id"]),
            resident_id=None if row["resident_id"] is None else str(row["resident_id"]),
            assignment_id=None if row["assignment_id"] is None else str(row["assignment_id"]),
            task_id=None if row["task_id"] is None else str(row["task_id"]),
            detail=row["detail"],
            variable_code=row["variable_code"],
            medication_id=None if row["medication_id"] is None else str(row["medication_id"]),
            prescription_id=None if row["prescription_id"] is None else str(row["prescription_id"]),
        ),
    )


async def _insert_event(conn: AsyncConnection, event: CareEvent) -> None:
    await conn.execute(
        "INSERT INTO care_events (at, type, actor_id, actor_name, template_id, template_name,"
        " version, request_id, resident_id, assignment_id, task_id, detail, variable_code,"
        " medication_id, prescription_id)"
        " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
        (
            event.at,
            event.type,
            event.actor_id,
            event.actor_name,
            event.template_id,
            event.template_name,
            event.version,
            event.request_id,
            event.resident_id,
            event.assignment_id,
            event.task_id,
            event.detail,
            event.variable_code,
            event.medication_id,
            event.prescription_id,
        ),
    )


async def _insert_version(
    conn: AsyncConnection,
    template_id: str,
    number: int,
    definition: Definition,
    at: datetime,
    actor_name: str,
    summary: Mapping[str, Any],
) -> None:
    await conn.execute(
        "INSERT INTO care_template_versions (template_id, number, definition, at, actor_name,"
        " summary) VALUES (%s, %s, %s, %s, %s, %s)",
        (
            template_id,
            number,
            Jsonb(definition_json(definition)),
            at,
            actor_name,
            Jsonb(dict(summary)),
        ),
    )


async def _insert_template(conn: AsyncConnection, new: NewTemplate) -> TemplateRecord:
    template_id = str(uuid.uuid4())
    cursor = await conn.execute(
        "INSERT INTO care_templates (id, version, definition, name_key, active, built_in,"
        " created_at, updated_at, updated_by_name) VALUES (%s, 1, %s, %s, true, %s, %s, %s, %s)"
        f" RETURNING {_TEMPLATE_COLUMNS}",
        (
            template_id,
            Jsonb(definition_json(new.definition)),
            new.definition.name_key,
            new.built_in,
            new.at,
            new.at,
            new.actor_name,
        ),
    )
    row = await cursor.fetchone()
    assert row is not None
    await _insert_version(
        conn, template_id, 1, new.definition, new.at, new.actor_name, {"created": True}
    )
    return _template(row)


async def _locked(conn: AsyncConnection, template_id: str) -> TemplateRecord:
    cursor = await conn.execute(
        f"SELECT {_TEMPLATE_COLUMNS} FROM care_templates"
        " WHERE id = %s AND deleted_at IS NULL FOR UPDATE",
        (template_id,),
    )
    row = await cursor.fetchone()
    if row is None:
        raise TemplateNotFound(template_id)
    return _template(row)


class PostgresCareStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def ping(self) -> None:
        async with self._pool.connection() as conn:
            await conn.execute("SELECT 1")

    # Apoio ----------------------------------------------------------------------------------
    async def _replayed(self, request_id: str | None) -> None:
        if request_id is None:
            return
        found = await self.find_request(request_id)
        if found is not None:
            raise RequestReplayed(found)

    async def _name_owner(self, name_key: str) -> str:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT id FROM care_templates WHERE name_key = %s AND deleted_at IS NULL",
                (name_key,),
            )
            row = await cursor.fetchone()
        return "" if row is None else str(row["id"])

    async def _on_unique(self, exc: UniqueViolation, name_key: str, event: CareEvent) -> None:
        constraint = exc.diag.constraint_name
        if constraint == REQUEST_CONSTRAINT and event.request_id is not None:
            found = await self.find_request(event.request_id)
            if found is not None:
                raise RequestReplayed(found) from None
        if constraint == NAME_CONSTRAINT:
            raise NameTaken(await self._name_owner(name_key)) from None
        raise exc

    # Protocol -------------------------------------------------------------------------------
    async def seed(self, templates: Sequence[NewTemplate]) -> bool:
        async with self._pool.connection() as conn, conn.transaction():
            at = templates[0].at if templates else datetime.now().astimezone()
            cursor = await conn.execute(
                "INSERT INTO care_catalog_seed (singleton, seeded_at) VALUES (true, %s)"
                " ON CONFLICT DO NOTHING RETURNING singleton",
                (at,),
            )
            if await cursor.fetchone() is None:
                return False  # outro processo (ou uma partida anterior) já gravou
            for new in templates:
                record = await _insert_template(conn, new)
                await _insert_event(
                    conn,
                    CareEvent(
                        type="template_created",
                        at=new.at,
                        actor_id=None,
                        actor_name=new.actor_name,
                        template_id=record.id,
                        template_name=new.definition.name,
                        version=1,
                    ),
                )
        return True

    async def list_templates(self) -> list[TemplateRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_TEMPLATE_COLUMNS} FROM care_templates WHERE deleted_at IS NULL"
            )
            rows = await cursor.fetchall()
        found = [_template(row) for row in rows]
        return sorted(found, key=lambda r: (r.definition.name_key, r.id))

    async def get_template(self, template_id: str) -> TemplateRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_TEMPLATE_COLUMNS} FROM care_templates"
                " WHERE id = %s AND deleted_at IS NULL",
                (template_id,),
            )
            row = await cursor.fetchone()
        return None if row is None else _template(row)

    async def create_template(self, new: NewTemplate, event: CareEvent) -> TemplateRecord:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                record = await _insert_template(conn, new)
                await _insert_event(conn, replace(event, template_id=record.id, version=1))
        except UniqueViolation as exc:
            await self._on_unique(exc, new.definition.name_key, event)
            raise
        return record

    async def save_version(
        self,
        template_id: str,
        *,
        expected_version: int,
        definition: Definition,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> TemplateRecord:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked(conn, template_id)
                if current.version != expected_version:
                    raise VersionConflict(current)
                number = current.version + 1
                cursor = await conn.execute(
                    "UPDATE care_templates SET version = %s, definition = %s, name_key = %s,"
                    " updated_at = %s, updated_by_name = %s WHERE id = %s"
                    f" RETURNING {_TEMPLATE_COLUMNS}",
                    (
                        number,
                        Jsonb(definition_json(definition)),
                        definition.name_key,
                        at,
                        actor_name,
                        template_id,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                await _insert_version(
                    conn, template_id, number, definition, at, actor_name, summary
                )
                await _insert_event(conn, replace(event, template_id=template_id, version=number))
        except UniqueViolation as exc:
            await self._on_unique(exc, definition.name_key, event)
            raise
        return _template(row)

    async def set_active(
        self, template_id: str, *, active: bool, at: datetime, actor_name: str, event: CareEvent
    ) -> TemplateRecord:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked(conn, template_id)
                if current.active == active:
                    return current  # nada muda, nem evento
                cursor = await conn.execute(
                    "UPDATE care_templates SET active = %s, updated_at = %s, updated_by_name = %s"
                    f" WHERE id = %s RETURNING {_TEMPLATE_COLUMNS}",
                    (active, at, actor_name, template_id),
                )
                row = await cursor.fetchone()
                assert row is not None
                await _insert_event(
                    conn, replace(event, template_id=template_id, version=current.version)
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, "", event)
            raise
        return _template(row)

    async def delete_template(self, template_id: str, *, event: CareEvent) -> None:
        await self._replayed(event.request_id)
        try:
            async with self._pool.connection() as conn, conn.transaction():
                current = await _locked(conn, template_id)
                if current.used:  # 011: associação não excluída (FR-023)
                    raise TemplateInUse(template_id)
                await conn.execute(
                    "UPDATE care_templates SET deleted_at = %s WHERE id = %s",
                    (event.at, template_id),
                )
                await _insert_event(
                    conn, replace(event, template_id=template_id, version=current.version)
                )
        except UniqueViolation as exc:
            await self._on_unique(exc, "", event)
            raise

    async def list_versions(self, template_id: str) -> list[VersionRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT v.template_id, v.number, v.definition, v.at, v.actor_name, v.summary"
                " FROM care_template_versions v"
                " JOIN care_templates t ON t.id = v.template_id"
                " WHERE v.template_id = %s AND t.deleted_at IS NULL ORDER BY v.number DESC",
                (template_id,),
            )
            rows = await cursor.fetchall()
        return [_version(row) for row in rows]

    async def get_version(self, template_id: str, number: int) -> VersionRecord | None:
        for version in await self.list_versions(template_id):
            if version.number == number:
                return version
        return None

    async def find_request(self, request_id: str) -> CareEventRecord | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_EVENT_COLUMNS} FROM care_events WHERE request_id = %s", (request_id,)
            )
            row = await cursor.fetchone()
        return None if row is None else _event(row)
