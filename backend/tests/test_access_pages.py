"""Páginas `/entrar` e `/app/**` e regra de retorno seguro (T019, FR-002, FR-019, FR-025)."""

from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

from app import seo
from app.access import AccessSettings
from app.access.returnpath import safe_return_path
from app.main import create_app
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.test_seo import TEMPLATE, _site

ORIGIN = "https://app.test"


def make_client(tmp_path, *, with_build=True):
    store, clock = InMemoryAccessStore(), FakeClock()
    store.seed_account("ana.souza", "senha-certa", full_name="Ana Souza")
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    if with_build:
        (static / "index.html").write_text(TEMPLATE, encoding="utf-8")
    settings = AccessSettings(
        store=store, clock=clock, password_log_n=4, cookie_secure=False, allowed_origins=(ORIGIN,)
    )
    app = create_app(stage="preview", static_dir=static, access=settings)
    return TestClient(app, headers={"Origin": ORIGIN}, follow_redirects=False)


def sign_in(client):
    response = client.post(
        "/api/access/login", json={"username": "ana.souza", "password": "senha-certa"}
    )
    assert response.status_code == 200


@pytest.mark.parametrize(
    ("path", "expected_return"),
    [
        ("/app", "/app"),
        ("/app/equipe", "/app/equipe"),
        ("/app/acessos?x=1&y=2", "/app/acessos?x=1&y=2"),
    ],
)
def test_app_sem_sessao_redireciona_com_retorno_codificado_e_sem_html(
    tmp_path, path, expected_return
):
    with make_client(tmp_path) as client:
        response = client.get(path)
    assert response.status_code == 302 and response.text == ""
    location = urlparse(response.headers["location"])
    assert location.path == "/entrar"
    assert parse_qs(location.query) == {"retorno": [expected_return]}
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-robots-tag"] == "noindex, nofollow"


def test_entrar_e_shell_noindex_sem_canonico_og_nem_json_ld(tmp_path):
    with make_client(tmp_path) as client:
        response = client.get("/entrar")
    assert response.status_code == 200
    html = response.text
    assert "<title>Acesso da equipe — Casa de Repouso Belotti" in html
    assert '<meta name="robots" content="noindex, nofollow">' in html
    for forbidden in ("canonical", "og:", "ld+json", "__SITE_TITLE__", "<!--app-"):
        assert forbidden not in html
    assert response.headers["cache-control"] == "no-store"


def test_com_sessao_app_entrega_o_shell_interno_e_entrar_redireciona(tmp_path):
    with make_client(tmp_path) as client:
        sign_in(client)
        shell = client.get("/app/equipe")
        assert shell.status_code == 200 and "Área da equipe" in shell.text
        assert "noindex" in shell.text and "canonical" not in shell.text
        back = client.get("/entrar")
        assert back.status_code == 302 and back.headers["location"] == "/app"
        good = client.get("/entrar", params={"retorno": "/app/equipe"})
        assert good.headers["location"] == "/app/equipe"


@pytest.mark.parametrize(
    "hostile",
    [
        "//evil.test",
        "/\\evil.test",
        "https://evil.test/app",
        "javascript:alert(1)",
        "/app/../segredo",
        "/app/%2f/x",
        "/app/%2e%2e/x",
        "/appx",
        "/application",
        "http:/app",
        "/app\n/x",
        "/app\x00",
        "app",
        "/entrar",
        "/",
    ],
)
def test_retornos_hostis_caem_em_app(tmp_path, hostile):
    assert safe_return_path(hostile) == "/app"
    with make_client(tmp_path) as client:
        sign_in(client)
        response = client.get("/entrar", params={"retorno": hostile})
    assert response.headers["location"] == "/app"


@pytest.mark.parametrize("good", ["/app", "/app/equipe", "/app/acessos?limite=50", "/app#topo"])
def test_retornos_seguros_sao_mantidos(good):
    assert safe_return_path(good) == good


def test_sem_retorno_ou_retorno_enorme_vira_app():
    assert safe_return_path(None) == safe_return_path("") == "/app"
    assert safe_return_path("/app/" + "a" * 600) == "/app"


def test_sem_build_a_mesma_resposta_503_da_raiz(tmp_path):
    with make_client(tmp_path, with_build=False) as client:
        root = client.get("/")
        assert client.get("/entrar").status_code == root.status_code == 503
        assert client.get("/app").status_code == 302  # sem sessão, redireciona do mesmo jeito
        sign_in(client)
        assert client.get("/app").status_code == 503


def test_sem_banco_entrar_serve_o_shell_e_app_manda_para_entrar(tmp_path):
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text(TEMPLATE, encoding="utf-8")
    with TestClient(
        create_app(stage="preview", static_dir=static), follow_redirects=False
    ) as client:
        assert client.get("/entrar").status_code == 200
        assert client.get("/app").status_code == 302
        assert client.get("/healthz").json() == {"status": "ok"}


def test_sitemap_e_robots_nao_listam_as_paginas_internas():
    site = _site(preview=False, privacy=None)
    for page in ("login", "app"):
        assert "/entrar" not in seo.head_html(site, page) and "canonical" not in seo.head_html(
            site, page
        )
    xml = seo.sitemap_xml(site)
    assert xml is None or ("/entrar" not in xml and "/app" not in xml)
    robots = seo.robots_txt(site)
    assert "/entrar" not in robots and "/app" not in robots


def test_indice_sem_marcadores_continua_200(tmp_path):
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text("<title>__SITE_TITLE__</title>", encoding="utf-8")
    with TestClient(create_app(stage="preview", static_dir=static)) as client:
        assert client.get("/").status_code == 200
