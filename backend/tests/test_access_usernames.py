"""Padrão e normalização do nome de usuário (T017, FR-007)."""

import pytest

from app.access.usernames import normalize_username


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("ana.souza", "ana.souza"),
        (" Ana.Souza ", "ana.souza"),
        ("EVA_LIMA-2", "eva_lima-2"),
        ("abc", "abc"),
        ("a" * 32, "a" * 32),
        ("0anos", "0anos"),
    ],
)
def test_aceita_e_normaliza(raw, expected):
    assert normalize_username(raw) == expected


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "ab",
        "a" * 33,
        "eva lima",
        "éva.lima",
        ".eva",
        "-eva",
        "_eva",
        "eva@casa",
        "eva/x",
        "eva\nx",
    ],
)
def test_recusa_fora_do_padrao(raw):
    assert normalize_username(raw) is None
