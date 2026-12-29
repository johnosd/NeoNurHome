"""020 (US2, T025): validação do registro profissional e o `RegistrationStore` no PostgreSQL."""

from datetime import timedelta

import pytest

from app.access.models import AuditEvent, NewAccount
from app.access.registrations import (
    InvalidRegistration,
    Registration,
    parse_registration,
    registration_json,
)
from tests import test_residents_store_conformance as base
from tests.test_residents_record_number import run_postgres

pytestmark = pytest.mark.filterwarnings("ignore::DeprecationWarning")

VALID = {"council": "coren", "number": " 123456-a ", "uf": "mg"}


def test_normaliza_e_monta_o_rotulo():
    value = parse_registration(VALID)
    assert value == Registration("COREN", "123456-A", "MG")
    assert registration_json(value)["label"] == "COREN 123456-A MG"
    other = parse_registration({"council": "OUTRO", "other": "crfa", "number": "9", "uf": "SP"})
    assert registration_json(other) == {
        "council": "OUTRO",
        "number": "9",
        "uf": "SP",
        "other": "CRFA",
        "label": "CRFA 9 SP",
    }
    assert parse_registration(None) is None


@pytest.mark.parametrize(
    "patch,field",
    [
        ({"council": "XYZ"}, "council"),
        ({"council": "OUTRO"}, "other"),
        ({"number": "12.345/6"}, "number"),
        ({"number": "1" * 21}, "number"),
        ({"uf": "ZZ"}, "uf"),
    ],
)
def test_recusa_por_campo(patch, field):
    with pytest.raises(InvalidRegistration) as error:
        parse_registration(VALID | patch)
    assert error.value.field == field


def test_corpo_que_nao_e_objeto():
    with pytest.raises(InvalidRegistration) as error:
        parse_registration("COREN 1 MG")
    assert error.value.field == "registration"


def test_historico_so_de_anexar_e_vigente_no_instante():
    async def scenario(ctx) -> None:
        from app.access.postgres import PostgresAccessStore
        from app.access.registrations_postgres import PostgresRegistrationStore

        accounts = PostgresAccessStore(ctx.store._pool)
        account = await accounts.create_account(
            NewAccount("ana.lima", "Ana Lima", "enfermeiro", "hash", base.T0),
            AuditEvent("account_created", base.T0),
        )
        store = PostgresRegistrationStore(ctx.store._pool)
        first = Registration("COREN", "1", "MG")
        later = base.T0 + timedelta(hours=1)

        async def save(value, at) -> None:
            await store.set(
                account.id,
                value,
                at=at,
                actor_id=account.id,
                actor_name="Ana Lima",
                audit=AuditEvent("registration_changed", at, target_id=account.id),
            )

        await save(None, base.T0)  # nada vigente: não grava
        assert await store.history(account.id) == []
        await save(first, base.T0)
        await save(first, later)  # igual ao vigente: não grava
        await save(None, later)
        assert [r.registration for r in await store.history(account.id)] == [first, None]
        assert await store.at(account.id, base.T0) == first
        assert await store.at(account.id, later) is None
        assert await store.current([account.id]) == {}
        assert await store.current() == {}

    run_postgres(scenario)
