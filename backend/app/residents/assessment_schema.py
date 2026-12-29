"""Esquema da avaliação de enfermagem (020, US3): dados puros, redação do protótipo aprovado.

Espelhado em `frontend/src/features/residents/assessment/schema.ts`
(`test_assessment_schema_mirror.py` confere chaves, tipos e opções).
"""

from dataclasses import dataclass
from typing import Final


@dataclass(frozen=True, slots=True)
class Field:
    key: str
    label: str
    type: str  # num, one, many, side, text, area, date, list, level
    options: tuple[str, ...] = ()
    when: tuple[str, tuple[str, ...]] | None = None  # (campo da seção, valores que o habilitam)
    columns: tuple[tuple[str, str, tuple[str, ...]], ...] = ()  # (chave, rótulo, opções)


SIDES: Final = ("Direito", "Esquerdo")
LEVELS: Final = ("0 Independente", "1 Aparelho", "2 Ajuda de pessoas", "3 Dependente")
FINDINGS: Final = ("Paresia", "Parestesia", "Plegia", "Edema", "Amputação")
STRENGTH: Final = ("Força preservada", "Força diminuída")


def _one(key: str, label: str, *options: str, when=None) -> Field:
    return Field(key, label, "one", options, when)


def _many(key: str, label: str, *options: str) -> Field:
    return Field(key, label, "many", options)


def _text(key: str, label: str, when=None) -> Field:
    return Field(key, label, "text", when=when)


# seção -> (título, campos). Ordem = ordem da tela.
SECTIONS: Final[dict[str, tuple[str, tuple[Field, ...]]]] = {
    "vitals": (
        "Sinais vitais e medidas",
        (
            Field("weight", "Peso", "num"),
            Field("height", "Altura", "num"),
            Field("systolic", "Pressão sistólica", "num"),
            Field("diastolic", "Pressão diastólica", "num"),
            Field("heartRate", "Frequência cardíaca (FC)", "num"),
            Field("pulse", "Pulso", "num"),
            Field("respiratoryRate", "Frequência respiratória (FR)", "num"),
            Field("temperature", "Temperatura", "num"),
        ),
    ),
    "nutrition": (
        "Estado nutricional",
        (
            _one("status", "Estado", "Normal", "Desnutrido", "Emagrecido", "Obeso"),
            _text("notes", "Observação"),
        ),
    ),
    "consciousness": (
        "Nível de consciência",
        (
            _one("level", "Nível", "Lúcido e orientado", "Sonolento", "Torporoso", "Confuso"),
            _text("notes", "Observação"),
        ),
    ),
    "speech": (
        "Comunicação (fala)",
        (_one("status", "Fala", "Normal", "Arrastada", "Balbuciada", "Afasia"),),
    ),
    "headNeck": (
        "Cabeça e pescoço",
        (
            _one("skull", "Crânio", "Íntegro", "Abaulamentos"),
            _text("skullDetail", "Descrever os abaulamentos", ("skull", ("Abaulamentos",))),
            _many("scalp", "Couro cabeludo", "Normal", "Com sujidade", "Pediculose", "Outros"),
            _one("vision", "Olhos", "Preservada", "Diminuída"),
            Field("visionSide", "Lado", "side", SIDES, ("vision", ("Diminuída",))),
            _text("visionOther", "Outros achados (olhos)"),
            _one("pupils", "Pupilas", "Isocóricas", "Anisocórica", "Miose", "Midríase"),
            Field("pupilsSide", "Lado", "side", SIDES, ("pupils", ("Miose", "Midríase"))),
            _many("nose", "Nariz", "Normal", "Desvio de septo", "Obstrução"),
            _many("mouth", "Boca", "Íntegra", "Gengivite", "Aftas", "Sialorreia", "Halitose"),
            _one("tongue", "Língua", "Normal", "Saburrosa"),
            _one("oralMucosa", "Mucosa oral", "Hidratada", "Desidratada"),
            _one("neck", "Pescoço", "Normal", "Linfonodos palpáveis"),
            _text("neckDetail", "Descrever os linfonodos", ("neck", ("Linfonodos palpáveis",))),
            _one("earPinna", "Ouvido", "Simétrico", "Assimétrico"),
            _one("hearing", "Audição", "Preservada", "Diminuída"),
            Field("hearingSide", "Lado", "side", SIDES, ("hearing", ("Diminuída",))),
            _text("hearingOther", "Outros achados (audição)"),
        ),
    ),
    "skin": (
        "Pele",
        (
            _one("color", "Coloração", "Corada", "Hipocorada"),
            _one("hydration", "Hidratação", "Hidratada", "Desidratada"),
            _one("jaundice", "Icterícia", "Anictérica", "Ictérica"),
            _one("cyanosis", "Cianose", "Acianótica", "Cianótica"),
            _many(
                "lesions",
                "Lesões e marcas",
                "Equimoses",
                "Máculas",
                "Pápulas",
                "Vesículas",
                "Bolhas",
                "Nódulos",
                "Lacerações",
                "Fissuras",
                "Cicatrizes",
            ),
            _text("notes", "Observação"),
            Field(
                "pressureUlcers",
                "Úlcera por pressão",
                "list",
                columns=(("site", "Local", ()), ("grade", "Grau", ("I", "II", "III", "IV"))),
            ),
            Field(
                "dressings",
                "Curativos",
                "list",
                columns=(
                    ("description", "Descrição", ()),
                    ("region", "Região", ()),
                    ("aspect", "Aspecto", ()),
                    ("type", "Tipo", ()),
                ),
            ),
        ),
    ),
    "cardio": (
        "Cardiovascular",
        (
            _one("auscultation", "Ausculta", "BRNF 2T", "Com sopro"),
            _text("murmur", "Descrever o sopro", ("auscultation", ("Com sopro",))),
            _one("ictus", "Ictus", "Palpável", "Não palpável"),
            _one("perfusion", "Perfusão periférica", "Boa", "Diminuída"),
            _text("perfusionWhere", "Onde", ("perfusion", ("Diminuída",))),
            _many(
                "pulse",
                "Pulso",
                "Presente",
                "Rítmico",
                "Arrítmico",
                "Cheio",
                "Filiforme",
                "Diminuído",
                "Ausente",
            ),
        ),
    ),
    "respiratory": (
        "Respiratório",
        (
            _one("breathSounds", "Murmúrio vesicular", "MV+", "MV−"),
            _text("breathSoundsWhere", "Onde", ("breathSounds", ("MV−",))),
            _one("expansion", "Expansibilidade", "Boa", "Diminuída"),
            _one("pattern", "Padrão", "Eupneico", "Bradipneico", "Taquipneico", "Dispneico"),
            _many("cough", "Tosse", "Seca", "Produtiva"),
            _many("adventitious", "Ruídos", "Roncos", "Estertores", "Sibilos"),
            _text(
                "adventitiousWhere",
                "Onde",
                ("adventitious", ("Roncos", "Estertores", "Sibilos")),
            ),
        ),
    ),
    "gastro": (
        "Gastrointestinal",
        (
            _many(
                "abdomen",
                "Abdome",
                "Plano",
                "Escavado",
                "Flácido",
                "Globoso",
                "Distendido",
                "Tenso",
            ),
            _one(
                "bowelSounds",
                "Ruídos hidroaéreos (RHA)",
                "Presentes",
                "Aumentados",
                "Diminuídos",
                "Ausentes",
            ),
            _one("hernia", "Hérnia", "Não", "Sim"),
            _text("herniaWhere", "Onde", ("hernia", ("Sim",))),
            _one("percussion", "Percussão", "Timpânico", "Maciço"),
            _one("pain", "Dor à palpação", "Indolor", "Doloroso"),
            _one(
                "diet",
                "Dieta",
                "ABVO (aceita bem via oral)",
                "APVO (aceita pouco via oral)",
                "SNE (sonda nasoenteral)",
                "SNG (sonda nasogástrica)",
            ),
            _many("stools", "Evacuações", "Normais", "Diarreia", "Melena", "Constipação", "Outros"),
        ),
    ),
    "genitourinary": (
        "Geniturinário",
        (
            _many(
                "findings",
                "Eliminação urinária",
                "Micção espontânea",
                "Urgência",
                "Incontinência",
                "Noctúria",
                "Disúria",
                "Oligúria",
                "Anúria",
                "Hematúria",
                "Piúria",
                "Polaciúria",
                "Fraldas",
                "SVA",
                "SVD",
            ),
            Field("svdDate", "Data de passagem da SVD", "date", when=("findings", ("SVD",))),
            _text("notes", "Observação"),
        ),
    ),
    "locomotor": (
        "Locomotor",
        (
            _one("upperStrength", "Membros superiores (MMSS)", *STRENGTH),
            _many("upper", "Achados (MMSS)", *FINDINGS),
            _text("upperDetail", "Descrever (MMSS)"),
            _one("lowerStrength", "Membros inferiores (MMII)", *STRENGTH),
            _many("lower", "Achados (MMII)", *FINDINGS),
            _text("lowerDetail", "Descrever (MMII)"),
            _text("notes", "Observação"),
        ),
    ),
    "dependency": (
        "Dependência por atividade",
        tuple(
            Field(key, label, "level", LEVELS)
            for key, label in (
                ("eating", "Comer e beber"),
                ("bathing", "Banho"),
                ("dressing", "Vestir-se"),
                ("stairs", "Subir escadas"),
                ("walking", "Deambular"),
                ("bedMobility", "Mobilidade na cama"),
            )
        ),
    ),
}

# Seções que são um valor só (não um objeto de campos).
MEDICATIONS: Final = Field(
    "medications",
    "Medicações informadas na entrada",
    "list",
    columns=(
        ("name", "Nome", ()),
        ("dose", "Dose", ()),
        ("schedule", "Horário ou frequência", ()),
        ("notes", "Observação", ()),
    ),
)
NOTES: Final = Field("notes", "Observações gerais", "area")

# campo de `vitals` -> (código da variável, unidade, mínimo, máximo, casas)
MEASURES: Final[dict[str, tuple[str, str, str, str, int]]] = {
    "weight": ("peso", "kg", "1", "400", 1),
    "height": ("altura", "m", "0.30", "2.50", 2),
    "systolic": ("pressao_sistolica", "mmHg", "30", "300", 0),
    "diastolic": ("pressao_diastolica", "mmHg", "20", "200", 0),
    "heartRate": ("frequencia_cardiaca", "bpm", "20", "250", 0),
    "pulse": ("pulso", "bpm", "20", "250", 0),
    "respiratoryRate": ("frequencia_respiratoria", "ipm", "1", "80", 0),
    "temperature": ("temperatura", "°C", "30.0", "45.0", 1),
}

TEXT_MAX: Final = 200
AREA_MAX: Final = 2000
CELL_MAX: Final = 100
NOTE_CELL_MAX: Final = 500
LIST_MAX: Final = 30
