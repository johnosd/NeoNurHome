"""Contratos travados de 013-observacao-por-horario (servidor). Não editar: a implementação cumpre.

Só a interface HTTP pública, com os fakes em memória de 004/006/009/010/011/012 e o fake da 013
(`task_note_fakes_013.py`). Formato em contracts/note-api.md; regras em logic/note.md. Relógio:
`FakeClock` da 004, 2026-12-07 12:00 UTC = segunda-feira, 09:00 em São Paulo.
"""

import uuid
from contextlib import contextmanager

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.logs import LogsSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.logs_fakes_009 import InMemoryLogsStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore
from tests.contracts.task_note_fakes_013 import InMemoryLogsStore013, InMemoryNoteTaskStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
NURSE = "Enfermeira Fictícia"
VALUES = {  # "Sinais vitais" pronto, tudo dentro da faixa
    "temperature": "36.5",
    "heartRate": 72,
    "respiratoryRate": 16,
    "saturation": 97,
    "systolic": "120",
    "diastolic": "80",
}


@contextmanager
def started(tmp_path):
    accounts = InMemoryAccessStore()
    for username, role, name in (
        ("gestora", "gestor", "Gestora Fictícia"),
        ("enfermeira", "enfermeiro", NURSE),
        ("cuidador", "cuidador", "Ana Cuidadora"),
    ):
        accounts.seed_account(username, PASSWORD, full_name=name, role=role, must_change=False)
    residents = InMemoryResidentsStore()
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    tasks = InMemoryNoteTaskStore(care, assignments)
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
        residents=ResidentsSettings(store=residents, files=InMemoryFileStorage(), enabled=True),
        care=CareSettings(store=care, enabled=True, assignments=assignments, tasks=tasks),
        logs=LogsSettings(
            store=InMemoryLogsStore013(
                InMemoryLogsStore(accounts, residents), care, residents, tasks
            )
        ),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, clock


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def rid() -> str:
    return str(uuid.uuid4())


def new_resident(client: TestClient, name: str) -> str:
    response = client.post("/api/residents", json={"requestId": rid(), "data": {"name": name}})
    assert response.status_code == 201, response.text
    return response.json()["resident"]["id"]


def template_id(client: TestClient, name: str) -> str:
    templates = client.get("/api/care/templates").json()["templates"]
    return next(t["id"] for t in templates if t["name"] == name)


def assign(client, resident_id, name, times, notes=None) -> dict:
    body = {
        "requestId": rid(),
        "templateId": template_id(client, name),
        "schedules": [{"kind": "daily", "times": times}],
    }
    if notes is not None:
        body["notes"] = notes
    response = client.post(f"/api/care/residents/{resident_id}/assignments", json=body)
    assert response.status_code == 201, response.text
    return response.json()["assignment"]


def tasks_of(client: TestClient, day: str | None = None) -> dict[str, dict]:
    response = client.get("/api/care/routine" + (f"?date={day}" if day else ""))
    assert response.status_code == 200, response.text
    return {f"{t['resident']['name']} {t['time']}": t for t in response.json()["tasks"]}


def detail(client: TestClient, task_id: str) -> dict:
    response = client.get(f"/api/care/tasks/{task_id}")
    assert response.status_code == 200, response.text
    return response.json()["task"]


def note(client: TestClient, task_id: str, version: int, text, request_id: str | None = None):
    body = {"requestId": request_id or rid(), "version": version, "text": text}
    return client.post(f"/api/care/tasks/{task_id}/note", json=body)


def saved(response) -> dict:
    assert response.status_code == 200, response.text
    return response.json()["task"]


def test_us1_fr001_fr003_fr004_fr005_observacao_so_neste_horario(tmp_path):
    """US1: a observação editada vale só naquele horário e substitui a da associação ali; texto
    vazio, só espaços ou igual ao da associação volta à da associação; sem associação com
    observação, a deste horário é a única."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        eva = new_resident(enfermeira, "Eva Fictícia")
        assign(enfermeira, rui, "Sinais vitais", ["10:00", "20:00"], notes="Aferir sentado.")
        assign(enfermeira, eva, "Glicemia", ["11:00"])
        rows = tasks_of(enfermeira)
        morning, night = rows["Rui Fictício 10:00"], rows["Rui Fictício 20:00"]
        glicemia = rows["Eva Fictícia 11:00"]
        assert (night["notes"], night["taskNote"]) == ("Aferir sentado.", None)
        assert (glicemia["notes"], glicemia["taskNote"]) == (None, None)
        opened = detail(enfermeira, night["id"])
        assert opened["noteVersion"] == 0 and opened["permissions"]["canEditNote"] is True

        task = saved(note(enfermeira, night["id"], 0, "  Hoje aferir deitado.  "))
        assert task["notes"] == "Hoje aferir deitado." and task["noteVersion"] == 1
        assert task["taskNote"] == {
            "by": {"name": NURSE},
            "at": "2026-12-07T09:00",
            "replaces": True,
        }
        rows = tasks_of(enfermeira)
        assert rows["Rui Fictício 20:00"]["notes"] == "Hoje aferir deitado."  # FR-004: na linha
        assert rows["Rui Fictício 10:00"]["notes"] == "Aferir sentado."  # SC-002: só neste horário
        assert rows["Rui Fictício 10:00"]["taskNote"] is None

        same = saved(note(enfermeira, night["id"], 1, "Hoje aferir deitado."))
        assert same["noteVersion"] == 1  # mesmo texto: nada a gravar
        back = saved(note(enfermeira, night["id"], 1, "Aferir sentado."))  # igual à associação
        assert (back["notes"], back["taskNote"]) == ("Aferir sentado.", None)
        assert back["noteVersion"] == 2
        untouched = saved(note(enfermeira, morning["id"], 0, " Aferir sentado. "))
        assert (untouched["taskNote"], untouched["noteVersion"]) == (None, 0)
        saved(note(enfermeira, night["id"], 2, "Deitado."))
        cleared = saved(note(enfermeira, night["id"], 3, "   "))
        assert (cleared["notes"], cleared["taskNote"], cleared["noteVersion"]) == (
            "Aferir sentado.",
            None,
            4,
        )

        gestora = login(app, "gestora")
        only = saved(note(gestora, glicemia["id"], 0, "Em jejum desde as 22h."))
        assert only["notes"] == "Em jejum desde as 22h."
        assert only["taskNote"]["replaces"] is False  # a associação não tem observação
        assert only["taskNote"]["by"] == {"name": "Gestora Fictícia"}
        assert tasks_of(gestora)["Eva Fictícia 11:00"]["notes"] == "Em jejum desde as 22h."


def test_us1_us2_fr002_fr011_constitution_i_quem_e_quando_pode_editar(tmp_path):
    """US1/AC5 e US2: o cuidador só lê (403 antes de ler o corpo); a reserva de outra pessoa não
    impede e não muda; concluído fecha; anteontem e dia futuro ficam fora."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        assign(enfermeira, rui, "Sinais vitais", ["10:00", "20:00"], notes="Aferir sentado.")
        cuidador = login(app, "cuidador")
        rows = tasks_of(cuidador)
        morning, night = rows["Rui Fictício 10:00"], rows["Rui Fictício 20:00"]
        assert detail(cuidador, night["id"])["permissions"]["canEditNote"] is False
        refused = cuidador.post(f"/api/care/tasks/{night['id']}/note", content=b"{quebrado")
        assert refused.status_code == 403 and refused.json() == {"error": "forbidden"}
        assert note(cuidador, night["id"], 0, "Outro").status_code == 403

        started_ = cuidador.post(f"/api/care/tasks/{morning['id']}/start")
        assert started_.status_code == 200, started_.text
        held = saved(note(enfermeira, morning["id"], 0, "Avisar se passar de 37,5."))
        assert held["status"] == "in_progress"  # FR-011: a reserva continua de quem a tinha
        assert held["holder"]["name"] == "Ana Cuidadora" and held["taskNote"] is not None

        done = cuidador.post(
            f"/api/care/tasks/{morning['id']}/complete", json={"requestId": rid(), "values": VALUES}
        )
        assert done.status_code == 200, done.text
        closed = note(enfermeira, morning["id"], 1, "Tarde demais.")
        assert closed.status_code == 409 and closed.json() == {"error": "task-closed"}
        assert detail(enfermeira, morning["id"])["permissions"]["canEditNote"] is False

        future = enfermeira.post(
            "/api/care/tasks",
            json={
                "requestId": rid(),
                "residentId": rui,
                "when": {"date": "2026-12-08", "time": "09:00"},
                "title": "Médico",
            },
        )
        assert future.status_code == 201, future.text
        tomorrow = note(enfermeira, future.json()["task"]["id"], 0, "Levar exames.")
        assert tomorrow.status_code == 409 and tomorrow.json() == {"error": "window-closed"}

        clock.advance(days=2)  # quarta 09:00: a de segunda vira anteontem; a de terça, ontem
        enfermeira = login(app, "enfermeira")
        rows_tuesday = tasks_of(enfermeira, "2026-12-08")
        yesterday = rows_tuesday["Rui Fictício 20:00"]
        assert saved(note(enfermeira, yesterday["id"], 0, "Ontem: deitado."))["taskNote"]
        old = note(enfermeira, night["id"], 0, "Anteontem.")
        assert old.status_code == 409 and old.json() == {"error": "window-closed"}


def test_us2_fr006_fr007_fr008_fr009_rastro_conflito_e_reenvio(tmp_path):
    """US2: cada mudança fica nos Logs com o texto anterior e o novo, pelo residente; versão
    velha recebe o aviso padrão; o mesmo envio repetido não grava de novo; corpo inválido é 400."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        assign(enfermeira, rui, "Sinais vitais", ["20:00"])
        night = tasks_of(enfermeira)["Rui Fictício 20:00"]

        first = rid()
        saved(note(enfermeira, night["id"], 0, "A", request_id=first))
        replay = saved(note(enfermeira, night["id"], 0, "Outro texto", request_id=first))
        assert (replay["notes"], replay["noteVersion"]) == ("A", 1)  # FR-009: nada regravado
        stale = note(enfermeira, night["id"], 0, "Velho")
        assert stale.status_code == 409
        assert stale.json() == {"error": "task-changed", "noteVersion": 1}  # FR-008
        saved(note(enfermeira, night["id"], 1, "B"))
        saved(note(enfermeira, night["id"], 2, None))  # null também remove

        for body, field, reason in (
            ({"requestId": "x", "version": 3, "text": "C"}, "requestId", "invalid"),
            ({"requestId": rid(), "version": "3", "text": "C"}, "version", "invalid"),
            ({"requestId": rid(), "version": 3, "text": 7}, "text", "invalid"),
            ({"requestId": rid(), "version": 3, "text": "x" * 501}, "text", "too-long"),
        ):
            response = enfermeira.post(f"/api/care/tasks/{night['id']}/note", json=body)
            assert response.status_code == 400, response.text
            assert response.json() == {"error": "invalid-field", "field": field, "reason": reason}
        missing = note(enfermeira, str(uuid.uuid4()), 0, "C")
        assert missing.status_code == 404

        gestora = login(app, "gestora")
        events = gestora.get(f"/api/logs?kind=care&resident={rui}&limit=200").json()["events"]
        changed = [e for e in events if e["type"] == "task_note_changed"]
        assert [e["detail"] for e in changed] == [  # do mais recente ao mais antigo
            {"before": "B", "after": None},
            {"before": "A", "after": "B"},
            {"before": None, "after": "A"},
        ]
        assert {e["actor"]["name"] for e in changed} == {NURSE}
        assert {e["resident"]["name"] for e in changed} == {"Rui Fictício"}
        assert {e["template"]["name"] for e in changed} == {"Sinais vitais"}


def test_fr010_fr012_orientacao_valendo_fica_no_registro(tmp_path):
    """FR-012: concluir ou marcar não realizado guarda a orientação que valia (texto e origem);
    mudar a associação depois não muda o que foi guardado nem a observação deste horário
    (FR-010); desfazer o não realizado apaga a fotografia."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        item = assign(enfermeira, rui, "Sinais vitais", ["10:00", "20:00"], notes="Aferir sentado.")
        rows = tasks_of(enfermeira)
        morning, night = rows["Rui Fictício 10:00"], rows["Rui Fictício 20:00"]
        assert detail(enfermeira, morning["id"])["guidance"] is None  # ainda não atendido
        saved(note(enfermeira, night["id"], 0, "Aferir deitado."))

        for task_id in (morning["id"], night["id"]):
            assert enfermeira.post(f"/api/care/tasks/{task_id}/start").status_code == 200
        done = enfermeira.post(
            f"/api/care/tasks/{morning['id']}/complete", json={"requestId": rid(), "values": VALUES}
        )
        assert done.status_code == 200, done.text
        guidance = done.json()["task"]["guidance"]
        assert guidance == {"text": "Aferir sentado.", "source": "assignment"}

        edited = enfermeira.put(
            f"/api/care/assignments/{item['id']}",
            json={
                "requestId": rid(),
                "version": item["version"],
                "startsOn": "2026-12-07",
                "endsOn": None,
                "notes": "Aferir em pé.",
                "schedules": [{"kind": "daily", "times": ["10:00", "20:00"]}],
            },
        )
        assert edited.status_code == 200, edited.text
        assert detail(enfermeira, morning["id"])["guidance"]["text"] == "Aferir sentado."
        assert tasks_of(enfermeira)["Rui Fictício 20:00"]["notes"] == "Aferir deitado."

        skipped = enfermeira.post(
            f"/api/care/tasks/{night['id']}/skip",
            json={"requestId": rid(), "reason": "asleep", "note": None},
        )
        assert skipped.status_code == 200, skipped.text
        task = skipped.json()["task"]
        assert task["guidance"] == {"text": "Aferir deitado.", "source": "task"}
        undone = enfermeira.post(
            f"/api/care/tasks/{night['id']}/undo-skip",
            json={"requestId": rid(), "version": task["version"]},
        )
        assert undone.status_code == 200, undone.text
        assert undone.json()["task"]["guidance"] is None
        assert undone.json()["task"]["notes"] == "Aferir deitado."  # a observação continua


def test_us3_observacao_na_atividade_pontual(tmp_path):
    """US3: a atividade pontual aceita a observação deste horário (única, sem "substitui"); a
    pontual cancelada fica fechada."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        joao = new_resident(enfermeira, "João Fictício")
        added = enfermeira.post(
            "/api/care/tasks",
            json={
                "requestId": rid(),
                "residentId": joao,
                "when": {"date": "2026-12-07", "time": "16:00"},
                "title": "Acompanhar ao médico",
            },
        )
        assert added.status_code == 201, added.text
        task = added.json()["task"]
        assert (task["notes"], task["taskNote"], task["noteVersion"]) == (None, None, 0)
        with_note = saved(note(enfermeira, task["id"], 0, "Levar os exames de sangue."))
        assert with_note["taskNote"]["replaces"] is False
        assert tasks_of(enfermeira)["João Fictício 16:00"]["notes"] == "Levar os exames de sangue."

        cancelled = enfermeira.post(
            f"/api/care/tasks/{task['id']}/cancel",
            json={"requestId": rid(), "reason": "Consulta remarcada"},
        )
        assert cancelled.status_code == 200, cancelled.text
        late = note(enfermeira, task["id"], 1, "Depois de cancelar.")
        assert late.status_code == 409 and late.json() == {"error": "task-closed"}
