"""Contrato de leitura dos logs (009). Ver logic/logs.md (ordem, cursor e filtros)."""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal, Protocol

LogSource = Literal["access", "residents", "care", "supplies", "reports"]
LogKind = Literal["all", "access", "residents", "care", "supplies", "reports"]

# Desempate na ordem decrescente: no mesmo instante, relatórios (4, 019), materiais (3, 018),
# cuidados (2, 010), residentes (1) e acessos (0).
SOURCE_RANK: Mapping[LogSource, int] = {
    "access": 0,
    "residents": 1,
    "care": 2,
    "supplies": 3,
    "reports": 4,
}


@dataclass(frozen=True, slots=True, order=True)
class LogCursor:
    """Posição do último evento de uma página; a próxima traz só o que é estritamente menor."""

    at: datetime
    rank: int  # SOURCE_RANK da origem
    id: int  # id na tabela de origem


@dataclass(frozen=True, slots=True)
class LogQuery:
    kind: LogKind = "all"
    account_id: str | None = None  # ator OU conta afetada (acesso); ator (residentes)
    resident_id: str | None = None  # presente: só eventos daquele residente
    since: datetime | None = None
    until: datetime | None = None
    before: LogCursor | None = None
    limit: int = 50
    include_residents: bool = True  # False com o módulo de residentes desligado
    include_care: bool = True  # False com o módulo de cuidados desligado (010)
    include_medication: bool = True  # False com a medicação desligada (017, FR-026)
    include_supplies: bool = True  # False com os materiais desligados (018, FR-025)
    include_reports: bool = True  # False com o relatório desligado (019)


@dataclass(frozen=True, slots=True)
class LogEntry:
    source: LogSource
    id: int
    at: datetime
    type: str
    actor_id: str | None
    actor_name: str | None  # nome completo (acesso) ou fotografia do nome (residentes)
    actor_username: str | None
    target_username: str | None  # só acesso
    resident_id: str | None  # só residentes; None em visibility_changed
    resident_name: str | None
    detail: Mapping[str, Any] = field(default_factory=dict)  # só acesso
    changes: Mapping[str, Mapping[str, Any]] = field(default_factory=dict)  # só residentes
    care: Mapping[str, Any] = field(default_factory=dict)  # só cuidados: {id, name, version}
    task: Mapping[str, Any] = field(default_factory=dict)  # só atendimentos: {date, time} (013)
    supply: Mapping[str, Any] = field(default_factory=dict)  # só materiais: {itemId, name} (018)

    @property
    def cursor(self) -> LogCursor:
        return LogCursor(self.at, SOURCE_RANK[self.source], self.id)


class LogsStore(Protocol):
    async def list_logs(self, query: LogQuery) -> list[LogEntry]:
        """Do mais recente ao mais antigo por (at, rank, id), no máximo `query.limit`."""
        ...
