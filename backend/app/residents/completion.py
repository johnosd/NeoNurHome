"""Percentual de preenchimento e itens essenciais do cadastro (008). Módulo puro.

Regra em .sdd/specs/008-residentes-celular/logic/completion.md. O percentual conta os mesmos
25 itens para todos os perfis; a saída traz só números e chaves de item visíveis, nunca valores.
ESPELHO em `frontend/src/features/residents/completion.ts` (contagem ao vivo na edição),
conferido pelos casos de `backend/tests/fixtures/completion_cases_008.json`.
"""

from collections.abc import Mapping
from typing import Any, Final

# Os 25 itens que contam no percentual, por seção (spec FR-026).
COUNTED: Final[dict[str, tuple[str, ...]]] = {
    "personal": ("photo", "name", "birthDate", "cpf", "sex", "maritalStatus", "address"),
    "health": (
        "dependency",
        "healthStatus",
        "allergies",
        "clinicalHistory",
        "sleep",
        "eatingHabits",
        "swallowingDifficulty",
    ),
    "contacts": ("contactName", "contactRelationship", "contactPhone"),
    "admission": (
        "admissionDate",
        "room",
        "origin",
        "arrival",
        "informant",
        "admissionReason",
        "monthlyFee",
        "paymentDay",
    ),
    "files": (),
}
TOTAL: Final = sum(len(items) for items in COUNTED.values())

# Itens essenciais, na ordem em que aparecem em `missing` (spec FR-027).
# "contact" = um mesmo responsável com nome e telefone.
ESSENTIALS: Final = (
    "photo",
    "name",
    "birthDate",
    "cpf",
    "address",
    "room",
    "admissionDate",
    "dependency",
    "allergies",
    "contact",
)
# Itens de visibilidade que cobrem cada essencial (o perfil "vê" o essencial se vê todos).
_COVERS: Final[dict[str, frozenset[str]]] = {
    "contact": frozenset({"contactName", "contactPhone"}),
}

NOT_INFORMED: Final = "Não informado"
ALLERGY_FILLED: Final = frozenset({"Nenhuma alergia relatada", "Alergias informadas"})
_CONTACT_SUB: Final = {
    "contactName": "name",
    "contactRelationship": "relationship",
    "contactPhone": "phone",
}


def _has(value: Any) -> bool:
    if value is None:
        return False
    if isinstance(value, str):
        text = value.strip()
        return bool(text) and text != NOT_INFORMED
    if isinstance(value, list | tuple | dict):
        return bool(value)
    return True


def _contacts(data: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    return [c for c in data.get("contacts") or () if isinstance(c, Mapping)]


def is_filled(item: str, data: Mapping[str, Any], *, has_photo: bool) -> bool:
    if item == "photo":
        return has_photo
    if item == "allergies":
        return data.get("allergyStatus") in ALLERGY_FILLED
    if item == "clinicalHistory":
        return _has(data.get("clinicalHistory")) or _has(data.get("clinicalHistoryNotes"))
    if item == "address":
        address = data.get("address")
        if not isinstance(address, Mapping):
            return False
        return all(_has(address.get(key)) for key in ("street", "number", "city", "state"))
    if item in _CONTACT_SUB:
        sub = _CONTACT_SUB[item]
        return any(_has(contact.get(sub)) for contact in _contacts(data))
    return _has(data.get(item))


def _essential_ok(item: str, data: Mapping[str, Any], *, has_photo: bool) -> bool:
    if item == "contact":
        return any(_has(c.get("name")) and _has(c.get("phone")) for c in _contacts(data))
    return is_filled(item, data, has_photo=has_photo)


def _percent(filled: int) -> int:
    return (200 * filled + TOTAL) // (2 * TOTAL)  # metade para cima, sem ponto flutuante


def _missing(data: Mapping[str, Any], has_photo: bool) -> list[str]:
    return [e for e in ESSENTIALS if not _essential_ok(e, data, has_photo=has_photo)]


def completion(
    data: Mapping[str, Any], *, has_photo: bool, hidden: frozenset[str]
) -> dict[str, Any]:
    """Percentual, essencial e seções; formato em contracts/residents-api-008.md."""
    filled = {
        item: is_filled(item, data, has_photo=has_photo)
        for items in COUNTED.values()
        for item in items
    }
    missing = _missing(data, has_photo)

    def visible(essential: str) -> bool:
        return not (_COVERS.get(essential, frozenset({essential})) & hidden)

    return {
        "percent": _percent(sum(filled.values())),
        "incomplete": bool(missing),
        "missing": [e for e in missing if visible(e)],
        "missingHidden": sum(1 for e in missing if not visible(e)),
        "sections": {
            section: {
                "filled": sum(filled[i] for i in items),
                "total": len(items),
                "hiddenFilled": sum(filled[i] for i in items if i in hidden),
            }
            for section, items in COUNTED.items()
        },
    }


def summary(data: Mapping[str, Any], *, has_photo: bool) -> dict[str, Any]:
    """`{percent, incomplete}` da lista; igual para todos os perfis."""
    filled = sum(
        is_filled(item, data, has_photo=has_photo) for items in COUNTED.values() for item in items
    )
    return {"percent": _percent(filled), "incomplete": bool(_missing(data, has_photo))}
