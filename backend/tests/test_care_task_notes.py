"""Observação por horário (013): conformidade do store (fake travado × PostgreSQL) e rotas.

O fake `tests/contracts/task_note_fakes_013.py` é a especificação de `set_note`, `note_changes` e
da fotografia da orientação (`guidance_*`). Os casos de PostgreSQL exigem `TEST_DATABASE_URL`;
sem ela são IGNORADOS com motivo explícito, o que não conta como aprovação.
"""

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import time, timedelta
from typing import Any

import pytest

from app.care.assignment_models import AssignmentState, NewAssignment, Schedule
from app.care.models import CareEvent
from app.care.routine import house_instant
from app.care.store import RequestReplayed
from app.care.task_models import NewTask
from app.care.task_store import TaskClosed, TaskConflict
from tests.test_care_task_store_conformance import (
    DAY,
    NO_DB_REASON,
    T0,
    TEST_DSN,
    TTL,
    _catalog_event,
    _template,
)


@dataclass
class Ctx:
    store: Any
    assignments: Any
    actors: list[str]
    resident: str
    template: str
    with_notes: str  # associação com a observação "Aferir sentado."
    without_notes: str  # associação sem observação
    events: Callable[[], Awaitable[list[tuple[str, str | None]]]]


Scenario = Callable[[Ctx], Awaitable[None]]


def _state(notes: str | None) -> AssignmentState:
    return AssignmentState(
        template_version=1,
        starts_on=DAY,
        ends_on=None,
        ended_at=None,
        notes=notes,
        paused_on=None,
        resume_on=None,
        schedules=(Schedule("daily", (time(10), time(20))),),
    )


def _assignment_event(actor: str | None, resident: str, template_id: str) -> CareEvent:
    return CareEvent(
        type="assignment_created",
        at=T0,
        actor_id=actor,
        actor_name="Ator",
        template_id=template_id,
        template_name="G",
        version=1,
        request_id=str(uuid.uuid4()),
        resident_id=resident,
    )


async def _assign(store, actor, resident, template_id, notes) -> str:
    record = await store.create(
        NewAssignment(resident, template_id, _state(notes), T0, "Ator"),
        _assignment_event(actor, resident, template_id),
    )
    return record.id


@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
        from tests.contracts.care_fakes_010 import InMemoryCareStore
        from tests.contracts.task_note_fakes_013 import InMemoryNoteTaskStore

        care: Any = InMemoryCareStore()
        template = await care.create_template(_template("Glicemia"), _catalog_event(None, "G"))
        other = await care.create_template(_template("Curativo"), _catalog_event(None, "C"))
        assignments = InMemoryAssignmentStore(care)
        resident = str(uuid.uuid4())
        actors = [str(uuid.uuid4()), str(uuid.uuid4())]
        with_notes = await _assign(assignments, None, resident, template.id, "Aferir sentado.")
        without = await _assign(assignments, None, resident, other.id, None)

        async def events() -> list[tuple[str, str | None]]:
            return [(r.event.type, r.event.task_id) for r in care.events if r.event.task_id]

        yield Ctx(
            InMemoryNoteTaskStore(care, assignments),
            assignments,
            actors,
            resident,
            template.id,
            with_notes,
            without,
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
                "TRUNCATE care_task_notes, care_task_corrections, care_tasks, care_task_days,"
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
                    " created_at) VALUES (%s, %s, 'enfermeiro', 'x', %s) RETURNING id",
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
        assignments = PostgresAssignmentStore(pool)
        with_notes = await _assign(assignments, actors[0], resident, template.id, "Aferir sentado.")
        without = await _assign(assignments, actors[0], resident, other.id, None)

        async def events() -> list[tuple[str, str | None]]:
            async with pool.connection() as conn:
                cursor = await conn.execute(
                    "SELECT type, task_id FROM care_events WHERE task_id IS NOT NULL ORDER BY id"
                )
                return [(r["type"], str(r["task_id"])) for r in await cursor.fetchall()]

        yield Ctx(
            PostgresTaskStore(pool),
            assignments,
            actors,
            resident,
            template.id,
            with_notes,
            without,
            events,
        )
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
async def task_of(ctx: Ctx, assignment_id: str, moment: time = time(20)) -> str:
    template = ctx.template
    await ctx.store.materialize(
        DAY,
        [
            NewTask(
                resident_id=ctx.resident,
                assignment_id=assignment_id,
                template_id=template,
                template_version=1,
                day=DAY,
                time=moment,
                scheduled_at=house_instant(DAY, moment),
            )
        ],
        at=T0,
    )
    found = [
        t
        for t in await ctx.store.list_day(DAY)
        if t.assignment_id == assignment_id and t.time == moment
    ]
    return found[0].id


def ev(ctx: Ctx, kind: str, rid: str | None = None, actor: int = 0) -> CareEvent:
    return CareEvent(
        type=kind,  # type: ignore[arg-type]
        at=T0,
        actor_id=ctx.actors[actor],
        actor_name=f"Ator {actor}",
        template_id=ctx.template,
        template_name="Glicemia",
        version=1,
        request_id=rid or str(uuid.uuid4()),
    )


async def set_note(ctx: Ctx, task_id: str, version: int, text, *, rid=None, at=T0):
    return await ctx.store.set_note(
        task_id,
        expected_version=version,
        text=text,
        actor_id=ctx.actors[0],
        actor_name="Ator 0",
        now=at,
        event=ev(ctx, "task_note_changed", rid),
    )


# Casos (os mesmos nos dois stores) ----------------------------------------------------------
def test_criar_mudar_remover_com_rastro_e_evento(run):
    async def scenario(ctx: Ctx) -> None:
        task_id = await task_of(ctx, ctx.with_notes)
        first = await set_note(ctx, task_id, 0, "Deitado.")
        assert (first.note, first.note_by_name, first.note_at, first.note_version) == (
            "Deitado.",
            "Ator 0",
            T0,
            1,
        )
        later = T0 + timedelta(minutes=5)
        second = await set_note(ctx, task_id, 1, "Sentado na poltrona.", at=later)
        assert second.version == first.version + 1 and second.note_at == later
        removed = await set_note(ctx, task_id, 2, None)
        assert (removed.note, removed.note_by_name, removed.note_at) == (None, None, None)
        assert removed.note_version == 3 and removed.status == "pending"
        changes = await ctx.store.note_changes(task_id)
        assert [(c.before, c.after) for c in changes] == [
            (None, "Deitado."),
            ("Deitado.", "Sentado na poltrona."),
            ("Sentado na poltrona.", None),
        ]
        assert {c.actor_name for c in changes} == {"Ator 0"}
        assert [e for e in await ctx.events() if e[0] == "task_note_changed"] == [
            ("task_note_changed", task_id)
        ] * 3

    run(scenario)


def test_fechada_versao_velha_e_reenvio(run):
    async def scenario(ctx: Ctx) -> None:
        task_id = await task_of(ctx, ctx.with_notes)
        rid = str(uuid.uuid4())
        await set_note(ctx, task_id, 0, "A", rid=rid)
        with pytest.raises(RequestReplayed):
            await set_note(ctx, task_id, 1, "B", rid=rid)
        with pytest.raises(TaskConflict) as conflict:
            await set_note(ctx, task_id, 0, "C")
        assert conflict.value.current.note_version == 1
        await ctx.store.complete(
            task_id,
            actor_id=ctx.actors[1],
            actor_name="Ator 1",
            now=T0,
            ttl=TTL,
            values={"a": "x"},
            alerts={},
            event=ev(ctx, "task_completed", actor=1),
        )
        with pytest.raises(TaskClosed):
            await set_note(ctx, task_id, 1, "Depois")
        assert len(await ctx.store.note_changes(task_id)) == 1

    run(scenario)


def test_renovar_a_reserva_nao_muda_a_versao_da_observacao(run):
    async def scenario(ctx: Ctx) -> None:
        task_id = await task_of(ctx, ctx.with_notes)
        for minute in (0, 1):
            await ctx.store.claim(
                task_id,
                actor_id=ctx.actors[1],
                actor_name="Ator 1",
                now=T0 + timedelta(minutes=minute),
                ttl=TTL,
                event=ev(ctx, "task_started", actor=1),
            )
        held = await set_note(ctx, task_id, 0, "Com a reserva de outro.")
        assert held.note_version == 1 and held.lock is not None
        assert held.lock.holder_id == ctx.actors[1]  # FR-011: a reserva não muda

    run(scenario)


def test_fotografia_da_orientacao_ao_concluir_e_nao_realizado(run):
    async def scenario(ctx: Ctx) -> None:
        from_assignment = await task_of(ctx, ctx.with_notes, time(10))
        from_task = await task_of(ctx, ctx.with_notes, time(20))
        nothing = await task_of(ctx, ctx.without_notes, time(10))
        await set_note(ctx, from_task, 0, "Deitado.")

        done = await ctx.store.complete(
            from_assignment,
            actor_id=ctx.actors[0],
            actor_name="Ator 0",
            now=T0,
            ttl=TTL,
            values={"a": "x"},
            alerts={},
            event=ev(ctx, "task_completed"),
        )
        assert (done.guidance_text, done.guidance_source) == ("Aferir sentado.", "assignment")
        skipped = await ctx.store.skip(
            from_task,
            actor_id=ctx.actors[0],
            actor_name="Ator 0",
            now=T0,
            ttl=TTL,
            reason="asleep",
            note=None,
            event=ev(ctx, "task_skipped"),
        )
        assert (skipped.guidance_text, skipped.guidance_source) == ("Deitado.", "task")
        undone = await ctx.store.undo_skip(
            from_task,
            expected_version=skipped.version,
            now=T0,
            event=ev(ctx, "task_skip_undone"),
        )
        assert (undone.guidance_text, undone.guidance_source, undone.note) == (
            None,
            None,
            "Deitado.",
        )
        bare = await ctx.store.complete(
            nothing,
            actor_id=ctx.actors[0],
            actor_name="Ator 0",
            now=T0,
            ttl=TTL,
            values={"a": "x"},
            alerts={},
            event=ev(ctx, "task_completed"),
        )
        assert (bare.guidance_text, bare.guidance_source) == (None, None)
        corrected = await ctx.store.correct(
            from_assignment,
            expected_version=done.version,
            actor_id=ctx.actors[0],
            actor_name="Ator 0",
            now=T0,
            values={"a": "y"},
            alerts={},
            event=ev(ctx, "task_corrected"),
        )
        assert corrected.guidance_text == "Aferir sentado."  # a correção não muda a fotografia

    run(scenario)


def test_associacao_excluida_fotografa_so_a_observacao_deste_horario(run):
    async def scenario(ctx: Ctx) -> None:
        plain = await task_of(ctx, ctx.with_notes, time(10))
        noted = await task_of(ctx, ctx.with_notes, time(20))
        await set_note(ctx, noted, 0, "Deitado.")
        for task_id in (plain, noted):
            await ctx.store.claim(
                task_id,
                actor_id=ctx.actors[0],
                actor_name="Ator 0",
                now=T0,
                ttl=TTL,
                event=ev(ctx, "task_started"),
            )
        await ctx.assignments.delete(
            ctx.with_notes,
            event=CareEvent(
                type="assignment_deleted",
                at=T0,
                actor_id=ctx.actors[0],
                actor_name="Ator",
                template_id=ctx.template,
                template_name="G",
                version=1,
                request_id=str(uuid.uuid4()),
                resident_id=ctx.resident,
                assignment_id=ctx.with_notes,
            ),
        )
        results = []
        for task_id in (plain, noted):
            record = await ctx.store.complete(
                task_id,
                actor_id=ctx.actors[0],
                actor_name="Ator 0",
                now=T0,
                ttl=TTL,
                values={"a": "x"},
                alerts={},
                event=ev(ctx, "task_completed"),
            )
            results.append((record.guidance_text, record.guidance_source))
        assert results == [(None, None), ("Deitado.", "task")]  # R-004

    run(scenario)


def test_postgres_logs_mostram_antes_e_depois(migrated_test_database):
    async def scenario() -> None:
        from app.logs.postgres import PostgresLogsStore
        from app.logs.service import LogsService
        from app.logs.store import LogQuery

        async with open_store("postgres") as ctx:
            task_id = await task_of(ctx, ctx.with_notes)
            await set_note(ctx, task_id, 0, "A")
            await set_note(ctx, task_id, 1, None)
            logs = PostgresLogsStore(ctx.store._pool)
            found = await logs.list_logs(
                LogQuery(
                    kind="care",
                    account_id=None,
                    resident_id=ctx.resident,
                    since=None,
                    until=None,
                    before=None,
                    limit=50,
                    include_residents=True,
                    include_care=True,
                )
            )
            assert [dict(e.detail) for e in found if e.type == "task_note_changed"] == [
                {"before": "A", "after": None},
                {"before": None, "after": "A"},
            ]
            other = [e for e in found if e.type != "task_note_changed"]
            assert all("before" not in e.detail for e in other)
            # FR-007: o atendimento (dia e horário da casa) vem à parte, sem mudar o `detail`
            record = await ctx.store.get(task_id)
            expected = {"date": record.day.isoformat(), "time": record.time.strftime("%H:%M")}
            assert [dict(e.task) for e in found if e.type == "task_note_changed"] == [expected] * 2
            view = await LogsService(logs, residents_enabled=True, care_enabled=True).list(
                LogQuery(kind="care", resident_id=ctx.resident)
            )
            assert view["events"][0]["task"] == expected
            assert all(e["task"] is None for e in view["events"] if e["type"].startswith("assig"))

    asyncio.run(scenario(), loop_factory=asyncio.SelectorEventLoop)


# Rotas (fakes) ----------------------------------------------------------------------------
from tests.contracts.test_013_observacao_por_horario import (  # noqa: E402
    ORIGIN,
    assign,
    detail,
    login,
    new_resident,
    note,
    saved,
    started,
    tasks_of,
)


def test_rotas_normalizacao_corpo_e_sessao(tmp_path):
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        assign(enfermeira, rui, "Sinais vitais", ["20:00"])
        night = tasks_of(enfermeira)["Rui Fictício 20:00"]
        task = saved(note(enfermeira, night["id"], 0, "  Aferir \n  deitado,   com calma. "))
        assert task["notes"] == "Aferir deitado, com calma."
        broken = enfermeira.post(
            f"/api/care/tasks/{night['id']}/note",
            content=b"{quebrado",
            headers={"Content-Type": "application/json"},
        )
        assert broken.status_code == 400 and "quebrado" not in broken.text
        from fastapi.testclient import TestClient

        anonymous = TestClient(app, headers={"Origin": ORIGIN})
        assert note(anonymous, night["id"], 1, "X").status_code == 401
        foreign = TestClient(app, headers={"Origin": "https://outro.test"})
        foreign.cookies = enfermeira.cookies
        assert note(foreign, night["id"], 1, "X").status_code == 403


def test_previsao_e_mudanca_da_associacao_nao_mexem_na_observacao_deste_horario(tmp_path):
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        item = assign(enfermeira, rui, "Sinais vitais", ["10:00", "20:00"], notes="Sentado.")
        forecast = tasks_of(enfermeira, "2026-12-08")["Rui Fictício 20:00"]
        assert (forecast["notes"], forecast["taskNote"]) == ("Sentado.", None)  # R-003
        night = tasks_of(enfermeira)["Rui Fictício 20:00"]
        saved(note(enfermeira, night["id"], 0, "Deitado."))
        edited = enfermeira.put(
            f"/api/care/assignments/{item['id']}",
            json={
                "requestId": str(uuid.uuid4()),
                "version": item["version"],
                "startsOn": "2026-12-07",
                "endsOn": None,
                "notes": "Em pé.",
                "schedules": [{"kind": "daily", "times": ["10:00", "20:00"]}],
            },
        )
        assert edited.status_code == 200, edited.text
        rows = tasks_of(enfermeira)
        assert rows["Rui Fictício 20:00"]["notes"] == "Deitado."  # FR-010
        assert rows["Rui Fictício 20:00"]["taskNote"]["replaces"] is True
        assert rows["Rui Fictício 10:00"]["notes"] == "Em pé."
        opened = detail(enfermeira, night["id"])
        assert opened["guidance"] is None and opened["noteVersion"] == 1
