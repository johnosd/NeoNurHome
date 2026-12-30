"""Teste de capacidade (021, SC-004): o veredito e as travas que impedem gravar no lugar errado."""

import importlib.util
import os
import sys
from pathlib import Path

import pytest

DEV = Path(__file__).resolve().parents[2] / "scripts" / "dev"


def load(name: str):
    if name not in sys.modules:
        spec = importlib.util.spec_from_file_location(name, DEV / f"{name}.py")
        module = importlib.util.module_from_spec(spec)
        sys.modules[name] = module
        spec.loader.exec_module(module)
    return sys.modules[name]


seed = load("capacity_seed")
test = load("capacity_test")
Sample, verdict = test.Sample, test.verdict


def samples(slow: int = 0, seconds: float = 2.0, pdf: float = 10.0, **errors) -> list:
    """100 ações comuns, `slow` delas em `seconds` + 0,01 s, e um PDF."""
    common = [a for a in test.ACTIONS if a != "pdf"]
    found = [Sample(common[n % 5], seconds + (0.01 if n < slow else 0)) for n in range(100)]
    return [*found, Sample("pdf", pdf), *(Sample("rotina", 0.1, e) for e in errors.values())]


def test_sc004_aprova_nos_limites_exatos():
    result = verdict(samples(slow=5))  # 95 de 100 em 2 s, PDF em 10 s
    assert result["aprovado"] is True and result["motivos"] == []
    assert (result["p95"], result["pdfMax"]) == (2.0, 10.0)
    assert set(result["acoes"]) == set(test.ACTIONS)


@pytest.mark.parametrize(
    ("given", "reason"),
    [
        (samples(slow=6), "95% das ações"),
        (samples(pdf=10.01), "PDF em"),
        (samples(erro="GET care 503"), "falhas: 1"),
        (samples(erro="tempo-esgotado"), "falhas: 1"),
        ([s for s in samples() if s.action != "dose"], "sem amostra: dose"),
    ],
)
def test_sc004_reprova_com_o_motivo(given, reason):
    result = verdict(given)
    assert result["aprovado"] is False
    assert any(reason in text for text in result["motivos"])


def test_sem_amostras_ou_so_com_falhas_reprova():
    assert verdict([])["aprovado"] is False
    only_errors = [Sample(action, 0.1, "conexao ConnectError") for action in test.ACTIONS]
    result = verdict(only_errors)
    assert result["aprovado"] is False
    assert result["erros"] == {"conexao ConnectError": 6}
    assert result["p95"] is None


def test_uma_falha_rapida_nao_melhora_o_tempo():
    """O tempo de uma ação que falhou não entra no percentil."""
    slow = [s for s in samples(slow=100)] + [Sample("rotina", 0.01, "x")] * 500
    assert verdict(slow)["p95"] == 2.01


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("http://127.0.0.1:8000", True),
        ("https://neonurhome-capacity-12301200-762771043920.southamerica-east1.run.app", True),
        ("https://neonurhome-762771043920.southamerica-east1.run.app", False),
        ("https://neonurhome-preview-762771043920.southamerica-east1.run.app", False),
        ("https://casaderepousobelotti.com.br", False),
        ("https://neonurhome-capacity-1.exemplo.test", False),
        ("https://exemplo.test/neonurhome-capacity-1.run.app", False),
    ],
)
def test_fr015_so_grava_no_servico_temporario(url, expected):
    assert test.allowed(url) is expected


def test_fr015_a_semente_recusa_outro_banco(monkeypatch, capsys):
    dsn = os.environ.get("TEST_DATABASE_URL", "").strip()
    if not dsn:
        pytest.skip("TEST_DATABASE_URL não definida: recusa da semente ignorada")
    import psycopg

    def accounts() -> int:
        with psycopg.connect(dsn) as conn:
            return conn.execute("SELECT count(*) FROM schema_migrations").fetchone()[0]

    before = accounts()
    monkeypatch.setenv("DATABASE_URL", dsn)
    monkeypatch.setenv("CAPACITY_PASSWORD", "frase ficticia")
    monkeypatch.setattr(sys, "argv", ["capacity_seed.py"])
    monkeypatch.setattr(seed, "clean", lambda conn: pytest.fail("apagou outro banco"))
    assert seed.main() == 2
    assert "neonur_capacity" in capsys.readouterr().err
    assert accounts() == before


def test_a_semente_cobre_o_tamanho_pedido():
    assert len(seed.NAMES) == len(set(seed.NAMES)) == 30
    assert len(seed.ACCOUNTS) == 10
    assert {role for _, role in seed.ACCOUNTS} == {"gestor", "enfermeiro", "cuidador"}
