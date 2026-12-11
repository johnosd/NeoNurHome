"""Catálogo inicial de variáveis (015, FR-012 a FR-015), derivado dos 10 modelos prontos.

Tipo, unidade, faixa e alternativas são lidos de `seed.py`; aqui só se dá código e nome. Os
modelos prontos passam a usar as variáveis por VÍNCULO, sem versão nova, o que alcança também as
associações presas a versões antigas (D-006). As faixas são exemplos a validar (FR-014).
"""

from datetime import datetime

from app.care.definitions import name_key
from app.care.models import SYSTEM_ACTOR, FieldDef
from app.care.seed import seed_definitions
from app.care.store import CareStore
from app.care.variable_models import (
    FieldLink,
    NewVariable,
    VariableContent,
    VariableOption,
    VariableRecord,
)
from app.care.variable_store import VariableStore
from app.care.variables import link_refusal

TEXT_TYPES = frozenset({"text", "textarea"})  # texto continua campo livre (FR-013)

# chave do campo em `seed.py` -> (código, nome). Campos de texto com a mesma chave não contam.
CATALOG: dict[str, tuple[str, str]] = {
    "temperature": ("temperatura", "Temperatura"),
    "heartRate": ("frequencia_cardiaca", "Frequência cardíaca (FC)"),
    "respiratoryRate": ("frequencia_respiratoria", "Frequência respiratória (FR)"),
    "saturation": ("saturacao", "Saturação"),
    "systolic": ("pressao_sistolica", "Pressão sistólica"),
    "diastolic": ("pressao_diastolica", "Pressão diastólica"),
    "glucose": ("glicemia", "Glicemia"),
    "volume": ("hidratacao_volume", "Volume de hidratação"),
    "status": ("hidratacao_situacao", "Situação da hidratação"),
    "oralHygieneTimes": ("higiene_bucal_vezes", "Higiene bucal, quantas vezes"),
    "bodyHygiene": ("higiene_corporal", "Higiene corporal"),
    "otherCare": ("higiene_outros_cuidados", "Outros cuidados de higiene"),
    "skin": ("pele", "Pele"),
    "nails": ("unhas", "Unhas"),
    "toeWounds": ("feridas_dedos_pes", "Feridas entre os dedos dos pés"),
    "mobility": ("mobilidade", "Mobilidade"),
    "assistance": ("mobilidade_auxilio", "Auxílio na mobilidade"),
    "urineForm": ("urina_forma", "Forma da eliminação urinária"),
    "urineChanges": ("urina_alteracoes", "Alterações urinárias"),
    "urineOdor": ("urina_odor", "Odor da urina"),
    "urineAspect": ("urina_caracteristicas", "Características da diurese"),
    "stoolPlace": ("fezes_local", "Local da evacuação"),
    "stoolOdor": ("fezes_odor", "Odor das fezes"),
    "stoolAspect": ("fezes_aspecto", "Aspecto das fezes"),
    "evacuated": ("evacuou", "Evacuou"),
    "sleepTime": ("sono_horario", "Horário em que dormiu"),
    "occurrences": ("sono_ocorrencias", "Ocorrências do sono"),
    "route": ("nutricao_via", "Via da nutrição"),
    "allMeals": ("refeicoes_completas", "Fez todas as refeições"),
    "ateWell": ("alimentou_bem", "Se alimentou bem"),
    "incidents": ("intercorrencias", "Intercorrências"),
}


def _content(name: str, field: FieldDef) -> VariableContent:
    return VariableContent(
        name=name,
        name_key=name_key(name),
        type=field.type,
        unit=field.unit,
        min=field.min,
        max=field.max,
        options=tuple(VariableOption(label) for label in field.options),
    )


def seed_variables(at: datetime) -> list[NewVariable]:
    """As 31 variáveis, na ordem de `CATALOG`. Vale a primeira definição de cada chave."""
    found: dict[str, FieldDef] = {}
    for definition in seed_definitions():
        for field in definition.fields:
            if field.type not in TEXT_TYPES:
                found.setdefault(field.key, field)
    return [
        NewVariable(code, _content(name, found[key]), True, at, SYSTEM_ACTOR)
        for key, (code, name) in CATALOG.items()
    ]


async def seed_links(
    care: CareStore, variables: list[NewVariable], at: datetime
) -> list[FieldLink]:
    """Liga os campos dos modelos prontos que ainda combinam com a variável. Um campo que alguém
    tenha mudado de tipo, unidade ou alternativas em qualquer versão fica livre."""
    records = {
        v.code: VariableRecord(v.code, 1, True, True, v.content, False, 0, at, at, v.actor_name)
        for v in variables
    }
    links: list[FieldLink] = []
    for template in await care.list_templates():
        if not template.built_in:
            continue
        versions = [v.definition for v in await care.list_versions(template.id)]
        for key in dict.fromkeys(f.key for d in versions for f in d.fields if f.key in CATALOG):
            code = CATALOG[key][0]
            if link_refusal(versions, template.id, key, records[code], {}) is None:
                links.append(FieldLink(template.id, key, code, at, None, SYSTEM_ACTOR))
    return links


async def seed_catalog(store: VariableStore, care: CareStore, at: datetime) -> bool:
    """Depois dos modelos prontos, uma vez por banco (o store garante)."""
    variables = seed_variables(at)
    return await store.seed(variables, await seed_links(care, variables, at))
