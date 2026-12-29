"""019: o relatório inteiro sobre PostgreSQL (leitura, evento e Logs), pela API.

Sem `TEST_DATABASE_URL` é IGNORADO com motivo explícito (não conta como aprovação). Um só
`TestClient`: o pool assíncrono pertence ao laço da partida.
"""

import asyncio
import io
import os
import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from app.access import AccessSettings
from app.access.passwords import hash_password
from app.main import create_app
from tests.contracts.access_fakes_004 import FakeClock
from tests.contracts.test_019_relatorio_residente import (
    LOSARTANA,
    MONDAY,
    ORIGIN,
    PASSWORD,
    VALUES,
    assign_vitals,
    block,
    new_resident,
    ok,
    report,
    rid,
    rows_of_routine,
    table,
    texts,
)

TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: relatório no PostgreSQL ignorado"
KEPT = ("schema_migrations", "resident_record_counter", "resident_visibility")


@pytest.fixture
def database(monkeypatch):
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)
    from app.db.migrate import migrate

    migrate(TEST_DSN)
    clock = FakeClock()
    with psycopg.connect(TEST_DSN, autocommit=True) as conn:
        rows = conn.execute(
            "SELECT table_name FROM information_schema.tables"
            " WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
        ).fetchall()
        names = ", ".join(name for (name,) in rows if name not in KEPT)
        conn.execute(f"TRUNCATE {names} RESTART IDENTITY CASCADE")
        conn.execute("UPDATE resident_record_counter SET last = 0")
        for username, role, name in (
            ("gestora", "gestor", "Gestora Fictícia"),
            ("enfermeira", "enfermeiro", "Ana Lima"),
        ):
            conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " must_change_password, created_at) VALUES (%s, %s, %s, %s, false, %s)",
                (username, name, role, hash_password(PASSWORD, log_n=4), clock()),
            )
    monkeypatch.setenv("DATABASE_URL", TEST_DSN)
    return clock


def enter(client: TestClient, username: str) -> None:
    client.cookies.clear()
    body = {"username": username, "password": PASSWORD}
    ok(client.post("/api/access/login", json=body))


def test_documento_pdf_evento_e_logs_no_postgresql(database, tmp_path):
    clock = database
    (tmp_path / "dist").mkdir()
    access = AccessSettings(
        clock=clock, password_log_n=4, cookie_secure=False, allowed_origins=(ORIGIN,)
    )
    app = create_app(stage="preview", static_dir=tmp_path / "dist", access=access)
    with TestClient(
        app,
        headers={"Origin": ORIGIN},
        backend_options={"loop_factory": asyncio.SelectorEventLoop},
    ) as client:
        enter(client, "enfermeira")
        maria = new_resident(client)
        assign_vitals(client, maria, ["10:00", "14:00"])
        medications = f"/api/medication/residents/{maria}/medications"
        daily = {"requestId": rid(), **LOSARTANA, "schedule": {"kind": "daily", "times": ["10:00"]}}
        ok(client.post(medications, json=daily), 201)
        item = ok(
            client.post(
                "/api/supplies/items",
                json={
                    "requestId": rid(),
                    "name": "Fralda M",
                    "category": "Fraldas",
                    "unit": "unidade",
                    "priceCents": 240,
                },
            ),
            201,
        )["item"]
        uses = f"/api/supplies/residents/{maria}/uses"
        use = ok(client.post(uses, json={"requestId": rid(), "itemId": item["id"]}), 201)["use"]
        ok(
            client.post(
                f"/api/supplies/uses/{use['id']}/correct",
                json={"requestId": rid(), "quantity": 3},
            )
        )
        rows = [t for t in rows_of_routine(client) if t["kind"] != "medication"]
        task = rows[0]["id"]
        body = {"requestId": rid(), "values": {**VALUES, "temperature": "38.4"}}
        ok(client.post(f"/api/care/tasks/{task}/complete", json=body))
        version = ok(client.get(f"/api/care/tasks/{task}"))["task"]["version"]
        fix = {"requestId": rid(), "version": version, "values": {**VALUES, "temperature": "37.9"}}
        ok(client.post(f"/api/care/tasks/{task}/correct", json=fix))
        assessment = {
            "requestId": rid(),
            "assessedOn": MONDAY,
            "data": {"vitals": {"weight": "58.4"}},
        }
        ok(client.post(f"/api/residents/{maria}/assessments", json=assessment), 201)
        clock.advance(hours=1, minutes=5)
        enter(client, "enfermeira")
        dose = next(t for t in rows_of_routine(client) if t["kind"] == "medication")
        ok(
            client.post(
                f"/api/medication/doses/{dose['id']}/record",
                json={"requestId": rid(), "administered": True},
            )
        )

        document = report(client, maria)
        assert texts(table(document, "care", "care-grid"))[0] == ["10:00 · Sinais vitais", "R*"]
        assert texts(table(document, "medication", "dose-grid"))[0][1] == "A"
        assert texts(table(document, "supplies", "supply-totals")) == [["Fralda M", "3"]]
        measures = str(block(document, "measures"))
        assert "37,9" in measures and "58,4" in measures and "38,4" in measures  # nota

        request_id = rid()
        payload = {"requestId": request_id, "from": MONDAY, "to": MONDAY}
        for _attempt in range(2):
            response = client.post(f"/api/reports/residents/{maria}/pdf", json=payload)
            assert response.status_code == 200, response.text
        pages = PdfReader(io.BytesIO(response.content)).pages
        assert "Maria Fictícia" in pages[0].extract_text()

        enter(client, "gestora")
        found = ok(client.get("/api/logs", params={"kind": "reports"}))["events"]
        [event] = found
        assert event["id"].startswith("g-") and event["type"] == "report_generated"
        assert event["resident"]["id"] == maria and event["actor"]["name"] == "Ana Lima"
        assert event["detail"] == {"period": "07/12/2026 a 07/12/2026", "blocks": "Todos"}
        everything = ok(client.get("/api/logs", params={"resident": maria}))["events"]
        assert "report_generated" in {e["type"] for e in everything}
    assert uuid.UUID(maria)
