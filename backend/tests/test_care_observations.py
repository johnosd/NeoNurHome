"""Observações (015): a conversão pura (T019) e os casos de borda pela API (T020), com os fakes."""

from datetime import time
from decimal import Decimal

from app.care.models import FieldDef
from app.care.record import FREE_ACTIVITY
from app.care.variables import observations_of
from tests.contracts.test_015_variaveis_cuidado import (
    VITALS,
    act,
    complete,
    edit_variable,
    login,
    ok,
    resident,
    rid,
    saved,
    series,
    started,
    task,
    template,
    variables,
)
from tests.test_care_variables import PELE, PESO, catalog, definition

TPL = "00000000-0000-0000-0000-0000000000aa"


# Conversão ---------------------------------------------------------------------------------------
def test_os_oito_tipos_viram_linhas_tipadas_na_ordem_dos_campos():
    fields = definition(
        FieldDef("t", "Texto", "text"),
        FieldDef("l", "Longo", "textarea"),
        FieldDef("i", "Inteiro", "integer", "un"),
        FieldDef("d", "Decimal", "decimal"),
        FieldDef("s", "Única", "single", options=("A", "B")),
        FieldDef("m", "Múltipla", "multiple", options=("A", "B", "C")),
        FieldDef("y", "Sim/Não", "yesno"),
        FieldDef("h", "Hora", "time"),
    )
    values = {
        "h": "22:05",
        "y": False,
        "m": ["A", "C"],
        "s": "B",
        "d": "0.1",
        "i": 0,
        "l": "a\nb",
        "t": "x",
    }
    found = observations_of(fields, fields, values, {"d": "low"})
    assert [(o.field_key, o.kind, o.number, o.text, o.flag, o.moment) for o in found] == [
        ("t", "text", None, "x", None, None),
        ("l", "text", None, "a\nb", None, None),
        ("i", "number", Decimal("0"), None, None, None),
        ("d", "number", Decimal("0.1"), None, None, None),  # decimal exato, nunca float
        ("s", "option", None, "B", None, None),
        ("m", "option", None, "A", None, None),
        ("m", "option", None, "C", None, None),
        ("y", "yesno", None, None, False, None),
        ("h", "time", None, None, None, time(22, 5)),
    ]
    assert [o.alert for o in found if o.field_key in "id"] == [None, "low"]
    assert all(o.variable is None and o.via_link is False for o in found)


def test_vazio_nao_gera_linha_e_only_limita_os_campos():
    fields = definition(FieldDef("a", "A", "text"), FieldDef("b", "B", "text"))
    assert observations_of(fields, fields, {"a": None}, {}) == []
    found = observations_of(fields, fields, {"a": "1", "b": "2"}, {}, only=["b"])
    assert [o.text for o in found] == ["2"]
    assert observations_of(fields, fields, {"a": "1"}, {}, only=[]) == []


def test_fotografia_diz_se_a_variavel_veio_do_vinculo():
    recorded = definition(
        FieldDef("p", "Peso do dia", "integer"), FieldDef("e", "Pele", "multiple", variable="pele")
    )
    resolved = catalog(PESO, PELE, links={(TPL, "p"): "peso"}).resolve(recorded, TPL)
    weight, skin = observations_of(resolved, recorded, {"p": 95, "e": ["Lesão"]}, {"p": "high"})
    assert (weight.variable, weight.via_link, weight.field_type) == ("peso", True, "integer")
    assert (weight.field_label, weight.unit, weight.range_max) == ("Peso", "kg", Decimal("90"))
    assert (skin.variable, skin.via_link) == ("pele", False)


def test_atividade_livre_grava_a_observacao_como_campo_livre():
    [row] = observations_of(FREE_ACTIVITY, FREE_ACTIVITY, {"note": "Passeou."}, {})
    assert (row.field_key, row.kind, row.text, row.variable) == ("note", "text", "Passeou.", None)


# Pela API ----------------------------------------------------------------------------------------
def test_correcao_esvazia_troca_alternativa_e_mantem_o_resto(tmp_path):
    with started(tmp_path) as (app, clock):
        nurse = login(app, "enfermeira")
        ana = resident(nurse, "Ana Fictícia")
        control = template(nurse, "Controle diário")["id"]
        values = {"temperature": "37.5", "glucose": "99", "incidents": ["Febre", "Queda"]}
        done = complete(nurse, ana, control, values)
        clock.advance(minutes=5)
        fixed = {**values, "glucose": None, "incidents": ["Queda", "Vômito"]}
        body = {"version": done["version"], "values": fixed}
        ok(act(nurse, done["id"], "correct", **body))
        assert series(app, ana, "glicemia") == []
        assert [o.data.text for o in series(app, ana, "intercorrencias")] == ["Vômito", "Queda"]
        [temperature] = series(app, ana, "temperatura")
        assert temperature.recorded_at == temperature.measured_at  # não foi tocada
        rows = saved(app, done["id"])
        assert len(rows) == 6 and sum(o.superseded_at is not None for o in rows) == 3


def test_correcao_sem_mudanca_nao_grava_e_valor_corrigido_usa_a_faixa_de_agora(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse, manager = login(app, "enfermeira"), login(app, "gestora")
        ana = resident(nurse, "Ana Fictícia")
        vitals = template(nurse, "Sinais vitais")["id"]
        done = complete(nurse, ana, vitals, VITALS)
        ok(act(nurse, done["id"], "correct", version=done["version"], values=VITALS))
        assert len(saved(app, done["id"])) == 6
        ok(edit_variable(manager, variables(manager)["temperatura"], max=38))
        body = {"version": done["version"], "values": {**VITALS, "temperature": "37.9"}}
        fixed = ok(act(nurse, done["id"], "correct", **body))["task"]
        assert fixed["record"]["alerts"] == {}  # 37,9 passaria de 36,9, mas a faixa agora é 38
        [row] = series(app, ana, "temperatura")
        assert (row.data.number, row.data.alert, row.data.range_max) == (Decimal("37.9"), None, 38)


def test_alternativa_desativada_fica_no_registro_mas_nao_entra_em_resposta_nova(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse, manager = login(app, "enfermeira"), login(app, "gestora")
        ana = resident(nurse, "Ana Fictícia")
        model = template(nurse, "Mobilidade e auxílio")["id"]
        done = complete(nurse, ana, model, {"mobility": "Andador"})
        item = variables(manager)["mobilidade"]
        options = [{**o, "active": o["label"] != "Andador"} for o in item["options"]]
        ok(edit_variable(manager, item, options=options))

        # O concluído continua mostrando e aceitando a própria resposta ao corrigir outro campo.
        shown = ok(nurse.get(f"/api/care/tasks/{done['id']}"))["task"]
        assert "Andador" in shown["fields"][0]["options"]
        body = {"mobility": "Andador", "assistance": "Sozinho(a)"}
        ok(act(nurse, done["id"], "correct", version=done["version"], values=body))

        fresh = task(nurse, ana, model)
        shown = ok(nurse.get(f"/api/care/tasks/{fresh}"))["task"]
        assert "Andador" not in shown["fields"][0]["options"]
        refused = act(nurse, fresh, "complete", values={"mobility": "Andador"})
        assert refused.status_code == 400 and refused.json()["field"] == "values.mobility"
        assert saved(app, fresh) == []


def test_desfazer_o_nao_realizado_e_concluir_grava_uma_vez(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        ana = resident(nurse, "Ana Fictícia")
        task_id = task(nurse, ana, template(nurse, "Glicemia")["id"])
        skipped = ok(act(nurse, task_id, "skip", reason="asleep"))["task"]
        ok(act(nurse, task_id, "undo-skip", version=skipped["version"]))
        assert saved(app, task_id) == []
        ok(act(nurse, task_id, "complete", values={"glucose": "101"}))
        assert [o.data.number for o in series(app, ana, "glicemia")] == [101]


def test_atendimento_anterior_a_entrega_so_ganha_o_campo_corrigido(tmp_path):
    """R-007: sem observações do que foi registrado antes; a correção grava só o que mudou."""
    with started(tmp_path) as (app, clock):
        nurse = login(app, "enfermeira")
        ana = resident(nurse, "Ana Fictícia")
        done = complete(nurse, ana, template(nurse, "Sinais vitais")["id"], VITALS)
        app.state.care.observations.tasks.observations.clear()  # como se fosse anterior à 015
        clock.advance(minutes=5)
        body = {"version": done["version"], "values": {**VITALS, "heartRate": 80}}
        ok(act(nurse, done["id"], "correct", **body))
        [row] = saved(app, done["id"])
        assert (row.data.variable, row.data.number) == ("frequencia_cardiaca", 80)
        assert row.measured_at < row.recorded_at


def test_atividade_livre_pela_api(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        ana = resident(nurse, "Ana Fictícia")
        body = {"requestId": rid(), "residentId": ana, "title": "Passeio", "when": "now"}
        made = ok(nurse.post("/api/care/tasks", json=body), 201)["task"]
        ok(act(nurse, made["id"], "complete", values={"note": "Foi ao jardim."}))
        [row] = saved(app, made["id"])
        assert (row.template_id, row.template_version, row.data.text) == (None, 0, "Foi ao jardim.")
