"""Regras de agendamento (011): roda `fixtures/schedule_cases_011.json` em `app.care.schedule`.

O mesmo arquivo roda na tela (`frontend/tests/unit/care-schedule.test.ts`): os dois lados
precisam dar o mesmo resultado (logic/schedule.md).
"""

import json
from datetime import date, datetime
from pathlib import Path
from typing import Any

import pytest

from app.care.assignment_models import AssignmentState
from app.care.schedule import (
    HOUSE_TZ,
    ScheduleError,
    next_occurrences,
    overlaps,
    parse_assignment_input,
    parse_resume_on,
    schedule_from_json,
    schedule_json,
    status,
    summary,
)

CASES = json.loads(
    (Path(__file__).parent / "fixtures" / "schedule_cases_011.json").read_text("utf-8")
)


def expand(value: Any) -> Any:
    if isinstance(value, str) and value.startswith("@repeat:"):
        _, char, count = value.split(":")
        return char * int(count)
    if isinstance(value, dict):
        return {k: expand(v) for k, v in value.items()}
    if isinstance(value, list):
        return [expand(v) for v in value]
    return value


def local(text: str) -> datetime:
    return datetime.fromisoformat(text).replace(tzinfo=HOUSE_TZ)


def full(schedule: dict) -> dict:
    return {"weekdays": [], "monthDays": [], "onDate": None, **schedule}


def state(data: dict) -> AssignmentState:
    def day(key: str) -> date | None:
        return None if data.get(key) is None else date.fromisoformat(data[key])

    ended = data.get("endedAt")
    return AssignmentState(
        template_version=1,
        starts_on=date.fromisoformat(data["startsOn"]),
        ends_on=day("endsOn"),
        ended_at=None if ended is None else datetime.fromisoformat(ended),
        notes=None,
        paused_on=day("pausedOn"),
        resume_on=day("resumeOn"),
        schedules=tuple(schedule_from_json(full(s)) for s in data.get("schedules", [])),
    )


TODAY = local(CASES["now"]).date()


@pytest.mark.parametrize("case", CASES["parse"], ids=lambda c: c["name"])
def test_parse(case):
    raw = expand(case["input"])
    if "error" in case:
        with pytest.raises(ScheduleError) as caught:
            parse_assignment_input(raw, today=TODAY)
        assert {"field": caught.value.field, "reason": caught.value.reason} == case["error"]
        return
    parsed = parse_assignment_input(raw, today=TODAY)
    assert {
        "startsOn": parsed.starts_on.isoformat(),
        "endsOn": None if parsed.ends_on is None else parsed.ends_on.isoformat(),
        "notes": parsed.notes,
        "schedules": [schedule_json(s) for s in parsed.schedules],
    } == case["expected"]


@pytest.mark.parametrize("case", CASES["summary"], ids=lambda c: c["expected"])
def test_summary(case):
    assert summary(schedule_from_json(full(s)) for s in case["schedules"]) == case["expected"]


@pytest.mark.parametrize("case", CASES["status"], ids=lambda c: c["name"])
def test_status(case):
    assert status(state(case["state"]), date.fromisoformat(case["today"])) == case["expected"]


@pytest.mark.parametrize("case", CASES["next"], ids=lambda c: c["name"])
def test_next(case):
    now = local(case.get("now", CASES["now"]))
    assert next_occurrences(state(case["state"]), now) == case["expected"]


@pytest.mark.parametrize("case", CASES["overlaps"], ids=lambda c: c["name"])
def test_overlaps(case):
    schedules = [schedule_from_json(full(s)) for s in case["schedules"]]
    assert overlaps(schedules) == case["expected"]


def test_agora_do_relogio_em_utc_vira_hora_da_casa():
    # 2026-12-07 12:00 UTC = 09:00 em São Paulo: o horário das 09:00 já passou, o das 10:00 não.
    data = {"startsOn": "2026-12-07", "schedules": [{"kind": "daily", "times": ["09:00", "10:00"]}]}
    utc = datetime.fromisoformat("2026-12-07T12:00:00+00:00")
    assert next_occurrences(state(data), utc, count=1) == ["2026-12-07T10:00"]


def test_retomada_precisa_ser_depois_de_hoje():
    assert parse_resume_on(None, today=TODAY) is None
    assert parse_resume_on("2026-12-08", today=TODAY) == date(2026, 12, 8)
    for raw, reason in (("2026-12-07", "before-pause"), ("amanhã", "invalid")):
        with pytest.raises(ScheduleError) as caught:
            parse_resume_on(raw, today=TODAY)
        assert (caught.value.field, caught.value.reason) == ("resumeOn", reason)
