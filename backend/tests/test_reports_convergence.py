"""019, Phase 7 (convergência): textos no limite no PDF, rastro por pedido, registros que não
podem sumir, faixa do resumo, Rotina não gerada no plantão, faixas de colunas e dia da semana."""

from dataclasses import replace
from datetime import date, time, timedelta
from decimal import Decimal
from types import SimpleNamespace

from app.care.models import Definition, FieldDef
from app.care.routine_state import InMemoryRoutineStateStore
from app.care.shifts import Shift
from app.care.variable_models import NewObservation, Observation
from app.reports import builder
from app.reports.pdf import render
from app.residents.assessments import AssessmentRecord, AssessmentVersion
from tests.contracts.test_019_relatorio_residente import (
    MONDAY,
    login,
    new_resident,
    pdf,
    rid,
    started,
)
from tests.test_reports_builder import DAY, house_instant, source, task, unit
from tests.test_reports_pdf import document, grid, read

LONG = ("palavra " * 260)[:2000]


def observation(field_key, variable, *, number=None, text=None, low=None, high=None):
    at = house_instant(DAY, time(10))
    data = NewObservation(
        field_key=field_key,
        field_label=field_key,
        field_type="decimal" if number is not None else "textarea",
        variable=variable,
        via_link=False,
        kind="number" if number is not None else "text",
        number=None if number is None else Decimal(number),
        text=text,
        flag=None,
        unit="°C" if number is not None else None,
        range_min=None if low is None else Decimal(low),
        range_max=None if high is None else Decimal(high),
        alert=None,
    )
    return Observation(
        id=len(field_key),
        task_id="t",
        resident_id="r",
        template_id="m",
        template_version=1,
        data=data,
        measured_at=at,
        recorded_at=at,
        recorded_by_id="u1",
        recorded_by_name="Ana Lima",
    )


def done(**values):
    at = house_instant(DAY, time(10, 5))
    return task(status="completed", values=values, done_by_id="u1", done_by_name="Ana", done_at=at)


DEFINITION = Definition(
    "Sinais",
    "",
    True,
    (
        FieldDef(key="temp", label="Temperatura", type="decimal"),
        FieldDef(key="occurrence", label="Intercorrências", type="textarea"),
        FieldDef(key="note", label="Observação", type="textarea"),
    ),
)


def document_with(chosen, **values):
    found = [observation("temp", "temperatura", number="36.5", low="35", high="37.5")]
    if values.get("occurrence"):
        found.append(observation("occurrence", "intercorrencias", text=values["occurrence"]))
    return builder.build(
        source(
            tasks=[done(temp="36.5", **values)],
            definitions={"t": DEFINITION},
            observations=found,
        ),
        chosen,
    )


def records(found):
    units = next(b for b in found["blocks"] if b["key"] == "care")["units"]
    table = next((u for u in units if u.get("key") == "care-records"), None)
    return [] if table is None else [row[4]["text"] for row in table["rows"]]


def test_t037_sem_medicoes_o_atendimento_mostra_valores_e_observacao():
    [shown] = records(document_with(("care",), note="Comeu pouco"))
    assert "Temperatura: 36,5" in shown and "Observação: Comeu pouco" in shown
    # Com Medições, a observação já está na tabela delas e não se repete.
    assert records(document_with(("measures", "care"), note="Comeu pouco")) == []


def test_t037_intercorrencia_entra_sempre_nos_registros_descritivos():
    [shown] = records(document_with(("measures", "care"), occurrence="Queda sem lesão"))
    assert "Intercorrências: Queda sem lesão" in shown


def test_t038_avaliacao_sem_faixa_nao_apaga_a_faixa_da_variavel():
    recorded = house_instant(DAY, time(18))
    version = AssessmentVersion(
        "av", 1, DAY, {"vitals": {"temperature": "36.8"}}, (), "u1", "Ana", None, recorded, None
    )
    found = builder.build(
        source(
            tasks=[done(temp="36.5")],
            observations=[observation("temp", "temperatura", number="36.5", low="35", high="37")],
            assessments=[AssessmentRecord("av", "r", version, recorded, "Ana")],
        ),
        ("measures",),
    )
    [row] = unit(found, "measures", "summary")["rows"]
    assert row[1]["text"] == "35–37 °C" and row[2]["text"] == "2"


def test_t040_muitas_variaveis_viram_faixas_com_a_observacao_so_na_primeira():
    found = [observation(f"f{n}", f"v{n:02d}", number="1") for n in range(10)]
    built = builder.build(source(tasks=[done()], observations=found), ("measures",))
    tables = [u for u in built["blocks"][0]["units"] if u.get("key") == "measures"]
    assert [len(t["columns"]) for t in tables] == [10, 7]
    assert tables[0]["columns"][-2:] == ["Observação", "Autor"]
    assert "Observação" not in tables[1]["columns"]
    assert tables[1]["title"].endswith("(2 de 2)")
    render(built)


def test_t041_grade_com_dia_da_semana():
    built = builder.build(source(tasks=[task()]), ("care",))
    assert unit(built, "care", "care-grid")["columns"][1] == "qui 10/12"


def test_t035_textos_no_limite_saem_inteiros_no_pdf():
    """`textarea` de 2.000 em coluna estreita, várias no mesmo atendimento, e nota longa numa
    grade de 16 dias: antes a geração quebrava com "row is too high"."""
    observed = {"text": f"{LONG} FIMOBS", "note": f"{LONG} FIMNOTA"}
    measures = {
        "type": "table",
        "key": "measures",
        "columns": ["Dia", "Hora", *(f"V{n}" for n in range(7)), "Observação", "Autor"],
        "rows": [[{"text": "1"}] * 9 + [observed, {"text": "AL"}]],
    }
    care = grid("care-grid", 16, 2)
    care["rows"][0][3] = {"text": "R*", "sub": "AL", "note": f"* corrigido: {LONG} FIMGRADE"}
    _pages, text = read(render(document([measures, care])))
    assert "FIMOBS" in text and "FIMNOTA" in text and "FIMGRADE" in text


def test_t036_request_id_reusado_para_outro_pedido_grava_outro_rastro(tmp_path):
    with started(tmp_path) as (app, _clock, events):
        nurse = login(app, "enfermeira")
        first, second = new_resident(nurse, "Maria Fictícia"), new_resident(nurse, "José Fictício")
        request_id = rid()
        for _repeat in range(2):
            assert pdf(nurse, first, request_id).status_code == 200
        assert len(events.events) == 1
        assert pdf(nurse, second, request_id).status_code == 200
        assert pdf(nurse, first, request_id, blocks=["supplies"]).status_code == 200
        assert [e.resident_id for e in events.events] == [first, second, first]


class Shifts:
    async def current(self):
        return SimpleNamespace(shifts=(Shift("s1", "Diurno", time(7), time(19)),))


def test_t039_plantao_marca_a_rotina_nao_gerada(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        nurse = login(app, "gestora")
        maria = new_resident(nurse)
        service = app.state.reports.service
        service.sources = replace(service.sources, shifts=SimpleNamespace(store=Shifts()))
        yesterday = date.fromisoformat(MONDAY) - timedelta(days=1)
        state = app.state.care.tasks.sync.state = InMemoryRoutineStateStore()
        state.days[yesterday - timedelta(days=1)] = house_instant(yesterday, time(8))
        day = (yesterday - timedelta(days=1)).isoformat()
        url = f"/api/reports/residents/{maria}"
        # Sem registro no período o documento sai vazio: usa um uso de material no plantão.
        item = nurse.post(
            "/api/supplies/items",
            json={
                "requestId": rid(),
                "name": "Fralda M",
                "category": "Fraldas",
                "unit": "unidade",
                "priceCents": 0,
            },
        ).json()["item"]
        used = nurse.post(
            f"/api/supplies/residents/{maria}/uses",
            json={"requestId": rid(), "itemId": item["id"], "usedAt": f"{day}T10:00"},
        )
        assert used.status_code == 201, used.text
        found = nurse.get(url, params={"from": day, "to": day, "shift": "s1"}).json()
        highlights = next(b for b in found["blocks"] if b["key"] == "highlights")["units"]
        table = next(u for u in highlights if u.get("key") == "highlights")
        assert [row[1]["text"] for row in table["rows"]] == ["Rotina não gerada"]
