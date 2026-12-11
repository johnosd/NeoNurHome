"""Portas de persistência das variáveis e das observações (015).

ATENÇÃO: congeladas pelos fakes travados `tests/contracts/variable_fakes_015.py`. As versões
PostgreSQL cumprem os mesmos casos. Regras em logic/variables.md e logic/observations.md.

Toda escrita recebe o `CareEvent` e o grava na MESMA transação; `request_id` já aplicado levanta
`RequestReplayed` antes de qualquer outra checagem (mesmo espaço de `care_events`).
"""

from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any, Protocol

from app.care.models import CareEvent
from app.care.variable_models import (
    FieldLink,
    NewVariable,
    Observation,
    OutOfRange,
    VariableContent,
    VariableRecord,
    VariableVersion,
)


class VariableNotFound(LookupError):
    pass


class VariableNameTaken(Exception):
    """Outra variável (ativa ou não) já usa o mesmo `name_key`."""


class VariableConflict(Exception):
    """A variável mudou desde a versão informada."""

    def __init__(self, current: VariableRecord) -> None:
        super().__init__("variable-changed")
        self.current = current


class VariableInUse(Exception):
    """Já usada: tipo, unidade ou alternativa existente não podem mudar. `field` diz qual."""

    def __init__(self, field: str) -> None:
        super().__init__(f"variable-in-use: {field}")
        self.field = field


class VariableStore(Protocol):
    async def seed(self, variables: Sequence[NewVariable], links: Sequence[FieldLink]) -> bool:
        """Catálogo inicial e vínculos dos modelos prontos, UMA vez por banco, sem eventos (o
        autor "Sistema" fica nas versões e nos vínculos). True se gravou agora."""
        ...

    async def list_variables(self) -> list[VariableRecord]:
        """Todas (ativas e não), por `name_key`."""
        ...

    async def get_variable(self, code: str) -> VariableRecord | None: ...

    async def create(self, new: NewVariable, event: CareEvent) -> VariableRecord:
        """Versão 1, resumo `{"created": True}`. Levanta `RequestReplayed`,
        `VariableNameTaken`. O store preenche `event.variable_code` e `event.version`."""
        ...

    async def save(
        self,
        code: str,
        *,
        expected_version: int,
        content: VariableContent,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        """Versão seguinte. Levanta `RequestReplayed`, `VariableNotFound`, `VariableConflict`,
        `VariableInUse` (conferido na transação, com a linha travada), `VariableNameTaken`."""
        ...

    async def set_active(
        self,
        code: str,
        *,
        expected_version: int,
        active: bool,
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> VariableRecord:
        """Versão seguinte com a situação nova. Já na situação pedida: nada muda, sem evento.
        Levanta `RequestReplayed`, `VariableNotFound`, `VariableConflict`."""
        ...

    async def versions(self, code: str) -> list[VariableVersion]:
        """Da mais recente à mais antiga."""
        ...

    async def links(self) -> Mapping[tuple[str, str], str]:
        """Vínculos em vigor: `(template_id, field_key)` → código da variável."""
        ...

    async def link(self, link: FieldLink, event: CareEvent) -> None:
        """Anexa o vínculo. Levanta `RequestReplayed`. Compatibilidade é regra do serviço."""
        ...


class ObservationStore(Protocol):
    """Leitura (FR-026). Quem escreve é o `TaskStore`, na transação do atendimento."""

    async def series(
        self, resident_id: str, variable: str, *, since: datetime, until: datetime
    ) -> list[Observation]:
        """Vigentes com `since <= measured_at < until`, por (`measured_at`, `id`), já com os
        campos livres vinculados à variável."""
        ...

    async def out_of_range(
        self, variable: str, *, since: datetime, until: datetime
    ) -> OutOfRange: ...

    async def for_task(self, task_id: str) -> list[Observation]:
        """Tudo o que a tarefa gravou, inclusive o substituído, na ordem de gravação."""
        ...
