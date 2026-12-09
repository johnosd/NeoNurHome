"""Os 10 modelos prontos (010, FR-034) conferidos campo a campo, escritos aqui à parte do seed."""

from app.care.definitions import definition_view
from app.care.seed import seed_definitions

PA = "Pressão arterial"
URI, FEC = "Urinária", "Fecal"
OBS = ("Observações", "textarea", None, None, None, None, False, [])


def n(label, type_, unit=None, lo=None, hi=None, req=False, group=None):
    return (label, type_, unit, group, lo, hi, req, [])


def c(label, type_, options, req=False, group=None):
    return (label, type_, None, group, None, None, req, options)


EXPECTED = {
    "Sinais vitais": [
        n("Temperatura", "decimal", "°C", 35, 36.9, True),
        n("Frequência cardíaca (FC)", "integer", "bpm", 60, 100, True),
        n("Frequência respiratória (FR)", "integer", "resp/min", 12, 20, True),
        n("Saturação", "integer", "%", 91, 100, True),
        n("Sistólica", "decimal", "mmHg", 90, 140, True, PA),
        n("Diastólica", "decimal", "mmHg", 60, 90, True, PA),
    ],
    "Mobilidade e auxílio": [
        c("Mobilidade", "single", ["Deambula", "Cadeirante", "Andador", "Acamado(a)"]),
        c("Auxílio", "single", ["Com auxílio", "Sozinho(a)"]),
        OBS,
    ],
    "Higiene, pele e unhas": [
        c(
            "Higiene corporal",
            "single",
            [
                "Banho de aspersão com auxílio",
                "Banho de aspersão sem auxílio",
                "Banho no leito",
                "Banho na cadeira",
            ],
        ),
        n("Higiene bucal, quantas vezes", "integer"),
        c("Outros cuidados", "multiple", ["Corte de cabelo", "Barba", "Depilação íntima"]),
        c("Pele", "single", ["Íntegra", "Com lesão"]),
        n("Local da lesão", "text"),
        n("Material utilizado", "text"),
        c(
            "Unhas",
            "multiple",
            ["Corte das unhas das mãos", "Corte das unhas dos pés", "Esmalte nas mãos e pés"],
        ),
        n("Feridas entre os dedos dos pés", "yesno"),
    ],
    "Eliminações": [
        c(
            "Forma",
            "multiple",
            ["Espontânea", "Em fralda", "Uripen", "SVD", "SVA", "Cistostomia"],
            group=URI,
        ),
        c("Alterações", "multiple", ["Sem alteração", "Retenção", "Incontinência"], group=URI),
        c("Odor", "single", ["Característico", "Fétido"], group=URI),
        c(
            "Características da diurese",
            "multiple",
            ["Clara", "Turva", "Concentrada", "Com grumos"],
            group=URI,
        ),
        c("Local", "multiple", ["Vaso sanitário", "Em fralda"], group=FEC),
        c("Odor", "single", ["Característico", "Fétido"], group=FEC),
        c(
            "Aspecto",
            "multiple",
            ["Ausente", "Pastosa", "Fecaloma", "Constipação", "Diarreia", "Melena"],
            group=FEC,
        ),
        n("Observações e drenagem", "textarea"),
    ],
    "Sono e repouso": [
        n("Horário em que dormiu", "time"),
        c("Ocorrências", "multiple", ["Insônia", "Agitação", "Agressividade"]),
        OBS,
    ],
    "Evolução diária": [
        n("Evolução e observações", "textarea", req=True),
        n("Intercorrências", "textarea"),
    ],
    "Hidratação assistida": [
        c("Situação", "single", ["Realizada", "Não realizada"], req=True),
        n("Volume", "integer", "mL"),
        OBS,
    ],
    "Glicemia": [n("Glicemia", "decimal", "mg/dL", req=True), OBS],
    "Nutrição": [
        c("Via", "single", ["Via oral", "Via enteral"]),
        n("Fez todas as refeições", "yesno"),
        OBS,
    ],
    "Controle diário": [
        n("Sistólica", "decimal", "mmHg", 90, 140, group=PA),
        n("Diastólica", "decimal", "mmHg", 60, 90, group=PA),
        n("Frequência cardíaca (FC)", "integer", "bpm", 60, 100),
        n("Saturação", "integer", "%", 91, 100),
        n("Temperatura", "decimal", "°C", 35, 36.9),
        n("Glicemia", "decimal", "mg/dL"),
        n("Se alimentou bem", "yesno"),
        n("Evacuou", "yesno"),
        n("Aspecto da evacuação", "text"),
        n("Urina SVD: aspecto, coloração e odor", "text"),
        c(
            "Intercorrências",
            "multiple",
            ["Febre", "Vômito", "Assadura", "Lesão", "Queda", "Removido para P.S."],
        ),
        n("Observações da intercorrência", "textarea"),
    ],
}


def test_os_10_modelos_prontos_seguem_o_fr_034():
    views = [definition_view(d) for d in seed_definitions()]
    assert [v["name"] for v in views] == list(EXPECTED)
    for view in views:
        shape = [
            (
                f["label"],
                f["type"],
                f["unit"],
                f["group"],
                f["min"],
                f["max"],
                f["required"],
                f["options"],
            )
            for f in view["fields"]
        ]
        assert shape == EXPECTED[view["name"]], view["name"]


def test_chaves_unicas_e_nomes_unicos():
    definitions = seed_definitions()
    assert len({d.name_key for d in definitions}) == 10
    for definition in definitions:
        keys = [f.key for f in definition.fields]
        assert len(keys) == len(set(keys)), definition.name
