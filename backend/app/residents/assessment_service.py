"""Casos de uso da avaliação de enfermagem (020, US3), sem FastAPI e sem psycopg.

Ordem das escritas: permissão (na rota, antes de ler o corpo) → `requestId` → reenvio → residente
→ validação. O tipo (Admissão/Reavaliação) e a anterior são calculados a cada leitura.
"""

import uuid
from collections.abc import Callable
from datetime import datetime
from typing import Any

from app.access.registrations import RegistrationStore
from app.residents.assessments import (
    HOUSE_TZ,
    ITEM,
    AssessmentConflict,
    AssessmentNotFound,
    AssessmentRecord,
    AssessmentStore,
    AssessmentVersion,
    InvalidAssessment,
    NewAssessment,
    parse_assessment,
)
from app.residents.models import HistoryEvent, ResidentRecord
from app.residents.service import Actor, ResidentsError, ResidentsService
from app.residents.store import RequestReplayed
from app.residents.visibility import hidden_for


def _uuid(value: Any, field: str) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except ValueError, TypeError:
        raise ResidentsError("invalid-field", field=field) from None


def _invalid(error: InvalidAssessment) -> ResidentsError:
    return ResidentsError("invalid-field", field=error.field, reason=error.reason)


def _by(name: str, registration: str | None) -> dict[str, str]:
    return {"name": name} | ({"registration": registration} if registration else {})


# Motivo opcional da correção: fica dentro da versão (só de anexar) e sai de `data` nas respostas;
# `parse_assessment` recusa chave desconhecida, então o cliente não o injeta por `data`.
REASON = "correctionReason"
REASON_MAX = 200


def _clean(data: Any) -> dict[str, Any]:
    return {key: value for key, value in data.items() if key != REASON}


def _order(record: AssessmentRecord) -> tuple[Any, ...]:
    return (record.current.assessed_on, record.created_at, record.id)


class AssessmentService:
    def __init__(
        self,
        store: AssessmentStore,
        residents: ResidentsService,
        *,
        clock: Callable[[], datetime],
        registrations: RegistrationStore | None,
    ) -> None:
        self.store = store
        self._residents = residents
        self._clock = clock
        self._registrations = registrations

    # Apoio ----------------------------------------------------------------------------------
    async def _visible(self, actor: Actor) -> None:
        hidden = hidden_for(actor.role, await self._residents.store.get_hidden())
        if ITEM in hidden:
            raise ResidentsError("field-hidden", field=ITEM)

    async def _resident(self, resident_id: str) -> ResidentRecord:
        return await self._residents._resident(resident_id)

    async def _sorted(self, resident_id: str) -> list[AssessmentRecord]:
        """Da mais recente para a mais antiga; a última é a Admissão."""
        found = await self.store.list_for_resident(resident_id)
        return sorted(found, key=_order, reverse=True)

    async def _one(self, resident_id: str, assessment_id: str) -> AssessmentRecord:
        try:
            canonical = str(uuid.UUID(assessment_id))
        except ValueError:
            raise ResidentsError("not-found") from None
        record = await self.store.get(canonical)
        if record is None or record.resident_id != resident_id:
            raise ResidentsError("not-found")
        return record

    async def _label(self, actor: Actor) -> str | None:
        if self._registrations is None:
            return None
        found = (await self._registrations.current([actor.id])).get(actor.id)
        return None if found is None else found.label()

    def _summary(
        self,
        record: AssessmentRecord,
        versions: list[AssessmentVersion],
        admission_id: str,
    ) -> dict[str, Any]:
        first, current = versions[0], versions[-1]
        return {
            "id": record.id,
            "kind": "admission" if record.id == admission_id else "reassessment",
            "assessedOn": current.assessed_on.isoformat(),
            "version": current.version,
            "by": _by(first.actor_name, first.actor_registration),
            "at": first.recorded_at.isoformat(),
            "updatedAt": current.recorded_at.isoformat(),
            "updatedBy": _by(current.actor_name, current.actor_registration),
        }

    async def _detail(self, actor: Actor, record: AssessmentRecord) -> dict[str, Any]:
        ordered = await self._sorted(record.resident_id)
        index = next(i for i, found in enumerate(ordered) if found.id == record.id)
        older = ordered[index + 1] if index + 1 < len(ordered) else None
        versions = await self.store.versions(record.id)
        return {
            **self._summary(record, versions, ordered[-1].id),
            "data": _clean(record.current.data),
            "versions": [
                {
                    "version": v.version,
                    "data": _clean(v.data),
                    "assessedOn": v.assessed_on.isoformat(),
                    **({"reason": v.data[REASON]} if v.data.get(REASON) else {}),
                    "at": v.recorded_at.isoformat(),
                    "by": _by(v.actor_name, v.actor_registration),
                }
                for v in versions
            ],
            "previous": None
            if older is None
            else {
                "id": older.id,
                "assessedOn": older.current.assessed_on.isoformat(),
                "data": _clean(older.current.data),
            },
            "permissions": {"canCorrect": actor.can_edit},
        }

    # Leitura --------------------------------------------------------------------------------
    async def list(self, actor: Actor, resident_id: str) -> dict[str, Any]:
        await self._visible(actor)
        resident = await self._resident(resident_id)
        ordered = await self._sorted(resident.id)
        items = [
            {
                **self._summary(record, await self.store.versions(record.id), ordered[-1].id),
                "data": _clean(record.current.data),  # a tela conta o que mudou e compara
            }
            for record in ordered
        ]
        author = {"author": _by(actor.name, await self._label(actor))} if actor.can_edit else {}
        return {
            "assessments": items,
            "permissions": {"canCreate": actor.can_edit and not resident.archived},
            **author,
        }

    async def get(self, actor: Actor, resident_id: str, assessment_id: str) -> dict[str, Any]:
        await self._visible(actor)
        resident = await self._resident(resident_id)
        return await self._detail(actor, await self._one(resident.id, assessment_id))

    # Escrita --------------------------------------------------------------------------------
    def _event(
        self, actor: Actor, kind, resident_id: str, request_id: str, before, after
    ) -> HistoryEvent:
        return HistoryEvent(
            type=kind,
            at=self._clock(),
            actor_id=actor.id,
            actor_name=actor.name,
            resident_id=resident_id,
            changes={ITEM: {"before": before, "after": after}},
            request_id=request_id,
        )

    def _parse(self, body: Any):
        try:
            return parse_assessment(body, today=self._clock().astimezone(HOUSE_TZ).date())
        except InvalidAssessment as error:
            raise _invalid(error) from None

    async def create(
        self, actor: Actor, resident_id: str, body: Any
    ) -> tuple[dict[str, Any], bool]:
        if not actor.can_edit:
            raise ResidentsError("forbidden")
        if not isinstance(body, dict):
            raise ResidentsError("invalid-field", field="body")
        request_id = _uuid(body.get("requestId"), "requestId")
        replayed = await self.store.find_request(request_id)
        resident = await self._resident(resident_id)
        if replayed is not None:
            if replayed.resident_id != resident.id:
                raise ResidentsError("invalid-field", field="requestId")
            return await self._detail(actor, replayed), False
        if resident.archived:
            raise ResidentsError("resident-archived")
        assessed_on, data, measures = self._parse(body)
        now = self._clock()
        new = NewAssessment(
            resident_id=resident.id,
            assessed_on=assessed_on,
            data=data,
            measures=measures,
            actor_id=actor.id,
            actor_name=actor.name,
            actor_registration=await self._label(actor),
            recorded_at=now,
            request_id=request_id,
        )
        event = self._event(
            actor,
            "assessment_recorded",
            resident.id,
            request_id,
            None,
            {"assessedOn": assessed_on.isoformat(), "version": 1},
        )
        try:
            record = await self.store.create(new, event=event)
        except RequestReplayed:
            raise ResidentsError("invalid-field", field="requestId") from None
        return await self._detail(actor, record), True

    async def correct(
        self, actor: Actor, resident_id: str, assessment_id: str, body: Any
    ) -> dict[str, Any]:
        if not actor.can_edit:
            raise ResidentsError("forbidden")
        if not isinstance(body, dict):
            raise ResidentsError("invalid-field", field="body")
        request_id = _uuid(body.get("requestId"), "requestId")
        replayed = await self.store.find_request(request_id)
        resident = await self._resident(resident_id)
        record = await self._one(resident.id, assessment_id)
        if replayed is not None:
            if replayed.id != record.id:
                raise ResidentsError("invalid-field", field="requestId")
            return await self._detail(actor, record)
        version = body.get("version")
        if type(version) is not int:
            raise ResidentsError("invalid-field", field="version")
        if version != record.current.version:
            raise await self._changed(actor, record)
        assessed_on, data, measures = self._parse(body)
        reason = body.get("reason") or ""
        if not isinstance(reason, str) or len(reason.strip()) > REASON_MAX:
            raise ResidentsError("invalid-field", field="reason")
        if reason.strip():
            data = {**data, REASON: reason.strip()}
        event = self._event(
            actor,
            "assessment_corrected",
            resident.id,
            request_id,
            {"assessedOn": record.current.assessed_on.isoformat(), "version": version},
            {"assessedOn": assessed_on.isoformat(), "version": version + 1},
        )
        try:
            saved = await self.store.correct(
                record.id,
                expected_version=version,
                assessed_on=assessed_on,
                data=data,
                measures=measures,
                actor_id=actor.id,
                actor_name=actor.name,
                actor_registration=await self._label(actor),
                recorded_at=self._clock(),
                request_id=request_id,
                event=event,
            )
        except AssessmentConflict as conflict:
            raise await self._changed(actor, conflict.current) from None
        except AssessmentNotFound:
            raise ResidentsError("not-found") from None
        except RequestReplayed:
            raise ResidentsError("invalid-field", field="requestId") from None
        return await self._detail(actor, saved)

    async def _changed(self, actor: Actor, record: AssessmentRecord) -> ResidentsError:
        return ResidentsError("assessment-changed", current=await self._detail(actor, record))
