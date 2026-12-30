"""Partida do relatório (019): habilitação e montagem do serviço.

O módulo liga só com: `ReportStore` e `ReportReader` (injeção ou o PostgreSQL do acesso),
Residentes ligados, ao menos um de Cuidados/medicação/materiais e `REPORTS_ENABLED` permitindo
(prévia ligada, produção desligada). Configuração inválida recusa a partida citando só o NOME da
variável. Nada aqui fala com o banco na partida.
"""

import os
import sys
from collections.abc import Callable, Mapping
from datetime import datetime
from pathlib import Path
from typing import Any

from app.access import utc_now
from app.access.runtime import AccessRuntime
from app.public_site import is_inside, safe_media_path
from app.reports import ReportsSettings
from app.reports.service import ReportSources, ReportsService

# O PDF ocupa o processador por segundos em outra thread, e cada passo das demais pessoas espera a
# vez por até este tempo. O padrão do Python (5 ms) somava segundos ao abrir a Rotina (021, R-013).
SWITCH_INTERVAL = 0.0005


class ReportsConfigError(ValueError):
    pass


class ReportsRuntime:
    def __init__(self, service: ReportsService | None, *, enabled: bool) -> None:
        self._service = service
        self.enabled = enabled

    @property
    def service(self) -> ReportsService | None:
        return self._service if self.enabled else None


def _enabled(settings: ReportsSettings, stage: str, env: Mapping[str, str]) -> bool:
    if settings.enabled is not None:
        return settings.enabled
    raw = env.get("REPORTS_ENABLED", "").strip().lower()
    if raw not in ("", "true", "false"):
        raise ReportsConfigError("REPORTS_ENABLED deve ser true ou false")
    if raw:
        return raw == "true"
    return stage == "preview"  # produção desligada por padrão


def _logo(path: str | None, static_dir: Path | None) -> tuple[str | None, bytes | None]:
    """`report.logo` do conteúdo. Caminho inválido ou arquivo ausente: o relatório sai só com o
    nome da instituição (data-model.md)."""
    if not path or static_dir is None or not safe_media_path(path):
        return None, None
    file = static_dir / path.removeprefix("/")
    if file.suffix.lower() not in (".png", ".jpg", ".jpeg"):
        return None, None
    if not is_inside(static_dir, file) or not file.is_file():
        return None, None
    return path, file.read_bytes()


def build_reports_runtime(
    settings: ReportsSettings | None,
    access: AccessRuntime,
    *,
    residents: Any,
    care: Any,
    medication: Any,
    supplies: Any,
    institution: str,
    stage: str,
    logo: str | None = None,
    static_dir: Path | None = None,
    environ: Mapping[str, str] | None = None,
) -> ReportsRuntime:
    env = os.environ if environ is None else environ
    settings = settings or ReportsSettings()
    enabled = _enabled(settings, stage, env)
    store, reader = settings.store, settings.reader
    if store is None and reader is None and access.pool is not None:
        from app.reports.postgres import PostgresReportReader, PostgresReportStore

        store = PostgresReportStore(access.pool)
        reader = PostgresReportReader(access.pool)
    access_settings = access.settings
    residents_service = residents.service
    modules = (care.tasks, medication.service, supplies.service)
    if (
        store is None
        or reader is None
        or residents_service is None
        or access_settings is None
        or all(module is None for module in modules)
    ):
        return ReportsRuntime(None, enabled=False)
    clock: Callable[[], datetime] = access_settings.clock or utc_now
    medications = medication.service
    supply_service = supplies.service
    sources = ReportSources(
        residents=residents_service,
        accounts=access_settings.store,
        registrations=access_settings.registrations,
        care=care.tasks,
        variables=care.variables,
        shifts=care.shifts,
        medication=None if medications is None else medications.store,
        supplies=None if supply_service is None else supply_service.store,
        assessments=residents.assessments,
    )
    url, content = _logo(logo, static_dir)
    service = ReportsService(
        store,
        reader,
        sources,
        institution=institution,
        clock=clock,
        logo=url,
        logo_bytes=content,
    )
    if enabled:
        sys.setswitchinterval(SWITCH_INTERVAL)
    return ReportsRuntime(service, enabled=enabled)
