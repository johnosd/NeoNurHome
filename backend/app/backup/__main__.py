"""Linha de comando da cópia dos arquivos (021): `python -m app.backup run | check | restore`.

Saída: 0 = concluído; 1 = incompleto, com problema ou com faltantes; 2 = configuração inválida.
Os logs são uma linha JSON por evento, só com contagens: chave de arquivo cita residente (D-013).
"""

import argparse
import json
import os
import re
import sys
from collections.abc import Callable, Mapping, Sequence
from datetime import UTC, datetime
from typing import IO, Any

from app.backup.archive import ObjectBox, TargetNotEmpty, load_points, restore, run_backup
from app.backup.watch import CloudSqlBackups, DatabaseBackups, problems

DRILLS = "drills/"
INSTANCE = re.compile(r"[^:\s]+:[^:\s]+:[^:\s]+")


class InvalidConfig(Exception):
    """A mensagem cita o nome da variável ou da opção, nunca o valor."""


def main(
    argv: Sequence[str] | None = None,
    *,
    env: Mapping[str, str] = os.environ,
    open_box: Callable[[str], ObjectBox] | None = None,
    open_database: Callable[[str], DatabaseBackups] | None = None,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    stdin: IO[str] | None = None,
) -> int:
    args = _parser().parse_args(argv)
    open_box = open_box or _gcs_opener(env)
    try:
        if args.command == "run":
            return _run(env, open_box, clock)
        if args.command == "check":
            return _check(args, env, open_box, open_database or _sql_opener(env), clock)
        return _restore(args, env, open_box, stdin or sys.stdin)
    except InvalidConfig as error:
        _log("backup-invalid-config", "ERROR", reason=str(error))
        return 2
    except Exception as error:
        # Só o tipo: a mensagem do fornecedor costuma trazer o endereço do objeto.
        _log("backup-failed", "ERROR", command=args.command, error=type(error).__name__)
        return 1


def _run(
    env: Mapping[str, str], open_box: Callable[[str], ObjectBox], clock: Callable[[], datetime]
) -> int:
    source, vault = _buckets(env)
    result = run_backup(open_box(source), open_box(vault), now=clock())
    counts = {"total": result.total, "copied": result.copied, "purged": result.purged}
    if result.refused:
        _log("backup-cleanup-refused", "WARNING", refused=result.refused)
    if not result.complete:
        _log("backup-incomplete", "ERROR", **counts)
        return 1
    _log("backup-complete", "INFO", **counts)
    return 0


def _check(
    args: argparse.Namespace,
    env: Mapping[str, str],
    open_box: Callable[[str], ObjectBox],
    open_database: Callable[[str], DatabaseBackups],
    clock: Callable[[], datetime],
) -> int:
    now = _instant("--now", args.now) if args.now else clock()
    vault_name = _required(env, "BACKUP_VAULT")
    instance = _required(env, "BACKUP_SQL_INSTANCE")
    if not INSTANCE.fullmatch(instance):
        raise InvalidConfig("BACKUP_SQL_INSTANCE")
    vault = open_box(vault_name)
    files_at = max((p.at for p in load_points(vault) if p.complete), default=None)
    found = problems(now, files_at, open_database(instance).last_success(), _last_drill(vault))
    for code in found:
        _log(code, "ERROR")
    # Sempre, com ou sem problema: é a ausência desta linha que dispara o segundo alerta.
    _log("backup-check", "INFO", problems=len(found))
    return 1 if found else 0


def _restore(
    args: argparse.Namespace,
    env: Mapping[str, str],
    open_box: Callable[[str], ObjectBox],
    stdin: IO[str],
) -> int:
    source, vault = _buckets(env)
    at = _instant("--at", args.at)
    if args.target in (source, vault):
        raise InvalidConfig("--target")
    cited = [line.strip() for line in stdin if line.strip()]
    try:
        report = restore(open_box(vault), open_box(args.target), cited, at=at)
    except TargetNotEmpty:
        raise InvalidConfig("--target: not-empty") from None
    _log(
        "restore-complete" if report.ok else "restore-incomplete",
        "INFO" if report.ok else "ERROR",
        restored=report.restored,
        missing=len(report.missing),
        extra=len(report.extra),
        filesPointAt=report.point_at.isoformat() if report.point_at else None,
    )
    return 0 if report.ok else 1


def _last_drill(vault: ObjectBox) -> datetime | None:
    """Só um ensaio aprovado zera o prazo."""
    drills = [vault.read_json(o.key) for o in vault.listing(DRILLS)]
    return max(
        (datetime.fromisoformat(d["at"]) for d in drills if d.get("ok") is True), default=None
    )


def _buckets(env: Mapping[str, str]) -> tuple[str, str]:
    source, vault = _required(env, "BACKUP_SOURCE"), _required(env, "BACKUP_VAULT")
    if source == vault:
        raise InvalidConfig("BACKUP_SOURCE, BACKUP_VAULT: same-bucket")
    return source, vault


def _required(env: Mapping[str, str], name: str) -> str:
    value = env.get(name, "").strip()
    if not value:
        raise InvalidConfig(name)
    return value


def _instant(option: str, text: str) -> datetime:
    try:
        value = datetime.fromisoformat(text)
    except ValueError:
        raise InvalidConfig(option) from None
    if value.tzinfo is None:  # sem fuso, três horas de diferença passariam despercebidas
        raise InvalidConfig(f"{option}: missing-timezone")
    return value


def _gcs_opener(env: Mapping[str, str]) -> Callable[[str], ObjectBox]:
    shared: list[Any] = []

    def open_box(bucket: str) -> ObjectBox:
        from app.backup import gcs

        if not shared:
            shared.append(gcs.client(env))
        return gcs.GcsBox(bucket, shared[0])

    return open_box


def _sql_opener(env: Mapping[str, str]) -> Callable[[str], DatabaseBackups]:
    def session() -> Any:
        import google.auth
        from google.auth.transport.requests import AuthorizedSession

        from app.backup import gcs

        scope = ["https://www.googleapis.com/auth/cloud-platform"]
        return AuthorizedSession(gcs.credentials(env) or google.auth.default(scopes=scope)[0])

    return lambda instance: CloudSqlBackups(instance, session)


def _log(event: str, severity: str, **fields: Any) -> None:
    print(json.dumps({"event": event, "severity": severity, **fields}), flush=True)


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.backup")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("run", help="copia os arquivos do dia para o cofre")
    check = commands.add_parser("check", help="confere se as cópias estão em dia")
    check.add_argument("--now", help="instante simulado, só para provocar um aviso")
    back = commands.add_parser("restore", help="recupera arquivos em um bucket vazio")
    back.add_argument("--at", required=True, help="instante do backup do banco, com fuso")
    back.add_argument("--target", required=True, help="bucket isolado e vazio")
    back.add_argument("--keys-stdin", action="store_true", required=True)
    return parser


if __name__ == "__main__":
    raise SystemExit(main())
