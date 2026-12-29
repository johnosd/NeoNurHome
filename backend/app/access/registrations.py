"""Registro profissional das contas (feature 020, US2): conselho, número e UF.

STUB do sdd-plan: os tipos e o Protocol são o ponto de partida do executor; as funções com
`NotImplementedError` são escritas nas tasks da fase US2. Regras em
.sdd/specs/020-complementos-registro/logic/registro-profissional.md.

O registro fica numa tabela própria, só de anexar (`access_registrations`, data-model.md): a
linha mais recente de cada conta é a vigente, e o histórico responde "qual era o registro desta
pessoa no instante X" (D-004). Assim os registros de cuidado, dose e material não ganham coluna
nova: o relatório (019) resolve a cópia do momento por `actor_id` + instante. O `AccessStore`
(congelado pelo fake travado da 004) NÃO muda.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from app.access.models import AuditEvent

# Lista fechada (FR-007). "OUTRO" exige a sigla em `other`.
COUNCILS: tuple[str, ...] = ("COREN", "CRM", "CRN", "CREFITO", "CRP", "CRESS", "CRF", "OUTRO")
NUMBER_MAX = 20  # letras, números e hífen
OTHER_MAX = 12  # sigla do conselho "Outro": letras maiúsculas e números


@dataclass(frozen=True, slots=True)
class Registration:
    council: str  # um de COUNCILS
    number: str
    uf: str  # sigla de `app.residents.catalog.UFS`
    other: str | None = None  # só com council == "OUTRO"

    def label(self) -> str:
        """ "COREN 123456 MG" (ou a sigla de "Outro" no lugar do conselho)."""
        raise NotImplementedError


@dataclass(frozen=True, slots=True)
class RegistrationRecord:
    account_id: str
    registration: Registration | None  # None = removido
    at: datetime
    actor_id: str | None
    actor_name: str


class InvalidRegistration(ValueError):
    """Campo inválido: `field` é council, other, number ou uf."""

    def __init__(self, field: str) -> None:
        super().__init__(field)
        self.field = field


def parse_registration(raw: Any) -> Registration | None:
    """Corpo `{council, number, uf, other?}` ou `null` (remove). Normaliza: maiúsculas,
    espaços aparados; recusa com `InvalidRegistration(field)`."""
    raise NotImplementedError


def registration_json(value: Registration | None) -> dict[str, Any] | None:
    """`{council, number, uf, other?, label}` para a API; `other` só quando há."""
    raise NotImplementedError


class RegistrationStore(Protocol):
    async def current(self, account_ids: list[str] | None = None) -> Mapping[str, Registration]:
        """Registro vigente por conta (as sem registro ficam de fora). `None` = todas."""
        ...

    async def at(self, account_id: str, instant: datetime) -> Registration | None:
        """O registro vigente da conta no instante (a última linha com `at <= instant`)."""
        ...

    async def history(self, account_id: str) -> list[RegistrationRecord]:
        """Do mais antigo ao mais recente."""
        ...

    async def set(
        self,
        account_id: str,
        registration: Registration | None,
        *,
        at: datetime,
        actor_id: str,
        actor_name: str,
        audit: AuditEvent,
    ) -> RegistrationRecord:
        """Anexa a linha nova e o evento `registration_changed` de `access_audit` na MESMA
        transação. Sem mudança (igual ao vigente) não grava nada e devolve o vigente."""
        ...
