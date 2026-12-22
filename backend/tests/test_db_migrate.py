"""Migrações (T010): idempotência, checksum, concorrência e recusa de esquema desatualizado.

Usam um banco descartável criado a partir de `TEST_DATABASE_URL` (ignorados, com motivo,
quando a variável não existe). Nunca tocam o `neonur_test` compartilhado.
"""

import asyncio
import os
import shutil
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
import pytest
from psycopg.conninfo import make_conninfo

from app.access import AccessSettings
from app.access.runtime import build_runtime
from app.db.migrate import MIGRATIONS_DIR, MigrationError, discover, latest_version, migrate

TEST_DSN = os.environ.get("TEST_DATABASE_URL", "").strip()
NO_DB_REASON = "TEST_DATABASE_URL não definida: testes de migração ignorados"


@pytest.fixture
def scratch_dsn():
    if not TEST_DSN:
        pytest.skip(NO_DB_REASON)
    name = f"neonur_mig_{uuid.uuid4().hex[:12]}"
    admin = make_conninfo(TEST_DSN, dbname="postgres")
    with psycopg.connect(admin, autocommit=True) as conn:
        conn.execute(f'CREATE DATABASE "{name}"')
    try:
        yield make_conninfo(TEST_DSN, dbname=name)
    finally:
        with psycopg.connect(admin, autocommit=True) as conn:
            conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')


@pytest.fixture
def migrations(tmp_path: Path) -> Path:
    folder = tmp_path / "migrations"
    shutil.copytree(MIGRATIONS_DIR, folder)
    return folder


def tables(dsn: str) -> set[str]:
    with psycopg.connect(dsn) as conn:
        rows = conn.execute(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
        ).fetchall()
    return {row[0] for row in rows}


def test_idempotente_e_cria_o_esquema_de_acesso(scratch_dsn):
    assert migrate(scratch_dsn) == [
        "0001_access",
        "0002_residents",
        "0003_care",
        "0004_care_assignments",
        "0005_care_tasks",
        "0006_care_task_notes",
        "0007_care_variables",
        "0008_medication",
        "0009_supplies",
    ]
    assert {"schema_migrations", "access_accounts", "access_sessions", "access_audit"} <= tables(
        scratch_dsn
    )
    assert {"residents", "resident_files", "resident_visibility", "resident_history"} <= tables(
        scratch_dsn
    )
    assert {
        "care_templates",
        "care_template_versions",
        "care_events",
        "care_catalog_seed",
        "care_assignments",
        "care_tasks",
        "care_task_days",
        "care_task_corrections",
        "care_routine_pauses",
        "care_routine_not_generated",
        "care_variables",
        "care_variable_versions",
        "care_variable_links",
        "care_variables_seed",
        "care_observations",
        "care_observation_supersessions",
        "care_observation_series",
    } <= tables(scratch_dsn)
    assert {
        "supply_items",
        "supply_item_changes",
        "supply_uses",
        "supply_events",
        "supply_use_series",
    } <= tables(scratch_dsn)
    assert migrate(scratch_dsn) == []  # segunda execução não faz nada


def test_aplica_so_as_pendentes_na_ordem_do_nome(scratch_dsn, migrations):
    assert migrate(scratch_dsn, migrations) == [
        "0001_access",
        "0002_residents",
        "0003_care",
        "0004_care_assignments",
        "0005_care_tasks",
        "0006_care_task_notes",
        "0007_care_variables",
        "0008_medication",
        "0009_supplies",
    ]
    (migrations / "0003_c.sql").write_text("CREATE TABLE tres (id int);", "utf-8")
    (migrations / "0002_b.sql").write_text("CREATE TABLE dois (id int);", "utf-8")
    assert migrate(scratch_dsn, migrations) == ["0002_b", "0003_c"]
    assert {"dois", "tres"} <= tables(scratch_dsn)


def test_checksum_divergente_e_recusado(scratch_dsn, migrations):
    migrate(scratch_dsn, migrations)
    sql = migrations / "0001_access.sql"
    sql.write_text(sql.read_text("utf-8") + "\n-- editada depois de aplicada\n", "utf-8")
    with pytest.raises(MigrationError, match="checksum divergente"):
        migrate(scratch_dsn, migrations)


def test_fins_de_linha_nao_mudam_o_checksum(migrations, tmp_path):
    crlf = tmp_path / "crlf"
    crlf.mkdir()
    for path in migrations.glob("*.sql"):
        (crlf / path.name).write_bytes(
            path.read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
        )
    assert [m.checksum for m in discover(crlf)] == [m.checksum for m in discover(migrations)]


def test_falha_no_arquivo_desfaz_tudo_dele(scratch_dsn, migrations):
    migrate(scratch_dsn, migrations)
    (migrations / "0002_quebrada.sql").write_text(
        "CREATE TABLE sera_desfeita (id int); SELECT 1/0;", "utf-8"
    )
    with pytest.raises(psycopg.errors.DivisionByZero):
        migrate(scratch_dsn, migrations)
    assert "sera_desfeita" not in tables(scratch_dsn)
    with psycopg.connect(scratch_dsn) as conn:
        versions = {r[0] for r in conn.execute("SELECT version FROM schema_migrations").fetchall()}
    assert versions == {
        "0001_access",
        "0002_residents",
        "0003_care",
        "0004_care_assignments",
        "0005_care_tasks",
        "0006_care_task_notes",
        "0007_care_variables",
        "0008_medication",
        "0009_supplies",
    }


def test_nome_de_arquivo_fora_do_padrao_e_recusado(tmp_path):
    (tmp_path / "x.sql").write_text("SELECT 1;", "utf-8")
    with pytest.raises(MigrationError, match="nome de migração inválido"):
        discover(tmp_path)


def test_duas_execucoes_simultaneas_aplicam_uma_vez(scratch_dsn, migrations):
    (migrations / "0002_lenta.sql").write_text(
        "SELECT pg_sleep(0.6); CREATE TABLE corrida (id int);", "utf-8"
    )
    migrate(scratch_dsn, migrations)  # 0001 já aplicada; só a lenta concorre
    with psycopg.connect(scratch_dsn, autocommit=True) as conn:
        conn.execute("DELETE FROM schema_migrations WHERE version = '0002_lenta'")
        conn.execute("DROP TABLE IF EXISTS corrida")
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: migrate(scratch_dsn, migrations), range(2)))
    assert sorted(results, key=len) == [[], ["0002_lenta"]]
    with psycopg.connect(scratch_dsn) as conn:
        count = conn.execute(
            "SELECT count(*) FROM schema_migrations WHERE version = '0002_lenta'"
        ).fetchone()
    assert count == (1,)


def test_esquema_desatualizado_recusa_a_partida(scratch_dsn):
    settings = AccessSettings(allowed_origins=("http://127.0.0.1:8000",))
    runtime = build_runtime(settings, {"DATABASE_URL": scratch_dsn})

    async def start() -> None:
        await runtime.start()

    with pytest.raises(RuntimeError, match="access-schema-outdated"):
        asyncio.run(start(), loop_factory=asyncio.SelectorEventLoop)


def test_esquema_em_dia_deixa_o_acesso_disponivel(scratch_dsn):
    migrate(scratch_dsn)
    settings = AccessSettings(allowed_origins=("http://127.0.0.1:8000",))
    runtime = build_runtime(settings, {"DATABASE_URL": scratch_dsn})

    async def scenario() -> None:
        await runtime.start()
        try:
            assert await runtime.service() is not None
        finally:
            await runtime.close()

    asyncio.run(scenario(), loop_factory=asyncio.SelectorEventLoop)
    assert latest_version() == "0009_supplies"


def test_0002_residentes_padrao_de_visibilidade_e_historico_so_de_anexar(scratch_dsn):
    migrate(scratch_dsn)
    with psycopg.connect(scratch_dsn, autocommit=True) as conn:
        hidden = conn.execute(
            "SELECT role, count(*) FROM resident_visibility GROUP BY role ORDER BY role"
        ).fetchall()
        assert hidden == [("cuidador", 7), ("enfermeiro", 7)]
        actor = conn.execute(
            "INSERT INTO access_accounts (username, full_name, role, password_hash, created_at)"
            " VALUES ('ator.x', 'Ator X', 'gestor', 'x', now()) RETURNING id"
        ).fetchone()[0]
        conn.execute(
            "INSERT INTO resident_history (at, type, actor_id, actor_name, resident_id)"
            " VALUES (now(), 'visibility_changed', %s, 'Ator X', NULL)",
            (actor,),
        )
        for statement in (
            "UPDATE resident_history SET actor_name = 'y'",
            "DELETE FROM resident_history",
        ):
            with pytest.raises(psycopg.errors.RaiseException, match="append-only"):
                conn.execute(statement)


def test_0003_care_versoes_e_eventos_so_de_anexar(scratch_dsn):
    migrate(scratch_dsn)
    with psycopg.connect(scratch_dsn, autocommit=True) as conn:
        template = uuid.uuid4()
        conn.execute(
            "INSERT INTO care_templates (id, version, definition, name_key, created_at,"
            " updated_at, updated_by_name) VALUES (%s, 1, '{}', 'curativo', now(), now(), 'X')",
            (template,),
        )
        conn.execute(
            "INSERT INTO care_template_versions (template_id, number, definition, at, actor_name)"
            " VALUES (%s, 1, '{}', now(), 'X')",
            (template,),
        )
        conn.execute(
            "INSERT INTO care_events (at, type, actor_name, template_id, template_name, version)"
            " VALUES (now(), 'template_created', 'Sistema', %s, 'Curativo', 1)",
            (template,),
        )
        for statement in (
            "UPDATE care_template_versions SET actor_name = 'y'",
            "DELETE FROM care_template_versions",
            "UPDATE care_events SET actor_name = 'y'",
            "DELETE FROM care_events",
        ):
            with pytest.raises(psycopg.errors.RaiseException, match="append-only"):
                conn.execute(statement)
        # O nome excluído (lógico) fica livre; o vivo continua único.
        with pytest.raises(psycopg.errors.UniqueViolation):
            conn.execute(
                "INSERT INTO care_templates (id, version, definition, name_key, created_at,"
                " updated_at, updated_by_name) VALUES (%s, 1, '{}', 'curativo', now(), now(), 'X')",
                (uuid.uuid4(),),
            )
        conn.execute("UPDATE care_templates SET deleted_at = now() WHERE id = %s", (template,))
        conn.execute(
            "INSERT INTO care_templates (id, version, definition, name_key, created_at,"
            " updated_at, updated_by_name) VALUES (%s, 1, '{}', 'curativo', now(), now(), 'X')",
            (uuid.uuid4(),),
        )


def test_0004_associacao_par_unico_e_eventos_de_associacao(scratch_dsn):
    migrate(scratch_dsn)
    with psycopg.connect(scratch_dsn, autocommit=True) as conn:
        template, resident = uuid.uuid4(), uuid.uuid4()
        conn.execute(
            "INSERT INTO care_templates (id, version, definition, name_key, created_at,"
            " updated_at, updated_by_name) VALUES (%s, 1, '{}', 'glicemia', now(), now(), 'X')",
            (template,),
        )
        conn.execute(
            "INSERT INTO residents (id, version, data, created_at, created_by_name, updated_at,"
            " updated_by_name) VALUES (%s, 1, '{\"name\": \"Maria\"}', now(), 'X', now(), 'X')",
            (resident,),
        )
        insert = (
            "INSERT INTO care_assignments (id, resident_id, template_id, template_version,"
            " starts_on, schedules, version, created_at, updated_at, updated_by_name)"
            " VALUES (%s, %s, %s, 1, '2026-12-07', %s, 1, now(), now(), 'X')"
        )
        daily = '[{"kind": "daily", "times": ["07:00"]}]'
        first = uuid.uuid4()
        conn.execute(insert, (first, resident, template, daily))
        # Um cuidado por residente entre os não excluídos (FR-006).
        with pytest.raises(psycopg.errors.UniqueViolation):
            conn.execute(insert, (uuid.uuid4(), resident, template, daily))
        # Sem agendamento não grava.
        with pytest.raises(psycopg.errors.CheckViolation):
            conn.execute("UPDATE care_assignments SET schedules = '[]' WHERE id = %s", (first,))
        # Evento de associação exige residente e associação; o do catálogo, nenhum dos dois.
        event = (
            "INSERT INTO care_events (at, type, actor_name, template_id, template_name, version,"
            " resident_id, assignment_id) VALUES (now(), %s, 'X', %s, 'Glicemia', 1, %s, %s)"
        )
        conn.execute(event, ("assignment_created", template, resident, first))
        for bad in (
            ("assignment_paused", template, None, None),
            ("template_updated", template, resident, first),
        ):
            with pytest.raises(psycopg.errors.CheckViolation):
                conn.execute(event, bad)
        with pytest.raises(psycopg.errors.RaiseException, match="append-only"):
            conn.execute("DELETE FROM care_events")
        # A exclusão lógica libera o par.
        conn.execute("UPDATE care_assignments SET deleted_at = now() WHERE id = %s", (first,))
        conn.execute(insert, (uuid.uuid4(), resident, template, daily))


def test_0008_medicacao_tipos_de_evento_dose_unica_e_registros_so_de_anexar(scratch_dsn):
    """017 (T013): os CHECKs de `care_events` aceitam todos os `CareEventType`; uma dose por
    horário; `med_administrations` e `med_changes` recusam UPDATE e DELETE."""
    from typing import get_args

    from app.care.models import CareEventType

    migrate(scratch_dsn)
    with psycopg.connect(scratch_dsn, autocommit=True) as conn:
        (check,) = conn.execute(
            "SELECT pg_get_constraintdef(oid) FROM pg_constraint"
            " WHERE conname = 'care_events_type_check'"
        ).fetchone()
        assert all(f"'{name}'" in check for name in get_args(CareEventType))
        actor = conn.execute(
            "INSERT INTO access_accounts (username, full_name, role, password_hash, created_at)"
            " VALUES ('enf.x', 'Enf X', 'enfermeiro', 'x', now()) RETURNING id"
        ).fetchone()[0]
        resident, med = uuid.uuid4(), uuid.uuid4()
        conn.execute(
            "INSERT INTO residents (id, version, data, created_at, created_by_name, updated_at,"
            " updated_by_name) VALUES (%s, 1, '{\"name\": \"Rui\"}', now(), 'X', now(), 'X')",
            (resident,),
        )
        conn.execute(
            "INSERT INTO med_requests (id, resident_id, name, strength, form, route, dose, kind,"
            " schedule, in_routine, starts_on, version, created_at, created_by_name, updated_at,"
            " updated_by_name) VALUES (%s, %s, 'Losartana', '50 mg', 'comprimido', 'oral',"
            ' \'1 comprimido\', \'scheduled\', \'{"kind": "daily", "times": ["08:00"]}\','
            " true, '2026-12-07', 1, now(), 'X', now(), 'X')",
            (med, resident),
        )
        dose = (
            'INSERT INTO care_tasks (id, kind, resident_id, template_version, day, "time",'
            " scheduled_at, status, version, created_at, updated_at, medication_id)"
            " VALUES (%s, 'medication', %s, 0, '2026-12-07', '08:00', now(), 'pending', 1,"
            " now(), now(), %s)"
        )
        task = uuid.uuid4()
        conn.execute(dose, (task, resident, med))
        with pytest.raises(psycopg.errors.UniqueViolation):
            conn.execute(dose, (uuid.uuid4(), resident, med))
        # Uma dose sem medicamento, ou com associação, não grava.
        with pytest.raises(psycopg.errors.CheckViolation):
            conn.execute(
                dose.replace("'08:00'", "'09:00'").replace(", %s)", ", NULL)"),
                (uuid.uuid4(), resident),
            )
        conn.execute(
            "INSERT INTO med_administrations (id, medication_id, resident_id, task_id,"
            " scheduled_at, given_at, outcome, actor_id, actor_name, recorded_at, med_name,"
            " med_strength, med_form, med_route, med_dose) VALUES (%s, %s, %s, %s, now(), now(),"
            " 'given', %s, 'Enf X', now(), 'Losartana', '50 mg', 'comprimido', 'oral', '1')",
            (uuid.uuid4(), med, resident, task, actor),
        )
        # "Não" sem observação é recusado pelo banco também.
        with pytest.raises(psycopg.errors.CheckViolation):
            conn.execute(
                "INSERT INTO med_administrations (id, medication_id, resident_id, task_id,"
                " scheduled_at, given_at, outcome, actor_id, actor_name, recorded_at, med_name,"
                " med_strength, med_form, med_route, med_dose) VALUES (%s, %s, %s, %s, now(),"
                " now(), 'not_given', %s, 'Enf X', now(), 'L', '5', 'comprimido', 'oral', '1')",
                (uuid.uuid4(), med, resident, task, actor),
            )
        conn.execute(
            'INSERT INTO med_changes (medication_id, at, actor_name, "before", "after")'
            " VALUES (%s, now(), 'Enf X', '{}', '{}')",
            (med,),
        )
        # Evento de medicamento exige residente e medicamento; o de dose registrada, a tarefa.
        event = (
            "INSERT INTO care_events (at, type, actor_name, template_name, resident_id,"
            " medication_id, task_id) VALUES (now(), %s, 'Enf X', 'Losartana 50 mg', %s, %s, %s)"
        )
        conn.execute(event, ("medication_created", resident, med, None))
        conn.execute(event, ("dose_recorded", resident, med, task))
        conn.execute(event, ("task_started", resident, med, task))
        for bad in (
            ("medication_created", resident, None, None),
            ("dose_recorded", resident, med, None),
            ("prn_recorded", resident, med, task),
            ("task_completed", resident, med, task),
        ):
            with pytest.raises(psycopg.errors.CheckViolation):
                conn.execute(event, bad)
        for statement in (
            "UPDATE med_administrations SET note = 'y'",
            "DELETE FROM med_administrations",
            "UPDATE med_changes SET actor_name = 'y'",
            "DELETE FROM med_changes",
        ):
            with pytest.raises(psycopg.errors.RaiseException, match="append-only"):
                conn.execute(statement)
        (series,) = conn.execute("SELECT count(*) FROM med_administration_series").fetchone()
        assert series == 1
