"""Modelos do cadastro de residentes (006). Dados puros: sem FastAPI, sem driver de banco.

Dados e regras em .sdd/specs/006-residentes-cadastro-qr/data-model.md e logic/.
`data` guarda o cadastro em JSON com as chaves da API (camelCase), sempre já validado e
normalizado pelo serviço; o store não interpreta o conteúdo, exceto `data["cpf"]` (unicidade).
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal

HistoryType = Literal[
    "resident_created",
    "resident_updated",
    "resident_archived",
    "resident_reactivated",
    "file_added",
    "file_removed",
    "visibility_changed",
    "assessment_recorded",  # 020 (US3): avaliação de enfermagem nova
    "assessment_corrected",  # 020 (US3): correção (versão nova)
]

FileCategory = Literal["photo", "admissionPhotos", "documents", "admissionContracts"]


@dataclass(frozen=True, slots=True)
class ResidentRecord:
    id: str  # UUID interno; é o que vai no QR (nunca CPF ou nome)
    version: int  # começa em 1 e sobe a cada alteração do cadastro (FR-036)
    data: Mapping[str, Any]
    archived: bool
    created_at: datetime
    created_by_name: str  # nome do autor no momento (fotografia, sobrevive a renomeação)
    updated_at: datetime
    updated_by_name: str
    # 020 (US2): prontuário sequencial por implantação, atribuído pelo store na criação e nunca
    # alterado. None só em store sem numeração (o fake travado da 006).
    record_number: int | None = None


@dataclass(frozen=True, slots=True)
class NewResident:
    data: Mapping[str, Any]
    created_at: datetime
    actor_id: str
    actor_name: str


@dataclass(frozen=True, slots=True)
class FileRecord:
    id: str  # UUID
    resident_id: str
    category: FileCategory
    name: str  # nome do arquivo como enviado (saneado)
    content_type: str  # detectado pelo conteúdo, nunca pelo cabeçalho do navegador
    size: int
    object_key: str  # chave lógica no armazenamento; nunca URL nem nome de bucket (ADR-004)
    uploaded_at: datetime
    uploaded_by_name: str


@dataclass(frozen=True, slots=True)
class HistoryEvent:
    """Registro só de anexar (FR-033). `changes`: item -> {"before": …, "after": …}."""

    type: HistoryType
    at: datetime
    actor_id: str
    actor_name: str
    resident_id: str | None  # None em `visibility_changed`
    changes: Mapping[str, Mapping[str, Any]] = field(default_factory=dict)
    request_id: str | None = None  # idempotência (FR-037): único entre todos os eventos


@dataclass(frozen=True, slots=True)
class HistoryRecord:
    id: int
    event: HistoryEvent
