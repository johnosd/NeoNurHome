"""Visibilidade por perfil e campo (006). Módulo puro: sem FastAPI, sem banco.

Regra central (spec FR-025 a FR-029, logic/visibility-and-history.md): um valor oculto para o
perfil não sai do servidor por nenhum caminho. Toda saída do serviço passa por aqui.
"""

from collections.abc import Iterable, Mapping
from typing import Any

from app.access.models import Role
from app.residents.catalog import ALWAYS_VISIBLE, CONFIGURABLE, FILE_CATEGORIES

HIDDEN = "hidden"  # marcador do histórico para o item oculto (sem valores)

# Subchave de cada responsável -> item de visibilidade que a cobre.
CONTACT_FIELDS: Mapping[str, str] = {
    "name": "contactName",
    "relationship": "contactRelationship",
    "phone": "contactPhone",
    "email": "contactEmail",
    "address": "contactAddress",
    "cpf": "cpf",
}
_KEY_ITEM = {
    "allergyStatus": "allergies",
    "allergies": "allergies",
    "originDetails": "origin",
    "informantName": "informant",
    "clinicalHistoryNotes": "clinicalHistory",
}


class FieldHidden(Exception):
    """O perfil tentou escrever um item que não vê (`403 field-hidden`)."""

    def __init__(self, item: str) -> None:
        super().__init__(item)
        self.item = item


def hidden_for(role: Role, rules: Mapping[Role, Iterable[str]]) -> frozenset[str]:
    """Itens ocultos para o perfil. O gestor vê tudo; `name` e `photo` nunca se ocultam."""
    if role == "gestor":
        return frozenset()
    return frozenset(rules.get(role, ())) - ALWAYS_VISIBLE


def item_of(key: str) -> str:
    """Item de visibilidade que cobre uma chave de `data` (contatos à parte)."""
    return _KEY_ITEM.get(key, key)


def is_configurable(item: str) -> bool:
    return item in CONFIGURABLE


def project_contact(contact: Mapping[str, Any], hidden: frozenset[str]) -> dict[str, Any]:
    return {
        key: value
        for key, value in contact.items()
        if key not in CONTACT_FIELDS or CONTACT_FIELDS[key] not in hidden
    }


def project(data: Mapping[str, Any], hidden: frozenset[str]) -> dict[str, Any]:
    """Cópia de `data` sem os itens ocultos (e sem os subcampos ocultos dos responsáveis)."""
    out: dict[str, Any] = {}
    for key, value in data.items():
        if key == "contacts":
            out[key] = [project_contact(contact, hidden) for contact in value or ()]
        elif item_of(key) not in hidden:
            out[key] = value
    return out


def check_writable(payload: Mapping[str, Any], hidden: frozenset[str]) -> None:
    """Levanta `FieldHidden` se o pedido toca um item oculto (mesmo com valor vazio)."""
    for key, value in payload.items():
        if key == "contacts":
            for contact in value or ():
                if not isinstance(contact, Mapping):
                    continue
                for sub in contact:
                    item = CONTACT_FIELDS.get(sub)
                    if item is not None and item in hidden:
                        raise FieldHidden(item)
        elif item_of(key) in hidden:
            raise FieldHidden(item_of(key))


def merge_contacts(
    current: Iterable[Mapping[str, Any]],
    incoming: Iterable[Mapping[str, Any]],
    hidden: frozenset[str],
) -> list[dict[str, Any]]:
    """Mescla por `id`: subcampos ocultos vêm do responsável atual de mesmo `id`.

    Responsável novo (sem `id` conhecido) nasce sem os ocultos. Os que sumiram são removidos,
    exceto aquele do qual o perfil não vê dado nenhum: omitir o que não se vê não é excluir.
    O `id` de um responsável novo é atribuído por quem chama (validação).
    """
    current, incoming = list(current), list(incoming)
    by_id = {str(c.get("id")): c for c in current if c.get("id")}
    merged: list[dict[str, Any]] = []
    for contact in incoming:
        result = dict(contact)
        previous = by_id.get(str(contact.get("id"))) if contact.get("id") else None
        if previous is not None:
            for sub, item in CONTACT_FIELDS.items():
                if item in hidden and sub in previous:
                    result[sub] = previous[sub]
        merged.append(result)
    sent = {str(c.get("id")) for c in incoming if c.get("id")}
    for position, contact in enumerate(current):
        visible = project_contact(contact, hidden)
        seen = any(value for key, value in visible.items() if key != "id")
        if not seen and str(contact.get("id")) not in sent:
            merged.insert(position, dict(contact))
    return merged


def mask_change(item: str, change: Mapping[str, Any], hidden: frozenset[str]) -> Any:
    """Um item de `changes` do histórico, como o perfil pode ver."""
    if item == "contacts":
        return {
            side: None
            if change.get(side) is None
            else [project_contact(c, hidden) for c in change[side]]
            for side in ("before", "after")
        }
    if item_of(item) in hidden:
        return HIDDEN
    return {"before": change.get("before"), "after": change.get("after")}


def mask_changes(changes: Mapping[str, Mapping[str, Any]], hidden: frozenset[str]) -> dict:
    return {item: mask_change(item, change, hidden) for item, change in changes.items()}


def visible_categories(hidden: frozenset[str]) -> tuple[str, ...]:
    return tuple(category for category in FILE_CATEGORIES if category not in hidden)
