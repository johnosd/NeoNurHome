"""Relatório do residente (019): prévia na tela e PDF individual, só leitura.

Plano em .sdd/specs/019-historico-pdf-residente/. Sem banco e sem injeção, o módulo fica desligado.
"""

from dataclasses import dataclass

from app.reports.store import ReportReader, ReportStore


@dataclass(frozen=True, slots=True)
class ReportsSettings:
    """Injeção (testes). `enabled` None: `REPORTS_ENABLED`, ligado na prévia e desligado em
    produção."""

    store: ReportStore | None = None
    reader: ReportReader | None = None
    enabled: bool | None = None
