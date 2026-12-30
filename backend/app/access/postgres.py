"""`AccessStore` sobre PostgreSQL (psycopg 3 + psycopg_pool).

Implementa exatamente o Protocol de `store.py`; o fake em memória travado é a especificação
(`tests/test_access_store_conformance.py` roda os mesmos casos nos dois). Semântica em
.sdd/specs/004-acesso-equipe/logic/store-semantics.md:

* uma transação por operação: a mudança e o(s) evento(s) do registro ficam juntos
  (Constitution V); um erro ao gravar o evento desfaz a mudança;
* o último gestor é protegido aqui, travando de uma vez, em ordem de `id`, a conta alvo e todos
  os gestores ativos (`SELECT … FOR UPDATE … ORDER BY id`): duas desativações simultâneas
  não deixam a casa sem gestor e não geram deadlock;
* a contagem de falhas de entrada roda sob `FOR UPDATE` da conta, para o limite não ser
  contornado por abas simultâneas;
* o tempo vem sempre da aplicação (`now`), nunca de `now()` do SQL;
* a URL do banco é segredo: nunca aparece em log nem em mensagem.
"""

from dataclasses import replace
from datetime import datetime, timedelta
from typing import Any

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.access.models import (
    Account,
    AuditEvent,
    AuditRecord,
    NewAccount,
    NewSession,
    Role,
    SessionView,
)
from app.access.store import AccountNotFound, LastManager, UsernameTaken

_ACCOUNT_FIELDS = (
    "id",
    "username",
    "full_name",
    "role",
    "password_hash",
    "active",
    "must_change_password",
    "failed_attempts",
    "locked_until",
    "created_at",
    "last_login_at",
    "password_changed_at",
)
_ACCOUNT_COLUMNS = ", ".join(_ACCOUNT_FIELDS)
_JOINED_ACCOUNT_COLUMNS = ", ".join(f"a.{name} AS a_{name}" for name in _ACCOUNT_FIELDS)


def open_pool(dsn: str, *, min_size: int = 1, max_size: int = 4) -> AsyncConnectionPool:
    """Cria o pool fechado; quem chama faz `await pool.open()` e `await pool.close()`."""
    return AsyncConnectionPool(
        dsn,
        min_size=min_size,
        max_size=max_size,
        open=False,
        timeout=5.0,
        check=AsyncConnectionPool.check_connection,
        kwargs={"row_factory": dict_row, "options": "-c timezone=UTC"},
    )


def _account(row: dict[str, Any], prefix: str = "") -> Account:
    values = {name: row[prefix + name] for name in _ACCOUNT_FIELDS}
    values["id"] = str(values["id"])
    return Account(**values)


def _event(row: dict[str, Any]) -> AuditEvent:
    return AuditEvent(
        type=row["type"],
        at=row["at"],
        actor_id=None if row["actor_id"] is None else str(row["actor_id"]),
        target_id=None if row["target_id"] is None else str(row["target_id"]),
        detail=row["detail"],
    )


async def _insert_audit(conn: AsyncConnection, event: AuditEvent) -> None:
    await conn.execute(
        "INSERT INTO access_audit (at, type, actor_id, target_id, detail)"
        " VALUES (%s, %s, %s, %s, %s)",
        (event.at, event.type, event.actor_id, event.target_id, Jsonb(dict(event.detail))),
    )


class PostgresAccessStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def ping(self) -> None:
        async with self._pool.connection() as conn:
            await conn.execute("SELECT 1")

    # Contas --------------------------------------------------------------------------
    async def get_account_by_username(self, username: str) -> Account | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_ACCOUNT_COLUMNS} FROM access_accounts WHERE username = %s", (username,)
            )
            row = await cursor.fetchone()
        return None if row is None else _account(row)

    async def get_account(self, account_id: str) -> Account | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_ACCOUNT_COLUMNS} FROM access_accounts WHERE id = %s", (account_id,)
            )
            row = await cursor.fetchone()
        return None if row is None else _account(row)

    async def list_accounts(self) -> list[Account]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_ACCOUNT_COLUMNS} FROM access_accounts ORDER BY created_at, username"
            )
            return [_account(row) for row in await cursor.fetchall()]

    async def create_account(self, account: NewAccount, audit: AuditEvent) -> Account:
        try:
            async with self._pool.connection() as conn, conn.transaction():
                cursor = await conn.execute(
                    "INSERT INTO access_accounts"
                    " (username, full_name, role, password_hash, created_at)"
                    " VALUES (%s, %s, %s, %s, %s)"
                    f" RETURNING {_ACCOUNT_COLUMNS}",
                    (
                        account.username,
                        account.full_name,
                        account.role,
                        account.password_hash,
                        account.created_at,
                    ),
                )
                row = await cursor.fetchone()
                assert row is not None
                created = _account(row)
                await _insert_audit(conn, replace(audit, target_id=created.id))
        except UniqueViolation:
            raise UsernameTaken(account.username) from None
        return created

    async def set_password(
        self,
        account_id: str,
        password_hash: str,
        *,
        must_change: bool,
        now: datetime,
        keep_session_id: str | None,
        audit: AuditEvent,
    ) -> None:
        async with self._pool.connection() as conn, conn.transaction():
            cursor = await conn.execute(
                "UPDATE access_accounts SET password_hash = %s, must_change_password = %s,"
                " password_changed_at = %s, failed_attempts = 0, locked_until = NULL"
                " WHERE id = %s",
                (password_hash, must_change, now, account_id),
            )
            if cursor.rowcount == 0:
                raise AccountNotFound(account_id)
            await conn.execute(
                "UPDATE access_sessions SET revoked_at = %(now)s"
                " WHERE account_id = %(account)s AND revoked_at IS NULL"
                " AND (%(keep)s::uuid IS NULL OR id <> %(keep)s::uuid)",
                {"now": now, "account": account_id, "keep": keep_session_id},
            )
            await _insert_audit(conn, audit)

    async def require_password_change(self, account_id: str, *, seen_hash: str) -> bool:
        """021: só marca; condicionado ao hash para não desfazer uma troca simultânea (R-003)."""
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "UPDATE access_accounts SET must_change_password = true"
                " WHERE id = %s AND password_hash = %s",
                (account_id, seen_hash),
            )
            return cursor.rowcount == 1

    async def _lock_target_and_managers(
        self, conn: AsyncConnection, account_id: str
    ) -> tuple[Account, bool]:
        """Trava a conta alvo e os gestores ativos em ordem de `id`; diz se há outro gestor."""
        cursor = await conn.execute(
            f"SELECT {_ACCOUNT_COLUMNS} FROM access_accounts"
            " WHERE id = %s OR (role = 'gestor' AND active)"
            " ORDER BY id FOR UPDATE",
            (account_id,),
        )
        rows = await cursor.fetchall()
        accounts = [_account(row) for row in rows]
        target = next((a for a in accounts if a.id == account_id), None)
        if target is None:
            raise AccountNotFound(account_id)
        other_manager = any(
            a.id != account_id and a.active and a.role == "gestor" for a in accounts
        )
        return target, other_manager

    async def set_active(
        self, account_id: str, active: bool, *, now: datetime, audit: AuditEvent
    ) -> None:
        async with self._pool.connection() as conn, conn.transaction():
            target, other_manager = await self._lock_target_and_managers(conn, account_id)
            if not active and target.active and target.role == "gestor" and not other_manager:
                raise LastManager(account_id)
            must_change = True if active and not target.active else target.must_change_password
            await conn.execute(
                "UPDATE access_accounts SET active = %s, must_change_password = %s WHERE id = %s",
                (active, must_change, account_id),
            )
            if not active:
                await conn.execute(
                    "UPDATE access_sessions SET revoked_at = %s"
                    " WHERE account_id = %s AND revoked_at IS NULL",
                    (now, account_id),
                )
            await _insert_audit(conn, audit)

    async def set_role(
        self, account_id: str, role: Role, *, now: datetime, audit: AuditEvent
    ) -> None:
        async with self._pool.connection() as conn, conn.transaction():
            target, other_manager = await self._lock_target_and_managers(conn, account_id)
            if role != "gestor" and target.active and target.role == "gestor" and not other_manager:
                raise LastManager(account_id)
            await conn.execute(
                "UPDATE access_accounts SET role = %s WHERE id = %s", (role, account_id)
            )
            await _insert_audit(conn, audit)

    async def unlock(self, account_id: str, *, now: datetime, audit: AuditEvent) -> None:
        async with self._pool.connection() as conn, conn.transaction():
            cursor = await conn.execute(
                "UPDATE access_accounts SET failed_attempts = 0, locked_until = NULL WHERE id = %s",
                (account_id,),
            )
            if cursor.rowcount == 0:
                raise AccountNotFound(account_id)
            await _insert_audit(conn, audit)

    # Tentativas de entrada -----------------------------------------------------------
    async def record_login_failure(
        self,
        account_id: str,
        *,
        now: datetime,
        max_failures: int,
        lock_for: timedelta,
        failed: AuditEvent,
        locked: AuditEvent,
    ) -> bool:
        async with self._pool.connection() as conn, conn.transaction():
            cursor = await conn.execute(
                "SELECT failed_attempts, locked_until FROM access_accounts"
                " WHERE id = %s FOR UPDATE",
                (account_id,),
            )
            row = await cursor.fetchone()
            if row is None:
                raise AccountNotFound(account_id)
            await _insert_audit(conn, failed)
            locked_until = row["locked_until"]
            if locked_until is not None and locked_until > now:
                return False  # já bloqueada: não incrementa nem prorroga
            attempts = row["failed_attempts"] + 1
            if attempts >= max_failures:
                await conn.execute(
                    "UPDATE access_accounts SET failed_attempts = 0, locked_until = %s"
                    " WHERE id = %s",
                    (now + lock_for, account_id),
                )
                await _insert_audit(conn, locked)
                return True
            await conn.execute(
                "UPDATE access_accounts SET failed_attempts = %s, locked_until = NULL"
                " WHERE id = %s",
                (attempts, account_id),
            )
            return False

    async def record_login_success(
        self, account_id: str, *, now: datetime, session: NewSession, audit: AuditEvent
    ) -> SessionView:
        async with self._pool.connection() as conn, conn.transaction():
            cursor = await conn.execute(
                "UPDATE access_accounts SET failed_attempts = 0, locked_until = NULL,"
                " last_login_at = %s WHERE id = %s",
                (now, account_id),
            )
            if cursor.rowcount == 0:
                raise AccountNotFound(account_id)
            cursor = await conn.execute(
                "INSERT INTO access_sessions (account_id, token_hash, created_at, last_seen_at,"
                " expires_at) VALUES (%s, %s, %s, %s, %s) RETURNING id",
                (
                    account_id,
                    session.token_hash,
                    session.created_at,
                    session.created_at,
                    session.expires_at,
                ),
            )
            created = await cursor.fetchone()
            assert created is not None
            await _insert_audit(conn, audit)
            view = await self._session_view(conn, "s.id = %s", (created["id"],))
        assert view is not None
        return view

    # Sessões --------------------------------------------------------------------------------------
    async def _session_view(
        self, conn: AsyncConnection, where: str, params: tuple[Any, ...]
    ) -> SessionView | None:
        cursor = await conn.execute(
            "SELECT s.id AS session_id, s.created_at AS s_created_at,"
            " s.last_seen_at AS s_last_seen_at, s.expires_at AS s_expires_at,"
            f" s.revoked_at AS s_revoked_at, {_JOINED_ACCOUNT_COLUMNS}"
            " FROM access_sessions s JOIN access_accounts a ON a.id = s.account_id"
            f" WHERE {where}",
            params,
        )
        row = await cursor.fetchone()
        if row is None:
            return None
        return SessionView(
            id=str(row["session_id"]),
            account=_account(row, "a_"),
            created_at=row["s_created_at"],
            last_seen_at=row["s_last_seen_at"],
            expires_at=row["s_expires_at"],
            revoked_at=row["s_revoked_at"],
        )

    async def get_session(self, token_hash: bytes) -> SessionView | None:
        async with self._pool.connection() as conn:
            return await self._session_view(conn, "s.token_hash = %s", (token_hash,))

    async def touch_session(self, session_id: str, now: datetime) -> None:
        async with self._pool.connection() as conn:
            await conn.execute(
                "UPDATE access_sessions SET last_seen_at = %s WHERE id = %s", (now, session_id)
            )

    async def end_session(
        self, session_id: str, *, now: datetime, audit: AuditEvent | None
    ) -> None:
        async with self._pool.connection() as conn, conn.transaction():
            await conn.execute(
                "UPDATE access_sessions SET revoked_at = %s WHERE id = %s AND revoked_at IS NULL",
                (now, session_id),
            )
            if audit is not None:
                await _insert_audit(conn, audit)

    # Registro de acessos -------------------------------------------------------------
    async def append_audit(self, audit: AuditEvent) -> None:
        async with self._pool.connection() as conn, conn.transaction():
            await _insert_audit(conn, audit)

    async def list_audit(
        self,
        *,
        since: datetime | None,
        until: datetime | None,
        username: str | None,
        before_id: int | None,
        limit: int,
    ) -> list[AuditRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT au.id, au.at, au.type, au.actor_id, au.target_id, au.detail,"
                " actor.username AS actor_username, target.username AS target_username"
                " FROM access_audit au"
                " LEFT JOIN access_accounts actor ON actor.id = au.actor_id"
                " LEFT JOIN access_accounts target ON target.id = au.target_id"
                " WHERE (%(since)s::timestamptz IS NULL OR au.at >= %(since)s::timestamptz)"
                " AND (%(until)s::timestamptz IS NULL OR au.at <= %(until)s::timestamptz)"
                " AND (%(before)s::bigint IS NULL OR au.id < %(before)s::bigint)"
                " AND (%(username)s::text IS NULL OR actor.username = %(username)s::text"
                " OR target.username = %(username)s::text)"
                " ORDER BY au.id DESC LIMIT %(limit)s",
                {
                    "since": since,
                    "until": until,
                    "before": before_id,
                    "username": username,
                    "limit": limit,
                },
            )
            rows = await cursor.fetchall()
        return [
            AuditRecord(
                id=row["id"],
                event=_event(row),
                actor_username=row["actor_username"],
                target_username=row["target_username"],
            )
            for row in rows
        ]
