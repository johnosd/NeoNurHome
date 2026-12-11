"""Regras puras das variáveis (015) e o catálogo inicial, inclusive em banco já semeado."""

import json
import uuid
from dataclasses import replace
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from app.care.definitions import DefinitionError, definition_view, name_key, parse_definition
from app.care.models import CareEvent, Definition, FieldDef
from app.care.seed import seed_definitions
from app.care.service import Actor, CareService
from app.care.variable_models import VariableContent, VariableOption, VariableRecord
from app.care.variable_seed import CATALOG, seed_variables
from app.care.variables import (
    Catalog,
    change_summary,
    code_of,
    content_view,
    link_refusal,
    parse_variable,
    stored,
)
from tests.test_care_variable_store_conformance import (  # noqa: F401
    Ctx,
    migrated_test_database,
    run,
    run_pg,
)

CASES = json.loads(
    (Path(__file__).parent / "fixtures" / "variable_cases_015.json").read_text("utf-8")
)
AT = datetime(2026, 12, 7, 12, tzinfo=UTC)
TPL = str(uuid.uuid4())


def record(code: str, kind: str = "decimal", *, active: bool = True, **extra: Any):
    name = extra.pop("name", code.title())
    content = VariableContent(name=name, name_key=name_key(name), type=kind, **extra)  # type: ignore[arg-type]
    return VariableRecord(code, 1, active, False, content, False, 0, AT, AT, "Ana")


def catalog(*records: VariableRecord, links: dict[tuple[str, str], str] | None = None) -> Catalog:
    return Catalog({r.code: r for r in records}, links or {})


def definition(*fields: FieldDef) -> Definition:
    return Definition(name="Modelo", name_key="modelo", description=None, fields=fields)


def raw(*fields: dict[str, Any]) -> dict[str, Any]:
    return {"name": "Modelo", "fields": list(fields)}


PESO = record("peso", unit="kg", min=Decimal("40.5"), max=Decimal("90"))
PELE = record(
    "pele",
    "multiple",
    options=(VariableOption("Seca", False), VariableOption("Íntegra"), VariableOption("Lesão")),
)


# Validar e nomear --------------------------------------------------------------------------------
@pytest.mark.parametrize(("name", "expected"), CASES["code"])
def test_codigo_a_partir_do_nome(name, expected):
    assert code_of(name) == expected


def test_codigo_cabe_no_banco_mesmo_com_nome_longo():
    code = code_of("Ã " * 50)
    assert len(code) <= 60 and code[0] != "_" and code[-1] != "_"


@pytest.mark.parametrize("case", CASES["valid"], ids=lambda c: c["name"])
def test_variaveis_validas(case):
    assert content_view(parse_variable(case["input"])) == case["expected"]


@pytest.mark.parametrize("case", CASES["invalid"], ids=lambda c: c["name"])
def test_variaveis_invalidas(case):
    with pytest.raises(DefinitionError) as info:
        parse_variable(case["input"])
    assert {"field": info.value.field, "reason": info.value.reason} == case["error"]


def test_corpo_que_nao_e_objeto():
    with pytest.raises(DefinitionError):
        parse_variable(None)


# Resolver ----------------------------------------------------------------------------------------
def test_resolver_usa_a_variavel_atual_e_respeita_grupo_e_obrigatoriedade():
    old = FieldDef("p", "Velho", "decimal", "g", "Medidas", True, variable="peso")
    [field] = catalog(PESO).resolve(definition(old), TPL).fields
    assert (field.label, field.unit, field.min, field.max) == ("Peso", "kg", Decimal("40.5"), 90)
    assert (field.key, field.group, field.required) == ("p", "Medidas", True)


def test_alternativa_desativada_some_mas_fica_no_registro_que_ja_a_usa():
    field = FieldDef("e", "Pele", "multiple", variable="pele")
    found = catalog(PELE)
    assert found.resolve(definition(field), TPL).fields[0].options == ("Íntegra", "Lesão")
    kept = found.resolve(definition(field), TPL, {"e": ["Seca"]}).fields[0]
    assert kept.options == ("Seca", "Íntegra", "Lesão")  # na ordem da variável
    assert found.resolve(definition(field), TPL, {"e": None}).fields[0].options[0] == "Íntegra"


def test_vinculo_vale_so_para_o_campo_livre_daquele_modelo():
    found = catalog(PESO, record("massa"), links={(TPL, "p"): "massa"})
    free, own = FieldDef("p", "P", "decimal"), FieldDef("p", "P", "decimal", variable="peso")
    assert found.resolve(definition(free), TPL).fields[0].variable == "massa"
    assert found.resolve(definition(own), TPL).fields[0].variable == "peso"
    assert found.resolve(definition(free), str(uuid.uuid4())).fields[0].variable is None


def test_inteiro_vinculado_a_decimal_continua_inteiro_ate_ao_salvar():
    found = catalog(PESO, links={(TPL, "p"): "peso"})
    current = definition(FieldDef("p", "Peso do dia", "integer"))
    shown = found.resolve(current, TPL)
    assert (shown.fields[0].type, shown.fields[0].min) == ("integer", Decimal("40.5"))
    again = found.bind({**definition_view(shown)}, shown)  # a faixa 40,5 não invalida o inteiro
    assert again.fields == shown.fields


# Salvar no modelo --------------------------------------------------------------------------------
def test_campo_de_variavel_ignora_o_que_vem_da_tela():
    sent = {"key": "x", "variable": "peso", "label": "", "type": "nada", "min": "abc", "options": 3}
    [field] = catalog(PESO).bind(raw({**sent, "group": " Medidas ", "required": True})).fields
    assert (field.label, field.type, field.max) == ("Peso", "decimal", 90)
    assert (field.group, field.required, field.variable) == ("Medidas", True, "peso")


@pytest.mark.parametrize(
    ("fields", "reason"),
    [
        (
            [{"key": "a", "variable": "peso"}, {"key": "b", "variable": "peso"}],
            "duplicate-variable",
        ),
        ([{"key": "a", "variable": "nada"}], "unknown-variable"),
        ([{"key": "a", "variable": ["peso"]}], "unknown-variable"),
        ([{"key": "a", "variable": "velha"}], "inactive-variable"),
        ([{"key": "livre", "variable": "peso"}], "variable-changed"),
        ([{"key": "ligada", "label": "L", "type": "decimal"}], "variable-changed"),
        ([{"key": "ligada", "variable": "peso"}], "variable-changed"),
    ],
)
def test_recusas_ao_salvar(fields, reason):
    found = catalog(
        PESO, record("massa"), record("velha", active=False), links={(TPL, "ligada"): "massa"}
    )
    current = found.resolve(
        definition(FieldDef("livre", "L", "decimal"), FieldDef("ligada", "M", "decimal")), TPL
    )
    with pytest.raises(DefinitionError) as info:
        found.bind(raw(*fields), current)
    assert (info.value.field, info.value.reason) == (f"fields.{len(fields) - 1}.variable", reason)


def test_desativada_continua_no_campo_que_ja_a_usa():
    found = catalog(record("velha", active=False))
    current = found.resolve(definition(FieldDef("a", "A", "decimal", variable="velha")), TPL)
    sent = {"key": "a", "variable": "velha", "required": True}
    assert found.bind(raw(sent), current).fields[0].required is True


def test_erros_dos_campos_livres_e_do_modelo_continuam_os_da_010():
    found = catalog(PESO)
    for body, field, reason in (
        (
            raw({"key": "a", "variable": "peso"}, {"key": "b", "type": "text"}),
            "fields.1.label",
            "required",
        ),
        (raw({"key": "a", "variable": "peso", "required": 1}), "fields.0.required", "invalid"),
        (raw("texto"), "fields.0", "invalid"),  # type: ignore[arg-type]
        ({"name": "X"}, "fields", "no-fields"),
        ({"name": "X", "fields": {}}, "fields", "invalid"),
    ):
        with pytest.raises(DefinitionError) as info:
            found.bind(body)
        assert (info.value.field, info.value.reason) == (field, reason)


def test_variavel_do_vinculo_nao_vai_para_a_definicao_gravada():
    """D-005: só grupo, obrigatoriedade e ordem mudam; o resto do campo livre fica como estava."""
    found = catalog(PESO, links={(TPL, "p"): "peso"})
    original = FieldDef("p", "Peso do dia", "decimal")
    current = definition(original, FieldDef("n", "Notas", "text"))
    sent = raw(
        {"key": "n", "label": "Notas do dia", "type": "text"},
        {"key": "p", "variable": "peso", "required": True},
        {"key": "novo", "variable": "pele"},
    )
    bound = replace(found, variables={**found.variables, "pele": PELE}).bind(
        sent, found.resolve(current, TPL)
    )
    notes, weight, added = stored(bound, current).fields
    assert notes.label == "Notas do dia"
    assert weight == replace(original, required=True)
    assert added.variable == "pele"


# Catálogo inicial --------------------------------------------------------------------------------
def test_catalogo_inicial_cobre_todo_campo_que_nao_e_texto():
    variables = seed_variables(AT)
    assert len(variables) == len({v.code for v in variables}) == 31
    assert len({v.content.name_key for v in variables}) == 31
    by_code = {v.code: v.content for v in variables}
    for model in seed_definitions():
        for field in model.fields:
            if field.type in ("text", "textarea"):
                continue
            content = by_code[CATALOG[field.key][0]]
            # A mesma chave em dois modelos precisa ter a mesma medida (SC-001).
            assert (content.type, content.unit, content.min, content.max) == (
                field.type,
                field.unit,
                field.min,
                field.max,
            ), (model.name, field.key)
            assert tuple(o.label for o in content.options) == field.options
            assert parse_variable(content_view(content)) == content


def test_banco_ja_semeado_pela_010_recebe_vinculos_sem_versao_nova(run):  # noqa: F811
    """O caso da prévia (R-001): modelos prontos já existem, alguns editados antes da 015."""

    async def scenario(ctx: Ctx) -> None:
        def event(name: str) -> CareEvent:
            return CareEvent(
                "template_updated", AT, ctx.actor, "Ana", None, name, None, str(uuid.uuid4())
            )

        before = CareService(ctx.care, clock=lambda: AT)
        await before.ready()
        actor = Actor(ctx.actor, "Ana", "gestor")
        found = {t.definition.name: t for t in await ctx.care.list_templates()}

        async def edit(name: str, fields) -> None:
            item = found[name]
            await ctx.care.save_version(
                item.id,
                expected_version=1,
                definition=replace(item.definition, fields=tuple(fields)),
                summary={},
                at=AT,
                actor_name="Ana",
                event=event(name),
            )

        vitals = found["Sinais vitais"].definition.fields
        await edit("Sinais vitais", [f for f in vitals if f.key != "heartRate"])  # removido
        glucose = found["Glicemia"].definition.fields
        await edit("Glicemia", [replace(glucose[0], unit="mmol/L"), glucose[1]])  # outra unidade
        route = found["Nutrição"].definition.fields
        await edit("Nutrição", [replace(route[0], options=("Via oral", "Sonda")), *route[1:]])
        copy = replace(found["Sinais vitais"].definition, name="Cópia", name_key="copia")
        made = await before.create(actor, str(uuid.uuid4()), definition_view(copy))

        after = CareService(ctx.care, clock=lambda: AT, variables=ctx.variables)
        shown = {t["name"]: t for t in (await after.list_templates(actor))["templates"]}
        linked = await ctx.variables.links()
        vitals_id = found["Sinais vitais"].id
        assert linked[(vitals_id, "heartRate")] == "frequencia_cardiaca"  # versão 1 ainda a usa
        assert (found["Glicemia"].id, "glucose") not in linked
        assert (found["Nutrição"].id, "route") not in linked
        assert (found["Nutrição"].id, "allMeals") in linked
        assert not any(template == made[0]["id"] for template, _key in linked)  # só os prontos
        assert shown["Sinais vitais"]["version"] == 2 and shown["Eliminações"]["version"] == 1
        assert shown["Glicemia"]["fields"][0]["unit"] == "mmol/L"
        assert "variable" not in shown["Glicemia"]["fields"][0]
        assert shown["Controle diário"]["fields"][0]["label"] == "Pressão sistólica"
        raw_version = await ctx.care.get_version(found["Controle diário"].id, 1)
        assert raw_version.definition.fields[0].label == "Sistólica"  # a versão segue íntegra

        # Outro processo não semeia de novo, nem desfaz o que o gestor mudou.
        again = CareService(ctx.care, clock=lambda: AT, variables=ctx.variables)
        await again.ready()
        assert await ctx.variables.links() == linked
        assert len(await ctx.variables.list_variables()) == 31

    run(scenario)


def test_mudar_a_variavel_nao_muda_o_modelo_e_o_vinculo_segue_fora_da_definicao(run):  # noqa: F811
    async def scenario(ctx: Ctx) -> None:
        service = CareService(ctx.care, clock=lambda: AT, variables=ctx.variables)
        actor = Actor(ctx.actor, "Ana", "gestor")
        listed = (await service.list_templates(actor))["templates"]
        vitals = next(t for t in listed if t["name"] == "Sinais vitais")
        current = await ctx.variables.get_variable("temperatura")
        await ctx.variables.save(
            "temperatura",
            expected_version=1,
            content=replace(current.content, max=Decimal("38")),
            summary={},
            at=AT,
            actor_name="Ana",
            event=CareEvent(
                "variable_updated", AT, ctx.actor, "Ana", None, None, None, detail="Temperatura"
            ),
        )

        async def update(version: int, body: dict[str, Any]):
            return await service.update(actor, vitals["id"], str(uuid.uuid4()), version, body)

        # A tela ainda tem a faixa antiga: salvar sem mexer em nada não cria versão.
        same = await update(1, vitals)
        assert same["changed"] is False and same["template"]["fields"][0]["max"] == 38
        changed = await update(1, {**vitals, "fields": vitals["fields"][::-1]})
        assert changed["template"]["version"] == 2
        [newest, _first] = (await service.versions(actor, vitals["id"]))["versions"]
        assert newest["summary"]["changed"] == [] and newest["summary"]["reordered"] is True
        saved = await ctx.care.get_version(vitals["id"], 2)
        assert all(f.variable is None for f in saved.definition.fields)
        assert all("variable" in f for f in changed["template"]["fields"])

    run(scenario)


# Porta desligada ---------------------------------------------------------------------------------
def test_sem_variaveis_o_modelo_e_exatamente_o_da_010():
    body = raw({"key": "a", "label": "A", "type": "text", "variable": "peso"})
    assert parse_definition(body).fields[0].variable is None


# Editar (§4) -------------------------------------------------------------------------------------
def test_resumo_das_mudancas():
    before = PELE.content
    assert change_summary(before, before) == {"changed": []}
    after = replace(before, name="Pele e mucosas", options=before.options[::-1])
    assert change_summary(before, after) == {"changed": ["name", "options"]}
    peso = PESO.content
    after = replace(peso, type="integer", unit="g", max=None)
    assert change_summary(peso, after) == {"changed": ["type", "unit", "range"]}
    assert change_summary(peso, replace(peso, max=Decimal("90.00"))) == {"changed": []}


# Vincular (§5) -----------------------------------------------------------------------------------
def refusal(variable, *versions, links=None, confirmed=False):
    return link_refusal(versions, TPL, "p", variable, links or {}, unit_confirmed=confirmed)


def test_vinculo_aceito_e_confirmacao_so_quando_falta_a_unidade():
    with_unit = definition(FieldDef("p", "Peso", "decimal", "kg"))
    without = definition(FieldDef("p", "Peso", "integer"))
    assert refusal(PESO, with_unit) is None
    assert refusal(PESO, without) == "unit-unconfirmed"
    assert refusal(PESO, without, confirmed=True) is None
    assert refusal(record("nota"), without) is None  # variável sem unidade: nada a confirmar
    assert refusal(PESO, with_unit, links={(TPL, "p"): "massa"}) is None  # refazer é permitido


def test_vinculo_olha_todas_as_versoes_do_campo():
    now = definition(FieldDef("p", "Peso", "decimal", "kg"))
    for old, reason in (
        (FieldDef("p", "Peso", "text"), "type"),
        (FieldDef("p", "Peso", "decimal", "g"), "unit"),
        (FieldDef("p", "Peso", "decimal"), "unit-unconfirmed"),
        (FieldDef("p", "Peso", "decimal", "kg", variable="massa"), "not-free"),
    ):
        assert refusal(PESO, now, definition(old)) == reason
    # Versões sem o campo não contam, nem quando já usam a variável.
    assert refusal(PESO, now, definition(FieldDef("x", "X", "decimal", variable="peso"))) is None


def test_vinculo_recusa_repetida_inativa_e_sentido_contrario_do_tipo():
    field, other = FieldDef("p", "P", "decimal", "kg"), FieldDef("q", "Q", "decimal", "kg")
    own = definition(field, replace(other, variable="peso"))
    assert refusal(PESO, own) == "duplicate"
    assert refusal(PESO, definition(field, other), links={(TPL, "q"): "peso"}) == "duplicate"
    assert refusal(replace(PESO, active=False), definition(field)) == "inactive"
    integer = record("n", "integer", unit="kg")  # decimal não cabe em variável inteira
    assert refusal(integer, definition(field)) == "type"


def test_vinculo_de_escolha_exige_as_alternativas_na_variavel():
    def choice(*options):
        return definition(FieldDef("p", "Pele", "multiple", options=options))

    assert refusal(PELE, choice("Lesão", "Seca")) is None  # desativada também conta
    assert refusal(PELE, choice("Lesão", "Rosada")) == "options"
    assert refusal(PELE, choice("Lesão", "Íntegra"), choice("Lesão", "Rosada")) == "options"


def test_campo_ligado_por_vinculo_diz_de_onde_veio(run):  # noqa: F811
    """Ajuste de 2026-12-11: `linkedFrom` só no campo cuja variável veio de vínculo."""

    async def scenario(ctx: Ctx) -> None:
        service = CareService(ctx.care, clock=lambda: AT, variables=ctx.variables)
        actor = Actor(ctx.actor, "Ana", "gestor")
        listed = {t["name"]: t for t in (await service.list_templates(actor))["templates"]}
        vitals = listed["Sinais vitais"]
        assert vitals["fields"][0]["linkedFrom"] == "Temperatura"  # o nome gravado na versão
        assert all("linkedFrom" not in f for f in listed["Evolução diária"]["fields"])
        fields = [
            {"key": "f-1", "variable": "temperatura"},
            {"key": "f-2", "label": "Notas", "type": "text"},
        ]
        made, _ = await service.create(actor, str(uuid.uuid4()), {"name": "Novo", "fields": fields})
        assert all("linkedFrom" not in f for f in made["fields"])  # variável gravada, não vínculo
        shown = (await service.get_template(actor, vitals["id"]))["template"]
        assert shown["fields"][0]["linkedFrom"] == "Temperatura"

    run(scenario)
