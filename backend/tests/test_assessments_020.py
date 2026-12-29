"""020 (US3, T032): validação da avaliação e o `AssessmentStore` no PostgreSQL."""

import uuid
from datetime import date, timedelta

import pytest

from app.residents.assessments import (
    AssessmentConflict,
    InvalidAssessment,
    NewAssessment,
    parse_assessment,
)
from app.residents.store import RequestReplayed
from tests import test_residents_store_conformance as base
from tests.test_residents_record_number import run_postgres

pytestmark = pytest.mark.filterwarnings("ignore::DeprecationWarning")

TODAY = date(2026, 12, 29)


def parse(data, assessed_on="2026-12-29"):
    return parse_assessment({"assessedOn": assessed_on, "data": data}, today=TODAY)


def test_normaliza_descarta_vazios_e_condicionais():
    _, data, measures = parse(
        {
            "vitals": {"weight": "72.50", "temperature": 36, "heartRate": ""},
            "headNeck": {"vision": "Preservada", "visionSide": ["Direito"], "scalp": []},
            "cardio": {"pulse": ["Cheio", "Presente"]},
            "respiratory": {"adventitious": ["Roncos"], "adventitiousWhere": " base "},
            "medications": [{}, {"name": " Losartana ", "dose": "50 mg"}],
            "notes": "  ",
        }
    )
    assert data == {
        "vitals": {"weight": "72.5", "temperature": "36"},
        "headNeck": {"vision": "Preservada"},
        "cardio": {"pulse": ["Presente", "Cheio"]},
        "respiratory": {"adventitious": ["Roncos"], "adventitiousWhere": "base"},
        "medications": [{"name": "Losartana", "dose": "50 mg"}],
    }
    assert [(m.variable_code, m.value, m.unit) for m in measures] == [
        ("peso", "72.5", "kg"),
        ("temperatura", "36", "°C"),
    ]


@pytest.mark.parametrize(
    "data,field,reason",
    [
        ({"x": 1}, "x", "invalid"),
        ({"vitals": {"x": 1}}, "vitals.x", "invalid"),
        ({"vitals": {"weight": "500"}}, "vitals.weight", "out-of-range"),
        ({"vitals": {"weight": "72,5"}}, "vitals.weight", "invalid"),
        ({"vitals": {"systolic": 120}}, "vitals.diastolic", "paired"),
        ({"dependency": {"eating": 4}}, "dependency.eating", "invalid"),
        ({"skin": {"color": "Azul"}}, "skin.color", "invalid"),
        ({"medications": [{"dose": "1"}]}, "medications.0.name", "required"),
        ({"notes": "a" * 2001}, "notes", "too-long"),
    ],
)
def test_recusa_com_o_caminho(data, field, reason):
    with pytest.raises(InvalidAssessment) as error:
        parse(data)
    assert (error.value.field, error.value.reason) == (field, reason)


@pytest.mark.parametrize(
    "value,reason", [(None, "required"), ("29/12/2026", "invalid"), ("2026-12-30", "future")]
)
def test_data_da_avaliacao(value, reason):
    with pytest.raises(InvalidAssessment) as error:
        parse({}, value)
    assert (error.value.field, error.value.reason) == ("assessedOn", reason)


def test_postgres_versoes_medidas_e_reenvio():
    async def scenario(ctx) -> None:
        from app.residents.assessment_postgres import PostgresAssessmentStore

        store = PostgresAssessmentStore(ctx.store._pool)
        resident = await base.make(ctx, "Ana Lima")
        assessed_on, data, measures = parse({"vitals": {"weight": "72.5"}})

        def new(request_id):
            return NewAssessment(
                resident.id,
                assessed_on,
                data,
                measures,
                ctx.actor,
                "Ator Teste",
                "COREN 1 MG",
                base.T0,
                request_id,
            )

        request_id = str(uuid.uuid4())
        event = base.event(ctx, "assessment_recorded", resident.id)
        made = await store.create(new(request_id), event=event)
        assert (await store.find_request(request_id)).id == made.id
        with pytest.raises(RequestReplayed):
            await store.create(new(str(uuid.uuid4())), event=event)
        assert len(await store.list_for_resident(resident.id)) == 1

        async def correct(expected, weight):
            _, changed, found = parse({"vitals": {"weight": weight}})
            return await store.correct(
                made.id,
                expected_version=expected,
                assessed_on=assessed_on - timedelta(days=1),
                data=changed,
                measures=found,
                actor_id=ctx.actor,
                actor_name="Outra",
                actor_registration=None,
                recorded_at=base.T0,
                request_id=str(uuid.uuid4()),
                event=base.event(ctx, "assessment_corrected", resident.id),
            )

        assert (await correct(1, "71.8")).current.version == 2
        with pytest.raises(AssessmentConflict):
            await correct(1, "70")
        assert [v.version for v in await store.versions(made.id)] == [1, 2]
        async with ctx.store._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT value_number, date_only, source FROM resident_measurement_series"
                " WHERE resident_id = %s",
                (resident.id,),
            )
            rows = await cursor.fetchall()
        assert [(str(r["value_number"]), r["date_only"], r["source"]) for r in rows] == [
            ("71.80", True, "assessment")
        ]

    run_postgres(scenario)
