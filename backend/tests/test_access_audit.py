"""Registro de acessos (T033, FR-022, FR-023): leitura filtrada, paginada e sem segredos."""

import asyncio
import os

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.access.models import AuditEvent
from app.db.migrate import migrate
from tests.test_access_manage import World

TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()


@pytest.fixture
def world(tmp_path):
    world = World(tmp_path)
    with TestClient(world.app):
        yield world


@pytest.fixture
def gestor(world):
    client = world.client()
    assert world.login(client, "dr.gestor", "gestor-senha-1").status_code == 200
    return client


def generate(world, gestor):
    """Oito eventos em horários diferentes: falhas, entradas, saída e ações de gestão."""
    eva = world.client()
    for _ in range(3):
        world.clock.advance(minutes=1)
        world.login(eva, "eva.lima", "errada-errada")
    world.clock.advance(minutes=1)
    world.login(eva, "eva.lima", "eva-senha-123")
    world.clock.advance(minutes=1)
    eva.post("/api/access/logout")
    world.clock.advance(minutes=1)
    gestor.post(
        "/api/access/accounts",
        json={
            "username": "bia.s",
            "name": "Bia Souza",
            "role": "cuidador",
            "temporaryPassword": "temp-123",
        },
    )
    world.clock.advance(minutes=1)
    gestor.post(
        f"/api/access/accounts/{world.ids()['eva.lima']}/password",
        json={"temporaryPassword": "temp-nova-1"},
    )


def collect(gestor, **params):
    """Percorre as páginas até esgotar; devolve os eventos do mais recente ao mais antigo."""
    events, before = [], None
    for _ in range(50):
        query = {**params, **({"before": before} if before else {})}
        page = gestor.get("/api/access/audit", params=query).json()
        events += page["events"]
        before = page["next"]
        if before is None:
            return events
    raise AssertionError("a paginação não terminou")


def test_paginacao_percorre_tudo_sem_repetir_ate_esgotar(world, gestor):
    generate(world, gestor)
    everything = collect(gestor, limit=200)
    paged = collect(gestor, limit=2)
    assert [e["id"] for e in paged] == [e["id"] for e in everything]
    ids = [e["id"] for e in paged]
    assert ids == sorted(ids, reverse=True) and len(set(ids)) == len(ids) == 8
    # Página cheia sem mais nada: a seguinte vem vazia e sem `next`.
    last_page = gestor.get("/api/access/audit", params={"limit": 200, "before": ids[-1]}).json()
    assert last_page == {"events": [], "next": None}


def test_next_so_existe_quando_a_pagina_veio_cheia(world, gestor):
    generate(world, gestor)
    total = len(collect(gestor, limit=200))
    big = gestor.get("/api/access/audit", params={"limit": 200}).json()
    assert big["next"] is None and len(big["events"]) == total
    small = gestor.get("/api/access/audit", params={"limit": 3}).json()
    assert len(small["events"]) == 3 and small["next"] == small["events"][-1]["id"]
    default = gestor.get("/api/access/audit").json()
    assert len(default["events"]) == min(50, total)


def test_filtro_por_usuario_casa_ator_ou_conta_afetada_sem_diferenciar_caixa(world, gestor):
    generate(world, gestor)
    for who in ("eva.lima", "EVA.LIMA", " Eva.Lima "):
        events = collect(gestor, username=who)
        assert events and all(
            "eva.lima" in {(e["actor"] or {}).get("username"), (e["target"] or {}).get("username")}
            for e in events
        )
    only_gestor = collect(gestor, username="dr.gestor")
    types = {e["type"] for e in only_gestor}
    assert {"account_created", "password_reset"} <= types
    assert collect(gestor, username="ninguem.aqui") == []


def test_filtro_por_periodo_e_inclusivo_e_aceita_data_sem_fuso(world, gestor):
    generate(world, gestor)
    everything = collect(gestor, limit=200)
    stamps = sorted({e["at"] for e in everything})
    start, end = stamps[2], stamps[4]
    window = collect(gestor, since=start, until=end)
    assert {e["at"] for e in window} == set(stamps[2:5])
    naive = collect(gestor, since=start.replace("+00:00", ""), until=end.replace("+00:00", ""))
    assert [e["id"] for e in naive] == [e["id"] for e in window]
    assert collect(gestor, since="2099-01-01T00:00:00Z") == []


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 201},
        {"limit": -5},
        {"limit": "muitos"},
        {"before": 0},
        {"before": "abc"},
        {"since": "ontem"},
        {"until": "2026-13-45"},
    ],
)
def test_parametros_fora_da_faixa_sao_422_sem_eco(gestor, params):
    response = gestor.get("/api/access/audit", params=params)
    assert response.status_code == 422 and response.json() == {"error": "invalid-request"}


def test_so_gestor_le_o_registro_e_a_troca_pendente_bloqueia(world, gestor):
    assert world.client().get("/api/access/audit").status_code == 401
    eva = world.client()
    world.login(eva, "eva.lima", "eva-senha-123")
    forbidden = eva.get("/api/access/audit")
    assert forbidden.status_code == 403 and forbidden.json() == {"error": "forbidden"}
    world.store.seed_account("novo.gestor", "temp-gestor-1", role="gestor", must_change=True)
    novo = world.client()
    world.login(novo, "novo.gestor", "temp-gestor-1")
    assert novo.get("/api/access/audit").json() == {"error": "password-change-required"}


def test_usuario_inexistente_ou_fora_do_padrao_nunca_gera_evento(world, gestor):
    before = len(collect(gestor, limit=200))
    anon = world.client()
    for username in ("ninguem.aqui", "Texto digitado no campo errado " * 4, "x" * 150):
        assert world.login(anon, username, "senha-qualquer").status_code == 401
    after = collect(gestor, limit=200)
    assert len(after) == before
    assert "ninguem" not in str(after) and "digitado" not in str(after)


def test_detalhe_so_expoe_chaves_curtas_e_conhecidas(world, gestor):
    eva_id = world.ids()["eva.lima"]
    asyncio.run(
        world.store.append_audit(
            AuditEvent(
                "login_failed",
                world.clock(),
                target_id=eva_id,
                detail={
                    "reason": "bad-password",
                    "password": "SEGREDO-NO-DETALHE",
                    "free": "texto livre",
                    "from": "x" * 80,
                },
            )
        )
    )
    event = gestor.get("/api/access/audit", params={"limit": 1}).json()["events"][0]
    assert event["detail"] == {"reason": "bad-password"}
    assert "SEGREDO" not in str(event) and "texto livre" not in str(event)


def test_resposta_sem_segredos_com_cabecalhos_de_nao_guardar(world, gestor):
    generate(world, gestor)
    response = gestor.get("/api/access/audit", params={"limit": 200})
    for secret in (
        "errada-errada",
        "eva-senha-123",
        "temp-123",
        "temp-nova-1",
        "scrypt$",
        "__session",
    ):
        assert secret not in response.text
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-robots-tag"] == "noindex, nofollow"


@pytest.fixture
def pg_audit():
    if not TEST_DSN:
        pytest.skip("TEST_DATABASE_URL não definida: teste do gatilho de PostgreSQL ignorado")
    migrate(TEST_DSN)
    with psycopg.connect(TEST_DSN, autocommit=True) as conn:
        conn.execute(
            "TRUNCATE access_audit, access_sessions, access_accounts RESTART IDENTITY CASCADE"
        )
        conn.execute(
            "INSERT INTO access_audit (at, type) VALUES (now(), 'login_failed'), (now(), 'logout')"
        )
        yield conn


@pytest.mark.parametrize(
    "statement",
    [
        "UPDATE access_audit SET type = 'logout' WHERE id = 1",
        "UPDATE access_audit SET detail = '{}'",
        "DELETE FROM access_audit WHERE id = 1",
        "DELETE FROM access_audit",
    ],
)
def test_gatilho_recusa_update_e_delete_diretos(pg_audit, statement):
    with pytest.raises(psycopg.errors.RaiseException, match="append-only"):
        pg_audit.execute(statement)
    assert pg_audit.execute("SELECT count(*) FROM access_audit").fetchone() == (2,)


def test_registro_so_aceita_tipos_conhecidos(pg_audit):
    with pytest.raises(psycopg.errors.CheckViolation):
        pg_audit.execute("INSERT INTO access_audit (at, type) VALUES (now(), 'senha_digitada')")
