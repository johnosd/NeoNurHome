"""Catálogo do cadastro de residentes (006): itens, rótulos, opções e visibilidade padrão.

Fonte única no backend. ESPELHO em `frontend/src/features/residents/catalog.ts`: chaves, rótulos
e opções devem ser iguais (conferido por `tests/test_residents_catalog_mirror.py`). Rótulos e
opções copiados do wireframe `#resident-new` (Wireframes V6); não alterar sem permissão do usuário.

Granularidade da visibilidade (spec FR-025, logic/visibility-and-history.md):

* cada item configurável é um campo do cadastro ou uma categoria de anexo;
* `address` cobre o endereço inteiro do residente (no perfil do wireframe ele é um só campo);
* `allergies` cobre a situação e os detalhes das alergias;
* `cpf` cobre o CPF do residente E o dos responsáveis (confirmado pelo usuário em 2026-12-07);
* `origin` cobre `origin` e `originDetails` ("Qual?"); `informant` cobre `informant` e
  `informantName`; `clinicalHistory` cobre as marcações e `clinicalHistoryNotes`;
* campos da ficha de admissão do cliente (Naturalidade, Procedência, Antecedentes, Hábitos…)
  entraram em 2026-12-07 a pedido do usuário (divergência D12 da spec);
* `contact*` cobrem o respectivo dado de todos os responsáveis;
* `name` e `photo` NÃO são configuráveis: identificam o residente (lista, QR, etiqueta).
"""

from typing import Final

from app.access.models import Role

SECTIONS: Final = (
    ("personal", "Dados pessoais", "Identificação e endereço"),
    ("health", "Saúde", "Dependência e informações de saúde"),
    ("contacts", "Responsáveis", "Contatos e vínculos"),
    ("admission", "Admissão e contrato", "Entrada, mensalidade e contratos"),
    ("files", "Pertences e anexos", "Inventário, fotos da entrada e documentos"),
)

# chave -> (seção, rótulo). Ordem = ordem de exibição.
ITEMS: Final[dict[str, tuple[str, str]]] = {
    "photo": ("personal", "Foto de identificação"),
    "name": ("personal", "Nome completo"),
    "preferredName": ("personal", "Nome de preferência"),
    "birthDate": ("personal", "Data de nascimento"),
    "cpf": ("personal", "CPF"),
    "rg": ("personal", "RG"),
    "sex": ("personal", "Sexo"),
    "maritalStatus": ("personal", "Estado civil"),
    "nationality": ("personal", "Nacionalidade"),
    "birthplace": ("personal", "Naturalidade"),
    "profession": ("personal", "Profissão"),
    "address": ("personal", "Endereço do residente"),
    "dependency": ("health", "Grau de dependência"),
    "healthStatus": ("health", "Estado de saúde informado"),
    "allergies": ("health", "Alergias"),
    "medicalNotes": ("health", "Observações médicas"),
    "diagnosis": ("health", "Diagnóstico médico"),
    "previousTreatments": ("health", "Tratamentos anteriores"),
    "clinicalHistory": ("health", "Antecedentes clínicos"),
    "surgeries": ("health", "Cirurgias anteriores"),
    "prostheses": ("health", "Uso de prótese(s)"),
    "substanceUse": ("health", "Tabagismo, etilismo e drogas"),
    "sleep": ("health", "Sono e repouso"),
    "eatingHabits": ("health", "Hábitos alimentares"),
    "swallowingDifficulty": ("health", "Dificuldade na deglutição"),
    "physicalActivity": ("health", "Atividade física"),
    "religiousPractices": ("health", "Práticas religiosas"),
    # 020 (FR-015): só visibilidade; não é campo da ficha nem conta no percentual (R-005)
    "nursingAssessment": ("health", "Avaliações de enfermagem"),
    "contactName": ("contacts", "Nome do responsável"),
    "contactRelationship": ("contacts", "Parentesco / vínculo"),
    "contactPhone": ("contacts", "Telefone"),
    "contactEmail": ("contacts", "E-mail"),
    "contactAddress": ("contacts", "Endereço do responsável"),
    "admissionDate": ("admission", "Data de entrada"),
    "room": ("admission", "Acomodação"),
    "origin": ("admission", "Procedência"),
    "arrival": ("admission", "Como chegou"),
    "informant": ("admission", "Responsável pelas informações"),
    "admissionReason": ("admission", "Motivo da hospedagem"),
    "monthlyFee": ("admission", "Mensalidade vigente"),
    "monthlyFeeStart": ("admission", "Vigência da mensalidade"),
    "paymentDay": ("admission", "Dia de pagamento"),
    "admissionContracts": ("admission", "Contratos de admissão"),
    "inventory": ("files", "Inventário de pertences na entrada"),
    "admissionPhotos": ("files", "Fotos da entrada"),
    "documents": ("files", "Documentos digitalizados"),
}

ALWAYS_VISIBLE: Final = frozenset({"name", "photo"})
CONFIGURABLE: Final = tuple(key for key in ITEMS if key not in ALWAYS_VISIBLE)
CONFIGURABLE_ROLES: Final[tuple[Role, ...]] = ("enfermeiro", "cuidador")  # gestor vê tudo

# Spec FR-027: os dois perfis nascem iguais; o gestor altera cada um depois.
DEFAULT_HIDDEN: Final = frozenset(
    {"cpf", "rg", "monthlyFee", "monthlyFeeStart", "paymentDay", "admissionContracts", "documents"}
)

FILE_CATEGORIES: Final = ("photo", "admissionPhotos", "documents", "admissionContracts")
IMAGE_ONLY_CATEGORIES: Final = frozenset({"photo", "admissionPhotos"})
MAX_FILES_PER_CATEGORY: Final = 20  # wireframe: "N de 20 arquivos" por seção
MAX_IMAGE_BYTES: Final = 8 * 1024 * 1024
MAX_DOCUMENT_BYTES: Final = 10 * 1024 * 1024

OPTIONS: Final[dict[str, tuple[str, ...]]] = {
    "sex": ("Feminino", "Masculino", "Outro", "Não informado"),
    "maritalStatus": (
        "Solteiro(a)",
        "Casado(a)",
        "União estável",
        "Divorciado(a)",
        "Separado(a)",
        "Viúvo(a)",
        "Não informado",
    ),
    "dependency": ("Grau I", "Grau II", "Grau III", "Em avaliação", "Não informado"),
    "allergyStatus": ("Não informado", "Nenhuma alergia relatada", "Alergias informadas"),
    "origin": (
        "Residência (sozinho)",
        "Residência com a família",
        "Instituição de saúde",
        "Outros",
    ),
    "arrival": ("Deambulando", "Muleta", "Maca", "Cadeira de rodas"),
    "informant": ("Residente", "Acompanhante"),
    "clinicalHistory": (
        "DM",
        "Neuropatia",
        "Quedas",
        "Nefropatias",
        "HAS",
        "TBC",
        "Câncer",
        "Hepatopatia",
        "Cardiopatias",
        "Doenças pulmonares",
    ),
    "swallowingDifficulty": ("Sim", "Não", "Não informado"),
    "condition": ("Novo", "Bom estado", "Com marcas de uso", "Danificado", "Não informado"),
}

ADDRESS_FIELDS: Final = (
    "postalCode",
    "street",
    "number",
    "complement",
    "neighborhood",
    "city",
    "state",
    "country",
)

# Siglas das 27 unidades da federação (campo "Estado / UF" dos endereços).
UFS: Final = (
    "AC",
    "AL",
    "AP",
    "AM",
    "BA",
    "CE",
    "DF",
    "ES",
    "GO",
    "MA",
    "MG",
    "MS",
    "MT",
    "PA",
    "PB",
    "PE",
    "PI",
    "PR",
    "RJ",
    "RN",
    "RO",
    "RR",
    "RS",
    "SC",
    "SE",
    "SP",
    "TO",
)
MAX_AGE_YEARS: Final = 120  # nascimento aceito até 120 anos antes de hoje

HIDDEN_MASK: Final = "***********"  # o que a tela mostra no lugar de um valor oculto
