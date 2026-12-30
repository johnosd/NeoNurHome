"""Casos de uso do relatório (019): permissão, período, busca e junção da fonte.

Somente leitura (D-003): a única escrita própria é o evento de geração do PDF; antes de ler, a
Rotina é gerada sob demanda como nas telas da 012/014. Fontes em logic/report.md §2.
"""

import asyncio
import re
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass, replace
from datetime import date, datetime, time, timedelta
from typing import Any

from app.access.registrations import RegistrationStore
from app.access.store import AccessStore
from app.care.models import Definition
from app.care.routine import house_instant
from app.care.schedule import local_now
from app.care.service import Actor, CareError
from app.care.task_service import TaskService
from app.care.variables import Catalog
from app.medication.store import MedicationStore
from app.reports import builder
from app.reports.pdf import render
from app.reports.period import Period, parse_period
from app.reports.store import ReportEvent, ReportReader, ReportStore
from app.residents.assessment_service import AssessmentService
from app.residents.models import ResidentRecord
from app.residents.visibility import hidden_for
from app.supplies.rules import name_key
from app.supplies.store import SupplyStore

MAX_FOUND = 50
MAX_READS = 3
ASSESSMENT_ITEM = "nursingAssessment"


@dataclass(frozen=True, slots=True)
class ReportSources:
    """Stores que já existem; None = módulo desligado."""

    residents: Any  # ResidentsService (006)
    accounts: AccessStore
    registrations: RegistrationStore | None = None
    care: TaskService | None = None
    variables: Any = None  # VariableService (015)
    shifts: Any = None  # ShiftService (020)
    medication: MedicationStore | None = None
    supplies: SupplyStore | None = None
    assessments: AssessmentService | None = None


def _summary(record: ResidentRecord) -> dict[str, Any]:
    return {
        "id": record.id,
        "name": record.data.get("name", ""),
        "recordNumber": record.record_number,
        "archived": record.archived,
    }


class ReportsService:
    def __init__(
        self,
        store: ReportStore,
        reader: ReportReader,
        sources: ReportSources,
        *,
        institution: str,
        clock: Callable[[], datetime],
        logo: str | None = None,
        logo_bytes: bytes | None = None,
    ) -> None:
        self.store = store
        self.reader = reader
        self.sources = sources
        self.institution = institution
        self.logo = logo  # URL pública do logo (`report.logo` do conteúdo)
        self.logo_bytes = logo_bytes
        self.clock = clock

    # Apoio ----------------------------------------------------------------------------------
    @staticmethod
    def allow(actor: Actor) -> None:
        """FR-004: só gestor e enfermeiro, conferido antes de qualquer leitura ou corpo."""
        if not actor.can_edit:
            raise CareError("forbidden")

    def available(self) -> tuple[str, ...]:
        found = ["highlights"]
        if self.sources.care is not None:
            found += ["measures", "care"]
        if self.sources.medication is not None:
            found.append("medication")
        if self.sources.supplies is not None:
            found.append("supplies")
        return tuple(found)

    async def shifts(self) -> tuple:
        if self.sources.shifts is None:
            return ()
        return (await self.sources.shifts.store.current()).shifts

    def chosen(self, raw: object) -> tuple[str, ...]:
        """`blocks` ausente = todos; presente sem bloco de conteúdo ou com chave desconhecida é
        recusado (FR-007, D-009)."""
        available = self.available()
        if raw is None:
            return available
        parts = raw.split(",") if isinstance(raw, str) else raw
        if (
            not isinstance(parts, list)
            or any(part not in builder.ALL_BLOCKS for part in parts)
            or not any(part in builder.CONTENT_BLOCKS and part in available for part in parts)
        ):
            raise CareError("invalid-field", field="blocks", reason="invalid")
        return tuple(key for key in available if key in parts)

    async def resident(self, resident_id: str) -> ResidentRecord:
        try:
            canonical = str(uuid.UUID(resident_id))
        except ValueError:
            raise CareError("not-found") from None
        record = await self.sources.residents.store.get_resident(canonical)
        if record is None:
            raise CareError("not-found")
        return record

    # Leitura --------------------------------------------------------------------------------
    async def search(self, actor: Actor, query: str) -> dict[str, Any]:
        self.allow(actor)
        store = self.sources.residents.store
        records = [
            *await store.list_residents(archived=False),
            *await store.list_residents(archived=True),
        ]
        wanted = name_key(query)
        number = int(wanted) if wanted.isdecimal() and len(wanted) < 10 else None
        found = [
            record
            for record in records
            if wanted in name_key(record.data.get("name", ""))
            or (number is not None and record.record_number == number)
        ]
        found.sort(key=lambda r: (r.archived, name_key(r.data.get("name", "")), r.id))
        return {"residents": [_summary(r) for r in found[:MAX_FOUND]]}

    async def options(self, actor: Actor) -> dict[str, Any]:
        self.allow(actor)
        return {
            "today": local_now(self.clock()).date().isoformat(),
            "blocks": [
                {"key": key, "label": builder.BLOCK_LABELS[key]} for key in self.available()
            ],
            "shifts": [
                {"key": s.key, "name": s.name, "start": f"{s.start:%H:%M}", "end": f"{s.end:%H:%M}"}
                for s in await self.shifts()
            ],
        }

    async def document(
        self,
        actor: Actor,
        resident_id: str,
        *,
        since: object,
        until: object,
        shift: object = None,
        blocks: object = None,
    ) -> tuple[dict[str, Any], tuple[str, ...], Period]:
        """(documento, blocos escolhidos, período), tudo lido com um único "agora"."""
        self.allow(actor)
        now = self.clock()
        period = parse_period(since, until, shift, await self.shifts(), now)
        chosen = self.chosen(blocks)
        resident = await self.resident(resident_id)
        for _attempt in range(MAX_READS):
            source = await self._source(actor, resident, period, now)
            if await self._settled(source):
                break
        return builder.build(source, chosen), chosen, period

    # PDF ------------------------------------------------------------------------------------
    async def pdf(
        self, actor: Actor, resident_id: str, body: Mapping[str, Any]
    ) -> tuple[bytes, str]:
        """Gera o PDF e só então anexa o evento (D-004); `requestId` repetido não repete."""
        self.allow(actor)
        try:
            request_id = str(uuid.UUID(str(body.get("requestId"))))
        except ValueError:
            raise CareError("invalid-field", field="requestId", reason="invalid") from None
        document, chosen, period = await self.document(
            actor,
            resident_id,
            since=body.get("from"),
            until=body.get("to"),
            shift=body.get("shift"),
            blocks=body.get("blocks"),
        )
        content = await asyncio.to_thread(render, document, logo=self.logo_bytes)
        resident = document["resident"]
        await self.store.add_event(
            ReportEvent(
                at=self.clock(),
                actor_id=actor.id,
                actor_name=actor.name,
                resident_id=resident["id"],
                date_from=period.since,
                date_to=period.until,
                shift_name=None if period.shift is None else period.shift.name,
                blocks=chosen,
                request_id=self._event_key(request_id, actor, resident["id"], period, chosen),
            )
        )
        slug = re.sub(r"[^a-z0-9]+", "-", name_key(resident["name"])).strip("-") or "residente"
        number = resident["recordNumber"] or "s-n"
        filename = f"relatorio-{number}-{slug[:60]}-{period.since}-{period.until}.pdf"
        return content, filename

    def _event_key(
        self,
        request_id: str,
        actor: Actor,
        resident_id: str,
        period: Period,
        chosen: tuple[str, ...],
    ) -> str:
        """O `requestId` vem do cliente: só repete sem novo evento o MESMO pedido (autor,
        residente, período, plantão, blocos e dia). Reusá-lo para outro grava outro rastro
        (FR-028, SC-007)."""
        parts = (
            request_id,
            actor.id,
            resident_id,
            period.since.isoformat(),
            period.until.isoformat(),
            "" if period.shift is None else period.shift.key,
            ",".join(chosen),
            local_now(self.clock()).date().isoformat(),
        )
        return str(uuid.uuid5(uuid.NAMESPACE_URL, "|".join(parts)))

    # Fonte ----------------------------------------------------------------------------------
    async def _settled(self, source: builder.Source) -> bool:
        """FR-023: tarefas, correções, observações e doses são lidas em sequência. Se alguma
        tarefa mudou enquanto isso, a célula e a nota podem discordar: lê de novo."""
        if not source.tasks:
            return True
        days = source.period.days
        again = await self.reader.tasks(source.resident["id"], start=days[0], end=days[-1])
        versions = {t.id: t.version for t in source.tasks}
        return all(versions.get(t.id, t.version) == t.version for t in again)

    async def _source(
        self, actor: Actor, resident: ResidentRecord, period: Period, now: datetime
    ) -> builder.Source:
        found: dict[str, Any] = {}
        days = period.days
        if self.sources.care is not None:
            found |= await self._routine(resident.id, period, now)
        if self.sources.medication is not None:
            store = self.sources.medication
            found["medications"] = await store.list_for_resident(resident.id)
            # A dose da Rotina guarda em `given_at` o instante do registro, que pode ser do dia
            # seguinte (R-005): a janela vai além e o casamento é por tarefa.
            records = await store.administrations_for_resident(
                resident.id,
                since=house_instant(days[0] - timedelta(days=1), time.min),
                until=house_instant(days[-1] + timedelta(days=3), time.min),
            )
            tasks = {t.id for t in found.get("tasks", ())}
            found["administrations"] = [
                a
                for a in records
                if (a.task_id in tasks if a.task_id else period.holds(a.given_at))
            ]
            # A marca "corrigido" precisa do registro substituído, mesmo que o horário dele fique
            # fora do período ou do plantão.
            have = {a.id for a in found["administrations"]}
            for record in list(found["administrations"]):
                if record.replaced_by_id is None and record.replaces_id not in (None, *have):
                    previous = await store.get_administration(record.replaces_id)
                    if previous is not None:
                        found["administrations"].append(previous)
        if self.sources.supplies is not None:
            found |= await self._uses(resident.id, period)
        if self.sources.assessments is not None:
            hidden = hidden_for(actor.role, await self.sources.residents.store.get_hidden())
            if ASSESSMENT_ITEM not in hidden:
                store = self.sources.assessments.store
                found["assessments"] = await store.list_for_resident(resident.id)
                # A nota de correção compara versões; o corte mantém o instante da leitura.
                found["assessment_versions"] = {
                    a.id: [v for v in await store.versions(a.id) if v.version <= a.current.version]
                    for a in found["assessments"]
                    if a.current.version > 1 and period.holds_day(a.current.assessed_on)
                }
        source = builder.Source(
            resident=_summary(resident),
            institution={"name": self.institution, "logo": self.logo},
            period=period,
            now=now,
            generated_by={},
            available=self.available(),
            **found,
        )
        return await self._people(actor, source)

    async def _routine(self, resident_id: str, period: Period, now: datetime) -> dict[str, Any]:
        care = self.sources.care
        assert care is not None
        await care._ready()
        await care.sync.ensure(now)
        days = period.days
        tasks = [
            t
            for t in await self.reader.tasks(resident_id, start=days[0], end=days[-1])
            if t.status != "cancelled"
            and (t.kind != "medication" or self.sources.medication is not None)
            and (period.shift is None or period.holds(t.scheduled_at))
        ]
        ids = [t.id for t in tasks]
        variables, catalog = [], None
        if self.sources.variables is not None:
            store = self.sources.variables.store
            variables = await store.list_variables()
            catalog = await Catalog.load(store)
        definitions: dict[str, Definition] = {}
        versions: dict[tuple[str, int], Definition | None] = {}
        for task in tasks:
            if task.template_id is None:
                continue
            key = (task.template_id, task.template_version)
            if key not in versions:
                version = await care.care.get_version(*key)
                definition = None if version is None else version.definition
                if definition is not None and catalog is not None:
                    definition = catalog.resolve(definition, task.template_id, task.values)
                versions[key] = definition
            if versions[key] is not None:
                definitions[task.id] = versions[key]
        state = care.sync.state
        skipped: list[date] = []
        if state is not None:
            today = local_now(now).date()  # o plantão pode terminar amanhã
            skipped = [day for day in days if day <= today and await state.not_generated(day)]
        observations = []
        if self.sources.variables is not None:
            observations = await self.reader.observations(resident_id, start=days[0], end=days[-1])
        return {
            "tasks": tasks,
            "definitions": definitions,
            "corrections": await self.reader.corrections(ids) if ids else {},
            "observations": observations,
            "variables": variables,
            "not_generated": skipped,
        }

    async def _uses(self, resident_id: str, period: Period) -> dict[str, Any]:
        store = self.sources.supplies
        assert store is not None
        uses = [
            use
            for use in await store.current_uses(
                since=period.start, until=period.end, resident_id=resident_id
            )
            if not use.voided
        ]
        previous = {}
        for use in uses:
            if use.replaces_id:
                old = await store.get_use(use.replaces_id)
                if old is not None:
                    previous[use.id] = old
        return {"uses": uses, "previous_uses": previous}

    async def _people(self, actor: Actor, source: builder.Source) -> builder.Source:
        """Nome, perfil e registro profissional de quem pode aparecer no documento (§6)."""
        latest: dict[str, datetime] = {}

        def seen(account_id: str | None, at: datetime | None) -> None:
            if account_id and at and (account_id not in latest or latest[account_id] < at):
                latest[account_id] = at

        for task in source.tasks:
            seen(task.done_by_id, task.done_at)
        for corrections in source.corrections.values():
            for correction in corrections:
                seen(correction.actor_id, correction.at)
        for record in source.administrations:
            seen(record.actor_id, record.recorded_at)
        for use in source.uses:
            seen(use.actor_id, use.recorded_at)
        for assessment in source.period_assessments():
            seen(assessment.current.actor_id, assessment.current.recorded_at)
        for versions in source.assessment_versions.values():
            for version in versions:  # quem corrigiu aparece na nota e na legenda
                seen(version.actor_id, version.recorded_at)
        registrations = self.sources.registrations

        async def label(account_id: str, at: datetime) -> str | None:
            if registrations is None:
                return None
            found = await registrations.at(account_id, at)
            return None if found is None else found.label()

        people = {}
        for account_id, at in latest.items():
            account = await self.sources.accounts.get_account(account_id)
            if account is not None:
                people[account_id] = builder.Person(
                    account.full_name, account.role, await label(account_id, at)
                )
        generated: Mapping[str, str] = {"name": actor.name}
        registration = await label(actor.id, source.now)
        if registration:
            generated = {**generated, "registration": registration}
        return replace(source, people=people, generated_by=generated)
