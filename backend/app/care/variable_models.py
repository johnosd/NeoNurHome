"""Modelos das variáveis de cuidado e das observações (015). Dados puros.

Regras em .sdd/specs/015-variaveis-cuidado/data-model.md, logic/variables.md e
logic/observations.md. A variável é identificada pelo `code` (texto estável, nunca muda): é ele
que fica no campo do formulário, no vínculo e na observação.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime, time
from decimal import Decimal
from typing import Any, Literal

from app.care.models import FieldType

ObservationKind = Literal["number", "text", "yesno", "time", "option"]
Alert = Literal["low", "high"]


@dataclass(frozen=True, slots=True)
class VariableOption:
    label: str  # nunca renomeada depois do primeiro uso (FR-007)
    active: bool = True


@dataclass(frozen=True, slots=True)
class VariableContent:
    """Conteúdo validado e normalizado de uma versão da variável."""

    name: str
    name_key: str  # `definitions.name_key`: unicidade sem acento nem maiúscula (FR-002)
    type: FieldType  # imutável depois do primeiro uso (FR-006)
    unit: str | None = None  # idem
    min: Decimal | None = None
    max: Decimal | None = None
    options: tuple[VariableOption, ...] = ()


@dataclass(frozen=True, slots=True)
class VariableRecord:
    code: str
    version: int  # começa em 1; muda também ao desativar e reativar (FR-009)
    active: bool
    built_in: bool
    content: VariableContent
    used: bool  # em alguma versão salva de modelo ou em algum vínculo
    used_by: int  # modelos não excluídos que a usam na versão atual
    created_at: datetime
    updated_at: datetime
    updated_by_name: str


@dataclass(frozen=True, slots=True)
class NewVariable:
    code: str  # base: se já existir, o store usa `<base>_2`, `<base>_3`...
    content: VariableContent
    built_in: bool
    at: datetime
    actor_name: str


@dataclass(frozen=True, slots=True)
class VariableVersion:
    code: str
    number: int
    content: VariableContent
    active: bool
    at: datetime
    actor_name: str
    summary: Mapping[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class FieldLink:
    """Campo livre de um modelo → variável. Só de anexar; vale o mais recente do par."""

    template_id: str
    field_key: str
    variable: str
    at: datetime
    actor_id: str | None  # None só nos vínculos do sistema (modelos prontos)
    actor_name: str


@dataclass(frozen=True, slots=True)
class NewObservation:
    """Um valor a gravar; residente, modelo, versão, instantes e autor vêm da tarefa no store."""

    field_key: str
    field_label: str  # fotografia do nome na época
    field_type: FieldType
    variable: str | None  # código em vigor no registro; None = campo livre
    via_link: bool  # a variável veio do vínculo (refazer o vínculo muda a série)
    kind: ObservationKind  # diz qual das quatro colunas de valor está preenchida
    number: Decimal | None = None
    text: str | None = None  # `text` e `option`
    flag: bool | None = None
    moment: time | None = None
    unit: str | None = None
    range_min: Decimal | None = None
    range_max: Decimal | None = None
    alert: Alert | None = None


@dataclass(frozen=True, slots=True)
class Observation:
    id: int
    task_id: str
    resident_id: str
    template_id: str | None  # None na Atividade livre
    template_version: int
    measured_at: datetime  # conclusão do atendimento; a correção NÃO muda este instante
    recorded_at: datetime  # quando esta linha foi gravada (na correção, a hora da correção)
    recorded_by_id: str
    recorded_by_name: str
    data: NewObservation
    superseded_at: datetime | None = None
    superseded_by_name: str | None = None


@dataclass(frozen=True, slots=True)
class OutOfRange:
    """Residentes distintos com ao menos um valor vigente fora da faixa no período."""

    high: int
    low: int
