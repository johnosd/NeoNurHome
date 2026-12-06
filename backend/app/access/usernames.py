"""Nome de usuário: normalização e padrão (FR-007). Espelhado em frontend/src/features/access/."""

import re

USERNAME_PATTERN = re.compile(r"[a-z0-9][a-z0-9._-]{2,31}")


def normalize_username(raw: str) -> str | None:
    """Minúsculas e sem espaços nas pontas. Devolve None se não segue o padrão (sem acentos)."""
    value = raw.strip().lower()
    return value if USERNAME_PATTERN.fullmatch(value) else None
