"""020 (US4): casos compartilhados com a tela, dia do plantão e o store no PostgreSQL."""

import json
import uuid
from datetime import UTC, date, datetime, time
from pathlib import Path

import pytest

from app.care.models import CareEvent
from app.care.shifts import (
    InvalidShifts,
    ShiftsConflict,
    parse_shifts,
    shift_of,
    window,
)
from app.care.store import RequestReplayed
from tests.contracts.test_020_complementos_registro import (
    LOSARTANA,
    TODAY,
    TOMORROW,
    login,
    medication,
    new_resident,
    rid,
    routine,
    started,
)
from tests.test_residents_record_number import run_postgres

CASES = json.loads((Path(__file__).parent / "fixtures/shift_cases_020.json").read_text("utf-8"))


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_casos(case):
    if "ok" in case:
        assert [s.name for s in parse_shifts(case["shifts"])] == case["ok"]
        return
    with pytest.raises(InvalidShifts) as found:
        parse_shifts(case["shifts"])
    assert found.value.reason == case["error"]["reason"]
    assert found.value.at == case["error"].get("at")


def test_dia_do_plantao_e_janela():
    day, night = parse_shifts(
        [
            {"name": "Diurno", "start": "07:00", "end": "19:00"},
            {"name": "Noturno", "start": "19:00", "end": "07:00"},
        ]
    )
    today = date(2026, 12, 23)
    place = lambda at: shift_of((day, night), today, at)  # noqa: E731
    assert place(time(6, 59)) == (night, date(2026, 12, 22))
    assert place(time(7, 0)) == (day, today)
    assert place(time(19, 0)) == (night, today)
    assert shift_of((), today, time(7)) is None
    first, last = window(night, date(2026, 12, 22))
    assert (first.isoformat(), last.isoformat()) == (
        "2026-12-22T19:00:00-03:00",
        "2026-12-23T07:00:00-03:00",
    )


def test_store_no_postgres_so_anexa():
    async def scenario(ctx) -> None:
        from app.care.shift_postgres import PostgresShiftStore

        store = PostgresShiftStore(ctx.store._pool)
        assert (await store.current()).version == 0
        shifts = parse_shifts([{"name": "Plantão", "start": "07:00", "end": "07:00"}])
        at = datetime(2026, 12, 23, 12, tzinfo=UTC)

        async def save(version: int, request_id: str):
            event = CareEvent(
                type="shifts_changed",
                at=at,
                actor_id=ctx.actor,
                actor_name="Ator Teste",
                template_id=None,
                template_name=None,
                version=None,
                request_id=request_id,
                detail="antes → depois",
            )
            return await store.save(
                shifts,
                expected_version=version,
                at=at,
                actor_id=ctx.actor,
                actor_name="Ator Teste",
                event=event,
            )

        rid = str(uuid.uuid4())
        saved = await save(0, rid)
        assert (saved.version, saved.shifts, saved.by_name) == (1, shifts, "Ator Teste")
        with pytest.raises(ShiftsConflict):
            await save(0, str(uuid.uuid4()))
        with pytest.raises(RequestReplayed):
            await save(1, rid)
        assert (await store.current()).version == 1

        from app.logs.postgres import PostgresLogsStore
        from app.logs.store import LogQuery

        entries = await PostgresLogsStore(ctx.store._pool).list_logs(LogQuery(limit=50))
        found = [e for e in entries if e.type == "shifts_changed"]
        assert [e.detail for e in found] == [{"reason": "antes → depois"}]

    run_postgres(scenario)


FULL_DAY = [{"name": "Plantão", "start": "07:00", "end": "07:00"}]


def test_rotas_reenvio_conflito_evento_e_previsao(tmp_path):
    with started(tmp_path) as (app, _clock):
        gestora = login(app, "gestora")
        body = {"requestId": rid(), "version": 0, "shifts": FULL_DAY}
        first = gestora.put("/api/care/shifts", json=body)
        assert first.status_code == 200, first.text
        replay = gestora.put("/api/care/shifts", json=body)
        assert (replay.status_code, replay.json()["version"]) == (200, 1)

        stale = gestora.put("/api/care/shifts", json={**body, "requestId": rid()})
        assert stale.status_code == 409
        assert stale.json()["error"] == "shifts-changed"
        assert stale.json()["current"]["version"] == 1

        cida = new_resident(gestora, "Maria Aparecida Fictícia")["id"]
        medication(gestora, cida, ["06:00"], **LOSARTANA)
        forecast = routine(gestora, TOMORROW)
        assert [row["shift"] for row in forecast["tasks"]] == [{"key": "s1", "day": TODAY}]

        saved = [r.event for r in app.state.care.shifts._care.events]
        changed = [e for e in saved if e.type == "shifts_changed"]
        assert [e.detail for e in changed] == ["Manhã, Tarde e Noite → Plantão 07:00–07:00"]


def test_desligado_responde_404(tmp_path):
    with started(tmp_path) as (app, _clock):
        app.state.care._shifts = None
        response = login(app, "gestora").get("/api/care/shifts")
        assert response.status_code == 404, response.text
