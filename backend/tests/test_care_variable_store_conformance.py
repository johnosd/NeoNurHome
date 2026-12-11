"""Variáveis e observações (015): conformidade dos stores (fakes travados × PostgreSQL).

Os fakes de `tests/contracts/variable_fakes_015.py` são a especificação. Os casos de PostgreSQL
exigem `TEST_DATABASE_URL`; sem ela são IGNORADOS com motivo explícito, o que não conta como
aprovação. Atomicidade, gatilhos e corridas só se provam no PostgreSQL.
"""

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, replace
from datetime import time, timedelta
from decimal import Decimal
from typing import Any

import psycopg
import pytest

from app.care.definitions import name_key
from app.care.models import CareEvent, Definition, FieldDef, NewTemplate
from app.care.routine import house_instant
from app.care.store import RequestReplayed
from app.care.task_models import NewAdhocTask
from app.care.task_store import TaskClosed, TaskConflict
from app.care.variable_models import (
    FieldLink,
    NewObservation,
    NewVariable,
    OutOfRange,
    VariableContent,
    VariableOption,
)
from app.care.variable_store import (
    VariableConflict,
    VariableInUse,
    VariableNameTaken,
    VariableNotFound,
)
from tests.test_care_task_store_conformance import DAY, NO_DB_REASON, T0, TEST_DSN, TTL


@dataclass
class Ctx:
    care: Any
    variables: Any
    tasks: Any
    observations: Any
    actor: str
    residents: list[str]
    pool: Any = None


Scenario = Callable[[Ctx], Awaitable[None]]


@asynccontextmanager
async def open_stores(kind: str):
    if kind == "memory":
        from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
        from tests.contracts.care_fakes_010 import InMemoryCareStore
        from tests.contracts.variable_fakes_015 import (
            InMemoryObservationStore,
            InMemoryObservedTaskStore,
            InMemoryVariableStore,
        )

        care: Any = InMemoryCareStore()
        variables = InMemoryVariableStore(care)
        tasks = InMemoryObservedTaskStore(care, InMemoryAssignmentStore(care))
        people = [str(uuid.uuid4()) for _ in range(3)]
        observations = InMemoryObservationStore(tasks, variables)
        yield Ctx(care, variables, tasks, observations, str(uuid.uuid4()), people)
        return
    from app.access.postgres import open_pool
    from app.care.postgres import PostgresCareStore
    from app.care.task_postgres import PostgresTaskStore
    from app.care.variable_postgres import PostgresObservationStore, PostgresVariableStore

    pool = open_pool(TEST_DSN, max_size=8)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE care_task_notes, care_task_corrections, care_tasks, care_task_days,"
                " care_routine_not_generated, care_routine_pauses, care_assignments,"
                " care_events, care_template_versions, care_templates, care_catalog_seed,"
                " care_variables, care_variables_seed,"
                " resident_history, resident_files, residents, access_audit, access_sessions,"
                " access_accounts RESTART IDENTITY CASCADE"
            )
            cursor = await conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " created_at) VALUES ('ana', 'Ana', 'gestor', 'x', %s) RETURNING id",
                (T0,),
            )
            actor = str((await cursor.fetchone())["id"])
            people = [str(uuid.uuid4()) for _ in range(3)]
            for resident in people:
                await conn.execute(
                    "INSERT INTO residents (id, version, data, created_at, created_by_name,"
                    " updated_at, updated_by_name) VALUES (%s, 1, '{\"name\": \"R\"}', %s, 'X',"
                    " %s, 'X')",
                    (resident, T0, T0),
                )
        yield Ctx(
            PostgresCareStore(pool),
            PostgresVariableStore(pool),
            PostgresTaskStore(pool),
            PostgresObservationStore(pool),
            actor,
            people,
            pool,
        )
    finally:
        await pool.close()


@pytest.fixture(scope="session")
def migrated_test_database() -> None:
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)
    from app.db.migrate import migrate

    migrate(TEST_DSN)


def _run(kind: str, scenario: Scenario) -> None:
    async def main() -> None:
        async with open_stores(kind) as ctx:
            await scenario(ctx)

    asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)


@pytest.fixture(params=["memory", "postgres"])
def run(request: pytest.FixtureRequest) -> Callable[[Scenario], None]:
    if request.param == "postgres":
        request.getfixturevalue("migrated_test_database")
    return lambda scenario: _run(request.param, scenario)


@pytest.fixture
def run_pg(migrated_test_database) -> Callable[[Scenario], None]:
    return lambda scenario: _run("postgres", scenario)


# Apoio -----------------------------------------------------------------------------------------
def ev(ctx: Ctx, kind: str, rid: str | None = None, **extra: Any) -> CareEvent:
    base: dict[str, Any] = {
        "type": kind,
        "at": T0,
        "actor_id": ctx.actor,
        "actor_name": "Ana",
        "template_id": None,
        "template_name": None,
        "version": None,
        "request_id": rid or str(uuid.uuid4()),
    }
    if kind.startswith("variable_"):
        base["detail"] = "Nome"
    return CareEvent(**(base | extra))


def content(name: str, kind: str = "decimal", **extra: Any) -> VariableContent:
    return VariableContent(name=name, name_key=name_key(name), type=kind, **extra)  # type: ignore[arg-type]


def new(code: str, body: VariableContent) -> NewVariable:
    return NewVariable(code, body, False, T0, "Ana")


async def create(ctx: Ctx, code: str, body: VariableContent, rid: str | None = None):
    return await ctx.variables.create(new(code, body), ev(ctx, "variable_created", rid))


async def save(ctx: Ctx, code: str, version: int, body: VariableContent, rid: str | None = None):
    return await ctx.variables.save(
        code,
        expected_version=version,
        content=body,
        summary={"changed": ["range"]},
        at=T0,
        actor_name="Ana",
        event=ev(ctx, "variable_updated", rid),
    )


async def active(ctx: Ctx, code: str, version: int, value: bool):
    kind = "variable_activated" if value else "variable_deactivated"
    return await ctx.variables.set_active(
        code, expected_version=version, active=value, at=T0, actor_name="Ana", event=ev(ctx, kind)
    )


def definition(name: str, *fields: FieldDef) -> Definition:
    return Definition(name=name, name_key=name_key(name), description=None, fields=fields)


async def template(ctx: Ctx, name: str, *fields: FieldDef):
    return await ctx.care.create_template(
        NewTemplate(definition(name, *fields), False, T0, "Ana"),
        ev(ctx, "template_created", template_name=name),
    )


async def link(ctx: Ctx, template_id: str, key: str, code: str, rid: str | None = None) -> None:
    await ctx.variables.link(
        FieldLink(template_id, key, code, T0, ctx.actor, "Ana"),
        ev(ctx, "variable_linked", rid, template_id=template_id, template_name="Modelo"),
    )


def number(key: str, value: str, variable: str | None = None, **extra: Any) -> NewObservation:
    base: dict[str, Any] = {
        "field_key": key,
        "field_label": key.title(),
        "field_type": "decimal",
        "variable": variable,
        "via_link": False,
        "kind": "number",
        "number": Decimal(value),
    }
    return NewObservation(**(base | extra))


async def task(ctx: Ctx, template_id: str, resident: int = 0) -> str:
    record = await ctx.tasks.add_adhoc(
        NewAdhocTask(
            resident_id=ctx.residents[resident],
            template_id=template_id,
            template_version=1,
            title=None,
            day=DAY,
            time=time(10),
            scheduled_at=house_instant(DAY, time(10)),
            added_by_id=ctx.actor,
            added_by_name="Ana",
            claim=False,
        ),
        at=T0,
        event=ev(ctx, "task_added", template_id=template_id, template_name="Modelo", version=1),
    )
    return record.id


async def complete(ctx: Ctx, task_id: str, items, *, at=T0, rid=None):
    return await ctx.tasks.complete(
        task_id,
        actor_id=ctx.actor,
        actor_name="Ana",
        now=at,
        ttl=TTL,
        values={"x": 1},
        alerts={},
        event=ev(ctx, "task_completed", rid, template_name="Modelo"),
        observations=items,
    )


async def correct(ctx: Ctx, task_id: str, version: int, items, replaced, *, at, rid=None):
    return await ctx.tasks.correct(
        task_id,
        expected_version=version,
        actor_id=ctx.actor,
        actor_name="Bia",
        now=at,
        values={"x": 2},
        alerts={},
        event=ev(ctx, "task_corrected", rid, template_name="Modelo"),
        observations=items,
        replaced=replaced,
    )


async def series(ctx: Ctx, code: str, resident: int = 0, *, since=T0, until=None):
    return await ctx.observations.series(
        ctx.residents[resident], code, since=since, until=until or T0 + timedelta(days=1)
    )


PESO = content("Peso", unit="kg", max=Decimal("90"))
CHOICE = content("Pele", "single", options=(VariableOption("Íntegra"), VariableOption("Lesão")))


# Variáveis (os mesmos casos nos dois stores) -----------------------------------------------------
def test_semente_uma_vez_sem_eventos_mesmo_simultanea(run):
    async def scenario(ctx: Ctx) -> None:
        item = await template(ctx, "Pesagem", FieldDef("p", "Peso", "decimal", unit="kg"))
        rows = [NewVariable("peso", PESO, True, T0, "Sistema")]
        links = [FieldLink(item.id, "p", "peso", T0, None, "Sistema")]
        before = len(await ctx.variables.list_variables())
        results = await asyncio.gather(*(ctx.variables.seed(rows, links) for _ in range(4)))
        assert before == 0 and sorted(results) == [False, False, False, True]
        found = await ctx.variables.list_variables()
        assert [(v.code, v.version, v.built_in, v.used, v.used_by) for v in found] == [
            ("peso", 1, True, True, 1)
        ]
        assert await ctx.variables.links() == {(item.id, "p"): "peso"}
        history = await ctx.variables.versions("peso")
        assert [(h.actor_name, dict(h.summary)) for h in history] == [
            ("Sistema", {"created": True})
        ]

    run(scenario)


def test_criar_nome_unico_sufixo_do_codigo_e_reenvio(run):
    async def scenario(ctx: Ctx) -> None:
        rid = str(uuid.uuid4())
        made = await create(ctx, "peso", PESO, rid)
        assert (made.code, made.version, made.active, made.used) == ("peso", 1, True, False)
        assert made.content == PESO
        with pytest.raises(VariableNameTaken):
            await create(ctx, "outro", replace(PESO, unit="g"))
        with pytest.raises(RequestReplayed) as replay:  # antes do nome repetido
            await create(ctx, "peso", PESO, rid)
        event = replay.value.record.event
        assert (event.variable_code, event.version, event.detail) == ("peso", 1, "Nome")
        second = await create(ctx, "peso", content("Peso (kg)"))
        third = await create(ctx, "peso", content("Peso [kg]"))
        assert (second.code, third.code) == ("peso_2", "peso_3")
        assert [v.content.name for v in await ctx.variables.list_variables()] == [
            "Peso",
            "Peso (kg)",
            "Peso [kg]",
        ]

    run(scenario)


def test_salvar_versao_conflito_nome_e_inexistente(run):
    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        await create(ctx, "altura", content("Altura"))
        rid = str(uuid.uuid4())
        changed = replace(PESO, unit="g", min=Decimal("1.5"), max=None)
        saved = await save(ctx, "peso", 1, changed, rid)
        assert (saved.version, saved.content) == (2, changed)
        with pytest.raises(RequestReplayed):
            await save(ctx, "peso", 1, changed, rid)
        with pytest.raises(VariableConflict) as conflict:
            await save(ctx, "peso", 1, PESO)
        assert conflict.value.current.version == 2
        with pytest.raises(VariableNameTaken):
            await save(ctx, "peso", 2, replace(changed, name="ALTURA", name_key="altura"))
        with pytest.raises(VariableNotFound):
            await save(ctx, "nada", 1, PESO)
        history = await ctx.variables.versions("peso")
        assert [(h.number, h.content) for h in history] == [(2, changed), (1, PESO)]

    run(scenario)


def test_trava_de_uso_por_versao_antiga_e_por_vinculo(run):
    async def scenario(ctx: Ctx) -> None:
        for code, body in (("peso", PESO), ("pele", CHOICE), ("altura", content("Altura"))):
            await create(ctx, code, body)
        plain = FieldDef("n", "Notas", "text")
        item = await template(ctx, "A", FieldDef("p", "Pele", "single", variable="pele"), plain)
        assert (await ctx.variables.get_variable("pele")).used_by == 1
        await ctx.care.save_version(
            item.id,
            expected_version=1,
            definition=definition("A", plain),
            summary={},
            at=T0,
            actor_name="Ana",
            event=ev(ctx, "template_updated", template_name="A"),
        )
        shown = await ctx.variables.get_variable("pele")
        assert (shown.used, shown.used_by) == (True, 0)  # só a versão 1 a usa, e basta
        for body, field in (
            (replace(CHOICE, type="multiple"), "type"),
            (replace(CHOICE, unit="u"), "unit"),
            (replace(CHOICE, options=(VariableOption("Íntegra"), VariableOption("X"))), "options"),
        ):
            with pytest.raises(VariableInUse) as refused:
                await save(ctx, "pele", 1, body)
            assert refused.value.field == field
        wider = (VariableOption("Outra"), VariableOption("Lesão", False), VariableOption("Íntegra"))
        assert (await save(ctx, "pele", 1, replace(CHOICE, options=wider))).content.options == wider

        await link(ctx, item.id, "n", "peso")
        await link(ctx, item.id, "n", "altura")  # refeito: o substituído ainda conta como uso
        assert await ctx.variables.links() == {(item.id, "n"): "altura"}
        peso = await ctx.variables.get_variable("peso")
        assert (peso.used, peso.used_by) == (True, 0)
        with pytest.raises(VariableInUse):
            await save(ctx, "peso", 1, replace(PESO, unit="g"))

    run(scenario)


def test_desativar_e_reativar_criam_versao_so_quando_muda(run):
    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        off = await active(ctx, "peso", 1, False)
        assert (off.active, off.version) == (False, 2)
        assert (await active(ctx, "peso", 1, False)).version == 2  # já estava: nem conflito
        with pytest.raises(VariableConflict):
            await active(ctx, "peso", 1, True)
        assert (await active(ctx, "peso", 2, True)).version == 3
        history = await ctx.variables.versions("peso")
        assert [(h.number, h.active) for h in history] == [(3, True), (2, False), (1, True)]

    run(scenario)


def test_definicao_guarda_a_variavel_e_campo_livre_fica_sem(run):
    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        fields = (FieldDef("p", "Peso", "decimal", variable="peso"), FieldDef("n", "Notas", "text"))
        item = await template(ctx, "A", *fields)
        assert (await ctx.care.get_template(item.id)).definition.fields == fields
        assert (await ctx.care.get_version(item.id, 1)).definition.fields == fields

    run(scenario)


# Observações -------------------------------------------------------------------------------------
def test_concluir_grava_todos_os_tipos_e_o_reenvio_nao_duplica(run):
    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        item = await template(ctx, "A", FieldDef("p", "Peso", "decimal", variable="peso"))
        task_id = await task(ctx, item.id)
        empty = {"number": None, "variable": None}
        items = [
            number("p", "91.5", "peso", unit="kg", range_max=Decimal("90"), alert="high"),
            number("s", "0", **empty, field_type="yesno", kind="yesno", flag=False),
            number("t", "0", **empty, field_type="time", kind="time", moment=time(22, 30)),
            number("o", "0", **empty, field_type="single", kind="option", text="Lesão"),
            number("n", "0", **empty, field_type="textarea", kind="text", text="Linha 1\nLinha 2"),
        ]
        rid = str(uuid.uuid4())
        await complete(ctx, task_id, items, rid=rid)
        with pytest.raises(RequestReplayed):
            await complete(ctx, task_id, items, rid=rid)
        with pytest.raises(TaskClosed):
            await complete(ctx, task_id, items)
        rows = await ctx.observations.for_task(task_id)
        assert [o.data for o in rows] == items
        one = rows[0]
        assert (one.measured_at, one.recorded_at, one.recorded_by_id) == (T0, T0, ctx.actor)
        assert (one.resident_id, one.template_id, one.template_version) == (
            ctx.residents[0],
            item.id,
            1,
        )
        assert [o.data.number for o in await series(ctx, "peso")] == [Decimal("91.5")]

    run(scenario)


def test_corrigir_substitui_so_o_campo_e_mantem_o_instante_da_medida(run):
    async def scenario(ctx: Ctx) -> None:
        for code in ("peso", "altura"):
            await create(ctx, code, content(code.title()))
        item = await template(ctx, "A", FieldDef("p", "Peso", "decimal", variable="peso"))
        task_id = await task(ctx, item.id)
        done = await complete(ctx, task_id, [number("p", "70", "peso"), number("a", "1", "altura")])
        later = T0 + timedelta(hours=2)
        with pytest.raises(TaskConflict):
            await correct(
                ctx, task_id, done.version + 9, [number("p", "9", "peso")], ["p"], at=later
            )
        assert len(await ctx.observations.for_task(task_id)) == 2  # o conflito não gravou nada
        rid = str(uuid.uuid4())
        fixed = [number("p", "71", "peso")]
        updated = await correct(ctx, task_id, done.version, fixed, ["p"], at=later, rid=rid)
        with pytest.raises(RequestReplayed):
            await correct(ctx, task_id, done.version, fixed, ["p"], at=later, rid=rid)
        [current] = await series(ctx, "peso")
        assert (current.data.number, current.measured_at, current.recorded_at) == (71, T0, later)
        assert [o.data.number for o in await series(ctx, "altura")] == [1]
        rows = await ctx.observations.for_task(task_id)
        assert [(o.data.number, o.superseded_at, o.superseded_by_name) for o in rows] == [
            (70, later, "Bia"),
            (1, None, None),
            (71, None, None),
        ]
        # Esvaziar o campo: sai da série e não entra nada no lugar.
        last = later + timedelta(hours=1)
        await correct(ctx, task_id, updated.version, [], ["p"], at=last)
        assert await series(ctx, "peso") == []
        rows = await ctx.observations.for_task(task_id)
        assert [o.superseded_at for o in rows] == [later, None, last]

    run(scenario)


def test_vinculo_refeito_move_livres_e_vinculadas_mas_nao_as_da_definicao(run):
    async def scenario(ctx: Ctx) -> None:
        for code in ("peso", "massa"):
            await create(ctx, code, content(code.title()))
        item = await template(ctx, "A", FieldDef("p", "Peso", "decimal"))
        other = await template(ctx, "B", FieldDef("p", "Peso", "decimal", variable="massa"))
        free, linked, defined = [await task(ctx, t) for t in (item.id, item.id, other.id)]
        await complete(ctx, free, [number("p", "60")])
        assert await series(ctx, "massa") == []
        await link(ctx, item.id, "p", "massa")
        await complete(ctx, linked, [number("p", "61", "massa", via_link=True)])
        await complete(ctx, defined, [number("p", "62", "massa")])
        assert [o.data.number for o in await series(ctx, "massa")] == [60, 61, 62]
        rid = str(uuid.uuid4())
        await link(ctx, item.id, "p", "peso", rid)
        with pytest.raises(RequestReplayed):
            await link(ctx, item.id, "p", "massa", rid)
        assert [o.data.number for o in await series(ctx, "peso")] == [60, 61]
        assert [o.data.number for o in await series(ctx, "massa")] == [62]
        assert (await ctx.observations.for_task(linked))[0].data.variable == "massa"  # fotografia

    run(scenario)


def test_periodo_ordem_e_contagem_por_residente_distinto(run):
    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        item = await template(ctx, "A", FieldDef("p", "Peso", "decimal", variable="peso"))
        plan = [
            (0, 0, "95", "high"),
            (0, 1, "96", "high"),
            (1, 2, "40", "low"),
            (1, 3, "99", "high"),
        ]
        for resident, hours, value, alert in [*plan, (2, 4, "70", None)]:
            task_id = await task(ctx, item.id, resident)
            at = T0 + timedelta(hours=hours)
            await complete(ctx, task_id, [number("p", value, "peso", alert=alert)], at=at)
        assert [o.data.number for o in await series(ctx, "peso")] == [95, 96]
        hour = timedelta(hours=1)
        assert [o.data.number for o in await series(ctx, "peso", until=T0 + hour)] == [95]
        assert [o.data.number for o in await series(ctx, "peso", since=T0 + hour)] == [96]

        async def count(since, until):
            return await ctx.observations.out_of_range("peso", since=since, until=until)

        assert await count(T0, T0 + 24 * hour) == OutOfRange(high=2, low=1)
        assert await count(T0, T0 + 3 * hour) == OutOfRange(high=1, low=1)
        assert await count(T0 + 4 * hour, T0 + 24 * hour) == OutOfRange(high=0, low=0)
        assert await ctx.observations.out_of_range("nada", since=T0, until=T0 + hour) == OutOfRange(
            high=0, low=0
        )

    run(scenario)


# Só no PostgreSQL ---------------------------------------------------------------------------------
def test_pg_observacao_invalida_desfaz_a_conclusao_e_a_correcao(run_pg):
    """FR-021: ou ficam o registro e todas as observações, ou nada (nem o evento)."""

    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        item = await template(ctx, "A", FieldDef("p", "Peso", "decimal", variable="peso"))
        task_id = await task(ctx, item.id)
        good, bad = number("p", "70", "peso"), number("q", "1", "nao_existe")
        rid = str(uuid.uuid4())
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            await complete(ctx, task_id, [good, bad], rid=rid)
        record = await ctx.tasks.get(task_id)
        assert (record.status, record.values) == ("pending", None)
        assert await ctx.observations.for_task(task_id) == []
        assert await ctx.care.find_request(rid) is None

        done = await complete(ctx, task_id, [good], rid=rid)
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            await correct(ctx, task_id, done.version, [bad], ["p"], at=T0 + TTL)
        assert (await ctx.tasks.get(task_id)).values == {"x": 1}
        assert await ctx.tasks.corrections(task_id) == []
        assert [o.superseded_at for o in await ctx.observations.for_task(task_id)] == [None]

    run_pg(scenario)


def test_pg_duas_edicoes_simultaneas_gravam_uma_versao(run_pg):
    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        bodies = [replace(PESO, max=Decimal(n)) for n in (80, 81, 82, 83)]
        results = await asyncio.gather(
            *(save(ctx, "peso", 1, body) for body in bodies), return_exceptions=True
        )
        assert sum(isinstance(r, VariableConflict) for r in results) == 3
        assert [h.number for h in await ctx.variables.versions("peso")] == [2, 1]

    run_pg(scenario)


def test_pg_criacoes_simultaneas_mesmo_codigo_e_mesmo_envio(run_pg):
    async def scenario(ctx: Ctx) -> None:
        names = ["Peso (kg)", "Peso [kg]", "Peso /kg"]
        made = await asyncio.gather(*(create(ctx, "peso_kg", content(n)) for n in names))
        assert sorted(v.code for v in made) == ["peso_kg", "peso_kg_2", "peso_kg_3"]
        rid = str(uuid.uuid4())
        results = await asyncio.gather(
            *(create(ctx, "altura", content("Altura"), rid) for _ in range(3)),
            return_exceptions=True,
        )
        # Um grava; os outros são o mesmo envio, nunca "nome já usado".
        assert sum(isinstance(r, RequestReplayed) for r in results) == 2
        assert len(await ctx.variables.list_variables()) == 4

    run_pg(scenario)


def test_pg_tabelas_so_de_anexar(run_pg):
    async def scenario(ctx: Ctx) -> None:
        await create(ctx, "peso", PESO)
        item = await template(ctx, "A", FieldDef("p", "Peso", "decimal"))
        await link(ctx, item.id, "p", "peso")
        task_id = await task(ctx, item.id)
        done = await complete(ctx, task_id, [number("p", "70")])
        await correct(ctx, task_id, done.version, [], ["p"], at=T0 + TTL)
        for table, column in (
            ("care_variable_versions", "actor_name"),
            ("care_variable_links", "actor_name"),
            ("care_observations", "field_label"),
            ("care_observation_supersessions", "actor_name"),
        ):
            for statement in (f"UPDATE {table} SET {column} = 'y'", f"DELETE FROM {table}"):
                with pytest.raises(psycopg.errors.RaiseException, match="append-only"):
                    async with ctx.pool.connection() as conn:
                        await conn.execute(statement)

    run_pg(scenario)
