"""Isola os testes do ambiente do desenvolvedor.

`DATABASE_URL` e `ACCESS_*` do shell nunca devem mudar o comportamento de `create_app()` nos
testes: quem precisa deles os define no próprio teste (`monkeypatch.setenv`).
`TEST_DATABASE_URL` não é tocada: ela escolhe o banco da conformidade e das migrações.
"""

import os

import pytest


@pytest.fixture(autouse=True)
def _ambiente_sem_banco_de_acesso(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in list(os.environ):
        if name == "DATABASE_URL" or name.startswith("ACCESS_"):
            monkeypatch.delenv(name)
