"""Casos de uso dos materiais (018). Sem FastAPI nem psycopg.

Regras em .sdd/specs/018-insumos-fechamento-mensal/logic/supplies.md; formato em
contracts/supplies-api.md. Ordem numa escrita (logic §1): papel ANTES de ler o corpo →
`requestId` e reenvio (200, também na criação) → alvo e residente → versão → corpo → escrita
condicional no store (com o evento na mesma transação).

O cuidador nunca recebe preço nem valor (D-006): toda vista passa `senior`.
"""

import uuid
from collections import defaultdict
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import replace
from datetime import datetime
from typing import Any

from app.care.schedule import local_now
from app.care.service import Actor, CareError
from app.residents.models import ResidentRecord
from app.supplies import rules
from app.supplies.models import (
    PERIODS,
    ItemRecord,
    ItemSnapshot,
    NewItem,
    NewUse,
    SupplyEvent,
    SupplyEventType,
    UseRecord,
)
from app.supplies.store import (
    ItemCodeTaken,
    ItemConflict,
    ItemInUse,
    ItemNameTaken,
    ItemNotFound,
    RequestReplayed,
    SupplyStore,
    UseChanged,
    UseNotFound,
)

BodyReader = Callable[[], Awaitable[Mapping[str, Any]]]


def _uuid(raw: Any) -> str | None:
    try:
        return str(uuid.UUID(raw))
    except ValueError, TypeError, AttributeError:
        return None


def _request_id(body: Mapping[str, Any]) -> str:
    rid = _uuid(body.get("requestId"))
    if rid is None:
        raise rules.invalid("requestId", "invalid")
    return rid


def _version(body: Mapping[str, Any]) -> int:
    value = body.get("version")
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise rules.invalid("version", "invalid")
    return value


def _snapshot(item: ItemRecord) -> ItemSnapshot:
    state = item.state
    return ItemSnapshot(state.name, state.category, state.unit, state.code)


class SuppliesService:
    def __init__(self, store: SupplyStore, *, residents: Any, clock: Callable[[], datetime]):
        self.store = store
        self.residents = residents  # ResidentsService (006): `store.get_resident`
        self.clock = clock

    # Apoio ------------------------------------------------------------------------------------
    @staticmethod
    def senior(actor: Actor) -> bool:
        return actor.can_edit  # gestor e enfermeiro

    def writer(self, actor: Actor) -> None:
        """FR-005/FR-023: cadastro e fechamento só de gestor e enfermeiro (antes do corpo)."""
        if not self.senior(actor):
            raise CareError("forbidden")

    async def _resident(self, resident_id: str, *, writable: bool = False) -> ResidentRecord:
        canonical = _uuid(resident_id)
        found = await self.residents.store.get_resident(canonical) if canonical else None
        if found is None:
            raise CareError("not-found")
        if writable and found.archived:
            raise CareError("resident-archived")  # FR-012
        return found

    async def _resident_name(self, resident_id: str, cache: dict[str, str]) -> str:
        if resident_id not in cache:
            found = await self.residents.store.get_resident(resident_id)
            cache[resident_id] = (found.data.get("name") or "") if found else ""
        return cache[resident_id]

    async def _item(self, item_id: str) -> ItemRecord:
        canonical = _uuid(item_id)
        found = await self.store.get_item(canonical) if canonical else None
        if found is None:
            raise CareError("not-found")
        return found

    async def _code_taken(self, code: str | None, *, except_id: str | None = None) -> bool:
        if code is None:
            return False
        lowered = code.lower()
        return any(
            (i.state.code or "").lower() == lowered and i.id != except_id
            for i in await self.store.list_items()
        )

    def _event(
        self,
        type_: SupplyEventType,
        actor: Actor,
        at: datetime,
        item_id: str | None,
        item_name: str,
        request_id: str | None,
        *,
        resident_id: str | None = None,
        detail: str | None = None,
    ) -> SupplyEvent:
        return SupplyEvent(
            type=type_,
            at=at,
            actor_id=actor.id,
            actor_name=actor.name,
            item_id=item_id,
            item_name=item_name,
            resident_id=resident_id,
            request_id=request_id,
            detail=detail,
        )

    def _use_view(self, record: UseRecord, actor: Actor, **extra: Any) -> dict[str, Any]:
        return rules.use_view(
            record, senior=self.senior(actor), actor_id=actor.id, now=self.clock(), **extra
        )

    # Materiais (US1) --------------------------------------------------------------------------
    async def list_items(self, actor: Actor) -> dict[str, Any]:
        self.writer(actor)
        return {"items": [rules.item_view(i) for i in await self.store.list_items()]}

    async def create_item(
        self, actor: Actor, body: Mapping[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        self.writer(actor)
        rid = _request_id(body)
        done = await self.store.find_request(rid)
        if done is not None:
            return {"item": rules.item_view(await self._item(done.item_id or ""))}, False
        state = rules.parse_item(body)
        if await self._code_taken(state.code):
            raise CareError("item-code-taken")
        now = self.clock()
        event = self._event("supply_item_created", actor, now, None, state.name, rid)
        try:
            record = await self.store.create_item(
                NewItem(state, rules.name_key(state.name)),
                at=now,
                actor_name=actor.name,
                event=event,
            )
        except RequestReplayed as replay:
            return {"item": rules.item_view(await self._item(replay.event.item_id or ""))}, False
        except ItemNameTaken:
            raise CareError("item-name-taken") from None
        except ItemCodeTaken:
            raise CareError("item-code-taken") from None
        return {"item": rules.item_view(record)}, True

    async def _save_item(
        self,
        actor: Actor,
        current: ItemRecord,
        version: int,
        state,
        type_: SupplyEventType,
        rid: str,
    ) -> dict[str, Any]:
        before, after = rules.diff(rules.item_json(current.state), rules.item_json(state))
        if not after:  # nada muda: não grava
            return {"item": rules.item_view(current)}
        if await self._code_taken(state.code, except_id=current.id):
            raise CareError("item-code-taken")
        now = self.clock()
        event = self._event(type_, actor, now, current.id, state.name, rid)
        try:
            record = await self.store.update_item(
                current.id,
                expected_version=version,
                state=state,
                name_key=rules.name_key(state.name),
                at=now,
                actor_name=actor.name,
                event=event,
                before=before,
                after=after,
            )
        except RequestReplayed:
            return {"item": rules.item_view(await self._item(current.id))}
        except ItemConflict as conflict:
            raise CareError("item-changed", version=conflict.current.version) from None
        except ItemNotFound:
            raise CareError("not-found") from None
        except ItemNameTaken:
            raise CareError("item-name-taken") from None
        except ItemCodeTaken:
            raise CareError("item-code-taken") from None
        return {"item": rules.item_view(record)}

    async def _editable(
        self, item_id: str, body: Mapping[str, Any]
    ) -> tuple[ItemRecord, int, str] | dict[str, Any]:
        rid = _request_id(body)
        current = await self._item(item_id)
        if await self.store.find_request(rid) is not None:
            return {"item": rules.item_view(current)}
        version = _version(body)
        if current.version != version:
            raise CareError("item-changed", version=current.version)
        return current, version, rid

    async def update_item(
        self, actor: Actor, item_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        self.writer(actor)
        found = await self._editable(item_id, body)
        if isinstance(found, dict):
            return found
        current, version, rid = found
        state = rules.parse_item(body, active=current.state.active)
        return await self._save_item(actor, current, version, state, "supply_item_updated", rid)

    async def set_active(
        self, actor: Actor, item_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        self.writer(actor)
        found = await self._editable(item_id, body)
        if isinstance(found, dict):
            return found
        current, version, rid = found
        active = body.get("active")
        if not isinstance(active, bool):
            raise rules.invalid("active", "invalid")
        state = replace(current.state, active=active)
        kind: SupplyEventType = "supply_item_activated" if active else "supply_item_deactivated"
        return await self._save_item(actor, current, version, state, kind, rid)

    async def delete_item(
        self, actor: Actor, item_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        self.writer(actor)
        found = await self._editable(item_id, body)
        if isinstance(found, dict):
            return found
        current, version, rid = found
        now = self.clock()
        event = self._event("supply_item_deleted", actor, now, current.id, current.state.name, rid)
        try:
            record = await self.store.delete_item(
                current.id, expected_version=version, at=now, actor_name=actor.name, event=event
            )
        except RequestReplayed:
            return {"item": rules.item_view(current)}
        except ItemInUse:
            raise CareError("item-in-use") from None
        except ItemConflict as conflict:
            raise CareError("item-changed", version=conflict.current.version) from None
        except ItemNotFound:
            raise CareError("not-found") from None
        return {"item": rules.item_view(record)}

    async def item_history(self, actor: Actor, item_id: str) -> dict[str, Any]:
        self.writer(actor)
        record = await self._item(item_id)
        events: list[dict[str, Any]] = []
        for change in await self.store.item_changes(record.id):
            after = change.after
            if set(after) == {"active"}:
                kind = "supply_item_activated" if after["active"] else "supply_item_deactivated"
            else:
                kind = "supply_item_updated"
            events.append(
                {
                    "type": kind,
                    "at": rules.moment(change.at),
                    "by": {"name": change.actor_name},
                    "changes": {
                        key: {"before": change.before.get(key), "after": after.get(key)}
                        for key in after
                    },
                }
            )
        events.reverse()  # mais recente primeiro
        events.append(
            {
                "type": "supply_item_created",
                "at": rules.moment(record.created_at),
                "by": {"name": record.created_by_name},
                "changes": None,
            }
        )
        return {"events": events}

    # Aba do residente e registro (US2) --------------------------------------------------------
    async def tab(self, actor: Actor, resident_id: str, month: str | None) -> dict[str, Any]:
        resident = await self._resident(resident_id)
        now = self.clock()
        first = rules.month(month, local_now(now).date())
        since, until = rules.month_bounds(first)
        senior = self.senior(actor)
        current = [
            u
            for u in await self.store.current_uses(
                since=since, until=until, resident_id=resident.id
            )
            if not u.voided
        ]
        current.sort(key=lambda u: (u.used_at, u.recorded_at, u.id), reverse=True)
        totals: dict[str, dict[str, Any]] = {}
        for record in sorted(current, key=lambda u: (u.used_at, u.id)):
            row = totals.setdefault(
                record.item_id,
                {"itemId": record.item_id, "quantity": 0, "value": 0},
            )
            row["name"], row["unit"] = record.snapshot.name, record.snapshot.unit
            row["quantity"] += record.quantity
            row["value"] += record.quantity * record.unit_price_cents
        items = await self.store.list_items()
        active = [i for i in items if i.state.active]
        last = await self.store.last_use(resident.id)
        suggested = None
        if last is not None and any(i.id == last.item_id for i in active):
            suggested = last.item_id
        return {
            "resident": {
                "id": resident.id,
                "name": resident.data.get("name") or "",
                "archived": resident.archived,
            },
            "month": first.strftime("%Y-%m"),
            "choices": [rules.choice_view(i, senior=senior) for i in active],
            "suggested": suggested,
            "totals": [
                {
                    "itemId": row["itemId"],
                    "name": row["name"],
                    "unit": row["unit"],
                    **rules.amount(row["quantity"], row["value"], senior=senior),
                }
                for row in sorted(totals.values(), key=lambda r: rules.name_key(r["name"]))
            ],
            "uses": [self._use_view(u, actor) for u in current],
            "permissions": {
                "canRecord": not resident.archived,
                "canSeeValues": senior,
                "canBackdate": senior,
            },
        }

    async def record_use(
        self, actor: Actor, resident_id: str, read: BodyReader
    ) -> tuple[dict[str, Any], bool]:
        body = await read()
        rid = _request_id(body)
        done = await self.store.find_use(rid)
        if done is not None:
            return {"use": self._use_view(done, actor)}, False
        resident = await self._resident(resident_id, writable=True)
        item_id = _uuid(body.get("itemId"))
        item = await self.store.get_item(item_id) if item_id else None
        if item is None:
            raise rules.invalid("itemId", "not-found")
        if not item.state.active:
            raise CareError("item-inactive")
        now = self.clock()
        amount = rules.quantity(body.get("quantity"))
        when = rules.used_at(body.get("usedAt"), now=now, senior=self.senior(actor))
        new = NewUse(
            resident_id=resident.id,
            item_id=item.id,
            snapshot=_snapshot(item),
            quantity=amount,
            unit_price_cents=item.state.price_cents,  # o preço do momento (FR-007)
            used_at=when,
            recorded_at=now,
            actor_id=actor.id,
            actor_name=actor.name,
            request_id=rid,
        )
        event = self._event(
            "supply_used", actor, now, item.id, item.state.name, rid, resident_id=resident.id
        )
        try:
            record = await self.store.add_use(new, event=event)
        except RequestReplayed:
            found = await self.store.find_use(rid)
            if found is None:
                raise
            return {"use": self._use_view(found, actor)}, False
        return {"use": self._use_view(record, actor)}, True

    # Correção e anulação (US4) ----------------------------------------------------------------
    async def _changeable(
        self, actor: Actor, use_id: str, read: BodyReader
    ) -> tuple[UseRecord, Mapping[str, Any], str] | dict[str, Any]:
        canonical = _uuid(use_id)
        current = await self.store.get_use(canonical) if canonical else None
        if current is None:
            raise CareError("not-found")
        if not self.senior(actor) and current.actor_id != actor.id:
            raise CareError("forbidden")  # outro cuidador, antes de ler o corpo
        body = await read()
        rid = _request_id(body)
        done = await self.store.find_use(rid)
        if done is not None:
            return {"use": self._use_view(done, actor)}
        if current.replaced_by_id is not None or current.voided:
            raise CareError("use-changed")
        if not self.senior(actor) and not rules.author_window_open(current, self.clock()):
            raise CareError("window-closed")
        return current, body, rid

    async def _replace(
        self, actor: Actor, current: UseRecord, new: NewUse, event: SupplyEvent
    ) -> dict[str, Any]:
        try:
            record = await self.store.replace_use(current.id, new, event=event)
        except RequestReplayed:
            found = await self.store.find_use(new.request_id)
            if found is None:
                raise
            record = found
        except UseChanged:
            raise CareError("use-changed") from None
        except UseNotFound:
            raise CareError("not-found") from None
        return {"use": self._use_view(record, actor)}

    async def correct(self, actor: Actor, use_id: str, read: BodyReader) -> dict[str, Any]:
        found = await self._changeable(actor, use_id, read)
        if isinstance(found, dict):
            return found
        current, body, rid = found
        now = self.clock()
        snapshot, price, item_id = current.snapshot, current.unit_price_cents, current.item_id
        if body.get("itemId") is not None:
            wanted = _uuid(body.get("itemId"))
            item = await self.store.get_item(wanted) if wanted else None
            if item is None:
                raise rules.invalid("itemId", "not-found")
            if item.id != current.item_id:  # trocar o material: preço e cópia do novo (FR-015)
                if not item.state.active:
                    raise CareError("item-inactive")
                snapshot, price, item_id = _snapshot(item), item.state.price_cents, item.id
        amount = (
            current.quantity
            if body.get("quantity") is None
            else rules.quantity(body.get("quantity"))
        )
        when = current.used_at
        if body.get("usedAt") is not None:
            when = rules.used_at(body.get("usedAt"), now=now, senior=self.senior(actor))
        if (item_id, amount, when) == (current.item_id, current.quantity, current.used_at):
            return {"use": self._use_view(current, actor)}  # nada muda: não grava
        new = NewUse(
            resident_id=current.resident_id,
            item_id=item_id,
            snapshot=snapshot,
            quantity=amount,
            unit_price_cents=price,
            used_at=when,
            recorded_at=now,
            actor_id=actor.id,
            actor_name=actor.name,
            request_id=rid,
            replaces_id=current.id,
        )
        event = self._event(
            "supply_use_corrected",
            actor,
            now,
            item_id,
            snapshot.name,
            rid,
            resident_id=current.resident_id,
        )
        return await self._replace(actor, current, new, event)

    async def void(self, actor: Actor, use_id: str, read: BodyReader) -> dict[str, Any]:
        found = await self._changeable(actor, use_id, read)
        if isinstance(found, dict):
            return found
        current, body, rid = found
        now = self.clock()
        why = rules.reason(body.get("reason"))
        new = NewUse(
            resident_id=current.resident_id,
            item_id=current.item_id,
            snapshot=current.snapshot,
            quantity=current.quantity,
            unit_price_cents=current.unit_price_cents,
            used_at=current.used_at,
            recorded_at=now,
            actor_id=actor.id,
            actor_name=actor.name,
            request_id=rid,
            replaces_id=current.id,
            voided=True,
            void_reason=why,
        )
        event = self._event(
            "supply_use_voided",
            actor,
            now,
            current.item_id,
            current.snapshot.name,
            rid,
            resident_id=current.resident_id,
            detail=why,
        )
        return await self._replace(actor, current, new, event)

    # Fechamento do mês (US3) ------------------------------------------------------------------
    def _filters(
        self, item: str | None, category: str | None, resident: str | None
    ) -> Callable[[UseRecord], bool]:
        item_id = _uuid(item) if item else None
        if item and item_id is None:
            raise rules.invalid("item", "invalid")
        resident_id = _uuid(resident) if resident else None
        if resident and resident_id is None:
            raise rules.invalid("resident", "invalid")
        wanted = category.strip() if category else None

        def keep(record: UseRecord) -> bool:
            return (
                (item_id is None or record.item_id == item_id)
                and (resident_id is None or record.resident_id == resident_id)
                and (not wanted or record.snapshot.category == wanted)
            )

        return keep

    async def closing(
        self,
        actor: Actor,
        month: str | None,
        *,
        item: str | None = None,
        category: str | None = None,
        resident: str | None = None,
    ) -> dict[str, Any]:
        self.writer(actor)
        now = self.clock()
        first = rules.month(month, local_now(now).date())
        keep = self._filters(item, category, resident)
        since, until = rules.month_bounds(first)
        month_uses = [
            u for u in await self.store.current_uses(since=since, until=until) if not u.voided
        ]
        categories = sorted({u.snapshot.category for u in month_uses}, key=rules.name_key)
        uses = [u for u in month_uses if keep(u)]
        names: dict[str, str] = {}

        def blank() -> dict[str, dict[str, int]]:
            return {key: {"quantity": 0, "valueCents": 0} for key in (*PERIODS, "total")}

        rows: dict[tuple[str, str], dict[str, Any]] = {}
        totals = blank()
        by_day: dict[str, dict[str, int]] = defaultdict(lambda: {"quantity": 0, "valueCents": 0})
        for record in sorted(uses, key=lambda u: (u.used_at, u.id)):
            value = record.quantity * record.unit_price_cents
            key = (record.resident_id, record.item_id)
            if key not in rows:
                rows[key] = {
                    "residentId": record.resident_id,
                    "residentName": await self._resident_name(record.resident_id, names),
                    "itemId": record.item_id,
                    **blank(),
                }
            row = rows[key]
            row["itemName"], row["category"] = record.snapshot.name, record.snapshot.category
            row["unit"] = record.snapshot.unit
            for target in (row, totals):
                for bucket in (rules.period_of(record.used_at), "total"):
                    target[bucket]["quantity"] += record.quantity
                    target[bucket]["valueCents"] += value
            day = by_day[rules.day_of(record.used_at).isoformat()]
            day["quantity"] += record.quantity
            day["valueCents"] += value
        ordered = sorted(
            rows.values(),
            key=lambda r: (rules.name_key(r["residentName"]), rules.name_key(r["itemName"])),
        )
        return {
            "month": first.strftime("%Y-%m"),
            "days": rules.month_days(first),
            "rows": ordered,
            "totals": totals,
            "byDay": [{"date": d, **by_day[d]} for d in sorted(by_day, reverse=True)],
            "categories": categories,
        }

    async def closing_day(
        self,
        actor: Actor,
        date_: str | None,
        *,
        item: str | None = None,
        category: str | None = None,
        resident: str | None = None,
    ) -> dict[str, Any]:
        self.writer(actor)
        wanted = rules.day(date_)
        keep = self._filters(item, category, resident)
        since, until = rules.day_bounds(wanted)
        names: dict[str, str] = {}
        uses = [
            u
            for u in await self.store.current_uses(since=since, until=until)
            if not u.voided and keep(u)
        ]
        return {
            "date": wanted.isoformat(),
            "uses": [
                self._use_view(
                    u, actor, resident_name=await self._resident_name(u.resident_id, names)
                )
                for u in uses
            ],
        }
