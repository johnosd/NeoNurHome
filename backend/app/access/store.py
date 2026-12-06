"""Contrato de persistência do acesso da equipe (004).

ATENÇÃO: este Protocol é CONGELADO pelo fake travado `tests/contracts/access_fakes_004.py`.
`PostgresAccessStore` deve implementá-lo exatamente; não mude assinaturas aqui. Semântica
(atomicidade, bloqueio, último gestor) em .sdd/specs/004-acesso-equipe/logic/store-semantics.md.

Todo método que muda estado recebe o(s) `AuditEvent` e os grava NA MESMA transação (Constitution V).
"""

from datetime import datetime, timedelta
from typing import Protocol

from app.access.models import (
    Account,
    AuditEvent,
    AuditRecord,
    NewAccount,
    NewSession,
    Role,
    SessionView,
)


class UsernameTaken(Exception):
    """O nome de usuário (normalizado) já existe."""


class LastManager(Exception):
    """A operação deixaria a casa sem nenhum gestor ativo (FR-016)."""


class AccountNotFound(Exception):
    pass


class AccessStore(Protocol):
    async def ping(self) -> None: ...

    # Contas
    async def get_account_by_username(self, username: str) -> Account | None: ...
    async def get_account(self, account_id: str) -> Account | None: ...
    async def list_accounts(self) -> list[Account]: ...
    async def create_account(self, account: NewAccount, audit: AuditEvent) -> Account:
        """Levanta `UsernameTaken`. O `audit.target_id` é preenchido pelo store com o novo id."""
        ...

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
        """Troca o hash, ajusta `must_change_password` e revoga todas as sessões da conta,
        exceto `keep_session_id`. Zera falhas e bloqueio."""
        ...

    async def set_active(
        self, account_id: str, active: bool, *, now: datetime, audit: AuditEvent
    ) -> None:
        """Levanta `LastManager` ao desativar o último gestor ativo. Desativar revoga as
        sessões. Reativar exige nova troca de senha (`must_change_password = True`)."""
        ...

    async def set_role(
        self, account_id: str, role: Role, *, now: datetime, audit: AuditEvent
    ) -> None:
        """Levanta `LastManager` ao tirar o perfil do último gestor ativo."""
        ...

    async def unlock(self, account_id: str, *, now: datetime, audit: AuditEvent) -> None: ...

    # Tentativas de entrada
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
        """Grava `failed`. Se a conta NÃO está bloqueada, incrementa as falhas; ao atingir
        `max_failures`, zera o contador, define `locked_until = now + lock_for`, grava `locked`
        e devolve True. Conta já bloqueada: só grava `failed`, não incrementa nem prorroga."""
        ...

    async def record_login_success(
        self, account_id: str, *, now: datetime, session: NewSession, audit: AuditEvent
    ) -> SessionView:
        """Zera falhas, atualiza `last_login_at`, cria a sessão e grava o evento."""
        ...

    # Sessões
    async def get_session(self, token_hash: bytes) -> SessionView | None: ...
    async def touch_session(self, session_id: str, now: datetime) -> None: ...
    async def end_session(
        self, session_id: str, *, now: datetime, audit: AuditEvent | None
    ) -> None:
        """Revoga a sessão (idempotente). `audit` pode ser None se já registrado."""
        ...

    # Registro de acessos
    async def append_audit(self, audit: AuditEvent) -> None: ...
    async def list_audit(
        self,
        *,
        since: datetime | None,
        until: datetime | None,
        username: str | None,
        before_id: int | None,
        limit: int,
    ) -> list[AuditRecord]:
        """Do mais recente ao mais antigo. `username` filtra por ator OU conta afetada."""
        ...
