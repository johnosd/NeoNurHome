"""Casos de uso da medicação (017). Sem FastAPI nem psycopg.

Regras em .sdd/specs/017-medicacao-residente/logic/lifecycle.md e logic/doses.md; formato em
contracts/medication-api.md. Ordem numa escrita (lifecycle §1): permissão de papel ANTES de ler
o corpo → `requestId` e reenvio (200, também na criação) → alvo e residente → versão → corpo →
escrita condicional no store → sincronização das doses (`ensure` antes, `reconcile_*` depois).

Nenhum dado pessoal vai em URL (D-009), e o `detail` dos eventos guarda só o motivo.
"""

import uuid
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import replace
from datetime import date, datetime, time, timedelta
from typing import Any

from app.care.models import CareEvent, CareEventType
from app.care.routine import LOCK_TTL, house_instant, lock_active, task_status, window_open
from app.care.schedule import HOUSE_TZ, hhmm, local_now
from app.care.service import Actor, CareError
from app.care.store import CareStore, RequestReplayed
from app.care.task_models import TaskRecord
from app.care.task_service import TaskService, _photo
from app.care.task_store import TaskClosed, TaskTaken
from app.medication import doses, rules
from app.medication.hooks import MedicationTaskSource
from app.medication.models import (
    NOTE_MAX,
    AdministrationRecord,
    MedRecord,
    NewAdministration,
    NewMedication,
    NewPrescription,
    NewPrescriptionFile,
    PrescriptionRecord,
    Snapshot,
)
from app.medication.store import (
    AdministrationChanged,
    MedConflict,
    MedicationStore,
    MedNotFound,
    PrescriptionConflict,
    PrescriptionFileMissing,
    PrescriptionInUse,
    PrescriptionNotFound,
)
from app.residents.files import StoredFileMissing, object_key
from app.residents.models import ResidentRecord
from app.residents.service import sniff
from app.residents.visibility import hidden_for

BodyReader = Callable[[], Awaitable[Mapping[str, Any]]]
FILE_MAX = 10 * 1024 * 1024  # 10 MB, como os anexos da 006
FILE_TYPES = ("image/jpeg", "image/png", "application/pdf")
PRN_WINDOW = timedelta(hours=24)  # FR-022: horário informado nas últimas 24 h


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


def _administered(body: Mapping[str, Any]) -> bool:
    value = body.get("administered")
    if not isinstance(value, bool):
        raise rules.invalid("administered", "invalid")
    return value


def _given_at(raw: Any, now: datetime) -> datetime:
    """`YYYY-MM-DDTHH:MM` no fuso da casa, em `[agora - 24 h, agora]` (FR-022)."""
    if raw is None:
        return now
    try:
        if not isinstance(raw, str) or len(raw) != 16:
            raise ValueError
        local = datetime.strptime(raw, "%Y-%m-%dT%H:%M").replace(tzinfo=HOUSE_TZ)
    except ValueError:
        raise rules.invalid("givenAt", "invalid") from None
    if local > now:
        raise rules.invalid("givenAt", "future")
    if local < now - PRN_WINDOW:
        raise rules.invalid("givenAt", "too-old")
    return local


def _snapshot(med: MedRecord) -> Snapshot:
    state = med.state
    return Snapshot(state.name, state.strength, state.form, state.route, state.dose)


def _prescription_name(doctor: str) -> str:
    return f"Receita · {doctor}"


class MedicationService:
    def __init__(
        self,
        store: MedicationStore,
        *,
        care: CareStore,
        tasks: TaskService,
        source: MedicationTaskSource,
        residents: Any,
        clock: Callable[[], datetime],
        caregiver_routes: Sequence[str],
        require_reason: bool = False,
    ) -> None:
        self.store = store
        self.care = care  # `care_events`: reenvio de cadastro e de receita (`find_request`)
        self.tasks = tasks
        self.source = source
        self.residents = residents
        self.clock = clock
        self.caregiver_routes = tuple(caregiver_routes)
        self.require_reason = require_reason  # 020, D-007

    # Apoio ----------------------------------------------------------------------------------
    def writer(self, actor: Actor) -> None:
        """FR-002: só gestor e enfermeiro cadastram (antes de ler o corpo)."""
        if not actor.can_edit:
            raise CareError("forbidden")

    def may_record(self, actor: Actor, route: str) -> bool:
        """FR-019: a via ATUAL do medicamento, no momento de salvar."""
        return actor.can_edit or route in self.caregiver_routes

    def _today(self) -> tuple[datetime, date]:
        now = self.clock()
        return now, local_now(now).date()

    async def _resident(self, resident_id: str, *, writable: bool = False) -> ResidentRecord:
        canonical = _uuid(resident_id)
        found = await self.residents.store.get_resident(canonical) if canonical else None
        if found is None:
            raise CareError("not-found")
        if writable and found.archived:
            raise CareError("resident-archived")  # FR-029: a aba continua legível
        return found

    async def _med(self, medication_id: str) -> MedRecord:
        canonical = _uuid(medication_id)
        found = await self.store.get(canonical) if canonical else None
        if found is None:
            raise CareError("not-found")
        return found

    async def _dose_task(self, task_id: str) -> TaskRecord:
        canonical = _uuid(task_id)
        found = await self.tasks.tasks.get(canonical) if canonical else None
        if found is None or found.kind != "medication" or found.medication_id is None:
            raise CareError("not-found")
        return found

    def _event(
        self,
        type_: CareEventType,
        actor: Actor,
        at: datetime,
        name: str,
        request_id: str | None,
        *,
        version: int | None = None,
        detail: str | None = None,
    ) -> CareEvent:
        return CareEvent(
            type=type_,
            at=at,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=None,
            template_name=name,
            version=version,
            request_id=request_id,
            detail=detail,
        )

    async def _ensure(self, now: datetime) -> None:
        """012: os dias que faltam nascem com o estado ANTES da escrita (D-002)."""
        await self.tasks.sync.ensure(now)

    async def _replayed(self, request_id: str) -> CareEvent | None:
        done = await self.care.find_request(request_id)
        return None if done is None else done.event

    # Vistas ---------------------------------------------------------------------------------
    async def _prn_info(self, med: MedRecord, today: date) -> tuple[dict[str, Any] | None, int]:
        current = [
            a
            for a in await self.store.administrations_for_medication(med.id)
            if a.replaced_by_id is None
        ]
        last = max(current, key=lambda a: (a.given_at, a.recorded_at), default=None)
        count = sum(
            1 for a in current if a.outcome == "given" and local_now(a.given_at).date() == today
        )
        if last is None:
            return None, count
        return {
            "at": rules.moment(last.given_at),
            "by": {"name": last.actor_name},
            "note": last.note,
            "outcome": last.outcome,
        }, count

    async def _view(
        self,
        med: MedRecord,
        actor: Actor,
        *,
        related: Mapping[str, MedRecord] | None = None,
        today_tasks: Sequence[TaskRecord] | None = None,
    ) -> dict[str, Any]:
        now, today = self._today()
        found = dict(related or {})
        for linked in (med.replaces_id, med.replaced_by_id):
            if linked and linked not in found:
                other = await self.store.get(linked)
                if other is not None:
                    found[linked] = other
        if today_tasks is None and med.state.kind == "scheduled" and med.state.in_routine:
            today_tasks = await self.tasks.tasks.doses(med.resident_id, start=today, end=today)
        mine = [t for t in today_tasks or () if t.medication_id == med.id]
        last, count = (None, 0)
        if med.state.kind == "prn":
            last, count = await self._prn_info(med, today)
        view = rules.view(
            med,
            today=today,
            senior=actor.can_edit,
            caregiver_routes=self.caregiver_routes,
            related=found,
            doses_today=[
                {"time": hhmm(t.time), "taskId": t.id, "status": task_status(t, now)}
                for t in sorted(mine, key=lambda t: (t.scheduled_at, t.id))
            ],
            last_dose=last,
            prn_count=count,
        )
        view["routineOff"] = await self._routine_off(med, today)
        return view

    async def _routine_off(self, med: MedRecord, today: date) -> dict[str, Any] | None:
        """Quem desativou o agendamento, e quando (print 15): a última mudança que o desligou;
        sem mudança, o medicamento já nasceu desligado."""
        state = med.state
        if state.kind != "scheduled" or state.in_routine or rules.closed(med, today):
            return None
        changes = await self.store.changes(med.id)
        off = next((c for c in reversed(changes) if c.after.get("inRoutine") is False), None)
        name, at = (
            (med.created_by_name, med.created_at) if off is None else (off.actor_name, off.at)
        )
        return {"by": {"name": name}, "at": rules.moment(at)}

    async def _prescription_view(
        self, record: PrescriptionRecord, meds: Sequence[MedRecord] | None = None
    ) -> dict[str, Any]:
        _now, today = self._today()
        if meds is None:
            meds = await self.store.list_for_resident(record.resident_id)
        in_use = sum(
            1 for m in meds if m.state.prescription_id == record.id and not rules.closed(m, today)
        )
        file = await self.store.get_file(record.file_id)
        return rules.prescription_view(record, file, today=today, in_use=in_use)

    # Leitura --------------------------------------------------------------------------------
    async def tab(self, actor: Actor, resident_id: str) -> dict[str, Any]:
        resident = await self._resident(resident_id)
        now, today = self._today()
        await self._ensure(now)
        meds = await self.store.list_for_resident(resident.id)
        related = {m.id: m for m in meds}
        today_tasks = await self.tasks.tasks.doses(resident.id, start=today, end=today)
        views = [await self._view(m, actor, related=related, today_tasks=today_tasks) for m in meds]
        order = {"scheduled": 0, "prn": 1, "ended": 2}
        keyed = sorted(
            zip(meds, views, strict=True),
            key=lambda pair: (order[pair[1]["group"]], rules.sort_key(pair[0], today)),
        )
        # agendamento ativo HOJE: o trocado a partir de amanhã ainda tem as doses de hoje
        counted = {
            m.id
            for m in meds
            if m.state.kind == "scheduled"
            and m.state.in_routine
            and m.state.ended_at is None
            and (m.state.ends_on is None or m.state.ends_on >= today)
        }
        prescriptions = [
            await self._prescription_view(p, meds)
            for p in await self.store.prescriptions(resident.id)
        ]
        return {
            "resident": {
                "id": resident.id,
                "name": resident.data.get("name") or "",
                "archived": resident.archived,
            },
            "today": doses.today_counts(
                [t for t in today_tasks if t.medication_id in counted], now
            ),
            "medications": [view for _med, view in keyed],
            "prescriptions": prescriptions,
            "permissions": {
                "canEdit": actor.can_edit and not resident.archived,
                "caregiverRoutes": list(self.caregiver_routes),
            },
        }

    async def get(self, actor: Actor, medication_id: str) -> dict[str, Any]:
        med = await self._med(medication_id)
        await self._resident(med.resident_id)
        return {"medication": await self._view(med, actor)}

    async def history(self, actor: Actor, medication_id: str) -> dict[str, Any]:
        med = await self._med(medication_id)
        changes = {c.request_id: c for c in await self.store.changes(med.id) if c.request_id}
        admins = {
            a.request_id: a
            for a in await self.store.administrations_for_medication(med.id)
            if a.request_id
        }
        events = []
        for record in await self.store.history(med.id):
            event = record.event
            if event.type.startswith("task_"):
                continue  # reserva e liberação ficam em Logs, não no histórico do medicamento
            change = changes.get(event.request_id) if event.request_id else None
            admin = admins.get(event.request_id) if event.request_id else None
            events.append(
                {
                    "type": event.type,
                    "at": rules.moment(event.at),
                    "by": {"name": event.actor_name},
                    "detail": event.detail,
                    "changes": None
                    if change is None
                    else {
                        key: {"before": change.before.get(key), "after": change.after.get(key)}
                        for key in change.after
                    },
                    "administration": None if admin is None else rules.administration_view(admin),
                }
            )
        return {"events": events}

    # Cadastro (US1) ---------------------------------------------------------------------------
    async def create(
        self, actor: Actor, resident_id: str, body: Mapping[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        self.writer(actor)
        rid = _request_id(body)
        done = await self._replayed(rid)
        if done is not None:
            return await self._replay_view(done, actor), False
        resident = await self._resident(resident_id, writable=True)
        now, today = self._today()
        state = rules.parse_medication(body, today=today)
        await self._ensure(now)
        event = self._event("medication_created", actor, now, rules.med_name(state), rid, version=1)
        try:
            record = await self.store.create(
                NewMedication(resident.id, state), at=now, actor_name=actor.name, event=event
            )
        except RequestReplayed as replay:
            return await self._replay_view(replay.record.event, actor), False
        except PrescriptionNotFound:
            raise rules.invalid("prescriptionId", "not-found") from None
        await self.source.reconcile(record, now)
        return await self._view(record, actor), True

    async def _replay_view(self, event: CareEvent, actor: Actor) -> dict[str, Any]:
        if event.medication_id is None:
            raise rules.invalid("requestId", "reused")
        return await self._view(await self._med(event.medication_id), actor)

    async def _editable(
        self, actor: Actor, medication_id: str, body: Mapping[str, Any], *, in_use: bool = False
    ) -> tuple[MedRecord, int, datetime, date]:
        """Alvo, residente não arquivado, versão e encerramento (lifecycle §1 e §3). Com
        `in_use`, o substituído que ainda vale também passa (só o "Encerrar", R-018)."""
        med = await self._med(medication_id)
        await self._resident(med.resident_id, writable=True)
        version = _version(body)
        if med.version != version:
            raise CareError("medication-changed", version=med.version)
        now, today = self._today()
        if rules.closed(med, today) and not (in_use and rules.in_use_until(med, today)):
            raise CareError("medication-ended")
        return med, version, now, today

    async def _save(
        self,
        actor: Actor,
        med: MedRecord,
        version: int,
        state,
        event: CareEvent,
        now: datetime,
    ) -> MedRecord:
        before, after = rules.diff(rules.state_json(med.state), rules.state_json(state))
        try:
            return await self.store.update(
                med.id,
                expected_version=version,
                state=state,
                at=now,
                actor_name=actor.name,
                event=event,
                before=before,
                after=after,
            )
        except MedConflict as conflict:
            raise CareError("medication-changed", version=conflict.current.version) from None
        except MedNotFound:
            raise CareError("not-found") from None
        except PrescriptionNotFound:
            raise rules.invalid("prescriptionId", "not-found") from None

    async def update(
        self, actor: Actor, medication_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        self.writer(actor)
        rid = _request_id(body)
        if await self._replayed(rid) is not None:
            return {"medication": await self._view(await self._med(medication_id), actor)}
        med, version, now, today = await self._editable(actor, medication_id, body)
        state = rules.parse_medication(body, today=today, current=med.state)
        _before, after = rules.diff(rules.state_json(med.state), rules.state_json(state))
        if not after:  # edição sem diferença: nada a gravar (como a 011)
            return {"medication": await self._view(med, actor)}
        await self._ensure(now)
        event = self._event(
            "medication_updated", actor, now, rules.med_name(state), rid, version=version + 1
        )
        try:
            record = await self._save(actor, med, version, state, event, now)
        except RequestReplayed:
            return {"medication": await self._view(await self._med(med.id), actor)}
        if med.state.in_routine and not state.in_routine:
            await self.source.close_today(record, now)
        else:
            await self.source.reconcile(record, now)
        return {"medication": await self._view(record, actor)}

    async def replace(
        self, actor: Actor, medication_id: str, body: Mapping[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        """Trocar a dose a partir de `from` (FR-011): encerra o atual e cria o novo, ligados."""
        self.writer(actor)
        rid = _request_id(body)
        done = await self._replayed(rid)
        if done is not None:
            return await self._replace_view(done, actor), False
        med, version, now, today = await self._editable(actor, medication_id, body)
        raw_from = body.get("from")
        if raw_from is None:
            raise rules.invalid("from", "required")
        start = rules._date(raw_from, "from")
        if start < today:
            raise rules.invalid("from", "before-today")
        strength = rules.text(body.get("strength"), "strength", limit=100, required=True)
        unit, rule = med.state.dose_unit, med.state.dose_rule
        if med.state.dose_variable:  # 020: o que se troca é a regra; a dose é derivada (D-006)
            dose, unit, rule = rules.dose_variable_fields(body, current=med.state)
        else:
            dose = rules.text(body.get("dose"), "dose", limit=100, required=True)
        schedule = med.state.schedule
        if med.state.kind == "scheduled" and body.get("schedule") is not None:
            schedule = rules.parse_med_schedule(body.get("schedule"), today=today)
        reason = rules.parse_reason(body.get("reason"))
        ends_on = med.state.ends_on if med.state.ends_on and med.state.ends_on >= start else None
        # receita e agendamento: sem o campo o novo herda; com ele vale o escolhido (print 07)
        prescription_id = med.state.prescription_id
        if "prescriptionId" in body:
            prescription_id = rules.optional_uuid(body.get("prescriptionId"), "prescriptionId")
        in_routine = med.state.in_routine
        if med.state.kind == "scheduled" and body.get("inRoutine") is not None:
            in_routine = body.get("inRoutine")
            if not isinstance(in_routine, bool):
                raise rules.invalid("inRoutine", "invalid")
        new_state = replace(
            med.state,
            strength=strength,
            dose=dose,
            dose_unit=unit,
            dose_rule=rule,
            schedule=schedule,
            prescription_id=prescription_id,
            in_routine=in_routine,
            starts_on=start,
            ends_on=ends_on,
            ended_at=None,
            end_reason=None,
        )
        ended = rules.ended_state(med.state, on=start, today=today, now=now, reason=reason)
        end_event = self._event(
            "medication_replaced",
            actor,
            now,
            rules.med_name(med.state),
            None,
            version=version + 1,
            detail=reason,
        )
        create_event = self._event(
            "medication_created", actor, now, rules.med_name(new_state), rid, version=1
        )
        await self._ensure(now)
        try:
            old, new = await self.store.replace(
                med.id,
                expected_version=version,
                ended=ended,
                new=NewMedication(med.resident_id, new_state, replaces_id=med.id),
                at=now,
                actor_name=actor.name,
                end_event=end_event,
                create_event=create_event,
            )
        except RequestReplayed as replay:
            return await self._replace_view(replay.record.event, actor), False
        except MedConflict as conflict:
            raise CareError("medication-changed", version=conflict.current.version) from None
        except PrescriptionNotFound:
            raise rules.invalid("prescriptionId", "not-found") from None
        if start <= today:
            await self.source.close_today(old, now)
        else:
            await self.source.reconcile(old, now)
        await self.source.reconcile(new, now)
        return await self._replace_result(old, new, actor), True

    async def _replace_result(self, old: MedRecord, new: MedRecord, actor: Actor) -> dict[str, Any]:
        related = {old.id: old, new.id: new}
        return {
            "medication": await self._view(new, actor, related=related),
            "replaced": await self._view(old, actor, related=related),
        }

    async def _replace_view(self, event: CareEvent, actor: Actor) -> dict[str, Any]:
        if event.medication_id is None:
            raise rules.invalid("requestId", "reused")
        new = await self._med(event.medication_id)
        old = await self.store.get(new.replaces_id) if new.replaces_id else None
        if old is None:
            return {"medication": await self._view(new, actor), "replaced": None}
        return await self._replace_result(old, new, actor)

    async def end(self, actor: Actor, medication_id: str, body: Mapping[str, Any]) -> dict:
        self.writer(actor)
        rid = _request_id(body)
        if await self._replayed(rid) is not None:
            return {"medication": await self._view(await self._med(medication_id), actor)}
        med, version, now, today = await self._editable(actor, medication_id, body, in_use=True)
        on = today if body.get("on") is None else rules._date(body.get("on"), "on")
        if on < today:
            raise rules.invalid("on", "before-today")
        replaced_until = rules.in_use_until(med, today)
        if replaced_until is not None and on > replaced_until + timedelta(days=1):
            raise rules.invalid("on", "after-replacement")  # a nova dose já vale a partir dali
        reason = rules.parse_reason(body.get("reason"))
        state = rules.ended_state(med.state, on=on, today=today, now=now, reason=reason)
        await self._ensure(now)
        event = self._event(
            "medication_ended",
            actor,
            now,
            rules.med_name(med.state),
            rid,
            version=version + 1,
            detail=reason,
        )
        try:
            record = await self._save(actor, med, version, state, event, now)
        except RequestReplayed:
            return {"medication": await self._view(await self._med(med.id), actor)}
        if on <= today:
            await self.source.close_today(record, now)
        else:
            await self.source.reconcile(record, now)
        return {"medication": await self._view(record, actor)}

    async def routine(self, actor: Actor, medication_id: str, body: Mapping[str, Any]) -> dict:
        """Ligar ou desligar o "Agendamento na Rotina" (US4, FR-013)."""
        self.writer(actor)
        rid = _request_id(body)
        if await self._replayed(rid) is not None:
            return {"medication": await self._view(await self._med(medication_id), actor)}
        med, version, now, _today = await self._editable(actor, medication_id, body)
        if med.state.kind != "scheduled":
            raise rules.invalid("inRoutine", "prn")
        enabled = body.get("enabled")
        if not isinstance(enabled, bool):
            raise rules.invalid("enabled", "invalid")
        if enabled == med.state.in_routine:  # nada muda: não grava
            return {"medication": await self._view(med, actor)}
        state = replace(med.state, in_routine=enabled)
        await self._ensure(now)
        kind: CareEventType = "medication_routine_on" if enabled else "medication_routine_off"
        event = self._event(kind, actor, now, rules.med_name(state), rid, version=version + 1)
        try:
            record = await self._save(actor, med, version, state, event, now)
        except RequestReplayed:
            return {"medication": await self._view(await self._med(med.id), actor)}
        if enabled:
            await self.source.reconcile(record, now)
        else:
            await self.source.close_today(record, now)
        return {"medication": await self._view(record, actor)}

    # Receitas (logic/lifecycle.md §6) ---------------------------------------------------------
    def _files(self):
        files = getattr(self.residents, "files", None)
        if files is None:
            raise CareError("files-unavailable")
        return files

    async def upload(
        self, actor: Actor, resident_id: str, *, request_id: str, body: bytes | None
    ) -> tuple[dict[str, Any], bool]:
        self.writer(actor)
        resident = await self._resident(resident_id, writable=True)
        rid = _uuid(request_id)
        if rid is None:
            raise rules.invalid("requestId", "invalid")
        if body is None or len(body) > FILE_MAX:
            raise CareError("file-too-large")
        if not body:
            raise rules.invalid("file", "required")
        kind = sniff(body)
        if kind not in FILE_TYPES:
            raise CareError("unsupported-type")
        storage = self._files()
        now = self.clock()
        new = NewPrescriptionFile(
            id=str(uuid.uuid4()),
            resident_id=resident.id,
            content_type=kind,
            size=len(body),
            uploaded_at=now,
            uploaded_by_name=actor.name,
        )
        file, created = await self.store.add_file(new, request_id=rid)
        if created:  # o objeto só nasce na primeira vez (o reenvio devolve o mesmo arquivo)
            try:
                await storage.put(object_key(resident.id, file.id), body, kind)
            except Exception:
                raise CareError("files-unavailable") from None
        view = {"id": file.id, "contentType": file.content_type, "size": file.size}
        return {"file": view}, created

    async def _prescription(self, prescription_id: str) -> PrescriptionRecord:
        canonical = _uuid(prescription_id)
        found = await self.store.get_prescription(canonical) if canonical else None
        if found is None or found.deleted:
            raise CareError("not-found")
        return found

    async def _prescription_replay(self, event: CareEvent) -> dict[str, Any]:
        if event.prescription_id is None:
            raise rules.invalid("requestId", "reused")
        found = await self.store.get_prescription(event.prescription_id)
        if found is None:
            raise CareError("not-found")
        return {"prescription": await self._prescription_view(found)}

    async def add_prescription(
        self, actor: Actor, resident_id: str, body: Mapping[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        self.writer(actor)
        rid = _request_id(body)
        done = await self._replayed(rid)
        if done is not None:
            return await self._prescription_replay(done), False
        resident = await self._resident(resident_id, writable=True)
        now, today = self._today()
        file_id, state = rules.parse_prescription(body, today=today)
        event = self._event("prescription_added", actor, now, _prescription_name(state.doctor), rid)
        try:
            record = await self.store.add_prescription(
                NewPrescription(resident.id, file_id, state),
                at=now,
                actor_name=actor.name,
                event=replace(event, version=1),
            )
        except RequestReplayed as replay:
            return await self._prescription_replay(replay.record.event), False
        except PrescriptionFileMissing:
            raise rules.invalid("fileId", "not-found") from None
        return {"prescription": await self._prescription_view(record)}, True

    async def update_prescription(
        self, actor: Actor, prescription_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        self.writer(actor)
        rid = _request_id(body)
        done = await self._replayed(rid)
        if done is not None:
            return await self._prescription_replay(done)
        current = await self._prescription(prescription_id)
        await self._resident(current.resident_id, writable=True)
        version = _version(body)
        if current.version != version:
            raise CareError("prescription-changed", version=current.version)
        now, today = self._today()
        file_id, state = rules.parse_prescription(body, today=today)
        before, after = rules.diff(
            rules.prescription_json(current.state, current.file_id),
            rules.prescription_json(state, file_id),
        )
        if not after:
            return {"prescription": await self._prescription_view(current)}
        event = self._event(
            "prescription_updated",
            actor,
            now,
            _prescription_name(state.doctor),
            rid,
            version=version + 1,
        )
        try:
            record = await self.store.update_prescription(
                current.id,
                expected_version=version,
                state=state,
                file_id=file_id,
                at=now,
                actor_name=actor.name,
                event=event,
                before=before,
                after=after,
            )
        except RequestReplayed as replay:
            return await self._prescription_replay(replay.record.event)
        except PrescriptionConflict as conflict:
            raise CareError("prescription-changed", version=conflict.current.version) from None
        except PrescriptionNotFound:
            raise CareError("not-found") from None
        except PrescriptionFileMissing:
            raise rules.invalid("fileId", "not-found") from None
        return {"prescription": await self._prescription_view(record)}

    async def delete_prescription(
        self, actor: Actor, prescription_id: str, body: Mapping[str, Any]
    ) -> dict[str, Any]:
        self.writer(actor)
        rid = _request_id(body)
        done = await self._replayed(rid)
        if done is not None:
            return await self._prescription_replay(done)
        current = await self._prescription(prescription_id)
        await self._resident(current.resident_id, writable=True)
        version = _version(body)
        if current.version != version:
            raise CareError("prescription-changed", version=current.version)
        now = self.clock()
        event = self._event(
            "prescription_deleted",
            actor,
            now,
            _prescription_name(current.state.doctor),
            rid,
            version=version + 1,
        )
        try:
            record = await self.store.delete_prescription(
                current.id, expected_version=version, at=now, actor_name=actor.name, event=event
            )
        except RequestReplayed as replay:
            return await self._prescription_replay(replay.record.event)
        except PrescriptionInUse:
            raise CareError("prescription-in-use") from None
        except PrescriptionConflict as conflict:
            raise CareError("prescription-changed", version=conflict.current.version) from None
        except PrescriptionNotFound:
            raise CareError("not-found") from None
        return {"prescription": await self._prescription_view(record)}

    async def read_file(self, actor: Actor, prescription_id: str) -> tuple[str, bytes]:
        """FR-003: os três perfis veem o arquivo; a receita excluída deixa de servi-lo."""
        record = await self._prescription(prescription_id)
        file = await self.store.get_file(record.file_id)
        if file is None:
            raise CareError("not-found")
        try:
            content = await self._files().get(object_key(record.resident_id, file.id))
        except StoredFileMissing:
            raise CareError("not-found") from None
        return file.content_type, content

    # Grade do mês (US5, logic/doses.md §8) ----------------------------------------------------
    async def grid(self, actor: Actor, resident_id: str, month: str | None) -> dict[str, Any]:
        resident = await self._resident(resident_id)
        now, today = self._today()
        if month is None:
            first = today.replace(day=1)
        else:
            try:
                if len(month) != 7:
                    raise ValueError
                first = datetime.strptime(month, "%Y-%m").date()
            except ValueError:
                raise rules.invalid("month", "invalid") from None
        await self._ensure(now)
        days = doses.month_days(first)
        tasks = await self.tasks.tasks.doses(resident.id, start=days[0], end=days[-1])
        # a dose do último dia pode ser registrada até o fim do dia seguinte (janela da 012)
        records = await self.store.administrations_for_resident(
            resident.id,
            since=day_bounds(days[0])[0],
            until=day_bounds(days[-1] + timedelta(days=2))[1],
        )

        def entry(record: AdministrationRecord) -> dict[str, Any]:
            route = next(m.state.route for m in meds if m.id == record.medication_id)
            may = (
                (record.actor_id == actor.id or actor.can_edit)
                and self.may_record(actor, route)
                and self._correctable(record, today)
            )
            return {**rules.administration_view(record), "canCorrect": may}

        meds = await self.store.list_for_resident(resident.id)
        return {
            "month": days[0].strftime("%Y-%m"),
            "days": len(days),
            "today": today.isoformat(),
            "resident": await self._person(actor, resident.id),
            "rows": doses.grid(meds, tasks, records, days[0], now, entry=entry),
        }

    # Doses (US2, logic/doses.md §4 a §6) ------------------------------------------------------
    async def _person(self, actor: Actor, resident_id: str) -> dict[str, Any]:
        """Identificação para os popups e a grade. A acomodação segue a visibilidade do cadastro
        (006): item oculto nunca sai do servidor."""
        store = self.residents.store
        resident = await store.get_resident(resident_id)
        if resident is None:
            return {"id": resident_id, "name": "", "photo": None, "room": None}
        room = None
        if "room" not in hidden_for(actor.role, await store.get_hidden()):
            room = resident.data.get("room") or None
        return {
            "id": resident_id,
            "name": resident.data.get("name") or "",
            "photo": await _photo(store, resident_id),
            "room": room,
        }

    async def _dose_view(self, task: TaskRecord, actor: Actor) -> dict[str, Any]:
        now, today = self._today()
        med = await self.store.get(task.medication_id or "")
        if med is None:
            raise CareError("not-found")
        person = await self._person(actor, task.resident_id)
        chain = await self.store.administrations_of_task(task.id)
        current = next((a for a in chain if a.replaced_by_id is None), None)
        previous = [a for a in chain if a.replaced_by_id is not None]
        previous.sort(key=lambda a: a.recorded_at, reverse=True)
        status = task_status(task, now)
        held = task.lock if lock_active(task, now) else None
        mine = held is not None and held.holder_id == actor.id
        may = self.may_record(actor, med.state.route)

        open_ = window_open(task, now) and task.day <= today
        free = status in ("pending", "late") or (status == "in_progress" and mine)
        can_record = free and open_ and may and task.status == "pending"
        can_correct = (
            current is not None
            and (current.actor_id == actor.id or actor.can_edit)
            and may
            and self._correctable(current, today)
        )
        state = med.state
        return {
            "taskId": task.id,
            "date": task.day.isoformat(),
            "time": hhmm(task.time),
            "status": status,
            "version": task.version,
            "resident": person,
            "medication": {
                "id": med.id,
                "name": state.name,
                "strength": state.strength,
                "form": state.form,
                "route": state.route,
                "dose": state.dose,
                "doseVariable": state.dose_variable,
                "doseUnit": state.dose_unit,
                "doseRule": state.dose_rule,
                "guidance": state.guidance,
                "nurseOnly": rules.nurse_only(state.route, self.caregiver_routes),
            },
            "holder": None
            if held is None
            else {"name": held.holder_name, "since": rules.moment(held.started_at)},
            "mine": mine,
            "record": None if current is None else rules.administration_view(current),
            "previous": [rules.administration_view(a) for a in previous],
            "permissions": {
                "mayRecord": may,  # pela via: separa o bloqueio do prazo encerrado
                "canStart": can_record,
                "canRecord": can_record,
                "canCorrect": can_correct,
                "canRelease": status == "in_progress" and (mine or actor.can_edit),
            },
        }

    @staticmethod
    def _correctable(record: AdministrationRecord, today: date) -> bool:
        """FR-020: até o fim do dia seguinte ao previsto (no prn, ao informado), para todos."""
        base = record.scheduled_at if record.scheduled_at is not None else record.given_at
        return today <= local_now(base).date() + timedelta(days=1)

    async def dose(self, actor: Actor, task_id: str) -> dict[str, Any]:
        task = await self._dose_task(task_id)
        return {"dose": await self._dose_view(task, actor)}

    def _outcome(self, body: Mapping[str, Any], med: MedRecord, *, given: bool) -> dict[str, Any]:
        """Dose aplicada e motivo (020), nesta ordem, antes da observação (logic/doses.md §2)."""
        amount = rules.parse_applied(body.get("appliedDose"), med.state, given=given)
        reason = rules.parse_skip_reason(
            body.get("reason"), given=given, required=self.require_reason
        )
        return {
            "applied_amount": amount,
            "applied_unit": None if amount is None else med.state.dose_unit,
            "reason": reason,
        }

    def _note(self, body: Mapping[str, Any], *, required: bool) -> str | None:
        note = rules.text(body.get("note"), "note", limit=NOTE_MAX, required=False)
        if required and note is None:
            raise rules.invalid("note", "required")
        return note

    async def record(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._dose_task(task_id)
        med = await self.store.get(task.medication_id or "")
        if med is None:
            raise CareError("not-found")
        if not self.may_record(actor, med.state.route):
            raise CareError("forbidden")  # papel e via antes de ler o corpo
        body = await read()
        rid = _request_id(body)
        if await self.store.find_administration(rid) is not None:
            return {"dose": await self._dose_view(await self._dose_task(task.id), actor)}
        now, today = self._today()
        if not window_open(task, now) or task.day > today:
            raise CareError("window-closed")
        administered = _administered(body)
        outcome = self._outcome(body, med, given=administered)
        note = self._note(body, required=not administered)
        new = NewAdministration(
            medication_id=med.id,
            resident_id=task.resident_id,
            task_id=task.id,
            scheduled_at=task.scheduled_at,
            given_at=now,
            outcome="given" if administered else "not_given",
            note=note,
            actor_id=actor.id,
            actor_name=actor.name,
            recorded_at=now,
            snapshot=_snapshot(med),  # o estado ATUAL, nunca o da reserva (FR-018)
            request_id=rid,
            **outcome,
        )
        event = self._event("dose_recorded", actor, now, rules.med_name(med.state), rid)
        try:
            await self.store.record_dose(task.id, new, now=now, ttl=LOCK_TTL, event=event)
        except RequestReplayed:
            pass
        except TaskTaken as taken:
            lock = taken.current.lock
            assert lock is not None
            raise CareError(
                "task-taken",
                holder={"name": lock.holder_name},
                since=rules.moment(lock.started_at),
            ) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        return {"dose": await self._dose_view(await self._dose_task(task.id), actor)}

    @staticmethod
    def _within_period(med: MedRecord, given_at: datetime) -> None:
        """FR-021: o "se necessário" vale pelo horário em que foi dado, dentro do período do
        medicamento (antes do início não; depois do fim ou do encerramento, também não)."""
        outside = rules.outside_period(med, given_at)
        if outside == "before-start":
            raise rules.invalid("givenAt", "before-med-start")
        if outside == "ended":
            raise CareError("medication-ended")

    async def _correction_result(
        self, record: AdministrationRecord, actor: Actor
    ) -> dict[str, Any]:
        dose = None
        if record.task_id is not None:
            dose = await self._dose_view(await self._dose_task(record.task_id), actor)
        return {"administration": rules.administration_view(record), "dose": dose}

    async def correct(
        self, actor: Actor, administration_id: str, read: BodyReader
    ) -> dict[str, Any]:
        canonical = _uuid(administration_id)
        current = await self.store.get_administration(canonical) if canonical else None
        if current is None:
            raise CareError("not-found")
        med = await self.store.get(current.medication_id)
        if med is None:
            raise CareError("not-found")
        if current.actor_id != actor.id and not actor.can_edit:
            raise CareError("forbidden")
        if not self.may_record(actor, med.state.route):
            raise CareError("forbidden")
        body = await read()
        rid = _request_id(body)
        replayed = await self.store.find_administration(rid)
        if replayed is not None:
            return await self._correction_result(replayed, actor)
        if current.replaced_by_id is not None:
            raise CareError("administration-changed")
        now, today = self._today()
        if not self._correctable(current, today):
            raise CareError("window-closed")
        administered = _administered(body)
        prn = current.task_id is None
        outcome = self._outcome(body, med, given=administered)
        note = self._note(body, required=prn or not administered)
        given_at = current.given_at
        if prn and body.get("givenAt") is not None:
            given_at = _given_at(body.get("givenAt"), now)
            self._within_period(med, given_at)
        new = NewAdministration(
            medication_id=med.id,
            resident_id=current.resident_id,
            task_id=current.task_id,
            scheduled_at=current.scheduled_at,
            given_at=given_at,
            outcome="given" if administered else "not_given",
            note=note,
            actor_id=actor.id,
            actor_name=actor.name,
            recorded_at=now,
            snapshot=_snapshot(med),
            request_id=rid,
            replaces_id=current.id,
            **outcome,
        )
        event = self._event("dose_corrected", actor, now, rules.med_name(med.state), rid)
        try:
            record = await self.store.correct(current.id, new, now=now, event=event)
        except RequestReplayed:
            found = await self.store.find_administration(rid)
            if found is None:
                raise
            record = found
        except AdministrationChanged:
            raise CareError("administration-changed") from None
        return await self._correction_result(record, actor)

    async def record_prn(
        self, actor: Actor, medication_id: str, read: BodyReader
    ) -> tuple[dict[str, Any], bool]:
        """FR-021/FR-022: "se necessário" pela aba, sem tarefa e sem bloquear pelo intervalo."""
        med = await self._med(medication_id)
        if not self.may_record(actor, med.state.route):
            raise CareError("forbidden")
        body = await read()
        rid = _request_id(body)
        replayed = await self.store.find_administration(rid)
        if replayed is not None:
            return {"administration": rules.administration_view(replayed)}, False
        await self._resident(med.resident_id, writable=True)
        now = self.clock()
        if med.state.kind != "prn":
            raise rules.invalid("kind", "scheduled")
        given_at = _given_at(body.get("givenAt"), now)
        self._within_period(med, given_at)
        outcome = self._outcome(body, med, given=True)
        note = self._note(body, required=True)
        new = NewAdministration(
            medication_id=med.id,
            resident_id=med.resident_id,
            task_id=None,
            scheduled_at=None,
            given_at=given_at,
            outcome="given",
            note=note,
            actor_id=actor.id,
            actor_name=actor.name,
            recorded_at=now,
            snapshot=_snapshot(med),
            request_id=rid,
            **outcome,
        )
        event = self._event("prn_recorded", actor, now, rules.med_name(med.state), rid)
        try:
            record = await self.store.record_prn(new, event=event)
        except RequestReplayed:
            found = await self.store.find_administration(rid)
            if found is None:
                raise
            return {"administration": rules.administration_view(found)}, False
        return {"administration": rules.administration_view(record)}, True


def day_bounds(day: date) -> tuple[datetime, datetime]:
    """[00:00 do dia, 00:00 do dia seguinte) no fuso da casa."""
    return house_instant(day, time(0, 0)), house_instant(day + timedelta(days=1), time(0, 0))
