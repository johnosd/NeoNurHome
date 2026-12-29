"""020 (US2): prontuário no PostgreSQL (T020). O número vem do contador transacional da `0010`
(R-014): sem repetição nem lacuna, mesmo com criações simultâneas ou recusadas."""

import asyncio
from collections.abc import Callable

import pytest

from app.residents.store import CpfTaken
from tests import test_residents_store_conformance as base

pytestmark = pytest.mark.filterwarnings("ignore::DeprecationWarning")


def run_postgres(scenario: Callable) -> None:
    if not base.TEST_DSN:
        pytest.skip(base.NO_DB_REASON)
    from app.db.migrate import migrate

    migrate(base.TEST_DSN)

    async def main() -> None:
        async with base.open_store("postgres") as ctx:
            async with ctx.store._pool.connection() as conn:
                await conn.execute("UPDATE resident_record_counter SET last = 0")
            await scenario(ctx)

    asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)


def test_criacoes_simultaneas_sem_repeticao_nem_lacuna():
    async def scenario(ctx) -> None:
        made = await asyncio.gather(*(base.make(ctx, f"Residente {i}") for i in range(20)))
        assert sorted(r.record_number for r in made) == list(range(1, 21))

    run_postgres(scenario)


def test_cpf_repetido_nao_consome_numero_e_arquivar_mantem():
    async def scenario(ctx) -> None:
        first = await base.make(ctx, "Ana", "52998224725")
        with pytest.raises(CpfTaken):
            await base.make(ctx, "Outra", "52998224725")
        second = await base.make(ctx, "Bia")
        assert (first.record_number, second.record_number) == (1, 2)
        archived = await ctx.store.update_resident(
            first.id,
            expected_version=1,
            data=first.data,
            archived=True,
            event=base.event(ctx, "resident_archived", first.id),
            now=base.T0,
            actor_name="Ator Teste",
        )
        assert archived.record_number == 1

    run_postgres(scenario)
