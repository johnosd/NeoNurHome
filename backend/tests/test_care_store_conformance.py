"""Conformidade do CareStore: os MESMOS casos contra o fake travado e contra o PostgreSQL.

O fake (`tests/contracts/care_fakes_010.py`) é a especificação executável de `app/care/store.py`;
divergência do PostgreSQL é defeito do `PostgresCareStore`. Os casos de PostgreSQL exigem
`TEST_DATABASE_URL` (banco descartável, ex.: `neonur_test`); sem a variável eles são IGNORADOS
com motivo explícito, e isso não conta como aprovação. Semântica: logic/catalog.md.
"""

import asyncio
import os
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import pytest

from app.care.definitions import parse_definition
from app.care.models import SYSTEM_ACTOR, CareEvent, NewTemplate
from app.care.seed import seed_definitions
from app.care.store import (
    CareStore,
    NameTaken,
    RequestReplayed,
    TemplateNotFound,
    VersionConflict,
)

T0 = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"
SELECTOR_LOOP = asyncio.SelectorEventLoop


@dataclass
class Ctx:
    store: CareStore
    actor: str  # id de uma conta existente (os eventos referenciam access_accounts)
    kind: str


Scenario = Callable[[Ctx], Awaitable[None]]


@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.care_fakes_010 import InMemoryCareStore

        yield Ctx(InMemoryCareStore(), str(uuid.uuid4()), kind)
        return
    from app.access.postgres import open_pool
    from app.care.postgres import PostgresCareStore

    pool = open_pool(TEST_DSN, max_size=8)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE care_events, care_template_versions, care_templates, care_catalog_seed,"
                " care_variables, care_variables_seed,"
                " resident_history, resident_files, residents, access_audit, access_sessions,"
                " access_accounts RESTART IDENTITY CASCADE"
            )
            cursor = await conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " created_at) VALUES ('ator.teste', 'Ator Teste', 'enfermeiro', 'x', %s)"
                " RETURNING id",
                (T0,),
            )
            row = await cursor.fetchone()
        yield Ctx(PostgresCareStore(pool), str(row["id"]), kind)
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

        asyncio.run(main(), loop_factory=SELECTOR_LOOP)

    return runner


# Apoio -----------------------------------------------------------------------------------------
def definition(name: str, *fields: dict):
    return parse_definition(
        {"name": name, "fields": list(fields) or [{"key": "a", "label": "Local", "type": "text"}]}
    )


def event(ctx: Ctx, kind: str, name: str, template_id: str | None = None, rid: str | None = None):
    return CareEvent(
        type=kind,  # type: ignore[arg-type]
        at=T0,
        actor_id=ctx.actor,
        actor_name="Ator Teste",
        template_id=template_id,
        template_name=name,
        version=None,
        request_id=rid or str(uuid.uuid4()),
    )


async def make(ctx: Ctx, name: str):
    return await ctx.store.create_template(
        NewTemplate(definition(name), False, T0, "Ator Teste"), event(ctx, "template_created", name)
    )


def seeds(at: datetime = T0) -> list[NewTemplate]:
    return [NewTemplate(d, True, at, SYSTEM_ACTOR) for d in seed_definitions()]


# Modelos prontos (FR-033) -----------------------------------------------------------------------
def test_semente_uma_vez_mesmo_apos_excluir_tudo(run):
    async def scenario(ctx: Ctx) -> None:
        assert await ctx.store.seed(seeds()) is True
        listed = await ctx.store.list_templates()
        assert len(listed) == 10 and all(t.built_in and t.version == 1 for t in listed)
        assert all(t.updated_by_name == SYSTEM_ACTOR and t.used is False for t in listed)
        vitals = next(t for t in listed if t.definition.name == "Sinais vitais")
        assert vitals.definition == seed_definitions()[0]  # números e ordem preservados
        for template in listed:
            await ctx.store.delete_template(
                template.id, event=event(ctx, "template_deleted", template.definition.name)
            )
        assert await ctx.store.seed(seeds()) is False
        assert await ctx.store.list_templates() == []

    run(scenario)


def test_semente_simultanea_grava_uma_vez(run):
    async def scenario(ctx: Ctx) -> None:
        results = await asyncio.gather(*(ctx.store.seed(seeds()) for _ in range(4)))
        assert sorted(results) == [False, False, False, True]
        assert len(await ctx.store.list_templates()) == 10

    run(scenario)


# Criação, nome e reenvio -------------------------------------------------------------------------
def test_criar_listar_por_nome_normalizado_e_obter(run):
    async def scenario(ctx: Ctx) -> None:
        zeta = await make(ctx, "Zeta")
        alfa = await make(ctx, "Álcool")
        assert zeta.version == 1 and zeta.active and not zeta.built_in
        assert [t.definition.name for t in await ctx.store.list_templates()] == ["Álcool", "Zeta"]
        assert await ctx.store.get_template(alfa.id) == alfa
        assert await ctx.store.get_template(str(uuid.uuid4())) is None
        versions = await ctx.store.list_versions(zeta.id)
        assert [(v.number, dict(v.summary)) for v in versions] == [(1, {"created": True})]

    run(scenario)


def test_nome_unico_ignorando_acento_e_caixa(run):
    async def scenario(ctx: Ctx) -> None:
        first = await make(ctx, "Curativo")
        with pytest.raises(NameTaken) as taken:
            await make(ctx, "CURATIVO")
        assert taken.value.existing_id == first.id
        await ctx.store.set_active(
            first.id,
            active=False,
            at=T0,
            actor_name="X",
            event=event(ctx, "template_deactivated", "Curativo", first.id),
        )
        with pytest.raises(NameTaken):  # desativado ainda conta
            await make(ctx, "curativo")
        await ctx.store.delete_template(first.id, event=event(ctx, "template_deleted", "Curativo"))
        again = await make(ctx, "curativo")  # excluído libera o nome
        assert again.id != first.id

    run(scenario)


def test_request_id_repetido_nao_muda_nada(run):
    async def scenario(ctx: Ctx) -> None:
        rid = str(uuid.uuid4())
        made = await ctx.store.create_template(
            NewTemplate(definition("Curativo"), False, T0, "Ator Teste"),
            event(ctx, "template_created", "Curativo", rid=rid),
        )
        with pytest.raises(RequestReplayed) as replay:
            await ctx.store.create_template(
                NewTemplate(definition("Outro"), False, T0, "Ator Teste"),
                event(ctx, "template_created", "Outro", rid=rid),
            )
        assert replay.value.record.event.template_id == made.id
        found = await ctx.store.find_request(rid)
        assert found is not None and found.event.type == "template_created"
        assert found.event.version == 1 and found.event.actor_id == ctx.actor
        assert len(await ctx.store.list_templates()) == 1

    run(scenario)


# Versões (FR-026 a FR-028) ------------------------------------------------------------------------
def test_versao_nova_preserva_a_anterior_e_conflito(run):
    async def scenario(ctx: Ctx) -> None:
        made = await make(ctx, "Curativo")
        changed = definition("Curativo", {"key": "a", "label": "Local da ferida", "type": "text"})
        saved = await ctx.store.save_version(
            made.id,
            expected_version=1,
            definition=changed,
            summary={"changed": ["Local da ferida"]},
            at=T0 + timedelta(minutes=1),
            actor_name="Outra Pessoa",
            event=event(ctx, "template_updated", "Curativo", made.id),
        )
        assert saved.version == 2 and saved.updated_by_name == "Outra Pessoa"
        with pytest.raises(VersionConflict) as conflict:
            await ctx.store.save_version(
                made.id,
                expected_version=1,
                definition=changed,
                summary={},
                at=T0,
                actor_name="X",
                event=event(ctx, "template_updated", "Curativo", made.id),
            )
        assert conflict.value.current.version == 2
        versions = await ctx.store.list_versions(made.id)
        assert [v.number for v in versions] == [2, 1]
        assert (await ctx.store.get_version(made.id, 1)).definition == made.definition
        assert dict((await ctx.store.get_version(made.id, 2)).summary) == {
            "changed": ["Local da ferida"]
        }
        assert await ctx.store.get_version(made.id, 3) is None
        with pytest.raises(TemplateNotFound):
            await ctx.store.save_version(
                str(uuid.uuid4()),
                expected_version=1,
                definition=changed,
                summary={},
                at=T0,
                actor_name="X",
                event=event(ctx, "template_updated", "X"),
            )

    run(scenario)


def test_edicoes_simultaneas_uma_vence(run):
    async def scenario(ctx: Ctx) -> None:
        made = await make(ctx, "Curativo")

        async def save(label: str):
            try:
                await ctx.store.save_version(
                    made.id,
                    expected_version=1,
                    definition=definition("Curativo", {"key": "a", "label": label, "type": "text"}),
                    summary={},
                    at=T0,
                    actor_name="X",
                    event=event(ctx, "template_updated", "Curativo", made.id),
                )
                return "ok"
            except VersionConflict:
                return "conflict"

        results = await asyncio.gather(*(save(f"L{i}") for i in range(5)))
        assert results.count("ok") == 1
        assert (await ctx.store.get_template(made.id)).version == 2

    run(scenario)


def test_renomear_para_nome_de_outro_e_recusado(run):
    async def scenario(ctx: Ctx) -> None:
        other = await make(ctx, "Glicemia")
        made = await make(ctx, "Curativo")
        with pytest.raises(NameTaken) as taken:
            await ctx.store.save_version(
                made.id,
                expected_version=1,
                definition=definition("glicemia"),
                summary={},
                at=T0,
                actor_name="X",
                event=event(ctx, "template_updated", "glicemia", made.id),
            )
        assert taken.value.existing_id == other.id
        assert (await ctx.store.get_template(made.id)).version == 1

    run(scenario)


# Situação e exclusão (FR-029, FR-030) ------------------------------------------------------------
def test_desativar_sem_versao_e_repetido_sem_evento(run):
    async def scenario(ctx: Ctx) -> None:
        made = await make(ctx, "Curativo")
        rid = str(uuid.uuid4())
        off = await ctx.store.set_active(
            made.id,
            active=False,
            at=T0,
            actor_name="X",
            event=event(ctx, "template_deactivated", "Curativo", made.id, rid),
        )
        assert off.active is False and off.version == 1
        second = str(uuid.uuid4())
        same = await ctx.store.set_active(
            made.id,
            active=False,
            at=T0,
            actor_name="X",
            event=event(ctx, "template_deactivated", "Curativo", made.id, second),
        )
        assert same.active is False and await ctx.store.find_request(second) is None
        recorded = await ctx.store.find_request(rid)
        assert recorded is not None and recorded.event.version == 1

    run(scenario)


def test_exclusao_logica_preserva_versoes_e_some_da_lista(run):
    async def scenario(ctx: Ctx) -> None:
        made = await make(ctx, "Curativo")
        rid = str(uuid.uuid4())
        await ctx.store.delete_template(
            made.id, event=event(ctx, "template_deleted", "Curativo", rid=rid)
        )
        assert await ctx.store.get_template(made.id) is None
        assert await ctx.store.list_templates() == []
        assert await ctx.store.list_versions(made.id) == []
        with pytest.raises(RequestReplayed):
            await ctx.store.delete_template(
                made.id, event=event(ctx, "template_deleted", "Curativo", rid=rid)
            )
        with pytest.raises(TemplateNotFound):
            await ctx.store.delete_template(
                made.id, event=event(ctx, "template_deleted", "Curativo")
            )
        recorded = await ctx.store.find_request(rid)
        assert recorded is not None and recorded.event.template_id == made.id

    run(scenario)


def test_versoes_e_eventos_imutaveis_no_banco():
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)

    async def main() -> None:
        async with open_store("postgres") as ctx:
            await make(ctx, "Curativo")
            import psycopg

            pool = ctx.store._pool  # type: ignore[attr-defined]
            for statement in (
                "UPDATE care_template_versions SET actor_name = 'y'",
                "DELETE FROM care_events",
            ):
                with pytest.raises(psycopg.errors.RaiseException, match="append-only"):
                    async with pool.connection() as conn:
                        await conn.execute(statement)

    migrate_first()
    asyncio.run(main(), loop_factory=SELECTOR_LOOP)


def migrate_first() -> None:
    from app.db.migrate import migrate

    migrate(TEST_DSN)
