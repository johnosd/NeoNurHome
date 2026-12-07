"""Rotas de residentes (006) além dos contratos: segurança, partida, QR, CSP e anexos."""

import io
import uuid

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.csp import csp_header
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 32
PDF = b"%PDF-1.7\n" + b"0" * 32


def build(tmp_path, *, stage="preview", enabled=True, max_files=20, origins=(ORIGIN,)):
    accounts = InMemoryAccessStore()
    accounts.seed_account("gestora", PASSWORD, role="gestor", must_change=False)
    accounts.seed_account("cuidadora", PASSWORD, role="cuidador", must_change=False)
    accounts.seed_account("enfermeira", PASSWORD, role="enfermeiro", must_change=False)
    store, files = InMemoryResidentsStore(), InMemoryFileStorage()
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    app = create_app(
        stage=stage,
        static_dir=static,
        access=AccessSettings(
            store=accounts,
            clock=FakeClock(),
            password_log_n=4,
            cookie_secure=False,
            allowed_origins=origins,
        ),
        residents=ResidentsSettings(
            store=store, files=files, enabled=enabled, max_files_per_category=max_files
        ),
    )
    return app, store, files


def login(app, username="gestora") -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    assert (
        client.post(
            "/api/access/login", json={"username": username, "password": PASSWORD}
        ).status_code
        == 200
    )
    return client


def rid() -> str:
    return str(uuid.uuid4())


def create(client, data):
    response = client.post("/api/residents", json={"requestId": rid(), "data": data})
    assert response.status_code == 201, response.text
    return response.json()["resident"]


def test_422_nao_ecoa_cpf_e_origin_e_exigido(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        bad = client.post("/api/residents", json={"data": {"cpf": "52998224725"}})
        assert bad.status_code == 422
        assert bad.json() == {"error": "invalid-request"}
        assert "52998224725" not in bad.text
        resident = create(client, {"name": "Ana Lima"})
        stranger = TestClient(app, headers={"Origin": "https://evil.test"})
        stranger.cookies = client.cookies
        refused = stranger.patch(
            f"/api/residents/{resident['id']}",
            json={"requestId": rid(), "version": 1, "data": {"room": "1"}},
        )
        assert refused.json() == {"error": "origin-not-allowed"}
        assert client.get("/api/residents").headers["cache-control"] == "no-store"


def test_editar_sem_responsaveis_e_remover_o_ultimo(tmp_path):
    """A tela sempre envia `contacts`; a lista vazia não pode derrubar a edição (500)."""
    app, store, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        resident = create(client, {"name": "Ana Lima", "contacts": []})
        url = f"/api/residents/{resident['id']}"

        def patch(version, data):
            return client.patch(url, json={"requestId": rid(), "version": version, "data": data})

        edited = patch(1, {"room": "2", "contacts": []})
        assert edited.status_code == 200, edited.text
        assert "contacts" not in edited.json()["resident"]["data"]

        added = patch(2, {"contacts": [{"name": "Carla Prado"}]})
        assert added.status_code == 200, added.text
        removed = patch(3, {"contacts": []})
        assert removed.status_code == 200, removed.text
        assert "contacts" not in removed.json()["resident"]["data"]


def test_perfil_nao_apaga_responsavel_do_qual_nao_ve_nada(tmp_path):
    """A tela descarta o bloco que só tem `id`; a omissão não pode virar exclusão."""
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        manager = login(app)
        for item in ("contactName", "contactPhone"):
            hidden = manager.put(
                "/api/residents/visibility",
                json={"requestId": rid(), "role": "enfermeiro", "item": item, "visible": False},
            )
            assert hidden.status_code == 200, hidden.text
        unseen = {"name": "Carla Prado", "phone": "31999990000"}
        seen = {"name": "Bruno Prado", "relationship": "filho"}
        alone = create(manager, {"name": "Ana Lima", "contacts": [unseen]})
        both = create(manager, {"name": "Rosa Lima", "contacts": [unseen, seen]})
        nurse = login(app, "enfermeira")

        def save(client, resident, version, contacts):
            response = client.patch(
                f"/api/residents/{resident['id']}",
                json={
                    "requestId": rid(),
                    "version": version,
                    "data": {"room": f"quarto {version}", "contacts": contacts},
                },
            )
            assert response.status_code == 200, response.text

        def names(resident):
            data = manager.get(f"/api/residents/{resident['id']}").json()["resident"]["data"]
            return [c["name"] for c in data.get("contacts", [])]

        save(nurse, alone, 1, [])
        assert names(alone) == ["Carla Prado"]

        shown = nurse.get(f"/api/residents/{both['id']}").json()["resident"]["data"]["contacts"]
        visible = [c for c in shown if set(c) - {"id"}]
        save(nurse, both, 1, visible)
        assert names(both) == ["Carla Prado", "Bruno Prado"]  # mantém a posição

        save(nurse, both, 2, [])  # quem o perfil vê continua removível
        assert names(both) == ["Carla Prado"]
        save(manager, both, 3, [])  # o gestor vê tudo e pode remover
        assert names(both) == []


def test_salvar_sem_mudanca_nao_cria_versao(tmp_path):
    app, store, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        resident = create(client, {"name": "Ana Lima", "room": "1"})
        same = client.patch(
            f"/api/residents/{resident['id']}",
            json={"requestId": rid(), "version": 1, "data": {"room": " 1 "}},
        )
        assert same.json()["resident"]["version"] == 1
        assert len(store.history) == 1


@pytest.mark.parametrize(
    "stage, enabled, expected", [("production", None, 503), ("preview", None, 200)]
)
def test_producao_desligada_por_padrao(tmp_path, stage, enabled, expected, monkeypatch):
    monkeypatch.delenv("RESIDENTS_ENABLED", raising=False)
    app, _, _ = build(tmp_path, stage="preview", enabled=enabled)
    # O estágio de produção exige conteúdo aprovado; a regra é testada pela própria partida.
    from app.residents.runtime import _enabled

    assert (_enabled(ResidentsSettings(), stage, {}) is True) == (expected == 200)
    assert _enabled(ResidentsSettings(), "production", {"RESIDENTS_ENABLED": "true"}) is True


def test_modulo_desligado_responde_503(tmp_path):
    app, _, _ = build(tmp_path, enabled=False)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        assert client.get("/api/residents").json() == {"error": "residents-unavailable"}


def test_csp_interna_permite_blob_so_em_app(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}) as anon:
        assert "blob:" not in anon.get("/").headers["content-security-policy"]
        page = anon.get("/app/residentes", follow_redirects=False)
        assert "img-src 'self' blob:" in page.headers["content-security-policy"]
    assert csp_header(False) == csp_header(False, internal=False)


def test_qr_codifica_a_primeira_origem(tmp_path):
    segno = pytest.importorskip("segno")
    app, _, _ = build(tmp_path, origins=("https://casa.test", "https://outra.test"))
    with TestClient(app, headers={"Origin": "https://casa.test"}):
        client = TestClient(app, headers={"Origin": "https://casa.test"})
        client.post("/api/access/login", json={"username": "gestora", "password": PASSWORD})
        resident = client.post(
            "/api/residents", json={"requestId": rid(), "data": {"name": "Ana Lima"}}
        ).json()["resident"]
        assert resident["qrUrl"] == f"https://casa.test/app/residentes/{resident['id']}"
        png = client.get(f"/api/residents/{resident['id']}/qr.png").content
        expected = io.BytesIO()
        segno.make(resident["qrUrl"], error="m").save(expected, kind="png", scale=10, border=4)
        assert png == expected.getvalue()


def test_anexos_tipos_limite_e_troca_de_foto(tmp_path):
    app, _, files = build(tmp_path, max_files=2)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        resident_id = create(client, {"name": "Rita Souza"})["id"]

        def send(category, body, name="a"):
            return client.post(
                f"/api/residents/{resident_id}/files",
                params={"category": category, "name": name, "requestId": rid()},
                content=body,
            )

        assert send("admissionPhotos", JPEG).status_code == 201
        assert send("admissionPhotos", WEBP).status_code == 201
        assert send("admissionPhotos", PNG).json() == {"error": "file-limit"}
        assert len(files.objects) == 2  # o objeto do envio recusado foi apagado
        pdf = send("documents", PDF, "contrato.pdf").json()["file"]
        download = client.get(pdf["url"])
        assert download.headers["content-disposition"].startswith("attachment")
        assert download.headers["x-content-type-options"] == "nosniff"
        assert send("documents", PDF, "../x").json() == {"error": "invalid-field", "field": "name"}

        first = send("photo", PNG, "foto.png").json()["file"]
        second = send("photo", JPEG, "foto.jpg").json()["file"]
        view = client.get(f"/api/residents/{resident_id}").json()["resident"]
        assert view["photo"] == second["url"]
        assert client.get(first["url"]).json() == {"error": "not-found"}
        assert len(files.objects) == 4  # 2 fotos de entrada + PDF + foto nova


def test_cuidador_ve_lista_sem_historico_e_sem_visibilidade(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        gestora = login(app)
        resident = create(gestora, {"name": "Ana Lima", "medicalNotes": "X"})
        cuidadora = login(app, "cuidadora")
        assert cuidadora.get("/api/residents/visibility").json() == {"error": "forbidden"}
        assert cuidadora.get(f"/api/residents/{resident['id']}/history").status_code == 403
        data = cuidadora.get(f"/api/residents/{resident['id']}").json()["resident"]["data"]
        assert data["medicalNotes"] == "X"


def test_entrada_antes_do_nascimento_so_quando_o_perfil_ve_as_duas_datas(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        gestora = login(app)
        refused = gestora.post(
            "/api/residents",
            json={
                "requestId": rid(),
                "data": {
                    "name": "Rita Souza",
                    "birthDate": "1950-05-01",
                    "admissionDate": "1949-01-01",
                },
            },
        )
        assert refused.json() == {"error": "invalid-field", "field": "admissionDate"}
        resident = create(gestora, {"name": "Rita Souza", "birthDate": "1950-05-01"})
        hide = gestora.put(
            "/api/residents/visibility",
            json={"requestId": rid(), "role": "enfermeiro", "item": "birthDate", "visible": False},
        )
        assert hide.status_code == 200, hide.text
        # Com o nascimento oculto, o erro revelaria algo sobre ele: a comparação não é feita.
        enfermeira = login(app, "enfermeira")
        saved = enfermeira.patch(
            f"/api/residents/{resident['id']}",
            json={
                "requestId": rid(),
                "version": resident["version"],
                "data": {"admissionDate": "1949-01-01"},
            },
        )
        assert saved.status_code == 200, saved.text
