"""Atividade pontual (012, US9, T054; D-015, R-012): incluir, concluir e cancelar.

Pela API com a extensão não travada do fake (`tests/care_task_fakes.py`) e conformidade de
`add_adhoc`/`cancel_adhoc`/`open_adhoc` nos dois stores (memória e PostgreSQL; sem
`TEST_DATABASE_URL` o caso de PostgreSQL é IGNORADO com motivo, o que não conta como aprovação).
O relógio é o `FakeClock` da 004: 2026-12-07 12:00 UTC = segunda 09:00 em São Paulo.
"""

import asyncio
import uuid
from contextlib import contextmanager
from datetime import date, time, timedelta

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.care.models import CareEvent
from app.care.routine import house_instant
from app.care.store import RequestReplayed
from app.care.task_models import NewAdhocTask
from app.care.task_store import TaskClosed, TaskTaken
from app.main import create_app
from app.residents import ResidentsSettings
from tests.care_task_fakes import InMemoryAdhocTaskStore
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore
from tests.test_care_task_routes import (
    ORIGIN,
    assign,
    invalid,
    login,
    new_resident,
    rid,
    routine,
    template_id,
)
from tests.test_care_task_store_conformance import (  # noqa: F401 (fixture do banco)
    T0,
    migrated_test_database,
    open_store,
)

TTL = timedelta(minutes=15)


@contextmanager
def started(tmp_path):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("gestora", "gestor"),
        ("enfermeira", "enfermeiro"),
        ("cuidador", "cuidador"),
        ("cuidador2", "cuidador"),
    ):
        accounts.seed_account(
            username,
            "senha-de-teste-1",
            full_name=f"{username} Fictício",
            role=role,
            must_change=False,
        )
    care = InMemoryCareStore()
    clock = FakeClock()
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    app = create_app(
        stage="preview",
        static_dir=static,
        access=AccessSettings(
            store=accounts,
            clock=clock,
            password_log_n=4,
            cookie_secure=False,
            allowed_origins=(ORIGIN,),
        ),
        residents=ResidentsSettings(
            store=InMemoryResidentsStore(), files=InMemoryFileStorage(), enabled=True
        ),
        care=CareSettings(
            store=care,
            enabled=True,
            assignments=InMemoryAssignmentStore(care),
            tasks=InMemoryAdhocTaskStore(care),
        ),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, clock, care


def add(client: TestClient, resident_id: str, when, **body):
    payload = {"requestId": rid(), "residentId": resident_id, "when": when, **body}
    return client.post("/api/care/tasks", json=payload)


def added(response) -> dict:
    assert response.status_code == 201, response.text
    return response.json()["task"]


def cancel(client: TestClient, task_id: str, reason="Não precisa mais", **body):
    return client.post(
        f"/api/care/tasks/{task_id}/cancel",
        json={"requestId": rid(), "reason": reason, **body},
    )


def test_incluir_agora_mais_tarde_e_na_previsao(tmp_path):
    with started(tmp_path) as (app, _clock, _care):
        cuidador = login(app, "cuidador")
        ana = new_resident(login(app, "enfermeira"), "Ana Fictícia")["id"]
        glicemia = template_id(cuidador, "Glicemia")

        options = cuidador.get("/api/care/routine/options")
        assert options.status_code == 200 and options.headers["Cache-Control"] == "no-store"
        assert options.json()["residents"] == [{"id": ana, "name": "Ana Fictícia"}]
        assert {"id": glicemia, "name": "Glicemia", "version": 1} in options.json()["templates"]

        now = added(add(cuidador, ana, "now", templateId=glicemia))
        assert (now["kind"], now["time"], now["status"], now["mine"]) == (
            "adhoc",
            "09:00",
            "in_progress",
            True,
        )
        assert now["holder"] == {"name": "cuidador Fictício", "since": "2026-12-07T09:00"}
        assert now["addedBy"] == {"name": "cuidador Fictício"} and now["assignmentId"] is None
        assert now["template"] == {"id": glicemia, "name": "Glicemia", "version": 1}
        assert now["permissions"]["canCancel"] is True

        later = added(add(cuidador, ana, {"date": "2026-12-07", "time": "15:30"}, title="Passeio"))
        assert (later["status"], later["template"], later["title"]) == ("pending", None, "Passeio")
        assert [(t["time"], t["kind"]) for t in routine(cuidador)["tasks"]] == [
            ("09:00", "adhoc"),
            ("15:30", "adhoc"),
        ]

        future = added(add(cuidador, ana, {"date": "2026-12-20", "time": "10:00"}, title="Médico"))
        forecast = routine(cuidador, "2026-12-20")
        assert forecast["forecast"] is True
        assert [(t["id"], t["canStart"]) for t in forecast["tasks"]] == [(future["id"], False)]


def test_atividade_livre_concluida_sem_alertas_e_reenvio(tmp_path):
    with started(tmp_path) as (app, _clock, _care):
        enfermeira = login(app, "enfermeira")
        ana = new_resident(enfermeira, "Ana Fictícia")["id"]
        request_id = rid()
        body = {"requestId": request_id, "residentId": ana, "when": "now", "title": "  Banho  "}
        first = enfermeira.post("/api/care/tasks", json=body)
        task = added(first)
        assert task["title"] == "Banho"
        assert task["notes"] is None  # pontual não tem associação, logo nem observações
        assert [(f["key"], f["type"]) for f in task["fields"]] == [("note", "textarea")]
        again = enfermeira.post("/api/care/tasks", json={**body, "title": "Outro"})
        assert again.status_code == 200 and again.json()["task"]["id"] == task["id"]
        assert len(routine(enfermeira)["tasks"]) == 1

        done = enfermeira.post(
            f"/api/care/tasks/{task['id']}/complete",
            json={"requestId": rid(), "values": {"note": "  Tudo   bem "}},
        )
        assert done.status_code == 200, done.text
        record = done.json()["task"]["record"]
        assert record["values"] == {
            "note": "Tudo   bem"
        }  # textarea: só as pontas and record["alerts"] == {}
        assert done.json()["task"]["alert"] is False
        late = cancel(enfermeira, task["id"])
        assert late.status_code == 409 and late.json() == {"error": "task-closed"}


def test_validacao_modelo_indisponivel_e_residente_arquivado(tmp_path):
    with started(tmp_path) as (app, _clock, _care):
        enfermeira = login(app, "enfermeira")
        ana = new_resident(enfermeira, "Ana Fictícia")
        glicemia = template_id(enfermeira, "Glicemia")
        later = {"date": "2026-12-07", "time": "15:00"}
        invalid(add(enfermeira, ana["id"], later), "template", "required")
        invalid(
            add(enfermeira, ana["id"], later, templateId=glicemia, title="X"),
            "template",
            "required",
        )
        invalid(add(enfermeira, ana["id"], later, title="x" * 101), "title", "too-long")
        invalid(add(enfermeira, ana["id"], later, title="   "), "title", "required")
        for when in ("depois", None, ["2026-12-07"], {"date": "07/12/2026", "time": "10:00"}):
            response = add(enfermeira, ana["id"], when, title="X")
            assert response.status_code == 400, (when, response.text)
            assert response.json()["field"] in ("when", "when.date")
        invalid(
            add(enfermeira, ana["id"], {"date": "2026-12-06", "time": "10:00"}, title="X"),
            "when.date",
            "past-date",
        )
        last = (date(2026, 12, 7) + timedelta(days=60)).isoformat()
        assert (
            add(enfermeira, ana["id"], {"date": last, "time": "10:00"}, title="X").status_code
            == 201
        )
        too_far = (date(2026, 12, 7) + timedelta(days=61)).isoformat()
        invalid(
            add(enfermeira, ana["id"], {"date": too_far, "time": "10:00"}, title="X"),
            "when.date",
            "too-far",
        )
        invalid(
            add(enfermeira, ana["id"], {"date": "2026-12-07", "time": "24:00"}, title="X"),
            "when.time",
            "invalid-time",
        )
        invalid(add(enfermeira, ana["id"], "now", requestId="x", title="X"), "requestId", "invalid")

        off = enfermeira.post(
            f"/api/care/templates/{glicemia}/deactivate", json={"requestId": rid()}
        )
        assert off.status_code == 200, off.text
        refused = add(enfermeira, ana["id"], "now", templateId=glicemia)
        assert refused.status_code == 409 and refused.json() == {"error": "template-unavailable"}
        gone = add(enfermeira, ana["id"], "now", templateId=str(uuid.uuid4()))
        assert gone.status_code == 409 and gone.json() == {"error": "template-unavailable"}
        options = enfermeira.get("/api/care/routine/options").json()
        assert glicemia not in [t["id"] for t in options["templates"]]

        missing = add(enfermeira, str(uuid.uuid4()), "now", title="X")
        assert missing.status_code == 404 and missing.json() == {"error": "not-found"}
        archived = enfermeira.post(
            f"/api/residents/{ana['id']}/archive",
            json={"requestId": rid(), "version": ana["version"]},
        )
        assert archived.status_code == 200, archived.text
        refused = add(enfermeira, ana["id"], "now", title="X")
        assert refused.status_code == 409 and refused.json() == {"error": "resident-archived"}
        assert enfermeira.get("/api/care/routine/options").json()["residents"] == []


def test_cancelar_autor_enfermeiro_outro_cuidador_e_reserva(tmp_path):
    with started(tmp_path) as (app, _clock, _care):
        enfermeira = login(app, "enfermeira")
        ana = new_resident(enfermeira, "Ana Fictícia")["id"]
        cuidador = login(app, "cuidador")
        outro = login(app, "cuidador2")
        later = {"date": "2026-12-07", "time": "15:00"}

        own = added(add(cuidador, ana, later, title="Passeio"))
        refused = outro.post(
            f"/api/care/tasks/{own['id']}/cancel",
            content=b"{quebrado",
            headers={"Content-Type": "application/json"},
        )
        assert refused.status_code == 403 and refused.json() == {"error": "forbidden"}
        invalid(cancel(cuidador, own["id"], reason=None), "reason", "required")
        invalid(cancel(cuidador, own["id"], reason="x" * 201), "reason", "too-long")
        done = cancel(cuidador, own["id"], reason="  Chuva  ")
        assert done.status_code == 200, done.text
        task = done.json()["task"]
        assert (task["status"], task["cancelReason"]) == ("cancelled", "Chuva")
        assert not any(task["permissions"].values())

        theirs = added(add(cuidador, ana, later, title="Leitura"))
        assert cancel(enfermeira, theirs["id"]).status_code == 200

        held = added(add(outro, ana, "now", title="Lanche"))  # reservada por cuidador2
        taken = cancel(enfermeira, held["id"])
        assert taken.status_code == 409 and taken.json()["error"] == "task-taken"
        assert taken.json()["holder"] == {"name": "cuidador2 Fictício"}

        assign(enfermeira, ana, ["16:00"])
        scheduled = next(t for t in routine(enfermeira)["tasks"] if t["kind"] == "scheduled")
        closed = cancel(enfermeira, scheduled["id"])
        assert closed.status_code == 409 and closed.json() == {"error": "task-closed"}


def test_cancelar_pontual_de_dia_futuro(tmp_path):
    # FR-045 pela tela (protótipo rotina-cancelar-pontual): o detalhe diz quem pode cancelar.
    with started(tmp_path) as (app, _clock, _care):
        enfermeira = login(app, "enfermeira")
        ana = new_resident(enfermeira, "Ana Fictícia")["id"]
        cuidador = login(app, "cuidador")
        outro = login(app, "cuidador2")
        when = {"date": "2026-12-20", "time": "09:00"}
        task = added(add(cuidador, ana, when, title="Médico"))["id"]

        def permissions(client) -> dict:
            return client.get(f"/api/care/tasks/{task}").json()["task"]["permissions"]

        assert [permissions(c)["canCancel"] for c in (cuidador, outro, enfermeira)] == [
            True,
            False,
            True,
        ]
        assert permissions(cuidador)["canStart"] is False
        assert cancel(outro, task).status_code == 403
        assert cancel(cuidador, task, reason="Consulta remarcada").status_code == 200
        (row,) = routine(outro, "2026-12-20")["tasks"]
        assert (row["id"], row["status"], row["cancelReason"]) == (
            task,
            "cancelled",
            "Consulta remarcada",
        )


def test_pausa_geral_e_associacao_nao_tocam_e_arquivar_cancela(tmp_path):
    with started(tmp_path) as (app, clock, _care):
        gestora = login(app, "gestora")
        ana = new_resident(gestora, "Ana Fictícia")
        item = assign(gestora, ana["id"], ["15:00"])
        cuidador = login(app, "cuidador")
        pontual = added(
            add(cuidador, ana["id"], {"date": "2026-12-07", "time": "14:00"}, title="X")
        )
        amanha = added(add(cuidador, ana["id"], {"date": "2026-12-08", "time": "08:00"}, title="Y"))

        paused = gestora.post(
            "/api/care/routine/pause", json={"requestId": rid(), "reason": "Manutenção"}
        )
        assert paused.status_code == 200, paused.text
        assert [(t["kind"], t["status"]) for t in paused.json()["tasks"]] == [
            ("adhoc", "pending"),
            ("scheduled", "cancelled"),
        ]
        incluida = add(cuidador, ana["id"], {"date": "2026-12-07", "time": "16:00"}, title="Z")
        assert incluida.status_code == 201  # na pausa, a inclusão continua permitida
        resumed = gestora.post("/api/care/routine/resume", json={"requestId": rid()})
        assert resumed.status_code == 200

        deleted = gestora.post(
            f"/api/care/assignments/{item['id']}/delete", json={"requestId": rid()}
        )
        assert deleted.status_code == 200
        assert gestora.get(f"/api/care/tasks/{pontual['id']}").json()["task"]["status"] == "pending"

        clock.advance(hours=6)  # 15:00: a das 14:00 já passou (fica como está)
        gestora = login(app, "gestora")
        current = gestora.get(f"/api/residents/{ana['id']}").json()["resident"]
        archived = gestora.post(
            f"/api/residents/{ana['id']}/archive",
            json={"requestId": rid(), "version": current["version"]},
        )
        assert archived.status_code == 200, archived.text
        past = gestora.get(f"/api/care/tasks/{pontual['id']}").json()["task"]
        assert past["status"] == "late"
        later = gestora.get(f"/api/care/tasks/{incluida.json()['task']['id']}").json()["task"]
        assert (later["status"], later["cancelReason"]) == ("cancelled", "Residente arquivado")
        tomorrow = gestora.get(f"/api/care/tasks/{amanha['id']}").json()["task"]
        assert tomorrow["status"] == "cancelled"


# Conformidade de add_adhoc/cancel_adhoc/open_adhoc ---------------------------------------------
def _added(ctx, request_id: str) -> CareEvent:
    return CareEvent(
        type="task_added",
        at=T0,
        actor_id=ctx.actors[0],
        actor_name="Ana",
        template_id=None,
        template_name="Passeio",
        version=0,
        request_id=request_id,
        resident_id=ctx.resident,
    )


def _cancelled(ctx, actor: int) -> CareEvent:
    return CareEvent(
        type="task_cancelled",
        at=T0,
        actor_id=ctx.actors[actor],
        actor_name="X",
        template_id=None,
        template_name="Passeio",
        version=0,
        request_id=str(uuid.uuid4()),
        resident_id=ctx.resident,
    )


def _new(ctx, moment: time, *, claim: bool) -> NewAdhocTask:
    day = date(2026, 12, 9)
    return NewAdhocTask(
        resident_id=ctx.resident,
        template_id=None,
        template_version=0,
        title="Passeio",
        day=day,
        time=moment,
        scheduled_at=house_instant(day, moment),
        added_by_id=ctx.actors[0],
        added_by_name="Ana",
        claim=claim,
    )


async def _scenario(kind: str) -> None:
    async with open_store(kind) as ctx:
        store = InMemoryAdhocTaskStore(ctx.store.care) if kind == "memory" else ctx.store
        request_id = str(uuid.uuid4())
        held = await store.add_adhoc(
            _new(ctx, time(9, 0), claim=True), at=T0, event=_added(ctx, request_id)
        )
        assert (held.kind, held.status, held.title, held.assignment_id) == (
            "adhoc",
            "pending",
            "Passeio",
            None,
        )
        assert held.lock is not None and held.lock.holder_id == ctx.actors[0]
        with pytest.raises(RequestReplayed):
            await store.add_adhoc(
                _new(ctx, time(9, 0), claim=True), at=T0, event=_added(ctx, request_id)
            )
        later = await store.add_adhoc(
            _new(ctx, time(15, 0), claim=False), at=T0, event=_added(ctx, str(uuid.uuid4()))
        )
        assert later.lock is None
        assert [t.id for t in await store.open_adhoc(ctx.resident, after=T0)] == [later.id]

        with pytest.raises(TaskTaken):  # reservada por outra pessoa
            await store.cancel_adhoc(
                held.id,
                actor_id=ctx.actors[1],
                now=T0,
                ttl=TTL,
                reason="R",
                event=_cancelled(ctx, 1),
            )
        done = await store.cancel_adhoc(
            later.id,
            actor_id=ctx.actors[1],
            now=T0,
            ttl=TTL,
            reason="Chuva",
            event=_cancelled(ctx, 1),
        )
        assert (done.status, done.cancel_reason, done.version) == ("cancelled", "Chuva", 2)
        with pytest.raises(TaskClosed):
            await store.cancel_adhoc(
                later.id,
                actor_id=ctx.actors[1],
                now=T0,
                ttl=TTL,
                reason="R",
                event=_cancelled(ctx, 1),
            )
        mine = await store.cancel_adhoc(
            held.id,
            actor_id=ctx.actors[0],
            now=T0,
            ttl=TTL,
            reason="Desisti",
            event=_cancelled(ctx, 0),
        )
        assert mine.status == "cancelled" and mine.lock is None
        assert await store.open_adhoc(ctx.resident, after=T0) == []
        events = await ctx.events()
        assert [e for e, _task in events] == [
            "task_added",
            "task_added",
            "task_cancelled",
            "task_cancelled",
        ]


@pytest.fixture(params=["memory", "postgres"])
def kind(request: pytest.FixtureRequest) -> str:
    if request.param == "postgres":
        request.getfixturevalue("migrated_test_database")
    return request.param


def test_conformidade_da_pontual(kind):
    asyncio.run(_scenario(kind), loop_factory=asyncio.SelectorEventLoop)
