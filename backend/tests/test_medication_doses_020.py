"""020 (US1): dose variável, dose aplicada e motivo, além do que o contrato travado cobre
(T015). Regras em .sdd/specs/020-complementos-registro/logic/doses.md."""

from datetime import date
from decimal import Decimal

import pytest

from app.care.service import CareError
from app.medication import MedicationSettings, rules
from tests.contracts import test_020_complementos_registro as base

TODAY = date(2026, 12, 7)


def state(**fields):
    return rules.parse_medication(
        {**base.INSULINA, "schedule": {"kind": "daily", "times": ["10:00"]}, **fields},
        today=TODAY,
    )


def fails(call, field: str, reason: str) -> None:
    with pytest.raises(CareError) as error:
        call()
    assert (error.value.extra["field"], error.value.extra["reason"]) == (field, reason)


def test_dose_variavel_deriva_a_dose_e_exige_unidade_e_regra():
    made = state(dose="ignorada")
    assert (made.dose, made.dose_unit) == ("Dose variável (UI)", "UI")
    fails(lambda: state(doseUnit=" "), "doseUnit", "required")
    fails(lambda: state(doseUnit="x" * 21), "doseUnit", "too-long")
    fails(lambda: state(doseRule=None), "doseRule", "required")
    fails(lambda: state(doseVariable="sim"), "doseVariable", "invalid")
    off = state(doseVariable=False, dose="10 UI")
    assert (off.dose, off.dose_unit, off.dose_rule) == ("10 UI", None, None)


def test_formatos_da_dose_aplicada():
    variable = state()
    for raw, shown in (("4", "4"), (4, "4"), ("2.50", "2.5"), (0.5, "0.5"), ("9999.99", "9999.99")):
        amount = rules.parse_applied(raw, variable, given=True)
        assert rules.amount_text(amount) == shown, raw
    assert rules.amount_text(Decimal("10.00")) == "10"
    for raw in ("2,5", "1e3", " ", True, "١", [4]):
        with pytest.raises(CareError):
            rules.parse_applied(raw, variable, given=True)
    fixed = state(doseVariable=False, dose="1")
    assert rules.parse_applied(None, fixed, given=True) is None
    fails(lambda: rules.parse_applied("1", fixed, given=True), "appliedDose", "not-variable")
    fails(lambda: rules.parse_applied("1", variable, given=False), "appliedDose", "not-allowed")


def test_motivo_so_no_nao_administrado():
    assert rules.parse_skip_reason("away", given=False, required=True) == "away"
    assert rules.parse_skip_reason(None, given=False, required=False) is None
    fails(
        lambda: rules.parse_skip_reason("away", given=True, required=True), "reason", "not-allowed"
    )
    fails(lambda: rules.parse_skip_reason("", given=False, required=True), "reason", "required")


def test_motivo_exigido_conforme_o_store(tmp_path):
    """D-007: com store injetado o motivo só é exigido quando a configuração pede."""
    with base.started(tmp_path) as (app, _clock):
        assert app.state.medication.service.require_reason is True
    assert MedicationSettings().require_reason is None


def test_rotina_historico_e_grade_mostram_o_registro(tmp_path):
    """D-012 e US1/AC7: a linha da Rotina leva a dose aplicada ou o motivo; marcar a dose variável
    num medicamento em uso entra no histórico; o que já foi registrado não muda."""
    with base.started(tmp_path) as (app, _clock):
        nurse = base.login(app, "enfermeira")
        resident = base.new_resident(nurse, "Residente Fictícia")["id"]
        med = base.medication(nurse, resident, ["10:00", "11:00"], **base.LOSARTANA)
        first = base.dose_task(nurse, base.TODAY, med["id"], "10:00")
        assert "doseRecord" not in first
        saved = base.record(
            nurse, first["id"], administered=False, reason="asleep", note="Dormindo"
        )
        assert saved.status_code == 200, saved.text

        edited = nurse.post(
            f"/api/medication/medications/{med['id']}",
            json={
                **base.LOSARTANA,
                "requestId": base.rid(),
                "version": med["version"],
                "schedule": {"kind": "daily", "times": ["10:00", "11:00"]},
                "doseVariable": True,
                "doseUnit": "mg",
                "doseRule": "Conforme a pressão",
            },
        )
        assert edited.status_code == 200, edited.text
        assert edited.json()["medication"]["dose"] == "Dose variável (mg)"
        events = nurse.get(f"/api/medication/medications/{med['id']}/history").json()["events"]
        changed = next(e for e in events if e["type"] == "medication_updated")["changes"]
        assert changed["doseVariable"] == {"before": False, "after": True}

        second = base.dose_task(nurse, base.TODAY, med["id"], "11:00")
        given = base.record(nurse, second["id"], administered=True, appliedDose="25")
        assert given.status_code == 200, given.text

        rows = {r["time"]: r for r in base.routine(nurse, base.TODAY)["tasks"]}
        assert rows["10:00"]["doseRecord"] == {"reason": "asleep"}
        assert rows["11:00"]["doseRecord"] == {"applied": {"amount": "25", "unit": "mg"}}
        grid = nurse.get(f"/api/medication/residents/{resident}/grid").json()
        assert {r.get("doseUnit") for r in grid["rows"]} == {"mg"}

        # troca de dose na variável: troca a regra; a dose continua derivada
        current = edited.json()["medication"]
        swapped = nurse.post(
            f"/api/medication/medications/{med['id']}/replace",
            json={
                "requestId": base.rid(),
                "version": current["version"],
                "from": base.TOMORROW,
                "strength": "100 mg",
                "doseRule": "Nova regra",
            },
        )
        assert swapped.status_code == 201, swapped.text
        new = swapped.json()["medication"]
        assert (new["dose"], new["doseRule"]) == ("Dose variável (mg)", "Nova regra")
