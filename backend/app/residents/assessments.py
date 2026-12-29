"""Avaliação de enfermagem do residente (feature 020, US3): modelos e porta de persistência.

STUB do sdd-plan: tipos e Protocol são o ponto de partida; as funções com `NotImplementedError`
são escritas nas tasks da fase US3. Esquema dos campos (grupos e opções do papel de admissão)
em `assessment_schema.py` (a escrever) e em .sdd/specs/020-complementos-registro/logic/avaliacao.md.

Regras que o executor erra sem saber:

* o TIPO não é gravado: "Admissão" é a de menor (`assessed_on`, `created_at`, `id`) do residente,
  as demais são "Reavaliação" (uma admissão transcrita depois com data antiga vira a Admissão);
* a correção grava uma versão nova (só de anexar) com versão otimista e `requestId`;
* as medidas (peso, altura, PA, FC, FR, pulso, temperatura) vão também para
  `nursing_assessment_measures`, lidas pela visão `resident_measurement_series` (FR-020, D-008);
* o evento vai para `resident_history` com `changes = {"nursingAssessment": {...}}`, para a
  projeção da 006 mascará-lo como `"hidden"` quando o item estiver oculto para o perfil.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, Protocol

from app.residents.models import HistoryEvent

ITEM = "nursingAssessment"  # item de visibilidade em "Perfis de acesso" (seção Saúde, FR-015)


@dataclass(frozen=True, slots=True)
class Measure:
    """Uma medida numérica da avaliação, já com o código da variável (logic/avaliacao.md §3)."""

    variable_code: str  # "peso", "altura", "pressao_sistolica", ...
    value: str  # decimal canônico ("72.5")
    unit: str


@dataclass(frozen=True, slots=True)
class AssessmentVersion:
    assessment_id: str
    version: int  # começa em 1
    assessed_on: date
    data: Mapping[str, Any]  # já validado e normalizado por `parse_assessment`
    measures: tuple[Measure, ...]
    actor_id: str
    actor_name: str
    actor_registration: str | None  # cópia do rótulo "COREN 123456 MG" no momento (FR-009)
    recorded_at: datetime
    request_id: str | None


@dataclass(frozen=True, slots=True)
class AssessmentRecord:
    id: str
    resident_id: str
    current: AssessmentVersion  # a versão vigente
    created_at: datetime
    created_by_name: str


@dataclass(frozen=True, slots=True)
class NewAssessment:
    resident_id: str
    assessed_on: date
    data: Mapping[str, Any]
    measures: tuple[Measure, ...]
    actor_id: str
    actor_name: str
    actor_registration: str | None
    recorded_at: datetime
    request_id: str


class AssessmentNotFound(LookupError):
    pass


class AssessmentConflict(Exception):
    """Versão otimista diferente."""

    def __init__(self, current: AssessmentRecord) -> None:
        super().__init__("assessment-changed")
        self.current = current


class InvalidAssessment(ValueError):
    """`field` no formato do corpo ("assessedOn", "vitals.weight", "medications.0.name")."""

    def __init__(self, field: str, reason: str = "invalid") -> None:
        super().__init__(field)
        self.field = field
        self.reason = reason


def parse_assessment(raw: Any, *, today: date) -> tuple[date, dict[str, Any], tuple[Measure, ...]]:
    """`(assessedOn, data, medidas)` do corpo. Data obrigatória e nunca futura (FR-016); todo o
    resto opcional; chave desconhecida recusada (logic/avaliacao.md §2)."""
    raise NotImplementedError


class AssessmentStore(Protocol):
    async def list_for_resident(self, resident_id: str) -> list[AssessmentRecord]:
        """Todas as do residente, sem ordem garantida (o serviço ordena)."""
        ...

    async def get(self, assessment_id: str) -> AssessmentRecord | None: ...

    async def versions(self, assessment_id: str) -> list[AssessmentVersion]:
        """Da versão 1 à vigente."""
        ...

    async def find_request(self, request_id: str) -> AssessmentRecord | None:
        """Reenvio de criação ou correção (idempotência)."""
        ...

    async def create(self, new: NewAssessment, *, event: HistoryEvent) -> AssessmentRecord:
        """Grava a avaliação, a versão 1, as medidas e o evento de `resident_history`, numa
        transação. `RequestReplayed` (de `app.residents.store`) no reenvio."""
        ...

    async def correct(
        self,
        assessment_id: str,
        *,
        expected_version: int,
        assessed_on: date,
        data: Mapping[str, Any],
        measures: tuple[Measure, ...],
        actor_id: str,
        actor_name: str,
        actor_registration: str | None,
        recorded_at: datetime,
        request_id: str,
        event: HistoryEvent,
    ) -> AssessmentRecord:
        """Versão nova com as medidas dela (as anteriores deixam de valer na visão) e o evento.
        `AssessmentConflict` / `AssessmentNotFound`."""
        ...
