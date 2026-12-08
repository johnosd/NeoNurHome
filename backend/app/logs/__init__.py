"""Logs centralizados (009): leitura única do registro de acessos (004) e do histórico dos
residentes (006). Só leitura: nada aqui grava, altera ou apaga registro.

Regras em .sdd/specs/009-tela-inicial-menu/logic/logs.md; formato em contracts/logs-api.md.
"""

from dataclasses import dataclass

from app.logs.store import LogsStore


@dataclass(frozen=True, slots=True)
class LogsSettings:
    store: LogsStore | None = None  # None: PostgreSQL do acesso (se houver banco)
