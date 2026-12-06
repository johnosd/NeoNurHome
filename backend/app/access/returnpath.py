"""Destino de retorno após a entrada: só caminhos internos `/app…` (contrato de API, R-007).

ESPELHO de `frontend/src/features/access/returnPath.ts`: as duas implementações devem ter os
mesmos casos de teste. Qualquer valor fora da regra vira `/app`.
"""

import re

DEFAULT_RETURN = "/app"
MAX_LENGTH = 512
# Um segmento "/app" completo: fim, "/", "?" ou "#" logo depois (evita "/appx" e "/application").
_ROOT = re.compile(r"/app(?:[/?#]|$)")
_ENCODED_DANGER = re.compile(r"%(?:2e|2f|5c)", re.IGNORECASE)


def safe_return_path(value: str | None) -> str:
    if not value or len(value) > MAX_LENGTH or not _ROOT.match(value):
        return DEFAULT_RETURN
    if "//" in value or "\\" in value or ":" in value or ".." in value:
        return DEFAULT_RETURN
    if _ENCODED_DANGER.search(value):
        return DEFAULT_RETURN
    if any(ord(char) < 32 or ord(char) > 126 for char in value):  # controle e não ASCII
        return DEFAULT_RETURN
    return value
