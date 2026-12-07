"""Contrato de persistência do cadastro de residentes (006).

ATENÇÃO: este Protocol é CONGELADO pelo fake travado `tests/contracts/residents_fakes_006.py`.
`PostgresResidentsStore` deve implementá-lo exatamente; não mude assinaturas. Semântica
(transação única, versão, CPF único, idempotência) em logic/store-semantics.md.

Todo método que muda estado recebe o `HistoryEvent` e o grava NA MESMA transação (Constitution V).
Se `event.request_id` já existe em algum evento, o método levanta `RequestReplayed` e não muda nada.
"""

from collections.abc import Mapping
from datetime import datetime
from typing import Any, Protocol

from app.access.models import Role
from app.residents.models import (
    FileRecord,
    HistoryEvent,
    HistoryRecord,
    NewResident,
    ResidentRecord,
)


class ResidentNotFound(Exception):
    pass


class FileNotFound(Exception):
    pass


class CpfTaken(Exception):
    """Outro residente (ativo ou arquivado) já usa o CPF (FR-035)."""

    def __init__(self, existing: ResidentRecord) -> None:
        super().__init__("cpf-taken")
        self.existing = existing


class VersionConflict(Exception):
    """O cadastro mudou desde a versão informada (FR-036)."""

    def __init__(self, current: ResidentRecord) -> None:
        super().__init__("resident-changed")
        self.current = current


class FileLimit(Exception):
    """A categoria já tem o máximo de arquivos."""


class RequestReplayed(Exception):
    """O `request_id` já foi aplicado; nada mudou (FR-037)."""

    def __init__(self, record: HistoryRecord) -> None:
        super().__init__("request-replayed")
        self.record = record


class ResidentsStore(Protocol):
    async def ping(self) -> None: ...

    # Residentes
    async def list_residents(self, *, archived: bool) -> list[ResidentRecord]: ...
    async def get_resident(self, resident_id: str) -> ResidentRecord | None: ...
    async def create_resident(self, new: NewResident, event: HistoryEvent) -> ResidentRecord:
        """Versão 1. Levanta `CpfTaken`, `RequestReplayed`. O store preenche
        `event.resident_id` com o novo id."""
        ...

    async def update_resident(
        self,
        resident_id: str,
        *,
        expected_version: int,
        data: Mapping[str, Any],
        archived: bool,
        now: datetime,
        actor_name: str,
        event: HistoryEvent,
    ) -> ResidentRecord:
        """Substitui `data` e `archived` se a versão atual for `expected_version`; versão + 1.
        Levanta `ResidentNotFound`, `VersionConflict`, `CpfTaken`, `RequestReplayed`."""
        ...

    # Anexos (metadados; o conteúdo fica no `FileStorage`)
    async def list_files(self, resident_id: str) -> list[FileRecord]: ...
    async def get_file(self, resident_id: str, file_id: str) -> FileRecord | None: ...
    async def add_file(
        self, file: FileRecord, *, max_per_category: int, replace: bool, event: HistoryEvent
    ) -> list[FileRecord]:
        """Grava o metadado. Com `replace` (foto de identificação) remove os outros da mesma
        categoria e os devolve (o serviço apaga os objetos depois). Sem `replace`, levanta
        `FileLimit` se a categoria já tem `max_per_category`. Levanta `ResidentNotFound`,
        `RequestReplayed`. A contagem roda sob trava do residente (sem corrida)."""
        ...

    async def remove_file(self, resident_id: str, file_id: str, event: HistoryEvent) -> FileRecord:
        """Apaga o metadado e devolve o registro removido. Levanta `FileNotFound`."""
        ...

    # Visibilidade por perfil (gestor sempre vê tudo; não há linha para ele)
    async def get_hidden(self) -> dict[Role, frozenset[str]]: ...
    async def set_visibility(
        self, role: Role, item: str, visible: bool, event: HistoryEvent
    ) -> None: ...

    # Histórico (só de anexar)
    async def find_request(self, request_id: str) -> HistoryRecord | None: ...
    async def list_history(
        self, resident_id: str | None, *, before_id: int | None, limit: int
    ) -> list[HistoryRecord]:
        """Do mais recente ao mais antigo. `resident_id=None` lista só `visibility_changed`."""
        ...
