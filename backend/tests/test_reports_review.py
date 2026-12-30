"""019, Phase 11: classificação da dose avulsa, Rotina não gerada, símbolos no PDF, correções em
cadeia, unidades e destaques por bloco (T047 a T055, T059)."""

from dataclasses import replace
from datetime import time, timedelta
from decimal import Decimal

import pytest

from app.care.assignment_models import Schedule
from app.care.models import Definition, FieldDef
from app.care.task_models import Correction
from app.reports import builder
from app.reports.pdf import render
from app.residents.assessments import AssessmentRecord
from tests.contracts.test_019_relatorio_residente import (
    assign_vitals,
    complete,
    login,
    new_resident,
    report,
    rows_of_routine,
    started,
)
from tests.test_reports_builder import DAY, given, house_instant, medication, source, task, unit
from tests.test_reports_convergence import assessed, observation
from tests.test_reports_pdf import read

NEXT = DAY + timedelta(days=1)


def daily(*hours):
    return Schedule("daily", tuple(time(h) for h in hours))


def names(found, block):
    units = next(b for b in found["blocks"] if b["key"] == block)["units"]
    return [u.get("key") or u["text"] for u in units]


# T047 --------------------------------------------------------------------------------------------
@pytest.mark.parametrize("kind", ["prn", "scheduled"])
def test_t047_dose_avulsa_continua_se_necessario_depois_de_mudar_o_tipo(kind):
    found = builder.build(
        source(
            medications=[medication(kind=kind)],
            administrations=[given("g", None, note="Dor forte")],
        ),
        ("highlights", "medication"),
    )
    [row] = unit(found, "highlights", "highlights")["rows"]
    assert row[1]["text"] == "Se necessário" and "Dor forte" in row[2]["text"]
    assert "1 se necessário" in unit(found, "highlights", "counts")["cards"][0]["text"]
    [row] = unit(found, "medication", "dose-exceptions")["rows"]
    assert row[1]["text"] == "se necessário" and row[5]["text"] == "Dor forte"
    assert "off-routine" not in names(found, "medication")


# T048 --------------------------------------------------------------------------------------------
def test_t048_trecho_inteiro_sem_rotina_gerada_diz_rng():
    found = builder.build(
        source(
            administrations=[given("g", None, note="Dor")],
            medications=[
                medication(schedule=daily(8, 20)),
                medication("later", schedule=daily(8), starts_on=NEXT),
                medication("loose", schedule=daily(8), in_routine=False),
            ],
            not_generated=[DAY],
        ),
        ("care", "medication"),
    )
    [message, _records] = next(b for b in found["blocks"] if b["key"] == "care")["units"]
    assert message["type"] == "empty" and "RNG" in message["text"]
    assert "qui 10/12" in message["text"] and "Nenhum cuidado previsto" not in message["text"]
    rows = unit(found, "medication", "dose-grid")["rows"]
    assert [[c["text"] for c in row] for row in rows] == [
        ["08:00 · Insulina 100 UI/mL", "RNG"],
        ["20:00 · Insulina 100 UI/mL", "RNG"],
    ]
    render(found)


def test_t048_dia_gerado_sem_nada_previsto_continua_dizendo_que_nao_havia():
    found = builder.build(
        source(administrations=[given("g", None, note="Dor")]), ("care", "medication")
    )
    assert names(found, "care")[0] == "Nenhum cuidado previsto no período."
    assert "Nenhuma dose prevista na Rotina no período." in names(found, "medication")


# T049 --------------------------------------------------------------------------------------------
def test_t049_simbolo_sem_desenho_na_fonte_nao_some_do_pdf():
    def printed(text):  # `read` devolve o texto do PDF sem espaços
        skipped = task(
            "p",
            kind="adhoc",
            assignment_id=None,
            template_id=None,
            title="Curativo",
            status="skipped",
            skip_reason="other",
            skip_note=text,
        )
        found = builder.build(source(tasks=[skipped]), ("care",))
        return read(render(found))[1]

    assert "Bom[símbolo]fim" in printed("Bom 👍🏽 fim")
    assert "veio[símbolo]hoje" in printed("veio 👨‍👩‍👧 hoje")  # uma família, um símbolo
    assert "abc" in printed("a\tb\x07c")
    assert "≥38°C❤" in printed("≥ 38 °C ❤️")
    assert "coração" in printed("corac\u0327a\u0303o")  # acentos separados, como alguns teclados


# T050 --------------------------------------------------------------------------------------------
def test_t050_pontuais_iguais_no_mesmo_horario_tem_uma_linha_cada():
    adhoc = dict(kind="adhoc", assignment_id=None, template_id=None, title="Curativo")
    tasks = [task("p", **adhoc), task("q", **adhoc), task("r", NEXT, **adhoc)]
    found = builder.build(
        source(tasks=tasks, period=replace(source().period, until=NEXT)), ("care",)
    )
    rows = [[c["text"] for c in row] for row in unit(found, "care", "care-grid")["rows"]]
    label = "10:00 · Curativo (pontual)"
    assert rows == [[label, "SR", "SR"], [label, "SR", ""]]


# T051 e T052 -------------------------------------------------------------------------------------
FORM = Definition(
    "Sinais",
    "",
    True,
    (
        FieldDef(key="temp", label="Temperatura", type="decimal", unit="°C"),
        FieldDef(key="note", label="Observação", type="textarea"),
        FieldDef(key="plan", label="Conduta", type="textarea"),
    ),
)


def correction(hour, before, after, actor=("u1", "Ana Lima")):
    return Correction("t", house_instant(DAY, time(hour)), *actor, before, after)


def care_document(chosen, corrections=(), **values):
    done = task(
        status="completed",
        values=values,
        alerts={"temp": "high"},
        done_by_id="u1",
        done_by_name="Ana Lima",
        done_at=house_instant(DAY, time(10, 5)),
    )
    return builder.build(
        source(
            tasks=[done],
            definitions={"t": FORM},
            corrections={"t": list(corrections)},
            observations=[observation("temp", "temperatura", number=values["temp"])],
        ),
        chosen,
    )


def test_t051_cada_campo_corrigido_guarda_a_marca_e_o_anterior_dele():
    first = {"temp": "38.2", "note": "Agitada"}
    second = {"temp": "38.4", "note": "Agitada"}
    third = {"temp": "38.4", "note": "Calma"}
    found = care_document(
        ("measures",),
        [correction(11, first, second), correction(12, second, third, ("u2", "Bia Souza"))],
        **third,
    )
    row = unit(found, "measures", "measures")["rows"][0]
    assert row[2]["text"] == "38,4*"
    assert row[3]["note"] == (
        "* corrigido: antes Observação Agitada; por BS em 10/12 às 12:00 "
        "* corrigido: antes Temperatura 38,2 °C; por AL em 10/12 às 11:00"
    )


def test_t051_correcao_que_apaga_tudo_continua_nos_registros_descritivos():
    before, after = {"temp": "38.2"}, {"temp": None}
    done = task(status="completed", values=after, done_by_id="u1", done_by_name="Ana Lima")
    found = builder.build(
        source(
            tasks=[done],
            definitions={"t": FORM},
            corrections={"t": [correction(11, before, after)]},
        ),
        ("measures", "care"),
    )
    [row] = unit(found, "care", "care-records")["rows"]
    assert row[4]["text"] == "Sem valores" and "antes Temperatura 38,2 °C" in row[4]["note"]


def test_t051_avaliacao_com_duas_correcoes_marca_as_duas_medidas():
    versions = [
        assessed(1, 9, {"weight": "58", "temperature": "36.8"}),
        assessed(2, 10, {"weight": "58.4", "temperature": "36.8"}),
        assessed(3, 11, {"weight": "58.4", "temperature": "37"}),
    ]
    record = AssessmentRecord("av", "r", versions[-1], versions[0].recorded_at, "Ana Lima")
    found = builder.build(
        source(assessments=[record], assessment_versions={"av": versions}), ("measures",)
    )
    row = unit(found, "measures", "measures")["rows"][0]
    assert {row[2]["text"], row[3]["text"]} == {"58,4*", "37*"}
    assert "antes Peso 58 kg" in row[4]["note"] and "antes Temperatura 36,8 °C" in row[4]["note"]


def test_t051_nota_da_dose_diz_o_que_mudou():
    def note(old, new):
        dose = task(status="completed", kind="medication", medication_id="med", template_id=None)
        found = builder.build(
            source(
                tasks=[dose],
                administrations=[
                    given("a", "t", replaced_by_id="b", **old),
                    given("b", "t", replaces_id="a", **new),
                ],
            ),
            ("medication",),
        )
        return unit(found, "medication", "dose-exceptions")["rows"][0][5]["note"]

    amount = dict(applied_amount=Decimal(4), applied_unit="UI")
    assert "antes Administrado (4 UI. Braço direito);" in note(
        amount | {"note": "Braço direito"}, amount | {"note": "Braço esquerdo"}
    )
    refused = dict(outcome="not_given", reason="refused", note="Cuspiu")
    assert "antes Não administrado (Recusou — Cuspiu);" in note(refused, {})
    assert "antes Administrado (sem observação);" in note({}, {"note": "Com água"})


def test_t052_numero_com_unidade_e_marca_e_observacoes_com_rotulo():
    values = {"temp": "38.4", "note": "Agitada", "plan": "Avisar médico"}
    [row] = unit(care_document(("care",), **values), "care", "care-records")["rows"]
    assert row[4]["text"].startswith("Temperatura: ▲ 38,4 °C · Observação: Agitada")
    assert "▲" in unit(care_document(("care",), **values), "care", "care-records")["note"]
    row = unit(care_document(("measures",), **values), "measures", "measures")["rows"][0]
    assert row[3]["text"] == "Observação: Agitada · Conduta: Avisar médico"


# T053 --------------------------------------------------------------------------------------------
def test_t053_quantidade_no_destaque_e_dia_da_dose_registrada_depois():
    late = dict(note="Atrasou", applied_amount=Decimal(6), applied_unit="UI")
    dose = task(status="completed", kind="medication", medication_id="med", template_id=None)
    found = builder.build(
        source(
            tasks=[dose],
            administrations=[
                given("p", None, **(late | {"note": "Glicemia alta"})),
                given("a", "t", at=time(9), day=NEXT, replaced_by_id="b", **late),
                given("b", "t", at=time(9), day=NEXT, replaces_id="a", **late),
            ],
        ),
        ("highlights", "medication"),
    )
    [row] = unit(found, "highlights", "highlights")["rows"]
    assert row[2]["text"] == "Insulina 100 UI/mL, 6 UI: Glicemia alta"
    rows = unit(found, "medication", "dose-exceptions")["rows"]
    assert {row[2]["text"] for row in rows} == {"10:00", "11/12 09:00"}


# T054 --------------------------------------------------------------------------------------------
def test_t054_registro_salvo_no_meio_da_leitura_refaz_a_leitura(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse)
        assign_vitals(nurse, maria, ["10:00"])
        [row] = rows_of_routine(nurse)
        reader = app.state.reports.service.reader
        original, calls = reader.observations, []

        async def observations(*args, **kwargs):
            found = await original(*args, **kwargs)
            calls.append(1)
            if len(calls) == 1:  # salvo depois de as tarefas terem sido lidas
                task_id = row["id"]
                store = app.state.care.tasks.tasks
                store.tasks[task_id] = replace(
                    store.tasks[task_id],
                    status="skipped",
                    skip_reason="refused",
                    version=store.tasks[task_id].version + 1,
                )
            return found

        reader.observations = observations
        found = report(nurse, maria)
        assert len(calls) == 2
        assert unit(found, "care", "care-grid")["rows"][0][1]["text"] == "N"


def test_t054_sem_mudanca_le_uma_vez(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse)
        assign_vitals(nurse, maria, ["10:00"])
        complete(nurse, rows_of_routine(nurse)[0]["id"], "36.5")
        reader = app.state.reports.service.reader
        original, calls = reader.observations, []

        async def observations(*args, **kwargs):
            calls.append(1)
            return await original(*args, **kwargs)

        reader.observations = observations
        report(nurse, maria)
        assert len(calls) == 1


# T055 --------------------------------------------------------------------------------------------
def test_t055_data_absurda_e_recusada_sem_derrubar_a_rota(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse)
        for day in ("0001-01-01", "0002-12-10"):
            response = nurse.get(f"/api/reports/residents/{maria}", params={"from": day, "to": day})
            assert response.status_code == 400 and response.json()["field"] == "from"


# T059 --------------------------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("blocks", "expected"),
    [
        (("measures", "care"), ["Temperatura", "Volume"]),
        (("care",), ["Temperatura", "Volume"]),  # sem Medições, os números saem em Cuidados
        (("measures",), ["Temperatura"]),  # campo livre não aparece em Medições
        (("medication",), []),
    ],
)
def test_t059_fora_da_faixa_segue_o_que_o_documento_mostra(blocks, expected):
    form = Definition(
        "Sinais",
        "",
        True,
        (
            FieldDef(key="temp", label="Temperatura", type="decimal", unit="°C"),
            FieldDef(key="vol", label="Volume", type="decimal", unit="mL"),
        ),
    )
    alerts = {"temp": "high", "vol": "high"}
    done = task(
        status="completed",
        values={"temp": "38.4", "vol": "150"},
        alerts=alerts,
        done_by_id="u1",
        done_by_name="Ana Lima",
        done_at=house_instant(DAY, time(10, 5)),
    )
    found = []
    for key, code, number in (("temp", "temperatura", "38.4"), ("vol", None, "150")):
        base = observation(key, code or "livre", number=number)
        label = "Volume" if code is None else "Temperatura"
        data = replace(base.data, variable=code, field_label=label, alert="high")
        found.append(replace(base, id=key, data=data))
    document = builder.build(
        source(tasks=[done], definitions={"t": form}, observations=found),
        ("highlights", *blocks),
    )
    units = next(b for b in document["blocks"] if b["key"] == "highlights")["units"]
    rows = [r for u in units if u.get("key") == "highlights" for r in u["rows"]]
    assert [r[1]["text"] for r in rows] == ["Fora da faixa"] * bool(expected)
    detail = rows[0][2]["text"] if rows else ""
    assert [name for name in ("Temperatura", "Volume") if name in detail] == expected
    assert any("Nenhuma exceção" in u.get("text", "") for u in units) is not bool(expected)
