"""Partida do catálogo (010): `CARE_ENABLED`, padrão por ambiente e ausência de banco (503)."""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.care.runtime import CareConfigError, build_care_runtime
from app.main import create_app
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.variable_fakes_015 import InMemoryVariableStore

ORIGIN = "https://app.test"
NO_DB = SimpleNamespace(pool=None, settings=None)


def runtime(env: dict[str, str], stage: str = "preview", store=None):
    return build_care_runtime(CareSettings(store=store), NO_DB, stage=stage, environ=env)


@pytest.mark.parametrize(
    ("env", "stage", "enabled"),
    [
        ({}, "preview", True),
        ({}, "production", False),
        ({"CARE_ENABLED": "true"}, "production", True),
        ({"CARE_ENABLED": " FALSE "}, "preview", False),
    ],
)
def test_habilitacao_por_ambiente(env, stage, enabled):
    built = runtime(env, stage, InMemoryCareStore())
    assert built.enabled is enabled
    assert (built.service is not None) is enabled


def test_valor_invalido_recusa_citando_so_o_nome():
    with pytest.raises(CareConfigError) as error:
        runtime({"CARE_ENABLED": "talvez"})
    assert "CARE_ENABLED" in str(error.value) and "talvez" not in str(error.value)


def test_sem_store_nem_banco_nao_ha_servico():
    built = runtime({})
    assert built.enabled is True and built.service is None


def app_with(tmp_path, care: CareSettings):
    accounts = InMemoryAccessStore()
    accounts.seed_account("gestora", "senha-de-teste-1", role="gestor", must_change=False)
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    return create_app(
        stage="preview",
        static_dir=static,
        access=AccessSettings(
            store=accounts,
            clock=FakeClock(),
            password_log_n=4,
            cookie_secure=False,
            allowed_origins=(ORIGIN,),
        ),
        care=care,
    )


def test_partida_recusa_configuracao_invalida(tmp_path, monkeypatch):
    monkeypatch.setenv("CARE_ENABLED", "sim")
    app = app_with(tmp_path, CareSettings(store=InMemoryCareStore()))
    with pytest.raises(RuntimeError, match="invalid-care-configuration"), TestClient(app):
        pass


def test_sem_store_responde_503_e_me_informa_desligado(tmp_path, monkeypatch):
    monkeypatch.delenv("CARE_ENABLED", raising=False)
    app = app_with(tmp_path, CareSettings(enabled=True))
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        login = client.post(
            "/api/access/login", json={"username": "gestora", "password": "senha-de-teste-1"}
        )
        assert login.status_code == 200 and "modules" not in login.json()  # forma da 004
        assert client.get("/api/access/me").json()["modules"] == {"care": False}
        response = client.get("/api/care/templates")
        assert response.status_code == 503 and response.json() == {"error": "care-unavailable"}
        assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("enabled", [False, True])
def test_variaveis_respondem_503_com_o_modulo_ou_a_porta_desligados(tmp_path, enabled):
    """015 (FR-001, D-009): desligado, 503 com a sessão conferida antes; ligado sem a porta das
    variáveis (nem banco), os modelos seguem como na 010 e só as rotas novas ficam fora."""
    care = InMemoryCareStore()
    variables = None if enabled else InMemoryVariableStore(care)
    app = app_with(tmp_path, CareSettings(store=care, enabled=enabled, variables=variables))
    routes = [
        ("GET", "/api/care/variables"),
        ("POST", "/api/care/variables/temperatura/deactivate"),
        ("POST", "/api/care/variables/temperatura/activate"),
        ("POST", "/api/care/variables"),
        ("PUT", "/api/care/variables/temperatura"),
        ("GET", "/api/care/variables/temperatura/versions"),
        ("POST", "/api/care/templates/x/fields/y/link"),
    ]
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        assert {client.request(m, path).status_code for m, path in routes} == {401}
        client.post(
            "/api/access/login", json={"username": "gestora", "password": "senha-de-teste-1"}
        )
        for method, path in routes:
            response = client.request(method, path)
            assert response.status_code == 503 and response.json() == {"error": "care-unavailable"}
        assert app.state.care.observations is None
        assert client.get("/api/care/templates").status_code == (200 if enabled else 503)
