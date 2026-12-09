"""Os 10 modelos prontos do catálogo (010, spec FR-034). Gravados uma única vez por banco.

Os dados crus passam pela mesma régua da API (`parse_definition`). As faixas são exemplos a validar
com a equipe (FR-008). As chaves são camelCase, legíveis e únicas em cada modelo; nunca mudam
depois de gravadas (FR-027).
"""

from typing import Any

from app.care.definitions import parse_definition
from app.care.models import Definition

PA = "Pressão arterial"


def _f(key: str, label: str, type_: str, **extra: Any) -> dict[str, Any]:
    return {"key": key, "label": label, "type": type_, **extra}


def _single(key: str, label: str, options: list[str], **extra: Any) -> dict[str, Any]:
    return _f(key, label, "single", options=options, **extra)


def _multiple(key: str, label: str, options: list[str], **extra: Any) -> dict[str, Any]:
    return _f(key, label, "multiple", options=options, **extra)


def _notes(key: str = "notes", label: str = "Observações") -> dict[str, Any]:
    return _f(key, label, "textarea")


RAW: list[dict[str, Any]] = [
    {
        "name": "Sinais vitais",
        "description": "Faixas de exemplo; valide com a equipe antes do uso real.",
        "fields": [
            _f(
                "temperature",
                "Temperatura",
                "decimal",
                unit="°C",
                min=35,
                max="36.9",
                required=True,
            ),
            _f(
                "heartRate",
                "Frequência cardíaca (FC)",
                "integer",
                unit="bpm",
                min=60,
                max=100,
                required=True,
            ),
            _f(
                "respiratoryRate",
                "Frequência respiratória (FR)",
                "integer",
                unit="resp/min",
                min=12,
                max=20,
                required=True,
            ),
            _f("saturation", "Saturação", "integer", unit="%", min=91, max=100, required=True),
            _f(
                "systolic",
                "Sistólica",
                "decimal",
                unit="mmHg",
                group=PA,
                min=90,
                max=140,
                required=True,
            ),
            _f(
                "diastolic",
                "Diastólica",
                "decimal",
                unit="mmHg",
                group=PA,
                min=60,
                max=90,
                required=True,
            ),
        ],
    },
    {
        "name": "Mobilidade e auxílio",
        "fields": [
            _single("mobility", "Mobilidade", ["Deambula", "Cadeirante", "Andador", "Acamado(a)"]),
            _single("assistance", "Auxílio", ["Com auxílio", "Sozinho(a)"]),
            _notes(),
        ],
    },
    {
        "name": "Higiene, pele e unhas",
        "fields": [
            _single(
                "bodyHygiene",
                "Higiene corporal",
                [
                    "Banho de aspersão com auxílio",
                    "Banho de aspersão sem auxílio",
                    "Banho no leito",
                    "Banho na cadeira",
                ],
            ),
            _f("oralHygieneTimes", "Higiene bucal, quantas vezes", "integer"),
            _multiple(
                "otherCare", "Outros cuidados", ["Corte de cabelo", "Barba", "Depilação íntima"]
            ),
            _single("skin", "Pele", ["Íntegra", "Com lesão"]),
            _f("lesionSite", "Local da lesão", "text"),
            _f("materialUsed", "Material utilizado", "text"),
            _multiple(
                "nails",
                "Unhas",
                [
                    "Corte das unhas das mãos",
                    "Corte das unhas dos pés",
                    "Esmalte nas mãos e pés",
                ],
            ),
            _f("toeWounds", "Feridas entre os dedos dos pés", "yesno"),
        ],
    },
    {
        "name": "Eliminações",
        "fields": [
            _multiple(
                "urineForm",
                "Forma",
                ["Espontânea", "Em fralda", "Uripen", "SVD", "SVA", "Cistostomia"],
                group="Urinária",
            ),
            _multiple(
                "urineChanges",
                "Alterações",
                ["Sem alteração", "Retenção", "Incontinência"],
                group="Urinária",
            ),
            _single("urineOdor", "Odor", ["Característico", "Fétido"], group="Urinária"),
            _multiple(
                "urineAspect",
                "Características da diurese",
                ["Clara", "Turva", "Concentrada", "Com grumos"],
                group="Urinária",
            ),
            _multiple("stoolPlace", "Local", ["Vaso sanitário", "Em fralda"], group="Fecal"),
            _single("stoolOdor", "Odor", ["Característico", "Fétido"], group="Fecal"),
            _multiple(
                "stoolAspect",
                "Aspecto",
                ["Ausente", "Pastosa", "Fecaloma", "Constipação", "Diarreia", "Melena"],
                group="Fecal",
            ),
            _notes("notesDrainage", "Observações e drenagem"),
        ],
    },
    {
        "name": "Sono e repouso",
        "fields": [
            _f("sleepTime", "Horário em que dormiu", "time"),
            _multiple("occurrences", "Ocorrências", ["Insônia", "Agitação", "Agressividade"]),
            _notes(),
        ],
    },
    {
        "name": "Evolução diária",
        "fields": [
            _f("evolution", "Evolução e observações", "textarea", required=True),
            _f("incidents", "Intercorrências", "textarea"),
        ],
    },
    {
        "name": "Hidratação assistida",
        "fields": [
            _single("status", "Situação", ["Realizada", "Não realizada"], required=True),
            _f("volume", "Volume", "integer", unit="mL"),
            _notes(),
        ],
    },
    {
        "name": "Glicemia",
        "description": "Sem faixa predefinida: a equipe configura os parâmetros.",
        "fields": [
            _f("glucose", "Glicemia", "decimal", unit="mg/dL", required=True),
            _notes(),
        ],
    },
    {
        "name": "Nutrição",
        "fields": [
            _single("route", "Via", ["Via oral", "Via enteral"]),
            _f("allMeals", "Fez todas as refeições", "yesno"),
            _notes(),
        ],
    },
    {
        "name": "Controle diário",
        "description": "Colunas da folha mensal de controle da casa.",
        "fields": [
            _f("systolic", "Sistólica", "decimal", unit="mmHg", group=PA, min=90, max=140),
            _f("diastolic", "Diastólica", "decimal", unit="mmHg", group=PA, min=60, max=90),
            _f("heartRate", "Frequência cardíaca (FC)", "integer", unit="bpm", min=60, max=100),
            _f("saturation", "Saturação", "integer", unit="%", min=91, max=100),
            _f("temperature", "Temperatura", "decimal", unit="°C", min=35, max="36.9"),
            _f("glucose", "Glicemia", "decimal", unit="mg/dL"),
            _f("ateWell", "Se alimentou bem", "yesno"),
            _f("evacuated", "Evacuou", "yesno"),
            _f("stoolAspect", "Aspecto da evacuação", "text"),
            _f("urineSvd", "Urina SVD: aspecto, coloração e odor", "text"),
            _multiple(
                "incidents",
                "Intercorrências",
                ["Febre", "Vômito", "Assadura", "Lesão", "Queda", "Removido para P.S."],
            ),
            _notes("incidentNotes", "Observações da intercorrência"),
        ],
    },
]


def seed_definitions() -> list[Definition]:
    """As 10 definições prontas, já normalizadas (as mesmas regras de `parse_definition`)."""
    return [parse_definition(raw) for raw in RAW]
