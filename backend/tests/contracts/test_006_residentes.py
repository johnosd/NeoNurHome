"""Contratos travados de 006-residentes-cadastro-qr. Não editar: a implementação deve satisfazê-los.

Só a interface pública (HTTP) é exercitada, contra os fakes em memória do acesso (004) e dos
residentes (006). API em contracts/residents-api.md. Origem de cada caso no nome: user story,
FR da spec ou `constitution` quando um princípio é o alvo.
"""

import uuid
from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
PDF = b"%PDF-1.7\n" + b"0" * 64
DEFAULT_HIDDEN = {
    "cpf",
    "rg",
    "monthlyFee",
    "monthlyFeeStart",
    "paymentDay",
    "admissionContracts",
    "documents",
}


@dataclass
class Env:
    app: object
    anon: TestClient
    store: InMemoryResidentsStore
    files: InMemoryFileStorage

    def client(self, username: str) -> TestClient:
        client = TestClient(self.app, headers={"Origin": ORIGIN})
        response = client.post(
            "/api/access/login", json={"username": username, "password": PASSWORD}
        )
        assert response.status_code == 200, response.text
        return client


@pytest.fixture
def env(tmp_path):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("gestora", "gestor"),
        ("enfermeira", "enfermeiro"),
        ("cuidadora", "cuidador"),
    ):
        accounts.seed_account(username, PASSWORD, role=role, must_change=False)
    store = InMemoryResidentsStore()
    files = InMemoryFileStorage()
    static = tmp_path / "dist"
    static.mkdir()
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
        residents=ResidentsSettings(store=store, files=files, enabled=True),
    )
    with TestClient(app, headers={"Origin": ORIGIN}) as anon:
        yield Env(app, anon, store, files)


def rid() -> str:
    return str(uuid.uuid4())


def create(client: TestClient, data: dict, request_id: str | None = None):
    return client.post("/api/residents", json={"requestId": request_id or rid(), "data": data})


def patch(client: TestClient, resident_id: str, version: int, data: dict):
    return client.patch(
        f"/api/residents/{resident_id}",
        json={"requestId": rid(), "version": version, "data": data},
    )


def get(client: TestClient, resident_id: str) -> dict:
    response = client.get(f"/api/residents/{resident_id}")
    assert response.status_code == 200, response.text
    return response.json()["resident"]


def upload(
    client: TestClient,
    resident_id: str,
    category: str,
    name: str,
    body: bytes,
    kind: str,
    request_id: str | None = None,
):
    return client.post(
        f"/api/residents/{resident_id}/files",
        params={"category": category, "name": name, "requestId": request_id or rid()},
        content=body,
        headers={"Content-Type": kind},
    )


def test_us1_fr001_fr016_fr032_fr037_cadastro_so_com_nome_lista_e_perfis(env):
    enfermeira = env.client("enfermeira")
    cuidadora = env.client("cuidadora")

    # FR-032: sem sessão, nada; o servidor confere, não a tela.
    assert env.anon.get("/api/residents").status_code == 401
    assert env.anon.get("/api/residents").json() == {"error": "unauthenticated"}

    # FR-001: só o nome é obrigatório; nome vazio é recusado no campo.
    empty = create(enfermeira, {"name": "   "})
    assert empty.status_code == 400
    assert empty.json() == {"error": "invalid-field", "field": "name"}

    request_id = rid()
    created = create(enfermeira, {"name": "Maria da Silva"}, request_id)
    assert created.status_code == 201, created.text
    resident = created.json()["resident"]
    assert resident["name"] == "Maria da Silva"
    assert resident["version"] == 1
    assert resident["archived"] is False
    assert resident["permissions"] == {"canEdit": True, "canArchive": True, "canViewHistory": True}

    # FR-037: o mesmo envio repetido não duplica o cadastro.
    replay = create(enfermeira, {"name": "Maria da Silva"}, request_id)
    assert replay.status_code == 200
    assert replay.json()["resident"]["id"] == resident["id"]

    # FR-016: o cuidador vê a lista e o perfil, sem nenhuma ação de alteração.
    listing = cuidadora.get("/api/residents")
    assert listing.status_code == 200
    body = listing.json()
    assert [r["name"] for r in body["residents"]] == ["Maria da Silva"]
    assert body["permissions"] == {"canCreate": False}
    assert enfermeira.get("/api/residents").json()["permissions"] == {"canCreate": True}
    seen = get(cuidadora, resident["id"])
    assert seen["permissions"] == {"canEdit": False, "canArchive": False, "canViewHistory": False}

    # FR-032: cuidador não cadastra, não edita, não arquiva, não lê histórico.
    assert create(cuidadora, {"name": "Outra Pessoa"}).json() == {"error": "forbidden"}
    assert patch(cuidadora, resident["id"], 1, {"room": "3"}).status_code == 403
    archive = cuidadora.post(
        f"/api/residents/{resident['id']}/archive", json={"requestId": rid(), "version": 1}
    )
    assert archive.status_code == 403
    assert cuidadora.get(f"/api/residents/{resident['id']}/history").status_code == 403
    assert len(enfermeira.get("/api/residents").json()["residents"]) == 1


def test_us2_fr020_fr022_fr023_fr024_qr_sem_dado_pessoal_e_retorno_apos_login(env):
    gestora = env.client("gestora")
    cuidadora = env.client("cuidadora")
    created = create(gestora, {"name": "José Almeida", "cpf": "529.982.247-25"})
    assert created.status_code == 201, created.text
    resident_id = created.json()["resident"]["id"]

    # FR-020/FR-022: o QR aponta para a tela do residente pelo id interno, sem dado pessoal.
    seen = get(cuidadora, resident_id)
    assert seen["qrUrl"] == f"{ORIGIN}/app/residentes/{resident_id}"
    image = cuidadora.get(f"/api/residents/{resident_id}/qr.png")
    assert image.status_code == 200
    assert image.headers["content-type"] == "image/png"
    assert image.content.startswith(b"\x89PNG\r\n\x1a\n")
    disposition = image.headers["content-disposition"]
    assert disposition.startswith("attachment")
    assert "Almeida" not in disposition and "52998224725" not in disposition
    assert env.anon.get(f"/api/residents/{resident_id}/qr.png").status_code == 401

    # FR-023: sem sessão, a tela do QR leva ao login e guarda o retorno ao residente.
    page = env.anon.get(f"/app/residentes/{resident_id}", follow_redirects=False)
    assert page.status_code == 302
    assert page.headers["location"] == f"/entrar?retorno=/app/residentes/{resident_id}"

    # FR-024: id inexistente ou inválido não revela nada.
    for unknown in (str(uuid.uuid4()), "nao-e-um-id"):
        missing = cuidadora.get(f"/api/residents/{unknown}")
        assert missing.status_code == 404
        assert missing.json() == {"error": "not-found"}

    # FR-024 + FR-018: arquivado some da lista padrão, aparece no filtro e o QR ainda abre.
    archived = gestora.post(
        f"/api/residents/{resident_id}/archive", json={"requestId": rid(), "version": 1}
    )
    assert archived.status_code == 200, archived.text
    assert archived.json()["resident"]["archived"] is True
    assert get(cuidadora, resident_id)["archived"] is True
    assert cuidadora.get("/api/residents").json()["residents"] == []
    only_archived = cuidadora.get("/api/residents", params={"status": "archived"}).json()
    assert [r["id"] for r in only_archived["residents"]] == [resident_id]
    reactivated = gestora.post(
        f"/api/residents/{resident_id}/reactivate", json={"requestId": rid(), "version": 2}
    )
    assert reactivated.status_code == 200
    assert reactivated.json()["resident"]["archived"] is False


def test_us3_fr027_fr028_fr029_fr030_constitution_campos_ocultos_nunca_saem_do_servidor(env):
    gestora = env.client("gestora")
    enfermeira = env.client("enfermeira")
    cuidadora = env.client("cuidadora")
    created = create(
        gestora,
        {
            "name": "Helena Prado",
            "cpf": "529.982.247-25",
            "rg": "MG-12.345.678",
            "monthlyFee": "2500.00",
            "paymentDay": 10,
            "medicalNotes": "Hipertensão",
            "contacts": [{"name": "Carla Prado", "cpf": "111.444.777-35", "phone": "31999990000"}],
        },
    )
    assert created.status_code == 201, created.text
    resident = created.json()["resident"]
    resident_id = resident["id"]
    contact_id = resident["data"]["contacts"][0]["id"]
    secrets = ("52998224725", "529.982.247-25", "MG-12.345.678", "2500.00", "11144477735")

    # FR-027/FR-028: os dois perfis nascem com os mesmos itens ocultos; o valor não sai.
    for client in (enfermeira, cuidadora):
        response = client.get(f"/api/residents/{resident_id}")
        assert response.status_code == 200
        assert not any(secret in response.text for secret in secrets)
        view = response.json()["resident"]
        assert DEFAULT_HIDDEN <= set(view["hidden"])
        assert view["data"]["medicalNotes"] == "Hipertensão"
        assert view["data"]["contacts"][0]["phone"] == "31999990000"
        assert "cpf" not in view["data"]["contacts"][0]

    # FR-029: campo oculto também é bloqueado na edição, inclusive dentro de um responsável.
    denied = patch(enfermeira, resident_id, 1, {"cpf": "111.222.333-96"})
    assert denied.status_code == 403
    assert denied.json() == {"error": "field-hidden", "field": "cpf"}
    nested = patch(
        enfermeira,
        resident_id,
        1,
        {"contacts": [{"id": contact_id, "name": "Carla Prado", "cpf": "111.222.333-96"}]},
    )
    assert nested.json() == {"error": "field-hidden", "field": "cpf"}

    # Editar o que é visível preserva o que é oculto (o gestor confere).
    edited = patch(
        enfermeira,
        resident_id,
        1,
        {
            "medicalNotes": "Diabetes",
            "contacts": [{"id": contact_id, "name": "Carla Prado", "phone": "31988887777"}],
        },
    )
    assert edited.status_code == 200, edited.text
    full = get(gestora, resident_id)
    assert full["hidden"] == []
    assert full["data"]["cpf"] == "52998224725"
    assert full["data"]["contacts"][0]["cpf"] == "11144477735"
    assert full["data"]["contacts"][0]["phone"] == "31988887777"

    # FR-028: o histórico mostra o valor anterior, mas nunca um oculto.
    history = enfermeira.get(f"/api/residents/{resident_id}/history")
    assert history.status_code == 200
    assert "Hipertensão" in history.text
    assert not any(secret in history.text for secret in secrets)

    # FR-030/FR-031: só o gestor muda a regra; vale na próxima ação, só para aquele perfil.
    change = {"requestId": rid(), "role": "enfermeiro", "item": "cpf", "visible": True}
    assert enfermeira.put("/api/residents/visibility", json=change).status_code == 403
    assert gestora.put(
        "/api/residents/visibility", json={**change, "requestId": rid(), "role": "gestor"}
    ).json() == {"error": "invalid-role"}
    assert gestora.put(
        "/api/residents/visibility", json={**change, "requestId": rid(), "item": "name"}
    ).json() == {"error": "invalid-item"}
    applied = gestora.put("/api/residents/visibility", json=change)
    assert applied.status_code == 200, applied.text
    assert any(
        c["role"] == "enfermeiro" and c["item"] == "cpf" and c["visible"] is True
        for c in applied.json()["changes"]
    )
    assert get(enfermeira, resident_id)["data"]["cpf"] == "52998224725"
    assert "52998224725" not in cuidadora.get(f"/api/residents/{resident_id}").text


def test_fr035_fr036_us1_cpf_unico_e_edicao_simultanea_sem_sobrescrever(env):
    gestora = env.client("gestora")
    enfermeira = env.client("enfermeira")
    first = create(gestora, {"name": "Ana Lima", "cpf": "52998224725"}).json()["resident"]

    # FR-035: CPF repetido (mesmo com máscara) é bloqueado e indica o cadastro existente.
    duplicate = create(gestora, {"name": "Ana L.", "cpf": "529.982.247-25"})
    assert duplicate.status_code == 409
    assert duplicate.json()["error"] == "cpf-taken"
    assert duplicate.json()["existing"] == {
        "id": first["id"],
        "name": "Ana Lima",
        "archived": False,
    }
    invalid = create(gestora, {"name": "Bia Reis", "cpf": "123"})
    assert invalid.json() == {"error": "invalid-field", "field": "cpf"}

    # Também contra arquivados.
    gestora.post(f"/api/residents/{first['id']}/archive", json={"requestId": rid(), "version": 1})
    again = create(gestora, {"name": "Ana Lima Nova", "cpf": "52998224725"})
    assert again.status_code == 409
    assert again.json()["existing"]["archived"] is True
    names = [r["name"] for r in gestora.get("/api/residents").json()["residents"]]
    assert names == []

    # FR-036: duas pessoas editam a partir da mesma versão; a segunda é avisada, nada é perdido.
    dora = create(gestora, {"name": "Dora Campos"}).json()["resident"]
    assert patch(enfermeira, dora["id"], 1, {"room": "12"}).status_code == 200
    stale = patch(gestora, dora["id"], 1, {"room": "15"})
    assert stale.status_code == 409
    assert stale.json()["error"] == "resident-changed"
    assert stale.json()["resident"]["version"] == 2
    assert stale.json()["resident"]["data"]["room"] == "12"
    assert get(gestora, dora["id"])["data"]["room"] == "12"


def test_fr012_fr013_fr014_us4_constitution_anexos_privados_validados_e_removidos(env):
    gestora = env.client("gestora")
    enfermeira = env.client("enfermeira")
    cuidadora = env.client("cuidadora")
    resident_id = create(gestora, {"name": "Rita Nunes"}).json()["resident"]["id"]

    request_id = rid()
    sent = upload(gestora, resident_id, "documents", "rg-frente.png", PNG, "image/png", request_id)
    assert sent.status_code == 201, sent.text
    file = sent.json()["file"]
    assert file["category"] == "documents" and file["name"] == "rg-frente.png"
    assert len(env.files.objects) == 1

    # FR-037: reenvio do mesmo pedido não grava outro arquivo.
    again = upload(gestora, resident_id, "documents", "rg-frente.png", PNG, "image/png", request_id)
    assert again.status_code == 200
    assert again.json()["file"]["id"] == file["id"]
    assert len(env.files.objects) == 1

    # FR-012: conteúdo só para quem tem sessão e pode ver a categoria.
    assert gestora.get(file["url"]).content == PNG
    assert env.anon.get(file["url"]).status_code == 401
    hidden = enfermeira.get(file["url"])
    assert hidden.status_code == 403
    assert hidden.json() == {"error": "field-hidden", "field": "documents"}
    assert "rg-frente.png" not in enfermeira.get(f"/api/residents/{resident_id}").text

    # FR-013/FR-032: categoria oculta não recebe envio; cuidador não envia nada.
    assert upload(enfermeira, resident_id, "documents", "x.png", PNG, "image/png").json() == {
        "error": "field-hidden",
        "field": "documents",
    }
    assert upload(cuidadora, resident_id, "admissionPhotos", "x.png", PNG, "image/png").json() == {
        "error": "forbidden"
    }

    # FR-013: tipo pelo conteúdo, não pelo cabeçalho; limite de tamanho; nada é gravado.
    fake_png = upload(gestora, resident_id, "admissionPhotos", "a.png", b"texto", "image/png")
    assert fake_png.json() == {"error": "invalid-file-type"}
    pdf_as_photo = upload(gestora, resident_id, "admissionPhotos", "a.pdf", PDF, "application/pdf")
    assert pdf_as_photo.json() == {"error": "invalid-file-type"}
    too_big = upload(
        gestora,
        resident_id,
        "admissionPhotos",
        "g.png",
        PNG + b"\x00" * (8 * 1024 * 1024),
        "image/png",
    )
    assert too_big.json() == {"error": "file-too-large"}
    assert len(env.files.objects) == 1

    # FR-014: remoção apaga o objeto e fica no histórico, com o nome.
    removed = gestora.delete(file["url"])
    assert removed.status_code == 204
    assert env.files.objects == {}
    assert gestora.get(file["url"]).json() == {"error": "not-found"}
    history = gestora.get(f"/api/residents/{resident_id}/history").json()["events"]
    assert any(e["type"] == "file_removed" and "rg-frente.png" in str(e) for e in history)
