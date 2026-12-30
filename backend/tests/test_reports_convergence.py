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


def administration(ident, hour, outcome="given", *, day=DAY, **extra):
    at = house_instant(day, time(hour))
    base = dict(
        id=ident,
        medication_id="m1",
        task_id=None,
        scheduled_at=None,
        given_at=at,
        outcome=outcome,
        note="Observação",
        reason=None,
        actor_id="u1",
        actor_name="Ana Lima",
        recorded_at=at,
        snapshot=SimpleNamespace(
            name="Dipirona Fictícia", strength="500 mg", dose="1 comprimido", route="oral"
        ),
        replaces_id=None,
        replaced_by_id=None,
        applied_amount=None,
        applied_unit=None,
    )
    return SimpleNamespace(**(base | extra))


def test_t042_se_necessario_corrigida_para_nao_administrado_nao_sai_como_dada():
    found = builder.build(
        source(
            administrations=[
                administration("a1", 9, replaced_by_id="a2"),
                administration("a2", 9, "not_given", replaces_id="a1", reason="refused"),
            ]
        ),
        ("highlights", "medication"),
    )
    [row] = unit(found, "highlights", "highlights")["rows"]
    assert row[1]["text"] == "Não administrado"
    assert "Recusou — Observação" in row[2]["text"]
    cards = next(u for u in found["blocks"][0]["units"] if u["type"] == "cards")["cards"]
    assert "1 não administrada" in cards[0]["text"] and "0 se necessário" in cards[0]["text"]


def test_t043_dose_variavel_corrigida_traz_a_quantidade_vigente():
    old = dict(task_id="t", applied_amount=Decimal(4), applied_unit="UI", replaced_by_id="a2")
    new = dict(task_id="t", applied_amount=Decimal(6), applied_unit="UI", replaces_id="a1")
    found = builder.build(
        source(
            tasks=[replace(task(status="completed"), kind="medication", medication_id="m1")],
            administrations=[
                administration("a1", 10, note=None, **old),
                administration("a2", 10, note=None, **new),
            ],
        ),
        ("medication",),
    )
    [row] = unit(found, "medication", "dose-exceptions")["rows"]
    assert row[5]["text"] == "6 UI" and "4 UI" in row[5]["note"]


class Administrations:
    def __init__(self, *found):
        self.found = found

    async def list_for_resident(self, _resident_id):
        return []

    async def administrations_for_resident(self, _resident_id, *, since, until):
        return [a for a in self.found if since <= a.given_at < until]

    async def get_administration(self, ident):
        return next((a for a in self.found if a.id == ident), None)


def test_t044_horario_corrigido_para_dentro_do_plantao_mantem_marca_e_horario_anterior(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        nurse = login(app, "gestora")
        maria = new_resident(nurse)
        day = date.fromisoformat(MONDAY) - timedelta(days=1)
        store = Administrations(
            administration("a1", 6, day=day, replaced_by_id="a2"),  # antes do plantão das 07h
            administration("a2", 8, day=day, replaces_id="a1"),
        )
        service = app.state.reports.service
        service.sources = replace(
            service.sources, shifts=SimpleNamespace(store=Shifts()), medication=store
        )
        found = nurse.get(
            f"/api/reports/residents/{maria}",
            params={"from": day.isoformat(), "to": day.isoformat(), "shift": "s1"},
        ).json()
        [row] = unit(found, "medication", "dose-exceptions")["rows"]
        assert row[4]["text"] == "Administrado"
        assert "antes Administrado às 06:00" in row[5]["note"]


def use(ident, hour, *, day=DAY):
    at = house_instant(day, time(hour))
    return SimpleNamespace(
        id=ident,
        item_id="i1",
        used_at=at,
        recorded_at=at,
        actor_id="u1",
        actor_name="Ana Lima",
        quantity=2,
        snapshot=SimpleNamespace(name="Fralda M", unit="unidade", category="Fraldas"),
    )


def test_t045_material_com_horario_ou_dia_corrigido_traz_o_anterior_na_nota():
    def note(previous):
        found = builder.build(
            source(uses=[use("u2", 10)], previous_uses={"u2": previous}), ("supplies",)
        )
        return unit(found, "supplies", "supply-days")["rows"][0][1]["note"]

    assert "antes Fralda M 2 às 08:00;" in note(use("u1", 8))
    assert "antes Fralda M 2 em 09/12 às 08:00;" in note(use("u1", 8, day=DAY - timedelta(days=1)))
    assert "antes Fralda M 2;" in note(use("u1", 10))


def assessed(number, hour, vitals, *, day=DAY, recorded=DAY, actor=("u1", "Ana Lima")):
    at = house_instant(recorded, time(hour))
    data = {"vitals": vitals} if vitals else {}
    return AssessmentVersion("av", number, day, data, (), *actor, None, at, None)


def measures_of(found):
    return unit(found, "measures", "measures")


BIA = ("u2", "Bia Souza")


class Assessments:
    def __init__(self, *versions):
        self.all = list(versions)

    async def list_for_resident(self, resident_id):
        first, last = self.all[0], self.all[-1]
        return [AssessmentRecord("av", resident_id, last, first.recorded_at, first.actor_name)]

    async def versions(self, _assessment_id):
        return self.all


def test_t046_avaliacao_corrigida_sai_marcada_com_o_anterior_e_na_hora_da_medicao(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        nurse = login(app, "gestora")
        maria = new_resident(nurse)
        day = date.fromisoformat(MONDAY) - timedelta(days=1)
        store = Assessments(
            assessed(1, 9, {"weight": "58", "temperature": "36.8"}, day=day, recorded=day),
            assessed(
                2,
                15,
                {"weight": "58.4", "temperature": "36.8"},
                day=day,
                recorded=day,
                actor=BIA,
            ),
        )
        service = app.state.reports.service
        service.sources = replace(service.sources, assessments=SimpleNamespace(store=store))
        found = nurse.get(
            f"/api/reports/residents/{maria}",
            params={"from": day.isoformat(), "to": day.isoformat()},
        ).json()
        table = measures_of(found)
        cells = {
            head.split()[0]: c for head, c in zip(table["columns"], table["rows"][0], strict=True)
        }
        assert cells["Peso"]["text"] == "58,4*" and cells["Temperatura"]["text"] == "36,8"
        assert cells["Hora"]["text"] == "09:00"  # a hora da medição, não a da correção
        note = cells["Observação"]["note"]
        assert note.startswith("* corrigido: antes Peso 58 kg; por BS em ")
        assert note.endswith("às 15:00")


def corrected(*versions):
    record = AssessmentRecord("av", "r", versions[-1], versions[0].recorded_at, "Ana Lima")
    found = builder.build(
        source(assessments=[record], assessment_versions={"av": list(versions)}), ("measures",)
    )
    table = measures_of(found)
    render(found)
    return table["rows"][0][-2].get("note")


def test_t046_cadeia_dia_valor_removido_e_texto_sem_mudanca_nas_medidas():
    both = {"weight": "58", "temperature": "36.8"}
    heavier = {"weight": "58.4", "temperature": "36.8"}
    # A última versão só mexe em texto: a marca do peso continua, com a correção que o mudou.
    note = corrected(
        assessed(1, 9, both), assessed(2, 10, heavier, actor=BIA), assessed(3, 11, heavier)
    )
    assert note == "* corrigido: antes Peso 58 kg; por BS em 10/12 às 10:00"
    yesterday = DAY - timedelta(days=1)
    moved = corrected(assessed(1, 9, both, day=yesterday), assessed(2, 10, both))
    assert "antes em 09/12;" in moved
    assert "antes Temperatura 36,8 °C;" in corrected(
        assessed(1, 9, both), assessed(2, 10, {"weight": "58"})
    )
    assert "antes Peso 58 kg, Temperatura 36,8 °C;" in corrected(
        assessed(1, 9, both), assessed(2, 10, {})
    )
    assert corrected(assessed(1, 9, both), assessed(2, 10, dict(both))) is None
