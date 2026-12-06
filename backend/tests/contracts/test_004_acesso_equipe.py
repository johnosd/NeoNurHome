"""Contratos travados de 004-acesso-equipe. Não editar: a implementação deve satisfazê-los.

Só a interface pública (HTTP) é exercitada, contra o fake em memória do store. Origem de cada
caso no nome: user story/AC e FR da spec; `constitution` quando um princípio é o alvo.
"""

from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.main import create_app
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore

ORIGIN = "https://app.test"
COOKIE = "__session"
GENERIC = {"error": "invalid-credentials"}


@dataclass
class Env:
    app: object
    client: TestClient
    store: InMemoryAccessStore
    clock: FakeClock

    def new_client(self, *, origin: str | None = ORIGIN) -> TestClient:
        # Sem `with`: reaproveita o lifespan já iniciado do mesmo app.
        return TestClient(self.app, headers={"Origin": origin} if origin else {})


@pytest.fixture
def env(tmp_path):
    clock = FakeClock()
    store = InMemoryAccessStore()
    settings = AccessSettings(
        store=store,
        clock=clock,
        password_log_n=4,
        cookie_secure=False,
        allowed_origins=(ORIGIN,),
    )
    static = tmp_path / "dist"
    static.mkdir()
    app = create_app(stage="preview", static_dir=static, access=settings)
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        yield Env(app, client, store, clock)


def login(client: TestClient, username: str, password: str):
    return client.post("/api/access/login", json={"username": username, "password": password})


def accounts_by_name(client: TestClient) -> dict[str, dict]:
    response = client.get("/api/access/accounts")
    assert response.status_code == 200
    return {a["username"]: a for a in response.json()["accounts"]}


def test_us1_fr001_fr002_fr008_fr018_ciclo_do_primeiro_acesso_ate_sair(env):
    env.store.seed_account("ana.souza", "temporaria1", full_name="Ana Souza", must_change=True)
    anon = env.client

    # FR-002: nada interno sem sessão, verificado no servidor.
    assert anon.get("/api/access/me").status_code == 401
    assert anon.get("/api/access/accounts").status_code == 401

    # Constitution I: entrada de outra origem é recusada mesmo com credenciais certas.
    evil = env.new_client(origin="https://evil.test")
    refused = login(evil, "ana.souza", "temporaria1")
    assert refused.status_code == 403
    assert refused.json() == {"error": "origin-not-allowed"}
    assert "set-cookie" not in refused.headers

    # FR-001: entrada com conta cadastrada; usuário é normalizado (caixa e espaços).
    response = login(anon, " Ana.Souza ", "temporaria1")
    assert response.status_code == 200
    assert response.json() == {
        "username": "ana.souza",
        "name": "Ana Souza",
        "role": "enfermeiro",
        "mustChangePassword": True,
    }
    assert response.headers["cache-control"] == "no-store"
    cookie = response.headers["set-cookie"].lower()
    assert cookie.startswith(f"{COOKIE}=")
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert "max-age" not in cookie and "expires" not in cookie  # cookie de sessão
    token = response.cookies[COOKIE]
    assert len(token) >= 32 and token not in response.text

    # FR-008: com senha temporária só é possível ver a própria sessão e trocar a senha.
    assert anon.get("/api/access/me").json()["mustChangePassword"] is True
    gated = anon.get("/api/access/accounts")
    assert gated.status_code == 403
    assert gated.json() == {"error": "password-change-required"}

    def change(current: str, new: str):
        return anon.post(
            "/api/access/password", json={"currentPassword": current, "newPassword": new}
        )

    assert change("temporaria1", "temporaria1").json() == {"error": "password-unchanged"}
    assert change("temporaria1", "12345").json() == {"error": "password-too-short"}
    assert change("errada-errada", "nova-senha-9").status_code == 401
    assert change("temporaria1", "nova-senha-9").status_code == 204
    assert anon.get("/api/access/me").json()["mustChangePassword"] is False

    # A senha temporária deixa de valer; a nova vale.
    other = env.new_client()
    assert login(other, "ana.souza", "temporaria1").status_code == 401
    assert login(other, "ana.souza", "nova-senha-9").status_code == 200

    # FR-018: Sair encerra a sessão no servidor; repetir o cookie antigo não reabre nada.
    assert anon.post("/api/access/logout").status_code == 204
    assert anon.get("/api/access/me").status_code == 401
    replay = env.new_client()
    stale = {"Cookie": f"{COOKIE}={token}"}
    assert replay.get("/api/access/me", headers=stale).status_code == 401
    assert replay.get("/api/access/accounts", headers=stale).status_code == 401


def test_us1_fr004_fr005_falhas_indistinguiveis_e_bloqueio_temporario(env):
    env.store.seed_account("ana.souza", "senha-certa", full_name="Ana Souza")
    env.store.seed_account("bia.inativa", "senha-certa", active=False)
    client = env.client

    # FR-004: usuário inexistente, senha errada e conta desativada são idênticos.
    seen = [
        login(client, "ninguem.aqui", "senha-certa"),
        login(client, "ana.souza", "senha-errada"),
        login(client, "bia.inativa", "senha-certa"),
    ]
    for response in seen:
        assert response.status_code == 401
        assert response.json() == GENERIC
        assert "set-cookie" not in response.headers

    def wrong(times: int) -> None:
        for _ in range(times):
            assert login(client, "ana.souza", "senha-errada").json() == GENERIC

    # Sucesso zera a contagem: 4 falhas (1 já veio acima), sucesso, 4 falhas e ainda entra.
    wrong(3)
    assert login(client, "ana.souza", "senha-certa").status_code == 200
    client.post("/api/access/logout")
    wrong(4)
    assert login(client, "ana.souza", "senha-certa").status_code == 200
    client.post("/api/access/logout")

    # FR-005: a 5ª falha seguida bloqueia, inclusive para a senha correta, com a mesma resposta.
    wrong(5)
    locked = login(client, "ana.souza", "senha-certa")
    assert locked.status_code == 401 and locked.json() == GENERIC
    assert "set-cookie" not in locked.headers

    # Tentativas durante o bloqueio não o prorrogam: 14 min ainda bloqueado, 16 min liberado.
    env.clock.advance(minutes=14)
    assert login(client, "ana.souza", "senha-certa").status_code == 401
    env.clock.advance(minutes=2)
    assert login(client, "ana.souza", "senha-certa").status_code == 200


def test_us1_fr017_sessao_expira_por_inatividade_e_por_limite_de_plantao(env):
    env.store.seed_account("ana.souza", "senha-certa")
    client = env.client
    expired = {"error": "unauthenticated"}

    # Inatividade conta a partir da última ação, não da entrada.
    assert login(client, "ana.souza", "senha-certa").status_code == 200
    env.clock.advance(minutes=29)
    assert client.get("/api/access/me").status_code == 200
    env.clock.advance(minutes=29)
    assert client.get("/api/access/me").status_code == 200
    env.clock.advance(minutes=31)
    response = client.get("/api/access/me")
    assert response.status_code == 401 and response.json() == expired
    assert client.get("/api/access/me").status_code == 401  # e não "ressuscita"

    # Limite de plantão: atividade contínua não passa de 12 h desde a entrada.
    assert login(client, "ana.souza", "senha-certa").status_code == 200
    for _ in range(35):  # 11 h 40
        env.clock.advance(minutes=20)
        assert client.get("/api/access/me").status_code == 200
    env.clock.advance(minutes=21)  # 12 h 01 desde a entrada, só 21 min de inatividade
    response = client.get("/api/access/me")
    assert response.status_code == 401 and response.json() == expired


def test_us2_fr012_fr014_fr015_fr016_efeito_imediato_e_autorizacao_no_servidor(env):
    env.store.seed_account("dr.gestor", "gestor-senha-1", full_name="Dr Gestor", role="gestor")
    gestor = env.client
    assert login(gestor, "dr.gestor", "gestor-senha-1").status_code == 200

    new_account = {
        "username": "Eva.Lima",
        "name": "Eva Lima",
        "role": "enfermeiro",
        "temporaryPassword": "temp123",
    }
    created = gestor.post("/api/access/accounts", json=new_account)
    assert created.status_code == 201
    account = created.json()["account"]
    assert account["username"] == "eva.lima"
    assert account["active"] is True and account["mustChangePassword"] is True
    assert "temp123" not in created.text and "scrypt" not in created.text

    # FR-007: único sem diferenciar caixa; padrão sem acento ou espaço; senha mínima.
    duplicate = gestor.post("/api/access/accounts", json={**new_account, "username": "EVA.LIMA"})
    assert duplicate.status_code == 409 and duplicate.json() == {"error": "username-taken"}
    for bad in ("eva lima", "éva.lima", "ab"):
        invalid = gestor.post("/api/access/accounts", json={**new_account, "username": bad})
        assert invalid.status_code == 400 and invalid.json() == {"error": "invalid-username"}
    short = gestor.post(
        "/api/access/accounts",
        json={**new_account, "username": "outra.pessoa", "temporaryPassword": "12345"},
    )
    assert short.status_code == 400 and short.json() == {"error": "password-too-short"}

    eva_id = account["id"]
    eva = env.new_client()
    assert login(eva, "eva.lima", "temp123").status_code == 200
    change = {"currentPassword": "temp123", "newPassword": "eva-senha-123"}
    assert eva.post("/api/access/password", json=change).status_code == 204

    # FR-015: perfil sem gestão é recusado no servidor, em leitura e em escrita.
    assert eva.get("/api/access/accounts").status_code == 403
    assert eva.get("/api/access/audit").json() == {"error": "forbidden"}
    assert eva.post("/api/access/accounts", json=new_account).status_code == 403

    # FR-012: mudança de perfil vale na próxima ação, sem nova entrada.
    assert (
        gestor.post(f"/api/access/accounts/{eva_id}/role", json={"role": "gestor"}).status_code
        == 204
    )
    assert eva.get("/api/access/accounts").status_code == 200
    assert (
        gestor.post(f"/api/access/accounts/{eva_id}/role", json={"role": "enfermeiro"}).status_code
        == 204
    )
    assert eva.get("/api/access/accounts").status_code == 403

    # FR-014: ninguém altera o próprio perfil.
    gestor_id = accounts_by_name(gestor)["dr.gestor"]["id"]
    own = gestor.post(f"/api/access/accounts/{gestor_id}/role", json={"role": "cuidador"})
    assert own.status_code == 403 and own.json() == {"error": "cannot-change-own-role"}

    # Redefinição encerra as sessões da conta e volta a exigir troca de senha.
    reset = gestor.post(
        f"/api/access/accounts/{eva_id}/password", json={"temporaryPassword": "nova-temp1"}
    )
    assert reset.status_code == 204
    assert eva.get("/api/access/me").status_code == 401
    again = env.new_client()
    assert login(again, "eva.lima", "eva-senha-123").status_code == 401
    assert login(again, "eva.lima", "nova-temp1").json()["mustChangePassword"] is True

    # Desativar derruba a sessão aberta e impede nova entrada; reativar exige trocar a senha.
    assert gestor.post(f"/api/access/accounts/{eva_id}/deactivate").status_code == 204
    assert again.get("/api/access/me").status_code == 401
    assert login(env.new_client(), "eva.lima", "nova-temp1").status_code == 401
    assert gestor.post(f"/api/access/accounts/{eva_id}/activate").status_code == 204
    back = login(env.new_client(), "eva.lima", "nova-temp1")
    assert back.status_code == 200 and back.json()["mustChangePassword"] is True

    # FR-016: o único gestor ativo não pode ser desativado.
    last = gestor.post(f"/api/access/accounts/{gestor_id}/deactivate")
    assert last.status_code == 409 and last.json() == {"error": "last-manager"}
    assert gestor.get("/api/access/me").status_code == 200


def test_us3_fr022_fr023_constitution_registro_de_acessos_sem_segredos(env):
    secrets = [
        "gestor-senha-1",
        "eva-senha-123",
        "SENHA-ERRADA-XYZ",
        "SEGREDO-NO-USUARIO",
        "digitei-minha-senha-aqui",
        "temp-secreta-9",
        "reset-secreto-8",
    ]
    env.store.seed_account("dr.gestor", secrets[0], full_name="Dr Gestor", role="gestor")
    env.store.seed_account("eva.lima", secrets[1], full_name="Eva Lima")
    client = env.client

    eva = env.new_client()
    assert login(eva, "eva.lima", secrets[2]).status_code == 401  # recordada: conta existe
    assert login(client, "digitei-minha-senha-aqui", secrets[3]).status_code == 401  # não gravada
    assert login(eva, "eva.lima", secrets[1]).status_code == 200
    assert eva.post("/api/access/logout").status_code == 204
    assert login(eva, "eva.lima", secrets[1]).status_code == 200
    env.clock.advance(minutes=31)
    assert eva.get("/api/access/me").status_code == 401  # expira e é registrada

    assert login(client, "dr.gestor", secrets[0]).status_code == 200
    created = {"username": "novo.user", "name": "Novo", "role": "cuidador"}
    created["temporaryPassword"] = secrets[5]
    assert client.post("/api/access/accounts", json=created).status_code == 201
    eva_id = accounts_by_name(client)["eva.lima"]["id"]
    reset = client.post(
        f"/api/access/accounts/{eva_id}/password", json={"temporaryPassword": secrets[6]}
    )
    assert reset.status_code == 204

    audit = client.get("/api/access/audit")
    assert audit.status_code == 200
    events = audit.json()["events"]
    assert [e["type"] for e in events] == [
        "password_reset",
        "account_created",
        "login_success",
        "session_expired",
        "login_success",
        "logout",
        "login_success",
        "login_failed",
    ]
    reset_event, created_event = events[0], events[1]
    assert reset_event["actor"]["username"] == "dr.gestor"
    assert reset_event["target"]["username"] == "eva.lima"
    assert created_event["target"]["username"] == "novo.user"
    failed = events[-1]
    assert failed["actor"] is None and failed["target"]["username"] == "eva.lima"

    # Constitution I: nenhuma senha, tentativa de senha, hash ou token em qualquer resposta.
    body = audit.text
    for secret in [*secrets, "scrypt$", COOKIE]:
        assert secret not in body

    # FR-023: filtro por usuário e paginação do mais recente para o mais antigo.
    only_eva = client.get("/api/access/audit", params={"username": "eva.lima"}).json()["events"]
    assert len(only_eva) == 6
    first = client.get("/api/access/audit", params={"limit": 3}).json()
    assert [e["type"] for e in first["events"]] == [
        "password_reset",
        "account_created",
        "login_success",
    ]
    assert first["next"] is not None
    second = client.get("/api/access/audit", params={"limit": 3, "before": first["next"]}).json()
    assert second["events"][0]["type"] == "session_expired"
