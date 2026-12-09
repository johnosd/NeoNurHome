"""Rotas das associações (011): casos complementares aos contratos travados.

Corpo malformado sem eco, `requestId`/`version` inválidos, residentes desligados, limites de
agendamentos, horários e observações, ação desconhecida e reenvio de exclusão.
"""

import uuid
from contextlib import contextmanager

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"


@contextmanager
def started(tmp_path, *, residents_enabled: bool = True):
    accounts = InMemoryAccessStore()
    accounts.seed_account("enfermeira", PASSWORD, role="enfermeiro", must_change=False)
    care = InMemoryCareStore()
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
        residents=ResidentsSettings(
            store=InMemoryResidentsStore(), files=InMemoryFileStorage(), enabled=residents_enabled
        ),
        care=CareSettings(store=care, enabled=True, assignments=InMemoryAssignmentStore(care)),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = TestClient(app, headers={"Origin": ORIGIN})
        login = client.post(
            "/api/access/login", json={"username": "enfermeira", "password": PASSWORD}
        )
        assert login.status_code == 200, login.text
        yield client


def rid() -> str:
    return str(uuid.uuid4())


def setup(client: TestClient) -> tuple[str, str]:
    made = client.post(
        "/api/residents", json={"requestId": rid(), "data": {"name": "Eva Fictícia"}}
    )
    assert made.status_code == 201, made.text
    templates = client.get("/api/care/templates").json()["templates"]
    vitals = next(t for t in templates if t["name"] == "Sinais vitais")
    return made.json()["resident"]["id"], vitals["id"]


def create(client, resident, template, **body):
    payload = {
        "requestId": rid(),
        "templateId": template,
        "schedules": [{"kind": "daily", "times": ["07:00"]}],
        **body,
    }
    return client.post(f"/api/care/residents/{resident}/assignments", json=payload)


def invalid(response, field: str, reason: str) -> None:
    assert response.status_code == 400, response.text
    assert response.json() == {"error": "invalid-field", "field": field, "reason": reason}


def test_corpo_malformado_e_recusado_sem_eco(tmp_path):
    with started(tmp_path) as client:
        resident, _ = setup(client)
        secret = "segredo-que-nao-volta"
        for raw in (b"{" + secret.encode(), b'["lista"]', b""):
            response = client.post(
                f"/api/care/residents/{resident}/assignments",
                content=raw,
                headers={"Content-Type": "application/json"},
            )
            invalid(response, "body", "invalid")
            assert secret not in response.text
            assert response.headers["Cache-Control"] == "no-store"


def test_request_id_versao_e_modelo_invalidos(tmp_path):
    with started(tmp_path) as client:
        resident, template = setup(client)
        invalid(create(client, resident, template, requestId="abc"), "requestId", "invalid")
        invalid(create(client, resident, "nao-e-uuid"), "templateId", "invalid")
        missing = create(client, resident, str(uuid.uuid4()))
        assert missing.status_code == 404 and missing.json() == {"error": "not-found"}
        item = create(client, resident, template).json()["assignment"]
        path = f"/api/care/assignments/{item['id']}"
        invalid(client.post(f"{path}/pause", json={"requestId": rid()}), "version", "invalid")
        invalid(
            client.post(f"{path}/pause", json={"requestId": rid(), "version": True}),
            "version",
            "invalid",
        )
        invalid(
            client.post(
                f"{path}/pause", json={"requestId": rid(), "version": 1, "resumeOn": "2026-12-07"}
            ),
            "resumeOn",
            "before-pause",
        )
        unknown = client.post(f"{path}/arquivar", json={"requestId": rid(), "version": 1})
        assert unknown.status_code == 404 and unknown.json() == {"error": "not-found"}
        assert client.get("/api/care/assignments/nao-e-uuid").status_code == 404


def test_limites_de_agendamentos_horarios_e_observacoes(tmp_path):
    with started(tmp_path) as client:
        resident, template = setup(client)
        eleven = [{"kind": "daily", "times": [f"{h:02d}:00"]} for h in range(11)]
        invalid(
            create(client, resident, template, schedules=eleven), "schedules", "too-many-schedules"
        )
        thirteen = [{"kind": "daily", "times": [f"{h:02d}:00" for h in range(13)]}]
        invalid(
            create(client, resident, template, schedules=thirteen),
            "schedules.0.times",
            "too-many-times",
        )
        invalid(create(client, resident, template, notes="a" * 501), "notes", "too-long")
        ten = [
            {"kind": "daily", "times": [f"{h:02d}:{m:02d}" for m in range(12)]} for h in range(10)
        ]
        made = create(client, resident, template, schedules=ten, notes="b" * 500)
        assert made.status_code == 201, made.text
        assert len(made.json()["assignment"]["schedules"]) == 10


def test_acao_sem_efeito_nao_muda_a_versao_e_exclusao_reenviada(tmp_path):
    with started(tmp_path) as client:
        resident, template = setup(client)
        item = create(client, resident, template).json()["assignment"]
        path = f"/api/care/assignments/{item['id']}"
        for action in ("resume", "reopen", "update-version"):
            same = client.post(f"{path}/{action}", json={"requestId": rid(), "version": 1})
            assert same.status_code == 200 and same.json()["assignment"]["version"] == 1
        body = {"requestId": rid()}
        assert client.post(f"{path}/delete", json=body).json() == {"deleted": True}
        assert client.post(f"{path}/delete", json=body).json() == {"deleted": True}
        assert client.post(f"{path}/delete", json={"requestId": rid()}).status_code == 404


def test_residentes_desligados_respondem_503(tmp_path):
    with started(tmp_path, residents_enabled=False) as client:
        resident = str(uuid.uuid4())
        response = client.get(f"/api/care/residents/{resident}/assignments")
        assert response.status_code == 503
        assert response.json() == {"error": "residents-unavailable"}
        write = client.post(
            f"/api/care/residents/{resident}/assignments", json={"requestId": rid()}
        )
        assert write.status_code == 503 and write.json() == {"error": "residents-unavailable"}
