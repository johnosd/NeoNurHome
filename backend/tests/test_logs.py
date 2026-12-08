"""Logs (009) pela interface HTTP, com os fakes em memória: o que os contratos não cobrem."""

import asyncio
import base64
import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app.access.models import AuditEvent
from app.logs.service import decode_cursor, encode_cursor
from app.logs.store import LogCursor
from app.main import create_app
from tests.contracts.test_009_tela_inicial_menu import ORIGIN, PASSWORD, build, create, login


@pytest.fixture
def world(tmp_path):
    app, clock, ids = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, clock, ids


def test_cursor_ida_e_volta_e_formato_invalido():
    cursor = LogCursor(datetime(2026, 12, 8, 14, 32, tzinfo=UTC), 1, 40)
    text = encode_cursor(cursor)
    assert "=" not in text
    assert decode_cursor(text) == cursor
    bad = [
        "",
        "nao-e-cursor",
        "!!!!",
        "a" * 500,
        *(
            base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")
            for raw in (
                "2026-12-08T14:32:00|1|40",  # sem fuso
                "2026-12-08T14:32:00+00:00|7|40",  # origem inexistente
                "2026-12-08T14:32:00+00:00|1|0",
                "2026-12-08T14:32:00+00:00|1|99999999999999999999",
                "2026-12-08T14:32:00+00:00|1",
            )
        ),
    ]
    for raw in bad:
        with pytest.raises(ValueError):
            decode_cursor(raw)


@pytest.mark.parametrize(
    "query",
    [
        "kind=segredo-digitado",
        "limit=0",
        "limit=201",
        "since=ontem",
        "until=segredo-digitado",
        "account=segredo-digitado",
        "resident=segredo-digitado",
        "before=segredo-digitado",
    ],
)
def test_parametros_invalidos_respondem_422_sem_devolver_a_entrada(world, query):
    app, _clock, _ids = world
    response = login(app, "gestora").get(f"/api/logs?{query}")
    assert response.status_code == 422
    assert response.json() == {"error": "invalid-request"}
    assert response.headers["cache-control"] == "no-store"
    assert "segredo" not in response.text


def test_periodo_inclusivo_ultima_pagina_sem_next_e_sem_cache(world):
    app, clock, _ids = world
    gestora = login(app, "gestora")
    clock.advance(minutes=5)  # dentro da validade da sessão
    login(app, "enfermeira")
    first, second = gestora.get("/api/logs").json()["events"]
    response = gestora.get("/api/logs")
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["next"] is None
    for params in ({"since": first["at"]}, {"until": second["at"]}):
        found = gestora.get("/api/logs", params=params).json()["events"]
        assert len(found) == 1
    assert gestora.get("/api/logs?limit=2").json()["next"] is not None


def test_mudanca_de_visibilidade_vem_sem_residente(world):
    app, _clock, _ids = world
    gestora = login(app, "gestora")
    response = gestora.put(
        "/api/residents/visibility",
        json={"requestId": str(uuid.uuid4()), "role": "cuidador", "item": "room", "visible": False},
    )
    assert response.status_code == 200, response.text
    event = gestora.get("/api/logs?kind=residents").json()["events"][0]
    assert event["type"] == "visibility_changed"
    assert event["resident"] is None and event["target"] is None
    assert event["changes"] == {"cuidador.room": {"before": True, "after": False}}
    assert event["actor"] == {"name": event["actor"]["name"], "username": None}


def test_nome_do_residente_e_o_atual_e_o_historico_nao_muda(world):
    app, _clock, _ids = world
    gestora = login(app, "gestora")
    resident = create(gestora, "Maria Souza")
    gestora.patch(
        f"/api/residents/{resident['id']}",
        json={
            "requestId": str(uuid.uuid4()),
            "version": resident["version"],
            "data": {"name": "Maria de Souza"},
        },
    )
    events = gestora.get(f"/api/logs?resident={resident['id']}").json()["events"]
    assert {event["resident"]["name"] for event in events} == {"Maria de Souza"}
    assert events[0]["changes"]["name"] == {"before": "Maria Souza", "after": "Maria de Souza"}


def test_detalhe_do_acesso_so_com_as_chaves_permitidas(world):
    app, clock, ids = world
    gestora = login(app, "gestora")
    store = app.state.access.settings.store
    asyncio.run(
        store.append_audit(
            AuditEvent(
                type="role_changed",
                at=clock(),
                actor_id=ids["gestora"],
                target_id=ids["cuidador"],
                detail={
                    "from": "cuidador",
                    "to": "enfermeiro",
                    "password": "x",
                    "reason": "r" * 41,
                },
            )
        )
    )
    events = gestora.get("/api/logs").json()["events"]
    event = next(item for item in events if item["type"] == "role_changed")
    assert event["detail"] == {"from": "cuidador", "to": "enfermeiro"}
    assert event["target"] == {"username": "cuidador"}
    assert event["actor"]["username"] == "gestora"


def test_filtro_por_pessoa_inclui_a_conta_afetada(world):
    app, _clock, ids = world
    gestora = login(app, "gestora")
    response = gestora.post(
        f"/api/access/accounts/{ids['cuidador']}/password",
        json={"temporaryPassword": "Temporaria-1"},
    )
    assert response.status_code == 204, response.text
    events = gestora.get(f"/api/logs?account={ids['cuidador']}").json()["events"]
    assert [event["type"] for event in events] == ["password_reset"]


def test_senha_temporaria_nao_le_os_logs(world):
    app, _clock, ids = world
    gestora = login(app, "gestora")
    created = gestora.post(
        "/api/access/accounts",
        json={
            "username": "nova.gestora",
            "name": "Nova Gestora",
            "role": "gestor",
            "temporaryPassword": PASSWORD,
        },
    )
    assert created.status_code == 201, created.text
    response = login(app, "nova.gestora").get("/api/logs")
    assert response.status_code == 403
    assert response.json() == {"error": "password-change-required"}


def test_sem_banco_responde_503(tmp_path):
    with TestClient(create_app(stage="preview", static_dir=tmp_path)) as client:
        response = client.get("/api/logs")
    assert response.status_code == 503
    assert response.json() == {"error": "access-unavailable"}
