"""Regras puras da medicação (017, T026): validação, resumo, situação, etiquetas e validade."""

from dataclasses import replace
from datetime import UTC, date, datetime, time

import pytest

from app.care.assignment_models import Schedule
from app.care.service import CareError
from app.medication import rules
from app.medication.models import MedRecord, MedState

TODAY = date(2026, 12, 7)
NOW = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
BASE = {
    "name": "  Losartana   potássica ",
    "strength": "50 mg",
    "form": "comprimido",
    "route": "oral",
    "dose": "1 comprimido",
    "kind": "scheduled",
    "schedule": {"kind": "daily", "times": ["20:00", "08:00"]},
}


def parse(**changes):
    return rules.parse_medication({**BASE, **changes}, today=TODAY)


def reason(**changes) -> tuple[str, str]:
    with pytest.raises(CareError) as error:
        parse(**changes)
    assert error.value.code == "invalid-field"
    return error.value.extra["field"], error.value.extra["reason"]


def record(**changes) -> MedRecord:
    state = parse()
    fields = {k: v for k, v in changes.items() if k in MedState.__slots__}
    rest = {k: v for k, v in changes.items() if k not in MedState.__slots__}
    return MedRecord(
        id="m1",
        resident_id="r1",
        version=1,
        state=replace(state, **fields),
        replaces_id=rest.get("replaces_id"),
        replaced_by_id=rest.get("replaced_by_id"),
        created_at=NOW,
        created_by_name="Enfermeira",
        updated_at=NOW,
        updated_by_name="Enfermeira",
    )


def test_cadastro_normaliza_e_aplica_padroes():
    state = parse()
    assert state.name == "Losartana potássica"
    assert state.schedule == Schedule("daily", (time(8), time(20)))
    assert state.in_routine is True and state.starts_on == TODAY
    assert rules.summary(state) == "Todos os dias às 08:00 e 20:00"
    prn = parse(kind="prn", schedule=None, prnWhen="Dor", inRoutine=True)
    assert prn.schedule is None and prn.in_routine is False and rules.summary(prn) is None


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({"name": "  "}, ("name", "required")),
        ({"strength": "x" * 101}, ("strength", "too-long")),
        ({"form": "pastilha"}, ("form", "invalid")),
        ({"route": "venosa"}, ("route", "invalid")),
        ({"kind": "talvez"}, ("kind", "invalid")),
        ({"schedule": None}, ("schedule", "required")),
        ({"schedule": {"kind": "monthly", "times": ["08:00"]}}, ("schedule.kind", "invalid")),
        ({"schedule": {"kind": "daily", "times": []}}, ("schedule.times", "no-times")),
        (
            {"schedule": {"kind": "daily", "times": ["08:00", "08:00"]}},
            ("schedule.times.1", "duplicate-time"),
        ),
        (
            {"schedule": {"kind": "weekly", "times": ["08:00"], "weekdays": []}},
            ("schedule.weekdays", "no-days"),
        ),
        ({"inRoutine": "sim"}, ("inRoutine", "invalid")),
        ({"kind": "prn", "schedule": None}, ("prnWhen", "required")),
        ({"startsOn": "07/12/2026"}, ("startsOn", "invalid")),
        ({"endsOn": "2026-12-06"}, ("endsOn", "before-start")),
        ({"guidance": "x" * 501}, ("guidance", "too-long")),
        ({"prescriptionId": "nada"}, ("prescriptionId", "not-found")),
    ],
)
def test_cada_motivo_de_recusa(changes, expected):
    assert reason(**changes) == expected


def test_resumo_semanal():
    state = parse(schedule={"kind": "weekly", "times": ["10:00"], "weekdays": [6]})
    assert rules.summary(state) == "Sábado às 10:00"


def test_situacao_e_grupo():
    assert rules.status(record(), TODAY) == "active"
    assert rules.status(record(starts_on=date(2026, 12, 8)), TODAY) == "future"
    assert rules.group(record(starts_on=date(2026, 12, 8)), TODAY) == "scheduled"
    assert rules.status(record(ends_on=date(2026, 12, 6)), TODAY) == "ended"
    assert rules.status(record(ended_at=NOW), TODAY) == "ended"
    replaced = record(replaced_by_id="m2", ends_on=TODAY)
    assert rules.status(replaced, TODAY) == "replaced" and rules.group(replaced, TODAY) == "ended"
    prn = record(kind="prn", schedule=None, in_routine=False, prn_when="Dor")
    assert rules.group(prn, TODAY) == "prn"


def test_etiquetas_por_papel_e_via():
    routes = ("oral", "topica")
    med = record(route="subcutanea", in_routine=False)
    assert rules.tags(med, TODAY, senior=True, caregiver_routes=routes) == [
        "outOfRoutine",
        "nurseOnly",
        "noPrescription",
    ]
    assert rules.tags(med, TODAY, senior=False, caregiver_routes=routes) == [
        "outOfRoutine",
        "nurseOnly",
    ]
    future = record(starts_on=date(2026, 12, 9))
    assert "startsOn" in rules.tags(future, TODAY, senior=False, caregiver_routes=routes)
    ended = record(in_routine=False, replaced_by_id="m2")
    assert rules.tags(ended, TODAY, senior=False, caregiver_routes=routes) == ["replaced"]


@pytest.mark.parametrize(
    ("until", "state", "days"),
    [
        (None, "none", None),
        (date(2026, 12, 7), "expiring", 0),
        (date(2026, 12, 14), "expiring", 7),
        (date(2026, 12, 15), "valid", 8),
        (date(2026, 12, 6), "expired", -1),
    ],
)
def test_validade_da_receita(until, state, days):
    assert rules.validity(until, TODAY) == {"state": state, "days": days}


def test_encerrar_hoje_e_no_futuro():
    state = parse()
    today = rules.ended_state(state, on=TODAY, today=TODAY, now=NOW, reason="Suspenso")
    assert (today.ends_on, today.ended_at, today.end_reason) == (TODAY, NOW, "Suspenso")
    later = rules.ended_state(state, on=date(2026, 12, 10), today=TODAY, now=NOW, reason=None)
    assert (later.ends_on, later.ended_at) == (date(2026, 12, 9), None)
    # Ainda não começou: o término nunca fica antes da véspera do início.
    future = replace(state, starts_on=date(2026, 12, 20))
    assert rules.ended_state(future, on=TODAY, today=TODAY, now=NOW, reason=None).ends_on == date(
        2026, 12, 19
    )


def test_receita_valida_datas():
    raw = {
        "fileId": "8b0c3c8e-0c1f-4c63-9a3f-7a1f0e5f1a10",
        "doctor": "Dr. A",
        "issuedOn": "2026-12-08",
    }
    with pytest.raises(CareError) as error:
        rules.parse_prescription(raw, today=TODAY)
    assert error.value.extra == {"field": "issuedOn", "reason": "future"}
    raw |= {"issuedOn": "2026-12-01", "validUntil": "2026-11-30"}
    with pytest.raises(CareError) as error:
        rules.parse_prescription(raw, today=TODAY)
    assert error.value.extra == {"field": "validUntil", "reason": "before-issue"}
