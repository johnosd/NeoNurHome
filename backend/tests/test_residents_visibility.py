"""Visibilidade por perfil (006, US3, T020): vale na próxima requisição, histórico, erros.

O contrato `test_us3_…` prova que nada oculto sai do servidor; aqui fica o resto do fluxo
do gestor: sem novo login, idempotência por `requestId`, mudança sem efeito, erros e acesso.
"""

import uuid

from fastapi.testclient import TestClient

from tests.test_residents_routes import ORIGIN, build, create, login

HIDDEN_BY_DEFAULT = [
    "admissionContracts",
    "cpf",
    "documents",
    "monthlyFee",
    "monthlyFeeStart",
    "paymentDay",
    "rg",
]


def put(client, role, item, visible, request_id=None):
    return client.put(
        "/api/residents/visibility",
        json={
            "requestId": request_id or str(uuid.uuid4()),
            "role": role,
            "item": item,
            "visible": visible,
        },
    )


def test_padrao_e_mudanca_valem_na_proxima_requisicao_sem_novo_login(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        gestora = login(app)
        resident = create(
            gestora, {"name": "Ana Lima", "room": "Ala Norte 7", "cpf": "52998224725"}
        )
        cuidadora = login(app, "cuidadora")
        path = f"/api/residents/{resident['id']}"

        state = gestora.get("/api/residents/visibility").json()
        assert state["hidden"] == {"enfermeiro": HIDDEN_BY_DEFAULT, "cuidador": HIDDEN_BY_DEFAULT}
        assert state["changes"] == []
        keys = {item["key"] for item in state["items"]}
        assert "name" not in keys and "photo" not in keys and {"cpf", "room"} <= keys

        before = cuidadora.get(path).json()["resident"]
        assert before["data"]["room"] == "Ala Norte 7" and "room" not in before["hidden"]

        changed = put(gestora, "cuidador", "room", False)
        assert changed.status_code == 200, changed.text
        assert "room" in changed.json()["hidden"]["cuidador"]
        assert "room" not in changed.json()["hidden"]["enfermeiro"]

        after = cuidadora.get(path)
        assert "room" not in after.json()["resident"]["data"] and "Ala Norte 7" not in after.text
        assert "room" in after.json()["resident"]["hidden"]
        assert "room" in cuidadora.get("/api/residents").json()["hidden"]
        enfermeira = login(app, "enfermeira")
        assert enfermeira.get(path).json()["resident"]["data"]["room"] == "Ala Norte 7"

        assert put(gestora, "cuidador", "cpf", True).status_code == 200
        assert cuidadora.get(path).json()["resident"]["data"]["cpf"] == "52998224725"


def test_historico_de_visibilidade_idempotente_e_sem_mudanca_vazia(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        gestora = login(app)
        request_id = str(uuid.uuid4())
        assert put(gestora, "enfermeiro", "allergies", False, request_id).status_code == 200
        replay = put(gestora, "enfermeiro", "allergies", False, request_id)
        assert replay.status_code == 200
        assert put(gestora, "enfermeiro", "cpf", False).status_code == 200  # já oculto
        changes = gestora.get("/api/residents/visibility").json()["changes"]
        assert len(changes) == 1
        (change,) = changes
        assert change["role"] == "enfermeiro" and change["item"] == "allergies"
        assert change["visible"] is False and change["actor"]["name"]
        assert put(gestora, "enfermeiro", "allergies", True).status_code == 200
        latest = gestora.get("/api/residents/visibility").json()["changes"]
        assert len(latest) == 2 and latest[0]["visible"] is True


def test_erros_e_so_o_gestor_configura(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        gestora = login(app)
        assert put(gestora, "gestor", "cpf", False).json() == {"error": "invalid-role"}
        assert put(gestora, "cuidador", "name", False).json() == {"error": "invalid-item"}
        assert put(gestora, "cuidador", "photo", False).json() == {"error": "invalid-item"}
        assert put(gestora, "cuidador", "nao-existe", False).status_code == 400
        for username in ("enfermeira", "cuidadora"):
            other = login(app, username)
            assert other.get("/api/residents/visibility").status_code == 403
            assert put(other, "cuidador", "room", False).status_code == 403
        anonymous = TestClient(app, headers={"Origin": ORIGIN})
        assert anonymous.get("/api/residents/visibility").status_code == 401
        assert gestora.get("/api/residents/visibility").json()["changes"] == []
