"""Semeia um ano de uso FICTÍCIO para o teste de capacidade (021, FR-015).

    DATABASE_URL=… CAPACITY_PASSWORD=… python scripts/dev/capacity_seed.py [--days 365]

30 residentes, 10 contas e, por residente e dia, 10 cuidados, 6 doses e 2 usos de material. O
primeiro dia nasce pela API do próprio sistema (os dados têm sempre o formato do esquema atual); os
demais são cópias dele, feitas dentro do banco. Ontem e hoje ficam para o sistema gerar.

APAGA o banco informado. Só grava se `current_database()` for `neonur_capacity`.
"""

import argparse
import asyncio
import os
import sys
import tempfile
import time
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

import psycopg

DATABASE = "neonur_capacity"
HOUSE = ZoneInfo("America/Sao_Paulo")
ORIGIN = "https://capacidade.test"
# Nomes inventados: o cadastro não aceita número no nome. 6 x 5 = 30 residentes.
NAMES = [
    f"{first} {last} Fictício"
    for first in ("Alda", "Bento", "Célia", "Dario", "Elza", "Fausto")
    for last in ("Prado", "Moura", "Teles", "Rocha", "Viana")
]
ACCOUNTS = [
    (f"capacidade.{n:02}", role)
    for n, role in enumerate(
        ["gestor"] + ["enfermeiro"] * 3 + ["cuidador"] * 6, start=1
    )
]
CARES = {
    "Sinais vitais": ["08:00", "20:00"],
    "Mobilidade e auxílio": ["09:00"],
    "Higiene, pele e unhas": ["10:00"],
    "Eliminações": ["06:00", "12:00", "18:00", "23:00"],
}
EXTRA_TIMES = ["07:00", "15:00"]  # o primeiro dos demais modelos prontos
MEDICATIONS = [
    ("Losartana potássica", ["08:00", "20:00"]),
    ("Metformina", ["07:00", "19:00"]),
    ("Sinvastatina", ["21:00"]),
    ("Omeprazol", ["06:30"]),
]
KEEP = {"schema_migrations", "resident_record_counter", "resident_visibility"}


class WrongDatabase(Exception):
    pass


def guard(conn: psycopg.Connection) -> None:
    """A única porta para a gravação: o nome do banco, perguntado ao próprio banco."""
    name = conn.execute("SELECT current_database()").fetchone()[0]
    if name != DATABASE:
        raise WrongDatabase(f"recusado: o banco precisa se chamar {DATABASE}")


def sample_value(field: dict) -> object:
    kind = field["type"]
    if kind in ("integer", "decimal"):
        low, high = field.get("min"), field.get("max")
        if low is None or high is None:
            return 2
        return int((float(low) + float(high)) / 2)
    if kind == "single":
        return field["options"][0]
    if kind == "multiple":
        return field["options"][:1]
    return {"yesno": False, "time": "08:00"}.get(kind, "Registro fictício do teste")


def clean(conn: psycopg.Connection) -> None:
    rows = conn.execute(
        "SELECT table_name FROM information_schema.tables"
        " WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
    )
    names = ", ".join(name for (name,) in rows if name not in KEEP)
    conn.execute(f"TRUNCATE {names} RESTART IDENTITY CASCADE")
    conn.execute("UPDATE resident_record_counter SET last = 0")


def copy_rows(
    conn: psycopg.Connection,
    table: str,
    alias: str,
    source: str,
    changes: dict[str, str],
) -> int:
    """`INSERT … SELECT` com todas as colunas da linha modelo, menos as de `changes`."""
    columns = [
        name
        for (name,) in conn.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public'"
            " AND table_name = %s AND is_identity = 'NO' AND is_generated = 'NEVER'"
            " ORDER BY ordinal_position",
            (table,),
        )
    ]
    unknown = set(changes) - set(columns)
    if unknown:
        raise RuntimeError(f"{table}: coluna desconhecida {sorted(unknown)}")
    quoted = ", ".join(f'"{c}"' for c in columns)
    chosen = ", ".join(changes.get(c, f'{alias}."{c}"') for c in columns)
    return conn.execute(
        f"INSERT INTO {table} ({quoted}) SELECT {chosen} FROM {source}"
    ).rowcount


def first_day(url: str, password: str, start: datetime) -> None:
    """Cadastra tudo e registra o primeiro dia de um residente, pela API."""
    os.environ["DATABASE_URL"] = url
    from app.access import AccessSettings
    from app.main import create_app
    from fastapi.testclient import TestClient

    now = [start]
    access = AccessSettings(
        clock=lambda: now[0], cookie_secure=False, allowed_origins=(ORIGIN,)
    )

    with tempfile.TemporaryDirectory() as folder:
        os.environ.update(
            FILES_STORAGE="local", FILES_LOCAL_DIR=str(Path(folder) / "files")
        )
        static = Path(folder) / "dist"
        static.mkdir()
        app = create_app(stage="preview", static_dir=static, access=access)
        loop = {"loop_factory": asyncio.SelectorEventLoop}
        with TestClient(
            app, headers={"Origin": ORIGIN}, backend_options=loop
        ) as client:

            def call(method: str, path: str, status: int = 200, **body: object) -> dict:
                payload = (
                    {"requestId": str(uuid.uuid4()), **body}
                    if method == "POST"
                    else None
                )
                answer = client.request(method, path, json=payload)
                if answer.status_code != status:
                    raise RuntimeError(
                        f"{method} {path}: {answer.status_code} {answer.text[:200]}"
                    )
                return answer.json()

            def enter() -> None:
                client.cookies.clear()
                login = {"username": ACCOUNTS[0][0], "password": password}
                if client.post("/api/access/login", json=login).status_code != 200:
                    raise RuntimeError("a conta fictícia não entrou")

            enter()
            templates = {
                t["name"]: t["id"]
                for t in call("GET", "/api/care/templates")["templates"]
            }
            other = next(name for name in sorted(templates) if name not in CARES)
            plan = {**CARES, other: EXTRA_TIMES}
            item = call(
                "POST",
                "/api/supplies/items",
                201,
                name="Fralda M",
                category="Fraldas",
                unit="unidade",
                priceCents=240,
            )["item"]
            people = []
            for number, full_name in enumerate(NAMES, start=1):
                data = {"name": full_name, "room": f"{number:02}"}
                person = call("POST", "/api/residents", 201, data=data)["resident"][
                    "id"
                ]
                people.append(person)
                for name, times in plan.items():
                    call(
                        "POST",
                        f"/api/care/residents/{person}/assignments",
                        201,
                        templateId=templates[name],
                        schedules=[{"kind": "daily", "times": times}],
                    )
                for name, times in MEDICATIONS:
                    call(
                        "POST",
                        f"/api/medication/residents/{person}/medications",
                        201,
                        name=name,
                        strength="50 mg",
                        form="comprimido",
                        route="oral",
                        dose="1 comprimido",
                        kind="scheduled",
                        schedule={"kind": "daily", "times": times},
                    )
            now[0] = start + timedelta(hours=23)  # fim do mesmo dia: tudo já venceu
            enter()
            for row in call("GET", "/api/care/routine")["tasks"]:
                if row["resident"]["id"] != people[0]:
                    continue
                if row["kind"] == "medication":
                    call(
                        "POST",
                        f"/api/medication/doses/{row['id']}/record",
                        administered=True,
                    )
                    continue
                fields = call("GET", f"/api/care/tasks/{row['id']}")["task"]["fields"]
                values = {f["key"]: sample_value(f) for f in fields}
                call("POST", f"/api/care/tasks/{row['id']}/complete", values=values)
            for _ in range(2):
                call(
                    "POST",
                    f"/api/supplies/residents/{people[0]}/uses",
                    201,
                    itemId=item["id"],
                )


def multiply(conn: psycopg.Connection, day: object, days: int) -> dict[str, int]:
    """Repete o primeiro dia, para todos os residentes, pelos `days` dias seguintes."""
    # A linha modelo de cada cuidado e de cada medicamento: o registro do primeiro residente.
    conn.execute(
        "CREATE TEMP TABLE model AS SELECT t.*, m.name AS med FROM care_tasks t"
        " LEFT JOIN med_requests m ON m.id = t.medication_id"
        " WHERE t.day = %s AND t.status = 'completed'",
        (day,),
    )
    conn.execute(
        "CREATE TEMP TABLE slot AS SELECT gen_random_uuid() AS new_id, n, s.id AS model_id,"
        " t.id AS base_id, t.resident_id, t.assignment_id, t.medication_id, t.day + n AS day,"
        " t.scheduled_at + n * interval '1 day' AS scheduled_at,"
        " t.scheduled_at + n * interval '1 day' + interval '10 minutes' AS done_at"
        " FROM care_tasks t LEFT JOIN med_requests m ON m.id = t.medication_id"
        ' JOIN model s ON s."time" = t."time" AND s.kind = t.kind'
        "  AND s.template_id IS NOT DISTINCT FROM t.template_id AND s.med IS NOT DISTINCT FROM m.name"
        " CROSS JOIN generate_series(1, %s) n WHERE t.day = %s",
        (days, day),
    )
    conn.execute("CREATE INDEX ON slot (model_id)")
    conn.execute("ANALYZE slot")
    moved = {
        "resident_id": "x.resident_id",
        "medication_id": "x.medication_id",
        "assignment_id": "x.assignment_id",
    }
    counts = {
        "care_tasks": copy_rows(
            conn,
            "care_tasks",
            "s",
            "slot x JOIN care_tasks s ON s.id = x.model_id",
            moved
            | {
                "id": "x.new_id",
                "day": "x.day",
                "scheduled_at": "x.scheduled_at",
                "done_at": "x.done_at",
                "created_at": "x.scheduled_at - interval '6 hours'",
                "updated_at": "x.done_at",
            },
        ),
        "med_administrations": copy_rows(
            conn,
            "med_administrations",
            "s",
            "slot x JOIN med_administrations s ON s.task_id = x.model_id",
            {
                "id": "gen_random_uuid()",
                "resident_id": "x.resident_id",
                "medication_id": "x.medication_id",
                "task_id": "x.new_id",
                "scheduled_at": "x.scheduled_at",
                "given_at": "x.done_at",
                "recorded_at": "x.done_at",
                "request_id": "gen_random_uuid()",
            },
        ),
        "care_observations": copy_rows(
            conn,
            "care_observations",
            "s",
            "slot x JOIN care_observations s ON s.task_id = x.model_id",
            {
                "task_id": "x.new_id",
                "resident_id": "x.resident_id",
                "measured_at": "x.done_at",
                "recorded_at": "x.done_at",
            },
        ),
        "care_events": copy_rows(
            conn,
            "care_events",
            "s",
            "slot x JOIN care_events s ON s.task_id = x.model_id",
            moved
            | {
                "task_id": "x.new_id",
                "at": "x.done_at",
                "request_id": "gen_random_uuid()",
            },
        ),
        "supply_uses": copy_rows(
            conn,
            "supply_uses",
            "s",
            "supply_uses s CROSS JOIN residents r CROSS JOIN"
            f" generate_series(1, {int(days)}) n",
            {
                "id": "gen_random_uuid()",
                "resident_id": "r.id",
                "used_at": "s.used_at + n * interval '1 day'",
                "recorded_at": "s.recorded_at + n * interval '1 day'",
                "request_id": "gen_random_uuid()",
            },
        ),
    }
    # Entradas e saídas do ano, só para o registro de acessos ter volume real.
    counts["access_audit"] = conn.execute(
        "INSERT INTO access_audit (at, type, actor_id, target_id)"
        " SELECT %s::date + n + h * interval '6 hours', k, a.id, a.id FROM access_accounts a"
        " CROSS JOIN generate_series(1, %s) n CROSS JOIN generate_series(1, 3) h"
        " CROSS JOIN unnest(ARRAY['login_success', 'logout']) k",
        (day, days),
    ).rowcount
    conn.execute(
        "INSERT INTO care_task_days (day, materialized_at)"
        " SELECT %s::date + n, now() FROM generate_series(1, %s) n ON CONFLICT DO NOTHING",
        (day, days),
    )
    conn.execute("DELETE FROM care_routine_not_generated")
    return counts


def seed(url: str, password: str, days: int) -> dict[str, int]:
    from app.access.passwords import hash_password
    from app.db.migrate import migrate

    with psycopg.connect(url, autocommit=True) as conn:
        guard(conn)
    migrate(url)
    now = datetime.now(UTC)
    today = now.astimezone(HOUSE).date()
    # O último dia copiado é anteontem: ontem e hoje o sistema gera ao abrir a Rotina.
    first = today - timedelta(days=days + 1)
    start = datetime(first.year, first.month, first.day, 0, 5, tzinfo=HOUSE).astimezone(
        UTC
    )
    with psycopg.connect(url, autocommit=True) as conn:
        guard(conn)
        clean(conn)
        hashed = hash_password(password)  # custo real: entrar faz parte do teste
        for username, role in ACCOUNTS:
            conn.execute(
                "INSERT INTO access_accounts (username, full_name, role, password_hash,"
                " must_change_password, created_at) VALUES (%s, %s, %s, %s, false, %s)",
                (username, f"Pessoa Fictícia {username[-2:]}", role, hashed, start),
            )
    first_day(url, password, start)
    with psycopg.connect(url, autocommit=True) as conn:
        guard(conn)
        counts = multiply(conn, first, days - 1)
        conn.execute("VACUUM ANALYZE")
        counts["max_connections"] = int(
            conn.execute("SHOW max_connections").fetchone()[0]
        )
        size = conn.execute("SELECT pg_database_size(current_database())").fetchone()[0]
        counts["databaseMB"] = size // 1_000_000
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Semente fictícia do teste de capacidade"
    )
    parser.add_argument("--days", type=int, default=365)
    args = parser.parse_args()
    url, password = (
        os.environ.get("DATABASE_URL", ""),
        os.environ.get("CAPACITY_PASSWORD", ""),
    )
    if not url or not password:
        print("Defina DATABASE_URL e CAPACITY_PASSWORD.", file=sys.stderr)
        return 2
    if args.days < 2:
        print("--days precisa ser 2 ou mais.", file=sys.stderr)
        return 2
    began = time.monotonic()
    try:
        counts = seed(url, password, args.days)
    except WrongDatabase as error:
        print(error, file=sys.stderr)
        return 2
    print(f"semente pronta em {time.monotonic() - began:.0f} s: {counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
