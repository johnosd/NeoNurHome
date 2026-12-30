"""019: regras do documento fora dos contratos (logic/report.md §4 a §6)."""

import re
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from pathlib import Path

from app.care.routine import house_instant
from app.care.task_models import TaskRecord
from app.medication.models import AdministrationRecord, MedRecord, MedState, Snapshot
from app.reports import builder
from app.reports.period import parse_period
from app.residents.assessments import AssessmentRecord, AssessmentVersion

DAY = date(2026, 12, 10)
NOW = house_instant(date(2026, 12, 20), time(12, 0))
FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src" / "features"


def period(since=DAY, until=DAY):
    return parse_period(since.isoformat(), until.isoformat(), None, (), NOW)


def source(**extra):
    base = {
        "resident": {"id": "r", "name": "Fictícia", "recordNumber": 1, "archived": True},
        "institution": {"name": "Casa", "logo": None},
        "period": period(),
        "now": NOW,
        "generated_by": {"name": "Ana"},
        "available": builder.ALL_BLOCKS,
    }
    return builder.Source(**(base | extra))


def task(task_id="t", day=DAY, at=time(10), status="pending", **extra):
    scheduled = house_instant(day, at)
    base = {
        "id": task_id,
        "resident_id": "r",
        "assignment_id": "a",
        "template_id": "m",
        "template_version": 1,
        "day": day,
        "time": at,
        "scheduled_at": scheduled,
        "status": status,
        "lock": None,
        "values": None,
        "alerts": {},
        "done_by_id": None,
        "done_by_name": None,
        "done_at": None,
        "skip_reason": None,
        "skip_note": None,
        "version": 1,
        "created_at": scheduled,
        "updated_at": scheduled,
    }
    return TaskRecord(**(base | extra))


def medication(med_id="med", *, kind="scheduled", in_routine=True, replaced_by=None, **state):
    base = {
        "name": "Insulina",
        "strength": "100 UI/mL",
        "form": "injetavel",
        "route": "subcutanea",
        "dose": "Dose variável (UI)",
        "kind": kind,
        "schedule": None,
        "in_routine": in_routine,
        "prn_when": None,
        "prn_limit": None,
        "starts_on": date(2026, 12, 1),
        "ends_on": None,
        "ended_at": None,
        "end_reason": None,
        "guidance": None,
        "prescription_id": None,
    }
    created = house_instant(date(2026, 12, 1), time(8))
    return MedRecord(
        med_id,
        "r",
        1,
        MedState(**(base | state)),
        None,
        replaced_by,
        created,
        "Ana",
        created,
        "Ana",
    )


def given(record_id, task_id, *, at=time(10), day=DAY, **extra):
    moment = house_instant(day, at)
    base = {
        "id": record_id,
        "medication_id": "med",
        "resident_id": "r",
        "task_id": task_id,
        "scheduled_at": moment if task_id else None,
        "given_at": moment,
        "outcome": "given",
        "note": None,
        "actor_id": "u1",
        "actor_name": "Ana Lima",
        "recorded_at": moment,
        "snapshot": Snapshot("Insulina", "100 UI/mL", "injetavel", "subcutanea", "variável"),
        "request_id": None,
        "replaces_id": None,
        "replaced_by_id": None,
    }
    return AdministrationRecord(**(base | extra))


def unit(document, block, key=None):
    units = next(b for b in document["blocks"] if b["key"] == block)["units"]
    return units[0] if key is None else next(u for u in units if u.get("key") == key)


def test_trechos_cortam_nas_quinzenas_e_em_16_colunas():
    days = [date(2026, 11, 20) + timedelta(days=n) for n in range(40)]
    found = builder.chunks(days)
    assert [c[0].day for c in found] == [20, 1, 16]
    assert max(map(len, found)) <= 16


def test_iniciais_repetidas_ganham_sufixo_por_nome_e_id():
    signs = builder._initials_of({"b": "Ana Lima", "a": "Ana Lima", "c": "Zé"})
    assert signs == {"a": "AL", "b": "AL2", "c": "Z"}


def test_dia_nao_gerado_cancelada_pontual_e_dose_variavel():
    days = period(DAY, DAY + timedelta(days=2))
    tasks = [
        task("p", kind="adhoc", assignment_id=None, template_id=None, title="Curativo"),
        task("d", kind="medication", medication_id="med", template_id=None, status="completed"),
    ]
    document = builder.build(
        source(
            period=days,
            tasks=tasks,
            medications=[medication(dose_variable=True, dose_unit="UI", dose_rule="Pela glicemia")],
            administrations=[given("g", "d", applied_amount=Decimal("4"), applied_unit="UI")],
            not_generated=[DAY + timedelta(days=1)],
            people={"u1": builder.Person("Ana Lima", "enfermeiro")},
        ),
        builder.ALL_BLOCKS,
    )
    row = unit(document, "care", "care-grid")["rows"][0]
    assert [c["text"] for c in row] == ["10:00 · Curativo (pontual)", "SR", "RNG", ""]
    dose = unit(document, "medication", "dose-grid")["rows"][0]
    assert dose[1]["text"] == "A" and dose[1]["sub"] == "4 UI · AL"
    assert dose[2]["text"] == "RNG"
    current = unit(document, "medication", "current-meds")["rows"][0]
    assert current[2] == {"text": "Dose variável (UI)", "sub": "Pela glicemia"}
    kinds = [r[1]["text"] for r in unit(document, "highlights", "highlights")["rows"]]
    assert kinds == ["Sem registro", "Rotina não gerada"]


def test_vigencia_troca_agendada_encerrado_e_fora_da_rotina():
    old = medication("old", replaced_by="new", ends_on=date(2026, 12, 12))
    stopped = medication("gone", ended_at=house_instant(date(2026, 12, 9), time(8)))
    loose = medication(in_routine=False)
    document = builder.build(
        source(
            medications=[old, stopped, loose],
            administrations=[
                given("g", None, at=time(14, 5), scheduled_at=house_instant(DAY, time(14)))
            ],
        ),
        builder.ALL_BLOCKS,
    )
    assert len(unit(document, "medication", "current-meds")["rows"]) == 2  # sem o encerrado
    off = unit(document, "medication", "off-routine")["rows"][0]
    assert off[1]["text"].startswith("14:05 Insulina 100 UI/mL (") and off[2]["text"] == "1"


def test_avaliacao_entra_nas_medicoes_com_o_tipo():
    recorded = house_instant(DAY, time(9, 30))
    version = AssessmentVersion(
        "av", 1, DAY, {"vitals": {"weight": "58.4"}}, (), "u1", "Ana Lima", None, recorded, None
    )
    document = builder.build(
        source(assessments=[AssessmentRecord("av", "r", version, recorded, "Ana Lima")]),
        builder.ALL_BLOCKS,
    )
    row = unit(document, "measures", "measures")["rows"][0]
    assert [c["text"] for c in row][:4] == [
        "qui 10/12",
        "09:30",
        "58,4",
        "Avaliação de enfermagem (admissão)",
    ]
    assert document["empty"] is False


def test_modulo_unico_nao_cria_blocos_dos_desligados():
    document = builder.build(
        source(available=("highlights", "supplies"), tasks=[task()]), builder.ALL_BLOCKS
    )
    assert [b["key"] for b in document["blocks"]] == ["highlights", "supplies", "authors"]


def test_rotulos_espelham_as_telas():
    def labels(path, name):
        text = (FRONTEND / path).read_text("utf-8")
        body = re.search(rf"{name}[^=]*= \{{(.*?)\n\}};", text, re.S)
        assert body, name
        return dict(re.findall(r"(\w+): '([^']*)'", body.group(1)))

    assert labels("medication/labels.ts", "FORM_LABELS") == builder.FORM_LABELS
    assert labels("medication/labels.ts", "ROUTE_LABELS") == builder.ROUTE_LABELS
    assert labels("medication/labels.ts", "REASON_LABEL") == builder.REASON_LABELS
    assert labels("care/routine/messages.ts", "SKIP_LABEL") == builder.SKIP_LABELS


def test_hora_prevista_usa_o_fuso_da_casa():
    assert isinstance(NOW, datetime) and NOW.utcoffset() is not None
