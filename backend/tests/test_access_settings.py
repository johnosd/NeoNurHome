"""Configuração e disponibilidade do acesso (T008, T009, T011)."""

import asyncio
import sys

import pytest
from fastapi.testclient import TestClient

from app.access import AccessConfigError, AccessSettings
from app.access import runtime as runtime_module
from app.access.runtime import RETRY_SECONDS, build_runtime
from app.main import create_app

SECRET_URL = "postgresql://neonur:SenhaSecreta123@127.0.0.1:1/neonur_x"


def test_padroes_sem_variaveis():
    settings = AccessSettings.from_env({})
    # 021: um ambiente real nunca roda com a regra antiga, que é o padrão da classe (D-006).
    assert settings == AccessSettings(min_password_length=8, strong_passwords=True)
    assert (settings.idle_minutes, settings.max_session_hours) == (30, 12)
    assert (settings.lock_failures, settings.lock_minutes) == (5, 15)
    assert (settings.min_password_length, settings.password_log_n) == (8, 15)
    assert settings.cookie_secure is True and settings.allowed_origins == ()


def test_valores_validos_e_vazio_vale_o_padrao():
    settings = AccessSettings.from_env(
        {
            "ACCESS_IDLE_MINUTES": "10",
            "ACCESS_MAX_SESSION_HOURS": "8",
            "ACCESS_LOCK_FAILURES": "3",
            "ACCESS_LOCK_MINUTES": "",
            "ACCESS_MIN_PASSWORD_LENGTH": "10",
            "ACCESS_PASSWORD_LOG_N": "4",
            "ACCESS_COOKIE_SECURE": "FALSE",
            "ACCESS_ALLOWED_ORIGINS": "http://127.0.0.1:8000/, HTTPS://App.Casa.com.br,"
            "https://app.casa.com.br, ",
        }
    )
    assert (settings.idle_minutes, settings.max_session_hours, settings.lock_failures) == (10, 8, 3)
    assert settings.lock_minutes == 15
    assert (settings.min_password_length, settings.password_log_n) == (10, 4)
    assert settings.cookie_secure is False
    assert settings.allowed_origins == ("http://127.0.0.1:8000", "https://app.casa.com.br")


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("ACCESS_LOCK_FAILURES", "0"),
        ("ACCESS_LOCK_FAILURES", "-1"),
        ("ACCESS_IDLE_MINUTES", "0"),
        ("ACCESS_IDLE_MINUTES", "abc"),
        ("ACCESS_MAX_SESSION_HOURS", "100000"),
        ("ACCESS_LOCK_MINUTES", "1.5"),
        ("ACCESS_MIN_PASSWORD_LENGTH", "7"),
        ("ACCESS_PASSWORD_LOG_N", "3"),
        ("ACCESS_COOKIE_SECURE", "talvez"),
        ("ACCESS_ALLOWED_ORIGINS", "app.casa.com.br"),
        ("ACCESS_ALLOWED_ORIGINS", "https://app.casa.com.br/entrar"),
        ("ACCESS_ALLOWED_ORIGINS", "ftp://app.casa.com.br"),
        ("ACCESS_ALLOWED_ORIGINS", "https://a.com, javascript:alert(1)"),
    ],
)
def test_valor_invalido_recusa_e_nao_vaza_o_valor(name, value):
    with pytest.raises(AccessConfigError) as error:
        AccessSettings.from_env({name: value})
    assert name in str(error.value)
    if len(value) > 4:  # valores curtos coincidem com os limites citados na mensagem
        assert value not in str(error.value)


def test_url_do_banco_nunca_aparece_em_erro_nem_repr():
    # Banco sem origens autorizadas: recusa, e a mensagem não cita a URL nem a senha.
    with pytest.raises(AccessConfigError) as error:
        build_runtime(AccessSettings(), {"DATABASE_URL": SECRET_URL})
    assert "SenhaSecreta123" not in str(error.value) and "DATABASE_URL" in str(error.value)
    assert "SenhaSecreta123" not in repr(AccessSettings.from_env({}))


def test_sem_banco_o_acesso_fica_indisponivel_e_a_saude_continua(monkeypatch):
    with TestClient(create_app()) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        runtime = client.app.state.access
        assert runtime.configured is False
        assert asyncio.run(runtime.service()) is None
        assert client.get("/api/public/version").status_code == 200


def test_configuracao_invalida_recusa_a_particao(monkeypatch):
    monkeypatch.setenv("ACCESS_LOCK_FAILURES", "0")
    with pytest.raises(RuntimeError, match="invalid-access-configuration: ACCESS_LOCK_FAILURES"):
        with TestClient(create_app()):
            pass


def test_banco_inalcancavel_sobe_indisponivel_e_tenta_de_novo(monkeypatch):
    monkeypatch.setattr(runtime_module, "CHECK_TIMEOUT", 0.5)
    now = [1000.0]
    settings = AccessSettings(allowed_origins=("http://127.0.0.1:8000",))
    runtime = build_runtime(settings, {"DATABASE_URL": SECRET_URL})
    runtime._monotonic = lambda: now[0]

    async def scenario() -> None:
        await runtime.start()  # não levanta: o app sobe sem banco
        try:
            assert runtime.configured is True
            assert await runtime.service() is None  # dentro da janela: nem tenta
            now[0] += RETRY_SECONDS + 1
            assert await runtime.service() is None  # tentou de novo e continua fora
        finally:
            await runtime.close()

    asyncio.run(scenario(), loop_factory=asyncio.SelectorEventLoop)


@pytest.mark.skipif(sys.platform != "win32", reason="ProactorEventLoop só existe no Windows")
def test_windows_com_loop_proactor_recusa_com_orientacao():
    settings = AccessSettings(allowed_origins=("http://127.0.0.1:8000",))
    runtime = build_runtime(settings, {"DATABASE_URL": SECRET_URL})
    with pytest.raises(RuntimeError, match="selector_loop_factory"):
        asyncio.run(runtime.start(), loop_factory=asyncio.ProactorEventLoop)


def test_store_injetado_dispensa_banco_e_esta_disponivel():
    from tests.contracts.access_fakes_004 import InMemoryAccessStore

    runtime = build_runtime(AccessSettings(store=InMemoryAccessStore()))
    assert runtime.configured is True
    assert asyncio.run(runtime.service()) is not None
