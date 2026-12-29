"""Partida do módulo de residentes (006): habilitação, store e armazenamento de arquivos.

Regras em logic/runtime.md. Nada aqui fala com a nuvem na partida; a configuração inválida
recusa a partida com mensagem que cita só o NOME da variável, nunca o valor.
"""

import os
from collections.abc import Callable, Mapping
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from app.access import utc_now
from app.access.runtime import AccessRuntime
from app.public_site import is_inside
from app.residents import ResidentsSettings
from app.residents.assessment_service import AssessmentService
from app.residents.cep import VIACEP_BASE_URL, CepLookup, ViaCepProvider
from app.residents.files import FileStorage, GcsFileStorage, LocalFileStorage
from app.residents.service import ResidentsService
from app.residents.store import ResidentsStore


class ResidentsConfigError(ValueError):
    pass


class ResidentsRuntime:
    def __init__(
        self,
        service: ResidentsService | None,
        *,
        enabled: bool,
        assessments: AssessmentService | None = None,
    ) -> None:
        self._service = service
        self._assessments = assessments
        self.enabled = enabled

    @property
    def service(self) -> ResidentsService | None:
        return self._service if self.enabled else None

    @property
    def assessments(self) -> AssessmentService | None:
        return self._assessments if self.enabled else None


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


def _cep_base_url(env: Mapping[str, str]) -> str:
    raw = env.get("CEP_BASE_URL", "").strip()
    if not raw:
        return VIACEP_BASE_URL
    problem = "CEP_BASE_URL deve ser https (http só para 127.0.0.1 ou localhost)"
    try:
        parts = urlsplit(raw)
        _ = parts.port  # porta inválida levanta ValueError
    except ValueError:
        raise ResidentsConfigError(problem) from None
    local = parts.hostname in ("127.0.0.1", "localhost")
    allowed = parts.scheme == "https" or (parts.scheme == "http" and local)
    extras = parts.query or parts.fragment or parts.username or parts.password
    if not allowed or not parts.hostname or extras:
        raise ResidentsConfigError(problem)
    return raw


def _cep(settings: ResidentsSettings, env: Mapping[str, str]) -> CepLookup:
    providers = settings.cep_providers
    if providers is None:  # 007: só o gratuito; a reserva paga entraria depois dele
        providers = (ViaCepProvider(_cep_base_url(env), timeout=settings.cep_timeout),)
    return CepLookup(providers, timeout=settings.cep_timeout)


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
    cep = _cep(settings, env)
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
        cep=cep,
    )
    # 020 (D-009): sem store injetado, só com o PostgreSQL do acesso.
    assessment_store = settings.assessments
    if assessment_store is None and settings.store is None and access.pool is not None:
        from app.residents.assessment_postgres import PostgresAssessmentStore

        assessment_store = PostgresAssessmentStore(access.pool)
    assessments = (
        None
        if assessment_store is None
        else AssessmentService(
            assessment_store,
            service,
            clock=clock,
            registrations=access_settings.registrations if access_settings else None,
        )
    )
    return ResidentsRuntime(service, enabled=enabled, assessments=assessments)
