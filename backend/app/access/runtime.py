"""Ciclo de vida do acesso da equipe: configuração, pool do banco e disponibilidade (004).

Três situações, todas sem derrubar a landing:

* **sem `DATABASE_URL`** (e sem store injetado): o acesso não existe; `service()` devolve `None`
  e as rotas respondem `503 access-unavailable` (invariante 11);
* **banco inalcançável na partida**: o app sobe; `service()` tenta de novo a cada
  `RETRY_SECONDS` até conseguir (o `/healthz` não depende do banco);
* **esquema desatualizado** (falta a migração mais recente): a partida é recusada com
  `access-schema-outdated`. As migrações nunca rodam aqui (`python -m app.db.migrate`).

A URL do banco é segredo: não é guardada em `AccessSettings`, não é logada e não entra em
mensagem de erro.
"""

import asyncio
import logging
import os
import time
from collections.abc import Callable, Mapping
from dataclasses import replace
from typing import Literal

import psycopg
from psycopg_pool import AsyncConnectionPool, PoolTimeout

from app.access import AccessConfigError, AccessSettings
from app.access.postgres import PostgresAccessStore, open_pool
from app.access.registrations_postgres import PostgresRegistrationStore
from app.access.service import AccessService
from app.db.migrate import latest_version

logger = logging.getLogger("app.access")
RETRY_SECONDS = 10.0
CHECK_TIMEOUT = 5.0  # espera máxima por uma conexão na verificação do esquema
SchemaStatus = Literal["ok", "unreachable", "outdated"]


class AccessRuntime:
    def __init__(
        self,
        service: AccessService | None,
        pool: AsyncConnectionPool | None = None,
        monotonic: Callable[[], float] = time.monotonic,
    ) -> None:
        self._service = service
        self._pool = pool
        self._monotonic = monotonic
        self._verified = service is not None and pool is None
        self._last_attempt: float | None = None

    @property
    def configured(self) -> bool:
        return self._service is not None

    @property
    def pool(self) -> AsyncConnectionPool | None:
        """O pool do acesso, reaproveitado pelos residentes (006); nunca um segundo pool."""
        return self._pool

    @property
    def settings(self) -> AccessSettings | None:
        return self._service.settings if self._service is not None else None

    @property
    def allowed_origins(self) -> tuple[str, ...]:
        return self._service.settings.allowed_origins if self._service is not None else ()

    async def service(self) -> AccessService | None:
        """O serviço pronto para uso, ou `None` (a rota responde `503 access-unavailable`)."""
        if self._service is None:
            return None
        if self._verified:
            return self._service
        now = self._monotonic()
        if self._last_attempt is not None and now - self._last_attempt < RETRY_SECONDS:
            return None
        self._last_attempt = now
        if await self._check() == "ok":
            self._verified = True
            return self._service
        return None

    async def _check(self) -> SchemaStatus:
        assert self._pool is not None
        try:
            async with self._pool.connection(timeout=CHECK_TIMEOUT) as conn:
                cursor = await conn.execute("SELECT version FROM schema_migrations")
                versions = {row["version"] for row in await cursor.fetchall()}
        except psycopg.errors.UndefinedTable:
            return "outdated"
        except psycopg.Error, PoolTimeout, OSError:
            return "unreachable"
        latest = latest_version()
        return "ok" if latest is None or latest in versions else "outdated"

    async def start(self) -> None:
        if self._pool is None:
            return
        if _uses_proactor_loop():
            raise RuntimeError(
                "access-requires-selector-loop: no Windows inicie o uvicorn com "
                "--loop app.loop:selector_loop_factory"
            )
        await self._pool.open()
        self._last_attempt = self._monotonic()
        status = await self._check()
        if status == "outdated":
            await self._pool.close()
            raise RuntimeError("access-schema-outdated")
        if status == "ok":
            self._verified = True
        else:
            logger.warning("acesso da equipe indisponivel: banco inalcancavel na partida")

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.close()


def _uses_proactor_loop() -> bool:
    proactor = getattr(asyncio, "ProactorEventLoop", None)
    return proactor is not None and isinstance(asyncio.get_running_loop(), proactor)


def build_runtime(
    settings: AccessSettings | None, environ: Mapping[str, str] | None = None
) -> AccessRuntime:
    """Escolhe a origem do store: injetado, `DATABASE_URL` ou nenhum.

    Levanta `AccessConfigError` (valor inválido ou origens ausentes com banco) na partida.
    """
    env = os.environ if environ is None else environ
    settings = settings or AccessSettings.from_env(env)
    if settings.store is not None:
        return AccessRuntime(AccessService(settings))
    url = env.get("DATABASE_URL", "").strip()
    if not url:
        return AccessRuntime(None)
    if not settings.allowed_origins:
        raise AccessConfigError("ACCESS_ALLOWED_ORIGINS é obrigatória quando há DATABASE_URL")
    pool = open_pool(url)
    service = AccessService(
        replace(
            settings,
            store=PostgresAccessStore(pool),
            registrations=PostgresRegistrationStore(pool),  # 020 (D-009)
        )
    )
    return AccessRuntime(service, pool)
