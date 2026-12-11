"""Casos de uso do catálogo de cuidados (010). Sem FastAPI nem psycopg.

Regras em .sdd/specs/010-catalogo-cuidados/logic/catalog.md; formato em contracts/care-api.md.
Ordem em toda escrita: permissão (antes de olhar o corpo) → `requestId` → reenvio → modelo →
definição → versão. Os modelos prontos entram uma vez, antes da primeira operação (`_ready`).
"""

import asyncio
import uuid
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Any

from app.access.models import Account, Role
from app.care.definitions import (
    DefinitionError,
    definition_view,
    parse_definition,
    same_content,
    summarize,
)
from app.care.models import (
    SYSTEM_ACTOR,
    CareEvent,
    CareEventType,
    Definition,
    NewTemplate,
    TemplateRecord,
)
from app.care.seed import seed_definitions
from app.care.store import (
    CareStore,
    NameTaken,
    RequestReplayed,
    TemplateInUse,
    TemplateNotFound,
    VersionConflict,
)
from app.care.variable_seed import seed_catalog
from app.care.variable_store import VariableStore
from app.care.variables import Catalog, stored

EDITORS: frozenset[Role] = frozenset({"gestor", "enfermeiro"})  # spec FR-004


class CareError(Exception):
    """Erro de regra com código estável da API (contracts/care-api.md)."""

    def __init__(self, code: str, **extra: Any) -> None:
        super().__init__(code)
        self.code = code
        self.extra = extra


@dataclass(frozen=True, slots=True)
class Actor:
    id: str
    name: str
    role: Role

    @classmethod
    def of(cls, account: Account) -> Actor:
        return cls(account.id, account.full_name, account.role)

    @property
    def can_edit(self) -> bool:
        return self.role in EDITORS


def _request_id(raw: str) -> str:
    try:
        return str(uuid.UUID(raw))
    except ValueError, TypeError, AttributeError:
        raise CareError("invalid-field", field="requestId", reason="invalid") from None


def _template_id(raw: str) -> str:
    try:
        return str(uuid.UUID(raw))
    except ValueError, TypeError, AttributeError:
        raise CareError("not-found") from None


def _parse(
    raw: Mapping[str, Any], catalog: Catalog | None = None, current: Definition | None = None
) -> Definition:
    try:
        return parse_definition(raw) if catalog is None else catalog.bind(raw, current)
    except DefinitionError as error:
        raise CareError("invalid-field", field=error.field, reason=error.reason) from None


def _resolved(record: TemplateRecord, catalog: Catalog | None) -> TemplateRecord:
    """015: nome, unidade, faixa e alternativas da variável atual (D-002)."""
    if catalog is None:
        return record
    return replace(record, definition=catalog.resolve(record.definition, record.id))


def _linked(record: TemplateRecord, catalog: Catalog | None) -> Mapping[str, str]:
    return catalog.linked_from(record.definition, record.id) if catalog is not None else {}


class CareService:
    def __init__(
        self,
        store: CareStore,
        *,
        clock: Callable[[], datetime],
        usage: Callable[[], Awaitable[Mapping[str, int]]] | None = None,
        variables: VariableStore | None = None,
    ) -> None:
        self.store = store
        self.clock = clock
        self.usage = usage  # 011: quantas associações usam cada modelo
        self.variables = variables  # 015; None = só campos livres, como na 010 (D-009)
        self._seeded = False
        self._seed_lock = asyncio.Lock()

    # Apoio ----------------------------------------------------------------------------------
    async def _ready(self) -> None:
        """Grava os modelos prontos uma vez por processo; o store garante uma vez por banco."""
        if self._seeded:
            return
        async with self._seed_lock:
            if self._seeded:
                return
            at = self.clock()
            await self.store.seed(
                [NewTemplate(d, True, at, SYSTEM_ACTOR) for d in seed_definitions()]
            )
            if self.variables is not None:
                await seed_catalog(self.variables, self.store, at)
            self._seeded = True

    async def ready(self) -> None:
        """Modelos prontos gravados (para quem lê o catálogo de fora, como as associações)."""
        await self._ready()

    async def _usage(self) -> Mapping[str, int]:
        return await self.usage() if self.usage is not None else {}

    async def _catalog(self) -> Catalog | None:
        return await Catalog.load(self.variables) if self.variables is not None else None

    async def _shown(self, record: TemplateRecord, actor: Actor) -> dict[str, Any]:
        used_by = (await self._usage()).get(record.id, 0)
        catalog = await self._catalog()
        return self._view(_resolved(record, catalog), actor, used_by, _linked(record, catalog))

    def _view(
        self,
        record: TemplateRecord,
        actor: Actor,
        used_by: int = 0,
        linked: Mapping[str, str] | None = None,
    ) -> dict[str, Any]:
        used = record.used or used_by > 0
        view = definition_view(record.definition)
        if linked:  # 015: "linkedFrom" só no campo cuja variável veio de vínculo
            view["fields"] = [
                {**field, "linkedFrom": linked[field["key"]]} if field["key"] in linked else field
                for field in view["fields"]
            ]
        return {
            "id": record.id,
            **view,
            "active": record.active,
            "version": record.version,
            "builtIn": record.built_in,
            "used": used,
            "usedBy": used_by,  # 011: associações não excluídas (FR-022)
            "canDelete": actor.can_edit and not used,
            "updatedAt": record.updated_at.isoformat(),
            "updatedBy": record.updated_by_name,
        }

    def _writer(self, actor: Actor) -> None:
        if not actor.can_edit:
            raise CareError("forbidden")

    async def _record(self, template_id: str | None) -> TemplateRecord:
        record = await self.store.get_template(template_id) if template_id else None
        if record is None:
            raise CareError("not-found")
        return record

    def _event(
        self,
        type_: CareEventType,
        actor: Actor,
        at: datetime,
        *,
        template_id: str | None,
        name: str,
        version: int | None,
        request_id: str,
    ) -> CareEvent:
        return CareEvent(
            type=type_,
            at=at,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=template_id,
            template_name=name,
            version=version,
            request_id=request_id,
        )

    # Leitura --------------------------------------------------------------------------------
    async def list_templates(self, actor: Actor) -> dict[str, Any]:
        await self._ready()
        records = await self.store.list_templates()
        usage = await self._usage()
        catalog = await self._catalog()
        return {
            "templates": [
                self._view(_resolved(r, catalog), actor, usage.get(r.id, 0), _linked(r, catalog))
                for r in records
            ],
            "permissions": {"canEdit": actor.can_edit},
        }

    async def get_template(self, actor: Actor, template_id: str) -> dict[str, Any]:
        await self._ready()
        return {"template": await self._shown(await self._record(_template_id(template_id)), actor)}

    async def versions(self, actor: Actor, template_id: str) -> dict[str, Any]:
        await self._ready()
        record = await self._record(_template_id(template_id))
        found = await self.store.list_versions(record.id)
        return {
            "versions": [
                {
                    "number": v.number,
                    "at": v.at.isoformat(),
                    "actorName": v.actor_name,
                    "summary": dict(v.summary),
                }
                for v in found
            ]
        }

    async def version(self, actor: Actor, template_id: str, number: int) -> dict[str, Any]:
        await self._ready()
        record = await self._record(_template_id(template_id))
        found = await self.store.get_version(record.id, number)
        if found is None:
            raise CareError("not-found")
        return {
            "version": {
                "number": found.number,
                "at": found.at.isoformat(),
                "actorName": found.actor_name,
                "summary": dict(found.summary),
                "definition": definition_view(found.definition),
            }
        }

    # Escrita --------------------------------------------------------------------------------
    async def create(
        self, actor: Actor, request_id: str, definition: Mapping[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        await self._ready()
        self._writer(actor)
        rid = _request_id(request_id)
        done = await self.store.find_request(rid)
        if done is not None:  # duplo toque: o mesmo modelo, sem duplicar (FR-028)
            return await self._shown(await self._record(done.event.template_id), actor), False
        parsed = _parse(definition, await self._catalog())
        at = self.clock()
        event = self._event(
            "template_created",
            actor,
            at,
            template_id=None,
            name=parsed.name,
            version=None,
            request_id=rid,
        )
        try:
            record = await self.store.create_template(
                NewTemplate(parsed, False, at, actor.name), event
            )
        except RequestReplayed as replay:
            return await self._shown(
                await self._record(replay.record.event.template_id), actor
            ), False
        except NameTaken:
            raise CareError("name-taken") from None
        return await self._shown(record, actor), True

    async def update(
        self,
        actor: Actor,
        template_id: str,
        request_id: str,
        version: int,
        definition: Mapping[str, Any],
    ) -> dict[str, Any]:
        await self._ready()
        self._writer(actor)
        rid = _request_id(request_id)
        done = await self.store.find_request(rid)
        if done is not None:  # reenvio depois do sucesso: estado atual, nunca conflito
            record = await self._record(done.event.template_id)
            return {"template": await self._shown(record, actor), "changed": True}
        current = await self._record(_template_id(template_id))
        catalog = await self._catalog()
        shown = _resolved(current, catalog).definition  # 015: mudar a variável não é mudar o modelo
        parsed = _parse(definition, catalog, shown)
        if current.version != version:
            raise CareError("template-changed", version=current.version)
        if same_content(shown, parsed):
            return {"template": await self._shown(current, actor), "changed": False}
        at = self.clock()
        event = self._event(
            "template_updated",
            actor,
            at,
            template_id=current.id,
            name=parsed.name,
            version=None,
            request_id=rid,
        )
        try:
            record = await self.store.save_version(
                current.id,
                expected_version=version,
                definition=stored(parsed, current.definition),
                summary=summarize(shown, parsed),
                at=at,
                actor_name=actor.name,
                event=event,
            )
        except RequestReplayed as replay:
            record = await self._record(replay.record.event.template_id)
        except VersionConflict as conflict:
            raise CareError("template-changed", version=conflict.current.version) from None
        except NameTaken:
            raise CareError("name-taken") from None
        except TemplateNotFound:
            raise CareError("not-found") from None
        return {"template": await self._shown(record, actor), "changed": True}

    async def set_active(
        self, actor: Actor, template_id: str, request_id: str, active: bool
    ) -> dict[str, Any]:
        await self._ready()
        self._writer(actor)
        rid = _request_id(request_id)
        done = await self.store.find_request(rid)
        if done is not None:
            return {
                "template": await self._shown(await self._record(done.event.template_id), actor)
            }
        current = await self._record(_template_id(template_id))
        event = self._event(
            "template_activated" if active else "template_deactivated",
            actor,
            self.clock(),
            template_id=current.id,
            name=current.definition.name,
            version=current.version,
            request_id=rid,
        )
        try:
            record = await self.store.set_active(
                current.id, active=active, at=event.at, actor_name=actor.name, event=event
            )
        except RequestReplayed as replay:
            record = await self._record(replay.record.event.template_id)
        except TemplateNotFound:
            raise CareError("not-found") from None
        return {"template": await self._shown(record, actor)}

    async def delete(self, actor: Actor, template_id: str, request_id: str) -> dict[str, Any]:
        await self._ready()
        self._writer(actor)
        rid = _request_id(request_id)
        if await self.store.find_request(rid) is not None:
            return {"deleted": True}  # reenvio, mesmo com o modelo já excluído
        current = await self._record(_template_id(template_id))
        event = self._event(
            "template_deleted",
            actor,
            self.clock(),
            template_id=current.id,
            name=current.definition.name,
            version=current.version,
            request_id=rid,
        )
        try:
            await self.store.delete_template(current.id, event=event)
        except RequestReplayed:
            return {"deleted": True}
        except TemplateInUse:
            raise CareError("template-in-use") from None
        except TemplateNotFound:
            raise CareError("not-found") from None
        return {"deleted": True}
