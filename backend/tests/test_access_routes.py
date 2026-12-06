"""Rotas de sessão do acesso (T018): origem, cookie, cabeçalhos, 422 e indisponibilidade."""

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.main import create_app
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore

ORIGIN = "https://app.test"


def make_env(tmp_path, *, secure=False):
    store, clock = InMemoryAccessStore(), FakeClock()
    store.seed_account("ana.souza", "senha-certa", full_name="Ana Souza")
    settings = AccessSettings(
        store=store, clock=clock, password_log_n=4, cookie_secure=secure, allowed_origins=(ORIGIN,)
    )
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    return create_app(stage="preview", static_dir=static, access=settings), store, clock


@pytest.fixture
def client(tmp_path):
    app, _store, _clock = make_env(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        yield client


def login(client, password="senha-certa"):
    return client.post("/api/access/login", json={"username": "ana.souza", "password": password})


@pytest.mark.parametrize(
    "origin", [None, "https://evil.test", "null", "https://app.test.evil.test"]
)
def test_post_exige_origem_da_lista_antes_de_qualquer_regra(tmp_path, origin):
    app, _store, _clock = make_env(tmp_path)
    headers = {"Origin": origin} if origin else {}
    with TestClient(app, headers=headers) as client:
        for path, body in [
            ("/api/access/login", {"username": "ana.souza", "password": "senha-certa"}),
            ("/api/access/logout", None),
            ("/api/access/password", {"currentPassword": "a", "newPassword": "b"}),
            ("/api/access/login", {"corpo": "invalido"}),  # origem vence o 422
        ]:
            response = client.post(path, json=body)
            assert response.status_code == 403, path
            assert response.json() == {"error": "origin-not-allowed"}
            assert "set-cookie" not in response.headers
            assert response.headers["cache-control"] == "no-store"
            assert (
                "content-security-policy" in response.headers
            )  # guarda fica dentro dos cabeçalhos


def test_get_nao_exige_origem(tmp_path):
    app, _store, _clock = make_env(tmp_path)
    with TestClient(app) as client:
        assert client.get("/api/access/me").status_code == 401


def test_cookie_secure_vem_da_configuracao(tmp_path):
    for secure in (True, False):
        app, _store, _clock = make_env(tmp_path, secure=secure)
        with TestClient(app, headers={"Origin": ORIGIN}) as client:
            cookie = login(client).headers["set-cookie"].lower()
            assert ("secure" in cookie) is secure
            assert "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie


def test_cookie_e_expirado_em_todo_401_de_rota_protegida(client):
    response = client.get("/api/access/me")
    assert response.status_code == 401 and response.json() == {"error": "unauthenticated"}
    cookie = response.headers["set-cookie"].lower()
    assert cookie.startswith("__session=") and "max-age=0" in cookie


def test_sem_cookie_nas_falhas_de_entrada(client):
    for response in (login(client, "errada"), client.post("/api/access/login", json={})):
        assert "set-cookie" not in response.headers


def test_cabecalhos_no_store_e_noindex_nas_respostas_da_api(client):
    for response in (client.get("/api/access/me"), login(client), client.get("/api/access/me")):
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["x-robots-tag"] == "noindex, nofollow"


def test_422_nao_devolve_a_entrada_nem_vaza_a_conta(client):
    for body in ({}, {"username": "ana.souza"}, {"username": 5, "password": "SEGREDO-123"}):
        response = client.post("/api/access/login", json=body)
        assert response.status_code == 422 and response.json() == {"error": "invalid-request"}
    assert client.post("/api/access/login", content="não é json").status_code == 422


def test_logout_e_idempotente_e_sempre_204_com_cookie_expirado(client):
    first = client.post("/api/access/logout")
    assert first.status_code == 204 and "max-age=0" in first.headers["set-cookie"].lower()
    assert login(client).status_code == 200
    assert client.post("/api/access/logout").status_code == 204
    assert client.post("/api/access/logout").status_code == 204
    assert client.get("/api/access/me").status_code == 401


def test_senha_muito_longa_na_entrada_e_recusada_sem_quebrar(client):
    response = login(client, "x" * 500)
    assert response.status_code == 401 and response.json() == {"error": "invalid-credentials"}


def test_erros_de_banco_viram_503_sem_detalhe(tmp_path):
    import psycopg

    app, store, _clock = make_env(tmp_path)

    async def broken(*_args, **_kwargs):
        raise psycopg.OperationalError("senha=SEGREDO host=10.0.0.5")

    store.get_account_by_username = broken
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        response = login(client)
    assert response.status_code == 503 and response.json() == {"error": "access-unavailable"}
    assert "SEGREDO" not in response.text and "10.0.0.5" not in response.text


def test_sem_banco_503_indisponivel_e_a_saude_intacta():
    with TestClient(create_app(stage="preview")) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        for response in (
            client.get("/api/access/me"),
            client.post("/api/access/login", json={"username": "a.b.c", "password": "x"}),
            client.post("/api/access/logout"),
        ):
            assert response.status_code == 503
            assert response.json() == {"error": "access-unavailable"}
            assert "set-cookie" not in response.headers or "max-age=0" not in response.headers[
                "set-cookie"
            ].lower().replace("__session=", "x")
        assert client.get("/api/public/version").status_code == 200
