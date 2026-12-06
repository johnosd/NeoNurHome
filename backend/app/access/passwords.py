"""Hash e verificação de senha com scrypt da biblioteca padrão (sem dependência nova).

Formato: `scrypt$<log2 N>$<r>$<p>$<salt b64>$<hash b64>`. Os parâmetros viajam no hash, então o
custo pode subir depois sem invalidar senhas antigas. CPU-bound (~330 ms com N=2^15 e p=3):
o serviço as executa em `asyncio.to_thread`.
"""

import base64
import hashlib
import hmac
import secrets
import unicodedata

DEFAULT_LOG_N = 15  # N=2^15, r=8, p=3 (equivalência OWASP); 32 MiB; testes usam valor baixo
MAX_PASSWORD_LENGTH = 128
_R = 8
_P = 3
_DKLEN = 32


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _derive(password: str, salt: bytes, log_n: int, r: int, p: int) -> bytes:
    n = 1 << log_n
    # NFKC: o mesmo texto digitado por teclados diferentes gera a mesma senha.
    secret = unicodedata.normalize("NFKC", password).encode("utf-8")
    return hashlib.scrypt(secret, salt=salt, n=n, r=r, p=p, maxmem=128 * n * r * 2, dklen=_DKLEN)


def hash_password(password: str, *, log_n: int = DEFAULT_LOG_N) -> str:
    if not 4 <= log_n <= 20:
        raise ValueError("invalid-cost")
    salt = secrets.token_bytes(16)
    return f"scrypt${log_n}${_R}${_P}${_b64(salt)}${_b64(_derive(password, salt, log_n, _R, _P))}"


def verify_password(password: str, encoded: str) -> bool:
    """Falso para qualquer formato inválido; comparação em tempo constante."""
    try:
        scheme, log_n, r, p, salt, expected = encoded.split("$")
        if scheme != "scrypt":
            return False
        actual = _derive(password, base64.b64decode(salt), int(log_n), int(r), int(p))
        return hmac.compare_digest(actual, base64.b64decode(expected))
    except ValueError, TypeError:
        return False
