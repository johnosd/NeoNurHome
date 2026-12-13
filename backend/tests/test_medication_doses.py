"""017, regras puras das doses (T038): ocorrências e doses desejadas."""

from dataclasses import replace
from datetime import date, datetime, time, timedelta

from app.care.assignment_models import Schedule
from app.care.routine import PausePeriod, house_instant
from app.care.task_models import TaskRecord
from app.medication import doses
from app.medication.models import AdministrationRecord, MedRecord, MedState, Snapshot

DAY = date(2026, 12, 7)  # segunda-feira
DAILY = Schedule("daily", times=(time(8, 0), time(20, 0)))


def med(**changes) -> MedRecord:
    state = MedState(
        name="Losartana potássica",
        strength="50 mg",
        form="comprimido",
        route="oral",
        dose="1 comprimido",
        kind="scheduled",
        schedule=DAILY,
        in_routine=True,
        prn_when=None,
        prn_limit=None,
        starts_on=DAY,
        ends_on=None,
        ended_at=None,
        end_reason=None,
        guidance=None,
        prescription_id=None,
    )
    created = house_instant(DAY, time(0, 0))
    return MedRecord(
        id="00000000-0000-4000-8000-000000000001",
        resident_id="00000000-0000-4000-8000-000000000002",
        version=1,
        state=replace(state, **changes),
        replaces_id=None,
        replaced_by_id=None,
        created_at=created,
        created_by_name="Bruna",
        updated_at=created,
        updated_by_name="Bruna",
    )


def times(record: MedRecord, day: date = DAY) -> list[str]:
    return [t.strftime("%H:%M") for t in doses.occurrences(record, day)]


def test_horarios_do_dia_e_periodo():
    assert times(med()) == ["08:00", "20:00"]
    assert times(med(), DAY - timedelta(days=1)) == []  # início no futuro
    ended = med(ends_on=DAY + timedelta(days=1))
    assert times(ended, DAY + timedelta(days=1)) == ["08:00", "20:00"]
    assert times(ended, DAY + timedelta(days=2)) == []


def test_fora_da_rotina_e_se_necessario_nao_geram():
    assert times(med(in_routine=False)) == []
    assert times(med(kind="prn", schedule=None, in_routine=False, prn_when="Febre")) == []


def test_encerrado_hoje_corta_os_horarios_depois_do_instante():
    record = med(ends_on=DAY, ended_at=house_instant(DAY, time(12, 0)))
    assert times(record) == ["08:00"]


def test_semanal_so_nos_dias_escolhidos():
    weekly = med(schedule=Schedule("weekly", times=(time(10, 0),), weekdays=(6,)))
    assert times(weekly) == []  # segunda
    assert times(weekly, date(2026, 12, 12)) == ["10:00"]  # sábado


def test_desejadas_so_depois_do_corte_e_fora_da_pausa():
    record = med()
    after = house_instant(DAY, time(9, 0))
    assert [t.time for t in doses.desired(record, DAY, after=after)] == [time(20, 0)]
    pause: PausePeriod = (house_instant(DAY, time(19, 0)), None)
    assert doses.desired(record, DAY, after=after, pauses=[pause]) == []
    nothing = datetime.min.replace(tzinfo=after.tzinfo)
    task = doses.desired(record, DAY, after=nothing)[0]
    assert task.medication_id == record.id and task.assignment_id is None


def task(record: MedRecord, day: date, at: time, status: str = "completed") -> TaskRecord:
    return TaskRecord(
        id=f"{record.id[-2:]}-{day.day}-{at.hour}",
        resident_id=record.resident_id,
        assignment_id=None,
        template_id=None,
        template_version=0,
        day=day,
        time=at,
        scheduled_at=house_instant(day, at),
        status=status,
        lock=None,
        values=None,
        alerts={},
        done_by_id=None,
        done_by_name=None,
        done_at=None,
        skip_reason=None,
        skip_note=None,
        version=1,
        created_at=NOW,
        updated_at=NOW,
        medication_id=record.id,
        kind="medication",
    )


def admin(record: MedRecord, given: datetime, ident: str, **changes) -> AdministrationRecord:
    base = AdministrationRecord(
        id=ident,
        medication_id=record.id,
        resident_id=record.resident_id,
        task_id=None,
        scheduled_at=None,
        given_at=given,
        outcome="given",
        note="Dor",
        actor_id="a",
        actor_name="Ana",
        recorded_at=given,
        snapshot=Snapshot("Dipirona", "500 mg", "comprimido", "oral", "1 comprimido"),
        request_id=ident,
        replaces_id=None,
        replaced_by_id=None,
    )
    return replace(base, **changes)


MONTH = date(2026, 12, 1)
NOW = house_instant(date(2026, 12, 12), time(9, 0))


def build(meds, tasks=(), records=()):
    return doses.grid(meds, list(tasks), list(records), MONTH, NOW, entry=lambda a: {"id": a.id})


def marks(row) -> dict[int, str]:
    return {c["day"]: c["mark"] for c in row["cells"]}


def test_grade_troca_no_dia_5_cada_um_no_seu_periodo():
    one = Schedule("daily", times=(time(8, 0),))
    old = replace(
        med(schedule=one, starts_on=date(2026, 12, 1), ends_on=date(2026, 12, 4)),
        id="00000000-0000-4000-8000-0000000000aa",
    )
    new = med(schedule=one, starts_on=date(2026, 12, 5), strength="100 mg")
    tasks = [task(old, date(2026, 12, d), time(8, 0)) for d in range(1, 5)]
    tasks += [task(new, date(2026, 12, d), time(8, 0)) for d in range(5, 12)]
    tasks += [task(new, date(2026, 12, 12), time(8, 0), "pending")]
    first, second = build([new, old], tasks)
    assert (first["strength"], first["ended"], second["strength"]) == ("50 mg", True, "100 mg")
    assert marks(first)[4] == "given" and marks(first)[5] == "none"
    assert marks(second)[4] == "none" and marks(second)[5] == "given"
    assert marks(second)[12] == "late"
    assert marks(second)[13] == "pending"  # previsão


def test_grade_dia_nao_gerado_nao_vira_previsto_e_nao_administrado():
    one = Schedule("daily", times=(time(20, 0),))
    record = med(schedule=one, starts_on=date(2026, 12, 1))
    [row] = build(
        [record],
        [
            task(record, date(2026, 12, 2), time(20, 0), "skipped"),
            task(record, date(2026, 12, 12), time(20, 0), "pending"),
        ],
    )
    assert marks(row)[1] == "none" and marks(row)[2] == "not_given"
    assert marks(row)[12] == "pending"
    assert "taskId" not in row["cells"][0] and row["cells"][1]["taskId"]


def test_grade_agendamento_desligado_so_fica_com_o_que_foi_registrado():
    off = med(in_routine=False, starts_on=date(2026, 12, 1))
    assert build([off]) == []
    assert build([off], [task(off, date(2026, 12, 2), time(8, 0), "cancelled")]) == []
    [row] = build([off], [task(off, date(2026, 12, 2), time(8, 0))])
    assert (row["time"], marks(row)[2], marks(row)[20]) == ("08:00", "given", "none")


def test_grade_se_necessario_conta_so_os_vigentes_do_dia():
    record = med(kind="prn", schedule=None, in_routine=False, prn_when="Dor", starts_on=MONTH)
    day = date(2026, 12, 8)
    records = [
        admin(record, house_instant(day, time(6, 0)), "1"),
        admin(record, house_instant(day, time(12, 0)), "2"),
        admin(record, house_instant(day, time(13, 0)), "3", replaced_by_id="2"),
    ]
    [row] = build([record], records=records)
    assert row["time"] is None
    assert row["cells"][7]["count"] == 2
    assert [e["id"] for e in row["cells"][7]["entries"]] == ["1", "2"]
    assert "count" not in row["cells"][8]


def test_grade_de_mes_futuro_so_tem_previsao():
    rows = doses.grid([med(starts_on=MONTH)], [], [], date(2027, 1, 1), NOW, entry=dict)
    assert [r["time"] for r in rows] == ["08:00", "20:00"]
    assert set(marks(rows[0]).values()) == {"pending"} and len(rows[0]["cells"]) == 31
