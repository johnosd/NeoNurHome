"""Casos de uso do acesso da equipe (004).

Regras: logic/login-and-session.md e logic/store-semantics.md. O serviço NÃO conhece FastAPI nem
psycopg: recebe o `AccessStore` por `AccessSettings` (relógio e parâmetros também). Os erros
são exceções de domínio; quem traduz em HTTP é `routes.py`.
"""

import asyncio
import hashlib
import secrets
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, cast

from app.access import AccessSettings
from app.access.models import ROLES, Account, AuditEvent, AuditRecord, NewAccount, NewSession, Role
from app.access.password_rules import PasswordChangeStore, weakness
from app.access.passwords import MAX_PASSWORD_LENGTH, hash_password, verify_password
from app.access.registrations import Registration, parse_registration
from app.access.store import AccessStore, LastManager, UsernameTaken
from app.access.usernames import normalize_username

TOUCH_EVERY = timedelta(seconds=60)  # a sessão só é regravada se passou este intervalo
NAME_LENGTH = range(2, 121)


class InvalidCredentials(Exception):
    """Falha de entrada ou de confirmação de senha: mensagem única, sem detalhe (FR-004)."""


class Unauthenticated(Exception):
    pass


class PasswordChangeRequired(Exception):
    pass


class Forbidden(Exception):
    pass


class RuleViolation(Exception):
    """Regra de negócio recusada. `code` é o código estável do contrato de API.

    Códigos: invalid-username, invalid-role, invalid-name, password-too-short,
    password-too-long, password-username, password-sequence, password-common,
    password-unchanged, username-taken, last-manager, cannot-change-own-role, not-found.
    """

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


@dataclass(frozen=True, slots=True)
class Principal:
    session_id: str
    account: Account


@dataclass(frozen=True, slots=True)
class LoggedIn:
    token: str  # valor do cookie __session; só existe aqui, nunca é guardado
    account: Account


def _hash_token(token: str) -> bytes:
    return hashlib.sha256(token.encode("utf-8")).digest()


class AccessService:
    def __init__(self, settings: AccessSettings) -> None:
        if settings.store is None:
            raise ValueError("AccessService exige um store")
        self.settings = settings
        self._store: AccessStore = settings.store
        # Uma senha de mentira por processo: iguala o tempo de quem não tem conta (FR-004).
        self._dummy_hash = hash_password("senha-de-mentira", log_n=settings.password_log_n)

    # Utilidades ----------------------------------------------------------------------------
    def _now(self) -> datetime:
        return self.settings.clock()

    async def _verify(self, password: str, encoded: str) -> bool:
        # Senha acima do limite nunca chega ao scrypt real, mas o custo continua igual.
        candidate = password if len(password) <= MAX_PASSWORD_LENGTH else ""
        return await asyncio.to_thread(verify_password, candidate, encoded)

    async def _hash(self, password: str) -> str:
        return await asyncio.to_thread(hash_password, password, log_n=self.settings.password_log_n)

    def _weakness(self, password: str, username: str) -> str | None:
        """`username` é o da conta AFETADA, não o de quem faz a ação."""
        shortest = self.settings.min_password_length
        if self.settings.strong_passwords:
            return weakness(password, username, min_length=shortest)
        return "password-too-short" if len(password) < shortest else None

    def _check_password(self, password: str, username: str) -> None:
        if len(password) > MAX_PASSWORD_LENGTH:
            raise RuleViolation("password-too-long")
        if code := self._weakness(password, username):
            raise RuleViolation(code)

    async def _force_change(self, account: Account, password: str) -> bool:
        """021 (FR-013): senha antiga fora da regra só pode ser avaliada quando é digitada."""
        if not self.settings.strong_passwords or account.must_change_password:
            return False
        if self._weakness(password, account.username) is None:
            return False
        store = cast(PasswordChangeStore, self._store)
        return await store.require_password_change(account.id, seen_hash=account.password_hash)

    def _manager(self, actor: Principal) -> None:
        if actor.account.role != "gestor":
            raise Forbidden

    async def _target(self, account_id: str) -> Account:
        try:
            canonical = str(uuid.UUID(account_id))
        except ValueError:
            raise RuleViolation("not-found") from None
        account = await self._store.get_account(canonical)
        if account is None:
            raise RuleViolation("not-found")
        return account

    # Entrada, sessão e saída ---------------------------------------------------------------
    async def login(self, username: str, password: str) -> LoggedIn:
        now = self._now()
        name = normalize_username(username)
        account = await self._store.get_account_by_username(name) if name else None
        encoded = account.password_hash if account else self._dummy_hash
        ok = await self._verify(password, encoded)  # SEMPRE roda um scrypt
        if account is None:
            raise InvalidCredentials  # nada é registrado: o texto digitado nunca é gravado
        locked = account.locked_until is not None and account.locked_until > now
        if not account.active or locked:
            # Não conta falha nem prorroga o bloqueio; a resposta é a mesma de qualquer falha.
            await self._store.append_audit(
                AuditEvent(
                    "login_failed",
                    now,
                    target_id=account.id,
                    detail={"reason": "inactive" if not account.active else "locked"},
                )
            )
            raise InvalidCredentials
        if not ok:
            await self._store.record_login_failure(
                account.id,
                now=now,
                max_failures=self.settings.lock_failures,
                lock_for=timedelta(minutes=self.settings.lock_minutes),
                failed=AuditEvent(
                    "login_failed", now, target_id=account.id, detail={"reason": "bad-password"}
                ),
                locked=AuditEvent("account_locked", now, target_id=account.id),
            )
            raise InvalidCredentials
        forced = await self._force_change(account, password)
        token = secrets.token_urlsafe(32)
        view = await self._store.record_login_success(
            account.id,
            now=now,
            session=NewSession(
                token_hash=_hash_token(token),
                created_at=now,
                expires_at=now + timedelta(hours=self.settings.max_session_hours),
            ),
            audit=AuditEvent(
                "login_success",
                now,
                actor_id=account.id,
                target_id=account.id,
                detail={"reason": "weak-password"} if forced else {},
            ),
        )
        return LoggedIn(token, view.account)

    async def authenticate(self, token: str | None) -> Principal:
        """Ordem: sessão existe/ativa/não expirada -> conta ativa. Levanta `Unauthenticated`."""
        if not token:
            raise Unauthenticated
        view = await self._store.get_session(_hash_token(token))
        if view is None or view.revoked_at is not None:
            raise Unauthenticated
        now = self._now()
        idle = timedelta(minutes=self.settings.idle_minutes)
        if now >= view.expires_at or now - view.last_seen_at > idle:
            await self._store.end_session(
                view.id,
                now=now,
                audit=AuditEvent(
                    "session_expired", now, actor_id=view.account.id, target_id=view.account.id
                ),
            )
            raise Unauthenticated
        if not view.account.active:
            raise Unauthenticated  # efeito imediato (FR-012)
        if now - view.last_seen_at >= TOUCH_EVERY:
            await self._store.touch_session(view.id, now)
        return Principal(view.id, view.account)

    async def logout(self, token: str | None) -> None:
        """Idempotente: sem sessão ativa não há o que encerrar nem registrar."""
        if not token:
            return
        view = await self._store.get_session(_hash_token(token))
        if view is None or view.revoked_at is not None:
            return
        now = self._now()
        await self._store.end_session(
            view.id,
            now=now,
            audit=AuditEvent("logout", now, actor_id=view.account.id, target_id=view.account.id),
        )

    async def change_password(self, principal: Principal, current: str, new: str) -> None:
        # Ordem do contrato: senha atual -> regra da senha -> igualdade com a atual.
        if not await self._verify(current, principal.account.password_hash):
            raise InvalidCredentials
        self._check_password(new, principal.account.username)
        if new == current:
            raise RuleViolation("password-unchanged")
        encoded = await self._hash(new)
        now = self._now()
        account = principal.account
        await self._store.set_password(
            account.id,
            encoded,
            must_change=False,
            now=now,
            keep_session_id=principal.session_id,  # as OUTRAS sessões da conta são encerradas
            audit=AuditEvent("password_changed", now, actor_id=account.id, target_id=account.id),
        )

    # Gestão de contas (gestor) -------------------------------------------------------------
    async def create_account(
        self,
        actor: Principal,
        username: str,
        full_name: str,
        role: Role,
        temporary_password: str,
        registration: Any = None,
    ) -> Account:
        self._manager(actor)
        name = normalize_username(username)
        if name is None:
            raise RuleViolation("invalid-username")
        if role not in ROLES:
            raise RuleViolation("invalid-role")
        clean_name = " ".join(full_name.split())
        if len(clean_name) not in NAME_LENGTH:
            raise RuleViolation("invalid-name")
        self._check_password(temporary_password, name)
        # 020: o registro é validado ANTES de criar a conta (desligado = ignorado)
        professional = (
            None if self.settings.registrations is None else parse_registration(registration)
        )
        encoded = await self._hash(temporary_password)
        now = self._now()
        try:
            account = await self._store.create_account(
                NewAccount(name, clean_name, role, encoded, now),
                AuditEvent(
                    "account_created", now, actor_id=actor.account.id, detail={"role": role}
                ),
            )
        except UsernameTaken:
            raise RuleViolation("username-taken") from None
        if professional is not None:  # segunda escrita (R-011)
            await self._save_registration(actor, account.id, professional)
        return account

    # Registro profissional (020, US2) -------------------------------------------------------
    @property
    def registrations_on(self) -> bool:
        return self.settings.registrations is not None

    async def registrations(self) -> Mapping[str, Registration]:
        store = self.settings.registrations
        return {} if store is None else await store.current()

    async def _save_registration(
        self, actor: Principal, account_id: str, value: Registration | None
    ) -> None:
        store = self.settings.registrations
        assert store is not None
        now = self._now()
        old = (await store.current([account_id])).get(account_id)
        await store.set(
            account_id,
            value,
            at=now,
            actor_id=actor.account.id,
            actor_name=actor.account.full_name,
            audit=AuditEvent(
                "registration_changed",
                now,
                actor_id=actor.account.id,
                target_id=account_id,
                detail={
                    "from": None if old is None else old.label(),
                    "to": None if value is None else value.label(),
                },
            ),
        )

    async def set_registration(
        self, actor: Principal, account_id: str, raw: Any, *, seen: tuple[str | None] | None = None
    ) -> Account:
        """`seen` = (rótulo que a tela mostrava,): se o vigente já é outro, e não é o que está
        sendo gravado, recusa em vez de sobrescrever a mudança de outra pessoa (R-018)."""
        self._manager(actor)
        if not self.registrations_on:
            raise RuleViolation("not-found")
        target = await self._target(account_id)
        value = parse_registration(raw)
        if seen is not None:
            current = (await self.registrations()).get(target.id)
            label = None if current is None else current.label()
            if label != seen[0] and current != value:
                raise RuleViolation("registration-changed")
        await self._save_registration(actor, target.id, value)
        return target

    async def reset_password(
        self, actor: Principal, account_id: str, temporary_password: str
    ) -> None:
        self._manager(actor)
        target = await self._target(account_id)
        self._check_password(temporary_password, target.username)
        encoded = await self._hash(temporary_password)
        now = self._now()
        await self._store.set_password(
            target.id,
            encoded,
            must_change=True,
            now=now,
            keep_session_id=None,  # encerra todas as sessões, inclusive a do gestor se for ele
            audit=AuditEvent("password_reset", now, actor_id=actor.account.id, target_id=target.id),
        )

    async def set_active(self, actor: Principal, account_id: str, active: bool) -> None:
        self._manager(actor)
        target = await self._target(account_id)
        now = self._now()
        kind = "account_reactivated" if active else "account_deactivated"
        try:
            await self._store.set_active(
                target.id,
                active,
                now=now,
                audit=AuditEvent(kind, now, actor_id=actor.account.id, target_id=target.id),
            )
        except LastManager:
            raise RuleViolation("last-manager") from None

    async def set_role(self, actor: Principal, account_id: str, role: Role) -> None:
        self._manager(actor)
        if account_id.lower() == actor.account.id:  # verificado antes de tudo
            raise RuleViolation("cannot-change-own-role")
        if role not in ROLES:
            raise RuleViolation("invalid-role")
        target = await self._target(account_id)
        if target.id == actor.account.id:
            raise RuleViolation("cannot-change-own-role")
        now = self._now()
        try:
            await self._store.set_role(
                target.id,
                role,
                now=now,
                audit=AuditEvent(
                    "role_changed",
                    now,
                    actor_id=actor.account.id,
                    target_id=target.id,
                    detail={"from": target.role, "to": role},
                ),
            )
        except LastManager:
            raise RuleViolation("last-manager") from None

    async def unlock(self, actor: Principal, account_id: str) -> None:
        self._manager(actor)
        target = await self._target(account_id)
        now = self._now()
        await self._store.unlock(
            target.id,
            now=now,
            audit=AuditEvent(
                "account_unlocked", now, actor_id=actor.account.id, target_id=target.id
            ),
        )

    async def list_accounts(self, actor: Principal) -> list[Account]:
        self._manager(actor)
        return await self._store.list_accounts()

    # Registro de acessos (gestor, só leitura) ----------------------------------------------
    async def list_audit(
        self,
        actor: Principal,
        *,
        since: datetime | None,
        until: datetime | None,
        username: str | None,
        before_id: int | None,
        limit: int,
    ) -> list[AuditRecord]:
        self._manager(actor)
        return await self._store.list_audit(
            since=since, until=until, username=username, before_id=before_id, limit=limit
        )
