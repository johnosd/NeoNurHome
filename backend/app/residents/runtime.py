"""Partida do módulo de residentes (006): habilitação, store e armazenamento de arquivos.

Regras em logic/runtime.md. Nada aqui fala com a nuvem na partida; a configuração inválida
recusa a partida com mensagem que cita só o NOME da variável, nunca o valor.
"""

import os
from collections.abc import Callable, Mapping
from datetime import datetime
from pathlib import Path

from app.access import utc_now
from app.access.runtime import AccessRuntime
from app.public_site import is_inside
from app.residents import ResidentsSettings
from app.residents.files import FileStorage, GcsFileStorage, LocalFileStorage
from app.residents.service import ResidentsService
from app.residents.store import ResidentsStore


class ResidentsConfigError(ValueError):
    pass


class ResidentsRuntime:
    def __init__(self, service: ResidentsService | None, *, enabled: bool) -> None:
        self._service = service
        self.enabled = enabled

    @property
    def service(self) -> ResidentsService | None:
        return self._service if self.enabled else None


def _enabled(settings: ResidentsSettings, stage: str, env: Mapping[str, str]) -> bool:
    if settings.enabled is not None:
        return settings.enabled
    raw = env.get("RESIDENTS_ENABLED", "").strip().lower()
    if raw not in ("", "true", "false"):
        raise ResidentsConfigError("RESIDENTS_ENABLED deve ser true ou false")
    if raw:
        return raw == "true"
    return stage == "preview"  # produção desligada por padrão (gate de dados reais, FR-041)


def _files(env: Mapping[str, str], static_dir: Path) -> FileStorage | None:
    kind = env.get("FILES_STORAGE", "").strip().lower()
    if not kind:
        return None
    if kind == "gcs":
        bucket = env.get("FILES_BUCKET", "").strip()
        if not bucket:
            raise ResidentsConfigError("FILES_BUCKET é obrigatória com FILES_STORAGE=gcs")
        return GcsFileStorage(bucket)
    if kind == "local":
        folder = env.get("FILES_LOCAL_DIR", "").strip()
        if not folder:
            raise ResidentsConfigError("FILES_LOCAL_DIR é obrigatória com FILES_STORAGE=local")
        root = Path(folder).resolve()
        if is_inside(static_dir, root) or root == static_dir.resolve():
            raise ResidentsConfigError("FILES_LOCAL_DIR não pode ficar dentro de STATIC_DIR")
        return LocalFileStorage(root)
    raise ResidentsConfigError("FILES_STORAGE deve ser gcs ou local")


def build_residents_runtime(
    settings: ResidentsSettings | None,
    access: AccessRuntime,
    *,
    stage: str,
    static_dir: Path,
    environ: Mapping[str, str] | None = None,
) -> ResidentsRuntime:
    env = os.environ if environ is None else environ
    settings = settings or ResidentsSettings()
    enabled = _enabled(settings, stage, env)
    store: ResidentsStore | None = settings.store
    if store is None and access.pool is not None:
        from app.residents.postgres import PostgresResidentsStore

        store = PostgresResidentsStore(access.pool)
    files = (
        settings.files
        if settings.store is not None
        else (settings.files or _files(env, static_dir))
    )
    if store is None:
        return ResidentsRuntime(None, enabled=enabled)
    access_settings = access.settings
    clock: Callable[[], datetime] = access_settings.clock if access_settings else utc_now
    origins = access_settings.allowed_origins if access_settings else ()
    service = ResidentsService(
        store,
        files,
        clock=clock,
        qr_origin=origins[0] if origins else "",
        max_files_per_category=settings.max_files_per_category,
    )
    return ResidentsRuntime(service, enabled=enabled)
