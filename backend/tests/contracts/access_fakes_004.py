"""Fake em memória do AccessStore e relógio controlável (004). TRAVADO: não editar.

O fake é a especificação executável de `app/access/store.py`: o `PostgresAccessStore` precisa
passar nos mesmos testes de conformidade (`tests/test_access_store_conformance.py`).
"""

import itertools
import uuid
from dataclasses import replace
from datetime import UTC, datetime, timedelta

from app.access.models import (
    Account,
    AuditEvent,
    AuditRecord,
    NewAccount,
    NewSession,
    Role,
    SessionView,
)
from app.access.passwords import hash_password
from app.access.store import LastManager, UsernameTaken

START = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)


class FakeClock:
    def __init__(self, start: datetime = START) -> None:
        self.now = start

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **delta: float) -> None:
        self.now += timedelta(**delta)


class InMemoryAccessStore:
    def __init__(self) -> None:
        self.accounts: dict[str, Account] = {}
        self.sessions: dict[str, dict] = {}
        self.audit: list[AuditRecord] = []
        self._audit_ids = itertools.count(1)

    # Apoio dos testes (não faz parte do Protocol) -------------------------------------------
    def seed_account(
        self,
        username: str,
        password: str,
        *,
        full_name: str | None = None,
        role: Role = "enfermeiro",
        must_change: bool = False,
        active: bool = True,
        log_n: int = 4,
    ) -> Account:
        account = Account(
            id=str(uuid.uuid4()),
            username=username,
            full_name=full_name or username.replace(".", " ").title(),
            role=role,
            password_hash=hash_password(password, log_n=log_n),
            active=active,
            must_change_password=must_change,
            failed_attempts=0,
            locked_until=None,
            created_at=START,
            last_login_at=None,
            password_changed_at=None,
        )
        self.accounts[account.id] = account
        return account

    # Internos ---------------------------------------------------------------------------------
    def _username(self, account_id: str | None) -> str | None:
        return self.accounts[account_id].username if account_id in self.accounts else None

    def _append(self, event: AuditEvent) -> None:
        self.audit.append(
            AuditRecord(
                id=next(self._audit_ids),
                event=event,
                actor_username=self._username(event.actor_id),
                target_username=self._username(event.target_id),
            )
        )

    def _require(self, account_id: str) -> Account:
        return self.accounts[account_id]

    def _revoke_sessions(self, account_id: str, now: datetime, keep: str | None = None) -> None:
        for session_id, session in self.sessions.items():
            if (
                session["account_id"] == account_id
                and session_id != keep
                and session["revoked_at"] is None
            ):
                session["revoked_at"] = now

    def _other_active_manager(self, account_id: str) -> bool:
        return any(
            a.id != account_id and a.active and a.role == "gestor" for a in self.accounts.values()
        )

    # Protocol ---------------------------------------------------------------------------------
    async def ping(self) -> None:
        return None

    async def get_account_by_username(self, username: str) -> Account | None:
        return next((a for a in self.accounts.values() if a.username == username), None)

    async def get_account(self, account_id: str) -> Account | None:
        return self.accounts.get(account_id)

    async def list_accounts(self) -> list[Account]:
        return sorted(self.accounts.values(), key=lambda a: (a.created_at, a.username))

    async def create_account(self, account: NewAccount, audit: AuditEvent) -> Account:
        if await self.get_account_by_username(account.username):
            raise UsernameTaken(account.username)
        created = Account(
            id=str(uuid.uuid4()),
            username=account.username,
            full_name=account.full_name,
            role=account.role,
            password_hash=account.password_hash,
            active=True,
            must_change_password=True,
            failed_attempts=0,
            locked_until=None,
            created_at=account.created_at,
            last_login_at=None,
            password_changed_at=None,
        )
        self.accounts[created.id] = created
        self._append(replace(audit, target_id=created.id))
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
        account = self._require(account_id)
        self.accounts[account_id] = replace(
            account,
            password_hash=password_hash,
            must_change_password=must_change,
            failed_attempts=0,
            locked_until=None,
            password_changed_at=now,
        )
        self._revoke_sessions(account_id, now, keep=keep_session_id)
        self._append(audit)

    async def set_active(
        self, account_id: str, active: bool, *, now: datetime, audit: AuditEvent
    ) -> None:
        account = self._require(account_id)
        if (
            not active
            and account.active
            and account.role == "gestor"
            and not self._other_active_manager(account_id)
        ):
            raise LastManager(account_id)
        self.accounts[account_id] = replace(
            account,
            active=active,
            must_change_password=True
            if active and not account.active
            else account.must_change_password,
        )
        if not active:
            self._revoke_sessions(account_id, now)
        self._append(audit)

    async def set_role(
        self, account_id: str, role: Role, *, now: datetime, audit: AuditEvent
    ) -> None:
        account = self._require(account_id)
        if (
            role != "gestor"
            and account.active
            and account.role == "gestor"
            and not self._other_active_manager(account_id)
        ):
            raise LastManager(account_id)
        self.accounts[account_id] = replace(account, role=role)
        self._append(audit)

    async def unlock(self, account_id: str, *, now: datetime, audit: AuditEvent) -> None:
        account = self._require(account_id)
        self.accounts[account_id] = replace(account, failed_attempts=0, locked_until=None)
        self._append(audit)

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
        account = self._require(account_id)
        self._append(failed)
        if account.locked_until is not None and account.locked_until > now:
            return False
        attempts = account.failed_attempts + 1
        if attempts >= max_failures:
            self.accounts[account_id] = replace(
                account, failed_attempts=0, locked_until=now + lock_for
            )
            self._append(locked)
            return True
        self.accounts[account_id] = replace(account, failed_attempts=attempts, locked_until=None)
        return False

    async def record_login_success(
        self, account_id: str, *, now: datetime, session: NewSession, audit: AuditEvent
    ) -> SessionView:
        account = self._require(account_id)
        self.accounts[account_id] = replace(
            account, failed_attempts=0, locked_until=None, last_login_at=now
        )
        session_id = str(uuid.uuid4())
        self.sessions[session_id] = {
            "account_id": account_id,
            "token_hash": session.token_hash,
            "created_at": session.created_at,
            "last_seen_at": session.created_at,
            "expires_at": session.expires_at,
            "revoked_at": None,
        }
        self._append(audit)
        return await self._view(session_id)

    async def _view(self, session_id: str) -> SessionView:
        s = self.sessions[session_id]
        return SessionView(
            id=session_id,
            account=self.accounts[s["account_id"]],
            created_at=s["created_at"],
            last_seen_at=s["last_seen_at"],
            expires_at=s["expires_at"],
            revoked_at=s["revoked_at"],
        )

    async def get_session(self, token_hash: bytes) -> SessionView | None:
        for session_id, s in self.sessions.items():
            if s["token_hash"] == token_hash:
                return await self._view(session_id)
        return None

    async def touch_session(self, session_id: str, now: datetime) -> None:
        self.sessions[session_id]["last_seen_at"] = now

    async def end_session(
        self, session_id: str, *, now: datetime, audit: AuditEvent | None
    ) -> None:
        session = self.sessions[session_id]
        if session["revoked_at"] is None:
            session["revoked_at"] = now
        if audit is not None:
            self._append(audit)

    async def append_audit(self, audit: AuditEvent) -> None:
        self._append(audit)

    async def list_audit(
        self,
        *,
        since: datetime | None,
        until: datetime | None,
        username: str | None,
        before_id: int | None,
        limit: int,
    ) -> list[AuditRecord]:
        rows = [
            r
            for r in reversed(self.audit)
            if (since is None or r.event.at >= since)
            and (until is None or r.event.at <= until)
            and (before_id is None or r.id < before_id)
            and (username is None or username in (r.actor_username, r.target_username))
        ]
        return rows[:limit]
