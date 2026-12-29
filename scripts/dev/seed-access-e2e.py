"""Prepara o banco do E2E de acesso (feature 004): cria, migra, limpa e semeia contas FICTÍCIAS.

Uso: python scripts/dev/seed-access-e2e.py [--url postgresql://...]
Sem --url usa E2E_DATABASE_URL e, na falta, o banco local `neonur_e2e` do docker-compose.dev.yml.

RECUSA qualquer servidor que não seja local (127.0.0.1, localhost ou ::1): apaga todas as
contas do banco informado. Nunca aponte para um banco com dados reais.
"""

import argparse
import asyncio
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

import psycopg
from app.access.passwords import hash_password
from app.db.migrate import migrate
from app.residents.catalog import DEFAULT_HIDDEN
from psycopg.conninfo import conninfo_to_dict, make_conninfo

DEFAULT_URL = "postgresql://neonur:neonur@127.0.0.1:55432/neonur_e2e"
LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}
LOG_N = 4  # o servidor do E2E usa o mesmo custo baixo (ACCESS_PASSWORD_LOG_N=4)

# usuário, nome, perfil, senha, troca pendente, ativa
ACCOUNTS = [
    ("gestor.e2e", "Gestor de Teste", "gestor", "Gestor-E2E-1", False, True),
    ("enfermeira.e2e", "Ana Enfermeira", "enfermeiro", "Temp-E2E-1", True, True),
    ("cuidador.e2e", "Caio Cuidador", "cuidador", "Cuidador-E2E-1", False, True),
    # 012: segunda pessoa para a reserva em dois contextos
    ("cuidadora2.e2e", "Bia Cuidadora", "cuidador", "Cuidadora2-E2E-1", False, True),
    ("inativa.e2e", "Conta Inativa", "cuidador", "Inativa-E2E-1", False, False),
]


async def seed_care_catalog(url: str) -> None:
    """Modelos prontos e variáveis (015), pelo mesmo caminho do app. O servidor que já está no ar
    não semeia de novo."""
    from app.access import utc_now
    from app.access.postgres import open_pool
    from app.care.postgres import PostgresCareStore
    from app.care.service import CareService
    from app.care.variable_postgres import PostgresVariableStore

    pool = open_pool(url, max_size=2)
    await pool.open(wait=True)
    try:
        variables = PostgresVariableStore(pool)
        await CareService(
            PostgresCareStore(pool), clock=utc_now, variables=variables
        ).ready()
    finally:
        await pool.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--url", default=os.environ.get("E2E_DATABASE_URL", DEFAULT_URL)
    )
    url = parser.parse_args().url
    info = conninfo_to_dict(url)
    host = (info.get("host") or "").strip()
    if host not in LOCAL_HOSTS:
        print(
            "Recusado: o banco do E2E precisa ser local (127.0.0.1, localhost ou ::1)."
        )
        return 2
    name = info.get("dbname") or ""
    if not name.replace("_", "").isalnum():
        print("Recusado: nome de banco inesperado.")
        return 2
    admin = make_conninfo(url, dbname="postgres")
    with psycopg.connect(admin, autocommit=True) as conn:
        exists = conn.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (name,)
        ).fetchone()
        if not exists:
            conn.execute(f'CREATE DATABASE "{name}"')
    migrate(url)
    now = datetime.now(UTC)
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute(
            "TRUNCATE report_events, resident_history, resident_files, residents, access_audit,"
            " access_sessions, access_accounts,"
            # 020: avaliações de enfermagem, registro profissional e plantões
            " nursing_assessment_measures, nursing_assessment_versions, nursing_assessments,"
            " access_registrations, care_shift_configs RESTART IDENTITY CASCADE"
        )
        # 020: o prontuário recomeça em 1 a cada execução do E2E.
        conn.execute("UPDATE resident_record_counter SET last = 0")
        # 010: o catálogo volta ao vazio; os 10 modelos prontos nascem de novo no primeiro acesso.
        # 011: as associações a residentes também. 012: as tarefas, os dias gerados, as correções,
        # as pausas gerais e os dias não gerados da Rotina.
        conn.execute(
            # 018: os materiais (eventos, usos, histórico de preços e cadastro)
            "TRUNCATE supply_events, supply_uses, supply_item_changes, supply_items,"
            # 017: a medicação (registros, mudanças, receitas e medicamentos)
            " med_administrations, med_changes, med_requests, med_prescriptions,"
            " med_prescription_files,"
            " care_task_notes, care_task_corrections, care_tasks, care_task_days,"
            " care_routine_pauses,"
            " care_routine_not_generated, care_assignments, care_events, care_template_versions,"
            " care_templates, care_catalog_seed,"
            # 015: o CASCADE a partir dos modelos não alcança estas duas
            " care_variables, care_variables_seed RESTART IDENTITY CASCADE"
        )
        # 006: visibilidade volta ao padrão (FR-027) a cada execução do E2E.
        conn.execute("DELETE FROM resident_visibility")
        conn.execute(
            "INSERT INTO resident_visibility (role, item)"
            " SELECT r, i FROM unnest(%s::text[]) r, unnest(%s::text[]) i",
            (["enfermeiro", "cuidador"], sorted(DEFAULT_HIDDEN)),
        )
        for username, full_name, role, password, must_change, active in ACCOUNTS:
            conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " must_change_password, active, created_at) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                (
                    username,
                    full_name,
                    role,
                    hash_password(password, log_n=LOG_N),
                    must_change,
                    active,
                    now,
                ),
            )
    # O psycopg assíncrono não roda no loop padrão do Windows (ver app/loop.py).
    asyncio.run(seed_care_catalog(url), loop_factory=asyncio.SelectorEventLoop)
    print(f"E2E de acesso pronto em {host}/{name}: {len(ACCOUNTS)} contas fictícias.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
