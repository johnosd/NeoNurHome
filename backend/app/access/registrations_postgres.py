"""`RegistrationStore` sobre PostgreSQL (020, US2), no pool do acesso.

`access_registrations` é só de anexar (trigger da `0010`): a última linha da conta vale. A linha e
o evento `registration_changed` entram na mesma transação, com a conta travada.
"""

from collections.abc import Mapping
from datetime import datetime
from typing import Any

from psycopg_pool import AsyncConnectionPool

from app.access.models import AuditEvent
from app.access.postgres import _insert_audit
from app.access.registrations import Registration, RegistrationRecord

_COLUMNS = "account_id, council, other, number, uf, at, actor_id, actor_name"


def _registration(row: Mapping[str, Any] | None) -> Registration | None:
    if row is None or row["council"] is None:
        return None
    return Registration(row["council"], row["number"], row["uf"], row["other"])


def _record(row: Mapping[str, Any]) -> RegistrationRecord:
    return RegistrationRecord(
        account_id=str(row["account_id"]),
        registration=_registration(row),
        at=row["at"],
        actor_id=None if row["actor_id"] is None else str(row["actor_id"]),
        actor_name=row["actor_name"],
    )


class PostgresRegistrationStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def current(self, account_ids: list[str] | None = None) -> Mapping[str, Registration]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT DISTINCT ON (account_id) {_COLUMNS} FROM access_registrations"
                " WHERE %(ids)s::uuid[] IS NULL OR account_id = ANY(%(ids)s::uuid[])"
                " ORDER BY account_id, at DESC, id DESC",
                {"ids": account_ids},
            )
            rows = await cursor.fetchall()
        return {str(r["account_id"]): value for r in rows if (value := _registration(r))}

    async def at(self, account_id: str, instant: datetime) -> Registration | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM access_registrations WHERE account_id = %s AND at <= %s"
                " ORDER BY at DESC, id DESC LIMIT 1",
                (account_id, instant),
            )
            return _registration(await cursor.fetchone())

    async def history(self, account_id: str) -> list[RegistrationRecord]:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM access_registrations WHERE account_id = %s"
                " ORDER BY at, id",
                (account_id,),
            )
            return [_record(r) for r in await cursor.fetchall()]

    async def set(
        self,
        account_id: str,
        registration: Registration | None,
        *,
        at: datetime,
        actor_id: str,
        actor_name: str,
        audit: AuditEvent,
    ) -> RegistrationRecord:
        async with self._pool.connection() as conn, conn.transaction():
            await conn.execute(
                "SELECT 1 FROM access_accounts WHERE id = %s FOR UPDATE", (account_id,)
            )
            cursor = await conn.execute(
                f"SELECT {_COLUMNS} FROM access_registrations WHERE account_id = %s"
                " ORDER BY at DESC, id DESC LIMIT 1",
                (account_id,),
            )
            latest = await cursor.fetchone()
            if _registration(latest) == registration:  # sem mudança: nada gravado nem auditado
                if latest is not None:
                    return _record(latest)
                return RegistrationRecord(account_id, None, at, actor_id, actor_name)
            value = registration
            await conn.execute(
                f"INSERT INTO access_registrations ({_COLUMNS})"
                " VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                (
                    account_id,
                    value and value.council,
                    value and value.other,
                    value and value.number,
                    value and value.uf,
                    at,
                    actor_id,
                    actor_name,
                ),
            )
            await _insert_audit(conn, audit)
        return RegistrationRecord(account_id, registration, at, actor_id, actor_name)
