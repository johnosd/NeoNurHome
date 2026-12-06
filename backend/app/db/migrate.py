"""Executor de migrações SQL do PostgreSQL.

Uso (a partir da raiz do repositório, com `PYTHONPATH=backend`)::

    python -m app.db.migrate                      # lê DATABASE_URL
    python -m app.db.migrate --env TEST_DATABASE_URL

Regras (data-model.md e logic/store-semantics.md):

* aplica, em ordem de nome, cada ``NNNN_*.sql`` ainda não registrado em ``schema_migrations``;
* uma transação por arquivo (falha desfaz o arquivo inteiro e nada fica registrado);
* ``pg_advisory_lock`` serializa execuções simultâneas (a segunda espera e encontra tudo aplicado);
* o checksum (sha256 do texto com fins de linha normalizados) de um arquivo já aplicado não
  pode mudar: divergência recusa a execução;
* nunca roda na partida do serviço, e a URL do banco nunca aparece em saída ou mensagem.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path

import psycopg

MIGRATIONS_DIR = Path(__file__).parent / "migrations"
# Constante arbitrária (bigint) que identifica a trava de migração do NeoNurHome.
ADVISORY_LOCK_KEY = 0x4E654E75_72000001
_FILE_PATTERN = re.compile(r"^\d{4}_[a-z0-9_]+\.sql$")

_CREATE_TRACKING = """
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     text PRIMARY KEY,
  checksum    text NOT NULL,
  applied_at  timestamptz NOT NULL DEFAULT now()
)
"""


class MigrationError(Exception):
    """Falha de migração com mensagem segura (sem URL, senha ou conteúdo do banco)."""


@dataclass(frozen=True, slots=True)
class Migration:
    version: str
    checksum: str
    sql: str


def discover(directory: Path = MIGRATIONS_DIR) -> list[Migration]:
    """Lê os arquivos de migração em ordem de nome; recusa nomes fora do padrão."""
    migrations: list[Migration] = []
    for path in sorted(directory.glob("*.sql")):
        if not _FILE_PATTERN.fullmatch(path.name):
            raise MigrationError(f"nome de migração inválido: {path.name}")
        text = path.read_bytes().decode("utf-8").replace("\r\n", "\n")
        checksum = hashlib.sha256(text.encode("utf-8")).hexdigest()
        migrations.append(Migration(path.stem, checksum, text))
    return migrations


def latest_version(directory: Path = MIGRATIONS_DIR) -> str | None:
    """Versão mais recente conhecida pelo código (a partida confere se o banco a tem)."""
    found = discover(directory)
    return found[-1].version if found else None


def migrate(dsn: str, directory: Path = MIGRATIONS_DIR) -> list[str]:
    """Aplica as migrações pendentes e devolve as versões aplicadas nesta execução."""
    migrations = discover(directory)
    applied_now: list[str] = []
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute("SELECT pg_advisory_lock(%s)", (ADVISORY_LOCK_KEY,))
        try:
            conn.execute(_CREATE_TRACKING)
            recorded = dict(
                conn.execute("SELECT version, checksum FROM schema_migrations").fetchall()
            )
            for migration in migrations:
                known = recorded.get(migration.version)
                if known is not None:
                    if known != migration.checksum:
                        raise MigrationError(
                            f"checksum divergente em {migration.version}: "
                            "o arquivo mudou depois de aplicado; crie uma nova migração"
                        )
                    continue
                with conn.transaction():
                    conn.execute(migration.sql)
                    conn.execute(
                        "INSERT INTO schema_migrations (version, checksum) VALUES (%s, %s)",
                        (migration.version, migration.checksum),
                    )
                applied_now.append(migration.version)
        finally:
            conn.execute("SELECT pg_advisory_unlock(%s)", (ADVISORY_LOCK_KEY,))
    return applied_now


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.db.migrate", description=__doc__)
    parser.add_argument(
        "--env",
        default="DATABASE_URL",
        help="nome da variável de ambiente com a URL do banco (padrão: DATABASE_URL)",
    )
    args = parser.parse_args(argv)
    dsn = os.environ.get(args.env, "").strip()
    if not dsn:
        print(f"Defina {args.env} com a URL do PostgreSQL.", file=sys.stderr)
        return 2
    try:
        applied = migrate(dsn)
    except MigrationError as exc:
        print(f"Migração recusada: {exc}", file=sys.stderr)
        return 1
    except psycopg.Error as exc:
        # A mensagem do driver pode citar host e banco; mostrar só o tipo do erro.
        print(f"Falha de banco ({type(exc).__name__}); confira a URL e a rede.", file=sys.stderr)
        return 1
    if applied:
        print("Migrações aplicadas: " + ", ".join(applied))
    else:
        print("Nenhuma migração pendente.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
