"""Regra da senha (021, SC-005) e o que fica no registro de acessos."""

import asyncio
from dataclasses import replace

import pytest

from app.access import AccessSettings
from app.access.password_rules import COMMON_FILE, weakness
from app.access.service import AccessService
from tests.contracts.access_fakes_004 import FakeClock
from tests.contracts.real_data_fakes_021 import StrongAccessStore

REFUSED = {
    "password-too-short": ["", "1234567", "aaaaaaa", "Xk9-pq2", "ana.s"],
    "password-username": [
        "ana.souza",
        "ANA.SOUZA",
        "anasouza",
        "Ana_Souza",
        "-ana--souza-",
        "ａｎａ．ｓｏｕｚａ",  # largura cheia: NFKC
    ],
    "password-sequence": [
        "12345678",
        "123456789",
        "1234567890",
        "0987654321",
        "87654321",
        "abcdefgh",
        "HGFEDCBA",
        "aaaaaaaa",
        "        ",
        "12121212",
        "abcabcabc",
        "abcabcab",
        "casacasa",
        "qwertyui",
        "POIUYTREWQ",
        "asdfghjk",
        "x" * 128,
    ],
    "password-common": [
        "password",
        "Password1",
        "senha123",
        "SENHA1234",
        "flamengo",
        "brasil2026",
        "cuidador123",
        "mudar@123",
        "jesus123",
    ],
}
ACCEPTED = [
    "café com leite às sete",
    "bolo de fubá quente",
    "bolo 12345678 de fubá",  # só a senha INTEIRA conta
    "ana.souza gosta de chá",
    "Temp-Duda-1",
    "Xk9-pq2z",
    "correcthorsebattery",
    "a" * 9 + " de fubá",
    "çãéõüñßø",
]


@pytest.mark.parametrize(("code", "password"), [(c, p) for c, ps in REFUSED.items() for p in ps])
def test_sc005_recusadas_com_o_motivo(code, password):
    assert weakness(password, "ana.souza", min_length=8) == code


@pytest.mark.parametrize("password", ACCEPTED)
def test_sc005_fr011_aceitas_sem_exigir_tipo_de_caractere(password):
    assert weakness(password, "ana.souza", min_length=8) is None


def test_a_lista_de_senhas_comuns_esta_no_formato_que_a_regra_compara():
    entries = COMMON_FILE.read_text(encoding="utf-8").splitlines()
    assert len(entries) == len(set(entries)) > 3000
    assert all(len(e) >= 8 and e == e.casefold() for e in entries)


def service(store, **changes) -> AccessService:
    settings = AccessSettings(
        store=store,
        clock=FakeClock(),
        password_log_n=4,
        min_password_length=8,
        strong_passwords=True,
    )
    return AccessService(replace(settings, **changes))


def reasons(store) -> list[object]:
    return [e.event.detail.get("reason") for e in asyncio.run(audit(store))]


def audit(store):
    return store.list_audit(since=None, until=None, username=None, before_id=None, limit=50)


def test_fr013_o_motivo_da_troca_forcada_fica_no_registro_uma_vez():
    store = StrongAccessStore()
    store.seed_account("ana.souza", "senha123")
    access = service(store)
    for _ in range(2):  # sair sem trocar e voltar: continua pendente, sem novo motivo
        logged = asyncio.run(access.login("ana.souza", "senha123"))
        assert logged.account.must_change_password is True
    assert sorted(map(str, reasons(store))) == ["None", "weak-password"]


def test_fr013_troca_em_outro_aparelho_no_mesmo_instante_vence():
    store = StrongAccessStore()
    account = store.seed_account("ana.souza", "senha123")
    changed = store.seed_account("outra", "bolo de fubá quente").password_hash
    original = store.require_password_change

    async def meanwhile(account_id, *, seen_hash):
        store.accounts[account.id] = replace(account, password_hash=changed)
        return await original(account_id, seen_hash=seen_hash)

    store.require_password_change = meanwhile
    logged = asyncio.run(service(store).login("ana.souza", "senha123"))
    assert logged.account.must_change_password is False
    assert store.accounts[account.id].password_hash == changed  # a senha nova não foi desfeita
    assert reasons(store) == [None]


def test_sem_a_regra_nova_nada_muda():
    store = StrongAccessStore()
    store.seed_account("ana.souza", "senha123")
    access = service(store, strong_passwords=False, min_password_length=6)
    logged = asyncio.run(access.login("ana.souza", "senha123"))
    assert logged.account.must_change_password is False
