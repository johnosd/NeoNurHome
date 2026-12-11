"""Contratos travados de 014-painel-rotinas-visao-geral (servidor). Não editar.

A implementação cumpre os testes; os testes não se ajustam a ela.

Só a interface HTTP pública (`GET /api/care/routine/summary`), com os fakes em memória de
004/006/009/010/011/012/013. Formato em contracts/summary-api.md; regras em logic/summary.md.
Relógio: `FakeClock` da 004; 2026-12-07 12:00 UTC = segunda 09:00 em São Paulo. O "hoje" dos
testes é a terça 2026-12-08, 12:00 locais (27 horas depois de criar as associações), com ontem =
segunda. Sessões expiram com 30 minutos parados: depois de cada avanço longo, entra-se de novo.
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
VALUES = {  # "Sinais vitais" pronto, tudo dentro da faixa
    "temperature": "36.5",
    "heartRate": 72,
    "respiratoryRate": 16,
    "saturation": 97,
    "systolic": "120",
    "diastolic": "80",
}
KEYS = {"day", "date", "today", "nowAt", "total", "counts", "hours", "pause", "previousLate"}
ZERO = {"done": 0, "open": 0, "late": 0, "skipped": 0}


@contextmanager
def started(tmp_path, *, care_enabled: bool = True):
    accounts = InMemoryAccessStore()
    for username, role, name in (
        ("gestora", "gestor", "Gestora Fictícia"),
        ("enfermeira", "enfermeiro", "Enfermeira Fictícia"),
        ("cuidador", "cuidador", "Ana Cuidadora"),
    ):
        accounts.seed_account(username, PASSWORD, full_name=name, role=role, must_change=False)
    residents = InMemoryResidentsStore()
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    tasks = InMemoryNoteTaskStore(care, assignments)
    clock = FakeClock()
    static = tmp_path / "dist"
    static.mkdir(parents=True, exist_ok=True)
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
        care=CareSettings(store=care, enabled=care_enabled, assignments=assignments, tasks=tasks),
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


def assign(client: TestClient, resident_id: str, times: list[str]) -> None:
    templates = client.get("/api/care/templates").json()["templates"]
    template = next(t["id"] for t in templates if t["name"] == "Sinais vitais")
    response = client.post(
        f"/api/care/residents/{resident_id}/assignments",
        json={
            "requestId": rid(),
            "templateId": template,
            "schedules": [{"kind": "daily", "times": times}],
        },
    )
    assert response.status_code == 201, response.text


def act(client: TestClient, task_id: str, action: str, **body):
    response = client.post(f"/api/care/tasks/{task_id}/{action}", json=body)
    assert response.status_code == 200, response.text
    return response


def summary(client: TestClient, day: str | None = None) -> dict:
    response = client.get("/api/care/routine/summary" + (f"?day={day}" if day else ""))
    assert response.status_code == 200, response.text
    return response.json()


def by_time(client: TestClient, day: str) -> dict[str, dict]:
    tasks = client.get(f"/api/care/routine?date={day}").json()["tasks"]
    return {f"{t['resident']['name']} {t['time']}": t for t in tasks}


def scenario(app, clock) -> dict:
    """Segunda 09:00: Rui às 05:30, 10:00, 11:00, 14:00 e 23:00; Eva às 14:00. Terça 12:00:
    05:30 concluída (fora de 6h-22h), 10:00 não realizada, 11:00 atrasada, 14:00 e 23:00 abertas,
    14:00 da Eva em atendimento, e uma atividade pontual das 15:00 cancelada."""
    enfermeira = login(app, "enfermeira")
    rui = new_resident(enfermeira, "Rui Fictício")
    eva = new_resident(enfermeira, "Eva Fictícia")
    assign(enfermeira, rui, ["05:30", "10:00", "11:00", "14:00", "23:00"])
    assign(enfermeira, eva, ["14:00"])
    clock.advance(hours=27)  # terça 12:00 locais
    enfermeira = login(app, "enfermeira")
    cuidador = login(app, "cuidador")
    today = by_time(enfermeira, "2026-12-08")
    act(cuidador, today["Rui Fictício 05:30"]["id"], "start")
    act(
        cuidador,
        today["Rui Fictício 05:30"]["id"],
        "complete",
        requestId=rid(),
        values=VALUES,
    )
    act(cuidador, today["Rui Fictício 10:00"]["id"], "skip", requestId=rid(), reason="refused")
    act(cuidador, today["Eva Fictícia 14:00"]["id"], "start")
    pontual = enfermeira.post(
        "/api/care/tasks",
        json={
            "requestId": rid(),
            "residentId": rui,
            "when": {"date": "2026-12-08", "time": "15:00"},
            "title": "Médico",
        },
    )
    assert pontual.status_code == 201, pontual.text
    act(
        enfermeira,
        pontual.json()["task"]["id"],
        "cancel",
        requestId=rid(),
        reason="Não precisa mais",
    )
    return {"enfermeira": enfermeira, "cuidador": cuidador, "rui": rui, "eva": eva}


def test_us1_fr005_fr006_fr007_fr009_fr012_numeros_e_horas_batem_com_a_rotina(tmp_path):
    """US1: cada tarefa conta uma vez pela situação da Rotina; os números iguais ao resumo da
    Rotina do dia; as colunas somam os números; a hora é a agendada no fuso da casa; o eixo
    cobre 6h-22h e se estende às tarefas das 05:30 e das 23:00; cancelada fica fora."""
    with started(tmp_path) as (app, clock):
        people = scenario(app, clock)
        gestora = login(app, "gestora")
        found = summary(gestora)
        assert set(found) == KEYS
        assert (found["day"], found["date"], found["today"]) == (
            "today",
            "2026-12-08",
            "2026-12-08",
        )
        assert found["nowAt"] == "12:00"
        assert found["counts"] == {"done": 1, "open": 3, "late": 1, "skipped": 1, "cancelled": 1}
        assert found["total"] == 6  # cancelada fora (FR-005)

        routine = people["enfermeira"].get("/api/care/routine?date=2026-12-08").json()["counts"]
        assert found["counts"] == {  # FR-007: mesmo resumo da Rotina
            "done": routine["done"],
            "open": routine["pending"] + routine["inProgress"],
            "late": routine["late"],
            "skipped": routine["skipped"],
            "cancelled": routine["cancelled"],
        }

        hours = found["hours"]
        assert [h["hour"] for h in hours] == list(range(5, 24))  # FR-012: 5h..23h, contínuo
        assert {h["hour"]: h for h in hours}[5] == {"hour": 5, **ZERO, "done": 1}
        assert {h["hour"]: h for h in hours}[10] == {"hour": 10, **ZERO, "skipped": 1}
        assert {h["hour"]: h for h in hours}[11] == {"hour": 11, **ZERO, "late": 1}
        assert {h["hour"]: h for h in hours}[14] == {"hour": 14, **ZERO, "open": 2}
        assert {h["hour"]: h for h in hours}[23] == {"hour": 23, **ZERO, "open": 1}
        for status in ("done", "open", "late", "skipped"):  # FR-006: colunas somam os números
            assert sum(h[status] for h in hours) == found["counts"][status]


def test_us4_fr009_fr024_ontem_e_atrasos_que_ficaram_de_ontem(tmp_path):
    """US4: `day=yesterday` conta as tarefas de ontem (ainda atrasadas dentro da janela), sem
    linha "agora"; em Hoje, `previousLate` conta as de ontem ainda atrasadas e não muda os
    números de Hoje; o eixo de ontem é 6h-23h."""
    with started(tmp_path) as (app, clock):
        people = scenario(app, clock)
        gestora = login(app, "gestora")
        today = summary(gestora)
        assert today["previousLate"] == 5  # Rui 10, 11, 14, 23 e Eva 14 de segunda, sem registro
        assert today["counts"]["late"] == 1  # FR-024: o aviso não altera os números de Hoje

        yesterday = summary(gestora, "yesterday")
        assert set(yesterday) == KEYS
        assert (yesterday["day"], yesterday["date"], yesterday["today"]) == (
            "yesterday",
            "2026-12-07",
            "2026-12-08",
        )
        assert yesterday["nowAt"] is None and yesterday["previousLate"] is None
        assert yesterday["counts"] == {
            "done": 0,
            "open": 0,
            "late": 5,
            "skipped": 0,
            "cancelled": 0,
        }
        assert yesterday["total"] == 5
        assert [h["hour"] for h in yesterday["hours"]] == list(range(6, 24))
        routine = people["enfermeira"].get("/api/care/routine?date=2026-12-07").json()["counts"]
        assert routine["late"] == yesterday["counts"]["late"]  # FR-007 também em Ontem


def test_us1_fr008_fr016_atraso_vem_30_minutos_depois_e_em_atendimento_conta_como_aberta(tmp_path):
    """US1/US3: o servidor decide o atraso (30 min depois do horário); a reserva ativa conta em
    Abertas e, solta, a tarefa volta a Em atraso. O frontend só lê estes números."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        assign(enfermeira, rui, ["10:00", "23:00"])
        clock.advance(hours=1, minutes=29)  # 10:29 (segunda)
        gestora = login(app, "gestora")
        before = summary(gestora)
        assert (before["counts"]["open"], before["counts"]["late"]) == (2, 0)

        clock.advance(minutes=2)  # 10:31: passou da tolerância de 30 min
        after = summary(gestora)
        assert (after["counts"]["open"], after["counts"]["late"]) == (1, 1)
        assert {h["hour"]: h for h in after["hours"]}[10]["late"] == 1

        cuidador = login(app, "cuidador")
        task = by_time(cuidador, "2026-12-07")["Rui Fictício 10:00"]
        act(cuidador, task["id"], "start")
        held = summary(gestora)
        assert (held["counts"]["open"], held["counts"]["late"]) == (2, 0)  # em atendimento = aberta
        act(cuidador, task["id"], "leave")
        released = summary(gestora)
        assert (released["counts"]["open"], released["counts"]["late"]) == (1, 1)


def test_us1_fr012_fr019_fr020_perfis_privacidade_erros_e_dia_vazio(tmp_path):
    """Constitution I e FR-019/FR-020: todo perfil logado lê o mesmo painel; o JSON tem só
    contagens (sem nome, id, cuidado ou observação); sem sessão 401; dia inválido 400; dia sem
    tarefas tem o eixo mínimo 6h-22h e zeros; Cuidados desligado responde 503."""
    with started(tmp_path) as (app, clock):
        people = scenario(app, clock)
        gestora = login(app, "gestora")
        readings = [
            summary(client) for client in (gestora, people["enfermeira"], people["cuidador"])
        ]
        assert readings[0] == readings[1] == readings[2]
        text = gestora.get("/api/care/routine/summary").text
        for forbidden in (
            "Rui",
            "Eva",
            "Fictício",
            "Sinais vitais",
            "Médico",
            people["rui"],
            people["eva"],
        ):
            assert forbidden not in text
        assert gestora.get("/api/care/routine/summary").headers["cache-control"] == "no-store"

        bogus = gestora.get("/api/care/routine/summary?day=tomorrow")
        assert bogus.status_code == 400
        assert bogus.json() == {"error": "invalid-field", "field": "day", "reason": "invalid"}
        anonymous = TestClient(app, headers={"Origin": ORIGIN})
        assert anonymous.get("/api/care/routine/summary").status_code == 401

    with started(tmp_path / "vazio") as (app, _clock):
        gestora = login(app, "gestora")
        empty = summary(gestora)
        assert empty["total"] == 0 and empty["previousLate"] == 0 and empty["pause"] is None
        assert empty["counts"] == {"done": 0, "open": 0, "late": 0, "skipped": 0, "cancelled": 0}
        assert [h["hour"] for h in empty["hours"]] == list(range(6, 23))
        assert all(
            (h["done"], h["open"], h["late"], h["skipped"]) == (0, 0, 0, 0) for h in empty["hours"]
        )

    with started(tmp_path / "desligado", care_enabled=False) as (app, _clock):
        response = login(app, "gestora").get("/api/care/routine/summary")
        assert response.status_code == 503 and response.json() == {"error": "care-unavailable"}
