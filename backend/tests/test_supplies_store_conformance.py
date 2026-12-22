"""Conformidade do SupplyStore (018, T009): os MESMOS casos no fake travado e no PostgreSQL.

O fake (`tests/contracts/supplies_fakes_018.py`) é a especificação executável de
`app/supplies/store.py`; divergência do PostgreSQL é defeito do `PostgresSupplyStore`. Os casos de
PostgreSQL exigem `TEST_DATABASE_URL`; sem ela são IGNORADOS com motivo explícito, o que não conta
como aprovação.
"""

import asyncio
import os
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from app.supplies.models import ItemSnapshot, ItemState, NewItem, NewUse, SupplyEvent
from app.supplies.store import (
    ItemConflict,
    ItemInUse,
    ItemNameTaken,
    RequestReplayed,
    UseChanged,
)

T0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"


@dataclass
class Ctx:
    store: Any
    actor: str
    resident: str
    other_resident: str
    kind: str


Scenario = Callable[[Ctx], Awaitable[None]]


def event(ctx: Ctx, kind: str, rid: str | None = None, **extra: Any) -> SupplyEvent:
    return SupplyEvent(
        type=kind,  # type: ignore[arg-type]
        at=T0,
        actor_id=ctx.actor,
        actor_name="Enfermeira",
        item_id=None,
        item_name="Fralda M",
        request_id=rid if rid is not None else str(uuid.uuid4()),
        **extra,
    )


def item_state(**changes: Any) -> ItemState:
    return replace(ItemState("Fralda M", "Fraldas", "unidade", 240), **changes)


def new_use(ctx: Ctx, item_id: str, **changes: Any) -> NewUse:
    base = NewUse(
        resident_id=ctx.resident,
        item_id=item_id,
        snapshot=ItemSnapshot("Fralda M", "Fraldas", "unidade"),
        quantity=1,
        unit_price_cents=240,
        used_at=T0,
        recorded_at=T0,
        actor_id=ctx.actor,
        actor_name="Enfermeira",
        request_id=str(uuid.uuid4()),
    )
    return replace(base, **changes)


@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.supplies_fakes_018 import InMemorySupplyStore

        yield Ctx(
            InMemorySupplyStore(), str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4()), kind
        )
        return
    from app.access.postgres import open_pool
    from app.supplies.postgres import PostgresSupplyStore

    pool = open_pool(TEST_DSN, max_size=4)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE supply_events, supply_uses, supply_item_changes, supply_items,"
                " resident_history, resident_files, residents, access_audit, access_sessions,"
                " access_accounts RESTART IDENTITY CASCADE"
            )
            cursor = await conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " created_at) VALUES ('enf', 'Enf', 'enfermeiro', 'x', %s) RETURNING id",
                (T0,),
            )
            actor = str((await cursor.fetchone())["id"])
            residents = []
            for _ in range(2):
                resident = str(uuid.uuid4())
                await conn.execute(
                    "INSERT INTO residents (id, version, data, created_at, created_by_name,"
                    " updated_at, updated_by_name) VALUES (%s, 1, '{\"name\": \"R\"}', %s, 'X',"
                    " %s, 'X')",
                    (resident, T0, T0),
                )
                residents.append(resident)
        yield Ctx(PostgresSupplyStore(pool), actor, residents[0], residents[1], kind)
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


async def create(ctx: Ctx, name: str = "Fralda M", **changes: Any):
    state = item_state(name=name, **changes)
    key = name.casefold()
    return await ctx.store.create_item(
        NewItem(state, key), at=T0, actor_name="Enf", event=event(ctx, "supply_item_created")
    )


def test_material_nome_unico_reenvio_conflito_e_historico(run):
    async def scenario(ctx: Ctx) -> None:
        rid = str(uuid.uuid4())
        item = await ctx.store.create_item(
            NewItem(item_state(), "fralda m"),
            at=T0,
            actor_name="Enf",
            event=event(ctx, "supply_item_created", rid),
        )
        assert item.version == 1 and not item.deleted
        assert (await ctx.store.find_request(rid)).item_id == item.id
        with pytest.raises(RequestReplayed):
            await ctx.store.create_item(
                NewItem(item_state(name="Outra"), "outra"),
                at=T0,
                actor_name="Enf",
                event=event(ctx, "supply_item_created", rid),
            )
        with pytest.raises(ItemNameTaken):
            await create(ctx, "Fralda M")
        updated = await ctx.store.update_item(
            item.id,
            expected_version=1,
            state=item_state(price_cents=260),
            name_key="fralda m",
            at=T0,
            actor_name="Enf",
            event=event(ctx, "supply_item_updated"),
            before={"priceCents": 240},
            after={"priceCents": 260},
        )
        assert updated.version == 2 and updated.state.price_cents == 260
        with pytest.raises(ItemConflict):
            await ctx.store.update_item(
                item.id,
                expected_version=1,
                state=item_state(price_cents=300),
                name_key="fralda m",
                at=T0,
                actor_name="Enf",
                event=event(ctx, "supply_item_updated"),
                before={},
                after={"priceCents": 300},
            )
        [change] = await ctx.store.item_changes(item.id)
        assert change.after == {"priceCents": 260} and change.before == {"priceCents": 240}
        assert [i.id for i in await ctx.store.list_items()] == [item.id]

    run(scenario)


def test_exclusao_logica_so_sem_uso(run):
    async def scenario(ctx: Ctx) -> None:
        used = await create(ctx, "Fralda M")
        loose = await create(ctx, "Luva")
        await ctx.store.add_use(new_use(ctx, used.id), event=event(ctx, "supply_used"))
        with pytest.raises(ItemInUse):
            await ctx.store.delete_item(
                used.id,
                expected_version=1,
                at=T0,
                actor_name="Enf",
                event=event(ctx, "supply_item_deleted"),
            )
        gone = await ctx.store.delete_item(
            loose.id,
            expected_version=1,
            at=T0,
            actor_name="Enf",
            event=event(ctx, "supply_item_deleted"),
        )
        assert gone.deleted
        assert await ctx.store.get_item(loose.id) is None
        assert [i.id for i in await ctx.store.list_items()] == [used.id]
        again = await create(ctx, "Luva")  # o nome volta a ficar livre
        assert again.id != loose.id

    run(scenario)


def test_uso_so_de_anexar_vigente_anulado_e_ultima_troca(run):
    async def scenario(ctx: Ctx) -> None:
        item = await create(ctx)
        rid = str(uuid.uuid4())
        first = await ctx.store.add_use(
            new_use(ctx, item.id, request_id=rid), event=event(ctx, "supply_used", rid)
        )
        assert (await ctx.store.find_use(rid)).id == first.id
        with pytest.raises(RequestReplayed):
            await ctx.store.add_use(
                new_use(ctx, item.id, request_id=rid), event=event(ctx, "supply_used", rid)
            )
        rid2 = str(uuid.uuid4())
        second = await ctx.store.replace_use(
            first.id,
            new_use(ctx, item.id, quantity=2, request_id=rid2),
            event=event(ctx, "supply_use_corrected", rid2),
        )
        assert second.replaces_id == first.id
        assert (await ctx.store.get_use(first.id)).replaced_by_id == second.id
        with pytest.raises(UseChanged):
            await ctx.store.replace_use(
                first.id, new_use(ctx, item.id), event=event(ctx, "supply_use_corrected")
            )
        later = await ctx.store.add_use(
            new_use(ctx, item.id, used_at=T0 + timedelta(hours=2)), event=event(ctx, "supply_used")
        )
        rid3 = str(uuid.uuid4())
        voided = await ctx.store.replace_use(
            later.id,
            new_use(
                ctx,
                item.id,
                used_at=later.used_at,
                voided=True,
                void_reason="Engano",
                request_id=rid3,
            ),
            event=event(ctx, "supply_use_voided", rid3, detail="Engano"),
        )
        assert voided.voided and voided.void_reason == "Engano"
        window = await ctx.store.current_uses(
            since=T0 - timedelta(days=1), until=T0 + timedelta(days=1)
        )
        assert [u.id for u in window] == [second.id, voided.id]  # vigentes, com a anulada
        assert (await ctx.store.last_use(ctx.resident)).id == second.id  # anulada não conta
        assert await ctx.store.last_use(ctx.other_resident) is None
        mine = await ctx.store.current_uses(
            since=T0 - timedelta(days=1),
            until=T0 + timedelta(days=1),
            resident_id=ctx.other_resident,
        )
        assert mine == []

    run(scenario)
