"""Contratos travados de 012-rotina-cuidados (servidor). Não editar: a implementação cumpre.

Só a interface HTTP pública, com os fakes em memória do acesso (004), dos residentes (006), dos
logs (009), do catálogo (010), das associações (011) e das tarefas (012). Formato em
contracts/routine-api.md; regras em logic/tasks.md e logic/record.md. O relógio é o `FakeClock`
da 004: 2026-12-07 12:00 UTC = segunda-feira, 09:00 em São Paulo (fuso da casa). Nenhuma
requisição acontece entre os avanços do relógio: as tarefas existem sem ninguém abrir o painel.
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
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore, InMemoryLogsStore011
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.logs_fakes_009 import InMemoryLogsStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore
from tests.contracts.task_fakes_012 import InMemoryTaskStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
ANA = "Ana Cuidadora"
BRUNO = "Bruno Cuidador"
VALUES = {  # "Sinais vitais" pronto: temperatura 35 a 36,9 (decimal); o resto dentro da faixa
    "temperature": "38.2",
    "heartRate": 72,
    "respiratoryRate": 16,
    "saturation": 97,
    "systolic": "120",
    "diastolic": "80",
}
NO_COUNTS = {"pending": 0, "late": 0, "inProgress": 0, "done": 0, "skipped": 0, "cancelled": 0}


@contextmanager
def started(tmp_path, *, care_enabled: bool = True):
    accounts = InMemoryAccessStore()
    for username, role, name in (
        ("gestora", "gestor", "Gestora Fictícia"),
        ("enfermeira", "enfermeiro", "Enfermeira Fictícia"),
        ("cuidador", "cuidador", ANA),
        ("cuidador2", "cuidador", BRUNO),
    ):
        accounts.seed_account(username, PASSWORD, full_name=name, role=role, must_change=False)
    residents = InMemoryResidentsStore()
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
        residents=ResidentsSettings(store=residents, files=InMemoryFileStorage(), enabled=True),
        care=CareSettings(
            store=care,
            enabled=care_enabled,
            assignments=InMemoryAssignmentStore(care),
            tasks=InMemoryTaskStore(care),
        ),
        logs=LogsSettings(
            store=InMemoryLogsStore011(InMemoryLogsStore(accounts, residents), care, residents)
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


def template(client: TestClient, name: str) -> dict:
    response = client.get("/api/care/templates")
    assert response.status_code == 200, response.text
    return next(t for t in response.json()["templates"] if t["name"] == name)


def assign(client: TestClient, resident_id: str, template_id: str, times: list[str]) -> dict:
    body = {
        "requestId": rid(),
        "templateId": template_id,
        "schedules": [{"kind": "daily", "times": times}],
    }
    response = client.post(f"/api/care/residents/{resident_id}/assignments", json=body)
    assert response.status_code == 201, response.text
    return response.json()["assignment"]


def routine(client: TestClient, day: str | None = None) -> dict:
    url = "/api/care/routine" + (f"?date={day}" if day else "")
    response = client.get(url)
    assert response.status_code == 200, response.text
    return response.json()


def rows(day: dict) -> list[tuple[str, str]]:
    return [(t["time"], t["status"]) for t in day["tasks"]]


def act(client: TestClient, task_id: str, action: str, **body):
    return client.post(f"/api/care/tasks/{task_id}/{action}", json=body)


def complete(client: TestClient, task_id: str, values: dict, request_id: str | None = None):
    return act(client, task_id, "complete", requestId=request_id or rid(), values=values)


def test_us1_fr003_fr004_fr005_fr008_fr010_tarefas_do_dia_sem_ninguem_abrir(tmp_path):
    """US1: tarefas gravadas por horário, só depois de associar; previsão nos dias futuros;
    Atrasado 30 min depois do horário; ontem continua com as mesmas tarefas."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira, "Maria Fictícia")
        joao = new_resident(enfermeira, "João Fictício")
        assign(enfermeira, maria, template(enfermeira, "Sinais vitais")["id"], ["14:00", "07:00"])
        assign(enfermeira, joao, template(enfermeira, "Glicemia")["id"], ["08:00"])

        cuidador = login(app, "cuidador")
        today = routine(cuidador)
        assert today["date"] == today["today"] == "2026-12-07" and today["forecast"] is False
        # FR-005: 07:00 e 08:00 de hoje passaram antes de associar (09:00): não nascem.
        assert [
            (t["time"], t["resident"]["name"], t["template"]["name"]) for t in today["tasks"]
        ] == [("14:00", "Maria Fictícia", "Sinais vitais")]
        first = today["tasks"][0]
        assert first["status"] == "pending" and first["canStart"] is True and first["id"]
        assert first["resident"]["id"] == maria and first["template"]["version"] == 1
        assert today["permissions"] == {"canRelease": False, "canAssign": False}
        assert routine(enfermeira)["permissions"] == {"canRelease": True, "canAssign": True}

        ahead = routine(cuidador, "2026-12-08")  # FR-010: amanhã é previsão, só leitura
        assert ahead["forecast"] is True
        assert [(t["time"], t["resident"]["name"]) for t in ahead["tasks"]] == [
            ("07:00", "Maria Fictícia"),
            ("08:00", "João Fictício"),
            ("14:00", "Maria Fictícia"),
        ]
        assert all(t["id"] is None and t["canStart"] is False for t in ahead["tasks"])

        clock.advance(hours=22, minutes=29)  # terça 07:29, ninguém abriu nada desde segunda
        cuidador = login(app, "cuidador")  # a sessão da 004 expira por inatividade (R-014)
        tuesday = routine(cuidador)
        assert tuesday["date"] == "2026-12-08" and tuesday["forecast"] is False
        assert rows(tuesday) == [("07:00", "pending"), ("08:00", "pending"), ("14:00", "pending")]
        clock.advance(minutes=2)  # 07:31: o das 07:00 passou da tolerância de 30 min (FR-008)
        tuesday = routine(cuidador)
        assert rows(tuesday) == [("07:00", "late"), ("08:00", "pending"), ("14:00", "pending")]
        assert tuesday["counts"] == {**NO_COUNTS, "pending": 2, "late": 1}

        monday = routine(cuidador, "2026-12-07")
        assert rows(monday) == [("14:00", "late")]
        assert monday["tasks"][0]["id"] == first["id"]  # a mesma tarefa gravada, não recalculada


def test_us2_fr013_fr019_fr020_fr022_fr023_iniciar_registrar_e_concluir_com_alerta(tmp_path):
    """US2: iniciar reserva; obrigatório e tipo validados; fora da faixa salva com alerta;
    horário real gravado; reenvio não duplica; Logs com o residente."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        ana = new_resident(enfermeira, "Ana Fictícia")
        assign(enfermeira, ana, template(enfermeira, "Sinais vitais")["id"], ["14:00"])
        cuidador = login(app, "cuidador")
        task_id = routine(cuidador)["tasks"][0]["id"]

        began = act(cuidador, task_id, "start")
        assert began.status_code == 200, began.text
        task = began.json()["task"]
        assert task["status"] == "in_progress" and task["mine"] is True
        assert task["holder"] == {"name": ANA, "since": "2026-12-07T09:00"}
        assert [f["key"] for f in task["fields"]] == list(VALUES)  # FR-019: versão da tarefa
        assert task["record"] is None and task["permissions"]["canComplete"] is True

        missing = complete(cuidador, task_id, {**VALUES, "saturation": None})
        assert missing.status_code == 400
        assert missing.json() == {
            "error": "invalid-field",
            "field": "values.saturation",
            "reason": "required",
        }
        wrong = complete(cuidador, task_id, {**VALUES, "heartRate": "setenta"})
        assert wrong.status_code == 400
        assert wrong.json() == {
            "error": "invalid-field",
            "field": "values.heartRate",
            "reason": "invalid",
        }

        clock.advance(minutes=3)  # 09:03: antes do horário agendado (14:00) é permitido
        request_id = rid()
        done = complete(cuidador, task_id, VALUES, request_id)
        assert done.status_code == 200, done.text
        task = done.json()["task"]
        assert task["status"] == "done" and task["alert"] is True and task["holder"] is None
        record = task["record"]
        assert record["values"] == VALUES
        assert record["alerts"] == {"temperature": "high"}  # FR-020: salvo mesmo fora da faixa
        assert record["by"] == {"name": ANA} and record["at"] == "2026-12-07T09:03"  # FR-022
        assert record["lateRecord"] is False

        again = complete(cuidador, task_id, VALUES, request_id)  # FR-023: mesmo envio
        assert again.status_code == 200 and again.json()["task"]["record"] == record
        closed = act(cuidador, task_id, "start")
        assert closed.status_code == 409 and closed.json() == {"error": "task-closed"}
        assert [(t["status"], t["alert"]) for t in routine(cuidador)["tasks"]] == [("done", True)]

        gestora = login(app, "gestora")
        events = gestora.get("/api/logs?kind=care&limit=200").json()["events"]
        mine = [e for e in events if e["resident"] and e["resident"]["id"] == ana]
        assert [e["type"] for e in mine] == ["task_completed", "task_started", "assignment_created"]
        assert all(e["template"]["name"] == "Sinais vitais" for e in mine)
        assert [e["actor"]["name"] for e in mine[:2]] == [ANA, ANA]


def test_us3_fr013_fr014_fr015_fr016_fr018_reserva_expira_renova_e_liberacao(tmp_path):
    """US3: a reserva trava para os outros; renovar estende; expira com 15 min sem atividade;
    quem perdeu a reserva não conclui por cima; enfermeiro libera; cuidador não libera a alheia."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        lia = new_resident(enfermeira, "Lia Fictícia")
        assign(enfermeira, lia, template(enfermeira, "Sinais vitais")["id"], ["14:00"])
        a = login(app, "cuidador")
        b = login(app, "cuidador2")
        task_id = routine(a)["tasks"][0]["id"]
        taken_by_ana = {"error": "task-taken", "holder": {"name": ANA}, "since": "2026-12-07T09:00"}

        assert act(a, task_id, "start").status_code == 200
        for action, body in (
            ("start", {}),
            ("complete", {"requestId": rid(), "values": VALUES}),
            ("skip", {"requestId": rid(), "reason": "refused"}),
        ):
            response = act(b, task_id, action, **body)
            assert response.status_code == 409 and response.json() == taken_by_ana, action
        refused = act(b, task_id, "release")
        assert refused.status_code == 403 and refused.json() == {"error": "forbidden"}
        row = routine(b)["tasks"][0]
        assert (row["status"], row["mine"], row["canStart"]) == ("in_progress", False, False)
        assert row["holder"] == {"name": ANA, "since": "2026-12-07T09:00"}

        clock.advance(minutes=10)
        assert act(a, task_id, "start").status_code == 200  # renova (mesmo dono)
        clock.advance(minutes=10)  # 20 min do início, 10 da renovação: ainda de Ana
        assert act(b, task_id, "start").json() == taken_by_ana
        clock.advance(minutes=6)  # 16 min sem atividade: expirou (FR-015)
        took = act(b, task_id, "start")
        assert took.status_code == 200 and took.json()["task"]["holder"]["name"] == BRUNO

        lost = complete(a, task_id, VALUES)  # FR-018: não conclui por cima de Bruno
        assert lost.status_code == 409
        assert lost.json() == {
            "error": "task-taken",
            "holder": {"name": BRUNO},
            "since": "2026-12-07T09:26",
        }

        freed = act(enfermeira, task_id, "release")  # FR-016: enfermeiro libera a alheia
        assert freed.status_code == 200 and freed.json()["task"]["status"] == "pending"
        done = complete(a, task_id, VALUES)
        assert done.status_code == 200 and done.json()["task"]["record"]["by"] == {"name": ANA}

        gestora = login(app, "gestora")
        events = gestora.get("/api/logs?kind=care&limit=200").json()["events"]
        released = [e for e in events if e["type"] == "task_released"]
        assert [e["actor"]["name"] for e in released] == ["Enfermeira Fictícia"]
        starts = [e for e in events if e["type"] == "task_started"]
        assert [e["actor"]["name"] for e in starts] == [BRUNO, ANA]  # renovar não registra


def test_us6_fr027_fr028_mudancas_so_nas_pendentes_futuras(tmp_path):
    """US6: mudar horário, pausar, retomar, atualizar versão e arquivar só mexem nas
    pendentes futuras; em atendimento e concluídas ficam como estão; um horário, uma tarefa."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        rui = new_resident(enfermeira, "Rui Fictício")
        vitals = template(enfermeira, "Sinais vitais")
        item = assign(enfermeira, rui, vitals["id"], ["14:00", "20:00"])
        path = f"/api/care/assignments/{item['id']}"
        late_task = routine(cuidador)["tasks"][1]["id"]
        assert act(cuidador, late_task, "start").status_code == 200  # 20:00 em atendimento

        edited = enfermeira.put(
            path,
            json={
                "requestId": rid(),
                "version": 1,
                "startsOn": "2026-12-07",
                "endsOn": None,
                "notes": None,
                "schedules": [{"kind": "daily", "times": ["15:00", "20:00"]}],
            },
        )
        assert edited.status_code == 200, edited.text
        assert rows(routine(cuidador)) == [
            ("14:00", "cancelled"),
            ("15:00", "pending"),
            ("20:00", "in_progress"),
        ]

        paused = enfermeira.post(f"{path}/pause", json={"requestId": rid(), "version": 2})
        assert paused.status_code == 200, paused.text
        assert rows(routine(cuidador)) == [
            ("14:00", "cancelled"),
            ("15:00", "cancelled"),
            ("20:00", "in_progress"),
        ]
        resumed = enfermeira.post(f"{path}/resume", json={"requestId": rid(), "version": 3})
        assert resumed.status_code == 200, resumed.text
        assert rows(routine(cuidador)) == [
            ("14:00", "cancelled"),
            ("15:00", "pending"),  # volta a mesma tarefa: nenhum horário duplicado (FR-006)
            ("20:00", "in_progress"),
        ]

        definition = {
            "name": vitals["name"],
            "description": "Aferir sentado.",
            "fields": vitals["fields"],
        }
        saved = enfermeira.put(
            f"/api/care/templates/{vitals['id']}",
            json={"requestId": rid(), "version": 1, "definition": definition},
        )
        assert saved.status_code == 200, saved.text
        updated = enfermeira.post(f"{path}/update-version", json={"requestId": rid(), "version": 4})
        assert updated.status_code == 200, updated.text
        versions = {t["time"]: t["template"]["version"] for t in routine(cuidador)["tasks"]}
        assert versions == {"14:00": 1, "15:00": 2, "20:00": 1}  # só a pendente futura muda

        assert complete(cuidador, late_task, VALUES).status_code == 200
        archived = enfermeira.post(
            f"/api/residents/{rui}/archive", json={"requestId": rid(), "version": 1}
        )
        assert archived.status_code == 200, archived.text
        assert rows(routine(cuidador)) == [
            ("14:00", "cancelled"),
            ("15:00", "cancelled"),  # FR-028
            ("20:00", "done"),
        ]
        reactivated = enfermeira.post(
            f"/api/residents/{rui}/reactivate", json={"requestId": rid(), "version": 2}
        )
        assert reactivated.status_code == 200, reactivated.text
        assert rows(routine(cuidador)) == [
            ("14:00", "cancelled"),
            ("15:00", "pending"),
            ("20:00", "done"),
        ]


def test_us4_us5_us7_fr021_fr024_fr025_fr026_fr030_fr032_nao_realizado_atraso_correcao(tmp_path):
    """US4/US5/US7 e Constitution I: não realizado com motivo e desfazer; registro atrasado até o
    fim do dia seguinte; correção com histórico; permissões no servidor; registros do residente."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        a = login(app, "cuidador")
        b = login(app, "cuidador2")
        bia = new_resident(enfermeira, "Bia Fictícia")
        assign(enfermeira, bia, template(enfermeira, "Sinais vitais")["id"], ["14:00", "22:00"])
        afternoon, night = (t["id"] for t in routine(a)["tasks"])

        other = act(a, afternoon, "skip", requestId=rid(), reason="other")
        assert other.status_code == 400
        assert other.json() == {"error": "invalid-field", "field": "note", "reason": "required"}
        bogus = act(a, afternoon, "skip", requestId=rid(), reason="bogus")
        assert bogus.json() == {"error": "invalid-field", "field": "reason", "reason": "invalid"}
        skipped = act(a, afternoon, "skip", requestId=rid(), reason="refused", note="  Não  quis ")
        assert skipped.status_code == 200, skipped.text
        task = skipped.json()["task"]
        assert task["status"] == "skipped"
        assert task["skip"] == {
            "reason": "refused",
            "note": "Não quis",
            "by": {"name": ANA},
            "at": "2026-12-07T09:00",
        }
        denied = act(b, afternoon, "undo-skip", requestId=rid(), version=task["version"])
        assert denied.status_code == 403 and denied.json() == {"error": "forbidden"}
        undone = act(a, afternoon, "undo-skip", requestId=rid(), version=task["version"])
        assert undone.status_code == 200 and undone.json()["task"]["status"] == "pending"

        clock.advance(hours=21)  # terça 06:00: o das 22:00 de segunda ainda pode ser registrado
        a = login(app, "cuidador")  # nova sessão depois do avanço longo (R-014)
        late = complete(a, night, VALUES)
        assert late.status_code == 200, late.text
        assert late.json()["task"]["record"]["lateRecord"] is True  # FR-021
        assert rows(routine(a, "2026-12-07")) == [("14:00", "late"), ("22:00", "done")]

        clock.advance(hours=18, minutes=1)  # quarta 00:01: a janela da segunda fechou
        a, b = login(app, "cuidador"), login(app, "cuidador2")  # novas sessões (R-014)
        enfermeira = login(app, "enfermeira")
        for action, body in (("start", {}), ("complete", {"requestId": rid(), "values": VALUES})):
            response = act(a, afternoon, action, **body)
            assert response.status_code == 409 and response.json() == {"error": "window-closed"}
        assert act(a, afternoon, "skip", requestId=rid(), reason="away").status_code == 200

        version = a.get(f"/api/care/tasks/{night}").json()["task"]["version"]
        fixed_values = {**VALUES, "temperature": "36.2"}
        forbidden = act(b, night, "correct", requestId=rid(), version=version, values=fixed_values)
        assert forbidden.status_code == 403  # FR-026: só autor, enfermeiro ou gestor
        fixed = act(a, night, "correct", requestId=rid(), version=version, values=fixed_values)
        assert fixed.status_code == 200, fixed.text
        task = fixed.json()["task"]
        assert task["alert"] is False and task["record"]["alerts"] == {}
        assert task["record"]["values"]["temperature"] == "36.2"
        assert task["corrections"] == [
            {
                "at": "2026-12-09T00:01",
                "by": {"name": ANA},
                "changes": [
                    {
                        "key": "temperature",
                        "label": "Temperatura",
                        "before": "38.2",
                        "after": "36.2",
                    }
                ],
            }
        ]
        stale = act(enfermeira, night, "correct", requestId=rid(), version=version, values=VALUES)
        assert stale.status_code == 409
        assert stale.json() == {"error": "task-changed", "version": task["version"]}

        records = enfermeira.get(f"/api/care/residents/{bia}/records").json()  # FR-030
        assert [(r["time"], r["status"], r["by"]["name"]) for r in records["records"]] == [
            ("14:00", "skipped", ANA),
            ("22:00", "done", ANA),
        ]
        assert records["next"] is None

        anonymous = TestClient(app, headers={"Origin": ORIGIN})
        assert anonymous.get("/api/care/routine").status_code == 401

    with started(tmp_path, care_enabled=False) as (app, _clock):
        gestora = login(app, "gestora")
        response = gestora.get("/api/care/routine")
        assert response.status_code == 503 and response.json() == {"error": "care-unavailable"}
