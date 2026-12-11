"""Regras puras de um modelo de cuidado (010): validação, normalização, comparação e resumo.

Sem FastAPI e sem banco. Regras em .sdd/specs/010-catalogo-cuidados/logic/catalog.md; o espelho
da tela é `frontend/src/features/care/definition.ts` (mantenha os dois em sincronia). Os dois
lados rodam `backend/tests/fixtures/care_definition_cases_010.json`.
"""

import re
import unicodedata
from collections.abc import Mapping
from decimal import Decimal, InvalidOperation
from typing import Any

from app.care.models import CHOICE_TYPES, FIELD_TYPES, NUMERIC_TYPES, Definition, FieldDef

MAX_NAME = 100
MAX_DESCRIPTION = 500
MAX_FIELDS = 40
MAX_LABEL = 100
MAX_UNIT = 30
MAX_GROUP = 80
MIN_OPTIONS = 2
MAX_OPTIONS = 30
MAX_OPTION = 80
MAX_MAGNITUDE = "99999999.99"  # decimal(10,2)

KEY_PATTERN = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,47}")
_LIMIT = Decimal(MAX_MAGNITUDE)


class DefinitionError(ValueError):
    """Entrada inválida. `field` é o caminho (ex.: `fields.2.max`); `reason`, o código."""

    def __init__(self, field: str, reason: str) -> None:
        super().__init__(f"{field}: {reason}")
        self.field = field
        self.reason = reason


def clean(text: str) -> str:
    """Espaços internos reduzidos a um, sem bordas."""
    return " ".join(text.split())


def name_key(name: str) -> str:
    """Sem acentos, minúsculo (casefold), espaços internos únicos, sem bordas."""
    decomposed = unicodedata.normalize("NFKD", name)
    bare = "".join(c for c in decomposed if not unicodedata.combining(c))
    return clean(bare.casefold())


def _text(raw: Any, path: str, limit: int, *, required: bool, collapse: bool = True) -> str | None:
    if raw is None:
        if required:
            raise DefinitionError(path, "required")
        return None
    if not isinstance(raw, str):
        raise DefinitionError(path, "invalid")
    value = clean(raw) if collapse else raw.strip()
    if not value:
        if required:
            raise DefinitionError(path, "required")
        return None
    if len(value) > limit:
        raise DefinitionError(path, "too-long")
    return value


def _number(raw: Any, path: str, field_type: str) -> Decimal | None:
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return None
    if isinstance(raw, bool) or not isinstance(raw, int | float | str):
        raise DefinitionError(path, "invalid")
    text = raw.strip().replace(",", ".") if isinstance(raw, str) else str(raw)
    try:
        value = Decimal(text)
    except InvalidOperation:
        raise DefinitionError(path, "invalid") from None
    if not value.is_finite() or abs(value) > _LIMIT:
        raise DefinitionError(path, "invalid")
    if field_type == "integer" and value != value.to_integral_value():
        raise DefinitionError(path, "not-integer")
    exponent = value.normalize().as_tuple().exponent
    if isinstance(exponent, int) and exponent < -2:
        raise DefinitionError(path, "decimal-places")
    return value


def _options(raw: Any, path: str) -> tuple[str, ...]:
    if raw is None:
        raw = []
    if not isinstance(raw, list):
        raise DefinitionError(path, "invalid")
    found: list[str] = []
    keys: set[str] = set()
    for item in raw:
        if not isinstance(item, str):
            raise DefinitionError(path, "invalid")
        value = clean(item)
        if not value:
            raise DefinitionError(path, "option-empty")
        if len(value) > MAX_OPTION:
            raise DefinitionError(path, "too-long")
        key = name_key(value)
        if key in keys:
            raise DefinitionError(path, "option-duplicate")
        keys.add(key)
        found.append(value)
    if not MIN_OPTIONS <= len(found) <= MAX_OPTIONS:
        raise DefinitionError(path, "options-count")
    return tuple(found)


def _field(raw: Any, index: int) -> FieldDef:
    base = f"fields.{index}"
    if not isinstance(raw, Mapping):
        raise DefinitionError(base, "invalid")
    key = raw.get("key")
    if not isinstance(key, str) or not KEY_PATTERN.fullmatch(key):
        raise DefinitionError(f"{base}.key", "invalid-key")
    label = _text(raw.get("label"), f"{base}.label", MAX_LABEL, required=True)
    field_type = raw.get("type")
    if field_type not in FIELD_TYPES:
        raise DefinitionError(f"{base}.type", "invalid-type")
    unit = _text(raw.get("unit"), f"{base}.unit", MAX_UNIT, required=False)
    group = _text(raw.get("group"), f"{base}.group", MAX_GROUP, required=False)
    required = raw.get("required", False)
    if required is None:
        required = False
    if not isinstance(required, bool):
        raise DefinitionError(f"{base}.required", "invalid")
    low = high = None
    if field_type in NUMERIC_TYPES:
        low = _number(raw.get("min"), f"{base}.min", field_type)
        high = _number(raw.get("max"), f"{base}.max", field_type)
        if low is not None and high is not None and low > high:
            raise DefinitionError(f"{base}.min", "min-max")
    options: tuple[str, ...] = ()
    if field_type in CHOICE_TYPES:
        options = _options(raw.get("options"), f"{base}.options")
    assert label is not None
    return FieldDef(
        key=key,
        label=label,
        type=field_type,
        unit=unit,
        group=group,
        required=required,
        min=low,
        max=high,
        options=options,
    )


def parse_definition(raw: Mapping[str, Any]) -> Definition:
    """Valida e normaliza a definição enviada pela API. Levanta `DefinitionError`."""
    if not isinstance(raw, Mapping):
        raise DefinitionError("definition", "invalid")
    name = _text(raw.get("name"), "name", MAX_NAME, required=True)
    description = _text(
        raw.get("description"), "description", MAX_DESCRIPTION, required=False, collapse=False
    )
    fields = raw.get("fields")
    if fields is None:
        raise DefinitionError("fields", "no-fields")
    if not isinstance(fields, list):
        raise DefinitionError("fields", "invalid")
    if not fields:
        raise DefinitionError("fields", "no-fields")
    if len(fields) > MAX_FIELDS:
        raise DefinitionError("fields", "too-many-fields")
    parsed: list[FieldDef] = []
    seen: set[str] = set()
    for index, item in enumerate(fields):
        field = _field(item, index)
        if field.key in seen:
            raise DefinitionError(f"fields.{index}.key", "duplicate-key")
        seen.add(field.key)
        parsed.append(field)
    assert name is not None
    return Definition(
        name=name, name_key=name_key(name), description=description, fields=tuple(parsed)
    )


def same_content(a: Definition, b: Definition) -> bool:
    """True se salvar `b` sobre `a` não muda nada (não cria versão, FR-026)."""
    return a.name == b.name and a.description == b.description and a.fields == b.fields


def summarize(before: Definition, after: Definition) -> dict[str, Any]:
    """Resumo das mudanças para o histórico (FR-031), comparando os campos por `key`."""
    old = {f.key: f for f in before.fields}
    new = {f.key: f for f in after.fields}
    common_before = [f.key for f in before.fields if f.key in new]
    common_after = [f.key for f in after.fields if f.key in old]
    return {
        "added": [f.label for f in after.fields if f.key not in old],
        "removed": [f.label for f in before.fields if f.key not in new],
        "changed": [f.label for f in after.fields if f.key in old and old[f.key] != f],
        "reordered": common_before != common_after,
        "renamed": before.name != after.name,
        "description": before.description != after.description,
    }


def number_view(value: Decimal | None) -> int | float | None:
    if value is None:
        return None
    return int(value) if value == value.to_integral_value() else float(value)


def field_view(field: FieldDef) -> dict[str, Any]:
    return {
        "key": field.key,
        "label": field.label,
        "type": field.type,
        "unit": field.unit,
        "group": field.group,
        "required": field.required,
        "min": number_view(field.min),
        "max": number_view(field.max),
        "options": list(field.options),
        # 015: só quando há variável; sem a chave = campo livre
        **({} if field.variable is None else {"variable": field.variable}),
    }


def definition_view(definition: Definition) -> dict[str, Any]:
    """Forma pública (camelCase) de contracts/care-api.md."""
    return {
        "name": definition.name,
        "description": definition.description,
        "fields": [field_view(f) for f in definition.fields],
    }
