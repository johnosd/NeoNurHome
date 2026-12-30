"""Cópia dos arquivos (021): fornecedor, vigia e linha de comando. Nada fala com a nuvem."""

import ast
import io
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from google.api_core.exceptions import Forbidden, NotFound, PreconditionFailed

from app.backup import archive, gcs
from app.backup.__main__ import main
from app.backup.archive import ObjectExists, ObjectMissing, load_points, restore, run_backup
from app.backup.watch import CloudSqlBackups, problems
from tests.contracts.access_fakes_004 import FakeClock
from tests.contracts.real_data_fakes_021 import MemoryBox

START = datetime(2027, 1, 4, 6, 0, tzinfo=UTC)  # segunda-feira, 03:00 em São Paulo
A, B = (f"residents/{'0' * 35}{n}/{'f' * 35}{n}" for n in (1, 2))
ENV = {
    "BACKUP_SOURCE": "origem",
    "BACKUP_VAULT": "cofre",
    "BACKUP_SQL_INSTANCE": "projeto:regiao:instancia",
}


@pytest.fixture
def clock():
    return FakeClock(START)


@pytest.fixture
def boxes(clock):
    return {
        "origem": MemoryBox(clock),
        "cofre": MemoryBox(clock, hold_days=30),
        "isolado": MemoryBox(clock),
    }


def run_cli(argv, boxes, clock, *, database_at=None, env=ENV, stdin=""):
    return main(
        argv,
        env=env,
        open_box=boxes.__getitem__,
        open_database=lambda _: SimpleNamespace(last_success=lambda: database_at),
        clock=clock,
        stdin=io.StringIO(stdin),
    )


def events(capsys) -> list[dict]:
    out = capsys.readouterr().out
    assert "residents/" not in out  # FR-005: chave de arquivo nunca vai para o log
    return [json.loads(line) for line in out.splitlines()]


# Regras ------------------------------------------------------------------------------------------


def test_archive_nao_conhece_o_fornecedor():
    tree = ast.parse(Path(archive.__file__).read_text(encoding="utf-8"))
    names = [a.name for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names]
    names += [n.module or "" for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)]
    assert not [n for n in names if n.startswith(("google", "app."))]


def test_recusa_ao_apagar_nao_derruba_a_execucao(boxes, clock):
    source, vault = boxes["origem"], boxes["cofre"]
    source.put(A, b"foto")
    run_backup(source, vault, now=clock())
    source.delete(A)
    vault._hold = timedelta(days=365)  # retenção maior que a esperada: toda limpeza é recusada
    clock.advance(days=40)
    result = run_backup(source, vault, now=clock())
    assert (result.complete, result.purged) == (True, 0)
    assert result.refused == 1  # só o ponto: enquanto ele existir, o arquivo que cita fica
    assert restore(vault, boxes["isolado"], [A], at=START).ok


def test_apagado_durante_a_copia_sai_do_ponto_sem_erro(boxes, clock):
    source, vault = boxes["origem"], boxes["cofre"]
    source.put(A, b"foto")
    source.put(B, b"receita")
    listing = source.listing()
    source.listing = lambda prefix="": listing
    source.delete(B)
    result = run_backup(source, vault, now=clock())
    assert (result.complete, result.total, result.copied) == (True, 1, 1)
    assert [e.key for e in load_points(vault)[0].entries] == [A]


def test_restaurar_ignora_copia_estragada_e_confere_o_que_chegou(boxes, clock):
    source, vault = boxes["origem"], boxes["cofre"]
    source.put(A, b"foto")
    source.put(B, b"receita")
    run_backup(source, vault, now=clock())
    stored = next(e.stored for e in load_points(vault)[0].entries if e.key == A)
    vault.data[stored] = (b"outra coisa", clock())
    report = restore(vault, boxes["isolado"], [A, B], at=START)
    assert (report.missing, report.restored) == ((A,), 1)

    clock.advance(days=1)
    run_backup(source, vault, now=clock())  # a origem ainda tem A: a cópia nova conserta
    target = MemoryBox(clock)
    assert restore(vault, target, [A, B], at=START).ok and target.content(A) == b"foto"

    broken = MemoryBox(clock)
    broken.corrupt_copies = 1  # estraga no caminho: não pode contar como recuperado
    assert restore(vault, broken, [A, B], at=START).restored == 1


# Fornecedor --------------------------------------------------------------------------------------


class FakeBlob:
    def __init__(self, bucket, name):
        self.bucket, self.name, self.content_type = bucket, name, None
        self.tokens = []

    def rewrite(self, origin, token=None, if_generation_match=None):
        assert if_generation_match == 0  # nunca sobrescreve
        self.tokens.append(token)
        self.bucket.rewrites.append(token)
        if self.bucket.fail:
            raise self.bucket.fail
        if len(self.bucket.rewrites) < 3:
            return f"parte-{len(self.bucket.rewrites)}", 1, 3
        self.bucket.data[self.name] = (origin.bucket.data[origin.name][0], self.content_type)
        return None, 3, 3

    def upload_from_string(self, body, content_type, if_generation_match):
        assert if_generation_match == 0
        if self.name in self.bucket.data:
            raise PreconditionFailed("existe")
        self.bucket.data[self.name] = (body, content_type)

    def download_as_bytes(self):
        if self.name not in self.bucket.data:
            raise NotFound("não existe")
        return self.bucket.data[self.name][0]

    def delete(self):
        if self.bucket.fail:
            raise self.bucket.fail
        if self.name not in self.bucket.data:
            raise NotFound("não existe")
        del self.bucket.data[self.name]


class FakeBucket:
    def __init__(self):
        self.data, self.rewrites, self.fail = {}, [], None

    def blob(self, name):
        return FakeBlob(self, name)

    def get_blob(self, name):
        if name not in self.data:
            return None
        blob = FakeBlob(self, name)
        blob.content_type = self.data[name][1]
        return blob


@pytest.fixture
def cloud():
    buckets = {"origem": FakeBucket(), "cofre": FakeBucket()}
    client = SimpleNamespace(bucket=buckets.__getitem__)
    buckets["origem"].data[A] = (b"foto", "image/png")
    return buckets, gcs.GcsBox("origem", client), gcs.GcsBox("cofre", client)


def test_gcs_continua_a_copia_grande_ate_o_fim_e_guarda_o_tipo(cloud):
    buckets, source, vault = cloud
    vault.copy_in(source, A, "objects/x")
    assert buckets["cofre"].rewrites == [None, "parte-1", "parte-2"]
    assert buckets["cofre"].data["objects/x"] == (b"foto", "image/png")


def test_gcs_traduz_os_erros(cloud):
    buckets, source, vault = cloud
    with pytest.raises(ObjectMissing):
        vault.copy_in(source, B, "objects/x")
    buckets["cofre"].fail = NotFound("apagado no meio")
    with pytest.raises(ObjectMissing):
        vault.copy_in(source, A, "objects/x")
    buckets["cofre"].fail = PreconditionFailed("existe")
    with pytest.raises(ObjectExists):
        vault.copy_in(source, A, "objects/x")
    buckets["cofre"].fail = Forbidden("retenção")  # a regra conta; aqui não some
    with pytest.raises(Forbidden):
        vault.delete("objects/x")
    with pytest.raises(ObjectMissing):
        source.read_json("points/nada.json")
    source.delete("nunca-existiu")


def test_gcs_reenvio_do_mesmo_ponto_nao_e_erro(cloud):
    _, _, vault = cloud
    vault.write_json("points/1.json", {"a": 1})
    vault.write_json("points/1.json", {"a": 1})  # a resposta do primeiro envio se perdeu
    with pytest.raises(ObjectExists):
        vault.write_json("points/1.json", {"a": 2})
    assert vault.read_json("points/1.json") == {"a": 1}


def test_gcs_listagem_usa_o_que_o_fornecedor_informa():
    row = SimpleNamespace(name=A, size=4, crc32c="AAAAAA==", time_created=START)
    asked = []

    def list_blobs(bucket, prefix=None):
        asked.append((bucket, prefix))
        return [row]

    box = gcs.GcsBox("cofre", SimpleNamespace(bucket=lambda n: n, list_blobs=list_blobs))
    assert box.listing("points/") == [archive.StoredObject(A, 4, "AAAAAA==", START)]
    box.listing()
    assert asked == [("cofre", "points/"), ("cofre", None)]


def test_token_do_mantenedor_so_quando_informado():
    assert gcs.credentials({}) is None
    assert gcs.credentials({"BACKUP_ACCESS_TOKEN": " t0k "}).token == "t0k"


# Vigia -------------------------------------------------------------------------------------------


def test_vigia_nos_limites_exatos():
    monday = datetime(2027, 1, 4, 8, 0, tzinfo=UTC)  # 05:00 em São Paulo
    ok = monday - timedelta(hours=25)
    drill = monday - timedelta(days=90)
    second = timedelta(seconds=1)
    assert problems(monday, ok, ok, drill + second) == []
    assert problems(monday, ok - second, ok, monday) == ["files-backup-late"]
    assert problems(monday, ok, ok - second, monday) == ["database-backup-late"]
    assert problems(monday, ok, ok, drill) == ["restore-drill-due"]
    assert problems(monday, None, None, None) == [
        "files-backup-late",
        "database-backup-late",
        "restore-drill-due",
    ]


def test_lembrete_do_ensaio_so_na_segunda_de_manha():
    monday = datetime(2027, 1, 4, 8, 0, tzinfo=UTC)
    for later in (timedelta(hours=12), timedelta(days=1), timedelta(days=6)):
        now = monday + later
        assert problems(now, now, now, None) == []
    # Ainda é domingo em São Paulo, embora já seja segunda em UTC.
    sunday = datetime(2027, 1, 4, 1, 0, tzinfo=UTC)
    assert problems(sunday, sunday, sunday, None) == []


def test_backup_do_banco_so_conta_o_automatico_concluido():
    def run(status, kind, end):
        return {"status": status, "type": kind, "endTime": end}

    items = [
        {"status": "RUNNING", "type": "AUTOMATED"},  # em andamento não tem término
        run("SUCCESSFUL", "ON_DEMAND", "2027-01-04T07:00:00Z"),
        run("FAILED", "AUTOMATED", "2027-01-04T03:30:00Z"),
        run("SUCCESSFUL", "AUTOMATED", "2027-01-02T03:30:00Z"),
        run("SUCCESSFUL", "AUTOMATED", "2027-01-03T03:30:00.094Z"),
    ]
    asked = []

    def get(url, **_):
        asked.append(url)
        return SimpleNamespace(raise_for_status=lambda: None, json=lambda: {"items": items})

    backups = CloudSqlBackups("projeto:regiao:banco", lambda: SimpleNamespace(get=get))
    assert backups.last_success() == datetime(2027, 1, 3, 3, 30, 0, 94000, tzinfo=UTC)
    assert asked[0].endswith("/projects/projeto/instances/banco/backupRuns")
    items.clear()
    assert backups.last_success() is None


# Linha de comando --------------------------------------------------------------------------------


def test_cli_run_saidas_e_logs(boxes, clock, capsys):
    boxes["origem"].put(A, b"foto")
    assert run_cli(["run"], boxes, clock) == 0
    assert events(capsys) == [
        {"event": "backup-complete", "severity": "INFO", "total": 1, "copied": 1, "purged": 0}
    ]
    boxes["origem"].put(B, b"receita")
    boxes["cofre"].corrupt_copies = 1
    clock.advance(hours=1)
    assert run_cli(["run"], boxes, clock) == 1
    (incomplete,) = events(capsys)
    assert (incomplete["event"], incomplete["severity"]) == ("backup-incomplete", "ERROR")
    assert (incomplete["total"], incomplete["copied"]) == (2, 0)


def test_cli_falha_do_fornecedor_mostra_so_o_tipo(boxes, clock, capsys):
    def explode(prefix=""):
        raise PermissionError(f"403 {A}")

    boxes["origem"].listing = explode
    assert run_cli(["run"], boxes, clock) == 1
    (failed,) = events(capsys)
    assert (failed["event"], failed["error"]) == ("backup-failed", "PermissionError")


@pytest.mark.parametrize(
    ("argv", "change", "reason"),
    [
        (["run"], {"BACKUP_SOURCE": ""}, "BACKUP_SOURCE"),
        (["run"], {"BACKUP_VAULT": "origem"}, "BACKUP_SOURCE, BACKUP_VAULT: same-bucket"),
        (["check"], {"BACKUP_SQL_INSTANCE": "sem-partes"}, "BACKUP_SQL_INSTANCE"),
        (["check", "--now", "2027-01-04T08:00"], {}, "--now: missing-timezone"),
        (["restore", "--at", "ontem", "--target", "isolado", "--keys-stdin"], {}, "--at"),
        (
            ["restore", "--at", START.isoformat(), "--target", "origem", "--keys-stdin"],
            {},
            "--target",
        ),
        (
            ["restore", "--at", START.isoformat(), "--target", "cofre", "--keys-stdin"],
            {},
            "--target",
        ),
    ],
)
def test_cli_configuracao_invalida(boxes, clock, capsys, argv, change, reason):
    assert run_cli(argv, boxes, clock, env=ENV | change) == 2
    assert events(capsys) == [
        {"event": "backup-invalid-config", "severity": "ERROR", "reason": reason}
    ]
    assert not any(box.data for box in boxes.values())


def test_cli_check_avisa_e_sempre_deixa_o_sinal_de_vida(boxes, clock, capsys):
    run_cli(["run"], boxes, clock)
    clock.advance(hours=2)
    vault = boxes["cofre"]
    vault.write_json("drills/2026-10-01.json", {"at": "2026-10-01T12:00:00+00:00", "ok": True})
    # Um ensaio reprovado, mesmo recente, não zera o prazo.
    vault.write_json("drills/2027-01-03.json", {"at": "2027-01-03T12:00:00+00:00", "ok": False})
    capsys.readouterr()
    assert run_cli(["check"], boxes, clock, database_at=START) == 1
    assert [e["event"] for e in events(capsys)] == ["restore-drill-due", "backup-check"]

    vault.write_json("drills/2027-01-04.json", {"at": "2027-01-04T07:00:00+00:00", "ok": True})
    assert run_cli(["check"], boxes, clock, database_at=START) == 0
    assert events(capsys) == [{"event": "backup-check", "severity": "INFO", "problems": 0}]

    late = (START + timedelta(days=1, hours=2)).isoformat()
    assert run_cli(["check", "--now", late], boxes, clock, database_at=START) == 1
    assert [e["event"] for e in events(capsys)] == [
        "files-backup-late",
        "database-backup-late",
        "backup-check",
    ]


def test_cli_check_ignora_ponto_incompleto(boxes, clock, capsys):
    boxes["origem"].put(A, b"foto")
    boxes["cofre"].corrupt_copies = 1
    run_cli(["run"], boxes, clock)
    capsys.readouterr()
    assert run_cli(["check"], boxes, clock, database_at=clock()) == 1
    assert "files-backup-late" in [e["event"] for e in events(capsys)]


def test_cli_restore(boxes, clock, capsys):
    boxes["origem"].put(A, b"foto")
    run_cli(["run"], boxes, clock)
    capsys.readouterr()
    argv = ["restore", "--at", START.isoformat(), "--target", "isolado", "--keys-stdin"]
    assert run_cli(argv, boxes, clock, stdin=f"{A}\r\n\n{A}\n") == 0
    (done,) = events(capsys)
    assert done["event"] == "restore-complete" and done["filesPointAt"] == START.isoformat()
    assert (done["restored"], done["missing"], done["extra"]) == (1, 0, 0)

    assert run_cli(argv, boxes, clock, stdin=A) == 2  # o destino já tem arquivos
    assert events(capsys)[0]["reason"] == "--target: not-empty"

    boxes["isolado"] = MemoryBox(clock)
    assert run_cli(argv, boxes, clock, stdin=f"{A}\n{B}\n") == 1
    (partial,) = events(capsys)
    assert (partial["restored"], partial["missing"]) == (1, 1)
