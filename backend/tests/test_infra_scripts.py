"""Scripts de infraestrutura (021): sem `-Execute`, nada fala com a nuvem.

Um `gcloud` falso entra na frente no PATH, registra a chamada e falha. A API REST também não
responde: o proxy HTTP aponta para uma porta fechada.
"""

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
PWSH = shutil.which("pwsh")
PROVISION = "scripts/deploy/provision.ps1"
EMAIL = "aviso@exemplo.test"
needs_pwsh = pytest.mark.skipif(PWSH is None, reason="pwsh não encontrado: dry-run ignorado")


def dry_run(tmp_path: Path, script: str, *args: str) -> tuple[int, str, str]:
    fake = tmp_path / "bin"
    fake.mkdir(exist_ok=True)
    calls = tmp_path / "calls.log"
    calls.write_text("", encoding="utf-8")
    if os.name == "nt":
        (fake / "gcloud.cmd").write_text('@echo gcloud %*>>"%CALLS_LOG%"\n@exit /b 1\n')
    else:
        stub = fake / "gcloud"
        stub.write_text('#!/bin/sh\necho "gcloud $*" >> "$CALLS_LOG"\nexit 1\n')
        stub.chmod(0o755)
    env = {
        **os.environ,
        "PATH": f"{fake}{os.pathsep}{os.environ['PATH']}",
        "CALLS_LOG": str(calls),
        "HTTPS_PROXY": "http://127.0.0.1:9",
        "NO_COLOR": "1",
    }
    command = f"[Console]::OutputEncoding = [Text.Encoding]::UTF8; & './{script}' {' '.join(args)}"
    result = subprocess.run(
        [PWSH, "-NoProfile", "-NonInteractive", "-Command", command],
        cwd=ROOT,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=90,
    )
    return result.returncode, result.stdout + result.stderr, calls.read_text(encoding="utf-8")


@needs_pwsh
@pytest.mark.parametrize(
    ("script", "args", "expected"),
    [
        (PROVISION, ["-Step", "sql-retention"], "--retained-backups-count=30"),
        (PROVISION, ["-Step", "backup"], "neonurhome-backup-check"),
        (PROVISION, ["-Step", "monitoring", "-AlertEmail", EMAIL], "sistema fora do ar"),
        (PROVISION, ["-Step", "budget", "-BudgetAmount", "220BRL"], "avisos em 50%, 80% e 100%"),
        ("infra/restore-drill.ps1", [], "DRY-RUN (preview)"),
        ("infra/load-test.ps1", [], "neonurhome-db-capacity-"),
        (
            "infra/db.ps1",
            ["-Environment", "production", "-Migrate", "-AllowProduction"],
            "DRY-RUN (production)",
        ),
        (
            "infra/db.ps1",
            ["-Environment", "production", "-AllowProduction", "-ResetPassword", "alguem"],
            "redefinir a senha de alguem",
        ),
        (
            "infra/restore-drill.ps1",
            ["-Environment", "production", "-AllowProduction"],
            "app-casa-repouso-arquivos-copia/drills/",
        ),
    ],
)
def test_sem_execute_nada_chama_a_nuvem(tmp_path, script, args, expected):
    code, output, calls = dry_run(tmp_path, script, *args)
    assert code == 0, output
    assert calls == ""
    assert expected in output
    assert EMAIL not in output


@needs_pwsh
@pytest.mark.parametrize(
    ("script", "args", "message"),
    [
        ("infra/restore-drill.ps1", ["-Environment", "production"], "-AllowProduction"),
        (PROVISION, ["-Step", "monitoring"], "-AlertEmail"),
        (PROVISION, ["-Step", "budget"], "-BudgetAmount"),
        (PROVISION, ["-Step", "backup", "-BackupDigest", "latest"], "BackupDigest"),
    ],
)
def test_recusa_antes_de_chamar_a_nuvem(tmp_path, script, args, message):
    code, output, calls = dry_run(tmp_path, script, *args)
    assert code != 0
    assert message in output
    assert calls == ""


@needs_pwsh
def test_fr004_cofres_privados_no_brasil_e_fora_do_alcance_do_app(tmp_path):
    _, output, _ = dry_run(tmp_path, PROVISION, "-Step", "backup")
    lines = [line for line in output.splitlines() if line.startswith("[dry-run]")]
    assert not [line for line in lines if "run-prod@" in line or "run-preview@" in line]

    vaults = [line for line in lines if "buckets create" in line]
    assert len(vaults) == 2
    for line in vaults:
        assert "-copia" in line
        for flag in (
            "--location=southamerica-east1",
            "--retention-period=30d",
            "--soft-delete-duration=0",
            "--public-access-prevention",
            "--uniform-bucket-level-access",
        ):
            assert flag in line

    # Cada identidade só alcança o próprio ambiente (ADR-011 §3).
    for line in (line for line in lines if "buckets add-iam-policy-binding" in line):
        assert ("arquivos-teste" in line) == ("run-backup-preview@" in line)
        # Na origem, só leitura.
        assert ("objectUser" in line) == ("-copia" in line)


@needs_pwsh
def test_jobs_e_horarios(tmp_path):
    _, output, _ = dry_run(tmp_path, PROVISION, "-Step", "backup")
    lines = output.splitlines()
    jobs = [line for line in lines if "run jobs deploy" in line]
    assert [re.search(r"deploy (\S+)", line).group(1) for line in jobs] == [
        "neonurhome-backup",
        "neonurhome-backup-preview",
        "neonurhome-backup-check",
    ]
    assert all("PYTHONPATH=/app/backend" in line for line in jobs)
    schedules = [line for line in lines if "scheduler jobs create" in line]
    assert all("--time-zone=America/Sao_Paulo" in line for line in schedules)
    assert [re.search(r"--schedule=([\d, *]+)", line).group(1).strip() for line in schedules] == [
        "0 3 * * *",
        "0 3 * * *",
        "0 5,17 * * *",
    ]
    assert "app:prod-backup" in output  # sem a tag, a limpeza de imagens apagaria a do job


@needs_pwsh
def test_fr006_avisos_no_formato_da_api(tmp_path):
    _, output, _ = dry_run(tmp_path, PROVISION, "-Step", "monitoring", "-AlertEmail", EMAIL)
    policies = [json.loads(text) for text in re.findall(r"^\{.*?^\}", output, re.M | re.S)]
    assert len(policies) == 3
    failed, silent, down = policies
    # Aviso por registro: a condição é única e o limite de frequência, obrigatório.
    (condition,) = failed["conditions"]
    assert "severity>=ERROR" in condition["conditionMatchedLog"]["filter"]
    assert failed["alertStrategy"]["notificationRateLimit"]["period"] == "3600s"
    absent, zero = silent["conditions"]
    assert absent["conditionAbsent"]["duration"] == "50400s"  # 14 h; o máximo é 23h30
    assert zero["conditionThreshold"]["comparison"] == "COMPARISON_LT"
    assert "uptime_check/check_passed" in down["conditions"][0]["conditionThreshold"]["filter"]
    for policy in policies:
        assert policy["enabled"] is True and len(policy["notificationChannels"]) == 1


def text_of(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def test_nenhum_e_mail_pessoal_nos_scripts():
    allowed = re.compile(
        r"@(app-casa-repouso|\$Project|\$\{GCP_PROJECT\})\.iam|^casaderepousobelotti@"
    )
    found = []
    for folder in ("infra", "scripts", ".github"):
        for path in (ROOT / folder).rglob("*"):
            if path.suffix not in {".ps1", ".sh", ".py", ".yml", ".md", ".json"}:
                continue
            for text in re.findall(r"[\w.+-]+@(?:[\w$\{\}-]+\.)+[a-z]{2,}", text_of(path)):
                if not allowed.search(text) and not text.endswith((".test", ".example")):
                    found.append(f"{path.relative_to(ROOT)}: {text}")
    assert found == []
