"""Conformidade do AccessStore: os MESMOS casos contra o fake travado e contra o PostgreSQL.

O fake (`tests/contracts/access_fakes_004.py`) é a especificação executável de
`app/access/store.py`; divergência do PostgreSQL é defeito do `PostgresAccessStore`.
Os casos de PostgreSQL exigem `TEST_DATABASE_URL` (banco descartável, ex.: `neonur_test`);
sem a variável eles são IGNORADOS com motivo explícito, e isso não conta como aprovação.
Semântica e concorrência: .sdd/specs/004-acesso-equipe/logic/store-semantics.md.
"""

import asyncio
import hashlib
import os
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta

import psycopg.errors
import pytest

from app.access.models import Account, AuditEvent, NewAccount, NewSession, Role
from app.access.passwords import hash_password
from app.access.store import AccessStore, LastManager, UsernameTaken

T0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
LOCK_FOR = timedelta(minutes=15)
HASH = hash_password("senha-de-teste", log_n=4)
TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: conformidade com PostgreSQL ignorada"

Scenario = Callable[[AccessStore], Awaitable[None]]
# psycopg assíncrono não funciona no ProactorEventLoop (padrão no Windows).
SELECTOR_LOOP = asyncio.SelectorEventLoop


# Infraestrutura --------------------------------------------------------------------------------
@asynccontextmanager
async def open_store(kind: str):
    if kind == "memory":
        from tests.contracts.real_data_fakes_021 import StrongAccessStore

        yield StrongAccessStore()  # o fake da 004 mais `require_password_change` (021)
        return
    from app.access.postgres import PostgresAccessStore, open_pool

    pool = open_pool(TEST_DSN, max_size=8)
    await pool.open(wait=True)
    try:
        async with pool.connection() as conn:
            await conn.execute(
                "TRUNCATE access_audit, access_sessions, access_accounts RESTART IDENTITY CASCADE"
            )
        yield PostgresAccessStore(pool)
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
            async with open_store(kind) as store:
                await scenario(store)

        asyncio.run(main(), loop_factory=SELECTOR_LOOP)

    return runner


# Apoio -----------------------------------------------------------------------------------------
_counter = 0


async def make(store: AccessStore, username: str, role: Role = "enfermeiro") -> Account:
    global _counter
    _counter += 1
    created = await store.create_account(
        NewAccount(
            username=username,
            full_name=username.replace(".", " ").title(),
            role=role,
            password_hash=HASH,
            created_at=T0 + timedelta(seconds=_counter),
        ),
        AuditEvent("account_created", T0),
    )
    return created


async def login(store: AccessStore, account: Account, label: str, at: datetime = T0):
    return await store.record_login_success(
        account.id,
        now=at,
        session=NewSession(
            token_hash=hashlib.sha256(label.encode()).digest(),
            created_at=at,
            expires_at=at + timedelta(hours=12),
        ),
        audit=AuditEvent("login_success", at, actor_id=account.id, target_id=account.id),
    )


def failure(account: Account, at: datetime) -> dict:
    return {
        "failed": AuditEvent("login_failed", at, target_id=account.id),
        "locked": AuditEvent("account_locked", at, target_id=account.id),
    }


async def audit_types(store: AccessStore) -> list[str]:
    rows = await store.list_audit(since=None, until=None, username=None, before_id=None, limit=500)
    return [r.event.type for r in reversed(rows)]


# Casos -----------------------------------------------------------------------------------------
def test_ping(run):
    async def scenario(store: AccessStore) -> None:
        await store.ping()

    run(scenario)


def test_fr011_criar_conta_unicidade_e_consultas(run):
    async def scenario(store: AccessStore) -> None:
        eva = await make(store, "eva.lima")
        assert eva.id and eva.active is True and eva.must_change_password is True
        assert (eva.failed_attempts, eva.locked_until, eva.last_login_at) == (0, None, None)
        assert eva.password_hash == HASH and eva.role == "enfermeiro"

        with pytest.raises(UsernameTaken):
            await make(store, "eva.lima")
        assert await audit_types(store) == ["account_created"]

        rows = await store.list_audit(
            since=None, until=None, username=None, before_id=None, limit=10
        )
        assert rows[0].event.target_id == eva.id
        assert rows[0].target_username == "eva.lima"

        bia = await make(store, "bia.s", "cuidador")
        assert (await store.get_account(eva.id)) == eva
        assert (await store.get_account_by_username("bia.s")) == bia
        assert await store.get_account_by_username("ninguem") is None
        assert await store.get_account("00000000-0000-4000-8000-000000000000") is None
        assert [a.username for a in await store.list_accounts()] == ["eva.lima", "bia.s"]

    run(scenario)


def test_fr008_set_password_preserva_so_a_sessao_indicada(run):
    async def scenario(store: AccessStore) -> None:
        eva = await make(store, "eva.lima")
        s1 = await login(store, eva, "um")
        s2 = await login(store, eva, "dois")
        later = T0 + timedelta(minutes=5)
        await store.set_password(
            eva.id,
            HASH,
            must_change=False,
            now=later,
            keep_session_id=s1.id,
            audit=AuditEvent("password_changed", later, actor_id=eva.id, target_id=eva.id),
        )
        updated = await store.get_account(eva.id)
        assert updated is not None
        assert updated.must_change_password is False
        assert updated.password_changed_at == later
        assert (updated.failed_attempts, updated.locked_until) == (0, None)
        kept = await store.get_session(hashlib.sha256(b"um").digest())
        other = await store.get_session(hashlib.sha256(b"dois").digest())
        assert kept is not None and kept.revoked_at is None and kept.id == s1.id
        assert other is not None and other.revoked_at == later and other.id == s2.id
        assert (await audit_types(store))[-1] == "password_changed"

        await store.set_password(
            eva.id,
            HASH,
            must_change=True,
            now=later,
            keep_session_id=None,
            audit=AuditEvent("password_reset", later, target_id=eva.id),
        )
        revoked = await store.get_session(hashlib.sha256(b"um").digest())
        assert revoked is not None and revoked.revoked_at == later
        again = await store.get_account(eva.id)
        assert again is not None and again.must_change_password is True

    run(scenario)


def test_021_fr013_exigir_troca_nunca_desfaz_uma_troca_simultanea(run):
    async def scenario(store) -> None:
        ana = await make(store, "ana.souza")
        bia = await make(store, "bia.lima")
        new_hash = hash_password("bolo de fubá quente", log_n=4)

        async def change() -> None:
            await store.set_password(
                ana.id,
                new_hash,
                must_change=False,
                now=T0,
                keep_session_id=None,
                audit=AuditEvent("password_changed", T0, actor_id=ana.id, target_id=ana.id),
            )

        await change()
        assert await store.require_password_change(ana.id, seen_hash=HASH) is False
        current = await store.get_account(ana.id)
        assert (current.password_hash, current.must_change_password) == (new_hash, False)

        # Ao mesmo tempo, em qualquer ordem: a senha nova fica.
        await asyncio.gather(change(), store.require_password_change(ana.id, seen_hash=HASH))
        assert (await store.get_account(ana.id)).password_hash == new_hash

        assert await store.require_password_change(ana.id, seen_hash=new_hash) is True
        marked = await store.get_account(ana.id)
        assert (marked.password_hash, marked.must_change_password) == (new_hash, True)
        assert (await store.get_account(bia.id)).password_hash == HASH

    run(scenario)


def test_fr012_fr016_desativar_revoga_e_protege_o_ultimo_gestor(run):
    async def scenario(store: AccessStore) -> None:
        dr = await make(store, "dr.gestor", "gestor")
        eva = await make(store, "eva.lima")
        await login(store, eva, "eva")
        t = T0 + timedelta(minutes=1)

        before = await audit_types(store)
        with pytest.raises(LastManager):
            await store.set_active(
                dr.id, False, now=t, audit=AuditEvent("account_deactivated", t, target_id=dr.id)
            )
        assert (await store.get_account(dr.id)).active is True  # type: ignore[union-attr]
        assert await audit_types(store) == before  # nada gravado na recusa

        await store.set_active(
            eva.id, False, now=t, audit=AuditEvent("account_deactivated", t, target_id=eva.id)
        )
        gone = await store.get_session(hashlib.sha256(b"eva").digest())
        assert gone is not None and gone.revoked_at == t and gone.account.active is False

        await store.set_active(
            eva.id, True, now=t, audit=AuditEvent("account_reactivated", t, target_id=eva.id)
        )
        back = await store.get_account(eva.id)
        assert back is not None and back.active is True and back.must_change_password is True

        # Com dois gestores ativos, um pode sair.
        ana = await make(store, "ana.m", "gestor")
        await store.set_active(
            ana.id, False, now=t, audit=AuditEvent("account_deactivated", t, target_id=ana.id)
        )
        # Reativar quem já está ativo não exige nova troca de senha.
        await store.set_password(
            dr.id,
            HASH,
            must_change=False,
            now=t,
            keep_session_id=None,
            audit=AuditEvent("password_changed", t, actor_id=dr.id, target_id=dr.id),
        )
        await store.set_active(
            dr.id, True, now=t, audit=AuditEvent("account_reactivated", t, target_id=dr.id)
        )
        assert (await store.get_account(dr.id)).must_change_password is False  # type: ignore[union-attr]

    run(scenario)


def test_fr016_set_role_protege_o_ultimo_gestor(run):
    async def scenario(store: AccessStore) -> None:
        dr = await make(store, "dr.gestor", "gestor")
        eva = await make(store, "eva.lima")
        t = T0 + timedelta(minutes=1)

        with pytest.raises(LastManager):
            await store.set_role(
                dr.id, "cuidador", now=t, audit=AuditEvent("role_changed", t, target_id=dr.id)
            )
        assert (await store.get_account(dr.id)).role == "gestor"  # type: ignore[union-attr]

        await store.set_role(
            eva.id, "gestor", now=t, audit=AuditEvent("role_changed", t, target_id=eva.id)
        )
        await store.set_role(
            dr.id, "cuidador", now=t, audit=AuditEvent("role_changed", t, target_id=dr.id)
        )
        assert (await store.get_account(dr.id)).role == "cuidador"  # type: ignore[union-attr]
        await store.set_role(
            eva.id, "gestor", now=t, audit=AuditEvent("role_changed", t, target_id=eva.id)
        )  # manter o mesmo perfil do último gestor não é recusado

    run(scenario)


def test_fr005_falhas_bloqueio_e_nao_prorrogacao(run):
    async def scenario(store: AccessStore) -> None:
        eva = await make(store, "eva.lima")
        t = T0
        for i in range(4):
            t = T0 + timedelta(seconds=i)
            locked = await store.record_login_failure(
                eva.id, now=t, max_failures=5, lock_for=LOCK_FOR, **failure(eva, t)
            )
            assert locked is False
            current = await store.get_account(eva.id)
            assert current is not None and current.failed_attempts == i + 1

        t = T0 + timedelta(seconds=4)
        assert await store.record_login_failure(
            eva.id, now=t, max_failures=5, lock_for=LOCK_FOR, **failure(eva, t)
        )
        current = await store.get_account(eva.id)
        assert current is not None
        assert current.failed_attempts == 0 and current.locked_until == t + LOCK_FOR

        # Durante o bloqueio: grava a falha, não incrementa nem prorroga.
        during = t + timedelta(minutes=5)
        assert not await store.record_login_failure(
            eva.id, now=during, max_failures=5, lock_for=LOCK_FOR, **failure(eva, during)
        )
        current = await store.get_account(eva.id)
        assert current is not None
        assert current.failed_attempts == 0 and current.locked_until == t + LOCK_FOR
        types = await audit_types(store)
        assert types.count("login_failed") == 6 and types.count("account_locked") == 1

        # Depois de expirar, volta a contar do zero.
        after = t + LOCK_FOR + timedelta(seconds=1)
        assert not await store.record_login_failure(
            eva.id, now=after, max_failures=5, lock_for=LOCK_FOR, **failure(eva, after)
        )
        current = await store.get_account(eva.id)
        assert current is not None and current.failed_attempts == 1

        await store.unlock(
            eva.id, now=after, audit=AuditEvent("account_unlocked", after, target_id=eva.id)
        )
        current = await store.get_account(eva.id)
        assert current is not None
        assert (current.failed_attempts, current.locked_until) == (0, None)

    run(scenario)


def test_fr001_sessao_entrada_toque_e_encerramento_idempotente(run):
    async def scenario(store: AccessStore) -> None:
        eva = await make(store, "eva.lima")
        await store.record_login_failure(
            eva.id, now=T0, max_failures=5, lock_for=LOCK_FOR, **failure(eva, T0)
        )
        view = await login(store, eva, "token", T0 + timedelta(seconds=30))
        assert view.account.failed_attempts == 0 and view.account.locked_until is None
        assert view.account.last_login_at == T0 + timedelta(seconds=30)
        assert view.last_seen_at == view.created_at == T0 + timedelta(seconds=30)
        assert view.expires_at == view.created_at + timedelta(hours=12)
        assert view.revoked_at is None

        digest = hashlib.sha256(b"token").digest()
        found = await store.get_session(digest)
        assert found is not None and found.id == view.id
        assert await store.get_session(hashlib.sha256(b"outro").digest()) is None

        touch = T0 + timedelta(minutes=2)
        await store.touch_session(view.id, touch)
        touched = await store.get_session(digest)
        assert touched is not None and touched.last_seen_at == touch

        first = T0 + timedelta(minutes=3)
        await store.end_session(
            view.id, now=first, audit=AuditEvent("logout", first, actor_id=eva.id, target_id=eva.id)
        )
        second = T0 + timedelta(minutes=4)
        await store.end_session(view.id, now=second, audit=None)
        ended = await store.get_session(digest)
        assert ended is not None and ended.revoked_at == first  # só a primeira revogação vale
        assert (await audit_types(store)).count("logout") == 1

        await store.append_audit(AuditEvent("session_expired", second, target_id=eva.id))
        assert (await audit_types(store))[-1] == "session_expired"

    run(scenario)


def test_fr023_list_audit_filtros_ordem_e_paginacao(run):
    async def scenario(store: AccessStore) -> None:
        dr = await make(store, "dr.gestor", "gestor")
        eva = await make(store, "eva.lima")
        bia = await make(store, "bia.s")
        for i in range(3):
            at = T0 + timedelta(minutes=i)
            await store.append_audit(
                AuditEvent("password_reset", at, actor_id=dr.id, target_id=eva.id, detail={"n": i})
            )
        at = T0 + timedelta(minutes=10)
        await store.append_audit(AuditEvent("login_failed", at, target_id=bia.id))
        await store.append_audit(AuditEvent("login_failed", at))  # sem conta correspondente

        everything = await store.list_audit(
            since=None, until=None, username=None, before_id=None, limit=100
        )
        ids = [r.id for r in everything]
        assert ids == sorted(ids, reverse=True) and len(ids) == 3 + 3 + 2
        assert everything[0].actor_username is None and everything[0].target_username is None

        reset = [r for r in everything if r.event.type == "password_reset"]
        assert {(r.actor_username, r.target_username) for r in reset} == {("dr.gestor", "eva.lima")}
        assert sorted(r.event.detail["n"] for r in reset) == [0, 1, 2]

        for who in ("dr.gestor", "eva.lima"):  # ator OU alvo
            rows = await store.list_audit(
                since=None, until=None, username=who, before_id=None, limit=100
            )
            assert any(r.event.type == "password_reset" for r in rows)
        only_bia = await store.list_audit(
            since=None, until=None, username="bia.s", before_id=None, limit=100
        )
        assert [r.event.type for r in only_bia] == ["login_failed", "account_created"]

        window = await store.list_audit(
            since=T0 + timedelta(minutes=1),
            until=T0 + timedelta(minutes=2),
            username=None,
            before_id=None,
            limit=100,
        )  # inclusivo nos dois lados
        assert sorted(r.event.detail.get("n") for r in window) == [1, 2]

        page1 = await store.list_audit(
            since=None, until=None, username=None, before_id=None, limit=3
        )
        page2 = await store.list_audit(
            since=None, until=None, username=None, before_id=page1[-1].id, limit=3
        )
        assert len(page1) == 3 and [r.id for r in page2] == ids[3:6]
        assert all(r.id < page1[-1].id for r in page2)

    run(scenario)


def test_constitution_v_duas_desativacoes_simultaneas_uma_vence(run):
    async def scenario(store: AccessStore) -> None:
        a = await make(store, "gestor.a", "gestor")
        b = await make(store, "gestor.b", "gestor")
        t = T0 + timedelta(minutes=1)

        async def deactivate(account: Account) -> str:
            try:
                await store.set_active(
                    account.id,
                    False,
                    now=t,
                    audit=AuditEvent("account_deactivated", t, target_id=account.id),
                )
            except LastManager:
                return "recusada"
            return "ok"

        results = await asyncio.gather(deactivate(a), deactivate(b))
        assert sorted(results) == ["ok", "recusada"]
        accounts = await store.list_accounts()
        assert sum(1 for x in accounts if x.role == "gestor" and x.active) == 1
        assert (await audit_types(store)).count("account_deactivated") == 1

    run(scenario)


def test_fr005_falhas_simultaneas_nao_passam_do_limite(run):
    async def scenario(store: AccessStore) -> None:
        eva = await make(store, "eva.lima")

        async def fail(i: int) -> bool:
            at = T0 + timedelta(milliseconds=i)
            return await store.record_login_failure(
                eva.id, now=at, max_failures=5, lock_for=LOCK_FOR, **failure(eva, at)
            )

        results = await asyncio.gather(*(fail(i) for i in range(8)))
        assert sum(results) == 1  # um único bloqueio definido
        types = await audit_types(store)
        assert types.count("login_failed") == 8 and types.count("account_locked") == 1
        current = await store.get_account(eva.id)
        assert current is not None and current.failed_attempts == 0
        assert current.locked_until is not None

    run(scenario)


# Só PostgreSQL ---------------------------------------------------------------------------------
@pytest.fixture
def postgres_only(migrated_test_database) -> Callable[[Scenario], None]:
    def runner(scenario: Scenario) -> None:
        async def main() -> None:
            async with open_store("postgres") as store:
                await scenario(store)

        asyncio.run(main(), loop_factory=SELECTOR_LOOP)

    return runner


def test_constitution_v_falha_no_evento_desfaz_a_mudanca(postgres_only):
    async def scenario(store: AccessStore) -> None:
        dr = await make(store, "dr.gestor", "gestor")
        eva = await make(store, "eva.lima")
        t = T0 + timedelta(minutes=1)
        bogus = AuditEvent("tipo_inexistente", t, target_id=eva.id)  # type: ignore[arg-type]
        with pytest.raises(psycopg.errors.CheckViolation):
            await store.set_active(eva.id, False, now=t, audit=bogus)
        assert (await store.get_account(eva.id)).active is True  # type: ignore[union-attr]
        with pytest.raises(psycopg.errors.CheckViolation):
            await store.set_role(dr.id, "gestor", now=t, audit=bogus)
        assert await audit_types(store) == ["account_created", "account_created"]

    postgres_only(scenario)
