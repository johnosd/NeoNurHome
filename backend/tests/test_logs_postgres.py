"""`PostgresLogsStore` contra o banco real (009): ordem, cursor, filtros e nome do residente.

Exige `TEST_DATABASE_URL` (banco descartável, ex.: `neonur_test`); sem a variável os casos são
IGNORADOS com motivo explícito, e isso não conta como aprovação.
"""

import asyncio
import json
import os
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.logs.store import LogQuery

T0 = datetime(2026, 12, 8, 12, 0, tzinfo=UTC)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
pytestmark = pytest.mark.skipif(
    not TEST_DSN, reason="TEST_DATABASE_URL não definida: logs no PostgreSQL ignorados"
)


async def _account(conn, username: str, name: str) -> str:
    cursor = await conn.execute(
        "INSERT INTO access_accounts (username, full_name, role, password_hash, created_at)"
        " VALUES (%s, %s, 'gestor', 'x', %s) RETURNING id",
        (username, name, T0),
    )
    return str((await cursor.fetchone())["id"])


async def _audit(conn, kind: str, at: datetime, actor: str, target: str | None, detail=None):
    await conn.execute(
        "INSERT INTO access_audit (at, type, actor_id, target_id, detail)"
        " VALUES (%s, %s, %s, %s, %s::jsonb)",
        (at, kind, actor, target, json.dumps(detail or {})),
    )


async def _history(conn, kind: str, at: datetime, actor: str, resident: str | None, changes=None):
    await conn.execute(
        "INSERT INTO resident_history (at, type, actor_id, actor_name, resident_id, changes)"
        " VALUES (%s, %s, %s, 'Nome na época', %s, %s::jsonb)",
        (at, kind, actor, resident, json.dumps(changes or {})),
    )


async def _seed(pool) -> dict[str, str]:
    async with pool.connection() as conn:
        await conn.execute(
            "TRUNCATE resident_history, resident_files, residents, access_audit,"
            " access_sessions, access_accounts RESTART IDENTITY CASCADE"
        )
        await conn.execute(
            "TRUNCATE care_events, care_template_versions, care_templates, care_catalog_seed,"
            " care_variables, care_variables_seed"
            " RESTART IDENTITY CASCADE"
        )
        ana = await _account(conn, "ana.souza", "Ana Souza")
        caio = await _account(conn, "caio.r", "Caio Rocha")
        resident = str(uuid.uuid4())
        await conn.execute(
            "INSERT INTO residents (id, version, data, archived, created_at, created_by_name,"
            " updated_at, updated_by_name) VALUES (%s, 1, %s::jsonb, false, %s, 'x', %s, 'x')",
            (resident, json.dumps({"name": "Maria José"}), T0, T0),
        )
        # Três eventos no MESMO instante, um de acesso e dois de residentes, e outros depois.
        await _audit(conn, "login_success", T0, ana, None)
        await _history(conn, "resident_created", T0, ana, resident)
        await _history(
            conn, "visibility_changed", T0, ana, None, {"cuidador.cpf": {"before": 1, "after": 0}}
        )
        later = T0 + timedelta(minutes=5)
        await _audit(conn, "password_reset", later, ana, caio, {"reason": "pedido"})
        await _history(
            conn,
            "resident_updated",
            later + timedelta(minutes=5),
            caio,
            resident,
            {"room": {"before": None, "after": "Quarto 3"}},
        )
    return {"ana": ana, "caio": caio, "resident": resident}


def run(scenario, *, with_pool: bool = False) -> None:
    from app.access.postgres import open_pool
    from app.db.migrate import migrate
    from app.logs.postgres import PostgresLogsStore

    migrate(TEST_DSN)

    async def main() -> None:
        pool = open_pool(TEST_DSN)
        await pool.open(wait=True)
        try:
            ids = await _seed(pool)
            if with_pool:
                await scenario(PostgresLogsStore(pool), ids, pool)
            else:
                await scenario(PostgresLogsStore(pool), ids)
        finally:
            await pool.close()

    asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)


def keys(entries):
    return [(entry.source, entry.id) for entry in entries]


def test_ordem_e_paginas_sem_repetir_nem_pular_no_mesmo_instante():
    async def scenario(store, _ids):
        expected = [
            ("residents", 3),
            ("access", 2),
            ("residents", 2),
            ("residents", 1),
            ("access", 1),
        ]
        assert keys(await store.list_logs(LogQuery())) == expected
        for size in (1, 2, 3):
            found, before = [], None
            while True:
                page = await store.list_logs(LogQuery(limit=size, before=before))
                found += keys(page)
                if len(page) < size:
                    break
                before = page[-1].cursor
            assert found == expected

    run(scenario)


def test_filtros_combinados_e_campos_de_cada_origem():
    async def scenario(store, ids):
        updated = (await store.list_logs(LogQuery(resident_id=ids["resident"])))[0]
        assert updated.type == "resident_updated"
        assert updated.resident_name == "Maria José"  # nome atual, de residents.data
        assert updated.actor_name == "Nome na época" and updated.actor_username is None
        assert updated.changes == {"room": {"before": None, "after": "Quarto 3"}}
        assert updated.at == T0 + timedelta(minutes=10)

        caio = await store.list_logs(LogQuery(account_id=ids["caio"]))
        assert [entry.type for entry in caio] == ["resident_updated", "password_reset"]
        reset = caio[1]
        assert (reset.actor_name, reset.actor_username) == ("Ana Souza", "ana.souza")
        assert reset.target_username == "caio.r" and reset.detail == {"reason": "pedido"}
        assert reset.resident_id is None

        only_access = await store.list_logs(LogQuery(kind="access"))
        assert {entry.source for entry in only_access} == {"access"} and len(only_access) == 2
        off = await store.list_logs(LogQuery(include_residents=False))
        assert keys(off) == keys(only_access)
        assert await store.list_logs(LogQuery(kind="residents", include_residents=False)) == []
        assert await store.list_logs(LogQuery(kind="access", resident_id=ids["resident"])) == []

        window = await store.list_logs(LogQuery(since=T0, until=T0))
        assert [entry.type for entry in window] == [
            "visibility_changed",
            "resident_created",
            "login_success",
        ]
        assert window[0].resident_id is None and window[0].resident_name is None

    run(scenario)


def test_origem_care_ordem_com_rank_2_no_mesmo_instante_e_filtros():
    """010: `care_events` é a terceira origem; no mesmo instante vem antes das outras duas."""
    from app.care.models import NewTemplate
    from app.care.postgres import PostgresCareStore
    from app.care.seed import seed_definitions

    async def scenario(store, ids, pool):
        defs = seed_definitions()[:2]
        await PostgresCareStore(pool).seed([NewTemplate(d, True, T0, "Sistema") for d in defs])
        expected = [
            ("residents", 3),
            ("access", 2),
            ("care", 2),
            ("care", 1),
            ("residents", 2),
            ("residents", 1),
            ("access", 1),
        ]
        assert keys(await store.list_logs(LogQuery())) == expected
        for size in (1, 2, 3, 4):
            found, before = [], None
            while True:
                page = await store.list_logs(LogQuery(limit=size, before=before))
                found += keys(page)
                if len(page) < size:
                    break
                before = page[-1].cursor
            assert found == expected

        only = await store.list_logs(LogQuery(kind="care"))
        assert keys(only) == [("care", 2), ("care", 1)]
        first = only[1]
        assert (first.type, first.actor_name, first.actor_id, first.actor_username) == (
            "template_created",
            "Sistema",
            None,
            None,
        )
        assert first.care["name"] == defs[0].name and first.care["version"] == 1
        assert first.care["id"] and first.resident_id is None and first.changes == {}

        # Módulo desligado: nada de cuidados, em qualquer visão.
        assert [e.source for e in await store.list_logs(LogQuery(include_care=False))] == [
            "residents",
            "access",
            "residents",
            "residents",
            "access",
        ]
        assert await store.list_logs(LogQuery(kind="care", include_care=False)) == []
        # Eventos de cuidados não pertencem a um residente nem a uma conta (autor "Sistema").
        assert all(
            e.source != "care" for e in await store.list_logs(LogQuery(resident_id=ids["resident"]))
        )
        assert all(
            e.source != "care" for e in await store.list_logs(LogQuery(account_id=ids["ana"]))
        )
        # As outras origens vêm sem dados de cuidado.
        assert all(e.care == {} for e in await store.list_logs(LogQuery(kind="access")))

    run(scenario, with_pool=True)


def test_evento_de_associacao_traz_o_residente_e_entra_no_filtro_por_residente():
    """011: eventos `assignment_*` vêm com o residente (nome atual) e o cuidado."""
    from app.care.assignment_models import AssignmentState, NewAssignment, Schedule
    from app.care.assignment_postgres import PostgresAssignmentStore
    from app.care.models import CareEvent, NewTemplate
    from app.care.postgres import PostgresCareStore
    from app.care.seed import seed_definitions

    async def scenario(store, ids, pool):
        care = PostgresCareStore(pool)
        await care.seed([NewTemplate(seed_definitions()[0], True, T0, "Sistema")])
        template = (await care.list_templates())[0]
        later = T0 + timedelta(hours=1)
        state = AssignmentState(
            1,
            later.date(),
            None,
            None,
            None,
            None,
            None,
            (Schedule("daily", (datetime(2026, 1, 1, 7).time(),)),),
        )
        await PostgresAssignmentStore(pool).create(
            NewAssignment(ids["resident"], template.id, state, later, "Ana Souza"),
            CareEvent(
                type="assignment_created",
                at=later,
                actor_id=ids["ana"],
                actor_name="Ana Souza",
                template_id=template.id,
                template_name=template.definition.name,
                version=1,
                request_id=str(uuid.uuid4()),
                resident_id=ids["resident"],
            ),
        )
        newest = (await store.list_logs(LogQuery(kind="care")))[0]
        assert newest.type == "assignment_created"
        assert (newest.resident_id, newest.resident_name) == (ids["resident"], "Maria José")
        assert newest.care["name"] == template.definition.name and newest.care["version"] == 1
        mine = await store.list_logs(LogQuery(resident_id=ids["resident"]))
        assert ("care", newest.id) in keys(mine)

    run(scenario, with_pool=True)


def test_eventos_das_variaveis_trazem_o_nome_e_so_o_vinculo_traz_o_cuidado():
    """015 (FR-011): criar, editar, desativar, reativar e ligar, pelo serviço real."""
    from app.care.postgres import PostgresCareStore
    from app.care.service import Actor, CareService
    from app.care.variable_postgres import PostgresVariableStore
    from app.care.variable_service import VariableService

    async def scenario(store, ids, pool):
        care, variables = PostgresCareStore(pool), PostgresVariableStore(pool)
        moments = iter(T0 + timedelta(days=1, minutes=n) for n in range(50))
        clock = lambda: next(moments)  # noqa: E731
        templates = CareService(care, clock=clock, variables=variables)
        service = VariableService(variables, care, ready=templates.ready, clock=clock)
        ana = Actor(ids["ana"], "Ana Souza", "gestor")

        def body(**extra):
            return {"requestId": str(uuid.uuid4()), **extra}

        peso = {"name": "Peso", "type": "decimal", "unit": "kg"}
        await service.create(ana, body(variable=peso))
        await service.save(ana, "peso", body(version=1, variable={**peso, "name": "Massa"}))
        await service.set_active(ana, "peso", body(version=2), False)
        await service.set_active(ana, "peso", body(version=3), True)
        fields = [{"key": "f-1", "label": "Peso do dia", "type": "decimal", "unit": "kg"}]
        definition = {"name": "Pesagem", "fields": fields}
        made, _new = await templates.create(ana, str(uuid.uuid4()), definition)
        await service.link(ana, made["id"], "f-1", body(variable="peso"))

        found = await store.list_logs(LogQuery(kind="care", limit=100))
        mine = [e for e in found if e.type.startswith("variable_")]
        assert [(e.type, dict(e.detail)) for e in mine] == [
            ("variable_linked", {"variable": "Massa"}),
            ("variable_activated", {"variable": "Massa"}),
            ("variable_deactivated", {"variable": "Massa"}),
            ("variable_updated", {"variable": "Massa"}),
            ("variable_created", {"variable": "Peso"}),  # o nome da época
        ]
        assert mine[0].care == {"id": made["id"], "name": "Pesagem", "version": 1}
        assert all(e.care == {} and e.resident_id is None for e in mine[1:])
        assert {e.actor_name for e in mine} == {"Ana Souza"}  # a semente não gera eventos

    run(scenario, with_pool=True)
