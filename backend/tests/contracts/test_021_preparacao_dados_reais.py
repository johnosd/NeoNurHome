"""Contratos travados de 021-preparacao-dados-reais. Não editar: a implementação os satisfaz.

Só interfaces públicas: HTTP do acesso, funções de `app.backup.archive` e o `release.sh` com um
`gcloud` falso. Nada fala com a nuvem.
"""

import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.backup.archive import TargetNotEmpty, load_points, restore, run_backup
from app.main import create_app
from tests.contracts.access_fakes_004 import FakeClock
from tests.contracts.real_data_fakes_021 import MemoryBox, StrongAccessStore
from tests.test_release_script import find_bash

ROOT = Path(__file__).resolve().parents[3]
ORIGIN = "https://app.test"
GESTOR = "gestora calma 42"
A, B, C, D = (f"residents/{'0' * 35}{n}/{'f' * 35}{n}" for n in range(1, 5))


@pytest.fixture
def access(tmp_path):
    store = StrongAccessStore()
    static = tmp_path / "dist"
    static.mkdir()
    settings = AccessSettings(
        store=store,
        clock=FakeClock(),
        password_log_n=4,
        cookie_secure=False,
        allowed_origins=(ORIGIN,),
        min_password_length=8,
        strong_passwords=True,
    )
    app = create_app(stage="preview", static_dir=static, access=settings)
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield store, lambda: TestClient(app, headers={"Origin": ORIGIN})


def login(client: TestClient, username: str, password: str):
    return client.post("/api/access/login", json={"username": username, "password": password})


def test_us2_fr009_fr010_fr011_fr012_senha_obvia_recusada_em_toda_porta(access):
    store, new_client = access
    store.seed_account("dr.gestor", GESTOR, role="gestor")
    gestor = new_client()
    assert login(gestor, "dr.gestor", GESTOR).status_code == 200

    def create(password: str):
        body = {"username": "Ana.Souza", "name": "Ana Souza", "role": "cuidador"}
        return gestor.post("/api/access/accounts", json={**body, "temporaryPassword": password})

    refused = {
        "Xk9-pq2": "password-too-short",
        "12345678": "password-sequence",
        "87654321": "password-sequence",
        "ABCDEFGH": "password-sequence",
        "aaaaaaaa": "password-sequence",
        "ANA.SOUZA": "password-username",
        "anasouza": "password-username",
        "Password1": "password-common",
        "senha123": "password-common",
    }
    for password, code in refused.items():
        answer = create(password)
        assert (password, answer.status_code) == (password, 400)
        assert answer.json() == {"error": code}  # o motivo, nunca a senha (FR-012)
    assert [a.username for a in store.accounts.values()] == ["dr.gestor"]

    # FR-011: frase só com letras, com espaços e acentos, serve.
    created = create("café com leite às sete")
    assert created.status_code == 201
    ana_id = created.json()["account"]["id"]

    # A mesma regra na troca pela própria pessoa e na redefinição pelo gestor.
    ana = new_client()
    assert login(ana, "ana.souza", "café com leite às sete").status_code == 200
    change = {"currentPassword": "café com leite às sete", "newPassword": "Ana.Souza"}
    assert ana.post("/api/access/password", json=change).json() == {"error": "password-username"}
    reset = f"/api/access/accounts/{ana_id}/password"
    weak = gestor.post(reset, json={"temporaryPassword": "ana.souza"})
    assert (weak.status_code, weak.json()) == (400, {"error": "password-username"})
    assert ana.get("/api/access/me").status_code == 200  # a recusa não mexeu na conta
    change["newPassword"] = "bolo de fubá quente"
    assert ana.post("/api/access/password", json=change).status_code == 204


def test_us2_fr013_fr014_senha_antiga_fora_da_regra_exige_troca_ao_entrar(access):
    store, new_client = access
    store.seed_account("ana.souza", "curta-7")
    store.seed_account("bia.lima", "senha123")
    store.seed_account("caio.reis", "bolo de fubá quente")

    # Senha errada: resposta única, sem dizer nada sobre a regra nem marcar a conta.
    wrong = login(new_client(), "ana.souza", "errada!")
    assert (wrong.status_code, wrong.json()) == (401, {"error": "invalid-credentials"})
    assert not any(a.must_change_password for a in store.accounts.values())

    for username, password in (("ana.souza", "curta-7"), ("bia.lima", "senha123")):
        client = new_client()
        entered = login(client, username, password)
        assert entered.status_code == 200 and entered.json()["mustChangePassword"] is True
        gated = client.get("/api/access/accounts")
        assert gated.json() == {"error": "password-change-required"}
        change = {"currentPassword": password, "newPassword": f"nova frase de {username}"}
        assert client.post("/api/access/password", json=change).status_code == 204
        assert client.get("/api/access/me").json()["mustChangePassword"] is False
        again = login(new_client(), username, change["newPassword"])
        assert again.json()["mustChangePassword"] is False

    fine = login(new_client(), "caio.reis", "bolo de fubá quente")
    assert fine.json()["mustChangePassword"] is False

    # FR-014: o bloqueio da 004 continua: 5 erros travam até a senha certa.
    for _ in range(5):
        login(new_client(), "caio.reis", "errada!")
    assert login(new_client(), "caio.reis", "bolo de fubá quente").status_code == 401


def vault_keys(vault: MemoryBox) -> set[bytes]:
    return {vault.content(o.key) for o in vault.listing("objects/")}


def test_us1_fr001_fr002_fr005_copia_guarda_30_dias_e_so_conclui_conferida():
    clock = FakeClock(datetime(2027, 1, 1, 6, 0, tzinfo=UTC))
    source, vault = MemoryBox(clock), MemoryBox(clock, hold_days=30)

    # Sem arquivo nenhum a cópia conclui com zero, o que é diferente de não ter rodado.
    empty = run_backup(source, vault, now=clock())
    assert (empty.complete, empty.total, empty.copied) == (True, 0, 0)

    clock.advance(hours=1)
    source.put(A, b"foto da ana")
    source.put(B, b"receita do bento")
    first = run_backup(source, vault, now=clock())
    assert (first.complete, first.total, first.copied) == (True, 2, 2)
    assert "residents/" not in repr(first)  # Constitution I: só contagens
    clock.advance(minutes=5)
    again = run_backup(source, vault, now=clock())  # repetir no mesmo dia não duplica
    assert (again.complete, again.total, again.copied) == (True, 2, 0)
    assert len(vault.listing("objects/")) == 2

    # Dia 1: A sai da origem e C entra; a cópia de A continua no cofre.
    clock.advance(days=1)
    source.delete(A)
    source.put(C, b"foto do caio")
    assert run_backup(source, vault, now=clock()).copied == 1
    assert b"foto da ana" in vault_keys(vault)

    # Dia 2: a cópia de D chega estragada. O ponto não vale, e repetir conserta sem sobrescrever.
    clock.advance(days=1)
    source.put(D, b"exame da dora")
    vault.corrupt_copies = 1
    assert run_backup(source, vault, now=clock()).complete is False
    assert {e.key for e in [p for p in load_points(vault) if p.complete][-1].entries} == {B, C}
    clock.advance(hours=1)
    assert run_backup(source, vault, now=clock()).complete is True
    last = load_points(vault)[-1]
    assert last.complete and {e.key for e in last.entries} == {B, C, D}
    stored = next(e.stored for e in last.entries if e.key == D)
    assert vault.content(stored) == b"exame da dora"

    # Dia 30: o ponto do dia 0 ainda está no prazo, e A com ele.
    clock.advance(days=28)
    assert run_backup(source, vault, now=clock()).complete is True
    assert b"foto da ana" in vault_keys(vault)

    # Dia 32: execução incompleta nunca apaga; a completa apaga A e mantém o que está em uso.
    clock.advance(days=2)
    source.put(A, b"foto nova da ana")
    vault.corrupt_copies = 1
    broken = run_backup(source, vault, now=clock())
    assert (broken.complete, broken.purged) == (False, 0)
    assert b"foto da ana" in vault_keys(vault)
    source.delete(A)
    clock.advance(hours=1)
    done = run_backup(source, vault, now=clock())
    assert done.complete is True and done.purged >= 1
    kept = vault_keys(vault)
    assert b"foto da ana" not in kept
    assert {b"receita do bento", b"foto do caio", b"exame da dora"} <= kept
    assert min(p.at for p in load_points(vault)) >= datetime(2027, 1, 3, tzinfo=UTC)


def test_us1_fr007_restaura_o_que_o_banco_cita_mesmo_apagado_antes_da_copia_seguinte():
    clock = FakeClock(datetime(2027, 1, 1, 6, 0, tzinfo=UTC))
    source, vault = MemoryBox(clock), MemoryBox(clock, hold_days=30)
    source.put(A, b"foto da ana")
    source.put(B, b"receita do bento")
    run_backup(source, vault, now=clock())

    # O backup do banco sai ANTES da cópia dos arquivos: entre os dois, B é apagado e D entra.
    clock.advance(hours=21)
    database_at = clock()
    clock.advance(hours=1)
    source.delete(B)
    source.put(D, b"exame da dora")
    clock.advance(hours=2)
    run_backup(source, vault, now=clock())
    before = dict(vault.data)

    target = MemoryBox(clock)
    report = restore(vault, target, [A, B], at=database_at)
    assert report.ok and report.restored == 2
    assert (report.missing, report.extra) == ((), (D,))
    assert {k: v[0] for k, v in target.data.items()} == {
        A: b"foto da ana",
        B: b"receita do bento",
    }
    assert vault.data == before  # restaurar não altera o cofre

    # Citado e sem cópia: aparece como faltante, e o resto é recuperado mesmo assim.
    partial = MemoryBox(clock)
    report = restore(vault, partial, [A, C], at=database_at)
    assert not report.ok and report.missing == (C,) and report.restored == 1

    # Nunca escreve por cima de um destino em uso.
    with pytest.raises(TargetNotEmpty):
        restore(vault, source, [A], at=database_at)


DIGEST = "sha256:" + "a" * 64
GCLOUD = """#!/usr/bin/env bash
echo "gcloud $*" >> "$CALLS_LOG"
case "$*" in
  *"revisions describe"*) cat "$FAKE_DIR/revision.json" ;;
  *"services describe"*"--format=json"*) cat "$FAKE_DIR/service.json" ;;
  *"services describe"*"status.url"*) echo "https://app.test" ;;
  *) echo ok ;;
esac
"""


def promote(tmp_path: Path, **extra: str) -> tuple[subprocess.CompletedProcess[str], str]:
    fake = tmp_path / "bin"
    fake.mkdir(exist_ok=True)
    traffic = [
        {"revisionName": "rev-1", "percent": 100},
        {"revisionName": "rev-2", "tag": "candidate", "url": "https://candidate.test"},
        {"revisionName": "rev-0", "tag": "previous", "url": "https://previous.test"},
    ]
    (fake / "service.json").write_text(json.dumps({"status": {"traffic": traffic}}))
    env = [{"name": "APP_IMAGE_DIGEST", "value": DIGEST}]
    (fake / "revision.json").write_text(json.dumps({"spec": {"containers": [{"env": env}]}}))
    python = Path(sys.executable).as_posix()
    scripts = {
        "gcloud": GCLOUD,
        "docker": "#!/usr/bin/env bash\nexit 0\n",
        # a verificação remota é da 002: aqui responde ok; o resto roda no Python real
        "python3": f'#!/usr/bin/env bash\n[[ "$1" == *verify_release.py ]] && exit 0\n'
        f"exec '{python}' \"$@\"\n",
    }
    for name, text in scripts.items():
        (fake / name).write_text(text, encoding="utf-8", newline="\n")
        (fake / name).chmod(0o755)
    calls = tmp_path / "calls.log"
    calls.write_text("", encoding="utf-8")
    environ = {k: v for k, v in os.environ.items() if k not in ("MODULES", "FILES_BUCKET")}
    environ.update(
        ACTION="promote",
        TARGET="production",
        INPUT_DIGEST="",
        GCP_PROJECT="app-casa-repouso",
        GCP_REGION="southamerica-east1",
        IMAGE="registry.test/app",
        CLOUDSQL_INSTANCE="app-casa-repouso:southamerica-east1:neonurhome-db",
        DATABASE_URL_SECRET="database-url",
        ACCESS_ALLOWED_ORIGINS="https://a.test,https://b.test",
        MIN_INSTANCES="1",
        CALLS_LOG=str(calls),
        FAKE_DIR=fake.as_posix(),
        GITHUB_STEP_SUMMARY=str(tmp_path / "summary.md"),
        PATH=f"{fake}{os.pathsep}{os.environ['PATH']}",
    )
    environ.update(extra)
    bash = find_bash()
    assert bash, "o contrato exige um bash (Git Bash no Windows)"
    script = str(ROOT / "scripts" / "deploy" / "release.sh")
    done = subprocess.run(
        [bash, script], cwd=ROOT, env=environ, capture_output=True, text=True, timeout=60
    )
    return done, calls.read_text(encoding="utf-8")


def test_us4_fr021_fr022_publicacao_leva_os_modulos_e_recusa_configuracao_perigosa(tmp_path):
    files = "app-casa-repouso-arquivos"
    done, calls = promote(tmp_path, MODULES="residents,care,medication", FILES_BUCKET=files)
    assert done.returncode == 0, done.stdout + done.stderr
    deploy = next(line for line in calls.splitlines() if "gcloud run deploy neonurhome " in line)
    assert "--no-traffic" in deploy
    raw = deploy.split("--update-env-vars=^@^", 1)[1].split(" --")[0]
    envs = dict(part.split("=", 1) for part in raw.split("@"))
    # Todo módulo sai explícito, ligado ou desligado: nada depende do que ficou no serviço.
    assert {k: v for k, v in envs.items() if k.endswith("_ENABLED")} == {
        "RESIDENTS_ENABLED": "true",
        "CARE_ENABLED": "true",
        "MEDICATION_ENABLED": "true",
        "SUPPLIES_ENABLED": "false",
        "REPORTS_ENABLED": "false",
    }
    assert (envs["FILES_STORAGE"], envs["FILES_BUCKET"]) == ("gcs", files)
    assert envs["ACCESS_ALLOWED_ORIGINS"] == "https://a.test,https://b.test"
    assert envs["APP_STAGE"] == "production"

    # Recusas ANTES de qualquer chamada à nuvem.
    for change, code in (
        ({"MODULES": "residents,estoque", "FILES_BUCKET": files}, "invalid-modules"),
        ({"MODULES": "residents", "FILES_BUCKET": ""}, "missing-files-bucket"),
        ({"MODULES": "residents", "FILES_BUCKET": f"{files}-teste"}, "test-bucket-in-production"),
    ):
        refused, calls = promote(tmp_path, **change)
        assert refused.returncode == 1 and f"release: blocked: {code}" in refused.stdout
        assert calls == ""
