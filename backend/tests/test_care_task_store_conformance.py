"""Conformidade do TaskStore (012): os MESMOS casos no fake travado e no PostgreSQL.

O fake (`tests/contracts/task_fakes_012.py`) é a especificação executável de
`app/care/task_store.py`; divergência do PostgreSQL é defeito do `PostgresTaskStore`. Os casos de
PostgreSQL exigem `TEST_DATABASE_URL`; sem ela são IGNORADOS com motivo explícito, o que não conta
como aprovação.
"""

import asyncio
import os
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

import pytest

from app.care.assignment_models import AssignmentState, NewAssignment, Schedule
from app.care.definitions import parse_definition
from app.care.models import CareEvent, NewTemplate
from app.care.routine import house_instant
from app.care.store import RequestReplayed
from app.care.task_models import NewTask
from app.care.task_store import NotHolder, TaskClosed, TaskConflict, TaskStore, TaskTaken

T0 = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)  # quarta 09:00 em São Paulo
DAY = date(2026, 12, 9)
TTL = timedelta(minutes=15)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"


@dataclass
class Ctx:
    store: TaskStore
    actors: list[str]  # contas existentes
    resident: str
    assignments: list[str]  # associações existentes do residente
    template: str
    kind: str
    events: Callable[[], Awaitable[list[tuple[str, str | None]]]]  # (tipo, task_id)


Scenario = Callable[[Ctx], Awaitable[None]]


def _template(name: str) -> NewTemplate:
    definition = parse_definition(
        {"name": name, "fields": [{"key": "a", "label": "Valor", "type": "text"}]}
    )
    return NewTemplate(definition, False, T0, "Ator Teste")


def _catalog_event(actor: str | None, name: str) -> CareEvent:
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


def _state() -> AssignmentState:
    return AssignmentState(
        template_version=1,
        starts_on=DAY,
        ends_on=None,
        ended_at=None,
        notes=None,
        paused_on=None,
        resume_on=None,
        schedules=(Schedule("daily", (time(7), time(14))),),
    )


@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.care_fakes_010 import InMemoryCareStore
        from tests.contracts.task_fakes_012 import InMemoryTaskStore

        care: Any = InMemoryCareStore()
        template = await care.create_template(_template("Glicemia"), _catalog_event(None, "G"))

        async def events() -> list[tuple[str, str | None]]:
            return [(r.event.type, r.event.task_id) for r in care.events if r.event.task_id]

        yield Ctx(
            InMemoryTaskStore(care),
            [str(uuid.uuid4()), str(uuid.uuid4())],
            str(uuid.uuid4()),
            [str(uuid.uuid4()), str(uuid.uuid4())],
            template.id,
            kind,
            events,
        )
        return
    from app.access.postgres import open_pool
    from app.care.assignment_postgres import PostgresAssignmentStore
    from app.care.postgres import PostgresCareStore
    from app.care.task_postgres import PostgresTaskStore

    pool = open_pool(TEST_DSN, max_size=8)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE care_task_corrections, care_tasks, care_task_days,"
                " care_routine_not_generated, care_routine_pauses, care_assignments,"
                " care_events, care_template_versions, care_templates, care_catalog_seed,"
                " care_variables, care_variables_seed,"
                " resident_history, resident_files, residents, access_audit, access_sessions,"
                " access_accounts RESTART IDENTITY CASCADE"
            )
            actors = []
            for name in ("ana", "bruno"):
                cursor = await conn.execute(
                    "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                    " created_at) VALUES (%s, %s, 'cuidador', 'x', %s) RETURNING id",
                    (name, name.title(), T0),
                )
                actors.append(str((await cursor.fetchone())["id"]))
            resident = str(uuid.uuid4())
            await conn.execute(
                "INSERT INTO residents (id, version, data, created_at, created_by_name,"
                " updated_at, updated_by_name) VALUES (%s, 1, '{\"name\": \"R\"}', %s, 'X',"
                " %s, 'X')",
                (resident, T0, T0),
            )
        care = PostgresCareStore(pool)
        template = await care.create_template(_template("Glicemia"), _catalog_event(actors[0], "G"))
        other = await care.create_template(_template("Curativo"), _catalog_event(actors[0], "C"))
        assignments_store = PostgresAssignmentStore(pool)
        assignments = []
        for template_id in (template.id, other.id):
            record = await assignments_store.create(
                NewAssignment(resident, template_id, _state(), T0, "Ator"),
                CareEvent(
                    type="assignment_created",
                    at=T0,
                    actor_id=actors[0],
                    actor_name="Ator",
                    template_id=template_id,
                    template_name="G",
                    version=1,
                    request_id=str(uuid.uuid4()),
                    resident_id=resident,
                ),
            )
            assignments.append(record.id)

        async def events() -> list[tuple[str, str | None]]:
            async with pool.connection() as conn:
                cursor = await conn.execute(
                    "SELECT type, task_id FROM care_events WHERE task_id IS NOT NULL ORDER BY id"
                )
                return [(r["type"], str(r["task_id"])) for r in await cursor.fetchall()]

        yield Ctx(PostgresTaskStore(pool), actors, resident, assignments, template.id, kind, events)
    finally:
        await pool.close()


@pytest.fixture(scope="session")
def migrated_test_database() -> None:
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)
    from app.db.migrate import migrate

    migrate(TEST_DSN)


def _runner(kind: str) -> Callable[[Scenario], None]:
    def runner(scenario: Scenario) -> None:
        async def main() -> None:
            async with open_store(kind) as ctx:
                await scenario(ctx)

        asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)

    return runner


@pytest.fixture(params=["memory", "postgres"])
def run(request: pytest.FixtureRequest) -> Callable[[Scenario], None]:
    kind: str = request.param
    if kind == "postgres":
        request.getfixturevalue("migrated_test_database")
    return _runner(kind)


# Apoio -----------------------------------------------------------------------------------------
def new(ctx: Ctx, moment: time, *, index: int = 0, version: int = 1, day: date = DAY) -> NewTask:
    return NewTask(
        resident_id=ctx.resident,
        assignment_id=ctx.assignments[index],
        template_id=ctx.template,
        template_version=version,
        day=day,
        time=moment,
        scheduled_at=house_instant(day, moment),
    )


def event(ctx: Ctx, kind: str, rid: str | None = None, actor: int = 0) -> CareEvent:
    return CareEvent(
        type=kind,  # type: ignore[arg-type]
        at=T0,
        actor_id=ctx.actors[actor],
        actor_name=f"Ator {actor}",
        template_id=ctx.template,
        template_name="Glicemia",
        version=1,
        request_id=rid,
    )


async def seeded(ctx: Ctx) -> list:
    await ctx.store.materialize(DAY, [new(ctx, time(7)), new(ctx, time(14))], at=T0)
    return await ctx.store.list_day(DAY)


async def claim(ctx: Ctx, task_id: str, actor: int, at: datetime):
    return await ctx.store.claim(
        task_id,
        actor_id=ctx.actors[actor],
        actor_name=f"Ator {actor}",
        now=at,
        ttl=TTL,
        event=event(ctx, "task_started", actor=actor),
    )


# Casos -----------------------------------------------------------------------------------------
def test_geracao_idempotente_e_marca_do_dia(run):
    async def scenario(ctx: Ctx) -> None:
        assert await ctx.store.last_materialized() is None
        first = await seeded(ctx)
        again = [new(ctx, time(7)), new(ctx, time(14)), new(ctx, time(20))]
        await ctx.store.materialize(DAY, again, at=T0)  # 07:00 e 14:00 já existem
        listed = await ctx.store.list_day(DAY)
        assert [t.time for t in listed] == [time(7), time(14), time(20)]
        assert [t.id for t in listed[:2]] == [t.id for t in first]
        assert all(t.status == "pending" and t.version == 1 and t.lock is None for t in listed)
        await ctx.store.materialize(DAY + timedelta(days=1), [], at=T0)
        assert await ctx.store.last_materialized() == DAY + timedelta(days=1)
        assert await ctx.store.list_day(DAY + timedelta(days=1)) == []

    run(scenario)


def test_reconciliacao_so_pendentes_futuras_sem_reserva(run):
    async def scenario(ctx: Ctx) -> None:
        tasks = [new(ctx, t) for t in (time(8), time(10), time(14), time(20))]
        await ctx.store.materialize(DAY, tasks, at=T0)
        by = {t.time: t for t in await ctx.store.list_day(DAY)}
        held = await claim(ctx, by[time(20)].id, 0, T0)
        now = house_instant(DAY, time(9))
        desired = [new(ctx, time(14), version=2), new(ctx, time(15), version=2)]
        await ctx.store.reconcile(ctx.assignments[0], after=now, now=now, ttl=TTL, desired=desired)
        by = {t.time: t for t in await ctx.store.list_day(DAY)}
        assert by[time(8)].status == "pending"  # passado: intocado
        assert by[time(10)].status == "cancelled"
        assert (by[time(14)].status, by[time(14)].template_version) == ("pending", 2)
        assert (by[time(15)].status, by[time(15)].template_version) == ("pending", 2)
        assert by[time(20)].lock is not None and by[time(20)].version == held.version  # reservada
        # Volta a desejar as 10:00: a MESMA tarefa revive.
        old_id = by[time(10)].id
        await ctx.store.reconcile(
            ctx.assignments[0],
            after=now,
            now=now,
            ttl=TTL,
            desired=[*desired, new(ctx, time(10), version=2)],
        )
        by = {t.time: t for t in await ctx.store.list_day(DAY)}
        assert (by[time(10)].id, by[time(10)].status) == (old_id, "pending")
        assert len(await ctx.store.list_day(DAY)) == 5
        # Outra associação nunca é tocada.
        await ctx.store.materialize(DAY, [new(ctx, time(16), index=1)], at=T0)
        await ctx.store.reconcile(ctx.assignments[0], after=now, now=now, ttl=TTL, desired=[])
        other = [t for t in await ctx.store.list_day(DAY) if t.assignment_id == ctx.assignments[1]]
        assert [t.status for t in other] == ["pending"]

    run(scenario)


def test_reserva_renova_expira_e_recusa_outro(run):
    async def scenario(ctx: Ctx) -> None:
        task = (await seeded(ctx))[1]
        first = await claim(ctx, task.id, 0, T0)
        assert first.lock is not None and first.lock.holder_id == ctx.actors[0]
        renewed = await claim(ctx, task.id, 0, T0 + timedelta(minutes=10))
        assert renewed.lock is not None
        assert renewed.lock.started_at == T0 and renewed.lock.seen_at == T0 + timedelta(minutes=10)
        with pytest.raises(TaskTaken) as taken:
            await claim(ctx, task.id, 1, T0 + timedelta(minutes=24))
        assert taken.value.current.lock.holder_id == ctx.actors[0]
        took = await claim(ctx, task.id, 1, T0 + timedelta(minutes=25))  # 15 min sem atividade
        assert took.lock.holder_id == ctx.actors[1]
        assert [kind for kind, _ in await ctx.events()] == ["task_started", "task_started"]

    run(scenario)


def test_liberar_so_a_propria_e_sem_reserva_nada_muda(run):
    async def scenario(ctx: Ctx) -> None:
        task = (await seeded(ctx))[1]
        same = await ctx.store.release(
            task.id, holder_id=None, now=T0, ttl=TTL, event=event(ctx, "task_released")
        )
        assert same.version == task.version and await ctx.events() == []
        await claim(ctx, task.id, 0, T0)
        with pytest.raises(NotHolder):
            await ctx.store.release(
                task.id, holder_id=ctx.actors[1], now=T0, ttl=TTL, event=event(ctx, "task_released")
            )
        freed = await ctx.store.release(
            task.id, holder_id=None, now=T0, ttl=TTL, event=event(ctx, "task_released", actor=1)
        )
        assert freed.lock is None and freed.status == "pending"
        assert [kind for kind, _ in await ctx.events()] == ["task_started", "task_released"]

    run(scenario)


def test_concluir_com_reserva_expirada_de_outro_e_fechada_depois(run):
    async def scenario(ctx: Ctx) -> None:
        task = (await seeded(ctx))[1]
        await claim(ctx, task.id, 1, T0)
        later = T0 + timedelta(minutes=16)
        rid = str(uuid.uuid4())
        done = await ctx.store.complete(
            task.id,
            actor_id=ctx.actors[0],
            actor_name="Ana",
            now=later,
            ttl=TTL,
            values={"a": "x"},
            alerts={"a": "high"},
            event=event(ctx, "task_completed", rid),
        )
        assert (done.status, done.lock, done.done_by_id) == ("completed", None, ctx.actors[0])
        assert (done.values, done.alerts, done.done_at) == ({"a": "x"}, {"a": "high"}, later)
        with pytest.raises(RequestReplayed):
            await ctx.store.complete(
                task.id,
                actor_id=ctx.actors[0],
                actor_name="Ana",
                now=later,
                ttl=TTL,
                values={"a": "x"},
                alerts={},
                event=event(ctx, "task_completed", rid),
            )
        with pytest.raises(TaskClosed):
            await claim(ctx, task.id, 0, later)
        with pytest.raises(TaskClosed):
            await ctx.store.skip(
                task.id,
                actor_id=ctx.actors[0],
                actor_name="Ana",
                now=later,
                ttl=TTL,
                reason="refused",
                note=None,
                event=event(ctx, "task_skipped", str(uuid.uuid4())),
            )

    run(scenario)


def test_nao_realizado_desfazer_e_conflito(run):
    async def scenario(ctx: Ctx) -> None:
        task = (await seeded(ctx))[1]
        await claim(ctx, task.id, 1, T0)
        with pytest.raises(TaskTaken):
            await ctx.store.skip(
                task.id,
                actor_id=ctx.actors[0],
                actor_name="Ana",
                now=T0,
                ttl=TTL,
                reason="refused",
                note=None,
                event=event(ctx, "task_skipped", str(uuid.uuid4())),
            )
        skipped = await ctx.store.skip(
            task.id,
            actor_id=ctx.actors[1],
            actor_name="Bruno",
            now=T0,
            ttl=TTL,
            reason="other",
            note="Visita",
            event=event(ctx, "task_skipped", str(uuid.uuid4()), actor=1),
        )
        assert (skipped.status, skipped.skip_reason, skipped.skip_note) == (
            "skipped",
            "other",
            "Visita",
        )
        assert skipped.lock is None
        with pytest.raises(TaskConflict):
            await ctx.store.undo_skip(
                task.id,
                expected_version=skipped.version - 1,
                now=T0,
                event=event(ctx, "task_skip_undone", str(uuid.uuid4())),
            )
        back = await ctx.store.undo_skip(
            task.id,
            expected_version=skipped.version,
            now=T0,
            event=event(ctx, "task_skip_undone", str(uuid.uuid4())),
        )
        assert (back.status, back.done_by_id, back.skip_reason, back.skip_note) == (
            "pending",
            None,
            None,
            None,
        )
        with pytest.raises(TaskClosed):
            await ctx.store.undo_skip(
                task.id,
                expected_version=back.version,
                now=T0,
                event=event(ctx, "task_skip_undone", str(uuid.uuid4())),
            )

    run(scenario)


def test_correcao_com_historico_e_versao(run):
    async def scenario(ctx: Ctx) -> None:
        task = (await seeded(ctx))[1]
        done = await ctx.store.complete(
            task.id,
            actor_id=ctx.actors[0],
            actor_name="Ana",
            now=T0,
            ttl=TTL,
            values={"a": "38.2"},
            alerts={"a": "high"},
            event=event(ctx, "task_completed", str(uuid.uuid4())),
        )
        later = T0 + timedelta(hours=1)
        fixed = await ctx.store.correct(
            task.id,
            expected_version=done.version,
            actor_id=ctx.actors[1],
            actor_name="Bruno",
            now=later,
            values={"a": "36.2"},
            alerts={},
            event=event(ctx, "task_corrected", str(uuid.uuid4()), actor=1),
        )
        assert (fixed.values, fixed.alerts, fixed.done_by_id) == ({"a": "36.2"}, {}, ctx.actors[0])
        history = await ctx.store.corrections(task.id)
        assert [(c.actor_name, c.before, c.after, c.at) for c in history] == [
            ("Bruno", {"a": "38.2"}, {"a": "36.2"}, later)
        ]
        with pytest.raises(TaskConflict):
            await ctx.store.correct(
                task.id,
                expected_version=done.version,
                actor_id=ctx.actors[0],
                actor_name="Ana",
                now=later,
                values={"a": "1"},
                alerts={},
                event=event(ctx, "task_corrected", str(uuid.uuid4())),
            )
        assert len(await ctx.store.corrections(task.id)) == 1

    run(scenario)


def test_registros_do_residente_com_cursor(run):
    async def scenario(ctx: Ctx) -> None:
        tasks = [new(ctx, t) for t in (time(6), time(7), time(8))]
        await ctx.store.materialize(DAY, tasks, at=T0)
        listed = await ctx.store.list_day(DAY)
        for minutes, task in zip((1, 3, 2), listed, strict=True):
            await ctx.store.complete(
                task.id,
                actor_id=ctx.actors[0],
                actor_name="Ana",
                now=T0 + timedelta(minutes=minutes),
                ttl=TTL,
                values={"a": "x"},
                alerts={},
                event=event(ctx, "task_completed", str(uuid.uuid4())),
            )
        page = await ctx.store.records_for_resident(ctx.resident, before=None, limit=2)
        assert [t.time for t in page] == [time(7), time(8)]  # 09:03 e 09:02
        last = page[-1]
        rest = await ctx.store.records_for_resident(
            ctx.resident, before=(last.done_at, last.id), limit=2
        )
        assert [t.time for t in rest] == [time(6)]

    run(scenario)


@pytest.mark.usefixtures("migrated_test_database")
def test_postgres_duas_reservas_simultaneas_so_uma_vence():
    """SC-002: a reserva é atômica no banco (SELECT … FOR UPDATE)."""

    async def scenario(ctx: Ctx) -> None:
        task = (await seeded(ctx))[1]
        results = await asyncio.gather(
            *(claim(ctx, task.id, i % 2, T0) for i in range(6)), return_exceptions=True
        )
        winners = {r.lock.holder_id for r in results if not isinstance(r, BaseException)}
        assert len(winners) == 1
        assert all(isinstance(r, TaskTaken) for r in results if isinstance(r, BaseException))
        assert [kind for kind, _ in await ctx.events()] == ["task_started"]

    _runner("postgres")(scenario)
