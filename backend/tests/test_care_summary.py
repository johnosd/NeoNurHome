"""Resumo de rotinas do dia (014): `summarize` puro e a faixa de pausa pela API.

O formato HTTP completo está nos contratos travados da 014; aqui ficam as regras de borda que
eles não cobrem (hora fora de 6h-22h, fuso, cancelada, dia vazio, pausa geral).
"""

from datetime import UTC, time, timedelta

from app.care.routine import house_instant
from app.care.summary import summarize
from tests.contracts.test_012_rotina_cuidados import (
    assign,
    login,
    new_resident,
    rid,
    started,
    template,
)
from tests.test_care_routine import MONDAY, task

NOW = house_instant(MONDAY, time(12, 0))  # segunda 12:00 em São Paulo


def at(hour: int, minute: int = 0, **changes):
    moment = time(hour, minute)
    return task(time=moment, scheduled_at=house_instant(MONDAY, moment), **changes)


def by_hour(found: dict) -> dict[int, dict]:
    return {h["hour"]: h for h in found["hours"]}


def test_todas_as_situacoes_contam_uma_vez_e_cancelada_fica_fora():
    tasks = [
        at(7, status="completed"),
        at(8, status="skipped"),
        at(9),  # pendente há 3 h: atrasada
        at(14),  # pendente, futura: aberta
        at(18, status="cancelled"),
    ]
    found = summarize(tasks, NOW)
    assert found["counts"] == {"done": 1, "open": 1, "late": 1, "skipped": 1, "cancelled": 1}
    assert found["total"] == 4
    hours = by_hour(found)
    assert hours[7]["done"] == 1 and hours[8]["skipped"] == 1
    assert hours[9]["late"] == 1 and hours[14]["open"] == 1
    assert 18 not in hours or sum(v for k, v in hours[18].items() if k != "hour") == 0


def test_eixo_minimo_6_a_22_e_se_estende_para_00h30_e_23h30():
    empty = summarize([], NOW)
    assert [h["hour"] for h in empty["hours"]] == list(range(6, 23))
    assert empty["total"] == 0
    wide = summarize([at(0, 30), at(23, 30)], NOW)
    assert [h["hour"] for h in wide["hours"]] == list(range(0, 24))
    assert by_hour(wide)[0]["late"] == 1 and by_hour(wide)[23]["open"] == 1


def test_a_hora_e_a_agendada_no_fuso_da_casa_nao_a_utc():
    # 23:00 em São Paulo = 02:00 UTC do dia seguinte: ainda cai na coluna 23.
    found = summarize([at(23, 0)], NOW)
    assert by_hour(found)[23]["open"] == 1
    assert at(23, 0).scheduled_at.astimezone(UTC).hour == 2


def test_hora_do_registro_nao_muda_a_coluna():
    done = at(8, status="completed", done_at=house_instant(MONDAY, time(11, 40)))
    assert by_hour(summarize([done], NOW))[8]["done"] == 1


def test_em_atendimento_conta_como_aberta_e_a_soma_das_horas_fecha_com_os_totais():
    from app.care.task_models import Lock

    held = at(9, lock=Lock("u", "Ana", NOW - timedelta(minutes=2), NOW - timedelta(minutes=1)))
    tasks = [held, at(9), at(10), at(10, status="skipped"), at(13)]
    found = summarize(tasks, NOW)
    assert found["counts"]["open"] == 2  # a reservada (aberta) e a das 13h
    for key in ("done", "open", "late", "skipped"):
        assert sum(h[key] for h in found["hours"]) == found["counts"][key]
    assert found["total"] == 5


def test_pausa_geral_ativa_aparece_em_hoje_e_some_ao_retomar_ou_em_ontem(tmp_path):
    """FR-018: `pause` = {since} só em Hoje e só com a pausa ativa agora."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        eva = new_resident(enfermeira, "Eva Fictícia")
        assign(enfermeira, eva, template(enfermeira, "Sinais vitais")["id"], ["14:00"])
        gestora = login(app, "gestora")
        assert gestora.get("/api/care/routine/summary").json()["pause"] is None

        paused = gestora.post(
            "/api/care/routine/pause", json={"requestId": rid(), "reason": "Manutenção"}
        )
        assert paused.status_code == 200, paused.text
        today = gestora.get("/api/care/routine/summary").json()
        assert today["pause"] == {"since": "2026-12-07T09:00"}
        assert gestora.get("/api/care/routine/summary?day=yesterday").json()["pause"] is None

        resumed = gestora.post("/api/care/routine/resume", json={"requestId": rid()})
        assert resumed.status_code == 200, resumed.text
        assert gestora.get("/api/care/routine/summary").json()["pause"] is None
