"""Conformidade do MedicationStore e das doses no TaskStore (017, T015): os MESMOS casos no fake
travado e no PostgreSQL.

O fake (`tests/contracts/medication_fakes_017.py`) é a especificação executável de
`app/medication/store.py` e das doses em `app/care/task_store.py`; divergência do PostgreSQL é
defeito do `PostgresMedicationStore`/`PostgresTaskStore`. Os casos de PostgreSQL exigem
`TEST_DATABASE_URL`; sem ela são IGNORADOS com motivo explícito, o que não conta como aprovação.
"""

import asyncio
import os
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from typing import Any

import pytest

from app.care.assignment_models import Schedule
from app.care.models import CareEvent
from app.care.routine import house_instant
from app.care.store import RequestReplayed
from app.care.task_models import NewTask
from app.care.task_store import TaskClosed, TaskTaken
from app.medication.models import (
    MedState,
    NewAdministration,
    NewMedication,
    NewPrescription,
    NewPrescriptionFile,
    PrescriptionState,
    Snapshot,
)
from app.medication.store import (
    AdministrationChanged,
    MedConflict,
    PrescriptionFileMissing,
    PrescriptionInUse,
    PrescriptionNotFound,
)

T0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)  # segunda 09:00 em São Paulo
DAY = date(2026, 12, 7)
TTL = timedelta(minutes=15)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"


@dataclass
class Ctx:
    meds: Any
    tasks: Any
    actors: list[str]
    resident: str
    other_resident: str
    kind: str


Scenario = Callable[[Ctx], Awaitable[None]]


def state(**changes: Any) -> MedState:
    base = MedState(
        name="Losartana potássica",
        strength="50 mg",
        form="comprimido",
        route="oral",
        dose="1 comprimido",
        kind="scheduled",
        schedule=Schedule("daily", (time(8), time(20))),
        in_routine=True,
        prn_when=None,
        prn_limit=None,
        starts_on=DAY,
        ends_on=None,
        ended_at=None,
        end_reason=None,
        guidance=None,
        prescription_id=None,
    )
    return replace(base, **changes)


def event(ctx: Ctx, kind: str, rid: str | None = None, *, name: str = "Losartana 50 mg"):
    return CareEvent(
        type=kind,  # type: ignore[arg-type]
        at=T0,
        actor_id=ctx.actors[0],
        actor_name="Enfermeira",
        template_id=None,
        template_name=name,
        version=1,
        request_id=rid if rid is not None else str(uuid.uuid4()),
    )


def dose(med_id: str, ctx: Ctx, moment: time, day: date = DAY) -> NewTask:
    return NewTask(
        resident_id=ctx.resident,
        assignment_id=None,
        template_id=None,
        template_version=0,
        day=day,
        time=moment,
        scheduled_at=house_instant(day, moment),
        medication_id=med_id,
    )


def administration(
    ctx: Ctx, med_id: str, task_id: str | None, outcome: str = "given", **changes: Any
) -> NewAdministration:
    base = NewAdministration(
        medication_id=med_id,
        resident_id=ctx.resident,
        task_id=task_id,
        scheduled_at=house_instant(DAY, time(8)) if task_id else None,
        given_at=T0,
        outcome=outcome,  # type: ignore[arg-type]
        note=None if outcome == "given" and task_id else "Observação",
        actor_id=ctx.actors[1],
        actor_name="Ana Cuidadora",
        recorded_at=T0,
        snapshot=Snapshot("Losartana potássica", "50 mg", "comprimido", "oral", "1 comprimido"),
        request_id=str(uuid.uuid4()),
    )
    return replace(base, **changes)


@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
        from tests.contracts.care_fakes_010 import InMemoryCareStore
        from tests.contracts.complementos_fakes_020 import InMemoryMedicationStore020
        from tests.contracts.medication_fakes_017 import InMemoryDoseTaskStore

        care: Any = InMemoryCareStore()
        tasks = InMemoryDoseTaskStore(care, InMemoryAssignmentStore(care))
        yield Ctx(
            InMemoryMedicationStore020(care, tasks),
            tasks,
            [str(uuid.uuid4()), str(uuid.uuid4())],
            str(uuid.uuid4()),
            str(uuid.uuid4()),
            kind,
        )
        return
    from app.access.postgres import open_pool
    from app.care.task_postgres import PostgresTaskStore
    from app.medication.postgres import PostgresMedicationStore

    pool = open_pool(TEST_DSN, max_size=8)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE med_administrations, med_changes, med_requests, med_prescriptions,"
                " med_prescription_files, care_task_notes, care_task_corrections, care_tasks,"
                " care_task_days, care_routine_not_generated, care_routine_pauses,"
                " care_assignments, care_events, care_template_versions, care_templates,"
                " care_catalog_seed, care_variables, care_variables_seed, resident_history,"
                " resident_files, residents, access_audit, access_sessions, access_accounts"
                " RESTART IDENTITY CASCADE"
            )
            actors = []
            for name, role in (("enf", "enfermeiro"), ("ana", "cuidador")):
                cursor = await conn.execute(
                    "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                    " created_at) VALUES (%s, %s, %s, 'x', %s) RETURNING id",
                    (name, name.title(), role, T0),
                )
                actors.append(str((await cursor.fetchone())["id"]))
            residents = []
            for _ in range(2):
                resident = str(uuid.uuid4())
                await conn.execute(
                    "INSERT INTO residents (id, version, data, created_at, created_by_name,"
                    " updated_at, updated_by_name) VALUES (%s, 1, '{\"name\": \"R\"}', %s, 'X',"
                    " %s, 'X')",
                    (resident, T0, T0),
                )
                residents.append(resident)
        yield Ctx(
            PostgresMedicationStore(pool),
            PostgresTaskStore(pool),
            actors,
            residents[0],
            residents[1],
            kind,
        )
    finally:
        await pool.close()


@pytest.fixture(scope="session")
def migrated_test_database() -> None:
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)
    from app.db.migrate import migrate

    migrate(TEST_DSN)


@pytest.fixture(params=["memory", "postgres"])
def run(request: pytest.FixtureRequest) -> Callable[[Scenario], None]:
    kind: str = request.param
    if kind == "postgres":
        request.getfixturevalue("migrated_test_database")

    def runner(scenario: Scenario) -> None:
        async def main() -> None:
            async with open_store(kind) as ctx:
                await scenario(ctx)

        asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)

    return runner


async def create(ctx: Ctx, **changes: Any):
    new = NewMedication(ctx.resident, state(**changes))
    return await ctx.meds.create(
        new, at=T0, actor_name="Enfermeira", event=event(ctx, "medication_created")
    )


# Cadastro, edição e troca ---------------------------------------------------------------------
def test_cadastro_edicao_historico_e_troca_ligada(run):
    async def scenario(ctx: Ctx) -> None:
        rid = str(uuid.uuid4())
        new = NewMedication(ctx.resident, state())
        med = await ctx.meds.create(
            new, at=T0, actor_name="Enfermeira", event=event(ctx, "medication_created", rid)
        )
        assert med.version == 1 and med.state == state()
        with pytest.raises(RequestReplayed):
            await ctx.meds.create(
                new, at=T0, actor_name="Enfermeira", event=event(ctx, "medication_created", rid)
            )
        assert [m.id for m in await ctx.meds.list_for_resident(ctx.resident)] == [med.id]
        assert [m.id for m in await ctx.meds.scheduled()] == [med.id]

        later = T0 + timedelta(minutes=5)
        edited = await ctx.meds.update(
            med.id,
            expected_version=1,
            state=state(strength="100 mg"),
            at=later,
            actor_name="Enfermeira",
            event=event(ctx, "medication_updated"),
            before={"strength": "50 mg"},
            after={"strength": "100 mg"},
        )
        assert edited.version == 2 and edited.state.strength == "100 mg"
        with pytest.raises(MedConflict) as stale:
            await ctx.meds.update(
                med.id,
                expected_version=1,
                state=state(),
                at=later,
                actor_name="Enfermeira",
                event=event(ctx, "medication_updated"),
                before={},
                after={},
            )
        assert stale.value.current.version == 2
        changes = await ctx.meds.changes(med.id)
        assert [(c.before, c.after) for c in changes] == [
            ({"strength": "50 mg"}, {"strength": "100 mg"})
        ]

        old, created = await ctx.meds.replace(
            med.id,
            expected_version=2,
            ended=state(strength="100 mg", ends_on=DAY),
            new=NewMedication(ctx.resident, state(strength="200 mg", starts_on=DAY + timedelta(1))),
            at=later,
            actor_name="Enfermeira",
            end_event=replace(event(ctx, "medication_replaced"), request_id=None),
            create_event=event(ctx, "medication_created"),
        )
        assert old.replaced_by_id == created.id and created.replaces_id == old.id
        assert old.state.ends_on == DAY and old.version == 3
        assert created.version == 1 and created.state.strength == "200 mg"
        types = [r.event.type for r in await ctx.meds.history(med.id)]
        assert types == ["medication_replaced", "medication_updated", "medication_created"]
        assert [m.id for m in await ctx.meds.list_for_resident(ctx.resident)] == [
            med.id,
            created.id,
        ]

    run(scenario)


# Doses na Rotina ------------------------------------------------------------------------------
def test_doses_uma_por_horario_reconciliacao_e_fora_da_aba_cuidados(run):
    async def scenario(ctx: Ctx) -> None:
        med = await create(ctx)
        await ctx.tasks.materialize(
            DAY, [dose(med.id, ctx, time(8)), dose(med.id, ctx, time(20))], at=T0
        )
        await ctx.tasks.materialize(DAY, [dose(med.id, ctx, time(8))], at=T0)  # nada duplica
        found = await ctx.tasks.doses(ctx.resident, start=DAY, end=DAY)
        assert [(t.time, t.kind, t.medication_id, t.status) for t in found] == [
            (time(8), "medication", med.id, "pending"),
            (time(20), "medication", med.id, "pending"),
        ]
        assert all(t.assignment_id is None and t.template_id is None for t in found)
        assert await ctx.tasks.doses(ctx.other_resident, start=DAY, end=DAY) == []

        # Desligar no meio do dia: depois da meia-noite, nada desejado -> canceladas
        midnight = house_instant(DAY, time(0))
        await ctx.tasks.reconcile_doses(med.id, after=midnight, now=T0, ttl=TTL, desired=[])
        statuses = {
            t.time: t.status for t in await ctx.tasks.doses(ctx.resident, start=DAY, end=DAY)
        }
        assert statuses == {time(8): "cancelled", time(20): "cancelled"}
        # Religar às 09:00: só o que vem depois de agora volta
        await ctx.tasks.reconcile_doses(
            med.id,
            after=T0,
            now=T0,
            ttl=TTL,
            desired=[dose(med.id, ctx, time(8)), dose(med.id, ctx, time(20))],
        )
        statuses = {
            t.time: t.status for t in await ctx.tasks.doses(ctx.resident, start=DAY, end=DAY)
        }
        assert statuses == {time(8): "cancelled", time(20): "pending"}

        task = next(t for t in found if t.time == time(20))
        await ctx.meds.record_dose(
            task.id,
            administration(ctx, med.id, task.id),
            now=T0,
            ttl=TTL,
            event=event(ctx, "dose_recorded"),
        )
        listed = await ctx.tasks.records_for_resident(ctx.resident, before=None, limit=10)
        assert listed == []  # a aba Cuidados nunca lista doses

    run(scenario)


def test_registro_da_dose_correcao_e_so_o_vigente(run):
    async def scenario(ctx: Ctx) -> None:
        med = await create(ctx)
        await ctx.tasks.materialize(DAY, [dose(med.id, ctx, time(8))], at=T0)
        (task,) = await ctx.tasks.doses(ctx.resident, start=DAY, end=DAY)
        await ctx.tasks.claim(
            task.id,
            actor_id=ctx.actors[0],
            actor_name="Enfermeira",
            now=T0,
            ttl=TTL,
            event=replace(event(ctx, "task_started"), request_id=None, medication_id=med.id),
        )
        with pytest.raises(TaskTaken):  # reservada pela enfermeira
            await ctx.meds.record_dose(
                task.id,
                administration(ctx, med.id, task.id),
                now=T0,
                ttl=TTL,
                event=event(ctx, "dose_recorded"),
            )
        later = T0 + TTL + timedelta(minutes=1)  # a reserva venceu
        first = await ctx.meds.record_dose(
            task.id,
            administration(ctx, med.id, task.id, recorded_at=later, given_at=later),
            now=later,
            ttl=TTL,
            event=event(ctx, "dose_recorded"),
        )
        assert first.replaced_by_id is None and first.outcome == "given"
        assert first.snapshot.strength == "50 mg"
        done = await ctx.tasks.get(task.id)
        assert done.status == "completed" and done.values == {"administered": True}
        assert done.done_by_id == ctx.actors[1] and done.lock is None
        with pytest.raises(TaskClosed):
            await ctx.meds.record_dose(
                task.id,
                administration(ctx, med.id, task.id),
                now=later,
                ttl=TTL,
                event=event(ctx, "dose_recorded"),
            )

        fix_rid = str(uuid.uuid4())
        fixed = await ctx.meds.correct(
            first.id,
            administration(
                ctx,
                med.id,
                task.id,
                "not_given",
                note="Recusou",
                actor_id=ctx.actors[0],
                actor_name="Enfermeira",
                request_id=fix_rid,
            ),
            now=later,
            event=event(ctx, "dose_corrected", fix_rid),
        )
        assert fixed.replaces_id == first.id and fixed.replaced_by_id is None
        assert (await ctx.meds.find_administration(fix_rid)).id == fixed.id
        corrected = await ctx.tasks.get(task.id)
        assert (corrected.status, corrected.skip_reason, corrected.skip_note) == (
            "skipped",
            "other",
            "Recusou",
        )
        assert corrected.done_by_id == ctx.actors[1]  # autor do primeiro registro fica
        with pytest.raises(AdministrationChanged):
            await ctx.meds.correct(
                first.id,
                administration(ctx, med.id, task.id),
                now=later,
                event=event(ctx, "dose_corrected"),
            )
        chain = await ctx.meds.administrations_of_task(task.id)
        assert [(a.id, a.replaced_by_id) for a in chain] == [
            (first.id, fixed.id),
            (fixed.id, None),
        ]
        assert (await ctx.meds.get_administration(first.id)).replaced_by_id == fixed.id
        everything = await ctx.meds.administrations_for_resident(
            ctx.resident, since=house_instant(DAY, time(0)), until=house_instant(DAY, time(23))
        )
        assert {a.id for a in everything} == {first.id, fixed.id}

    run(scenario)


def test_se_necessario_e_receitas(run):
    async def scenario(ctx: Ctx) -> None:
        file_rid = str(uuid.uuid4())
        new_file = NewPrescriptionFile(
            id=str(uuid.uuid4()),
            resident_id=ctx.resident,
            content_type="image/jpeg",
            size=12,
            uploaded_at=T0,
            uploaded_by_name="Enfermeira",
        )
        file, created = await ctx.meds.add_file(new_file, request_id=file_rid)
        assert created and file.id == new_file.id
        again, created = await ctx.meds.add_file(
            replace(new_file, id=str(uuid.uuid4())), request_id=file_rid
        )
        assert not created and again.id == file.id
        with pytest.raises(PrescriptionFileMissing):
            await ctx.meds.add_prescription(
                NewPrescription(
                    ctx.other_resident, file.id, PrescriptionState("Dr. A", None, DAY, None, None)
                ),
                at=T0,
                actor_name="Enfermeira",
                event=event(ctx, "prescription_added", name="Receita · Dr. A"),
            )
        prescription = await ctx.meds.add_prescription(
            NewPrescription(
                ctx.resident, file.id, PrescriptionState("Dr. A", "CRM 1", DAY, None, None)
            ),
            at=T0,
            actor_name="Enfermeira",
            event=event(ctx, "prescription_added", name="Receita · Dr. A"),
        )
        with pytest.raises(PrescriptionNotFound):  # receita de outro residente
            await ctx.meds.create(
                NewMedication(ctx.other_resident, state(prescription_id=prescription.id)),
                at=T0,
                actor_name="Enfermeira",
                event=event(ctx, "medication_created"),
            )
        prn = await create(
            ctx,
            kind="prn",
            schedule=None,
            in_routine=False,
            prn_when="Dor",
            prescription_id=prescription.id,
        )
        with pytest.raises(PrescriptionInUse):
            await ctx.meds.delete_prescription(
                prescription.id,
                expected_version=1,
                at=T0,
                actor_name="Enfermeira",
                event=event(ctx, "prescription_deleted", name="Receita · Dr. A"),
            )
        given = await ctx.meds.record_prn(
            administration(ctx, prn.id, None), event=event(ctx, "prn_recorded")
        )
        assert given.task_id is None and given.scheduled_at is None
        assert [a.id for a in await ctx.meds.administrations_for_medication(prn.id)] == [given.id]

        loose = await ctx.meds.add_prescription(
            NewPrescription(
                ctx.resident, file.id, PrescriptionState("Dr. B", None, DAY, None, None)
            ),
            at=T0,
            actor_name="Enfermeira",
            event=event(ctx, "prescription_added", name="Receita · Dr. B"),
        )
        deleted = await ctx.meds.delete_prescription(
            loose.id,
            expected_version=1,
            at=T0,
            actor_name="Enfermeira",
            event=event(ctx, "prescription_deleted", name="Receita · Dr. B"),
        )
        assert deleted.deleted and deleted.version == 2
        assert [p.id for p in await ctx.meds.prescriptions(ctx.resident)] == [prescription.id]
        assert (await ctx.meds.get_prescription(loose.id)).deleted

    run(scenario)


# Logs com o módulo desligado (FR-026) ----------------------------------------------------------
def test_logs_no_postgresql_escondem_a_medicacao_quando_desligada(migrated_test_database):
    from app.logs.postgres import PostgresLogsStore
    from app.logs.store import LogQuery

    async def main() -> None:
        async with open_store("postgres") as ctx:
            await create(ctx)
            logs = PostgresLogsStore(ctx.meds._pool)
            shown = await logs.list_logs(LogQuery(kind="care"))
            assert [e.type for e in shown] == ["medication_created"]
            assert await logs.list_logs(LogQuery(kind="care", include_medication=False)) == []

    asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)


def test_020_dose_variavel_aplicada_e_motivo_gravados_e_corrigidos(run):
    async def scenario(ctx: Ctx) -> None:
        med = await create(
            ctx,
            route="subcutanea",
            dose="Dose variável (UI)",
            dose_variable=True,
            dose_unit="UI",
            dose_rule="Conforme glicemia",
        )
        assert (await ctx.meds.get(med.id)).state == med.state
        assert med.state.dose_rule == "Conforme glicemia"
        made = await ctx.meds.record_prn(
            administration(ctx, med.id, None, applied_amount=Decimal("4.50"), applied_unit="UI"),
            event=event(ctx, "prn_recorded"),
        )
        assert (made.applied_amount, made.applied_unit, made.reason) == (
            Decimal("4.50"),
            "UI",
            None,
        )
        fixed = await ctx.meds.correct(
            made.id,
            administration(ctx, med.id, None, "not_given", reason="hospital"),
            now=T0,
            event=event(ctx, "dose_corrected"),
        )
        assert (fixed.applied_amount, fixed.reason) == (None, "hospital")

        # FR-004 (T052): os Logs leem a dose e o motivo do registro, pelo `requestId`
        if ctx.kind == "postgres":
            from app.logs.postgres import PostgresLogsStore
            from app.logs.store import LogQuery

            for amount, reason in (("2.50", None), (None, "away")):
                record = administration(
                    ctx,
                    med.id,
                    None,
                    "given" if amount else "not_given",
                    applied_amount=amount and Decimal(amount),
                    applied_unit=amount and "UI",
                    reason=reason,
                )
                await ctx.meds.record_prn(
                    record, event=event(ctx, "prn_recorded", record.request_id)
                )
            shown = await PostgresLogsStore(ctx.meds._pool).list_logs(LogQuery(kind="care"))
            found = [e.detail for e in shown if e.type == "prn_recorded" and e.detail]
            assert found == [{"reason": "away"}, {"reason": "2,5 UI"}]

    run(scenario)
