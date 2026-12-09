"""Contratos travados de 011-associacao-cuidados (servidor). Não editar: a implementação cumpre.

Só a interface HTTP pública, com os fakes em memória do acesso (004), dos residentes (006), dos
logs (009), do catálogo (010) e das associações (011). Formato em contracts/assignments-api.md;
regras em logic/schedule.md e logic/assignments.md. O relógio é o `FakeClock` da 004:
2026-12-07 12:00 UTC = segunda-feira, 09:00 em São Paulo (fuso da casa).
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

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
DAILY = {"kind": "daily", "times": ["14:00", "07:00"]}  # fora de ordem de propósito


@contextmanager
def started(tmp_path, *, care_enabled: bool = True):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("gestora", "gestor"),
        ("enfermeira", "enfermeiro"),
        ("cuidador", "cuidador"),
    ):
        accounts.seed_account(username, PASSWORD, role=role, must_change=False)
    residents = InMemoryResidentsStore()
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    app = create_app(
        stage="preview",
        static_dir=static,
        access=AccessSettings(
            store=accounts,
            clock=FakeClock(),
            password_log_n=4,
            cookie_secure=False,
            allowed_origins=(ORIGIN,),
        ),
        residents=ResidentsSettings(store=residents, files=InMemoryFileStorage(), enabled=True),
        care=CareSettings(store=care, enabled=care_enabled, assignments=assignments),
        logs=LogsSettings(
            store=InMemoryLogsStore011(InMemoryLogsStore(accounts, residents), care, residents)
        ),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app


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


def assign(client: TestClient, resident_id: str, template_id: str, **body):
    payload = {"requestId": rid(), "templateId": template_id, "schedules": [DAILY], **body}
    return client.post(f"/api/care/residents/{resident_id}/assignments", json=payload)


def listed(client: TestClient, resident_id: str) -> dict:
    response = client.get(f"/api/care/residents/{resident_id}/assignments")
    assert response.status_code == 200, response.text
    return response.json()


def test_us1_fr005_fr006_fr007_fr012_fr025_associar_cuidado_com_horarios(tmp_path):
    """US1/AC1-AC4: enfermeiro associa um modelo disponível com horários; resumo e próximos."""
    with started(tmp_path) as app:
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira, "Maria Fictícia")
        vitals = template(enfermeira, "Sinais vitais")
        assert listed(enfermeira, maria) == {"assignments": [], "permissions": {"canEdit": True}}

        body = {"requestId": rid(), "templateId": vitals["id"], "schedules": [DAILY]}
        made = enfermeira.post(f"/api/care/residents/{maria}/assignments", json=body)
        assert made.status_code == 201, made.text
        item = made.json()["assignment"]
        assert item["residentId"] == maria
        assert item["template"] == {
            "id": vitals["id"],
            "name": "Sinais vitais",
            "version": 1,
            "latestVersion": 1,
            "active": True,
        }
        assert item["startsOn"] == "2026-12-07"  # início padrão: hoje (FR-007)
        assert item["endsOn"] is None and item["notes"] is None and item["status"] == "active"
        assert item["schedules"] == [
            {
                "kind": "daily",
                "times": ["07:00", "14:00"],
                "weekdays": [],
                "monthDays": [],
                "onDate": None,
            }
        ]
        assert item["summary"] == "Todos os dias às 07:00 e 14:00"  # FR-012
        assert item["next"] == [  # 09:00 de segunda: o das 07:00 de hoje já passou
            "2026-12-07T14:00",
            "2026-12-08T07:00",
            "2026-12-08T14:00",
            "2026-12-09T07:00",
            "2026-12-09T14:00",
        ]
        assert listed(enfermeira, maria)["assignments"] == [item]

        # FR-025: reenviar o mesmo envio não duplica e devolve a mesma associação.
        again = enfermeira.post(f"/api/care/residents/{maria}/assignments", json=body)
        assert again.status_code == 200 and again.json()["assignment"]["id"] == item["id"]
        assert len(listed(enfermeira, maria)["assignments"]) == 1

        # FR-006: um cuidado por residente.
        twice = assign(enfermeira, maria, vitals["id"])
        assert twice.status_code == 409 and twice.json() == {"error": "already-assigned"}

        # FR-005: modelo indisponível não pode ser associado.
        glicemia = template(enfermeira, "Glicemia")
        off = enfermeira.post(
            f"/api/care/templates/{glicemia['id']}/deactivate", json={"requestId": rid()}
        )
        assert off.status_code == 200
        refused = assign(enfermeira, maria, glicemia["id"])
        assert refused.status_code == 409 and refused.json() == {"error": "template-unavailable"}

        missing = assign(enfermeira, str(uuid.uuid4()), vitals["id"])
        assert missing.status_code == 404 and missing.json() == {"error": "not-found"}


def test_us2_fr008_fr009_fr010_fr011_fr013_varios_agendamentos_mes_curto_e_repetidos(tmp_path):
    """US2: vários agendamentos; dia 31 em fevereiro vira o último dia; horário repetido conta
    uma vez; erros de agendamento apontam o campo."""
    with started(tmp_path) as app:
        gestora = login(app, "gestora")
        joao = new_resident(gestora, "João Fictício")
        vitals = template(gestora, "Sinais vitais")
        schedules = [
            {"kind": "daily", "times": ["07:00"]},
            {"kind": "weekly", "weekdays": [2, 1], "times": ["08:00", "07:00"]},
            {"kind": "monthly", "monthDays": [31], "times": ["20:00"]},
        ]
        made = assign(gestora, joao, vitals["id"], startsOn="2027-02-27", schedules=schedules)
        assert made.status_code == 201, made.text
        item = made.json()["assignment"]
        assert item["status"] == "future"  # FR-014: começa depois de hoje
        assert item["schedules"][1] == {
            "kind": "weekly",
            "times": ["07:00", "08:00"],
            "weekdays": [1, 2],
            "monthDays": [],
            "onDate": None,
        }
        assert item["summary"] == (
            "Todos os dias às 07:00 · Segunda e terça às 07:00 e 08:00 · "
            "Todo dia 31 do mês às 20:00"
        )
        # 27/02/2027 é sábado; 28/02 é o último dia de fevereiro (vale o "31"); 01/03 é
        # segunda, e o 07:00 diário coincide com o 07:00 semanal: aparece uma vez só.
        assert item["next"] == [
            "2027-02-27T07:00",
            "2027-02-28T07:00",
            "2027-02-28T20:00",
            "2027-03-01T07:00",
            "2027-03-01T08:00",
        ]

        maria = new_resident(gestora, "Maria Fictícia")
        cases = [
            ({"schedules": []}, "schedules", "no-schedules"),
            ({"schedules": [{"kind": "daily", "times": []}]}, "schedules.0.times", "no-times"),
            (
                {"schedules": [{"kind": "daily", "times": ["07:00", "7:00"]}]},
                "schedules.0.times.1",
                "duplicate-time",
            ),
            (
                {"schedules": [{"kind": "daily", "times": ["24:00"]}]},
                "schedules.0.times.0",
                "invalid-time",
            ),
            (
                {"schedules": [{"kind": "weekly", "weekdays": [], "times": ["07:00"]}]},
                "schedules.0.weekdays",
                "no-days",
            ),
            (
                {"schedules": [{"kind": "once", "onDate": "2026-12-06", "times": ["07:00"]}]},
                "schedules.0.onDate",
                "past-date",
            ),
            ({"startsOn": "2026-12-10", "endsOn": "2026-12-09"}, "endsOn", "before-start"),
        ]
        for body, field, reason in cases:
            response = assign(gestora, maria, vitals["id"], **body)
            assert response.status_code == 400, (body, response.text)
            assert response.json() == {"error": "invalid-field", "field": field, "reason": reason}
        assert listed(gestora, maria)["assignments"] == []  # nada foi gravado


def test_us3_fr002_fr003_fr028_constitution_i_cuidador_so_consulta(tmp_path):
    """US3 e Constitution I: todos veem; cuidador não altera (recusa antes de olhar o corpo);
    sem sessão, 401; módulo desligado, 503; origem estranha, 403."""
    with started(tmp_path) as app:
        enfermeira = login(app, "enfermeira")
        ana = new_resident(enfermeira, "Ana Fictícia")
        vitals = template(enfermeira, "Sinais vitais")
        item = assign(enfermeira, ana, vitals["id"]).json()["assignment"]

        cuidador = login(app, "cuidador")
        seen = listed(cuidador, ana)
        assert seen["permissions"] == {"canEdit": False}
        assert [a["id"] for a in seen["assignments"]] == [item["id"]]
        assert cuidador.get(f"/api/care/assignments/{item['id']}").json()["assignment"] == item

        path = f"/api/care/assignments/{item['id']}"
        attempts = [
            ("post", f"/api/care/residents/{ana}/assignments", {"bogus": True}),
            ("put", path, {"bogus": True}),
            ("post", f"{path}/pause", {"requestId": rid(), "version": 1}),
            ("post", f"{path}/end", {"requestId": rid(), "version": 1}),
            ("post", f"{path}/update-version", {"requestId": rid(), "version": 1}),
            ("post", f"{path}/delete", {"requestId": rid()}),
        ]
        for method, url, body in attempts:
            response = getattr(cuidador, method)(url, json=body)
            assert response.status_code == 403, (url, response.text)
            assert response.json() == {"error": "forbidden"}
        assert listed(enfermeira, ana)["assignments"] == [item]  # nada mudou

        anonymous = TestClient(app, headers={"Origin": ORIGIN})
        assert anonymous.get(f"/api/care/residents/{ana}/assignments").status_code == 401
        stranger = enfermeira.post(
            f"{path}/pause",
            json={"requestId": rid(), "version": 1},
            headers={"Origin": "https://outro.test"},
        )
        assert stranger.status_code == 403
        assert stranger.json() == {"error": "origin-not-allowed"}

    with started(tmp_path, care_enabled=False) as app:
        gestora = login(app, "gestora")
        bia = new_resident(gestora, "Bia Fictícia")
        response = gestora.get(f"/api/care/residents/{bia}/assignments")
        assert response.status_code == 503 and response.json() == {"error": "care-unavailable"}


def test_us4_fr014_fr015_fr016_fr017_fr018_fr025_pausar_encerrar_excluir_e_conflito(tmp_path):
    """US4: pausa com retomada, conflito de versão, reenvio sem efeito, encerrar e reabrir,
    editar daqui para frente e excluir; residente arquivado não aceita alteração."""
    with started(tmp_path) as app:
        enfermeira = login(app, "enfermeira")
        lia = new_resident(enfermeira, "Lia Fictícia")
        vitals = template(enfermeira, "Sinais vitais")
        item = assign(enfermeira, lia, vitals["id"]).json()["assignment"]
        path = f"/api/care/assignments/{item['id']}"

        paused = enfermeira.post(
            f"{path}/pause", json={"requestId": rid(), "version": 1, "resumeOn": "2026-12-10"}
        )
        assert paused.status_code == 200, paused.text
        body = paused.json()["assignment"]
        assert body["status"] == "paused" and body["version"] == 2
        assert body["pausedOn"] == "2026-12-07" and body["resumeOn"] == "2026-12-10"
        assert body["next"][:2] == ["2026-12-10T07:00", "2026-12-10T14:00"]  # FR-015

        stale = enfermeira.post(f"{path}/resume", json={"requestId": rid(), "version": 1})
        assert stale.status_code == 409
        assert stale.json() == {"error": "assignment-changed", "version": 2}

        resume = {"requestId": rid(), "version": 2}
        resumed = enfermeira.post(f"{path}/resume", json=resume)
        assert resumed.status_code == 200 and resumed.json()["assignment"]["status"] == "active"
        replay = enfermeira.post(f"{path}/resume", json=resume)  # FR-025: mesmo envio
        assert replay.status_code == 200 and replay.json()["assignment"]["version"] == 3

        ended = enfermeira.post(f"{path}/end", json={"requestId": rid(), "version": 3})
        body = ended.json()["assignment"]
        assert body["status"] == "ended" and body["next"] == []  # FR-016
        reopened = enfermeira.post(f"{path}/reopen", json={"requestId": rid(), "version": 4})
        assert reopened.json()["assignment"]["status"] == "active"

        edited = enfermeira.put(
            path,
            json={
                "requestId": rid(),
                "version": 5,
                "startsOn": "2026-12-07",
                "endsOn": None,
                "notes": "  Aferir   sentado ",
                "schedules": [{"kind": "daily", "times": ["10:00"]}],
            },
        )
        assert edited.status_code == 200, edited.text
        body = edited.json()["assignment"]
        assert body["notes"] == "Aferir sentado" and body["version"] == 6
        assert body["summary"] == "Todos os dias às 10:00"
        assert body["next"][0] == "2026-12-07T10:00"  # FR-018: vale a partir de agora

        version = listed(enfermeira, lia)["assignments"][0]["version"]
        archived = enfermeira.post(
            f"/api/residents/{lia}/archive",
            json={"requestId": rid(), "version": 1},
        )
        assert archived.status_code == 200, archived.text
        blocked = enfermeira.post(f"{path}/pause", json={"requestId": rid(), "version": version})
        assert blocked.status_code == 409 and blocked.json() == {"error": "resident-archived"}
        assert (
            listed(enfermeira, lia)["assignments"][0]["version"] == version
        )  # preservada (FR-027)

        enfermeira.post(f"/api/residents/{lia}/reactivate", json={"requestId": rid(), "version": 2})
        gone = enfermeira.post(f"{path}/delete", json={"requestId": rid()})
        assert gone.status_code == 200 and gone.json() == {"deleted": True}
        assert listed(enfermeira, lia)["assignments"] == []
        assert enfermeira.get(path).status_code == 404


def test_us5_us6_fr019_fr020_fr022_fr023_fr029_versao_do_modelo_uso_e_logs(tmp_path):
    """US5/US6: editar o modelo não muda a versão do residente; atualizar é explícito; o
    catálogo conta o uso e recusa excluir modelo usado; Logs mostra residente e cuidado."""
    with started(tmp_path) as app:
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        glicemia = template(enfermeira, "Glicemia")
        assert glicemia["usedBy"] == 0
        item = assign(enfermeira, rui, glicemia["id"]).json()["assignment"]
        assert template(enfermeira, "Glicemia")["usedBy"] == 1  # FR-022

        definition = {
            "name": glicemia["name"],
            "description": "Aferir em jejum.",
            "fields": glicemia["fields"],
        }
        saved = enfermeira.put(
            f"/api/care/templates/{glicemia['id']}",
            json={"requestId": rid(), "version": 1, "definition": definition},
        )
        assert saved.status_code == 200 and saved.json()["template"]["version"] == 2

        path = f"/api/care/assignments/{item['id']}"
        body = enfermeira.get(path).json()["assignment"]
        assert body["template"]["version"] == 1 and body["template"]["latestVersion"] == 2
        assert body["version"] == 1  # FR-019: nada mudou sozinho

        updated = enfermeira.post(f"{path}/update-version", json={"requestId": rid(), "version": 1})
        assert updated.status_code == 200, updated.text
        body = updated.json()["assignment"]
        assert body["template"]["version"] == 2 and body["template"]["latestVersion"] == 2
        assert body["schedules"] == item["schedules"]  # FR-021

        blocked = enfermeira.post(
            f"/api/care/templates/{glicemia['id']}/delete", json={"requestId": rid()}
        )
        assert blocked.status_code == 409 and blocked.json() == {"error": "template-in-use"}

        gestora = login(app, "gestora")
        events = gestora.get("/api/logs?kind=care&limit=200").json()["events"]
        mine = [e for e in events if e["resident"] and e["resident"]["id"] == rui]
        assert [e["type"] for e in mine] == ["assignment_version_updated", "assignment_created"]
        assert all(e["resident"]["name"] == "Rui Fictício" for e in mine)
        assert all(e["template"]["name"] == "Glicemia" for e in mine)
        assert all(e["actor"]["name"] for e in mine)
        assert enfermeira.get("/api/logs").status_code == 403  # Logs continua só do gestor
