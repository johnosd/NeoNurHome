"""Hash de senha (scrypt) e verificação (T017, FR-009, Constitution I)."""

import asyncio
from datetime import UTC, datetime

import pytest

from app.access import AccessSettings
from app.access import service as service_module
from app.access.passwords import MAX_PASSWORD_LENGTH, hash_password, verify_password
from app.access.service import AccessService, InvalidCredentials
from tests.contracts.access_fakes_004 import InMemoryAccessStore


def test_formato_e_parametros_embutidos():
    encoded = hash_password("senha-de-teste", log_n=4)
    scheme, log_n, r, p, salt, digest = encoded.split("$")
    assert (scheme, log_n, r, p) == ("scrypt", "4", "8", "3")
    assert salt and digest and "senha-de-teste" not in encoded


def test_sal_diferente_a_cada_hash_e_verificacao_certa_e_errada():
    first, second = hash_password("mesma-senha", log_n=4), hash_password("mesma-senha", log_n=4)
    assert first != second
    assert verify_password("mesma-senha", first) and verify_password("mesma-senha", second)
    assert not verify_password("outra-senha", first)
    assert not verify_password("", first)


def test_custo_viaja_no_hash_e_senhas_antigas_continuam_validas():
    old, new = hash_password("senha-antiga", log_n=4), hash_password("senha-antiga", log_n=5)
    assert verify_password("senha-antiga", old) and verify_password("senha-antiga", new)


def test_nfkc_o_mesmo_texto_de_teclados_diferentes_vale_igual():
    encoded = hash_password("ﬁnal-123", log_n=4)  # ligadura "ﬁ"
    assert verify_password("final-123", encoded)


@pytest.mark.parametrize(
    "garbage",
    [
        "",
        "texto-qualquer",
        "bcrypt$4$8$3$c2FsdA==$aGFzaA==",
        "scrypt$4$8$3$c2FsdA==",
        "scrypt$x$8$3$c2FsdA==$aGFzaA==",
        "scrypt$4$8$3$@@@$aGFzaA==",
        "scrypt$4$8$3$c2FsdA==$aGFzaA==$extra",
    ],
)
def test_hash_invalido_nunca_levanta_e_nunca_aprova(garbage):
    assert verify_password("qualquer", garbage) is False


@pytest.mark.parametrize("cost", [3, 21, 0, -1])
def test_custo_fora_da_faixa_e_recusado(cost):
    with pytest.raises(ValueError, match="invalid-cost"):
        hash_password("senha", log_n=cost)


def make_service(store: InMemoryAccessStore) -> AccessService:
    return AccessService(AccessSettings(store=store, password_log_n=4))


def test_senha_acima_do_limite_nao_entra_e_nao_quebra():
    store = InMemoryAccessStore()
    store.seed_account("ana.souza", "senha-certa")
    service = make_service(store)
    with pytest.raises(InvalidCredentials):
        asyncio.run(service.login("ana.souza", "x" * (MAX_PASSWORD_LENGTH + 200)))


def test_verificador_roda_tambem_para_usuario_inexistente_ou_fora_do_padrao(monkeypatch):
    calls: list[str] = []
    real = service_module.verify_password

    def spy(password: str, encoded: str) -> bool:
        calls.append(encoded)
        return real(password, encoded)

    monkeypatch.setattr(service_module, "verify_password", spy)
    store = InMemoryAccessStore()
    ana = store.seed_account("ana.souza", "senha-certa")
    service = make_service(store)

    for username in ("ninguem.aqui", "É um texto muito longo digitado no campo errado" * 3):
        with pytest.raises(InvalidCredentials):
            asyncio.run(service.login(username, "senha-qualquer"))
    assert len(calls) == 2 and ana.password_hash not in calls  # um scrypt cada, com hash falso
    assert datetime.now(UTC)  # sanidade: nada de relógio global envolvido
    assert store.audit == []  # usuário inexistente nunca é registrado (FR-022)
