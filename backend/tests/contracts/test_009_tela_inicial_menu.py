"""Contratos travados de 009-tela-inicial-menu (servidor: Logs). Não editar: a implementação cumpre.

Só a interface HTTP pública, com os fakes em memória do acesso (004), dos residentes (006) e
dos logs (009). Ordem, cursor e filtros em logic/logs.md; formato em contracts/logs-api.md.
"""

import uuid

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.logs import LogsSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.logs_fakes_009 import InMemoryLogsStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"


def build(tmp_path, *, residents_enabled: bool = True):
    accounts = InMemoryAccessStore()
    ids = {
        username: accounts.seed_account(username, PASSWORD, role=role, must_change=False).id
        for username, role in (
            ("gestora", "gestor"),
            ("enfermeira", "enfermeiro"),
            ("cuidador", "cuidador"),
        )
    }
    residents = InMemoryResidentsStore()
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
            store=residents, files=InMemoryFileStorage(), enabled=residents_enabled
        ),
        logs=LogsSettings(store=InMemoryLogsStore(accounts, residents)),
    )
    return app, clock, ids


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def create(client: TestClient, name: str) -> dict:
    response = client.post(
        "/api/residents", json={"requestId": str(uuid.uuid4()), "data": {"name": name}}
    )
    assert response.status_code == 201, response.text
    return response.json()["resident"]


def all_pages(client: TestClient, query: str = "", limit: int = 2) -> list[dict]:
    events: list[dict] = []
    cursor = None
    for _ in range(50):
        params = f"?limit={limit}" + (f"&{query}" if query else "")
        if cursor:
            params += f"&before={cursor}"
        response = client.get(f"/api/logs{params}")
        assert response.status_code == 200, response.text
        body = response.json()
        events.extend(body["events"])
        cursor = body["next"]
        if cursor is None:
            return events
    raise AssertionError("a paginação não terminou")


def test_fr004b_fr004c_us4_logs_reunem_acessos_e_residentes_em_ordem_com_filtros_e_paginas(
    tmp_path,
):
    # US4/AC1 AC2 AC3, FR-004b, FR-004c, SC-007. Caso traiçoeiro (logic/logs.md): eventos das
    # duas tabelas no MESMO instante, paginados de 2 em 2, sem repetir nem pular nenhum.
    app, clock, ids = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        _scenario(app, clock, ids)


def _scenario(app, clock, ids) -> None:
    gestora = login(app, "gestora")  # acesso: entrada da gestora (t0)
    maria = create(gestora, "Maria José da Silva")  # residentes: criação (t0, mesmo instante)
    clock.advance(minutes=5)
    enfermeira = login(app, "enfermeira")  # acesso (t0+5)
    response = enfermeira.patch(
        f"/api/residents/{maria['id']}",
        json={
            "requestId": str(uuid.uuid4()),
            "version": maria["version"],
            "data": {"room": "Quarto 3"},
        },
    )
    assert response.status_code == 200, response.text  # residentes: alteração (t0+5)
    clock.advance(minutes=5)
    joao = create(gestora, "João Pereira")  # residentes (t0+10)

    events = all_pages(gestora)
    keys = [event["id"] for event in events]
    assert len(keys) == len(set(keys)) == 5  # 2 entradas + 3 alterações de cadastro
    assert all(isinstance(key, str) for key in keys)
    assert [event["at"] for event in events] == sorted(
        (event["at"] for event in events), reverse=True
    )
    first = events[0]
    assert first["kind"] == "residents" and first["type"] == "resident_created"
    assert first["resident"] == {"id": joao["id"], "name": "João Pereira"}
    assert first["actor"]["name"]
    # Mesmo instante: residentes antes de acessos (desempate fixo).
    assert [event["kind"] for event in events[-2:]] == ["residents", "access"]
    assert events[-1]["type"] == "login_success" and events[-1]["resident"] is None

    only_access = all_pages(gestora, "kind=access")
    assert {event["kind"] for event in only_access} == {"access"} and len(only_access) == 2

    of_maria = all_pages(gestora, f"resident={maria['id']}")
    history = gestora.get(f"/api/residents/{maria['id']}/history").json()["events"]
    assert len(of_maria) == len(history) == 2
    assert [event["type"] for event in of_maria] == [event["type"] for event in history]
    assert of_maria[0]["changes"]["room"]["after"] == "Quarto 3"

    by_nurse = all_pages(gestora, f"account={ids['enfermeira']}")
    assert sorted(event["type"] for event in by_nurse) == ["login_success", "resident_updated"]

    assert gestora.get("/api/logs?before=nao-e-cursor").status_code == 422


def test_fr004_fr004e_fr004f_constitution_i_so_gestor_e_residentes_desligados(tmp_path):
    # FR-004 (servidor recusa outros perfis), FR-004e (nenhum segredo), FR-004f, Constitution I.
    app, _clock, _ids = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        _only_manager(app)
    off, _clock, _ids = build(tmp_path, residents_enabled=False)
    with TestClient(off, headers={"Origin": ORIGIN}):
        _residents_off(off)


def _only_manager(app) -> None:
    for username in ("enfermeira", "cuidador"):
        client = login(app, username)
        response = client.get("/api/logs")
        assert response.status_code == 403
        assert response.json() == {"error": "forbidden"}
    assert TestClient(app).get("/api/logs").status_code == 401


def _residents_off(off) -> None:
    gestora = login(off, "gestora")
    TestClient(off, headers={"Origin": ORIGIN}).post(
        "/api/access/login", json={"username": "cuidador", "password": "senha-errada-1"}
    )
    body = gestora.get("/api/logs").json()
    assert body["events"] and {event["kind"] for event in body["events"]} == {"access"}
    assert "senha-errada-1" not in str(body)  # FR-004e: nada digitado vai para o log
    assert gestora.get("/api/logs?kind=residents").json()["events"] == []
    assert gestora.get(f"/api/logs?resident={uuid.uuid4()}").json()["events"] == []
