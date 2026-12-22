"""018, T029: eventos dos materiais em Logs (origem `supplies`, rank 3) no PostgreSQL (R-005).

O fake travado de Logs (009) não conhece a origem nova, então a leitura é conferida no banco
real. Sem `TEST_DATABASE_URL` o arquivo é IGNORADO com motivo explícito (não conta como aprovação).
A parte da rota (módulo desligado esconde a origem) roda sempre, com um store de Logs falso.
"""

import asyncio
import uuid
from dataclasses import replace

import pytest

from app.logs.service import LogsService
from app.logs.store import LogEntry, LogQuery
from app.supplies.models import NewItem
from tests.test_supplies_store_conformance import (  # noqa: F401 - a fixture vem junto
    T0,
    Ctx,
    event,
    item_state,
    migrated_test_database,
    new_use,
    open_store,
)


def _run(scenario) -> None:
    async def main() -> None:
        async with open_store("postgres") as ctx:
            await scenario(ctx)

    asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)


@pytest.fixture
def postgres(migrated_test_database):  # noqa: F811 - só exige o banco migrado
    return _run


def test_eventos_dos_materiais_em_logs_com_residente_filtro_e_ordem(postgres):
    async def scenario(ctx: Ctx) -> None:
        from app.logs.postgres import PostgresLogsStore

        item = await ctx.store.create_item(
            NewItem(item_state(), "fralda m"),
            at=T0,
            actor_name="Enf",
            event=replace(event(ctx, "supply_item_created"), at=T0),
        )
        first = await ctx.store.add_use(
            new_use(ctx, item.id),
            event=replace(event(ctx, "supply_used"), item_id=item.id, resident_id=ctx.resident),
        )
        await ctx.store.replace_use(
            first.id,
            replace(
                new_use(ctx, item.id),
                replaces_id=first.id,
                voided=True,
                void_reason="lançado em duplicidade",
            ),
            event=replace(
                event(ctx, "supply_use_voided"),
                item_id=item.id,
                resident_id=ctx.resident,
                detail="lançado em duplicidade",
            ),
        )
        logs = PostgresLogsStore(ctx.store._pool)
        found = await logs.list_logs(LogQuery(kind="supplies"))
        assert {entry.source for entry in found} == {"supplies"}
        assert sorted(entry.type for entry in found) == [
            "supply_item_created",
            "supply_use_voided",
            "supply_used",
        ]
        voided = next(entry for entry in found if entry.type == "supply_use_voided")
        assert voided.detail == {"reason": "lançado em duplicidade"}
        assert voided.supply == {"itemId": item.id, "name": "Fralda M"}
        assert voided.resident_id == ctx.resident and voided.resident_name == "R"
        assert voided.cursor.rank == 3

        # Filtro por residente: o cadastro do material (sem residente) sai.
        mine = await logs.list_logs(LogQuery(resident_id=ctx.resident))
        assert sorted(e.type for e in mine if e.source == "supplies") == [
            "supply_use_voided",
            "supply_used",
        ]
        assert await logs.list_logs(LogQuery(resident_id=ctx.other_resident)) == []
        # Módulo desligado: nenhuma linha da origem, nem pedindo o tipo.
        assert not [
            e
            for e in await logs.list_logs(LogQuery(include_supplies=False))
            if e.source == "supplies"
        ]
        assert await logs.list_logs(LogQuery(kind="supplies", include_supplies=False)) == []
        # Os outros tipos não trazem materiais.
        assert not [
            e for e in await logs.list_logs(LogQuery(kind="care")) if e.source == "supplies"
        ]

    postgres(scenario)


class _FakeLogs:
    def __init__(self) -> None:
        self.queries: list[LogQuery] = []

    async def list_logs(self, query: LogQuery) -> list[LogEntry]:
        self.queries.append(query)
        if not query.include_supplies:
            return []
        return [
            LogEntry(
                source="supplies",
                id=7,
                at=T0,
                type="supply_use_voided",
                actor_id=str(uuid.uuid4()),
                actor_name="Enfermeira",
                actor_username=None,
                target_username=None,
                resident_id="r1",
                resident_name="Maria",
                detail={"reason": "duplicado"},
                supply={"itemId": "i1", "name": "Fralda M"},
            )
        ]


def test_vista_do_evento_e_modulo_desligado():
    store = _FakeLogs()
    service = LogsService(store, residents_enabled=True, supplies_enabled=True)
    on = asyncio.run(service.list(LogQuery()))
    assert on["events"] == [
        {
            "id": "s-7",
            "at": T0.isoformat(),
            "kind": "supplies",
            "type": "supply_use_voided",
            "actor": {"name": "Enfermeira", "username": None},
            "target": None,
            "resident": {"id": "r1", "name": "Maria"},
            "detail": {"reason": "duplicado"},
            "changes": {},
            "template": None,
            "task": None,
            "supply": {"itemId": "i1", "name": "Fralda M"},
        }
    ]
    off = asyncio.run(LogsService(store, residents_enabled=True).list(LogQuery()))
    assert off["events"] == []
    assert store.queries[-1].include_supplies is False
