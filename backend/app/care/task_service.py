"""Rotina (012): sincronização das tarefas e casos de uso. Sem FastAPI nem psycopg.

Regras em .sdd/specs/012-rotina-cuidados/logic/tasks.md e logic/record.md; formato em
contracts/routine-api.md. A geração é por recuperação determinística (D-004): `TaskSync.ensure`
gera os dias que faltam até hoje com o estado atual, e TODA mudança que afeta a geração chama
`ensure` ANTES de gravar e `reconcile_*` DEPOIS (ganchos na associação e no arquivamento).

Ordem das checagens numa ação: tarefa existe → permissão de papel/autor (antes de ler o corpo) →
`requestId` com reenvio → janela → validação do corpo → escrita condicional no store.
"""

import base64
import re
import uuid
from collections.abc import Awaitable, Callable, Collection, Mapping, Sequence
from datetime import date, datetime, time, timedelta
from typing import Any, Protocol

from app.care.assignment_models import AssignmentRecord
from app.care.assignment_store import AssignmentStore
from app.care.definitions import field_view
from app.care.models import CareEvent, CareEventType, Definition
from app.care.record import (
    FREE_ACTIVITY,
    RecordError,
    alerts,
    changes,
    parse_reason,
    parse_skip,
    parse_title,
    parse_values,
)
from app.care.routine import (
    LOCK_TTL,
    PausePeriod,
    desired_tasks,
    house_instant,
    in_pause,
    late_record,
    lock_active,
    occurrences_on,
    task_status,
    window_open,
)
from app.care.routine_state import (
    RoutinePause,
    RoutineStateStore,
    new_pause_id,
    pause_end,
    periods,
)
from app.care.schedule import hhmm, local_now, summary
from app.care.service import Actor, CareError
from app.care.shifts import ShiftStore, shift_json, shift_of
from app.care.store import CareStore, RequestReplayed
from app.care.summary import summarize
from app.care.task_models import NewAdhocTask, NewTask, TaskRecord
from app.care.task_store import (
    NotHolder,
    TaskClosed,
    TaskConflict,
    TaskNotFound,
    TaskStore,
    TaskTaken,
)
from app.care.variable_store import VariableStore
from app.care.variables import Catalog, observations_of
from app.residents.models import ResidentRecord
from app.residents.store import ResidentsStore

ResidentsSource = Callable[[], ResidentsStore | None]
BodyReader = Callable[[], Awaitable[Mapping[str, Any]]]
RECORDS_LIMIT = 20
RECORDS_MAX = 50
ADHOC_DAYS = 60  # FR-041: "mais tarde" até hoje + 60 dias
ARCHIVED_REASON = "Residente arquivado"
_HHMM = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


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


def _note_version(body: Mapping[str, Any]) -> int:
    """013: `noteVersion` da tela (começa em 0, ao contrário de `version`)."""
    value = body.get("version")
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise CareError("invalid-field", field="version", reason="invalid")
    return value


NOTE_LIMIT = 500  # o mesmo das observações da associação (011)


def _note_text(raw: Any) -> str | None:
    """013: mesma normalização das observações da associação (`schedule._notes`)."""
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise CareError("invalid-field", field="text", reason="invalid")
    text = " ".join(raw.split())
    if len(text) > NOTE_LIMIT:
        raise CareError("invalid-field", field="text", reason="too-long")
    return text or None


def _invalid(error: RecordError) -> CareError:
    return CareError("invalid-field", field=error.field, reason=error.reason)


def moment(value: datetime) -> str:
    """Instante -> `YYYY-MM-DDTHH:MM` local da casa (formato da API)."""
    return local_now(value).strftime("%Y-%m-%dT%H:%M")


def _cursor(record: TaskRecord) -> str:
    assert record.done_at is not None
    raw = f"{record.done_at.isoformat()}|{record.id}".encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _parse_cursor(raw: str | None) -> tuple[datetime, str] | None:
    if raw is None:
        return None
    try:
        text = base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)).decode()
        at, task_id = text.split("|")
        parsed = datetime.fromisoformat(at)
    except ValueError, UnicodeDecodeError:
        raise CareError("invalid-field", field="before", reason="invalid") from None
    if parsed.tzinfo is None or _uuid(task_id) is None:
        raise CareError("invalid-field", field="before", reason="invalid")
    return parsed, task_id


# Ganchos de outras origens de tarefa (017, D-001) ------------------------------------------
# `app.care` não importa a medicação: ela injeta estes objetos pelo runtime dela.
class TaskSource(Protocol):
    """Outra origem de tarefas além das associações (017: doses de medicamento)."""

    async def desired(self, day: date, pauses: Sequence[PausePeriod]) -> list[NewTask]:
        """Tarefas desejadas do dia, desde a criação de cada origem (geração por recuperação)."""
        ...

    async def reconcile_resident(self, resident_id: str, now: datetime) -> None: ...

    async def reconcile_all(self, now: datetime) -> None: ...


class DoseHooks(Protocol):
    """O que a Rotina precisa saber de uma dose sem conhecer a medicação."""

    async def blocks(self, medication_ids: Collection[str]) -> Mapping[str, dict[str, Any]]:
        """Bloco `medication` atual de cada medicamento, com UMA consulta por lista:
        `{id, name, strength, dose, route, form, nurseOnly}`; `nurseOnly` = a via atual está
        fora das vias do cuidador (FR-019)."""
        ...

    # Opcional (020, D-012), lido com `getattr`: `dose_records(task_ids)` -> por tarefa,
    # `{applied?, reason?}` do registro vigente.


def _dose_name(block: Mapping[str, Any] | None) -> str:
    """Nome do medicamento para eventos e ordenação ("Losartana potássica 50 mg")."""
    if not block:
        return ""
    return f"{block['name']} {block['strength']}".strip()


# Sincronização (D-004) -----------------------------------------------------------------------
class TaskSync:
    """Geração por recuperação e reconciliação depois das mudanças (logic/tasks.md)."""

    def __init__(
        self,
        tasks: TaskStore,
        assignments: AssignmentStore,
        *,
        residents: ResidentsSource,
        state: RoutineStateStore | None = None,
    ) -> None:
        self.tasks = tasks
        self.assignments = assignments
        self._residents = residents
        self.state = state  # pausa geral e dias não gerados (US8)
        self.sources: list[TaskSource] = []  # 017: doses de medicamento (módulo ligado)

    def residents_store(self) -> ResidentsStore:
        store = self._residents()
        if store is None:
            raise CareError("residents-unavailable")
        return store

    async def pauses(self) -> Sequence[PausePeriod]:
        return periods(await self.state.pauses()) if self.state is not None else ()

    async def live(self) -> list[tuple[ResidentRecord, AssignmentRecord]]:
        """Associações vivas de residentes ativos (N+1, uma vez por dia: R-004)."""
        store = self.residents_store()
        found = []
        for resident in await store.list_residents(archived=False):
            for record in await self.assignments.list_for_resident(resident.id):
                found.append((resident, record))
        return found

    async def ensure(self, now: datetime) -> None:
        today = local_now(now).date()
        last = await self.tasks.last_materialized()
        if last is not None and last >= today:
            return
        live = await self.live()
        if last is not None:
            start = last + timedelta(days=1)
        else:
            created = [local_now(a.created_at).date() for _r, a in live]
            start = min(created, default=today)
        # D-014: só ontem e hoje (janela de registro aberta); os anteriores ficam "não gerados",
        # sem tarefas, para não virarem uma pilha de Atrasados.
        first = max(start, today - timedelta(days=1))
        if start < first and self.state is not None:
            skipped = [start + timedelta(days=n) for n in range((first - start).days)]
            await self.state.mark_not_generated(skipped, at=now)
        pauses = await self.pauses()
        day = first
        while day <= today:
            wanted = [
                task
                for _resident, record in live
                for task in desired_tasks(record, day, after=record.created_at, pauses=pauses)
            ]
            for source in self.sources:
                wanted += await source.desired(day, pauses)
            await self.tasks.materialize(day, wanted, at=now)
            day += timedelta(days=1)

    async def reconcile_assignment(
        self, assignment_id: str, record: AssignmentRecord | None, now: datetime
    ) -> None:
        """Depois de mudar a associação (`record` None = excluída)."""
        desired = []
        if record is not None:
            resident = await self.residents_store().get_resident(record.resident_id)
            if resident is not None and not resident.archived:
                today = local_now(now).date()
                desired = desired_tasks(record, today, after=now, pauses=await self.pauses())
        await self.tasks.reconcile(assignment_id, after=now, now=now, ttl=LOCK_TTL, desired=desired)

    async def reconcile_resident(self, resident_id: str, now: datetime) -> None:
        """Depois de arquivar ou reativar o residente (FR-028)."""
        for record in await self.assignments.list_for_resident(resident_id):
            await self.reconcile_assignment(record.id, record, now)
        for source in self.sources:
            await source.reconcile_resident(resident_id, now)

    async def reconcile_all(self, now: datetime) -> None:
        """Depois de pausar ou retomar a Rotina de todos (US8)."""
        for _resident, record in await self.live():
            await self.reconcile_assignment(record.id, record, now)
        for source in self.sources:
            await source.reconcile_all(now)


class ArchiveHook:
    """Observador do arquivamento do residente (006 → 012), ligado em `main.py`."""

    def __init__(self, service: TaskService) -> None:
        self.service = service

    async def before_archive(self, resident_id: str) -> None:
        await self.service.sync.ensure(self.service.clock())

    async def after_archive(self, resident_id: str, actor: Any) -> None:
        now = self.service.clock()
        await self.service.sync.reconcile_resident(resident_id, now)
        await self.service.cancel_adhoc_of(resident_id, actor, now)


# Casos de uso -----------------------------------------------------------------------------
class TaskService:
    def __init__(
        self,
        sync: TaskSync,
        care: CareStore,
        *,
        ready: Callable[[], Awaitable[None]],
        clock: Callable[[], datetime],
        variables: VariableStore | None = None,
        shifts: ShiftStore | None = None,
    ) -> None:
        self.shifts = shifts  # 020 (US4); None = desligado, a Rotina fica como antes (D-009)
        self.sync = sync
        self.tasks = sync.tasks
        self.care = care
        self._ready = ready
        self.clock = clock
        self.variables = variables  # 015; None = formulários da 010, sem observações (D-009)
        # 017: ganchos da medicação; None = módulo desligado, e as doses somem da Rotina (FR-030)
        self.doses: DoseHooks | None = None

    # Apoio ----------------------------------------------------------------------------------
    async def _task(self, task_id: str) -> TaskRecord:
        self.sync.residents_store()
        canonical = _uuid(task_id)
        record = await self.tasks.get(canonical) if canonical else None
        if record is None or (record.kind == "medication" and self.doses is None):
            raise CareError("not-found")
        return record

    def _visible(self, tasks: Sequence[TaskRecord]) -> list[TaskRecord]:
        """Sem a medicação ligada, as doses gravadas não aparecem (FR-030)."""
        if self.doses is not None:
            return list(tasks)
        return [t for t in tasks if t.kind != "medication"]

    @staticmethod
    def _not_dose(task: TaskRecord) -> None:
        """As ações de cuidado da 012 não registram dose: ela tem regra de via (D-007)."""
        if task.kind == "medication":
            raise CareError("medication-dose")

    @staticmethod
    def _may_record(actor: Actor, block: Mapping[str, Any] | None) -> bool:
        """FR-019: gestor e enfermeiro, ou a via atual está entre as do cuidador."""
        return actor.can_edit or (block is not None and not block.get("nurseOnly", True))

    def _dose_block(self, task: TaskRecord, names: _Names) -> dict[str, Any] | None:
        base = names.medications.get(task.medication_id or "")
        if base is None:
            return None
        note = task.skip_note if task.status == "skipped" else None
        return {**base, "note": note}

    async def _recorded(self, task: TaskRecord) -> Definition:
        """A definição como foi gravada na versão da tarefa."""
        if task.template_id is None:
            return FREE_ACTIVITY
        version = await self.care.get_version(task.template_id, task.template_version)
        if version is None:
            raise CareError("not-found")
        return version.definition

    async def _resolved(self, task: TaskRecord, recorded: Definition) -> Definition:
        """015: nome, unidade, faixa e alternativas da variável atual, também nas versões antigas
        (FR-019). A concluída mantém as alternativas que já usa, mesmo desativadas."""
        if self.variables is None or task.template_id is None:
            return recorded
        catalog = await Catalog.load(self.variables)
        return catalog.resolve(recorded, task.template_id, task.values)

    async def _definition(self, task: TaskRecord) -> Definition:
        return await self._resolved(task, await self._recorded(task))

    def _event(
        self,
        type_: CareEventType,
        actor: Actor,
        at: datetime,
        task: TaskRecord,
        name: str,
        request_id: str | None,
    ) -> CareEvent:
        return CareEvent(
            type=type_,
            at=at,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=task.template_id,
            template_name=name,
            version=task.template_version,
            request_id=request_id,
            resident_id=task.resident_id,
            assignment_id=task.assignment_id,
            task_id=task.id,
            medication_id=task.medication_id,
        )

    async def _names(self, tasks: Sequence[TaskRecord]) -> _Names:
        names = _Names()
        store = self.sync.residents_store()
        people = {t.resident_id for t in tasks}
        residents = await _many(store, "residents_by_id", store.get_resident, people)
        names.photos = await _photos(store, residents)
        for resident_id in people:
            resident = residents.get(resident_id)
            names.residents[resident_id] = (resident.data.get("name") or "") if resident else ""
        wanted = {t.assignment_id for t in tasks if t.assignment_id}
        assignments = self.sync.assignments
        found = await _many(assignments, "assignments_by_id", assignments.get, wanted)
        for assignment_id in wanted:
            record = found.get(assignment_id)
            names.periods[assignment_id] = summary(record.state.schedules) if record else None
            names.notes[assignment_id] = _notes(record.state.notes) if record else None
        for key in {(t.template_id, t.template_version) for t in tasks if t.template_id}:
            version = await self.care.get_version(*key)
            names.templates[key] = version.definition.name if version else ""
        medications = {t.medication_id for t in tasks if t.medication_id}
        if medications and self.doses is not None:
            names.medications = dict(await self.doses.blocks(medications))
        records = getattr(self.doses, "dose_records", None)
        done = [t.id for t in tasks if t.medication_id and t.status in ("completed", "skipped")]
        if records is not None and done:
            names.dose_records = dict(await records(done))
        return names

    def _row(self, task: TaskRecord, names: _Names, actor: Actor, now: datetime) -> dict:
        status = task_status(task, now)
        held = task.lock if lock_active(task, now) else None
        mine = held is not None and held.holder_id == actor.id
        today = local_now(now).date()
        startable = (
            status in ("pending", "late") or (status == "in_progress" and mine)
        ) and task.day <= today
        free = task.template_id is None
        assignment_notes = names.notes.get(task.assignment_id) if task.assignment_id else None
        dose = task.kind == "medication"
        block = self._dose_block(task, names) if dose else None
        if dose and not self._may_record(actor, block):
            startable = False  # FR-019: a via restrita nem abre para o cuidador
        row = {
            "id": task.id,
            "date": task.day.isoformat(),
            "time": hhmm(task.time),
            "resident": {
                "id": task.resident_id,
                "name": names.residents.get(task.resident_id, ""),
                # Rotina no celular (protótipo rotina-celular-v2): a foto é sempre visível (006)
                "photo": names.photos.get(task.resident_id),
            },
            "assignmentId": task.assignment_id,
            "kind": task.kind,
            "template": None
            if free
            else {
                "id": task.template_id,
                "name": names.templates.get((task.template_id, task.template_version), ""),
                "version": task.template_version,
            },
            "title": task.title,
            "period": names.periods.get(task.assignment_id) if task.assignment_id else None,
            # 013: a observação que vale (a deste horário, senão a da associação viva)
            "notes": task.note if task.note is not None else assignment_notes,
            "taskNote": None
            if task.note is None
            else {
                "by": {"name": task.note_by_name},
                "at": moment(task.note_at) if task.note_at else None,
                "replaces": assignment_notes is not None,
            },
            "status": status,
            "alert": bool(task.alerts),
            "lateRecord": task.status == "completed"
            and task.done_at is not None
            and late_record(task, task.done_at),
            "holder": None
            if held is None
            else {"name": held.holder_name, "since": moment(held.started_at)},
            "mine": mine,
            "canStart": startable and window_open(task, now),
            "addedBy": None if task.added_by_name is None else {"name": task.added_by_name},
            "cancelReason": task.cancel_reason,
        }
        if dose:  # 017: só nas linhas de dose (as outras ficam iguais às da 012)
            may = self._may_record(actor, block)
            row["medication"] = None if block is None else {**block, "mayRecord": may}
            if task.id in names.dose_records:  # 020: dose aplicada e motivo
                row["doseRecord"] = names.dose_records[task.id]
        return row

    def _senior(self, actor: Actor) -> bool:
        return actor.can_edit  # gestor e enfermeiro

    async def _detail(self, task: TaskRecord, actor: Actor, now: datetime) -> dict[str, Any]:
        names = await self._names([task])
        row = self._row(task, names, actor, now)
        if task.kind == "medication":
            return self._dose_detail(task, row, actor)
        definition = await self._definition(task)
        status = row["status"]
        author = task.done_by_id == actor.id
        open_ = window_open(task, now) and task.day <= local_now(now).date()
        free_or_mine = status in ("pending", "late") or (status == "in_progress" and row["mine"])
        corrections = [
            {
                "at": moment(c.at),
                "by": {"name": c.actor_name},
                "changes": changes(definition, c.before, c.after),
            }
            for c in await self.tasks.corrections(task.id)
        ]
        record = None
        if task.status == "completed":
            assert task.done_at is not None
            record = {
                "values": dict(task.values or {}),
                "alerts": dict(task.alerts),
                "by": {"name": task.done_by_name},
                "at": moment(task.done_at),
                "lateRecord": late_record(task, task.done_at),
            }
        skip = None
        if task.status == "skipped":
            assert task.done_at is not None
            skip = {
                "reason": task.skip_reason,
                "note": task.skip_note,
                "by": {"name": task.done_by_name},
                "at": moment(task.done_at),
            }
        return {
            "task": {
                **row,
                "version": task.version,
                "fields": [field_view(f) for f in definition.fields],
                "record": record,
                "skip": skip,
                "corrections": corrections,
                # 013: versão da observação deste horário e a orientação que valia (FR-012)
                "noteVersion": task.note_version,
                "guidance": None
                if task.guidance_text is None
                else {"text": task.guidance_text, "source": task.guidance_source},
                "permissions": {
                    "canStart": row["canStart"],
                    "canComplete": free_or_mine and open_,
                    "canSkip": free_or_mine,
                    "canRelease": status == "in_progress" and (row["mine"] or self._senior(actor)),
                    "canCorrect": task.status == "completed" and (author or self._senior(actor)),
                    "canUndoSkip": task.status == "skipped"
                    and (author or self._senior(actor))
                    and open_,
                    "canCancel": task.kind == "adhoc"
                    and free_or_mine
                    and (task.added_by_id == actor.id or self._senior(actor)),
                    "canEditNote": self._senior(actor) and task.status == "pending" and open_,
                },
            }
        }

    def _dose_detail(self, task: TaskRecord, row: dict[str, Any], actor: Actor) -> dict[str, Any]:
        """017: a dose abre pela tela da medicação (`GET /api/medication/doses/{id}`); aqui só a
        linha, sem formulário e sem nenhuma ação de registro da 012 (logic/doses.md §2)."""
        status = row["status"]
        return {
            "task": {
                **row,
                "version": task.version,
                "fields": [],
                "record": None,
                "skip": None,
                "corrections": [],
                "noteVersion": task.note_version,
                "guidance": None,
                "permissions": {
                    "canStart": row["canStart"],
                    "canComplete": False,
                    "canSkip": False,
                    "canRelease": status == "in_progress" and (row["mine"] or self._senior(actor)),
                    "canCorrect": False,
                    "canUndoSkip": False,
                    "canCancel": False,
                    "canEditNote": False,
                },
            }
        }

    async def _replay(self, request_id: str, actor: Actor) -> dict[str, Any] | None:
        done = await self.care.find_request(request_id)
        if done is None or done.event.task_id is None:
            return None
        return await self._detail(await self._task(done.event.task_id), actor, self.clock())

    def _taken(self, current: TaskRecord) -> CareError:
        lock = current.lock
        assert lock is not None
        return CareError(
            "task-taken", holder={"name": lock.holder_name}, since=moment(lock.started_at)
        )

    def _window(self, task: TaskRecord, now: datetime) -> None:
        if not window_open(task, now) or task.day > local_now(now).date():
            raise CareError("window-closed")

    # Leitura --------------------------------------------------------------------------------
    async def routine(self, actor: Actor, raw_date: str | None) -> dict[str, Any]:
        self.sync.residents_store()
        now = self.clock()
        today = local_now(now).date()
        if raw_date is None:
            day = today
        else:
            try:
                day = date.fromisoformat(raw_date)
            except ValueError:
                raise CareError("invalid-field", field="date", reason="invalid") from None
        await self._ready()
        await self.sync.ensure(now)
        stored = self._visible(await self.tasks.list_day(day))
        forecast = day > today
        names = await self._names(stored)
        rows = [self._row(t, names, actor, now) for t in stored]
        if forecast:
            rows += await self._forecast(day)
            rows.sort(key=lambda r: (r["time"], r["resident"]["name"]))
        counts = {"pending": 0, "late": 0, "inProgress": 0, "done": 0, "skipped": 0, "cancelled": 0}
        key = {"in_progress": "inProgress"}
        for row in rows:
            counts[key.get(row["status"], row["status"])] += 1
        state = self.sync.state
        not_generated = state is not None and not forecast and await state.not_generated(day)
        grouped = {} if self.shifts is None else {"shifts": await self._place(rows, day)}
        return {
            **grouped,
            "date": day.isoformat(),
            "today": today.isoformat(),
            "forecast": forecast,
            "tasks": rows,
            "counts": counts,
            "pause": await self._pause_on(day),
            "notGenerated": not_generated,
            # fora de `permissions`: o contrato us1 (travado antes da US8) compara aquele objeto
            # por igualdade (R-015)
            "canPause": actor.role == "gestor",
            "permissions": {"canRelease": self._senior(actor), "canAssign": actor.can_edit},
        }

    async def _place(self, rows: list[dict[str, Any]], day: date) -> list[dict[str, str]]:
        """020 (FR-023): com plantões, cada linha diz o plantão e o DIA dele pela hora prevista."""
        assert self.shifts is not None
        config = await self.shifts.current()
        for row in rows:
            found = shift_of(config.shifts, day, time.fromisoformat(row["time"]))
            if found is not None:
                row["shift"] = {"key": found[0].key, "day": found[1].isoformat()}
        return [shift_json(shift) for shift in config.shifts]

    async def routine_summary(self, actor: Actor, raw_day: str | None) -> dict[str, Any]:
        """014: números e colunas por hora do painel da Visão geral. Só leitura; qualquer perfil
        logado lê (sem identificar residente, cuidado ou tarefa)."""
        self.sync.residents_store()
        now = self.clock()
        today = local_now(now).date()
        if raw_day in (None, "today"):
            name, day = "today", today
        elif raw_day == "yesterday":
            name, day = "yesterday", today - timedelta(days=1)
        else:
            raise CareError("invalid-field", field="day", reason="invalid")
        await self._ready()
        await self.sync.ensure(now)
        body = summarize(self._visible(await self.tasks.list_day(day)), now)
        pause = None
        previous_late = None
        if name == "today":
            found = await self._pause_on(today)
            pause = {"since": found["since"]} if found and found["active"] else None
            yesterday = self._visible(await self.tasks.list_day(today - timedelta(days=1)))
            previous_late = sum(1 for task in yesterday if task_status(task, now) == "late")
        return {
            "day": name,
            "date": day.isoformat(),
            "today": today.isoformat(),
            "nowAt": hhmm(local_now(now).time()) if name == "today" else None,
            "total": body["total"],
            "counts": body["counts"],
            "hours": body["hours"],
            "pause": pause,
            "previousLate": previous_late,
        }

    async def _pause_on(self, day: date) -> dict[str, Any] | None:
        """A faixa da pausa geral: a mais recente que cobre algum momento do dia (FR-039)."""
        if self.sync.state is None:
            return None
        start = house_instant(day, time(0, 0))
        end = house_instant(day + timedelta(days=1), time(0, 0))
        found = None
        for pause in await self.sync.state.pauses():
            until = pause_end(pause)
            if pause.started_at < end and (until is None or until > start):
                found = pause
        if found is None:
            return None
        now = self.clock()
        until = pause_end(found)
        return {
            "active": found.started_at <= now and (until is None or now < until),
            "since": moment(found.started_at),
            "by": {"name": found.started_by_name},
            "reason": found.reason,
            "resumeOn": found.resume_on.isoformat() if found.resume_on else None,
        }

    async def _forecast(self, day: date) -> list[dict[str, Any]]:
        pauses = await self.sync.pauses()
        rows = []
        live = await self.sync.live()
        versions: dict[tuple[str, int], str] = {}
        photos = await _photos(self.sync.residents_store(), {r.id for r, _record in live})
        for resident, record in live:
            key = (record.template_id, record.state.template_version)
            if key not in versions:
                found = await self.care.get_version(*key)
                versions[key] = found.definition.name if found else ""
            for moment_ in occurrences_on(record, day):
                if in_pause(house_instant(day, moment_), pauses):
                    continue
                rows.append(
                    {
                        "id": None,
                        "date": day.isoformat(),
                        "time": hhmm(moment_),
                        "resident": {
                            "id": resident.id,
                            "name": resident.data.get("name") or "",
                            "photo": photos[resident.id],
                        },
                        "assignmentId": record.id,
                        "kind": "scheduled",
                        "template": {
                            "id": record.template_id,
                            "name": versions[key],
                            "version": record.state.template_version,
                        },
                        "title": None,
                        "period": summary(record.state.schedules),
                        "notes": _notes(record.state.notes),
                        "taskNote": None,
                        "status": "pending",
                        "alert": False,
                        "lateRecord": False,
                        "holder": None,
                        "mine": False,
                        "canStart": False,
                        "addedBy": None,
                        "cancelReason": None,
                    }
                )
        if self.doses is not None:
            rows += await self._forecast_doses(day, pauses, photos)
        return rows

    async def _forecast_doses(
        self, day: date, pauses: Sequence[PausePeriod], photos: dict[str, str | None]
    ) -> list[dict[str, Any]]:
        """017: doses previstas de um dia futuro, no formato da linha, com `id: null`."""
        assert self.doses is not None
        wanted = [t for s in self.sync.sources for t in await s.desired(day, pauses)]
        wanted = [t for t in wanted if t.medication_id]
        if not wanted:
            return []
        store = self.sync.residents_store()
        blocks = await self.doses.blocks({t.medication_id for t in wanted if t.medication_id})
        people = {t.resident_id for t in wanted}
        residents = await _many(store, "residents_by_id", store.get_resident, people)
        photos = photos | await _photos(store, people - photos.keys())
        rows = []
        for new in wanted:
            resident = residents.get(new.resident_id)
            block = blocks.get(new.medication_id or "")
            rows.append(
                {
                    "id": None,
                    "date": day.isoformat(),
                    "time": hhmm(new.time),
                    "resident": {
                        "id": new.resident_id,
                        "name": (resident.data.get("name") or "") if resident else "",
                        "photo": photos[new.resident_id],
                    },
                    "assignmentId": None,
                    "kind": "medication",
                    "template": None,
                    "title": None,
                    "period": None,
                    "notes": None,
                    "taskNote": None,
                    "status": "pending",
                    "alert": False,
                    "lateRecord": False,
                    "holder": None,
                    "mine": False,
                    "canStart": False,
                    "addedBy": None,
                    "cancelReason": None,
                    "medication": None if block is None else {**block, "note": None},
                }
            )
        return rows

    async def task(self, actor: Actor, task_id: str) -> dict[str, Any]:
        task = await self._task(task_id)
        return await self._detail(task, actor, self.clock())

    async def records(
        self, actor: Actor, resident_id: str, *, before: str | None, limit: int | None
    ) -> dict[str, Any]:
        store = self.sync.residents_store()
        canonical = _uuid(resident_id)
        resident = await store.get_resident(canonical) if canonical else None
        if resident is None:
            raise CareError("not-found")
        size = RECORDS_LIMIT if limit is None else limit
        if not 1 <= size <= RECORDS_MAX:
            raise CareError("invalid-field", field="limit", reason="invalid")
        found = await self.tasks.records_for_resident(
            resident.id, before=_parse_cursor(before), limit=size + 1
        )
        page = found[:size]
        names = await self._names(page)
        items = []
        for task in page:
            assert task.done_at is not None
            items.append(
                {
                    "taskId": task.id,
                    "date": task.day.isoformat(),
                    "time": hhmm(task.time),
                    "kind": task.kind,
                    "template": None
                    if task.template_id is None
                    else {
                        "id": task.template_id,
                        "name": names.templates.get((task.template_id, task.template_version), ""),
                        "version": task.template_version,
                    },
                    "title": task.title,
                    "status": "done" if task.status == "completed" else "skipped",
                    "alert": bool(task.alerts),
                    "alerts": dict(task.alerts),
                    "by": {"name": task.done_by_name},
                    "at": moment(task.done_at),
                    "lateRecord": task.status == "completed" and late_record(task, task.done_at),
                    "skip": None
                    if task.status != "skipped"
                    else {"reason": task.skip_reason, "note": task.skip_note},
                }
            )
        nxt = _cursor(page[-1]) if len(found) > size and page else None
        return {"records": items, "next": nxt}

    # Ações ----------------------------------------------------------------------------------
    async def start(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._task(task_id)
        now = self.clock()  # sem corpo: iniciar e renovar não levam dados
        names = await self._names([task])
        if task.kind == "medication" and not self._may_record(actor, self._dose_block(task, names)):
            raise CareError("forbidden")  # FR-019: via fora das do cuidador, antes do store
        self._window(task, now)
        event = self._event("task_started", actor, now, task, _name(task, names), None)
        try:
            updated = await self.tasks.claim(
                task.id,
                actor_id=actor.id,
                actor_name=actor.name,
                now=now,
                ttl=LOCK_TTL,
                event=event,
            )
        except TaskTaken as taken:
            raise self._taken(taken.current) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        except TaskNotFound:
            raise CareError("not-found") from None
        return await self._detail(updated, actor, now)

    async def release(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._task(task_id)
        now = self.clock()
        held = task.lock if lock_active(task, now) else None
        if held is not None and held.holder_id != actor.id and not self._senior(actor):
            raise CareError("forbidden")
        try:
            updated = await self._free(
                actor, task, now, holder_id=None if self._senior(actor) else actor.id
            )
        except NotHolder:
            raise CareError("forbidden") from None
        return await self._detail(updated, actor, now)

    async def leave(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        """Fechar o popup: libera só a PRÓPRIA reserva, em qualquer perfil. Se ela já venceu e
        outra pessoa assumiu, nada muda (liberar a de outra pessoa é só o `release`, FR-016)."""
        task = await self._task(task_id)
        now = self.clock()
        try:
            task = await self._free(actor, task, now, holder_id=actor.id)
        except NotHolder:
            task = await self._task(task_id)
        return await self._detail(task, actor, now)

    async def _free(
        self, actor: Actor, task: TaskRecord, now: datetime, *, holder_id: str | None
    ) -> TaskRecord:
        names = await self._names([task])  # sem corpo
        event = self._event("task_released", actor, now, task, _name(task, names), None)
        try:
            return await self.tasks.release(
                task.id, holder_id=holder_id, now=now, ttl=LOCK_TTL, event=event
            )
        except TaskNotFound:
            raise CareError("not-found") from None

    async def complete(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._task(task_id)
        self._not_dose(task)
        body = await read()
        rid = _request_id(body)
        replayed = await self._replay(rid, actor)
        if replayed is not None:
            return replayed
        now = self.clock()
        self._window(task, now)
        recorded = await self._recorded(task)
        definition = await self._resolved(task, recorded)
        try:
            values = parse_values(definition, body.get("values"))
        except RecordError as error:
            raise _invalid(error) from None
        found = alerts(definition, values)
        observed: dict[str, Any] = {}  # só com as variáveis ligadas (D-008)
        if self.variables is not None:
            observed["observations"] = observations_of(definition, recorded, values, found)
        names = await self._names([task])
        event = self._event("task_completed", actor, now, task, _name(task, names), rid)
        try:
            updated = await self.tasks.complete(
                task.id,
                actor_id=actor.id,
                actor_name=actor.name,
                now=now,
                ttl=LOCK_TTL,
                values=values,
                alerts=found,
                event=event,
                **observed,
            )
        except RequestReplayed as replay:
            return await self._detail(await self._task(replay.record.event.task_id), actor, now)
        except TaskTaken as taken:
            raise self._taken(taken.current) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        return await self._detail(updated, actor, now)

    async def skip(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._task(task_id)
        self._not_dose(task)
        body = await read()
        rid = _request_id(body)
        replayed = await self._replay(rid, actor)
        if replayed is not None:
            return replayed
        try:
            reason, note = parse_skip(body)
        except RecordError as error:
            raise _invalid(error) from None
        now = self.clock()
        names = await self._names([task])
        event = self._event("task_skipped", actor, now, task, _name(task, names), rid)
        try:
            updated = await self.tasks.skip(
                task.id,
                actor_id=actor.id,
                actor_name=actor.name,
                now=now,
                ttl=LOCK_TTL,
                reason=reason,  # type: ignore[arg-type]
                note=note,
                event=event,
            )
        except RequestReplayed as replay:
            return await self._detail(await self._task(replay.record.event.task_id), actor, now)
        except TaskTaken as taken:
            raise self._taken(taken.current) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        return await self._detail(updated, actor, now)

    async def undo_skip(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._task(task_id)
        self._not_dose(task)
        if task.status == "skipped" and task.done_by_id != actor.id and not self._senior(actor):
            raise CareError("forbidden")
        body = await read()
        rid = _request_id(body)
        replayed = await self._replay(rid, actor)
        if replayed is not None:
            return replayed
        version = _version(body)
        if task.status != "skipped":
            raise CareError("task-closed")
        now = self.clock()
        self._window(task, now)
        names = await self._names([task])
        event = self._event("task_skip_undone", actor, now, task, _name(task, names), rid)
        try:
            updated = await self.tasks.undo_skip(
                task.id, expected_version=version, now=now, event=event
            )
        except RequestReplayed as replay:
            return await self._detail(await self._task(replay.record.event.task_id), actor, now)
        except TaskConflict as conflict:
            raise CareError("task-changed", version=conflict.current.version) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        return await self._detail(updated, actor, now)

    async def correct(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._task(task_id)
        self._not_dose(task)
        if task.status == "completed" and task.done_by_id != actor.id and not self._senior(actor):
            raise CareError("forbidden")
        body = await read()
        rid = _request_id(body)
        replayed = await self._replay(rid, actor)
        if replayed is not None:
            return replayed
        version = _version(body)
        if task.status != "completed":
            raise CareError("task-closed")
        recorded = await self._recorded(task)
        definition = await self._resolved(task, recorded)
        try:
            values = parse_values(definition, body.get("values"))
        except RecordError as error:
            raise _invalid(error) from None
        now = self.clock()
        before = dict(task.values or {})
        if values == before:  # correção sem diferença: nada a gravar
            return await self._detail(task, actor, now)
        # 015 (D-010): só o que mudou é reavaliado com a faixa de agora; o resto fica como estava.
        changed = [key for key, value in values.items() if value != before.get(key)]
        found = {k: a for k, a in task.alerts.items() if k not in changed}
        found |= {k: a for k, a in alerts(definition, values).items() if k in changed}
        observed: dict[str, Any] = {}
        if self.variables is not None:
            observed["observations"] = observations_of(
                definition, recorded, values, found, only=changed
            )
            observed["replaced"] = changed
        names = await self._names([task])
        event = self._event("task_corrected", actor, now, task, _name(task, names), rid)
        try:
            updated = await self.tasks.correct(
                task.id,
                expected_version=version,
                actor_id=actor.id,
                actor_name=actor.name,
                now=now,
                values=values,
                alerts=found,
                event=event,
                **observed,
            )
        except RequestReplayed as replay:
            return await self._detail(await self._task(replay.record.event.task_id), actor, now)
        except TaskConflict as conflict:
            raise CareError("task-changed", version=conflict.current.version) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        return await self._detail(updated, actor, now)

    # Atividade pontual (US9, D-015) -------------------------------------------------------
    async def options(self, actor: Actor) -> dict[str, Any]:
        """Residentes ativos e modelos disponíveis para "Incluir atividade" (todos os perfis)."""
        store = self.sync.residents_store()
        await self._ready()
        residents = [
            {"id": r.id, "name": r.data.get("name") or ""}
            for r in await store.list_residents(archived=False)
        ]
        templates = [
            {"id": t.id, "name": t.definition.name, "version": t.version}
            for t in await self.care.list_templates()
            if t.active
        ]
        residents.sort(key=lambda r: (r["name"].casefold(), r["id"]))
        templates.sort(key=lambda t: (t["name"].casefold(), t["id"]))
        return {"residents": residents, "templates": templates}

    async def add(self, actor: Actor, read: BodyReader) -> tuple[dict[str, Any], bool]:
        """Inclui a pontual; devolve (detalhe, criada). Reenvio: o estado atual, sem gravar."""
        store = self.sync.residents_store()
        body = await read()
        rid = _request_id(body)
        replayed = await self._replay(rid, actor)
        if replayed is not None:
            return replayed, False
        canonical = _uuid(body.get("residentId"))
        resident = await store.get_resident(canonical) if canonical else None
        if resident is None:
            raise CareError("not-found")
        if resident.archived:
            raise CareError("resident-archived")
        await self._ready()
        template_id, title = body.get("templateId"), body.get("title")
        if (template_id is None) == (title is None):  # exatamente um dos dois
            raise CareError("invalid-field", field="template", reason="required")
        template = None
        if template_id is not None:
            canonical_template = _uuid(template_id)
            template = (
                await self.care.get_template(canonical_template) if canonical_template else None
            )
            if template is None or not template.active:
                raise CareError("template-unavailable")
        else:
            try:
                title = parse_title(title)
            except RecordError as error:
                raise _invalid(error) from None
        now = self.clock()
        day, moment_, claim = _when(body.get("when"), now)
        new = NewAdhocTask(
            resident_id=resident.id,
            template_id=template.id if template else None,
            template_version=template.version if template else 0,
            title=None if template else title,
            day=day,
            time=moment_,
            scheduled_at=house_instant(day, moment_),
            added_by_id=actor.id,
            added_by_name=actor.name,
            claim=claim,
        )
        event = CareEvent(
            type="task_added",
            at=now,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=new.template_id,
            template_name=template.definition.name if template else title,
            version=new.template_version,
            request_id=rid,
            resident_id=resident.id,
        )
        try:
            created = await self.tasks.add_adhoc(new, at=now, event=event)  # type: ignore[attr-defined]
        except RequestReplayed as replay:
            task = await self._task(replay.record.event.task_id)
            return await self._detail(task, actor, now), False
        return await self._detail(created, actor, now), True

    async def set_note(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        """013: observação só deste horário (contracts/note-api.md, logic/note.md)."""
        if not self._senior(actor):
            raise CareError("forbidden")  # antes de ler o corpo
        body = await read()
        rid = _request_id(body)
        version = _note_version(body)
        text = _note_text(body.get("text"))
        replayed = await self._replay(rid, actor)
        if replayed is not None:
            return replayed
        task = await self._task(task_id)
        self._not_dose(task)
        now = self.clock()
        if task.status != "pending":
            raise CareError("task-closed")
        if task.day > local_now(now).date() or not window_open(task, now):
            raise CareError("window-closed")
        if task.note_version != version:
            raise CareError("task-changed", noteVersion=task.note_version)
        names = await self._names([task])
        assignment_notes = names.notes.get(task.assignment_id) if task.assignment_id else None
        new = None if text is None or text == assignment_notes else text
        if new == task.note:  # nada muda: não grava nem gera evento
            return await self._detail(task, actor, now)
        event = self._event("task_note_changed", actor, now, task, _name(task, names), rid)
        try:
            updated = await self.tasks.set_note(
                task.id,
                expected_version=version,
                text=new,
                actor_id=actor.id,
                actor_name=actor.name,
                now=now,
                event=event,
            )
        except RequestReplayed as replay:
            return await self._detail(await self._task(replay.record.event.task_id), actor, now)
        except TaskConflict as conflict:
            raise CareError("task-changed", noteVersion=conflict.current.note_version) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        return await self._detail(updated, actor, now)

    async def cancel(self, actor: Actor, task_id: str, read: BodyReader) -> dict[str, Any]:
        task = await self._task(task_id)
        self._not_dose(task)
        if task.kind != "adhoc":
            raise CareError("task-closed")
        if task.added_by_id != actor.id and not self._senior(actor):
            raise CareError("forbidden")
        body = await read()
        rid = _request_id(body)
        replayed = await self._replay(rid, actor)
        if replayed is not None:
            return replayed
        try:
            reason = parse_reason(body.get("reason"))
        except RecordError as error:
            raise _invalid(error) from None
        now = self.clock()
        names = await self._names([task])
        event = self._event("task_cancelled", actor, now, task, _name(task, names), rid)
        try:
            updated = await self.tasks.cancel_adhoc(  # type: ignore[attr-defined]
                task.id, actor_id=actor.id, now=now, ttl=LOCK_TTL, reason=reason, event=event
            )
        except RequestReplayed as replay:
            return await self._detail(await self._task(replay.record.event.task_id), actor, now)
        except TaskTaken as taken:
            raise self._taken(taken.current) from None
        except TaskClosed:
            raise CareError("task-closed") from None
        return await self._detail(updated, actor, now)

    async def cancel_adhoc_of(self, resident_id: str, actor: Any, now: datetime) -> None:
        """Arquivar cancela as pontuais pendentes futuras do residente (FR-046); as reservadas
        por outra pessoa ficam. Store sem pontuais (o fake travado da 012): nada a cancelar."""
        resident = await self.sync.residents_store().get_resident(resident_id)
        found = getattr(self.tasks, "open_adhoc", None)
        if resident is None or not resident.archived or found is None:
            return
        tasks = await found(resident_id, after=now)
        names = await self._names(tasks)
        for task in tasks:
            event = CareEvent(
                type="task_cancelled",
                at=now,
                actor_id=actor.id,
                actor_name=actor.name,
                template_id=task.template_id,
                template_name=_name(task, names),
                version=task.template_version,
                resident_id=task.resident_id,
                task_id=task.id,
            )
            try:
                await self.tasks.cancel_adhoc(  # type: ignore[attr-defined]
                    task.id,
                    actor_id=actor.id,
                    now=now,
                    ttl=LOCK_TTL,
                    reason=ARCHIVED_REASON,
                    event=event,
                )
            except TaskTaken, TaskClosed:
                continue

    # Pausa geral (US8, D-013) ------------------------------------------------------------
    def _state(self, actor: Actor) -> RoutineStateStore:
        """Só o gestor (FR-035), antes de ler o corpo."""
        if actor.role != "gestor":
            raise CareError("forbidden")
        self.sync.residents_store()
        if self.sync.state is None:
            raise CareError("care-unavailable")
        return self.sync.state

    def _routine_event(self, type_: CareEventType, actor: Actor, at: datetime, rid: str, detail):
        return CareEvent(
            type=type_,
            at=at,
            actor_id=actor.id,
            actor_name=actor.name,
            template_id=None,
            template_name=None,
            version=None,
            request_id=rid,
            detail=detail,
        )

    async def pause(self, actor: Actor, read: BodyReader) -> dict[str, Any]:
        state = self._state(actor)
        body = await read()
        rid = _request_id(body)
        if await state.find_request(rid):
            return await self.routine(actor, None)
        try:
            reason = parse_reason(body.get("reason"))
        except RecordError as error:
            raise _invalid(error) from None
        now = self.clock()
        resume_on = _resume_on(body.get("resumeOn"), local_now(now).date())
        await self._ready()
        await self.sync.ensure(now)  # os dias pendentes nascem com o estado antigo
        pause = RoutinePause(
            id=new_pause_id(),
            started_at=now,
            started_by_id=actor.id,
            started_by_name=actor.name,
            reason=reason,
            resume_on=resume_on,
        )
        event = self._routine_event("routine_paused", actor, now, rid, reason)
        if await state.start_pause(pause, event=event):
            await self.sync.reconcile_all(now)  # pendentes futuras ficam Canceladas (FR-037)
        return await self.routine(actor, None)

    async def resume(self, actor: Actor, read: BodyReader) -> dict[str, Any]:
        state = self._state(actor)
        body = await read()
        rid = _request_id(body)
        if await state.find_request(rid):
            return await self.routine(actor, None)
        now = self.clock()
        await self._ready()
        await self.sync.ensure(now)
        event = self._routine_event("routine_resumed", actor, now, rid, None)
        if await state.end_pause(now=now, actor_id=actor.id, actor_name=actor.name, event=event):
            await self.sync.reconcile_all(now)  # as futuras voltam; as pausadas não (FR-038)
        return await self.routine(actor, None)


def _resume_on(raw: Any, today: date) -> date | None:
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise CareError("invalid-field", field="resumeOn", reason="invalid")
    try:
        value = date.fromisoformat(raw)
    except ValueError:
        raise CareError("invalid-field", field="resumeOn", reason="invalid") from None
    if len(raw) != 10:
        raise CareError("invalid-field", field="resumeOn", reason="invalid")
    if value <= today:  # FR-036: a data de retorno é posterior a hoje
        raise CareError("invalid-field", field="resumeOn", reason="past-date")
    return value


def _when(raw: Any, now: datetime) -> tuple[date, time, bool]:
    """`"now"` (minuto atual, reservada para quem incluiu) ou `{date, time}` até hoje + 60."""
    local = local_now(now)
    if raw == "now":
        return local.date(), time(local.hour, local.minute), True
    if not isinstance(raw, Mapping):
        raise CareError("invalid-field", field="when", reason="invalid")
    raw_date, raw_time = raw.get("date"), raw.get("time")
    try:
        if not isinstance(raw_date, str) or len(raw_date) != 10:
            raise ValueError
        day = date.fromisoformat(raw_date)
    except ValueError:
        raise CareError("invalid-field", field="when.date", reason="invalid") from None
    if not isinstance(raw_time, str) or not _HHMM.fullmatch(raw_time):
        raise CareError("invalid-field", field="when.time", reason="invalid-time")
    today = local.date()
    if day < today:
        raise CareError("invalid-field", field="when.date", reason="past-date")
    if day > today + timedelta(days=ADHOC_DAYS):
        raise CareError("invalid-field", field="when.date", reason="too-far")
    return day, time.fromisoformat(raw_time), False


async def _many(
    store: Any, batch: str, one: Callable[[str], Awaitable[Any]], ids: Collection[str]
) -> dict[str, Any]:
    """Registros por id; quem não existe fica de fora. Uma consulta só quando o store tem a leitura
    em lote (o PostgreSQL tem; os Protocols são travados e os fakes leem um a um)."""
    if not ids:
        return {}
    read = getattr(store, batch, None)
    if read is not None:
        return dict(await read(ids))
    found = {}
    for wanted in ids:
        record = await one(wanted)
        if record is not None:
            found[wanted] = record
    return found


async def _photos(store: Any, resident_ids: Collection[str]) -> dict[str, str | None]:
    """URL da foto de cada residente (a mesma da lista de residentes, 006), ou None sem foto."""

    async def one(resident_id: str) -> str | None:
        files = await store.list_files(resident_id)
        return next((file.id for file in files if file.category == "photo"), None)

    found = await _many(store, "photo_ids", one, resident_ids)
    return {
        resident_id: f"/api/residents/{resident_id}/files/{found[resident_id]}"
        if resident_id in found
        else None
        for resident_id in resident_ids
    }


async def _photo(store: Any, resident_id: str) -> str | None:
    return (await _photos(store, {resident_id}))[resident_id]


def _notes(text: str | None) -> str | None:
    """Observações da associação (011) para a Rotina; vazias ou só espaços = sem observação."""
    return (text or "").strip() or None


class _Names:
    def __init__(self) -> None:
        self.residents: dict[str, str] = {}
        self.periods: dict[str, str | None] = {}
        self.notes: dict[str, str | None] = {}
        self.photos: dict[str, str | None] = {}
        self.templates: dict[tuple[str, int], str] = {}
        self.medications: dict[str, dict[str, Any]] = {}  # 017: blocos por medicamento
        self.dose_records: dict[str, dict[str, Any]] = {}  # 020: registro por tarefa de dose


def _name(task: TaskRecord, names: _Names) -> str:
    """Fotografia do nome para o evento: o modelo, o título da Atividade livre ou, na dose, o
    medicamento ("nome concentração")."""
    if task.medication_id is not None:
        return _dose_name(names.medications.get(task.medication_id))
    if task.template_id is None:
        return task.title or ""
    return names.templates.get((task.template_id, task.template_version), "")
