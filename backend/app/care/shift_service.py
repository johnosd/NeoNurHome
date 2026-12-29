"""Casos de uso dos plantões (020, US4): só o gestor; o corpo é lido depois da permissão."""

from collections.abc import Awaitable, Callable, Mapping
from datetime import datetime
from typing import Any

from app.care.models import CareEvent
from app.care.service import Actor, CareError
from app.care.shifts import (
    InvalidShifts,
    ShiftsConflict,
    ShiftStore,
    describe,
    parse_shifts,
    shifts_json,
)
from app.care.store import CareStore, RequestReplayed
from app.care.task_service import _request_id

DETAIL_MAX = 200


class ShiftService:
    def __init__(
        self,
        store: ShiftStore,
        care: CareStore,
        *,
        ready: Callable[[], Awaitable[None]],
        clock: Callable[[], datetime],
    ) -> None:
        self.store = store
        self._care = care
        self._ready = ready
        self._clock = clock

    def _manager(self, actor: Actor) -> None:
        if actor.role != "gestor":
            raise CareError("forbidden")

    async def get(self, actor: Actor) -> dict[str, Any]:
        self._manager(actor)
        return shifts_json(await self.store.current())

    async def save(
        self, actor: Actor, read: Callable[[], Awaitable[Mapping[str, Any]]]
    ) -> dict[str, Any]:
        self._manager(actor)
        body = await read()
        request_id = _request_id(body)
        await self._ready()
        if await self._care.find_request(request_id) is not None:
            return shifts_json(await self.store.current())
        version = body.get("version")
        if type(version) is not int or version < 0:
            raise CareError("invalid-field", field="version", reason="invalid")
        try:
            shifts = parse_shifts(body.get("shifts"))
        except InvalidShifts as error:
            extra: dict[str, Any] = {"reason": error.reason}
            if error.at:
                extra["at"] = error.at
            if error.names:
                extra["shifts"] = list(error.names)
            raise CareError("invalid-shifts", **extra) from None
        current = await self.store.current()
        if current.version != version:
            raise CareError("shifts-changed", current=shifts_json(current))
        now = self._clock()
        detail = f"{describe(current.shifts)} → {describe(shifts)}"
        if len(detail) > DETAIL_MAX:
            detail = detail[: DETAIL_MAX - 1] + "…"
        event = CareEvent(
            type="shifts_changed",
            at=now,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=None,
            template_name=None,
            version=None,
            request_id=request_id,
            detail=detail,
        )
        try:
            saved = await self.store.save(
                shifts,
                expected_version=version,
                at=now,
                actor_id=actor.id,
                actor_name=actor.name,
                event=event,
            )
        except ShiftsConflict as conflict:
            raise CareError("shifts-changed", current=shifts_json(conflict.current)) from None
        except RequestReplayed:
            saved = await self.store.current()
        return shifts_json(saved)
