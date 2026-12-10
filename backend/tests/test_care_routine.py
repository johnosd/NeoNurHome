"""Regras puras da Rotina (012, logic/tasks.md): ocorrências, situação, janela e pausa geral."""

from dataclasses import replace
from datetime import UTC, date, datetime, time, timedelta

from app.care.assignment_models import AssignmentRecord, AssignmentState
from app.care.routine import (
    LATE_AFTER,
    LOCK_TTL,
    desired_tasks,
    house_instant,
    in_pause,
    late_record,
    occurrences_on,
    task_status,
    window_open,
)
from app.care.schedule import schedule_from_json
from app.care.task_models import Lock, TaskRecord

MONDAY = date(2026, 12, 7)
CREATED = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)  # segunda 09:00 em São Paulo


def daily(*times: str):
    return schedule_from_json({"kind": "daily", "times": list(times)})


def record(**state) -> AssignmentRecord:
    base = AssignmentState(
        template_version=1,
        starts_on=MONDAY,
        ends_on=None,
        ended_at=None,
        notes=None,
        paused_on=None,
        resume_on=None,
        schedules=(daily("07:00", "14:00"),),
    )
    return AssignmentRecord(
        id="a1",
        resident_id="r1",
        template_id="t1",
        version=1,
        state=replace(base, **state),
        created_at=CREATED,
        updated_at=CREATED,
        updated_by_name="Enfermeira",
    )


def task(**changes) -> TaskRecord:
    at = house_instant(MONDAY, time(14, 0))
    base = TaskRecord(
        id="t",
        resident_id="r1",
        assignment_id="a1",
        template_id="t1",
        template_version=1,
        day=MONDAY,
        time=time(14, 0),
        scheduled_at=at,
        status="pending",
        lock=None,
        values=None,
        alerts={},
        done_by_id=None,
        done_by_name=None,
        done_at=None,
        skip_reason=None,
        skip_note=None,
        version=1,
        created_at=CREATED,
        updated_at=CREATED,
    )
    return replace(base, **changes)


def test_instante_da_casa_e_utc_menos_3():
    assert house_instant(MONDAY, time(9, 0)) == CREATED


def test_vigencia_inicio_fim_e_pausa():
    assert occurrences_on(record(), MONDAY) == [time(7), time(14)]
    assert occurrences_on(record(starts_on=MONDAY + timedelta(days=1)), MONDAY) == []
    assert occurrences_on(record(ends_on=MONDAY), MONDAY) == [time(7), time(14)]
    assert occurrences_on(record(ends_on=MONDAY), MONDAY + timedelta(days=1)) == []
    paused = record(paused_on=MONDAY, resume_on=MONDAY + timedelta(days=2))
    assert occurrences_on(paused, MONDAY + timedelta(days=1)) == []
    assert occurrences_on(paused, MONDAY + timedelta(days=2)) == [time(7), time(14)]


def test_encerrada_no_meio_do_dia_mantem_so_o_que_veio_antes():
    ended = record(ended_at=house_instant(MONDAY, time(10, 0)))
    assert occurrences_on(ended, MONDAY) == [time(7)]
    assert occurrences_on(ended, MONDAY + timedelta(days=1)) == []


def test_dia_31_em_fevereiro_vale_o_ultimo_dia():
    monthly = record(
        starts_on=date(2027, 2, 1),
        schedules=(schedule_from_json({"kind": "monthly", "monthDays": [31], "times": ["20:00"]}),),
    )
    assert occurrences_on(monthly, date(2027, 2, 28)) == [time(20)]
    assert occurrences_on(monthly, date(2027, 2, 27)) == []


def test_desejadas_so_depois_de_after_fr005():
    tasks = desired_tasks(record(), MONDAY, after=CREATED)
    assert [(t.time, t.template_version, t.assignment_id) for t in tasks] == [(time(14), 1, "a1")]
    assert tasks[0].scheduled_at == house_instant(MONDAY, time(14))


def test_desejadas_fora_da_pausa_geral():
    start = house_instant(MONDAY, time(10))
    assert desired_tasks(record(), MONDAY, after=CREATED, pauses=[(start, None)]) == []
    back = house_instant(MONDAY, time(13))
    assert [
        t.time for t in desired_tasks(record(), MONDAY, after=CREATED, pauses=[(start, back)])
    ] == [time(14)]
    assert in_pause(start, [(start, back)]) and not in_pause(back, [(start, back)])


def test_atrasado_aos_30_minutos():
    at = task().scheduled_at
    assert task_status(task(), at + LATE_AFTER - timedelta(minutes=1)) == "pending"
    assert task_status(task(), at + LATE_AFTER) == "pending"
    assert task_status(task(), at + LATE_AFTER + timedelta(minutes=1)) == "late"


def test_reserva_ativa_ate_15_minutos_sem_atividade():
    seen = house_instant(MONDAY, time(9))
    held = task(lock=Lock("u", "Ana", seen, seen))
    assert task_status(held, seen + LOCK_TTL - timedelta(seconds=1)) == "in_progress"
    assert task_status(held, seen + LOCK_TTL) == "pending"
    assert task_status(task(status="completed"), seen) == "done"
    assert task_status(task(status="skipped"), seen) == "skipped"
    assert task_status(task(status="cancelled"), seen) == "cancelled"


def test_janela_ate_o_fim_do_dia_seguinte():
    assert window_open(task(), house_instant(MONDAY + timedelta(days=1), time(23, 59)))
    assert not window_open(task(), house_instant(MONDAY + timedelta(days=2), time(0, 0)))


def test_registrado_depois():
    at = task().scheduled_at
    assert not late_record(task(), at + LATE_AFTER)
    assert late_record(task(), at + LATE_AFTER + timedelta(minutes=1))
