"""Medicação do residente (017): dados puros, sem FastAPI e sem banco.

Regras em .sdd/specs/017-medicacao-residente/ (data-model.md, logic/lifecycle.md e
logic/doses.md). Nomes alinhados a FHIR R5 como referência (MedicationRequest ->
`MedRecord`; MedicationAdministration -> `AdministrationRecord`), sem depender do padrão.
Datas e horas são do fuso da casa; `*_at` são instantes com fuso (UTC no banco).
"""

from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from app.care.assignment_models import Schedule

MedKind = Literal["scheduled", "prn"]  # horários fixos ou "se necessário"
Outcome = Literal["given", "not_given"]  # "Administrou? Sim | Não"

# Listas do produto, iguais para todas as casas (spec, Assumptions). Espelhadas em
# `frontend/src/features/medication/labels.ts` (rótulos) e conferidas por teste de espelho.
FORMS: tuple[str, ...] = (
    "comprimido",
    "capsula",
    "gotas",
    "solucao_oral",
    "xarope",
    "injetavel",
    "pomada_creme",
    "adesivo",
    "colirio",
    "inalacao",
    "supositorio",
    "outra",
)
ROUTES: tuple[str, ...] = (
    "oral",
    "sublingual",
    "topica",
    "ocular",
    "nasal",
    "inalatoria",
    "retal",
    "sonda",
    "subcutanea",
    "intramuscular",
    "endovenosa",
)
# FR-019: vias que o cuidador registra quando a configuração institucional não diz outra coisa.
DEFAULT_CAREGIVER_ROUTES: tuple[str, ...] = ("oral", "topica")

TEXT_MAX = 100  # nome, concentração, dose, médico
# 020 (US1): motivo de dose não administrada (FR-003). A ordem é a da tela.
REASONS: tuple[str, ...] = (
    "refused",  # Recusou
    "away",  # Ausente
    "hospital",  # Em hospital
    "asleep",  # Dormindo
    "held",  # Retida por orientação
    "out_of_stock",  # Medicamento em falta
    "other",  # Outro
)
DOSE_UNIT_MAX = 20  # unidade da dose variável ("UI", "mL", "gotas")
APPLIED_MAX = "9999.99"  # limite técnico da dose aplicada (spec, Edge Cases)

NOTE_MAX = 500  # orientações, observação do registro, "quando usar", observação da receita
REASON_MAX = 200  # motivo de troca e de encerramento (cabe em `care_events.detail`)
MAX_TIMES = 12


@dataclass(frozen=True, slots=True)
class MedState:
    """Tudo o que muda num medicamento; cada gravação substitui o estado inteiro."""

    name: str
    strength: str  # concentração, texto livre ("50 mg", "500 mg + 400 UI")
    form: str  # um de FORMS
    route: str  # um de ROUTES
    dose: str  # texto livre ("1 comprimido", "½ comprimido", "10 UI")
    kind: MedKind
    schedule: Schedule | None  # só "scheduled": um agendamento `daily` ou `weekly`
    in_routine: bool  # "Agendamento na Rotina"; sempre False no "se necessário"
    prn_when: str | None  # só "prn": "quando usar" (obrigatório)
    prn_limit: str | None  # só "prn": "intervalo e limite" (informativo)
    starts_on: date
    ends_on: date | None  # último dia com doses, inclusive
    ended_at: datetime | None  # encerramento explícito "hoje" (logic/lifecycle.md §3)
    end_reason: str | None
    guidance: str | None  # orientações
    prescription_id: str | None
    # 020 (US1): dose variável (FR-001). Com `dose_variable`, `dose_unit` e `dose_rule` são
    # obrigatórios e `dose` guarda "Dose variável (<unidade>)" (D-006).
    dose_variable: bool = False
    dose_unit: str | None = None
    dose_rule: str | None = None


@dataclass(frozen=True, slots=True)
class MedRecord:
    id: str  # UUID
    resident_id: str
    version: int  # edição otimista; começa em 1
    state: MedState
    replaces_id: str | None  # "Substitui"
    replaced_by_id: str | None  # "Substituído por"
    created_at: datetime
    created_by_name: str
    updated_at: datetime
    updated_by_name: str


@dataclass(frozen=True, slots=True)
class NewMedication:
    resident_id: str
    state: MedState
    replaces_id: str | None = None


@dataclass(frozen=True, slots=True)
class MedChange:
    """Uma mudança de medicamento ou de receita (só de anexar): antes e depois (FR-010)."""

    medication_id: str | None
    prescription_id: str | None
    at: datetime
    actor_name: str
    before: dict
    after: dict
    request_id: str | None


@dataclass(frozen=True, slots=True)
class PrescriptionFile:
    """Arquivo enviado (foto ou PDF). A chave no armazenamento é `residents/<rid>/<id>`."""

    id: str
    resident_id: str
    content_type: str
    size: int
    uploaded_at: datetime
    uploaded_by_name: str


@dataclass(frozen=True, slots=True)
class NewPrescriptionFile:
    id: str
    resident_id: str
    content_type: str
    size: int
    uploaded_at: datetime
    uploaded_by_name: str


@dataclass(frozen=True, slots=True)
class PrescriptionState:
    doctor: str
    crm: str | None
    issued_on: date
    valid_until: date | None
    notes: str | None


@dataclass(frozen=True, slots=True)
class PrescriptionRecord:
    id: str
    resident_id: str
    file_id: str
    version: int
    state: PrescriptionState
    deleted: bool  # exclusão lógica (FR-006)
    created_at: datetime
    created_by_name: str
    updated_at: datetime
    updated_by_name: str


@dataclass(frozen=True, slots=True)
class NewPrescription:
    resident_id: str
    file_id: str
    state: PrescriptionState


@dataclass(frozen=True, slots=True)
class Snapshot:
    """Cópia dos dados do medicamento no momento do registro (FR-018)."""

    name: str
    strength: str
    form: str
    route: str
    dose: str


@dataclass(frozen=True, slots=True)
class NewAdministration:
    medication_id: str
    resident_id: str
    task_id: str | None  # None no "se necessário"
    scheduled_at: datetime | None  # horário previsto da dose; None no "se necessário"
    given_at: datetime  # horário informado (se necessário) ou instante do registro (dose)
    outcome: Outcome
    note: str | None
    actor_id: str
    actor_name: str
    recorded_at: datetime
    snapshot: Snapshot
    request_id: str | None
    replaces_id: str | None = None  # correção: o registro que esta substitui
    # 020 (US1): dose aplicada (só "given" de dose variável) e motivo (só "not_given").
    applied_amount: Decimal | None = None
    applied_unit: str | None = None
    reason: str | None = None  # um de REASONS; None = não informado (registro anterior)


@dataclass(frozen=True, slots=True)
class AdministrationRecord:
    id: str
    medication_id: str
    resident_id: str
    task_id: str | None
    scheduled_at: datetime | None
    given_at: datetime
    outcome: Outcome
    note: str | None
    actor_id: str
    actor_name: str
    recorded_at: datetime
    snapshot: Snapshot
    request_id: str | None
    replaces_id: str | None
    replaced_by_id: str | None  # calculado na leitura: None = registro vigente
    applied_amount: Decimal | None = None  # 020 (US1)
    applied_unit: str | None = None
    reason: str | None = None
