"""Primeiro gestor e resgate de senha por linha de comando (004, FR-024).

Uso (a partir da raiz, com `PYTHONPATH=backend` e `DATABASE_URL` definida)::

    python -m app.access.bootstrap create-manager --username dr.gestor --name "Nome Completo"
    python -m app.access.bootstrap reset-password --username dr.gestor

A senha é pedida SEM eco (duas vezes) e nunca vem de argumento nem de variável de ambiente:
argumentos aparecem em listas de processos e históricos. A conta nasce com troca de senha
pendente, e a operação fica no registro de acessos com ator nulo (operação técnica).
Cadastre contas reais só depois do passo operacional (backup e restauração ensaiados).
"""

import argparse
import asyncio
import getpass
import os
import sys
from collections.abc import Callable, Mapping
from datetime import datetime
from typing import TextIO

import psycopg
from psycopg_pool import PoolTimeout

from app.access import AccessConfigError, AccessSettings
from app.access.models import Account, AuditEvent, NewAccount
from app.access.password_rules import weakness
from app.access.passwords import MAX_PASSWORD_LENGTH, hash_password
from app.access.postgres import PostgresAccessStore, open_pool
from app.access.store import AccessStore, UsernameTaken
from app.access.usernames import normalize_username

REAL_ACCOUNTS_WARNING = (
    "Atenção: não cadastre contas reais de funcionários antes do passo operacional "
    "(banco gerenciado, backup e restauração ensaiados). Veja o quickstart da feature 004."
)


class BootstrapError(Exception):
    """Falha com mensagem segura para mostrar ao operador."""


_WEAK = {
    "password-username": "A senha não pode ser igual ao usuário.",
    "password-sequence": "Evite sequências e repetições, como 12345678.",
    "password-common": "Essa senha é muito comum. Tente uma frase curta.",
}


def _check_password(password: str, username: str, settings: AccessSettings) -> None:
    """A regra completa sempre: por comando só se criam contas reais (021, FR-009)."""
    if len(password) > MAX_PASSWORD_LENGTH:
        raise BootstrapError(f"A senha pode ter no máximo {MAX_PASSWORD_LENGTH} caracteres.")
    code = weakness(password, username, min_length=settings.min_password_length)
    if code == "password-too-short":
        raise BootstrapError(
            f"A senha precisa ter ao menos {settings.min_password_length} caracteres."
        )
    if code is not None:
        raise BootstrapError(_WEAK[code])


async def create_manager(
    store: AccessStore,
    settings: AccessSettings,
    username: str,
    full_name: str,
    password: str,
    now: datetime,
) -> Account:
    name = normalize_username(username)
    if name is None:
        raise BootstrapError(
            "Usuário inválido: use 3 a 32 caracteres (letras minúsculas sem acento, números, "
            "ponto, hífen e sublinhado)."
        )
    clean_name = " ".join(full_name.split())
    if not 2 <= len(clean_name) <= 120:
        raise BootstrapError("O nome completo precisa ter de 2 a 120 caracteres.")
    _check_password(password, name, settings)
    encoded = await asyncio.to_thread(hash_password, password, log_n=settings.password_log_n)
    try:
        return await store.create_account(
            NewAccount(name, clean_name, "gestor", encoded, now),
            AuditEvent("account_created", now, detail={"role": "gestor", "reason": "bootstrap"}),
        )
    except UsernameTaken:
        raise BootstrapError("Já existe uma conta com esse usuário.") from None


async def reset_password(
    store: AccessStore, settings: AccessSettings, username: str, password: str, now: datetime
) -> Account:
    name = normalize_username(username)
    account = await store.get_account_by_username(name) if name else None
    if account is None:
        raise BootstrapError("Conta não encontrada.")
    _check_password(password, account.username, settings)
    encoded = await asyncio.to_thread(hash_password, password, log_n=settings.password_log_n)
    await store.set_password(
        account.id,
        encoded,
        must_change=True,
        now=now,
        keep_session_id=None,
        audit=AuditEvent(
            "password_reset", now, target_id=account.id, detail={"reason": "bootstrap"}
        ),
    )
    return account


def _ask_password(prompt: Callable[[str], str]) -> str:
    first = prompt("Senha (não aparece na tela): ")
    if first != prompt("Repita a senha: "):
        raise BootstrapError("As senhas não conferem.")
    return first


def _read_password_stdin(stream: TextIO) -> str:
    """Senha da primeira linha da entrada padrão (como `docker login --password-stdin`)."""
    password = stream.readline().rstrip("\r\n")
    if not password:
        raise BootstrapError("Nenhuma senha recebida na entrada padrão.")
    return password


async def _run(
    args: argparse.Namespace, url: str, prompt: Callable[[str], str], stdin: TextIO
) -> str:
    settings = AccessSettings.from_env()
    password = _read_password_stdin(stdin) if args.password_stdin else _ask_password(prompt)
    pool = open_pool(url, min_size=1, max_size=1)
    await pool.open(wait=True, timeout=10.0)
    try:
        store = PostgresAccessStore(pool)
        now = settings.clock()
        if args.command == "create-manager":
            account = await create_manager(store, settings, args.username, args.name, password, now)
            return (
                f"Gestor criado: {account.username}. "
                "A troca da senha será exigida no primeiro acesso."
            )
        account = await reset_password(store, settings, args.username, password, now)
        note = (
            "" if account.active else " A conta está desativada: reative-a pela gestão da equipe."
        )
        return (
            f"Senha redefinida: {account.username}. A troca será exigida na próxima entrada.{note}"
        )
    finally:
        await pool.close()


def main(
    argv: list[str] | None = None,
    environ: Mapping[str, str] | None = None,
    prompt: Callable[[str], str] = getpass.getpass,
    stdin: TextIO | None = None,
) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.access.bootstrap", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    create = commands.add_parser("create-manager", help="cria o primeiro gestor")
    create.add_argument("--username", required=True)
    create.add_argument("--name", required=True, help="nome completo")
    create.add_argument(
        "--password-stdin", action="store_true", help="lê a senha da entrada padrão"
    )
    reset = commands.add_parser("reset-password", help="redefine a senha de uma conta")
    reset.add_argument("--username", required=True)
    reset.add_argument("--password-stdin", action="store_true", help="lê a senha da entrada padrão")
    args = parser.parse_args(argv)

    env = os.environ if environ is None else environ
    url = env.get("DATABASE_URL", "").strip()
    if not url:
        print(
            "Defina DATABASE_URL com a URL do PostgreSQL (nunca a cole em argumentos).",
            file=sys.stderr,
        )
        return 2
    print(REAL_ACCOUNTS_WARNING, file=sys.stderr)
    try:
        message = asyncio.run(
            _run(args, url, prompt, stdin if stdin is not None else sys.stdin),
            loop_factory=asyncio.SelectorEventLoop,
        )
    except BootstrapError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    except AccessConfigError as exc:
        print(f"Configuração inválida: {exc}", file=sys.stderr)
        return 1
    except (psycopg.Error, PoolTimeout, OSError) as exc:
        # A mensagem do driver pode citar host e banco; mostrar só o tipo do erro.
        print(
            f"Falha de banco ({type(exc).__name__}); confira a URL, a rede e as migrações.",
            file=sys.stderr,
        )
        return 1
    print(message)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
