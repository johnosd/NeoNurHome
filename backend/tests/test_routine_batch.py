"""021 (R-013): a Rotina lê residentes, fotos e associações em lote no PostgreSQL.

O resultado é o mesmo da leitura um a um (a dos Protocols travados), e o número de consultas não
cresce com a quantidade de residentes. Sem `TEST_DATABASE_URL` é IGNORADO com motivo explícito.
"""

import asyncio

import psycopg
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care.assignment_postgres import PostgresAssignmentStore
from app.main import create_app
from app.residents.postgres import PostgresResidentsStore
from tests.contracts.test_019_relatorio_residente import (
    LOSARTANA,
    ORIGIN,
    assign_vitals,
    new_resident,
    ok,
    rid,
)
from tests.test_reports_postgres import database, enter  # noqa: F401

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 32
TOMORROW = "2026-12-08"


def test_r013_rotina_em_lote_igual_a_um_a_um(database, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setenv("FILES_STORAGE", "local")
    monkeypatch.setenv("FILES_LOCAL_DIR", str(tmp_path / "files"))
    (tmp_path / "dist").mkdir()
    access = AccessSettings(
        clock=database, password_log_n=4, cookie_secure=False, allowed_origins=(ORIGIN,)
    )
    app = create_app(stage="preview", static_dir=tmp_path / "dist", access=access)
    executed = []
    execute = psycopg.AsyncCursor.execute

    async def counted(self, query, *args, **kwargs):
        executed.append(query)
        return await execute(self, query, *args, **kwargs)

    monkeypatch.setattr(psycopg.AsyncCursor, "execute", counted)
    loop = {"loop_factory": asyncio.SelectorEventLoop}
    with TestClient(app, headers={"Origin": ORIGIN}, backend_options=loop) as client:
        enter(client, "enfermeira")

        def add(name: str, *, photo: bool) -> None:
            person = new_resident(client, name)
            assign_vitals(client, person, ["10:00", "14:00"])
            daily = {**LOSARTANA, "schedule": {"kind": "daily", "times": ["11:00"]}}
            path = f"/api/medication/residents/{person}/medications"
            ok(client.post(path, json={"requestId": rid(), **daily}), 201)
            if photo:
                path = f"/api/residents/{person}/files?category=photo&name=foto.png"
                sent = client.post(f"{path}&requestId={rid()}", content=PNG)
                assert sent.status_code in (200, 201), sent.text

        def read(day: str) -> tuple[dict, int]:
            executed.clear()
            path = f"/api/care/routine?date={day}"
            return ok(client.get(path)), len(executed)

        add("Maria Fictícia", photo=True)
        add("Joana Fictícia", photo=False)
        read("2026-12-07")
        _two, before = read("2026-12-07")
        for name in ("Célia Fictícia", "Bento Fictício", "Alda Fictícia"):
            add(name, photo=True)
        today, after = read("2026-12-07")
        tomorrow, _count = read(TOMORROW)
        assert after == before  # cinco residentes custam o mesmo que dois
        assert len(today["tasks"]) == 15
        photos = {t["resident"]["name"]: t["resident"]["photo"] for t in today["tasks"]}
        assert photos["Joana Fictícia"] is None and photos["Maria Fictícia"]

        monkeypatch.delattr(PostgresResidentsStore, "residents_by_id")
        monkeypatch.delattr(PostgresResidentsStore, "photo_ids")
        monkeypatch.delattr(PostgresAssignmentStore, "assignments_by_id")
        slow, many = read("2026-12-07")
        assert many > after

        def ordered(body: dict) -> list:
            return sorted(body["tasks"], key=str)

        assert ordered(slow) == ordered(today)
        assert ordered(read(TOMORROW)[0]) == ordered(tomorrow)
