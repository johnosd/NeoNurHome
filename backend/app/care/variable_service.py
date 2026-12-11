"""Casos de uso do catálogo de variáveis (015). Sem FastAPI nem psycopg.

Regras em .sdd/specs/015-variaveis-cuidado/logic/variables.md; formato em
contracts/variables-api.md. Ordem em toda escrita: perfil (antes de ler o corpo) → `requestId` →
reenvio → variável → versão. Só o gestor altera (FR-005).
"""

import uuid
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import replace
from datetime import datetime
from typing import Any

from app.care.definitions import DefinitionError
from app.care.models import CareEvent, CareEventType
from app.care.service import Actor, CareError
from app.care.store import CareStore, RequestReplayed
from app.care.variable_models import FieldLink, NewVariable, VariableContent, VariableRecord
from app.care.variable_store import (
    VariableConflict,
    VariableInUse,
    VariableNameTaken,
    VariableNotFound,
    VariableStore,
)
from app.care.variables import change_summary, code_of, content_view, link_refusal, parse_variable


def _request_id(body: Mapping[str, Any]) -> str:
    try:
        return str(uuid.UUID(body.get("requestId")))
    except ValueError, TypeError, AttributeError:
        raise CareError("invalid-field", field="requestId", reason="invalid") from None


def _version(body: Mapping[str, Any]) -> int:
    value = body.get("version")
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise CareError("invalid-field", field="version", reason="invalid")
    return value


def _content(body: Mapping[str, Any]) -> VariableContent:
    try:
        return parse_variable(body.get("variable"))
    except DefinitionError as error:
        raise CareError("invalid-field", field=error.field, reason=error.reason) from None


def _template_id(raw: str) -> str:
    try:
        return str(uuid.UUID(raw))
    except ValueError, TypeError, AttributeError:
        raise CareError("not-found") from None


def variable_view(record: VariableRecord) -> dict[str, Any]:
    return {
        "code": record.code,
        **content_view(record.content),
        "active": record.active,
        "version": record.version,
        "builtIn": record.built_in,
        "used": record.used,
        "usedBy": record.used_by,
        "updatedAt": record.updated_at.isoformat(),
        "updatedBy": record.updated_by_name,
    }


class VariableService:
    def __init__(
        self,
        store: VariableStore,
        care: CareStore,
        *,
        ready: Callable[[], Awaitable[None]],
        clock: Callable[[], datetime],
    ) -> None:
        self.store = store
        self.care = care
        self._ready = ready
        self.clock = clock

    # Apoio ----------------------------------------------------------------------------------
    def reader(self, actor: Actor) -> None:
        if not actor.can_edit:  # quem monta formulários: gestor e enfermeiro
            raise CareError("forbidden")

    def writer(self, actor: Actor) -> None:
        if actor.role != "gestor":
            raise CareError("forbidden")

    async def _record(self, code: str | None) -> VariableRecord:
        record = await self.store.get_variable(code) if code else None
        if record is None:
            raise CareError("not-found")
        return record

    async def _replay(self, request_id: str) -> VariableRecord | None:
        done = await self.care.find_request(request_id)
        return None if done is None else await self._record(done.event.variable_code)

    def _event(
        self, type_: CareEventType, actor: Actor, at: datetime, request_id: str, name: str
    ) -> CareEvent:
        return CareEvent(
            type=type_,
            at=at,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=None,
            template_name=None,
            version=None,
            request_id=request_id,
            detail=name,  # fotografia do nome para os Logs
        )

    # Leitura --------------------------------------------------------------------------------
    async def list_variables(self, actor: Actor) -> dict[str, Any]:
        self.reader(actor)
        await self._ready()
        return {
            "variables": [variable_view(v) for v in await self.store.list_variables()],
            "permissions": {"canEdit": actor.role == "gestor"},
        }

    async def versions(self, actor: Actor, code: str) -> dict[str, Any]:
        self.writer(actor)  # o histórico é do gestor (FR-009)
        await self._ready()
        record = await self._record(code)
        return {
            "versions": [
                {
                    "number": v.number,
                    "at": v.at.isoformat(),
                    "actorName": v.actor_name,
                    "summary": dict(v.summary),
                    "active": v.active,
                    "variable": content_view(v.content),
                }
                for v in await self.store.versions(record.code)
            ]
        }

    # Escrita --------------------------------------------------------------------------------
    async def create(self, actor: Actor, body: Mapping[str, Any]) -> tuple[dict[str, Any], bool]:
        """(corpo da resposta, criada agora). Reenvio: a mesma variável, sem duplicar."""
        self.writer(actor)
        await self._ready()
        request_id = _request_id(body)
        replayed = await self._replay(request_id)
        if replayed is not None:
            return {"variable": variable_view(replayed)}, False
        content = _content(body)
        at = self.clock()
        try:
            record = await self.store.create(
                NewVariable(code_of(content.name), content, False, at, actor.name),
                self._event("variable_created", actor, at, request_id, content.name),
            )
        except RequestReplayed as replay:
            again = await self._record(replay.record.event.variable_code)
            return {"variable": variable_view(again)}, False
        except VariableNameTaken:
            raise CareError("name-taken") from None
        return {"variable": variable_view(record)}, True

    async def save(self, actor: Actor, code: str, body: Mapping[str, Any]) -> dict[str, Any]:
        self.writer(actor)
        await self._ready()
        request_id = _request_id(body)
        replayed = await self._replay(request_id)
        if replayed is not None:
            return {"variable": variable_view(replayed), "changed": True}
        version = _version(body)
        current = await self._record(code)
        content = _content(body)
        if current.version != version:
            raise CareError("variable-changed", version=current.version)
        if content == current.content:
            return {"variable": variable_view(current), "changed": False}
        at = self.clock()
        try:
            record = await self.store.save(
                current.code,
                expected_version=version,
                content=content,
                summary=change_summary(current.content, content),
                at=at,
                actor_name=actor.name,
                event=self._event("variable_updated", actor, at, request_id, content.name),
            )
        except RequestReplayed as replay:
            record = await self._record(replay.record.event.variable_code)
        except VariableConflict as conflict:
            raise CareError("variable-changed", version=conflict.current.version) from None
        except VariableInUse as used:
            raise CareError("variable-in-use", field=used.field) from None
        except VariableNameTaken:
            raise CareError("name-taken") from None
        except VariableNotFound:
            raise CareError("not-found") from None
        return {"variable": variable_view(record), "changed": True}

    async def link(
        self, actor: Actor, raw_template: str, key: str, body: Mapping[str, Any]
    ) -> None:
        """Liga um campo livre à variável em todas as versões do modelo (§5). Não cria versão."""
        self.writer(actor)
        await self._ready()
        request_id = _request_id(body)
        if await self.care.find_request(request_id) is not None:
            return  # reenvio: o estado atual do modelo já responde
        template = await self.care.get_template(_template_id(raw_template))
        if template is None:
            raise CareError("not-found")
        versions = [v.definition for v in await self.care.list_versions(template.id)]
        if not any(f.key == key for d in versions for f in d.fields):
            raise CareError("not-found")
        code = body.get("variable")
        variable = await self._record(code if isinstance(code, str) else None)
        reason = link_refusal(
            versions,
            template.id,
            key,
            variable,
            await self.store.links(),
            unit_confirmed=body.get("unitConfirmed") is True,
        )
        if reason is not None:
            raise CareError("link-refused", reason=reason)
        at = self.clock()
        event = self._event("variable_linked", actor, at, request_id, variable.content.name)
        event = replace(
            event,
            template_id=template.id,
            template_name=template.definition.name,
            version=template.version,
        )
        try:
            await self.store.link(
                FieldLink(template.id, key, variable.code, at, actor.id, actor.name), event
            )
        except RequestReplayed:
            return

    async def set_active(
        self, actor: Actor, code: str, body: Mapping[str, Any], active: bool
    ) -> dict[str, Any]:
        self.writer(actor)
        await self._ready()
        request_id = _request_id(body)
        replayed = await self._replay(request_id)
        if replayed is not None:
            return {"variable": variable_view(replayed)}
        version = _version(body)
        current = await self._record(code)
        at = self.clock()
        type_: CareEventType = "variable_activated" if active else "variable_deactivated"
        try:
            record = await self.store.set_active(
                current.code,
                expected_version=version,
                active=active,
                at=at,
                actor_name=actor.name,
                event=self._event(type_, actor, at, request_id, current.content.name),
            )
        except RequestReplayed as replay:
            record = await self._record(replay.record.event.variable_code)
        except VariableConflict as conflict:
            raise CareError("variable-changed", version=conflict.current.version) from None
        except VariableNotFound:
            raise CareError("not-found") from None
        return {"variable": variable_view(record)}
