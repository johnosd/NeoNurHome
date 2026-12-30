"""release.sh recusa publicar com banco sem a instância mínima 1 (T038, FR-026, ADR-007/010).

Nada vai à nuvem: um `gcloud` e um `docker` falsos entram na frente no PATH, registram a
chamada e falham. As recusas acontecem ANTES de qualquer chamada; sem banco, o script segue
o caminho antigo (chama o gcloud) exatamente como antes.
"""

import io
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from pypdf import PdfReader

from app.release_gate import site_digest
from app.reports.pdf import render
from app.reports.runtime import _logo

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "deploy" / "release.sh"


def find_bash() -> str | None:
    """Um bash de verdade (Git Bash ou Linux); o `bash.exe` do WSL não vale para este teste."""
    candidates = [os.environ.get("BASH"), shutil.which("bash")]
    git = shutil.which("git")
    if git:
        candidates.append(str(Path(git).resolve().parents[1] / "usr" / "bin" / "bash.exe"))
        candidates.append(str(Path(git).resolve().parents[1] / "bin" / "bash.exe"))
    for candidate in candidates:
        if not candidate or not Path(candidate).exists():
            continue
        if "system32" in candidate.lower() or "windowsapps" in candidate.lower():
            continue
        probe = subprocess.run(
            [candidate, "-c", "echo $BASH_VERSION"], capture_output=True, text=True, timeout=30
        )
        if probe.returncode == 0 and probe.stdout.strip():
            return candidate
    return None


BASH = find_bash()
pytestmark = pytest.mark.skipif(
    BASH is None, reason="bash não encontrado: teste do release.sh ignorado"
)

BASE_ENV = {
    "ACTION": "rollback",
    "TARGET": "rehearsal",
    "GCP_PROJECT": "app-casa-repouso",
    "GCP_REGION": "southamerica-east1",
    "IMAGE": "southamerica-east1-docker.pkg.dev/app-casa-repouso/neonurhome/app",
}
WITH_DB = {
    "TARGET": "production",
    "CLOUDSQL_INSTANCE": "app-casa-repouso:southamerica-east1:neonurhome-db",
    "DATABASE_URL_SECRET": "database-url",
    "ACCESS_ALLOWED_ORIGINS": "https://app.casaderepousobelotti.com.br,https://neonurhome-xyz.a.run.app",
    "MIN_INSTANCES": "1",
}


def run_script(tmp_path: Path, **extra: str):
    fake = tmp_path / "bin"
    fake.mkdir(exist_ok=True)
    calls = tmp_path / "calls.log"
    calls.write_text("", encoding="utf-8")
    for name in ("gcloud", "docker"):
        stub = fake / name
        stub.write_text(f'#!/usr/bin/env bash\necho "{name} $*" >> "$CALLS_LOG"\nexit 1\n')
        stub.chmod(0o755)
    env = {k: v for k, v in os.environ.items() if k not in WITH_DB and k != "INPUT_DIGEST"}
    env.update(BASE_ENV)
    env.update(extra)
    env["PATH"] = f"{fake}{os.pathsep}{env['PATH']}"
    env["CALLS_LOG"] = str(calls)
    result = subprocess.run(
        [BASH, str(SCRIPT)], cwd=ROOT, env=env, capture_output=True, text=True, timeout=60
    )
    return result, calls.read_text(encoding="utf-8")


@pytest.mark.parametrize("minimum", ["0", None, "00", "abc", "-1", "1.5"])
def test_recusa_banco_com_minimo_zero_ou_invalido_sem_chamar_a_nuvem(tmp_path, minimum):
    env = {**WITH_DB}
    if minimum is None:
        env.pop("MIN_INSTANCES")  # padrão do script é 0
    else:
        env["MIN_INSTANCES"] = minimum
    result, calls = run_script(tmp_path, **env)
    assert result.returncode == 1
    expected = (
        "min-instances-with-database" if minimum in (None, "0", "00") else "invalid-min-instances"
    )
    assert f"release: blocked: {expected}" in result.stdout
    assert calls == ""  # nenhuma chamada ao gcloud nem ao docker


@pytest.mark.parametrize(
    ("change", "code"),
    [
        ({"CLOUDSQL_INSTANCE": "so-o-nome"}, "invalid-cloudsql-instance"),
        ({"CLOUDSQL_INSTANCE": "a:b:c; rm -rf /"}, "invalid-cloudsql-instance"),
        ({"DATABASE_URL_SECRET": ""}, "missing-database-secret"),
        ({"DATABASE_URL_SECRET": "x y"}, "missing-database-secret"),
        ({"ACCESS_ALLOWED_ORIGINS": ""}, "missing-allowed-origins"),
        ({"ACCESS_ALLOWED_ORIGINS": "https://a.com@https://b.com"}, "missing-allowed-origins"),
        ({"ACCESS_ALLOWED_ORIGINS": "https://a.com https://b.com"}, "missing-allowed-origins"),
    ],
)
def test_recusa_configuracao_de_banco_incompleta_ou_insegura(tmp_path, change, code):
    result, calls = run_script(tmp_path, **{**WITH_DB, **change})
    assert result.returncode == 1
    assert f"release: blocked: {code}" in result.stdout
    assert calls == ""


def test_recusa_segredo_sem_instancia(tmp_path):
    result, calls = run_script(tmp_path, TARGET="production", DATABASE_URL_SECRET="database-url")
    assert result.returncode == 1
    assert "release: blocked: database-secret-without-instance" in result.stdout
    assert calls == ""


def test_configuracao_valida_passa_pela_validacao_e_chega_ao_gcloud(tmp_path):
    result, calls = run_script(tmp_path, **WITH_DB)
    assert "min-instances" not in result.stdout and "missing" not in result.stdout
    assert calls.startswith("gcloud run services describe neonurhome ")
    assert "release: blocked: no-service" in result.stdout  # o gcloud falso diz que não existe


def test_sem_banco_o_caminho_antigo_continua_igual(tmp_path):
    result, calls = run_script(tmp_path)
    assert calls.startswith("gcloud run services describe neonurhome-rehearsal")
    assert "release: blocked: no-service" in result.stdout


def test_comandos_de_publicacao_levam_minimo_e_banco_e_o_gate_continua_antes():
    text = SCRIPT.read_text(encoding="utf-8")
    # Criação do serviço e candidata passam as flags do banco (vazias quando não há banco).
    assert '"${MIN_FLAG[@]}" "${DB_FLAGS[@]}"' in text
    assert '"${UPDATE_FLAGS[@]}" --update-env-vars="$envs"' in text
    assert "--add-cloudsql-instances=" in text and "--set-secrets=" in text
    assert "--min-instances=0" in text  # padrão sem banco preservado
    # A validação do banco vem antes de qualquer função que chame a nuvem.
    validation = text.index("min-instances-with-database")
    assert validation < text.index("service_exists()")
    # O gate da imagem candidata continua antes de qualquer `gcloud run deploy`.
    gate = text.index("python -m app.release_gate")
    assert gate < text.index('gcloud run deploy "$SERVICE"')
    assert re.search(r"set -euo pipefail", text)


def test_ensaio_descarta_a_configuracao_do_banco_de_producao(tmp_path):
    # Mesmo com o workflow repassando as variáveis do banco, o ensaio não as valida nem as usa.
    for broken in ({"MIN_INSTANCES": "0"}, {"DATABASE_URL_SECRET": ""}, {}):
        result, calls = run_script(tmp_path, **{**WITH_DB, "TARGET": "rehearsal", **broken})
        assert "min-instances" not in result.stdout and "missing" not in result.stdout
        assert calls.startswith("gcloud run services describe neonurhome-rehearsal")
        assert "release: blocked: no-service" in result.stdout


def test_texto_do_script_so_aplica_o_banco_na_producao():
    text = SCRIPT.read_text(encoding="utf-8")
    assert 'if [[ "$TARGET" != production ]]; then' in text
    assert text.index('"$TARGET" != production') < text.index("min-instances-with-database")


# 021: módulos e bucket de arquivos ---------------------------------------------------------------

MODULES = {"MODULES": "residents,care", "FILES_BUCKET": "app-casa-repouso-arquivos"}


@pytest.mark.parametrize(
    ("change", "code"),
    [
        ({"MODULES": "residents,,care"}, "invalid-modules"),
        ({"MODULES": "residents care"}, "invalid-modules"),
        ({"MODULES": "Residents"}, "invalid-modules"),
        ({"MODULES": "resident"}, "invalid-modules"),
        ({"FILES_BUCKET": "a@b"}, "missing-files-bucket"),
        ({"CLOUDSQL_INSTANCE": "", "DATABASE_URL_SECRET": ""}, "modules-without-database"),
    ],
)
def test_021_recusa_modulos_sem_chamar_a_nuvem(tmp_path, change, code):
    result, calls = run_script(tmp_path, **{**WITH_DB, **MODULES, **change})
    assert result.returncode == 1
    assert f"release: blocked: {code}" in result.stdout
    assert calls == ""


def test_021_ensaio_descarta_modulos_e_bucket(tmp_path):
    broken = {"MODULES": "nada-disso", "FILES_BUCKET": ""}
    result, calls = run_script(tmp_path, **{**WITH_DB, **broken, "TARGET": "rehearsal"})
    assert "module" not in result.stdout and "bucket" not in result.stdout
    assert calls.startswith("gcloud run services describe neonurhome-rehearsal")


def test_021_retorno_so_troca_o_trafego():
    """A volta usa a revisão anterior como ela está: nenhuma variável é reescrita."""
    text = SCRIPT.read_text(encoding="utf-8")
    body = text[text.index("rollback() {") : text.index("promote() {")]
    assert "env-vars" not in body and "run deploy" not in body
    assert "update-traffic" in body


def test_021_workflow_liga_os_cinco_modulos_no_bucket_de_producao():
    text = (ROOT / ".github" / "workflows" / "release.yml").read_text(encoding="utf-8")
    assert "MODULES: residents,care,medication,supplies,reports\n" in text
    assert "FILES_BUCKET: app-casa-repouso-arquivos\n" in text


def test_021_logo_do_relatorio_na_producao_sem_mudar_o_conteudo_aprovado():
    config = ROOT / "content" / "belotti.production.json"
    data = json.loads(config.read_text(encoding="utf-8"))
    approval = (config.parent / data["approval"]["reference"]).read_text(encoding="utf-8")
    assert site_digest(data["site"]) in approval
    # O PDF sai com o arquivo citado.
    url, logo = _logo(data["report"]["logo"], ROOT / "frontend" / "public")
    assert url == data["report"]["logo"]
    document = {
        "institution": {"name": data["site"]["institution"]["name"], "logo": url},
        "resident": {"name": "Residente Fictício", "recordNumber": 1, "archived": False},
        "period": {"label": "janeiro de 2027"},
        "generatedAt": "2027-01-31T12:00:00-03:00",
        "generatedBy": {"name": "Gestora Fictícia"},
        "blocks": [],
        "availableBlocks": [],
        "empty": True,
    }
    assert len(PdfReader(io.BytesIO(render(document, logo=logo))).pages[0].images) == 1
