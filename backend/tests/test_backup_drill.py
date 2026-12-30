"""Teste de restauração (021, FR-007): a conferência do banco e dos arquivos recuperados."""

import json
import os
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.backup.__main__ import _last_drill
from app.backup.archive import run_backup
from app.backup.drill import CITED, LEDGERS, Facts, drill, facts, main
from tests.contracts.access_fakes_004 import FakeClock
from tests.contracts.real_data_fakes_021 import MemoryBox

COPY = datetime(2027, 1, 4, 6, 0, tzinfo=UTC)
DATABASE = COPY - timedelta(hours=3)
PNG, PDF = b"\x89PNG\r\n\x1a\n" + b"x" * 20, b"%PDF-1.7 ficticio"
A, B = "residents/r1/f1", "residents/r1/f2"
KINDS = {A: "image/png", B: "application/pdf"}
MIGRATIONS = Path(__file__).resolve().parents[1] / "app" / "db" / "migrations"


def known(cited=(A, B), **ledgers) -> Facts:
    return Facts(11, 1, {t: ledgers.get(t, 3) for t in LEDGERS}, tuple(cited))


@pytest.fixture
def scene():
    clock = FakeClock(COPY)
    source, vault, target = MemoryBox(clock), MemoryBox(clock, hold_days=30), MemoryBox(clock)
    source.put(A, PNG)
    source.put(B, PDF)
    run_backup(source, vault, now=clock())

    def go(source_facts=None, restored=None, kinds=KINDS, minutes=20):
        started = clock()
        return drill(
            source_facts or known(),
            restored or known(),
            vault,
            target,
            lambda key: (kinds[key], target.content(key)[:16]),
            at=DATABASE,
            started=started,
            environment="preview",
            clock=lambda: started + timedelta(minutes=minutes),
        )

    return go, vault, target


def test_aprova_e_grava_so_contagens(scene):
    go, vault, target = scene
    result = go()
    assert result["ok"] is True
    assert (result["restored"], result["missing"], result["unreadable"]) == (2, 0, 0)
    assert result["minutes"] == 20
    assert target.content(A) == PNG
    (stored,) = vault.listing("drills/")
    saved = vault.content(stored.key).decode()
    assert json.loads(saved) == result
    assert "residents/" not in saved  # D-013
    assert _last_drill(vault) == datetime.fromisoformat(result["at"])  # zera o prazo do vigia


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"restored": known(cited=(A, B, "residents/r1/f3"))}, "missing"),
        ({"kinds": {**KINDS, B: "image/png"}}, "unreadable"),
        ({"kinds": {**KINDS, B: None}}, "unreadable"),
        ({"restored": known(care_events=2)}, "brokenTables"),
    ],
)
def test_reprova_com_o_motivo_e_nao_zera_o_prazo(scene, change, field):
    go, vault, _ = scene
    result = go(**change)
    assert result["ok"] is False
    assert result[field] == 1
    assert _last_drill(vault) is None


def test_sc002_reprova_acima_de_quatro_horas(scene):
    go, _, _ = scene
    assert go(minutes=241)["ok"] is False


def test_refazer_no_mesmo_dia_grava_outro_resultado(scene):
    go, vault, target = scene
    assert go(restored=known(cited=(A, B, "residents/r1/f3")))["ok"] is False
    target.data.clear()
    assert go(minutes=30)["ok"] is True
    assert len(vault.listing("drills/")) == 2


def test_todo_registro_so_de_anexar_e_todo_arquivo_entram_na_conferencia():
    """Uma migração nova com tabela de registro ou de arquivo não pode ficar de fora calada."""
    sql = "\n".join(p.read_text(encoding="utf-8") for p in sorted(MIGRATIONS.glob("*.sql")))
    ledgers = set(re.findall(r"BEFORE UPDATE OR DELETE ON (\w+)", sql))
    # Configuração sem volume e tabelas de apoio, gravadas junto com uma das conferidas.
    support = {
        "access_registrations",
        "care_observation_supersessions",
        "care_shift_configs",
        "care_variable_links",
        "care_variable_versions",
        "nursing_assessment_measures",
        "supply_item_changes",
    }
    assert ledgers == set(LEDGERS) | support
    assert set(re.findall(r"CREATE TABLE (\w+_files)\b", sql)) == set(CITED)


def test_configuracao_incompleta_cita_so_o_nome(capsys):
    argv = ["--at", COPY.isoformat(), "--started", COPY.isoformat()]
    argv += ["--environment", "preview", "--target", "isolado"]
    env = {"DRILL_SOURCE_URL": "postgresql://u:segredo@x/y", "DRILL_RESTORED_URL": "z"}
    assert main(argv, env={**env, "BACKUP_VAULT": "cofre"}) == 2
    message = capsys.readouterr().err
    assert "BACKUP_ACCESS_TOKEN" in message and "segredo" not in message


def test_facts_le_o_postgresql_sem_escrever():
    dsn = os.environ.get("TEST_DATABASE_URL", "").strip()
    if not dsn:
        pytest.skip("TEST_DATABASE_URL não definida: leitura do ensaio ignorada")
    import psycopg

    from app.db.migrate import migrate

    migrate(dsn)
    with psycopg.connect(dsn, autocommit=True) as conn:
        found = facts(conn, datetime.now(UTC))
        assert found.migrations == len(list(MIGRATIONS.glob("*.sql")))
        assert set(found.ledgers) == set(LEDGERS)
        with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
            conn.execute("DELETE FROM access_sessions")
