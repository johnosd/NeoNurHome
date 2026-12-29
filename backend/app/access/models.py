"""Modelos do acesso da equipe (004). Dados puros: sem FastAPI, sem driver de banco.

Regras em .sdd/specs/004-acesso-equipe/logic/ e dados em data-model.md.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal

Role = Literal["gestor", "enfermeiro", "cuidador"]
ROLES: tuple[Role, ...] = ("gestor", "enfermeiro", "cuidador")

AuditType = Literal[
    "login_success",
    "login_failed",
    "logout",
    "session_expired",
    "account_locked",
    "account_unlocked",
    "account_created",
    "account_deactivated",
    "account_reactivated",
    "password_reset",
    "password_changed",
    "role_changed",
    "registration_changed",  # 020 (US2): registro profissional (detail from/to)
]

# Valores simples e curtos: nunca senha, hash, token ou texto livre digitado pelo usuário.
DetailValue = str | int | bool | None


@dataclass(frozen=True, slots=True)
class Account:
    id: str
    username: str  # normalizado (minúsculas), único e imutável
    full_name: str
    role: Role
    password_hash: str
    active: bool
    must_change_password: bool
    failed_attempts: int
    locked_until: datetime | None
    created_at: datetime
    last_login_at: datetime | None
    password_changed_at: datetime | None


@dataclass(frozen=True, slots=True)
class NewAccount:
    """Conta recém-criada: sempre ativa e sempre com troca de senha pendente."""

    username: str
    full_name: str
    role: Role
    password_hash: str
    created_at: datetime


@dataclass(frozen=True, slots=True)
class NewSession:
    token_hash: bytes  # SHA-256 do token opaco; o token em si nunca é guardado
    created_at: datetime
    expires_at: datetime  # limite absoluto (12 h por padrão)


@dataclass(frozen=True, slots=True)
class SessionView:
    id: str
    account: Account  # sempre o estado ATUAL da conta (FR-012)
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime
    revoked_at: datetime | None


@dataclass(frozen=True, slots=True)
class AuditEvent:
    type: AuditType
    at: datetime
    actor_id: str | None = None  # None = operação técnica ou ator desconhecido
    target_id: str | None = None  # conta afetada; None quando não corresponde a uma conta
    detail: Mapping[str, DetailValue] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class AuditRecord:
    id: int
    event: AuditEvent
    actor_username: str | None
    target_username: str | None


DETAIL_KEYS = ("reason", "from", "to", "role")  # valores curtos e fixos; nunca texto digitado


def public_detail(detail: Mapping[str, DetailValue]) -> dict[str, DetailValue]:
    """O que do detalhe de um evento pode ir a uma resposta (registro de acessos e logs)."""
    return {
        key: value
        for key, value in detail.items()
        if key in DETAIL_KEYS and (not isinstance(value, str) or len(value) <= 40)
    }
