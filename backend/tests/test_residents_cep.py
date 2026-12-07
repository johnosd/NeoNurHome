"""007: adaptador do ViaCEP contra um servidor local que imita o serviço, e `CEP_BASE_URL`.

Nenhum teste chama o serviço real.
"""

import asyncio
import json
import logging
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import pytest

from app.residents import ResidentsSettings
from app.residents.cep import (
    VIACEP_BASE_URL,
    CepAddress,
    CepLookup,
    CepProviderError,
    CepUnavailable,
    ViaCepProvider,
)
from app.residents.runtime import ResidentsConfigError, _cep_base_url, build_residents_runtime

FOUND = {
    "cep": "32040-000",
    "logradouro": " Rua Fictícia ",
    "complemento": "lado ímpar",
    "bairro": "Centro",
    "localidade": "Contagem",
    "uf": "MG",
}


class FakeViaCep:
    """Responde o que o teste pedir e guarda o que recebeu."""

    def __init__(self) -> None:
        self.status = 200
        self.body: bytes = json.dumps(FOUND).encode()
        self.headers: dict[str, str] = {}
        self.delay = 0.0
        self.requests: list[tuple[str, dict[str, str]]] = []
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):  # noqa: N802 (nome exigido pela biblioteca)
                fake.requests.append((self.path, dict(self.headers)))
                time.sleep(fake.delay)
                self.send_response(fake.status)
                for name, value in fake.headers.items():
                    self.send_header(name, value)
                self.send_header("Content-Length", str(len(fake.body)))
                self.end_headers()
                self.wfile.write(fake.body)

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}/ws"

    def reply(self, body, status: int = 200) -> None:
        self.status = status
        self.body = body if isinstance(body, bytes) else json.dumps(body).encode()


@pytest.fixture
def viacep():
    fake = FakeViaCep()
    thread = threading.Thread(target=fake.server.serve_forever, daemon=True)
    thread.start()
    yield fake
    fake.server.shutdown()
    fake.server.server_close()


def ask(fake: FakeViaCep, cep: str = "32040000", timeout: float = 2.0):
    return asyncio.run(ViaCepProvider(fake.url, timeout=timeout).lookup(cep))


def test_encontrado_mapeia_os_campos_e_ignora_o_complemento(viacep):
    assert ask(viacep) == CepAddress("Rua Fictícia", "Centro", "Contagem", "MG")


def test_so_o_cep_sai_com_identificacao_generica(viacep):
    ask(viacep)
    [(path, headers)] = viacep.requests
    assert path == "/ws/32040000/json/"
    assert headers["User-Agent"] == "neonur-cep"
    assert not {"Cookie", "Referer", "Origin", "Authorization", "From"} & set(headers)


@pytest.mark.parametrize("flag", [True, "true"])
def test_cep_inexistente(viacep, flag):
    viacep.reply({"erro": flag})
    assert ask(viacep) is None


def test_cep_de_cidade_vem_sem_rua_nem_bairro(viacep):
    viacep.reply({"logradouro": "", "bairro": "", "localidade": "Divinópolis", "uf": "MG"})
    assert ask(viacep) == CepAddress(city="Divinópolis", state="MG")


def test_valores_do_fornecedor_sao_saneados(viacep):
    viacep.reply({"logradouro": "R" * 500, "bairro": 12, "localidade": "  ", "uf": "ZZ"})
    assert ask(viacep) == CepAddress(street="R" * 120)


@pytest.mark.parametrize(
    ("body", "status"),
    [
        (b"", 400),
        (b"erro", 500),
        (b"<html>fora do ar</html>", 200),
        (b"[1, 2]", 200),
        (b"{}", 200),
        (b'{"logradouro": "' + b"x" * 20_000 + b'"}', 200),
        (b"[" * 15_000, 200),
        (b"\xff\xfe", 200),
    ],
)
def test_resposta_inutil_e_falha_do_fornecedor(viacep, body, status):
    viacep.reply(body, status)
    with pytest.raises(CepProviderError):
        ask(viacep)


def test_redirecionamento_nao_e_seguido(viacep):
    viacep.status = 302
    viacep.headers = {"Location": f"{viacep.url}/outro/json/"}
    with pytest.raises(CepProviderError):
        ask(viacep)
    assert len(viacep.requests) == 1


def test_demora_e_servico_desligado_sao_falha(viacep):
    viacep.delay = 0.5
    with pytest.raises(CepProviderError):
        ask(viacep, timeout=0.05)
    with pytest.raises(CepProviderError):
        asyncio.run(ViaCepProvider("http://127.0.0.1:9", timeout=0.5).lookup("32040000"))


def test_falha_nao_carrega_nem_registra_o_cep(viacep, caplog):
    viacep.reply(b"erro", 500)
    caplog.set_level(logging.DEBUG)
    with pytest.raises(CepUnavailable) as unavailable:
        asyncio.run(CepLookup([ViaCepProvider(viacep.url)]).lookup("32040000"))
    assert "32040000" not in str(unavailable.value) + caplog.text
    with pytest.raises(CepProviderError) as failed:
        ask(viacep)
    assert str(failed.value) == "sem resposta utilizável"
    assert failed.value.__suppress_context__  # a URL (com o CEP) não vai no rastreamento


def test_sem_provedor_a_consulta_fica_indisponivel():
    with pytest.raises(CepUnavailable):
        asyncio.run(CepLookup([]).lookup("32040000"))


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("", VIACEP_BASE_URL),
        ("https://cep.exemplo.test/ws", "https://cep.exemplo.test/ws"),
        ("http://127.0.0.1:8799/ws", "http://127.0.0.1:8799/ws"),
        ("http://localhost:8799", "http://localhost:8799"),
    ],
)
def test_cep_base_url_aceita(value, expected):
    assert _cep_base_url({"CEP_BASE_URL": value}) == expected


@pytest.mark.parametrize(
    "value",
    [
        "http://viacep.com.br/ws",
        "ftp://127.0.0.1/ws",
        "file:///etc/passwd",
        "viacep.com.br/ws",
        "https://",
        "https://usuario:segredo@cep.exemplo.test",
        "https://cep.exemplo.test/ws?chave=1",
        "http://127.0.0.1:porta/ws",
        "http://127.0.0.1.exemplo.test/ws",
    ],
)
def test_cep_base_url_invalida_impede_a_partida_sem_ecoar_o_valor(tmp_path, value):
    with pytest.raises(ResidentsConfigError) as refused:
        build_residents_runtime(
            ResidentsSettings(),
            SimpleNamespace(pool=None, settings=None),
            stage="preview",
            static_dir=tmp_path,
            environ={"CEP_BASE_URL": value},
        )
    assert "CEP_BASE_URL" in str(refused.value)
    assert value not in str(refused.value)
