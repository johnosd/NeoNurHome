"""Contrato de persistência do catálogo de cuidados (010).

ATENÇÃO: este Protocol é CONGELADO pelo fake travado `tests/contracts/care_fakes_010.py`.
`PostgresCareStore` deve implementá-lo exatamente; não mude assinaturas. Semântica (transação
única, versão, nome único, exclusão lógica, idempotência, modelos prontos uma vez) em
.sdd/specs/010-catalogo-cuidados/logic/catalog.md.

Todo método que muda estado recebe o `CareEvent` e o grava NA MESMA transação (Constitution V).
Se `event.request_id` já existe em algum evento, o método levanta `RequestReplayed` ANTES de
qualquer outra checagem e não muda nada.
"""

from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any, Protocol

from app.care.models import (
    CareEvent,
    CareEventRecord,
    Definition,
    NewTemplate,
    TemplateRecord,
    VersionRecord,
)


class TemplateNotFound(Exception):
    """Não existe, ou foi excluído."""


class NameTaken(Exception):
    """Outro modelo não excluído (ativo ou não) já usa o mesmo `name_key` (FR-010)."""

    def __init__(self, existing_id: str) -> None:
        super().__init__("name-taken")
        self.existing_id = existing_id


class VersionConflict(Exception):
    """O modelo mudou desde a versão informada (FR-028)."""

    def __init__(self, current: TemplateRecord) -> None:
        super().__init__("template-changed")
        self.current = current


class TemplateInUse(Exception):
    """Modelo já usado não pode ser excluído, só desativado (FR-030)."""


class RequestReplayed(Exception):
    """O `request_id` já foi aplicado; nada mudou (FR-028)."""

    def __init__(self, record: CareEventRecord) -> None:
        super().__init__("request-replayed")
        self.record = record


class CareStore(Protocol):
    async def ping(self) -> None: ...

    async def seed(self, templates: Sequence[NewTemplate]) -> bool:
        """Grava os modelos prontos UMA vez por banco, cada um como versão 1 com um evento
        `template_created` (ator None, nome `NewTemplate.actor_name`). Devolve True se gravou
        agora; depois disso, nunca mais grava, mesmo que modelos tenham sido editados ou
        excluídos (FR-033). Chamadas simultâneas gravam uma só vez."""
        ...

    async def list_templates(self) -> list[TemplateRecord]:
        """Todos os não excluídos (ativos e inativos), por `name_key` e depois `id`."""
        ...

    async def get_template(self, template_id: str) -> TemplateRecord | None:
        """None se não existe ou foi excluído."""
        ...

    async def create_template(self, new: NewTemplate, event: CareEvent) -> TemplateRecord:
        """Versão 1 (com o `VersionRecord` número 1, resumo `{"created": True}`). Levanta
        `RequestReplayed`, `NameTaken`. O store preenche `event.template_id` e `event.version`."""
        ...

    async def save_version(
        self,
        template_id: str,
        *,
        expected_version: int,
        definition: Definition,
        summary: Mapping[str, Any],
        at: datetime,
        actor_name: str,
        event: CareEvent,
    ) -> TemplateRecord:
        """Grava a versão `expected_version + 1` se a atual for `expected_version`. Levanta
        `RequestReplayed`, `TemplateNotFound`, `VersionConflict`, `NameTaken`. O store preenche
        `event.version` com a nova versão."""
        ...

    async def set_active(
        self, template_id: str, *, active: bool, at: datetime, actor_name: str, event: CareEvent
    ) -> TemplateRecord:
        """Muda só a situação, sem nova versão (FR-029). Se já está na situação pedida, não grava
        nada (nem evento) e devolve o registro. Levanta `RequestReplayed`, `TemplateNotFound`."""
        ...

    async def delete_template(self, template_id: str, *, event: CareEvent) -> None:
        """Exclusão lógica: some de `list_templates`/`get_template`, libera o nome, preserva
        versões e eventos. Levanta `RequestReplayed`, `TemplateNotFound`, `TemplateInUse`."""
        ...

    async def list_versions(self, template_id: str) -> list[VersionRecord]:
        """Da mais recente à mais antiga. Vazio se o modelo não existe ou foi excluído."""
        ...

    async def get_version(self, template_id: str, number: int) -> VersionRecord | None: ...

    async def find_request(self, request_id: str) -> CareEventRecord | None: ...
