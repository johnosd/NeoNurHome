"""Pausa geral da Rotina e limite da recuperação (012, US8, T050; D-013, D-014, R-010).

Pela API com os fakes dos contratos (o `RoutineStateStore` é o em memória do app) e conformidade do
store nos dois: memória e PostgreSQL. O relógio é o `FakeClock` da 004: 2026-12-07 12:00 UTC =
segunda 09:00 em São Paulo; depois de avanços longos é preciso novo login (R-014). Os casos de
PostgreSQL exigem `TEST_DATABASE_URL`; sem ela são IGNORADOS com motivo, o que não conta como
aprovação.
"""

import asyncio
import os
import uuid
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime, timedelta

import pytest

from app.care.models import CareEvent
from app.care.routine_state import InMemoryRoutineStateStore, RoutinePause
from tests.contracts.test_012_rotina_cuidados import (
    VALUES,
    act,
    assign,
    complete,
    login,
    new_resident,
    rid,
    routine,
    rows,
    started,
    template,
)

GESTORA = "Gestora Fictícia"


def pause(client, **body):
    return client.post("/api/care/routine/pause", json={"requestId": rid(), **body})


def resume(client, **body):
    return client.post("/api/care/routine/resume", json={"requestId": rid(), **body})


def invalid(response, field: str, reason: str) -> None:
    assert response.status_code == 400, response.text
    assert response.json() == {"error": "invalid-field", "field": field, "reason": reason}


def test_pausa_as_10_e_retomada_as_15(tmp_path):
    """FR-037/FR-038/FR-039, SC-008: os horários pausados ficam Cancelados (nunca Atrasados); em
    atendimento e concluída não mudam; a previsão na pausa vem vazia, com a faixa."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        eva = new_resident(enfermeira, "Eva Fictícia")
        vitals = template(enfermeira, "Sinais vitais")["id"]
        assign(enfermeira, eva, vitals, ["09:30", "09:45", "11:00", "14:00", "16:00"])
        clock.advance(minutes=40)  # 09:40
        cuidador = login(app, "cuidador")
        first, second, *_ = (t["id"] for t in routine(cuidador)["tasks"])
        assert complete(cuidador, first, VALUES).status_code == 200
        clock.advance(minutes=15)  # 09:55
        assert act(cuidador, second, "start").status_code == 200
        clock.advance(minutes=5)  # 10:00

        gestora = login(app, "gestora")
        assert routine(gestora)["canPause"] is True and routine(cuidador)["canPause"] is False
        assert routine(gestora)["pause"] is None and routine(gestora)["notGenerated"] is False
        paused = pause(gestora, reason="  Manutenção   do sistema ")
        assert paused.status_code == 200, paused.text
        day = paused.json()
        banner = {
            "active": True,
            "since": "2026-12-07T10:00",
            "by": {"name": GESTORA},
            "reason": "Manutenção do sistema",
            "resumeOn": None,
        }
        assert day["pause"] == banner and day["date"] == "2026-12-07"
        assert rows(day) == [
            ("09:30", "done"),
            ("09:45", "in_progress"),
            ("11:00", "cancelled"),
            ("14:00", "cancelled"),
            ("16:00", "cancelled"),
        ]
        assert routine(cuidador)["pause"] == banner  # todos veem a faixa
        tomorrow = routine(cuidador, "2026-12-08")
        assert tomorrow["forecast"] is True and tomorrow["tasks"] == []
        assert tomorrow["pause"] == banner

        again = pause(gestora, reason="Outro motivo")  # já pausada: nada muda
        assert again.status_code == 200 and again.json()["pause"] == banner

        clock.advance(hours=5)  # 15:00
        gestora = login(app, "gestora")
        back = resume(gestora)
        assert back.status_code == 200, back.text
        assert rows(back.json()) == [
            ("09:30", "done"),
            ("09:45", "late"),  # a reserva das 09:55 expirou; o horário é de antes da pausa
            ("11:00", "cancelled"),
            ("14:00", "cancelled"),
            ("16:00", "pending"),
        ]
        assert back.json()["pause"] == {**banner, "active": False}  # cobriu parte de hoje
        assert resume(gestora).status_code == 200  # sem pausa ativa: nada muda
        tomorrow = routine(gestora, "2026-12-08")
        assert tomorrow["pause"] is None and len(tomorrow["tasks"]) == 5


def test_volta_pela_data_sem_acao(tmp_path):
    with started(tmp_path) as (app, clock):
        gestora = login(app, "gestora")
        rui = new_resident(gestora, "Rui Fictício")
        assign(gestora, rui, template(gestora, "Sinais vitais")["id"], ["10:00", "18:00"])
        paused = pause(gestora, reason="Reforma", resumeOn="2026-12-08")
        assert paused.status_code == 200, paused.text
        assert paused.json()["pause"]["resumeOn"] == "2026-12-08"
        assert rows(paused.json()) == [("10:00", "cancelled"), ("18:00", "cancelled")]
        forecast = routine(gestora, "2026-12-08")
        assert forecast["pause"] is None
        assert [t["time"] for t in forecast["tasks"]] == ["10:00", "18:00"]

        clock.advance(days=1)  # terça 09:00: a pausa terminou à 00:00, sem ninguém retomar
        gestora = login(app, "gestora")
        today = routine(gestora)
        assert today["pause"] is None
        assert rows(today) == [("10:00", "pending"), ("18:00", "pending")]
        # uma nova pausa fecha a vencida e abre outra
        again = pause(gestora, reason="Nova parada")
        assert again.status_code == 200
        assert again.json()["pause"]["since"] == "2026-12-08T09:00"
        assert rows(again.json()) == [("10:00", "cancelled"), ("18:00", "cancelled")]


def test_so_o_gestor_e_validacao(tmp_path):
    with started(tmp_path) as (app, _clock):
        for username in ("enfermeira", "cuidador"):
            client = login(app, username)
            for path in ("/api/care/routine/pause", "/api/care/routine/resume"):
                refused = client.post(
                    path, content=b"{quebrado", headers={"Content-Type": "application/json"}
                )
                assert refused.status_code == 403 and refused.json() == {"error": "forbidden"}
        gestora = login(app, "gestora")
        invalid(pause(gestora), "reason", "required")
        invalid(pause(gestora, reason="   "), "reason", "required")
        invalid(pause(gestora, reason="x" * 201), "reason", "too-long")
        for value in ("2026-12-07", "2026-12-01"):
            invalid(pause(gestora, reason="Motivo", resumeOn=value), "resumeOn", "past-date")
        for value in ("amanhã", 20261208, "2026-12-8"):
            invalid(pause(gestora, reason="Motivo", resumeOn=value), "resumeOn", "invalid")
        invalid(
            gestora.post("/api/care/routine/pause", json={"requestId": "x", "reason": "M"}),
            "requestId",
            "invalid",
        )
        assert routine(gestora)["pause"] is None

        request_id = rid()
        body = {"requestId": request_id, "reason": "Motivo", "resumeOn": "2026-12-10"}
        first = gestora.post("/api/care/routine/pause", json=body)
        assert first.status_code == 200, first.text
        replay = gestora.post("/api/care/routine/pause", json={**body, "reason": "Outro"})
        assert replay.status_code == 200 and replay.json()["pause"]["reason"] == "Motivo"


def test_cinco_dias_sem_uso_so_geram_ontem_e_hoje(tmp_path):
    """D-014/FR-040: depois de 5 dias sem ninguém abrir, só ontem e hoje nascem; os anteriores
    ficam "não gerados", sem tarefas e sem uma pilha de Atrasados."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        lia = new_resident(enfermeira, "Lia Fictícia")
        assign(enfermeira, lia, template(enfermeira, "Sinais vitais")["id"], ["08:00", "20:00"])
        clock.advance(days=5)  # sábado 09:00
        enfermeira = login(app, "enfermeira")
        today = routine(enfermeira)
        assert today["date"] == "2026-12-12" and today["notGenerated"] is False
        assert rows(today) == [("08:00", "late"), ("20:00", "pending")]
        yesterday = routine(enfermeira, "2026-12-11")
        assert yesterday["notGenerated"] is False
        assert rows(yesterday) == [("08:00", "late"), ("20:00", "late")]
        for day in ("2026-12-08", "2026-12-09", "2026-12-10"):
            gap = routine(enfermeira, day)
            assert gap["notGenerated"] is True and gap["tasks"] == [], day
        monday = routine(enfermeira, "2026-12-07")
        assert monday["notGenerated"] is False and rows(monday) == [("20:00", "late")]


# Conformidade do RoutineStateStore -------------------------------------------------------------
T0 = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)  # quarta 09:00 em São Paulo
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"


def _event(kind: str, actor: str, request_id: str, at: datetime) -> CareEvent:
    return CareEvent(
        type=kind,  # type: ignore[arg-type]
        at=at,
        actor_id=actor,
        actor_name="Gestora",
        template_id=None,
        template_name=None,
        version=None,
        request_id=request_id,
        detail="Motivo" if kind == "routine_paused" else None,
    )


def _pause(actor: str, at: datetime, resume_on: date | None = None) -> RoutinePause:
    return RoutinePause(
        id=str(uuid.uuid4()),
        started_at=at,
        started_by_id=actor,
        started_by_name="Gestora",
        reason="Motivo",
        resume_on=resume_on,
    )


@asynccontextmanager
async def open_state(kind: str):
    if kind == "memory":
        yield InMemoryRoutineStateStore(), str(uuid.uuid4()), None
        return
    from app.access.postgres import open_pool
    from app.care.routine_state import PostgresRoutineStateStore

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
            cursor = await conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " created_at) VALUES ('gestora', 'Gestora', 'gestor', 'x', %s) RETURNING id",
                (T0,),
            )
            actor = str((await cursor.fetchone())["id"])
        yield PostgresRoutineStateStore(pool), actor, pool
    finally:
        await pool.close()


@pytest.fixture(scope="session")
def migrated_test_database() -> None:
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)
    from app.db.migrate import migrate

    migrate(TEST_DSN)


async def _scenario(kind: str) -> None:
    async with open_state(kind) as (store, actor, pool):
        assert await store.pauses() == []
        first_rid = str(uuid.uuid4())
        opened = _pause(actor, T0)
        assert await store.start_pause(opened, event=_event("routine_paused", actor, first_rid, T0))
        assert await store.find_request(first_rid)
        # já ativa; e o mesmo envio de novo: nada gravado
        later = T0 + timedelta(hours=1)
        assert not await store.start_pause(
            _pause(actor, later), event=_event("routine_paused", actor, str(uuid.uuid4()), later)
        )
        assert not await store.start_pause(
            _pause(actor, later), event=_event("routine_paused", actor, first_rid, later)
        )
        assert [p.id for p in await store.pauses()] == [opened.id]

        end = T0 + timedelta(hours=2)
        assert await store.end_pause(
            now=end,
            actor_id=actor,
            actor_name="Gestora",
            event=_event("routine_resumed", actor, str(uuid.uuid4()), end),
        )
        (closed,) = await store.pauses()
        assert closed.ended_at == end and closed.ended_by_name == "Gestora"
        assert not await store.end_pause(
            now=end,
            actor_id=actor,
            actor_name="Gestora",
            event=_event("routine_resumed", actor, str(uuid.uuid4()), end),
        )

        # pausa com data de retorno: vencida, é fechada na 00:00 dessa data ao abrir outra
        dated = _pause(actor, T0 + timedelta(hours=3), date(2026, 12, 10))
        assert await store.start_pause(
            dated, event=_event("routine_paused", actor, str(uuid.uuid4()), dated.started_at)
        )
        after = T0 + timedelta(days=2)
        assert not await store.end_pause(  # vencida pela data: não há o que retomar
            now=after,
            actor_id=actor,
            actor_name="Gestora",
            event=_event("routine_resumed", actor, str(uuid.uuid4()), after),
        )
        newest = _pause(actor, after)
        assert await store.start_pause(
            newest, event=_event("routine_paused", actor, str(uuid.uuid4()), after)
        )
        found = {p.id: p for p in await store.pauses()}
        assert found[dated.id].ended_at == datetime(2026, 12, 10, 3, 0, tzinfo=UTC)
        assert found[dated.id].ended_by_id is None
        assert found[newest.id].ended_at is None

        days = [date(2026, 12, 1), date(2026, 12, 2)]
        await store.mark_not_generated(days, at=T0)
        await store.mark_not_generated(days[:1], at=after)  # idempotente
        await store.mark_not_generated([], at=T0)
        assert await store.not_generated(date(2026, 12, 1))
        assert not await store.not_generated(date(2026, 12, 3))

        if pool is not None:
            from app.logs.postgres import PostgresLogsStore
            from app.logs.service import LogsService
            from app.logs.store import LogQuery

            logs = await LogsService(
                PostgresLogsStore(pool), residents_enabled=True, care_enabled=True
            ).list(LogQuery(kind="care"))
            kinds = [(e["type"], e["template"], e["detail"]) for e in logs["events"]]
            assert kinds == [
                ("routine_paused", None, {"reason": "Motivo"}),
                ("routine_paused", None, {"reason": "Motivo"}),
                ("routine_resumed", None, {}),
                ("routine_paused", None, {"reason": "Motivo"}),
            ]


def test_conformidade_memoria():
    asyncio.run(_scenario("memory"), loop_factory=asyncio.SelectorEventLoop)


def test_conformidade_postgres(migrated_test_database):
    asyncio.run(_scenario("postgres"), loop_factory=asyncio.SelectorEventLoop)


def test_duas_pausas_simultaneas_so_uma_vence(migrated_test_database):
    async def run() -> None:
        async with open_state("postgres") as (store, actor, _pool):
            results = await asyncio.gather(
                *(
                    store.start_pause(
                        _pause(actor, T0),
                        event=_event("routine_paused", actor, str(uuid.uuid4()), T0),
                    )
                    for _ in range(4)
                )
            )
            assert sorted(results) == [False, False, False, True]
            assert len(await store.pauses()) == 1

    asyncio.run(run(), loop_factory=asyncio.SelectorEventLoop)
