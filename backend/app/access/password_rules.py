"""Regra da senha da equipe (021, FR-009 a FR-013). Pura: sem rede, sem banco e sem log.

Regras e ordem dos códigos em .sdd/specs/021-preparacao-dados-reais/logic/passwords.md.

`common_passwords.txt` tem as senhas de 8 ou mais caracteres de
`Passwords/Common-Credentials/xato-net-10-million-passwords-10000.txt`, do SecLists
(https://github.com/danielmiessler/SecLists, commit c205c36, Copyright (c) 2018 Daniel Miessler,
licença MIT), somadas a termos comuns no Brasil. Com 5 tentativas a cada 15 minutos, as mais usadas
são as que importam. O arquivo é só comparado: nada dele é mostrado em tela ou log.
"""

import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Literal, Protocol

Weakness = Literal[
    "password-too-short", "password-username", "password-sequence", "password-common"
]

COMMON_FILE = Path(__file__).with_name("common_passwords.txt")
KEYBOARD_ROWS = ("1234567890", "qwertyuiop", "asdfghjklç", "zxcvbnm,.;/")
MAX_BLOCK = 4


class PasswordChangeStore(Protocol):
    """Complemento do `AccessStore` (congelado pela 004), usado só com `strong_passwords`."""

    async def require_password_change(self, account_id: str, *, seen_hash: str) -> bool:
        """Marca a troca pendente SÓ se o hash ainda é `seen_hash`; devolve se marcou.

        Nunca regrava o hash: uma troca de senha simultânea não pode ser desfeita (R-003).
        """
        ...


def weakness(password: str, username: str, *, min_length: int) -> Weakness | None:
    """Motivo da recusa, ou None se a senha serve."""
    if len(password) < min_length:
        return "password-too-short"
    text = _fold(password)
    if _plain(text) == _plain(_fold(username)):
        return "password-username"
    if _is_sequence(text):
        return "password-sequence"
    if text in _common():
        return "password-common"
    return None


def _fold(text: str) -> str:
    return unicodedata.normalize("NFKC", text).casefold()


def _plain(text: str) -> str:
    return text.translate({ord(mark): None for mark in ".-_"})


def _is_sequence(text: str) -> bool:
    """A senha INTEIRA é repetição, sequência ou trecho do teclado; dentro de uma frase, serve."""
    for size in range(1, MAX_BLOCK + 1):
        if len(text) >= 2 * size and text == (text[:size] * len(text))[: len(text)]:
            return True
    steps = {ord(after) - ord(before) for before, after in zip(text, text[1:], strict=False)}
    if steps in ({1}, {-1}):
        return True
    return any(text in row or text in row[::-1] for row in KEYBOARD_ROWS)


@lru_cache(maxsize=1)
def _common() -> frozenset[str]:
    return frozenset(COMMON_FILE.read_text(encoding="utf-8").splitlines())
