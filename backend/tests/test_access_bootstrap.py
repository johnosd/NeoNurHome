"""CLI do primeiro gestor (T020, FR-024): exige PostgreSQL de teste (`TEST_DATABASE_URL`)."""

import os

import psycopg
import pytest

from app.access.bootstrap import main
from app.db.migrate import migrate

TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
PASSWORD = "Gestor-Secreto-77"


@pytest.fixture
def database(monkeypatch):
    if not TEST_DSN:
        pytest.skip("TEST_DATABASE_URL não definida: testes do bootstrap com PostgreSQL ignorados")
    migrate(TEST_DSN)
    with psycopg.connect(TEST_DSN, autocommit=True) as conn:
        conn.execute(
            "TRUNCATE access_audit, access_sessions, access_accounts RESTART IDENTITY CASCADE"
        )
    monkeypatch.setenv("ACCESS_PASSWORD_LOG_N", "4")
    return {"DATABASE_URL": TEST_DSN}


def prompts(*answers):
    queue = list(answers)

    def ask(_text: str) -> str:
        return queue.pop(0)

    return ask


def run(argv, environ, *answers, stdin=None):
    return main(argv, environ, prompts(*answers), stdin)


def rows(sql):
    with psycopg.connect(TEST_DSN) as conn:
        return conn.execute(sql).fetchall()


def test_cria_gestor_com_troca_pendente_e_sem_gravar_a_senha(database, capsys):
    code = run(
        ["create-manager", "--username", "Dr.Gestor", "--name", "Dr  Gestor de Teste"],
        database,
        PASSWORD,
        PASSWORD,
    )
    captured = capsys.readouterr()
    assert code == 0
    assert PASSWORD not in captured.out + captured.err
    assert "dr.gestor" in captured.out
    assert "contas reais" in captured.err  # aviso do passo operacional

    [(username, name, role, active, must_change, hash_)] = rows(
        "SELECT username, full_name, role, active, must_change_password, password_hash"
        " FROM access_accounts"
    )
    assert (username, name, role, active, must_change) == (
        "dr.gestor",
        "Dr Gestor de Teste",
        "gestor",
        True,
        True,
    )
    assert hash_.startswith("scrypt$") and PASSWORD not in hash_
    [(kind, actor, target, detail)] = rows(
        "SELECT type, actor_id, target_id, detail FROM access_audit"
    )
    assert kind == "account_created" and actor is None and target is not None
    assert PASSWORD not in str(detail)
    everything = str(rows("SELECT * FROM access_accounts")) + str(
        rows("SELECT * FROM access_audit")
    )
    assert PASSWORD not in everything


@pytest.mark.parametrize(
    ("argv", "answers", "message"),
    [
        (
            ["create-manager", "--username", "ab", "--name", "Fulano"],
            (PASSWORD, PASSWORD),
            "Usuário",
        ),
        (["create-manager", "--username", "fulano", "--name", "F"], (PASSWORD, PASSWORD), "nome"),
        (
            ["create-manager", "--username", "fulano", "--name", "Fulano"],
            (PASSWORD, "outra"),
            "conferem",
        ),
        (
            ["create-manager", "--username", "fulano", "--name", "Fulano"],
            ("1234567", "1234567"),
            "ao menos 8",
        ),
        (
            ["create-manager", "--username", "dr.gestor", "--name", "Dr Gestor"],
            ("Dr-Gestor", "Dr-Gestor"),
            "igual ao usuário",
        ),
        (
            ["create-manager", "--username", "fulano", "--name", "Fulano"],
            ("12345678", "12345678"),
            "sequências",
        ),
        (
            ["create-manager", "--username", "fulano", "--name", "Fulano"],
            ("Senha123", "Senha123"),
            "muito comum",
        ),
        (["reset-password", "--username", "ninguem"], (PASSWORD, PASSWORD), "não encontrada"),
    ],
)
def test_entradas_invalidas_recusam_sem_criar_nada(database, capsys, argv, answers, message):
    assert run(argv, database, *answers) == 1
    captured = capsys.readouterr()
    assert message in captured.err and PASSWORD not in captured.out + captured.err
    assert rows("SELECT count(*) FROM access_accounts") == [(0,)]


def test_usuario_repetido_e_recusado(database, capsys):
    argv = ["create-manager", "--username", "dr.gestor", "--name", "Dr Gestor"]
    assert run(argv, database, PASSWORD, PASSWORD) == 0
    assert run(argv, database, PASSWORD, PASSWORD) == 1
    assert "Já existe" in capsys.readouterr().err
    assert rows("SELECT count(*) FROM access_accounts") == [(1,)]


def test_reset_de_senha_exige_troca_e_encerra_sessoes(database, capsys):
    run(
        ["create-manager", "--username", "dr.gestor", "--name", "Dr Gestor"],
        database,
        PASSWORD,
        PASSWORD,
    )
    with psycopg.connect(TEST_DSN, autocommit=True) as conn:
        conn.execute("UPDATE access_accounts SET must_change_password = false, failed_attempts = 3")
        conn.execute(
            "INSERT INTO access_sessions (account_id, token_hash, created_at, last_seen_at,"
            " expires_at) SELECT id, decode(repeat('ab', 32), 'hex'), now(), now(), now() FROM"
            " access_accounts"
        )
    new = "Nova-Senha-Secreta-9"
    assert run(["reset-password", "--username", "dr.gestor"], database, new, new) == 0
    captured = capsys.readouterr()
    assert new not in captured.out + captured.err
    [(must_change, failed, revoked)] = rows(
        "SELECT a.must_change_password, a.failed_attempts, s.revoked_at IS NOT NULL"
        " FROM access_accounts a JOIN access_sessions s ON s.account_id = a.id"
    )
    assert (must_change, failed, revoked) == (True, 0, True)
    types = [t for (t,) in rows("SELECT type FROM access_audit ORDER BY id")]
    assert types == ["account_created", "password_reset"]


def test_sem_database_url_recusa_antes_de_pedir_senha(capsys):
    def never(_text: str) -> str:
        raise AssertionError("não deveria pedir a senha")

    code = main(["create-manager", "--username", "dr.gestor", "--name", "Dr Gestor"], {}, never)
    assert code == 2 and "DATABASE_URL" in capsys.readouterr().err


def test_banco_inalcancavel_nao_vaza_a_url(capsys, monkeypatch):
    monkeypatch.setenv("ACCESS_PASSWORD_LOG_N", "4")
    url = "postgresql://neonur:SenhaDoBanco123@127.0.0.1:1/neonur_x"
    code = run(
        ["create-manager", "--username", "dr.gestor", "--name", "Dr Gestor"],
        {"DATABASE_URL": url},
        PASSWORD,
        PASSWORD,
    )
    captured = capsys.readouterr()
    assert code == 1
    assert "SenhaDoBanco123" not in captured.out + captured.err and url not in captured.err


def test_password_stdin_cria_o_gestor_sem_pedir_senha_nem_ecoar(database, capsys):
    import io

    def never(_text: str) -> str:
        raise AssertionError("não deveria pedir a senha no terminal")

    stdin = io.StringIO(PASSWORD + "\n")
    code = main(
        ["create-manager", "--username", "dr.gestor", "--name", "Dr Gestor", "--password-stdin"],
        database,
        never,
        stdin,
    )
    captured = capsys.readouterr()
    assert code == 0 and PASSWORD not in captured.out + captured.err
    [(username, must_change)] = rows("SELECT username, must_change_password FROM access_accounts")
    assert (username, must_change) == ("dr.gestor", True)


def test_password_stdin_vazio_recusa_sem_criar_nada(database, capsys):
    import io

    code = main(
        ["create-manager", "--username", "dr.gestor", "--name", "Dr Gestor", "--password-stdin"],
        database,
        lambda _t: "",
        io.StringIO("\n"),
    )
    assert code == 1 and "Nenhuma senha" in capsys.readouterr().err
    assert rows("SELECT count(*) FROM access_accounts") == [(0,)]
