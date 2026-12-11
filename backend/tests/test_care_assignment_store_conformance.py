"""Conformidade do AssignmentStore (011): os MESMOS casos no fake travado e no PostgreSQL.

O fake (`tests/contracts/assignment_fakes_011.py`) é a especificação executável de
`app/care/assignment_store.py`; divergência do PostgreSQL é defeito do `PostgresAssignmentStore`.
Os casos de PostgreSQL exigem `TEST_DATABASE_URL`; sem ela são IGNORADOS com motivo explícito, o
que não conta como aprovação.
"""

import asyncio
import os
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

import pytest

from app.care.assignment_models import AssignmentState, NewAssignment, Schedule
from app.care.assignment_store import (
    AlreadyAssigned,
    AssignmentConflict,
    AssignmentNotFound,
    AssignmentStore,
)
from app.care.definitions import parse_definition
from app.care.models import CareEvent, NewTemplate
from app.care.store import CareStore, RequestReplayed

T0 = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"


@dataclass
class Ctx:
    store: AssignmentStore
    care: CareStore
    actor: str
    residents: list[str]
    template: str  # um modelo existente
    other: str  # outro modelo existente
    kind: str


Scenario = Callable[[Ctx], Awaitable[None]]


def _template(name: str) -> NewTemplate:
    definition = parse_definition(
        {"name": name, "fields": [{"key": "a", "label": "Valor", "type": "text"}]}
    )
    return NewTemplate(definition, False, T0, "Ator Teste")


def _catalog_event(actor: str, name: str) -> CareEvent:
    return CareEvent(
        type="template_created",
        at=T0,
        actor_id=actor,
        actor_name="Ator Teste",
        template_id=None,
        template_name=name,
        version=None,
        request_id=str(uuid.uuid4()),
    )


@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
        from tests.contracts.care_fakes_010 import InMemoryCareStore

        care: Any = InMemoryCareStore()
        actor = str(uuid.uuid4())
        first = await care.create_template(_template("Glicemia"), _catalog_event(actor, "G"))
        second = await care.create_template(_template("Curativo"), _catalog_event(actor, "C"))
        residents = [str(uuid.uuid4()), str(uuid.uuid4())]
        yield Ctx(InMemoryAssignmentStore(care), care, actor, residents, first.id, second.id, kind)
        return
    from app.access.postgres import open_pool
    from app.care.assignment_postgres import PostgresAssignmentStore
    from app.care.postgres import PostgresCareStore

    pool = open_pool(TEST_DSN, max_size=8)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE care_assignments, care_events, care_template_versions, care_templates,"
                " care_catalog_seed, care_variables, care_variables_seed,"
                " resident_history, resident_files, residents, access_audit,"
                " access_sessions, access_accounts RESTART IDENTITY CASCADE"
            )
            cursor = await conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " created_at) VALUES ('ator.teste', 'Ator Teste', 'enfermeiro', 'x', %s)"
                " RETURNING id",
                (T0,),
            )
            actor = str((await cursor.fetchone())["id"])
            residents = [str(uuid.uuid4()), str(uuid.uuid4())]
            for resident in residents:
                await conn.execute(
                    "INSERT INTO residents (id, version, data, created_at, created_by_name,"
                    " updated_at, updated_by_name) VALUES (%s, 1, '{\"name\": \"R\"}', %s, 'X',"
                    " %s, 'X')",
                    (resident, T0, T0),
                )
        care = PostgresCareStore(pool)
        first = await care.create_template(_template("Glicemia"), _catalog_event(actor, "G"))
        second = await care.create_template(_template("Curativo"), _catalog_event(actor, "C"))
        store = PostgresAssignmentStore(pool)
        yield Ctx(store, care, actor, residents, first.id, second.id, kind)
    finally:
        await pool.close()


@pytest.fixture(scope="session")
def migrated_test_database() -> None:
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)
    from app.db.migrate import migrate

    migrate(TEST_DSN)


@pytest.fixture(params=["memory", "postgres"])
def run(request: pytest.FixtureRequest) -> Callable[[Scenario], None]:
    kind: str = request.param
    if kind == "postgres":
        request.getfixturevalue("migrated_test_database")

    def runner(scenario: Scenario) -> None:
        async def main() -> None:
            async with open_store(kind) as ctx:
                await scenario(ctx)

        asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)

    return runner


# Apoio -----------------------------------------------------------------------------------------
def state(**changes: Any) -> AssignmentState:
    base = AssignmentState(
        template_version=1,
        starts_on=date(2026, 12, 9),
        ends_on=None,
        ended_at=None,
        notes=None,
        paused_on=None,
        resume_on=None,
        schedules=(Schedule("daily", (time(7), time(14))),),
    )
    return replace(base, **changes)


def event(ctx: Ctx, kind: str, resident: str, template: str, rid: str | None = None) -> CareEvent:
    return CareEvent(
        type=kind,  # type: ignore[arg-type]
        at=T0,
        actor_id=ctx.actor,
        actor_name="Ator Teste",
        template_id=template,
        template_name="Glicemia",
        version=1,
        request_id=rid or str(uuid.uuid4()),
        resident_id=resident,
    )


async def create(ctx: Ctx, resident: int = 0, template: str | None = None, rid: str | None = None):
    template = template or ctx.template
    who = ctx.residents[resident]
    return await ctx.store.create(
        NewAssignment(who, template, state(), T0, "Ator Teste"),
        event(ctx, "assignment_created", who, template, rid),
    )


# Casos ------------------------------------------------------------------------------------------
def test_cria_lista_e_grava_o_evento_na_mesma_operacao(run):
    async def scenario(ctx: Ctx) -> None:
        rid = str(uuid.uuid4())
        record = await create(ctx, rid=rid)
        assert record.version == 1 and record.state == state()
        assert record.resident_id == ctx.residents[0] and record.template_id == ctx.template
        assert await ctx.store.get(record.id) == record
        assert await ctx.store.list_for_resident(ctx.residents[0]) == [record]
        assert await ctx.store.list_for_resident(ctx.residents[1]) == []
        found = await ctx.care.find_request(rid)
        assert found is not None
        assert found.event.assignment_id == record.id
        assert found.event.resident_id == ctx.residents[0]
        assert found.event.type == "assignment_created"
        assert dict(await ctx.store.usage()) == {ctx.template: 1}

    run(scenario)


def test_par_residente_modelo_unico_e_ordem_por_criacao(run):
    async def scenario(ctx: Ctx) -> None:
        first = await create(ctx)
        with pytest.raises(AlreadyAssigned) as caught:
            await create(ctx)
        assert caught.value.existing_id == first.id
        second = await ctx.store.create(
            NewAssignment(
                ctx.residents[0], ctx.other, state(), T0 + timedelta(minutes=1), "Ator Teste"
            ),
            event(ctx, "assignment_created", ctx.residents[0], ctx.other),
        )
        assert [r.id for r in await ctx.store.list_for_resident(ctx.residents[0])] == [
            first.id,
            second.id,
        ]
        await create(ctx, resident=1)  # outro residente pode ter o mesmo modelo
        assert dict(await ctx.store.usage()) == {ctx.template: 2, ctx.other: 1}

    run(scenario)


def test_reenvio_de_qualquer_evento_nao_muda_nada(run):
    async def scenario(ctx: Ctx) -> None:
        rid = str(uuid.uuid4())
        record = await create(ctx, rid=rid)
        with pytest.raises(RequestReplayed) as caught:
            await create(ctx, resident=1, rid=rid)
        assert caught.value.record.event.assignment_id == record.id
        assert await ctx.store.list_for_resident(ctx.residents[1]) == []
        # O request_id de um evento do catálogo também conta (mesmo registro).
        catalog = _catalog_event(ctx.actor, "Outro")
        await ctx.care.create_template(_template("Outro"), catalog)
        with pytest.raises(RequestReplayed):
            await ctx.store.save(
                record.id,
                expected_version=1,
                state=state(notes="x"),
                at=T0,
                actor_name="Ator Teste",
                event=event(
                    ctx, "assignment_updated", ctx.residents[0], ctx.template, catalog.request_id
                ),
            )
        assert (await ctx.store.get(record.id)) == record

    run(scenario)


def test_salvar_com_versao_e_conflito(run):
    async def scenario(ctx: Ctx) -> None:
        record = await create(ctx)
        later = T0 + timedelta(hours=1)
        changed = state(
            notes="Aferir sentada",
            paused_on=date(2026, 12, 9),
            resume_on=date(2026, 12, 12),
            ended_at=later,
            ends_on=date(2027, 1, 31),
            template_version=2,
            schedules=(
                Schedule("weekly", (time(8),), weekdays=(1, 2)),
                Schedule("monthly", (time(20),), month_days=(1, 31)),
                Schedule("once", (time(0), time(23, 59)), on_date=date(2026, 12, 24)),
            ),
        )
        rid = str(uuid.uuid4())
        saved = await ctx.store.save(
            record.id,
            expected_version=1,
            state=changed,
            at=later,
            actor_name="Outra Pessoa",
            event=event(ctx, "assignment_updated", ctx.residents[0], ctx.template, rid),
        )
        assert saved.version == 2 and saved.state == changed
        assert saved.updated_at == later and saved.updated_by_name == "Outra Pessoa"
        assert saved.created_at == record.created_at
        assert await ctx.store.get(record.id) == saved
        found = await ctx.care.find_request(rid)
        assert found is not None and found.event.assignment_id == record.id
        with pytest.raises(AssignmentConflict) as caught:
            await ctx.store.save(
                record.id,
                expected_version=1,
                state=state(),
                at=later,
                actor_name="X",
                event=event(ctx, "assignment_updated", ctx.residents[0], ctx.template),
            )
        assert caught.value.current == saved

    run(scenario)


def test_exclusao_logica_libera_o_par_e_preserva_eventos(run):
    async def scenario(ctx: Ctx) -> None:
        record = await create(ctx)
        rid = str(uuid.uuid4())
        await ctx.store.delete(
            record.id, event=event(ctx, "assignment_deleted", ctx.residents[0], ctx.template, rid)
        )
        assert await ctx.store.get(record.id) is None
        assert await ctx.store.list_for_resident(ctx.residents[0]) == []
        assert dict(await ctx.store.usage()) == {}
        found = await ctx.care.find_request(rid)
        assert found is not None and found.event.type == "assignment_deleted"
        for attempt in (
            ctx.store.delete(
                record.id, event=event(ctx, "assignment_deleted", ctx.residents[0], ctx.template)
            ),
            ctx.store.save(
                record.id,
                expected_version=1,
                state=state(),
                at=T0,
                actor_name="X",
                event=event(ctx, "assignment_updated", ctx.residents[0], ctx.template),
            ),
        ):
            with pytest.raises(AssignmentNotFound):
                await attempt
        again = await create(ctx)  # o par ficou livre
        assert again.id != record.id

    run(scenario)


def test_modelo_com_associacao_fica_usado_e_nao_pode_ser_excluido(run):
    """FR-023: o catálogo recusa excluir modelo com associação não excluída."""
    from app.care.store import TemplateInUse

    async def scenario(ctx: Ctx) -> None:
        record = await create(ctx)
        assert (await ctx.care.get_template(ctx.template)).used is True
        assert (await ctx.care.get_template(ctx.other)).used is False
        with pytest.raises(TemplateInUse):
            await ctx.care.delete_template(
                ctx.template,
                event=replace(
                    _catalog_event(ctx.actor, "G"),
                    type="template_deleted",
                    template_id=ctx.template,
                ),
            )
        await ctx.store.delete(
            record.id, event=event(ctx, "assignment_deleted", ctx.residents[0], ctx.template)
        )
        assert (await ctx.care.get_template(ctx.template)).used is False
        await ctx.care.delete_template(
            ctx.template,
            event=replace(
                _catalog_event(ctx.actor, "G"), type="template_deleted", template_id=ctx.template
            ),
        )
        assert await ctx.care.get_template(ctx.template) is None

    run(scenario)
