"""Casos de uso das associações de cuidado a residentes (011). Sem FastAPI nem psycopg.

Regras em .sdd/specs/011-associacao-cuidados/logic/assignments.md; formato em
contracts/assignments-api.md. Ordem em toda escrita: permissão (ANTES de olhar o corpo; a rota só
lê o JSON depois de `writer`) → módulo de residentes → `requestId` → reenvio → residente (existe e
não arquivado) → associação → validação → regra da ação → store (evento na mesma transação).
"""

import uuid
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import replace
from datetime import datetime
from typing import Any, Protocol

from app.care.assignment_models import AssignmentRecord, AssignmentState, NewAssignment
from app.care.assignment_store import (
    AlreadyAssigned,
    AssignmentConflict,
    AssignmentNotFound,
    AssignmentStore,
)
from app.care.models import CareEvent, CareEventType, TemplateRecord
from app.care.schedule import (
    ScheduleError,
    local_now,
    next_occurrences,
    parse_assignment_input,
    parse_resume_on,
    schedule_json,
    status,
    summary,
)
from app.care.service import Actor, CareError
from app.care.store import CareStore, RequestReplayed
from app.residents.models import ResidentRecord
from app.residents.store import ResidentsStore

ResidentsSource = Callable[[], ResidentsStore | None]


class TaskHooks(Protocol):
    """Ganchos da Rotina (012, D-004): gerar antes, reconciliar depois de cada mudança."""

    async def ensure(self, now: datetime) -> None: ...

    async def reconcile_assignment(
        self, assignment_id: str, record: AssignmentRecord | None, now: datetime
    ) -> None: ...


def _uuid(raw: Any) -> str | None:
    try:
        return str(uuid.UUID(raw))
    except ValueError, TypeError, AttributeError:
        return None


def _request_id(body: Mapping[str, Any]) -> str:
    rid = _uuid(body.get("requestId"))
    if rid is None:
        raise CareError("invalid-field", field="requestId", reason="invalid")
    return rid


def _version(body: Mapping[str, Any]) -> int:
    value = body.get("version")
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise CareError("invalid-field", field="version", reason="invalid")
    return value


def _invalid(error: ScheduleError) -> CareError:
    return CareError("invalid-field", field=error.field, reason=error.reason)


class AssignmentService:
    def __init__(
        self,
        store: AssignmentStore,
        care: CareStore,
        *,
        residents: ResidentsSource,
        ready: Callable[[], Awaitable[None]],
        clock: Callable[[], datetime],
        tasks: TaskHooks | None = None,
    ) -> None:
        self.store = store
        self._tasks = tasks
        self.care = care
        self._residents = residents
        self._ready = ready  # modelos prontos gravados antes da primeira leitura (010)
        self.clock = clock

    # Apoio ----------------------------------------------------------------------------------
    def writer(self, actor: Actor) -> None:
        """Permissão de escrita; a rota chama ANTES de ler o corpo (D-007)."""
        if not actor.can_edit:
            raise CareError("forbidden")

    async def _before(self, now: datetime) -> None:
        """Rotina: gera os dias pendentes com o estado ANTIGO antes de gravar (D-004, R-003)."""
        if self._tasks is not None:
            await self._tasks.ensure(now)

    async def _after(self, assignment_id: str, record: AssignmentRecord | None, now) -> None:
        """Rotina: ajusta as pendentes futuras ao estado novo (FR-027)."""
        if self._tasks is not None:
            await self._tasks.reconcile_assignment(assignment_id, record, now)

    def _residents_store(self) -> ResidentsStore:
        store = self._residents()
        if store is None:
            raise CareError("residents-unavailable")
        return store

    async def _resident(self, resident_id: str, *, writing: bool) -> ResidentRecord:
        store = self._residents_store()
        canonical = _uuid(resident_id)
        record = await store.get_resident(canonical) if canonical else None
        if record is None:
            raise CareError("not-found")
        if writing and record.archived:
            raise CareError("resident-archived")
        return record

    async def _assignment(self, assignment_id: str | None) -> AssignmentRecord:
        canonical = _uuid(assignment_id)
        record = await self.store.get(canonical) if canonical else None
        if record is None:
            raise CareError("not-found")
        return record

    async def _templates(self) -> dict[str, TemplateRecord]:
        await self._ready()
        return {t.id: t for t in await self.care.list_templates()}

    def _view(
        self, record: AssignmentRecord, templates: Mapping[str, TemplateRecord], now: datetime
    ) -> dict[str, Any]:
        state = record.state
        template = templates.get(record.template_id)
        return {
            "id": record.id,
            "residentId": record.resident_id,
            "template": {
                "id": record.template_id,
                "name": template.definition.name if template else "",
                "version": state.template_version,
                "latestVersion": template.version if template else state.template_version,
                "active": template.active if template else False,
            },
            "startsOn": state.starts_on.isoformat(),
            "endsOn": None if state.ends_on is None else state.ends_on.isoformat(),
            "notes": state.notes,
            "pausedOn": None if state.paused_on is None else state.paused_on.isoformat(),
            "resumeOn": None if state.resume_on is None else state.resume_on.isoformat(),
            "ended": state.ended_at is not None,
            "status": status(state, local_now(now).date()),
            "schedules": [schedule_json(s) for s in state.schedules],
            "summary": summary(state.schedules),
            "next": next_occurrences(state, now),
            "version": record.version,
            "updatedAt": record.updated_at.isoformat(),
            "updatedBy": record.updated_by_name,
        }

    async def _one(self, record: AssignmentRecord) -> dict[str, Any]:
        return {"assignment": self._view(record, await self._templates(), self.clock())}

    def _event(
        self,
        type_: CareEventType,
        actor: Actor,
        at: datetime,
        record: AssignmentRecord | None,
        *,
        resident_id: str,
        template: TemplateRecord | None,
        template_id: str,
        version: int,
        request_id: str,
    ) -> CareEvent:
        return CareEvent(
            type=type_,
            at=at,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=template_id,
            template_name=template.definition.name if template else "",
            version=version,
            request_id=request_id,
            resident_id=resident_id,
            assignment_id=None if record is None else record.id,
        )

    async def _replay(self, request_id: str) -> dict[str, Any] | None:
        """Envio já aplicado: o estado atual, sem gravar nada (FR-025)."""
        done = await self.care.find_request(request_id)
        if done is None:
            return None
        return await self._one(await self._assignment(done.event.assignment_id))

    # Leitura --------------------------------------------------------------------------------
    async def list_for_resident(self, actor: Actor, resident_id: str) -> dict[str, Any]:
        resident = await self._resident(resident_id, writing=False)
        records = await self.store.list_for_resident(resident.id)
        templates, now = await self._templates(), self.clock()
        return {
            "assignments": [self._view(r, templates, now) for r in records],
            "permissions": {"canEdit": actor.can_edit},
        }

    async def get(self, actor: Actor, assignment_id: str) -> dict[str, Any]:
        self._residents_store()
        return await self._one(await self._assignment(assignment_id))

    # Escrita --------------------------------------------------------------------------------
    async def create(
        self, actor: Actor, resident_id: str, body: Mapping[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        self.writer(actor)
        self._residents_store()
        rid = _request_id(body)
        replayed = await self._replay(rid)
        if replayed is not None:
            return replayed, False
        resident = await self._resident(resident_id, writing=True)
        template_id = _uuid(body.get("templateId"))
        if template_id is None:
            raise CareError("invalid-field", field="templateId", reason="invalid")
        now = self.clock()
        try:
            parsed = parse_assignment_input(body, today=local_now(now).date())
        except ScheduleError as error:
            raise _invalid(error) from None
        templates = await self._templates()
        template = templates.get(template_id)
        if template is None:
            raise CareError("not-found")
        if not template.active:
            raise CareError("template-unavailable")
        state = AssignmentState(
            template_version=template.version,
            starts_on=parsed.starts_on,
            ends_on=parsed.ends_on,
            ended_at=None,
            notes=parsed.notes,
            paused_on=None,
            resume_on=None,
            schedules=parsed.schedules,
        )
        event = self._event(
            "assignment_created",
            actor,
            now,
            None,
            resident_id=resident.id,
            template=template,
            template_id=template.id,
            version=template.version,
            request_id=rid,
        )
        await self._before(now)
        try:
            record = await self.store.create(
                NewAssignment(resident.id, template.id, state, now, actor.name), event
            )
        except RequestReplayed as replay:
            found = await self._assignment(replay.record.event.assignment_id)
            return await self._one(found), False
        except AlreadyAssigned:
            raise CareError("already-assigned") from None
        await self._after(record.id, record, now)
        return {"assignment": self._view(record, templates, now)}, True

    async def _change(
        self,
        actor: Actor,
        assignment_id: str,
        body: Mapping[str, Any],
        type_: CareEventType,
        rule: Callable[[AssignmentRecord, datetime, TemplateRecord | None], AssignmentState],
    ) -> dict[str, Any]:
        """Esqueleto de toda alteração: a `rule` devolve o novo estado (igual = nada a gravar)."""
        self.writer(actor)
        self._residents_store()
        rid = _request_id(body)
        replayed = await self._replay(rid)
        if replayed is not None:
            return replayed
        version = _version(body)
        current = await self._assignment(assignment_id)
        await self._resident(current.resident_id, writing=True)
        if current.version != version:
            raise CareError("assignment-changed", version=current.version)
        now = self.clock()
        templates = await self._templates()
        template = templates.get(current.template_id)
        try:
            state = rule(current, now, template)
        except ScheduleError as error:
            raise _invalid(error) from None
        if state == current.state:  # ação sem efeito: nada gravado, nenhum evento
            return {"assignment": self._view(current, templates, now)}
        event = self._event(
            type_,
            actor,
            now,
            current,
            resident_id=current.resident_id,
            template=template,
            template_id=current.template_id,
            version=state.template_version,
            request_id=rid,
        )
        await self._before(now)
        try:
            record = await self.store.save(
                current.id,
                expected_version=version,
                state=state,
                at=now,
                actor_name=actor.name,
                event=event,
            )
        except RequestReplayed as replay:
            return await self._one(await self._assignment(replay.record.event.assignment_id))
        except AssignmentConflict as conflict:
            raise CareError("assignment-changed", version=conflict.current.version) from None
        except AssignmentNotFound:
            raise CareError("not-found") from None
        await self._after(record.id, record, now)
        return {"assignment": self._view(record, templates, now)}

    async def update(
        self, actor: Actor, assignment_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        """Vigência, observações e agendamentos; pausa, encerramento e versão ficam (FR-018)."""

        def rule(current: AssignmentRecord, now: datetime, _t) -> AssignmentState:
            parsed = parse_assignment_input(body, today=local_now(now).date())
            return replace(
                current.state,
                starts_on=parsed.starts_on,
                ends_on=parsed.ends_on,
                notes=parsed.notes,
                schedules=parsed.schedules,
            )

        return await self._change(actor, assignment_id, body, "assignment_updated", rule)

    async def pause(self, actor: Actor, assignment_id: str, body: Mapping[str, Any]):
        def rule(current: AssignmentRecord, now: datetime, _t) -> AssignmentState:
            today = local_now(now).date()
            resume_on = parse_resume_on(body.get("resumeOn"), today=today)
            paused_on = current.state.paused_on
            if paused_on is None or status(current.state, today) != "paused":
                paused_on = today
            return replace(current.state, paused_on=paused_on, resume_on=resume_on)

        return await self._change(actor, assignment_id, body, "assignment_paused", rule)

    async def resume(self, actor: Actor, assignment_id: str, body: Mapping[str, Any]):
        def rule(current: AssignmentRecord, _now, _t) -> AssignmentState:
            return replace(current.state, paused_on=None, resume_on=None)

        return await self._change(actor, assignment_id, body, "assignment_resumed", rule)

    async def end(self, actor: Actor, assignment_id: str, body: Mapping[str, Any]):
        def rule(current: AssignmentRecord, now: datetime, _t) -> AssignmentState:
            if current.state.ended_at is not None:
                return current.state
            return replace(current.state, ended_at=now)

        return await self._change(actor, assignment_id, body, "assignment_ended", rule)

    async def reopen(self, actor: Actor, assignment_id: str, body: Mapping[str, Any]):
        def rule(current: AssignmentRecord, _now, _t) -> AssignmentState:
            return replace(current.state, ended_at=None)

        return await self._change(actor, assignment_id, body, "assignment_reopened", rule)

    async def update_version(self, actor: Actor, assignment_id: str, body: Mapping[str, Any]):
        """Passa para a versão atual do modelo; agendamentos e vigência intactos (FR-021)."""

        def rule(current: AssignmentRecord, _now, template) -> AssignmentState:
            latest = template.version if template else current.state.template_version
            return replace(current.state, template_version=latest)

        return await self._change(actor, assignment_id, body, "assignment_version_updated", rule)

    async def delete(
        self, actor: Actor, assignment_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        self.writer(actor)
        self._residents_store()
        rid = _request_id(body)
        if await self.care.find_request(rid) is not None:
            return {"deleted": True}  # reenvio, mesmo já excluída
        current = await self._assignment(assignment_id)
        await self._resident(current.resident_id, writing=True)
        templates = await self._templates()
        now = self.clock()
        event = self._event(
            "assignment_deleted",
            actor,
            now,
            current,
            resident_id=current.resident_id,
            template=templates.get(current.template_id),
            template_id=current.template_id,
            version=current.state.template_version,
            request_id=rid,
        )
        await self._before(now)
        try:
            await self.store.delete(current.id, event=event)
        except RequestReplayed:
            return {"deleted": True}
        except AssignmentNotFound:
            raise CareError("not-found") from None
        await self._after(current.id, None, now)
        return {"deleted": True}
