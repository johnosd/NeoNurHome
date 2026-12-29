"""Regras puras da medicação (017): validação, resumo, situação, grupo, etiquetas e vistas.

Sem FastAPI e sem banco. Regras em .sdd/specs/017-medicacao-residente/logic/lifecycle.md (§2 a
§4) e o formato em contracts/medication-api.md. "Hoje" e "agora" chegam do chamador (relógio
injetado convertido por `schedule.local_now`); nunca `date.today()`. O servidor calcula etiquetas,
grupo, situação e validade (D-008): o front só traduz códigos.
"""

import re
import uuid
from collections.abc import Collection, Mapping, Sequence
from dataclasses import replace
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any, Literal

from app.care.assignment_models import Schedule
from app.care.schedule import (
    ScheduleError,
    hhmm,
    local_now,
    parse_date,
    parse_schedule,
    schedule_json,
    summarize_schedule,
)
from app.care.service import CareError
from app.medication.models import (
    APPLIED_MAX,
    DOSE_UNIT_MAX,
    FORMS,
    NOTE_MAX,
    REASON_MAX,
    REASONS,
    ROUTES,
    TEXT_MAX,
    AdministrationRecord,
    MedRecord,
    MedState,
    PrescriptionFile,
    PrescriptionRecord,
    PrescriptionState,
)

Status = Literal["future", "active", "ended", "replaced"]
Group = Literal["scheduled", "prn", "ended"]
CRM_MAX = 30
_AMOUNT = re.compile(r"\d{1,6}(\.\d{1,2})?", re.ASCII)
SCHEDULE_KINDS = ("daily", "weekly")  # o medicamento não usa "mensal" nem "uma vez"


def invalid(field: str, reason: str) -> CareError:
    return CareError("invalid-field", field=field, reason=reason)


def moment(value: datetime) -> str:
    """Instante -> `YYYY-MM-DDTHH:MM` local da casa (formato da API, igual à Rotina)."""
    return local_now(value).strftime("%Y-%m-%dT%H:%M")


# Entrada --------------------------------------------------------------------------------------
def text(raw: Any, field: str, *, limit: int, required: bool) -> str | None:
    """Espaços normalizados; vazio = None (ou `required`)."""
    if raw is None:
        value = ""
    elif isinstance(raw, str):
        value = " ".join(raw.split())
    else:
        raise invalid(field, "invalid")
    if not value:
        if required:
            raise invalid(field, "required")
        return None
    if len(value) > limit:
        raise invalid(field, "too-long")
    return value


def _required(raw: Any, field: str, limit: int = TEXT_MAX) -> str:
    value = text(raw, field, limit=limit, required=True)
    assert value is not None
    return value


def _choice(raw: Any, field: str, allowed: Collection[str]) -> str:
    if not isinstance(raw, str) or raw not in allowed:
        raise invalid(field, "invalid")
    return raw


def optional_uuid(raw: Any, field: str) -> str | None:
    if raw is None:
        return None
    try:
        return str(uuid.UUID(raw))
    except ValueError, TypeError, AttributeError:
        raise invalid(field, "not-found") from None


def _date(raw: Any, field: str) -> date:
    try:
        return parse_date(raw, field)
    except ScheduleError as error:
        raise invalid(error.field, error.reason) from None


def parse_med_schedule(raw: Any, *, today: date) -> Schedule:
    """`{kind: daily|weekly, times, weekdays?}` com as regras da 011 (campo `schedule.*`)."""
    if raw is None:
        raise invalid("schedule", "required")
    if isinstance(raw, Mapping) and raw.get("kind") not in SCHEDULE_KINDS:
        raise invalid("schedule.kind", "invalid")
    try:
        return parse_schedule(raw, 0, today=today)
    except ScheduleError as error:
        raise invalid("schedule" + error.field.removeprefix("schedules.0"), error.reason) from None


def dose_variable_fields(
    raw: Mapping[str, Any], *, current: MedState | None = None
) -> tuple[str, str, str]:
    """Dose variável (020, logic/doses.md §1): `(dose derivada, unidade, regra)`. Sem o campo no
    corpo vale o atual (troca de dose)."""
    unit = raw.get("doseUnit", None if current is None else current.dose_unit)
    rule = raw.get("doseRule", None if current is None else current.dose_rule)
    unit = _required(unit, "doseUnit", DOSE_UNIT_MAX)
    rule = _required(rule, "doseRule", NOTE_MAX)
    return f"Dose variável ({unit})", unit, rule


def parse_applied(raw: Any, state: MedState, *, given: bool) -> Decimal | None:
    """`appliedDose` (020, logic/doses.md §2): obrigatória só na dose variável administrada; texto
    ou número, ponto decimal, até 2 casas."""
    if raw == "":
        raw = None
    if not given or not state.dose_variable:
        if raw is not None:
            raise invalid("appliedDose", "not-allowed" if not given else "not-variable")
        return None
    if raw is None:
        raise invalid("appliedDose", "required")
    if isinstance(raw, bool) or not isinstance(raw, str | int | float):
        raise invalid("appliedDose", "invalid")
    text_ = str(raw).strip()
    if not _AMOUNT.fullmatch(text_):
        raise invalid("appliedDose", "invalid")
    amount = Decimal(text_)
    if amount <= 0 or amount > Decimal(APPLIED_MAX):
        raise invalid("appliedDose", "invalid")
    return amount


def parse_skip_reason(raw: Any, *, given: bool, required: bool) -> str | None:
    """Motivo da dose não administrada (020, FR-003)."""
    if raw == "":
        raw = None
    if given:
        if raw is not None:
            raise invalid("reason", "not-allowed")
        return None
    if raw is None:
        if required:
            raise invalid("reason", "required")
        return None
    return _choice(raw, "reason", REASONS)


def amount_text(amount: Decimal) -> str:
    """`Decimal("4.00")` -> "4"; `Decimal("2.50")` -> "2.5"."""
    return format(amount.normalize(), "f")


def parse_medication(
    raw: Mapping[str, Any], *, today: date, current: MedState | None = None
) -> MedState:
    """Corpo completo do cadastro ou da edição (logic/lifecycle.md §2). Na edição, o
    encerramento (`ended_at`, `end_reason`) vem do estado atual: só o "Encerrar" o muda."""
    name = _required(raw.get("name"), "name")
    strength = _required(raw.get("strength"), "strength")
    form = _choice(raw.get("form"), "form", FORMS)
    route = _choice(raw.get("route"), "route", ROUTES)
    variable = raw.get("doseVariable")
    if variable is None:
        variable = False
    if not isinstance(variable, bool):
        raise invalid("doseVariable", "invalid")
    unit = rule = None
    if variable:
        dose, unit, rule = dose_variable_fields(raw)
    else:
        dose = _required(raw.get("dose"), "dose")
    kind = _choice(raw.get("kind"), "kind", ("scheduled", "prn"))
    schedule = None
    prn_when = prn_limit = None
    in_routine = False
    if kind == "scheduled":
        schedule = parse_med_schedule(raw.get("schedule"), today=today)
        flag = raw.get("inRoutine", True)
        if flag is None:
            flag = True
        if not isinstance(flag, bool):
            raise invalid("inRoutine", "invalid")
        in_routine = flag
    else:
        prn_when = _required(raw.get("prnWhen"), "prnWhen", NOTE_MAX)
        prn_limit = text(raw.get("prnLimit"), "prnLimit", limit=NOTE_MAX, required=False)
    starts_on = today if raw.get("startsOn") is None else _date(raw.get("startsOn"), "startsOn")
    ends_on = None if raw.get("endsOn") is None else _date(raw.get("endsOn"), "endsOn")
    if ends_on is not None and ends_on < starts_on:
        raise invalid("endsOn", "before-start")
    guidance = text(raw.get("guidance"), "guidance", limit=NOTE_MAX, required=False)
    prescription_id = optional_uuid(raw.get("prescriptionId"), "prescriptionId")
    return MedState(
        name=name,
        strength=strength,
        form=form,
        route=route,
        dose=dose,
        kind=kind,  # type: ignore[arg-type]
        schedule=schedule,
        in_routine=in_routine,
        prn_when=prn_when,
        prn_limit=prn_limit,
        starts_on=starts_on,
        ends_on=ends_on if current is None or current.ended_at is None else current.ends_on,
        ended_at=None if current is None else current.ended_at,
        end_reason=None if current is None else current.end_reason,
        guidance=guidance,
        prescription_id=prescription_id,
        dose_variable=variable,
        dose_unit=unit,
        dose_rule=rule,
    )


def parse_reason(raw: Any) -> str | None:
    return text(raw, "reason", limit=REASON_MAX, required=False)


def parse_prescription(raw: Mapping[str, Any], *, today: date) -> tuple[str, PrescriptionState]:
    """`(fileId, estado)` da receita (logic/lifecycle.md §6)."""
    file_id = optional_uuid(raw.get("fileId"), "fileId")
    if file_id is None:
        raise invalid("fileId", "required")
    doctor = _required(raw.get("doctor"), "doctor")
    crm = text(raw.get("crm"), "crm", limit=CRM_MAX, required=False)
    if raw.get("issuedOn") is None:
        raise invalid("issuedOn", "required")
    issued_on = _date(raw.get("issuedOn"), "issuedOn")
    if issued_on > today:
        raise invalid("issuedOn", "future")
    valid_until = None if raw.get("validUntil") is None else _date(raw["validUntil"], "validUntil")
    if valid_until is not None and valid_until < issued_on:
        raise invalid("validUntil", "before-issue")
    notes = text(raw.get("notes"), "notes", limit=NOTE_MAX, required=False)
    return file_id, PrescriptionState(doctor, crm, issued_on, valid_until, notes)


# Situação, grupo e etiquetas (logic/lifecycle.md §4) ---------------------------------------
def summary(state: MedState) -> str | None:
    return summarize_schedule(state.schedule) if state.schedule is not None else None


def status(record: MedRecord, today: date) -> Status:
    state = record.state
    if record.replaced_by_id is not None:
        return "replaced"
    if state.ended_at is not None or (state.ends_on is not None and state.ends_on < today):
        return "ended"
    if state.starts_on > today:
        return "future"
    return "active"


def closed(record: MedRecord, today: date) -> bool:
    """Encerrado ou substituído: não se edita, não se troca, não se liga (409 medication-ended)."""
    return status(record, today) in ("ended", "replaced")


def in_use_until(record: MedRecord, today: date) -> date | None:
    """Substituído que ainda vale: a troca foi agendada e o último dia dele não passou. A situação
    continua "substituído" (contrato), mas ele gera doses, registra o "se necessário" e pode ser
    encerrado (R-018)."""
    state = record.state
    if record.replaced_by_id is None or state.ended_at is not None or state.ends_on is None:
        return None
    if state.ends_on < today or state.ends_on < state.starts_on:
        return None
    return state.ends_on


def outside_period(record: MedRecord, at: datetime) -> Literal["before-start", "ended"] | None:
    """Uma dose "se necessário" dada em `at` cabe no período do medicamento? `None` = cabe."""
    state = record.state
    day = local_now(at).date()
    if day < state.starts_on:
        return "before-start"
    if state.ends_on is not None and day > state.ends_on:
        return "ended"
    if state.ended_at is not None and at >= state.ended_at:
        return "ended"
    return None


def group(record: MedRecord, today: date) -> Group:
    if closed(record, today):
        return "ended"
    return "prn" if record.state.kind == "prn" else "scheduled"


def nurse_only(route: str, caregiver_routes: Collection[str]) -> bool:
    return route not in caregiver_routes


def tags(
    record: MedRecord, today: date, *, senior: bool, caregiver_routes: Collection[str]
) -> list[str]:
    state = record.state
    shown = status(record, today)
    found = []
    if state.kind == "prn":
        found.append("prn")
    if state.kind == "scheduled" and not state.in_routine and shown not in ("ended", "replaced"):
        found.append("outOfRoutine")
    if shown == "future":
        found.append("startsOn")
    if nurse_only(state.route, caregiver_routes):
        found.append("nurseOnly")
    if state.prescription_id is None and senior:  # FR-003: só gestor e enfermeiro veem
        found.append("noPrescription")
    if record.replaced_by_id is not None:
        found.append("replaced")
    return found


def validity(valid_until: date | None, today: date) -> dict[str, Any]:
    if valid_until is None:
        return {"state": "none", "days": None}
    days = (valid_until - today).days
    if days < 0:
        return {"state": "expired", "days": days}
    if days <= 7:
        return {"state": "expiring", "days": days}
    return {"state": "valid", "days": days}


def sort_key(record: MedRecord, today: date) -> tuple:
    """Ordem dentro do grupo: horário fixo pelo primeiro horário; "se necessário" pelo nome;
    encerrados por `endsOn` decrescente."""
    state = record.state
    name = (state.name.casefold(), state.strength.casefold(), record.id)
    kind = group(record, today)
    if kind == "ended":
        last = state.ends_on or date.min
        return (-last.toordinal(), *name)
    if kind == "scheduled" and state.schedule is not None and state.schedule.times:
        return (hhmm(state.schedule.times[0]), *name)
    return ("", *name)


# Diferenças (histórico, FR-010) --------------------------------------------------------------
def state_json(state: MedState) -> dict[str, Any]:
    """Campos editáveis com os nomes da API (antes e depois de `med_changes`)."""
    return {
        "name": state.name,
        "strength": state.strength,
        "form": state.form,
        "route": state.route,
        "dose": state.dose,
        "doseVariable": state.dose_variable,
        "doseUnit": state.dose_unit,
        "doseRule": state.dose_rule,
        "kind": state.kind,
        "schedule": None if state.schedule is None else _schedule_view(state.schedule),
        "inRoutine": state.in_routine,
        "prnWhen": state.prn_when,
        "prnLimit": state.prn_limit,
        "startsOn": state.starts_on.isoformat(),
        "endsOn": None if state.ends_on is None else state.ends_on.isoformat(),
        "endedAt": None if state.ended_at is None else moment(state.ended_at),
        "endReason": state.end_reason,
        "guidance": state.guidance,
        "prescriptionId": state.prescription_id,
    }


def diff(before: Mapping[str, Any], after: Mapping[str, Any]) -> tuple[dict, dict]:
    keys = [k for k in after if before.get(k) != after.get(k)]
    return {k: before.get(k) for k in keys}, {k: after.get(k) for k in keys}


def prescription_json(state: PrescriptionState, file_id: str) -> dict[str, Any]:
    return {
        "fileId": file_id,
        "doctor": state.doctor,
        "crm": state.crm,
        "issuedOn": state.issued_on.isoformat(),
        "validUntil": None if state.valid_until is None else state.valid_until.isoformat(),
        "notes": state.notes,
    }


# Vistas ---------------------------------------------------------------------------------------
def _schedule_view(schedule: Schedule) -> dict[str, Any]:
    data = schedule_json(schedule)
    return {"kind": data["kind"], "times": data["times"], "weekdays": data["weekdays"]}


def _link(record: MedRecord | None) -> dict[str, Any] | None:
    if record is None:
        return None
    return {
        "id": record.id,
        "name": record.state.name,
        "strength": record.state.strength,
        "startsOn": record.state.starts_on.isoformat(),
        "endsOn": None if record.state.ends_on is None else record.state.ends_on.isoformat(),
    }


def med_name(state: MedState) -> str:
    """Nome da época para eventos e Logs ("Losartana potássica 50 mg")."""
    return f"{state.name} {state.strength}"


def view(
    record: MedRecord,
    *,
    today: date,
    senior: bool,
    caregiver_routes: Collection[str],
    related: Mapping[str, MedRecord],
    doses_today: Sequence[dict[str, Any]] | None = None,
    last_dose: dict[str, Any] | None = None,
    prn_count: int | None = None,
) -> dict[str, Any]:
    state = record.state
    scheduled_in_routine = state.kind == "scheduled" and state.in_routine
    in_use = in_use_until(record, today)
    return {
        "id": record.id,
        "version": record.version,
        "residentId": record.resident_id,
        "name": state.name,
        "strength": state.strength,
        "form": state.form,
        "route": state.route,
        "dose": state.dose,
        "doseVariable": state.dose_variable,
        "doseUnit": state.dose_unit,
        "doseRule": state.dose_rule,
        "kind": state.kind,
        "schedule": None if state.schedule is None else _schedule_view(state.schedule),
        "summary": summary(state),
        "inRoutine": state.in_routine,
        "prnWhen": state.prn_when,
        "prnLimit": state.prn_limit,
        "startsOn": state.starts_on.isoformat(),
        "endsOn": None if state.ends_on is None else state.ends_on.isoformat(),
        "endedAt": None if state.ended_at is None else moment(state.ended_at),
        "endReason": state.end_reason,
        "guidance": state.guidance,
        "prescriptionId": state.prescription_id,
        "status": status(record, today),
        "group": group(record, today),
        "inUseUntil": None if in_use is None else in_use.isoformat(),
        "tags": tags(record, today, senior=senior, caregiver_routes=caregiver_routes),
        "replaces": _link(related.get(record.replaces_id or "")),
        "replacedBy": _link(related.get(record.replaced_by_id or "")),
        "today": list(doses_today or []) if scheduled_in_routine else None,
        "lastDose": last_dose if state.kind == "prn" else None,
        "dosesToday": (prn_count or 0) if state.kind == "prn" else None,
        "createdBy": {"name": record.created_by_name},
        "createdAt": moment(record.created_at),
        "updatedBy": {"name": record.updated_by_name},
        "updatedAt": moment(record.updated_at),
    }


def prescription_view(
    record: PrescriptionRecord, file: PrescriptionFile | None, *, today: date, in_use: int
) -> dict[str, Any]:
    state = record.state
    return {
        "id": record.id,
        "version": record.version,
        "doctor": state.doctor,
        "crm": state.crm,
        "issuedOn": state.issued_on.isoformat(),
        "validUntil": None if state.valid_until is None else state.valid_until.isoformat(),
        "notes": state.notes,
        "validity": validity(state.valid_until, today),
        "inUse": in_use,
        "deleted": record.deleted,
        "fileId": record.file_id,
        "file": None if file is None else {"contentType": file.content_type, "size": file.size},
        "fileUrl": None if record.deleted else f"/api/medication/prescriptions/{record.id}/file",
        "createdBy": {"name": record.created_by_name},
        "createdAt": moment(record.created_at),
        "updatedBy": {"name": record.updated_by_name},
        "updatedAt": moment(record.updated_at),
    }


def dose_record(record: AdministrationRecord) -> dict[str, Any]:
    """Dose aplicada e motivo do registro (020); só as chaves com valor."""
    found: dict[str, Any] = {}
    if record.applied_amount is not None:
        found["applied"] = {
            "amount": amount_text(record.applied_amount),
            "unit": record.applied_unit,
        }
    if record.reason is not None:
        found["reason"] = record.reason
    return found


def administration_view(record: AdministrationRecord) -> dict[str, Any]:
    snap = record.snapshot
    return {
        "id": record.id,
        "medicationId": record.medication_id,
        "taskId": record.task_id,
        "outcome": record.outcome,
        "note": record.note,
        "by": {"name": record.actor_name},
        "at": moment(record.recorded_at),
        "givenAt": moment(record.given_at),
        "scheduledAt": None if record.scheduled_at is None else moment(record.scheduled_at),
        "snapshot": {
            "name": snap.name,
            "strength": snap.strength,
            "form": snap.form,
            "route": snap.route,
            "dose": snap.dose,
        },
        "corrected": record.replaces_id is not None,
        **dose_record(record),  # fora da `snapshot` (contrato 017)
    }


def ended_state(
    state: MedState, *, on: date, today: date, now: datetime, reason: str | None
) -> MedState:
    """Encerrar em `on` (D-006): hoje grava `ended_at`; depois de hoje, `ends_on = on - 1`.
    Um medicamento que ainda não começou nunca fica com `ends_on` antes de `starts_on - 1`."""
    floor = state.starts_on - timedelta(days=1)
    if on <= today:
        return replace(state, ends_on=max(today, floor), ended_at=now, end_reason=reason)
    return replace(state, ends_on=max(on - timedelta(days=1), floor), end_reason=reason)
