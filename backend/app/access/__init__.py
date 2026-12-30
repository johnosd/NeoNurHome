"""Acesso da equipe por usuário e senha (feature 004).

`AccessSettings` é a única porta de configuração e de injeção (store, relógio) de `create_app`.
"""

import os
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime

from app.access.registrations import RegistrationStore
from app.access.store import AccessStore

_ORIGIN_PATTERN = re.compile(r"https?://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?")


class AccessConfigError(ValueError):
    """Configuração de acesso inválida. A mensagem cita só o NOME da variável, nunca o valor."""


def utc_now() -> datetime:
    return datetime.now(UTC)


def _integer(env: Mapping[str, str], name: str, default: int, low: int, high: int) -> int:
    raw = env.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise AccessConfigError(f"{name} deve ser um número inteiro") from None
    if not low <= value <= high:
        raise AccessConfigError(f"{name} deve estar entre {low} e {high}")
    return value


def _boolean(env: Mapping[str, str], name: str, default: bool) -> bool:
    raw = env.get(name, "").strip().lower()
    if not raw:
        return default
    if raw in ("true", "1"):
        return True
    if raw in ("false", "0"):
        return False
    raise AccessConfigError(f"{name} deve ser true ou false")


def _origins(env: Mapping[str, str], name: str) -> tuple[str, ...]:
    found: list[str] = []
    for part in env.get(name, "").split(","):
        origin = part.strip().rstrip("/").lower()
        if not origin:
            continue
        if not _ORIGIN_PATTERN.fullmatch(origin):
            raise AccessConfigError(f"{name} deve listar origens como https://dominio[:porta]")
        if origin not in found:
            found.append(origin)
    return tuple(found)


@dataclass(frozen=True, slots=True)
class AccessSettings:
    store: AccessStore | None = None  # None: usar DATABASE_URL (se ausente, acesso indisponível)
    clock: Callable[[], datetime] = field(default=utc_now)
    idle_minutes: int = 30
    max_session_hours: int = 12
    lock_failures: int = 5
    lock_minutes: int = 15
    min_password_length: int = 6
    password_log_n: int = 15  # custo scrypt (log2 de N); testes usam um valor baixo
    cookie_secure: bool = True
    allowed_origins: tuple[str, ...] = ()
    # 020 (US2): registro profissional. None: PostgreSQL do acesso; com `store` injetado e sem
    # este, o recurso fica desligado (rotas 404) e as contas são exatamente as da 004 (D-009).
    registrations: RegistrationStore | None = None
    # 021: recusa senhas óbvias e força a troca de senha antiga fora da regra. Desligado por padrão
    # porque o contrato travado da 004 usa senhas de 7 caracteres; `from_env` liga (R-002).
    strong_passwords: bool = False

    @classmethod
    def from_env(cls, environ: Mapping[str, str] | None = None) -> AccessSettings:
        """Lê as variáveis `ACCESS_*`; valor inválido levanta `AccessConfigError` (recusa partida).

        `DATABASE_URL` não entra aqui de propósito: é segredo e o `repr` desta classe não pode
        vazá-lo. O `store` fica `None` e é escolhido pela partida conforme a URL.
        """
        env = os.environ if environ is None else environ
        return cls(
            idle_minutes=_integer(env, "ACCESS_IDLE_MINUTES", 30, 1, 720),
            max_session_hours=_integer(env, "ACCESS_MAX_SESSION_HOURS", 12, 1, 72),
            lock_failures=_integer(env, "ACCESS_LOCK_FAILURES", 5, 1, 50),
            lock_minutes=_integer(env, "ACCESS_LOCK_MINUTES", 15, 1, 1440),
            min_password_length=_integer(env, "ACCESS_MIN_PASSWORD_LENGTH", 8, 8, 128),
            password_log_n=_integer(env, "ACCESS_PASSWORD_LOG_N", 15, 4, 20),
            cookie_secure=_boolean(env, "ACCESS_COOKIE_SECURE", True),
            allowed_origins=_origins(env, "ACCESS_ALLOWED_ORIGINS"),
            strong_passwords=True,  # sem variável para desligar (021, D-006)
        )
