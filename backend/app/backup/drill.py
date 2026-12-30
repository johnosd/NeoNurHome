"""Conferência do teste de restauração (021, FR-007): banco e arquivos recuperados, juntos.

    python -m app.backup.drill --at <início do backup> --started <início do teste>
        --environment preview|production --target <bucket isolado>

`infra/restore-drill.ps1` cria os destinos temporários, chama este módulo e apaga tudo. As duas
URLs de banco chegam por variável, só em memória. A saída e o registro em `drills/` só levam
contagens: as chaves dos arquivos citam residentes (D-013).
"""

import argparse
import json
import os
import sys
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from app.backup.__main__ import DRILLS, InvalidConfig, _instant, _required
from app.backup.archive import ObjectBox, TargetNotEmpty, restore
from app.residents.service import sniff

MAX_MINUTES = 240  # SC-002
# O instante do backup é o do início da operação: o que foi gravado em cima da hora fica fora.
MARGIN = timedelta(minutes=5)
# Só de anexar: o que existia antes do backup tem de estar inteiro no banco recuperado.
LEDGERS = {
    "access_audit": "at",
    "resident_history": "at",
    "care_template_versions": "at",
    "care_events": "at",
    "care_task_corrections": "at",
    "care_task_notes": "at",
    "care_observations": "recorded_at",
    "med_changes": "at",
    "med_administrations": "recorded_at",
    "supply_uses": "recorded_at",
    "supply_events": "at",
    "nursing_assessment_versions": "recorded_at",
    "report_events": "at",
}
CITED = {
    "resident_files": "SELECT object_key FROM resident_files",
    "med_prescription_files": (
        "SELECT 'residents/' || resident_id || '/' || id FROM med_prescription_files"
    ),
}


@dataclass(frozen=True, slots=True)
class Facts:
    migrations: int
    residents: int
    ledgers: Mapping[str, int]  # linhas anteriores ao backup, por tabela
    cited: tuple[str, ...]


Peek = Callable[[str], tuple[str | None, bytes]]  # tipo gravado e primeiros bytes


def facts(conn: Any, before: datetime) -> Facts:
    """Lê um banco. Tabela que ainda não existe (migração posterior ao backup) conta zero."""
    conn.execute("SET default_transaction_read_only = on")

    def count(table: str, where: str = "", *params: object) -> int:
        if conn.execute("SELECT to_regclass(%s)", (table,)).fetchone()[0] is None:
            return 0
        return conn.execute(f"SELECT count(*) FROM {table} {where}", params or None).fetchone()[0]

    cited: list[str] = []
    for table, query in CITED.items():
        if count(table):
            cited += [key for (key,) in conn.execute(query)]
    return Facts(
        migrations=count("schema_migrations"),
        residents=count("residents"),
        ledgers={t: count(t, f"WHERE {column} < %s", before) for t, column in LEDGERS.items()},
        cited=tuple(cited),
    )


def drill(
    source: Facts,
    restored: Facts,
    vault: ObjectBox,
    target: ObjectBox,
    peek: Peek,
    *,
    at: datetime,
    started: datetime,
    environment: str,
    clock: Callable[[], datetime],
) -> dict[str, Any]:
    """Recupera os arquivos citados pelo banco recuperado, confere e grava o resultado."""
    files = restore(vault, target, restored.cited, at=at)
    gone = set(files.missing)
    unreadable = 0
    for key in set(restored.cited) - gone:
        kind, head = peek(key)
        unreadable += kind is None or sniff(head) != kind
    broken = sum(restored.ledgers[t] != n for t, n in source.ledgers.items())
    now = clock().astimezone(UTC)
    minutes = round((now - started).total_seconds() / 60, 1)
    result = {
        "version": 1,
        "at": now.isoformat(),
        "environment": environment,
        "databaseBackupAt": at.isoformat(),
        "filesPointAt": files.point_at.isoformat() if files.point_at else None,
        "restored": files.restored,
        "missing": len(files.missing),
        "extra": len(files.extra),
        "unreadable": unreadable,
        "migrations": restored.migrations,
        "residents": restored.residents,
        "records": sum(restored.ledgers.values()),
        "brokenTables": broken,
        "minutes": minutes,
    }
    result["ok"] = (
        files.ok
        and not unreadable
        and not broken
        and restored.migrations > 0
        and minutes <= MAX_MINUTES
    )
    # Com a hora: a retenção impede regravar, e um teste refeito no mesmo dia precisa contar.
    vault.write_json(f"{DRILLS}{now:%Y-%m-%dT%H%M%S}.json", result)
    return result


def main(argv: Sequence[str] | None = None, *, env: Mapping[str, str] = os.environ) -> int:
    args = _parser().parse_args(argv)
    try:
        at, started = _instant("--at", args.at), _instant("--started", args.started)
        source_url = _required(env, "DRILL_SOURCE_URL")
        restored_url = _required(env, "DRILL_RESTORED_URL")
        vault_name = _required(env, "BACKUP_VAULT")
        # Sem o token, a biblioteca pegaria a credencial padrão da máquina, talvez de outra conta.
        _required(env, "BACKUP_ACCESS_TOKEN")
        if args.target == vault_name:
            raise InvalidConfig("--target")
        import psycopg

        from app.backup import gcs

        with psycopg.connect(source_url, autocommit=True) as conn:
            source = facts(conn, at - MARGIN)
        with psycopg.connect(restored_url, autocommit=True) as conn:
            restored = facts(conn, at - MARGIN)
        client = gcs.client(env)
        target = gcs.GcsBox(args.target, client)
        result = drill(
            source,
            restored,
            gcs.GcsBox(vault_name, client),
            target,
            target.peek,
            at=at,
            started=started,
            environment=args.environment,
            clock=lambda: datetime.now(UTC),
        )
    except InvalidConfig as error:
        print(f"restore-drill: configuração inválida: {error}", file=sys.stderr)
        return 2
    except TargetNotEmpty:
        print("restore-drill: o destino precisa estar vazio", file=sys.stderr)
        return 2
    except Exception as error:
        # Só o tipo: a mensagem pode trazer o endereço do objeto ou do banco.
        print(f"restore-drill: falhou: {type(error).__name__}", file=sys.stderr)
        return 1
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.backup.drill")
    parser.add_argument("--at", required=True)
    parser.add_argument("--started", required=True)
    parser.add_argument("--target", required=True)
    parser.add_argument("--environment", required=True, choices=("preview", "production"))
    return parser


if __name__ == "__main__":
    raise SystemExit(main())
