"""Contrato de persistência das associações de cuidado (011).

ATENÇÃO: este Protocol é CONGELADO pelo fake travado `tests/contracts/assignment_fakes_011.py`.
`PostgresAssignmentStore` deve implementá-lo exatamente. Os eventos vão para o MESMO registro
só de anexar do catálogo (`care_events`), na mesma transação, com `request_id` único entre todos
os eventos: um `request_id` já aplicado (do catálogo ou daqui) levanta `RequestReplayed` antes de
qualquer outra checagem e não muda nada. Semântica em .sdd/specs/011-associacao-cuidados/logic/.
"""

from collections.abc import Mapping
from datetime import datetime
from typing import Protocol

from app.care.assignment_models import AssignmentRecord, AssignmentState, NewAssignment
from app.care.models import CareEvent


class AssignmentNotFound(Exception):
    """Não existe, ou foi excluída."""


class AlreadyAssigned(Exception):
    """O residente já tem uma associação (não excluída) a este modelo (FR-006)."""

    def __init__(self, existing_id: str) -> None:
        super().__init__("already-assigned")
        self.existing_id = existing_id


class AssignmentConflict(Exception):
    """A associação mudou desde a versão informada (FR-025)."""

    def __init__(self, current: AssignmentRecord) -> None:
        super().__init__("assignment-changed")
        self.current = current


class AssignmentStore(Protocol):
    async def list_for_resident(self, resident_id: str) -> list[AssignmentRecord]:
        """As não excluídas do residente, por `created_at` e depois `id`."""
        ...

    async def get(self, assignment_id: str) -> AssignmentRecord | None:
        """None se não existe ou foi excluída."""
        ...

    async def create(self, new: NewAssignment, event: CareEvent) -> AssignmentRecord:
        """Versão 1. Levanta `RequestReplayed`, `AlreadyAssigned`. O store preenche
        `event.assignment_id`."""
        ...

    async def save(
        self,
        assignment_id: str,
        *,
        expected_version: int,
        state: AssignmentState,
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> AssignmentRecord:
        """Substitui o estado se a versão atual for `expected_version`; versão + 1. Levanta
        `RequestReplayed`, `AssignmentNotFound`, `AssignmentConflict`."""
        ...

    async def delete(self, assignment_id: str, *, event: CareEvent) -> None:
        """Exclusão lógica (FR-017): some de `list_for_resident`/`get`, libera o par residente ×
        modelo e preserva os eventos. Levanta `RequestReplayed`, `AssignmentNotFound`."""
        ...

    async def usage(self) -> Mapping[str, int]:
        """Por `template_id`, quantas associações não excluídas existem (FR-022). Um modelo com
        associação não excluída é "usado": o catálogo recusa excluí-lo (FR-023)."""
        ...
