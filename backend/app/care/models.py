"""Modelos do catálogo de cuidados (010). Dados puros: sem FastAPI, sem driver de banco.

Regras em .sdd/specs/010-catalogo-cuidados/data-model.md e logic/catalog.md. Uma `Definition` é o
conteúdo de UMA versão de um modelo; ela chega aqui já validada e normalizada pelo serviço
(`app.care.definitions`). O store não interpreta o conteúdo, exceto `name_key` (unicidade).
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

FieldType = Literal["text", "textarea", "integer", "decimal", "single", "multiple", "yesno", "time"]
FIELD_TYPES: tuple[FieldType, ...] = (
    "text",
    "textarea",
    "integer",
    "decimal",
    "single",
    "multiple",
    "yesno",
    "time",
)
NUMERIC_TYPES: frozenset[str] = frozenset({"integer", "decimal"})
CHOICE_TYPES: frozenset[str] = frozenset({"single", "multiple"})

CareEventType = Literal[
    "template_created",
    "template_updated",
    "template_deactivated",
    "template_activated",
    "template_deleted",
    # 011: associações de cuidado a residentes (mesmo registro só de anexar, lido por Logs)
    "assignment_created",
    "assignment_updated",
    "assignment_paused",
    "assignment_resumed",
    "assignment_ended",
    "assignment_reopened",
    "assignment_version_updated",
    "assignment_deleted",
    # 012: Rotina (tarefas gravadas). Expiração da reserva não gera evento.
    "task_started",
    "task_released",
    "task_completed",
    "task_skipped",
    "task_skip_undone",
    "task_corrected",
    "task_added",  # US9: atividade pontual incluída
    "task_cancelled",  # US9: atividade pontual cancelada
    "task_note_changed",  # 013: observação deste horário criada, mudada ou removida
    # US8: pausa geral da Rotina (sem modelo nem residente; motivo em `detail`)
    "routine_paused",
    "routine_resumed",
    "shifts_changed",  # 020 (US4): plantões (detail = antes -> depois, até 200)
    # 015: variáveis de cuidado (nome da variável em `detail`, código em `variable_code`)
    "variable_created",
    "variable_updated",
    "variable_deactivated",
    "variable_activated",
    "variable_linked",  # campo livre ligado a uma variável (com o modelo)
    # 017: medicação (nome do medicamento ou "Receita · <médico>" em `template_name`)
    "medication_created",
    "medication_updated",
    "medication_replaced",  # o antigo, na troca de dose (o novo recebe `medication_created`)
    "medication_ended",
    "medication_routine_on",
    "medication_routine_off",
    "prescription_added",
    "prescription_updated",
    "prescription_deleted",
    "dose_recorded",
    "dose_corrected",
    "prn_recorded",
]

SYSTEM_ACTOR = "Sistema"  # autor dos modelos prontos (FR-033)


@dataclass(frozen=True, slots=True)
class FieldDef:
    key: str  # identidade estável entre versões (FR-027); nunca muda ao renomear ou mover
    label: str
    type: FieldType
    unit: str | None = None
    group: str | None = None
    required: bool = False
    min: Decimal | None = None  # só integer/decimal (FR-013, FR-015)
    max: Decimal | None = None
    options: tuple[str, ...] = ()  # só single/multiple, na ordem definida (FR-014)
    variable: str | None = None  # 015: código da variável; None = campo livre


@dataclass(frozen=True, slots=True)
class Definition:
    """Conteúdo completo e imutável de uma versão (FR-026)."""

    name: str
    name_key: str  # nome normalizado (sem acento, minúsculo, espaços únicos): unicidade (FR-010)
    description: str | None
    fields: tuple[FieldDef, ...]


@dataclass(frozen=True, slots=True)
class TemplateRecord:
    id: str  # UUID
    version: int  # versão atual; começa em 1
    active: bool  # False = "Indisponível para novas associações" (FR-029)
    built_in: bool  # modelo pronto (FR-033)
    used: bool  # tem associação ou registro (FR-030); sempre False até a feature de associação
    definition: Definition
    created_at: datetime
    updated_at: datetime
    updated_by_name: str  # fotografia do nome do autor


@dataclass(frozen=True, slots=True)
class NewTemplate:
    definition: Definition
    built_in: bool
    at: datetime
    actor_name: str


@dataclass(frozen=True, slots=True)
class VersionRecord:
    template_id: str
    number: int
    definition: Definition
    at: datetime
    actor_name: str
    summary: Mapping[str, Any] = field(default_factory=dict)  # logic/catalog.md, "Resumo"


@dataclass(frozen=True, slots=True)
class CareEvent:
    """Registro só de anexar do catálogo, lido por Configurações › Logs (FR-032)."""

    type: CareEventType
    at: datetime
    actor_id: str | None  # None só nos modelos prontos (autor "Sistema")
    actor_name: str
    template_id: str | None  # o store preenche na criação
    template_name: str | None  # fotografia do nome do modelo; None só em `routine_*` (R-011)
    version: int | None
    request_id: str | None = None  # idempotência: único entre todos os eventos
    resident_id: str | None = None  # 011: só nos eventos de associação
    assignment_id: str | None = None  # 011: o store preenche na criação da associação
    task_id: str | None = None  # 012: só nos eventos da Rotina (`task_*`)
    detail: str | None = None  # 012: motivo da pausa geral (`routine_paused`)
    variable_code: str | None = None  # 015: só em `variable_*`; o store preenche na criação
    medication_id: str | None = None  # 017: medicamento e doses; o store preenche
    prescription_id: str | None = None  # 017: receitas; o store preenche


@dataclass(frozen=True, slots=True)
class CareEventRecord:
    id: int
    event: CareEvent
