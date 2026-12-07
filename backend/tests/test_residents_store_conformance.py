"""Conformidade do ResidentsStore: os MESMOS casos contra o fake travado e contra o PostgreSQL.

O fake (`tests/contracts/residents_fakes_006.py`) é a especificação executável de
`app/residents/store.py`; divergência do PostgreSQL é defeito do `PostgresResidentsStore`.
Os casos de PostgreSQL exigem `TEST_DATABASE_URL` (banco descartável, ex.: `neonur_test`);
sem a variável eles são IGNORADOS com motivo explícito, e isso não conta como aprovação.
Semântica: .sdd/specs/006-residentes-cadastro-qr/logic/store-semantics.md.
"""

import asyncio
import os
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import pytest

from app.residents.catalog import DEFAULT_HIDDEN
from app.residents.models import FileRecord, HistoryEvent, NewResident
from app.residents.store import (
    CpfTaken,
    FileLimit,
    FileNotFound,
    RequestReplayed,
    ResidentNotFound,
    ResidentsStore,
    VersionConflict,
)

T0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"
SELECTOR_LOOP = asyncio.SelectorEventLoop


@dataclass
class Ctx:
    store: ResidentsStore
    actor: str  # id de uma conta existente (o histórico referencia access_accounts)


Scenario = Callable[[Ctx], Awaitable[None]]


@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.residents_fakes_006 import InMemoryResidentsStore

        yield Ctx(InMemoryResidentsStore(), str(uuid.uuid4()))
        return
    from app.access.postgres import open_pool
    from app.residents.postgres import PostgresResidentsStore

    pool = open_pool(TEST_DSN, max_size=8)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE resident_history, resident_files, residents, access_audit,"
                " access_sessions, access_accounts RESTART IDENTITY CASCADE"
            )
            await conn.execute("DELETE FROM resident_visibility")
            await conn.execute(
                "INSERT INTO resident_visibility (role, item)"
                " SELECT r, i FROM unnest(%s::text[]) r, unnest(%s::text[]) i",
                (["enfermeiro", "cuidador"], sorted(DEFAULT_HIDDEN)),
            )
            cursor = await conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " created_at) VALUES ('ator.teste', 'Ator Teste', 'gestor', 'x', %s)"
                " RETURNING id",
                (T0,),
            )
            row = await cursor.fetchone()
        yield Ctx(PostgresResidentsStore(pool), str(row["id"]))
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
def event(ctx: Ctx, kind: str, resident_id: str | None, **changes) -> HistoryEvent:
    return HistoryEvent(
        type=kind,  # type: ignore[arg-type]
        at=T0,
        actor_id=ctx.actor,
        actor_name="Ator Teste",
        resident_id=resident_id,
        changes=changes,
        request_id=str(uuid.uuid4()),
    )


async def make(ctx: Ctx, name: str, cpf: str | None = None):
    data = {"name": name} | ({"cpf": cpf} if cpf else {})
    return await ctx.store.create_resident(
        NewResident(data=data, created_at=T0, actor_id=ctx.actor, actor_name="Ator Teste"),
        event(ctx, "resident_created", None, name={"before": None, "after": name}),
    )


def file(resident_id: str, category: str = "documents", at: datetime = T0) -> FileRecord:
    file_id = str(uuid.uuid4())
    return FileRecord(
        id=file_id,
        resident_id=resident_id,
        category=category,  # type: ignore[arg-type]
        name="arquivo.pdf",
        content_type="application/pdf",
        size=10,
        object_key=f"residents/{resident_id}/{file_id}",
        uploaded_at=at,
        uploaded_by_name="Ator Teste",
    )


# Casos -----------------------------------------------------------------------------------------
def test_criar_listar_e_obter(run):
    async def scenario(ctx: Ctx) -> None:
        bia = await make(ctx, "bia Reis")
        ana = await make(ctx, "Ana Lima", "52998224725")
        assert ana.version == 1 and ana.archived is False and ana.created_by_name == "Ator Teste"
        assert ana.data == {"name": "Ana Lima", "cpf": "52998224725"}
        listed = await ctx.store.list_residents(archived=False)
        assert [r.data["name"] for r in listed] == [
            "Ana Lima",
            "bia Reis",
        ]
        assert await ctx.store.list_residents(archived=True) == []
        assert (await ctx.store.get_resident(bia.id)) == bia
        assert await ctx.store.get_resident(str(uuid.uuid4())) is None
        history = await ctx.store.list_history(ana.id, before_id=None, limit=10)
        assert [h.event.type for h in history] == ["resident_created"]
        assert history[0].event.resident_id == ana.id

    run(scenario)


def test_fr035_cpf_unico_inclusive_arquivado(run):
    async def scenario(ctx: Ctx) -> None:
        ana = await make(ctx, "Ana Lima", "52998224725")
        with pytest.raises(CpfTaken) as taken:
            await make(ctx, "Outra", "52998224725")
        assert taken.value.existing.id == ana.id
        archived = await ctx.store.update_resident(
            ana.id,
            expected_version=1,
            data=ana.data,
            archived=True,
            now=T0,
            actor_name="Ator Teste",
            event=event(ctx, "resident_archived", ana.id),
        )
        assert archived.archived is True and archived.version == 2
        with pytest.raises(CpfTaken):
            await make(ctx, "Outra", "52998224725")
        dora = await make(ctx, "Dora")
        with pytest.raises(CpfTaken):
            await ctx.store.update_resident(
                dora.id,
                expected_version=1,
                data={"name": "Dora", "cpf": "52998224725"},
                archived=False,
                now=T0,
                actor_name="Ator Teste",
                event=event(ctx, "resident_updated", dora.id),
            )
        assert (await ctx.store.get_resident(dora.id)).version == 1

    run(scenario)


def test_fr036_versao_otimista(run):
    async def scenario(ctx: Ctx) -> None:
        dora = await make(ctx, "Dora")

        def update(version: int, room: str):
            return ctx.store.update_resident(
                dora.id,
                expected_version=version,
                data={"name": "Dora", "room": room},
                archived=False,
                now=T0 + timedelta(minutes=1),
                actor_name="Outro Nome",
                event=event(ctx, "resident_updated", dora.id),
            )

        updated = await update(1, "12")
        assert updated.version == 2 and updated.updated_by_name == "Outro Nome"
        with pytest.raises(VersionConflict) as conflict:
            await update(1, "15")
        assert conflict.value.current.data["room"] == "12"
        with pytest.raises(ResidentNotFound):
            await ctx.store.update_resident(
                str(uuid.uuid4()),
                expected_version=1,
                data={"name": "x"},
                archived=False,
                now=T0,
                actor_name="x",
                event=event(ctx, "resident_updated", None),
            )

    run(scenario)


def test_constitution_v_edicoes_simultaneas_uma_vence(run):
    async def scenario(ctx: Ctx) -> None:
        dora = await make(ctx, "Dora")

        async def update(room: str):
            try:
                await ctx.store.update_resident(
                    dora.id,
                    expected_version=1,
                    data={"name": "Dora", "room": room},
                    archived=False,
                    now=T0,
                    actor_name="Ator Teste",
                    event=event(ctx, "resident_updated", dora.id),
                )
                return "ok"
            except VersionConflict:
                return "conflict"

        results = await asyncio.gather(*(update(str(i)) for i in range(6)))
        assert sorted(results).count("ok") == 1
        assert (await ctx.store.get_resident(dora.id)).version == 2

    run(scenario)


def test_fr035_cpf_simultaneo_um_vence(run):
    async def scenario(ctx: Ctx) -> None:
        async def create(i: int):
            try:
                await make(ctx, f"Pessoa {i}", "52998224725")
                return "ok"
            except CpfTaken:
                return "taken"

        results = await asyncio.gather(*(create(i) for i in range(6)))
        assert results.count("ok") == 1

    run(scenario)


def test_fr037_request_id_repetido_nao_muda_nada(run):
    async def scenario(ctx: Ctx) -> None:
        dora = await make(ctx, "Dora")
        same = event(ctx, "resident_updated", dora.id)
        await ctx.store.update_resident(
            dora.id,
            expected_version=1,
            data={"name": "Dora", "room": "1"},
            archived=False,
            now=T0,
            actor_name="Ator Teste",
            event=same,
        )
        with pytest.raises(RequestReplayed) as replayed:
            await ctx.store.update_resident(
                dora.id,
                expected_version=2,
                data={"name": "Dora", "room": "2"},
                archived=False,
                now=T0,
                actor_name="Ator Teste",
                event=same,
            )
        assert replayed.value.record.event.request_id == same.request_id
        assert (await ctx.store.get_resident(dora.id)).data["room"] == "1"
        found = await ctx.store.find_request(same.request_id)
        assert found is not None and found.event.type == "resident_updated"
        assert await ctx.store.find_request(str(uuid.uuid4())) is None

    run(scenario)


def test_anexos_limite_troca_de_foto_e_remocao(run):
    async def scenario(ctx: Ctx) -> None:
        rita = await make(ctx, "Rita")
        first = file(rita.id)
        removed = await ctx.store.add_file(
            first, max_per_category=2, replace=False, event=event(ctx, "file_added", rita.id)
        )
        assert removed == []
        await ctx.store.add_file(
            file(rita.id, at=T0 + timedelta(seconds=1)),
            max_per_category=2,
            replace=False,
            event=event(ctx, "file_added", rita.id),
        )
        with pytest.raises(FileLimit):
            await ctx.store.add_file(
                file(rita.id),
                max_per_category=2,
                replace=False,
                event=event(ctx, "file_added", rita.id),
            )
        assert len(await ctx.store.list_files(rita.id)) == 2
        assert await ctx.store.get_file(rita.id, first.id) == first
        assert await ctx.store.get_file(str(uuid.uuid4()), first.id) is None

        photo = file(rita.id, "photo")
        await ctx.store.add_file(
            photo, max_per_category=20, replace=True, event=event(ctx, "file_added", rita.id)
        )
        newer = file(rita.id, "photo")
        replaced = await ctx.store.add_file(
            newer, max_per_category=20, replace=True, event=event(ctx, "file_added", rita.id)
        )
        assert [f.id for f in replaced] == [photo.id]
        photos = [f for f in await ctx.store.list_files(rita.id) if f.category == "photo"]
        assert [f.id for f in photos] == [newer.id]

        gone = await ctx.store.remove_file(rita.id, first.id, event(ctx, "file_removed", rita.id))
        assert gone.id == first.id
        with pytest.raises(FileNotFound):
            await ctx.store.remove_file(rita.id, first.id, event(ctx, "file_removed", rita.id))
        with pytest.raises(ResidentNotFound):
            await ctx.store.add_file(
                file(str(uuid.uuid4())),
                max_per_category=2,
                replace=False,
                event=event(ctx, "file_added", rita.id),
            )

    run(scenario)


def test_fr027_fr030_visibilidade_padrao_e_mudanca(run):
    async def scenario(ctx: Ctx) -> None:
        hidden = await ctx.store.get_hidden()
        assert hidden == {"enfermeiro": DEFAULT_HIDDEN, "cuidador": DEFAULT_HIDDEN}
        await ctx.store.set_visibility(
            "enfermeiro",
            "cpf",
            True,
            event(
                ctx,
                "visibility_changed",
                None,
                **{"enfermeiro.cpf": {"before": False, "after": True}},
            ),
        )
        await ctx.store.set_visibility(
            "cuidador", "medicalNotes", False, event(ctx, "visibility_changed", None)
        )
        hidden = await ctx.store.get_hidden()
        assert "cpf" not in hidden["enfermeiro"]
        assert {"cpf", "medicalNotes"} <= hidden["cuidador"]
        changes = await ctx.store.list_history(None, before_id=None, limit=10)
        assert [c.event.type for c in changes] == ["visibility_changed"] * 2
        assert changes[0].id > changes[1].id

    run(scenario)


def test_historico_paginado_do_mais_recente(run):
    async def scenario(ctx: Ctx) -> None:
        dora = await make(ctx, "Dora")
        version = 1
        for room in ("1", "2", "3"):
            await ctx.store.update_resident(
                dora.id,
                expected_version=version,
                data={"name": "Dora", "room": room},
                archived=False,
                now=T0,
                actor_name="Ator Teste",
                event=event(ctx, "resident_updated", dora.id, room={"before": None, "after": room}),
            )
            version += 1
        page = await ctx.store.list_history(dora.id, before_id=None, limit=2)
        assert [p.event.changes["room"]["after"] for p in page] == ["3", "2"]
        rest = await ctx.store.list_history(dora.id, before_id=page[-1].id, limit=10)
        assert [r.event.type for r in rest] == ["resident_updated", "resident_created"]

    run(scenario)
