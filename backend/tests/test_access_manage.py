"""Gestão de contas (T029, FR-007, FR-010 a FR-016): rotas do gestor contra o fake do store."""

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.main import create_app
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore

ORIGIN = "https://app.test"
UNKNOWN_ID = "00000000-0000-4000-8000-000000000000"


class World:
    def __init__(self, tmp_path):
        self.store, self.clock = InMemoryAccessStore(), FakeClock()
        self.store.seed_account("dr.gestor", "gestor-senha-1", full_name="Dr Gestor", role="gestor")
        self.store.seed_account("eva.lima", "eva-senha-123", full_name="Eva Lima")
        static = tmp_path / "dist"
        static.mkdir(exist_ok=True)
        self.app = create_app(
            stage="preview",
            static_dir=static,
            access=AccessSettings(
                store=self.store,
                clock=self.clock,
                password_log_n=4,
                cookie_secure=False,
                allowed_origins=(ORIGIN,),
            ),
        )

    def client(self) -> TestClient:
        return TestClient(self.app, headers={"Origin": ORIGIN})

    def login(self, client: TestClient, username: str, password: str):
        return client.post("/api/access/login", json={"username": username, "password": password})

    def ids(self) -> dict[str, str]:
        return {a.username: a.id for a in self.store.accounts.values()}


@pytest.fixture
def world(tmp_path):
    world = World(tmp_path)
    with TestClient(world.app):  # roda o lifespan uma vez para todos os clientes
        yield world


@pytest.fixture
def gestor(world):
    client = world.client()
    assert world.login(client, "dr.gestor", "gestor-senha-1").status_code == 200
    return client


NEW = {
    "username": "bia.souza",
    "name": "Bia Souza",
    "role": "cuidador",
    "temporaryPassword": "temp-123",
}


def test_cria_conta_ativa_com_troca_pendente_e_sem_segredos(gestor, world):
    response = gestor.post("/api/access/accounts", json=NEW)
    assert response.status_code == 201
    account = response.json()["account"]
    assert account["username"] == "bia.souza" and account["name"] == "Bia Souza"
    assert account["role"] == "cuidador" and account["active"] is True
    assert account["mustChangePassword"] is True and account["locked"] is False
    assert set(account) == {
        "id", "username", "name", "role", "active", "locked", "lockedUntil",
        "mustChangePassword", "createdAt", "lastLoginAt",
    }  # fmt: skip
    for secret in ("temp-123", "scrypt$", "password_hash", "failed"):
        assert secret not in response.text
    assert world.store.accounts[account["id"]].password_hash.startswith("scrypt$")


@pytest.mark.parametrize("username", ["BIA.SOUZA", "Bia.Souza", " bia.souza "])
def test_nome_duplicado_ignora_caixa_e_espacos(gestor, username):
    assert gestor.post("/api/access/accounts", json=NEW).status_code == 201
    response = gestor.post("/api/access/accounts", json={**NEW, "username": username})
    assert response.status_code == 409 and response.json() == {"error": "username-taken"}


@pytest.mark.parametrize(
    ("change", "code"),
    [
        ({"role": "diretor"}, "invalid-role"),
        ({"role": ""}, "invalid-role"),
        ({"role": "GESTOR"}, "invalid-role"),
        ({"name": "A"}, "invalid-name"),
        ({"name": "x" * 121}, "invalid-name"),
        ({"name": "   "}, "invalid-name"),
        ({"username": "eva lima"}, "invalid-username"),
        ({"temporaryPassword": "12345"}, "password-too-short"),
        ({"temporaryPassword": "x" * 129}, "password-too-long"),
    ],
)
def test_validacoes_da_criacao(gestor, world, change, code):
    response = gestor.post("/api/access/accounts", json={**NEW, **change})
    assert response.status_code == 400 and response.json() == {"error": code}
    assert "bia.souza" not in {a.username for a in world.store.accounts.values()}


def test_corpo_incompleto_e_422_sem_eco(gestor):
    response = gestor.post("/api/access/accounts", json={"username": "bia.souza"})
    assert response.status_code == 422 and response.json() == {"error": "invalid-request"}


@pytest.mark.parametrize("action", ["deactivate", "activate", "unlock"])
@pytest.mark.parametrize("target", [UNKNOWN_ID, "nao-e-um-uuid", "123"])
def test_alvo_inexistente_ou_invalido_e_404(gestor, action, target):
    response = gestor.post(f"/api/access/accounts/{target}/{action}")
    assert response.status_code == 404 and response.json() == {"error": "not-found"}


def test_404_em_senha_e_perfil_e_depois_de_autorizar(world, gestor):
    assert (
        gestor.post(
            f"/api/access/accounts/{UNKNOWN_ID}/password", json={"temporaryPassword": "temp-123"}
        ).status_code
        == 404
    )
    assert (
        gestor.post(f"/api/access/accounts/{UNKNOWN_ID}/role", json={"role": "gestor"}).status_code
        == 404
    )
    anon = world.client()  # sem sessão: 401 vem antes do 404
    assert anon.post(f"/api/access/accounts/{UNKNOWN_ID}/unlock").status_code == 401
    eva = world.client()
    world.login(eva, "eva.lima", "eva-senha-123")
    assert eva.post(f"/api/access/accounts/{UNKNOWN_ID}/unlock").status_code == 403


def test_desativar_derruba_sessao_em_outro_cliente_e_reativar_exige_troca(world, gestor):
    eva_id = world.ids()["eva.lima"]
    eva = world.client()
    assert world.login(eva, "eva.lima", "eva-senha-123").status_code == 200
    assert eva.get("/api/access/me").status_code == 200

    assert gestor.post(f"/api/access/accounts/{eva_id}/deactivate").status_code == 204
    assert eva.get("/api/access/me").status_code == 401  # próxima ação
    assert world.login(world.client(), "eva.lima", "eva-senha-123").status_code == 401
    listed = {a["username"]: a for a in gestor.get("/api/access/accounts").json()["accounts"]}
    assert listed["eva.lima"]["active"] is False

    assert gestor.post(f"/api/access/accounts/{eva_id}/activate").status_code == 204
    again = world.login(world.client(), "eva.lima", "eva-senha-123")
    assert again.status_code == 200 and again.json()["mustChangePassword"] is True


def test_redefinir_senha_exige_troca_encerra_sessoes_e_valida_a_senha(world, gestor):
    eva_id = world.ids()["eva.lima"]
    eva = world.client()
    world.login(eva, "eva.lima", "eva-senha-123")
    short = gestor.post(
        f"/api/access/accounts/{eva_id}/password", json={"temporaryPassword": "12345"}
    )
    assert short.status_code == 400 and short.json() == {"error": "password-too-short"}
    assert eva.get("/api/access/me").status_code == 200  # recusa não derruba nada

    done = gestor.post(
        f"/api/access/accounts/{eva_id}/password", json={"temporaryPassword": "temp-nova-1"}
    )
    assert done.status_code == 204 and done.text == "" and "temp-nova-1" not in done.text
    assert eva.get("/api/access/me").status_code == 401
    assert world.login(world.client(), "eva.lima", "eva-senha-123").status_code == 401
    entered = world.login(world.client(), "eva.lima", "temp-nova-1")
    assert entered.json()["mustChangePassword"] is True


def test_gestor_que_redefine_a_propria_senha_perde_a_propria_sessao(world, gestor):
    own = world.ids()["dr.gestor"]
    assert (
        gestor.post(
            f"/api/access/accounts/{own}/password", json={"temporaryPassword": "temp-nova-1"}
        ).status_code
        == 204
    )
    assert gestor.get("/api/access/me").status_code == 401


def test_desbloquear_libera_na_hora(world, gestor):
    eva_id = world.ids()["eva.lima"]
    eva = world.client()
    for _ in range(5):
        assert world.login(eva, "eva.lima", "errada-errada").status_code == 401
    assert world.login(eva, "eva.lima", "eva-senha-123").status_code == 401  # bloqueada
    listed = {a["username"]: a for a in gestor.get("/api/access/accounts").json()["accounts"]}
    assert listed["eva.lima"]["locked"] is True and listed["eva.lima"]["lockedUntil"]

    assert gestor.post(f"/api/access/accounts/{eva_id}/unlock").status_code == 204
    assert world.login(eva, "eva.lima", "eva-senha-123").status_code == 200
    listed = {a["username"]: a for a in gestor.get("/api/access/accounts").json()["accounts"]}
    assert listed["eva.lima"]["locked"] is False and listed["eva.lima"]["lockedUntil"] is None


def test_gestor_com_senha_temporaria_pendente_nao_administra(world):
    world.store.seed_account("novo.gestor", "temp-gestor-1", role="gestor", must_change=True)
    client = world.client()
    assert world.login(client, "novo.gestor", "temp-gestor-1").status_code == 200
    for method, path in [
        ("get", "/api/access/accounts"),
        ("post", "/api/access/accounts"),
        ("get", "/api/access/audit"),
        ("post", f"/api/access/accounts/{UNKNOWN_ID}/unlock"),
    ]:
        response = getattr(client, method)(path)
        assert response.status_code == 403
        assert response.json() == {"error": "password-change-required"}


def test_nao_altera_o_proprio_perfil_antes_de_qualquer_outra_regra(world, gestor):
    own = world.ids()["dr.gestor"]
    for body in ({"role": "cuidador"}, {"role": "invalido"}, {"role": "gestor"}):
        response = gestor.post(f"/api/access/accounts/{own}/role", json=body)
        assert response.status_code == 403 and response.json() == {
            "error": "cannot-change-own-role"
        }
    assert world.store.accounts[own].role == "gestor"


def test_perfil_invalido_e_ultimo_gestor_no_perfil(world, gestor):
    eva_id = world.ids()["eva.lima"]
    invalid = gestor.post(f"/api/access/accounts/{eva_id}/role", json={"role": "diretor"})
    assert invalid.status_code == 400 and invalid.json() == {"error": "invalid-role"}
    assert (
        gestor.post(f"/api/access/accounts/{eva_id}/role", json={"role": "gestor"}).status_code
        == 204
    )
    eva = world.client()
    world.login(eva, "eva.lima", "eva-senha-123")
    # Dois gestores: o novo pode rebaixar o antigo; depois o último não pode ser rebaixado.
    dr_id = world.ids()["dr.gestor"]
    assert (
        eva.post(f"/api/access/accounts/{dr_id}/role", json={"role": "cuidador"}).status_code == 204
    )
    own_try = eva.post(f"/api/access/accounts/{eva_id}/role", json={"role": "cuidador"})
    assert own_try.json() == {"error": "cannot-change-own-role"}
    assert gestor.get("/api/access/accounts").status_code == 403  # o antigo já não é gestor
    deactivate = eva.post(f"/api/access/accounts/{eva_id}/deactivate")
    assert deactivate.status_code == 409 and deactivate.json() == {"error": "last-manager"}


def test_lista_so_para_gestor_e_sem_hash(world, gestor):
    body = gestor.get("/api/access/accounts")
    assert body.status_code == 200
    assert [a["username"] for a in body.json()["accounts"]] == ["dr.gestor", "eva.lima"]
    assert "scrypt$" not in body.text and "password" not in body.text.lower().replace(
        "mustchangepassword", ""
    )
    eva = world.client()
    world.login(eva, "eva.lima", "eva-senha-123")
    assert eva.get("/api/access/accounts").json() == {"error": "forbidden"}


def test_acoes_de_gestao_exigem_origem(world, gestor):
    eva_id = world.ids()["eva.lima"]
    foreign = TestClient(world.app, headers={"Origin": "https://evil.test"})
    foreign.cookies.set("__session", gestor.cookies["__session"])
    for path, body in [
        ("/api/access/accounts", NEW),
        (f"/api/access/accounts/{eva_id}/deactivate", None),
        (f"/api/access/accounts/{eva_id}/role", {"role": "gestor"}),
    ]:
        response = foreign.post(path, json=body)
        assert response.status_code == 403 and response.json() == {"error": "origin-not-allowed"}
    assert world.store.accounts[eva_id].active is True
