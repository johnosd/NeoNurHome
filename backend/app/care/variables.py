"""Regras puras das variáveis de cuidado (015): validar, resolver, salvar no modelo e vincular.

Sem FastAPI e sem banco. Regras em .sdd/specs/015-variaveis-cuidado/logic/variables.md; a
validação tem espelho na tela (`frontend/src/features/care/variables/variable.ts`) e os dois
lados rodam `backend/tests/fixtures/variable_cases_015.json`.
"""

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, replace
from datetime import time
from decimal import Decimal
from typing import Any

from app.care.definitions import (
    MIN_OPTIONS,
    DefinitionError,
    name_key,
    number_view,
    parse_definition,
)
from app.care.models import CHOICE_TYPES, NUMERIC_TYPES, Definition, FieldDef
from app.care.variable_models import (
    NewObservation,
    VariableContent,
    VariableOption,
    VariableRecord,
)
from app.care.variable_store import VariableStore

MAX_CODE = 60
Links = Mapping[tuple[str, str], str]  # (template_id, field_key) -> código


# Validar e nomear (§1) ---------------------------------------------------------------------------
def code_of(name: str) -> str:
    """Código estável a partir do nome; a repetição (`_2`, `_3`) é resolvida pelo store."""
    return re.sub(r"[^a-z0-9]+", "_", name_key(name))[:MAX_CODE].strip("_") or "variavel"


def _options(raw: Any) -> list[VariableOption]:
    if not isinstance(raw, list):
        raise DefinitionError("variable.options", "invalid" if raw is not None else "options-count")
    found = []
    for item in raw:
        active = item.get("active", True) if isinstance(item, Mapping) else None
        if not isinstance(active, bool):
            raise DefinitionError("variable.options", "invalid")
        found.append(VariableOption(item.get("label"), active))  # o rótulo é conferido abaixo
    return found


def parse_variable(raw: Any) -> VariableContent:
    """Valida com as MESMAS regras de um campo da 010. Levanta `DefinitionError` com o caminho
    `variable.<atributo>`."""
    if not isinstance(raw, Mapping):
        raise DefinitionError("variable", "invalid")
    choice = raw.get("type") in CHOICE_TYPES
    options = _options(raw.get("options")) if choice else []
    field = {
        "key": "v",
        "label": raw.get("name"),
        "type": raw.get("type"),
        "unit": raw.get("unit"),
        "min": raw.get("min"),
        "max": raw.get("max"),
        "options": [o.label for o in options],
    }
    try:
        parsed = parse_definition({"name": "v", "fields": [field]}).fields[0]
    except DefinitionError as error:
        part = error.field.rpartition(".")[2]
        raise DefinitionError(
            f"variable.{'name' if part == 'label' else part}", error.reason
        ) from None
    if choice and sum(o.active for o in options) < MIN_OPTIONS:
        raise DefinitionError("variable.options", "options-count")
    return VariableContent(
        name=parsed.label,
        name_key=name_key(parsed.label),
        type=parsed.type,
        unit=parsed.unit,
        min=parsed.min,
        max=parsed.max,
        options=tuple(
            VariableOption(label, option.active)
            for label, option in zip(parsed.options, options, strict=True)
        ),
    )


def content_view(content: VariableContent) -> dict[str, Any]:
    return {
        "name": content.name,
        "type": content.type,
        "unit": content.unit,
        "min": number_view(content.min),
        "max": number_view(content.max),
        "options": [{"label": o.label, "active": o.active} for o in content.options],
    }


def change_summary(before: VariableContent, after: VariableContent) -> dict[str, Any]:
    """O que mudou, para o histórico (§4)."""
    changed = {
        "name": before.name != after.name,
        "type": before.type != after.type,
        "unit": before.unit != after.unit,
        "range": (before.min, before.max) != (after.min, after.max),
        "options": before.options != after.options,
    }
    return {"changed": [key for key, value in changed.items() if value]}


# Resolver (§2) -----------------------------------------------------------------------------------
def _recorded(value: Any) -> frozenset[str]:
    """Alternativas já presentes no registro: continuam válidas mesmo desativadas (FR-007)."""
    if isinstance(value, str):
        return frozenset({value})
    return frozenset(value) if isinstance(value, list) else frozenset()


def _inherit(field: FieldDef, variable: VariableRecord, value: Any = None) -> FieldDef:
    """O campo com os atributos da variável. O tipo é do campo: um inteiro vinculado a uma
    variável decimal continua inteiro."""
    content, kept = variable.content, _recorded(value)
    return replace(
        field,
        variable=variable.code,
        label=content.name,
        unit=content.unit,
        min=content.min,
        max=content.max,
        options=tuple(o.label for o in content.options if o.active or o.label in kept),
    )


@dataclass(frozen=True, slots=True)
class Catalog:
    """Fotografia das variáveis e dos vínculos em vigor, lida uma vez por operação."""

    variables: Mapping[str, VariableRecord]
    links: Links

    @classmethod
    async def load(cls, store: VariableStore) -> Catalog:
        return cls({v.code: v for v in await store.list_variables()}, await store.links())

    def effective(self, field: FieldDef, template_id: str | None) -> str | None:
        """Variável em vigor: a gravada no campo, senão a do vínculo, senão nenhuma (D-003)."""
        if field.variable is not None or template_id is None:
            return field.variable
        return self.links.get((template_id, field.key))

    def resolve(
        self,
        definition: Definition,
        template_id: str | None,
        values: Mapping[str, Any] | None = None,
    ) -> Definition:
        """Definição como vale agora (D-002). `values` só na tarefa concluída."""
        recorded = values or {}
        fields = []
        for field in definition.fields:
            variable = self.variables.get(self.effective(field, template_id) or "")
            if variable is not None:
                field = _inherit(field, variable, recorded.get(field.key))
            fields.append(field)
        return replace(definition, fields=tuple(fields))

    def linked_from(self, definition: Definition, template_id: str) -> dict[str, str]:
        """Chave -> nome do campo livre GRAVADO, para os campos cuja variável vem de vínculo.
        É o que permite à tela oferecer "Trocar variável" (ajuste de 2026-12-11)."""
        return {
            f.key: f.label
            for f in definition.fields
            if f.variable is None and (template_id, f.key) in self.links
        }

    # Salvar no modelo (§3) -----------------------------------------------------------------------
    def bind(self, raw: Mapping[str, Any], current: Definition | None = None) -> Definition:
        """Valida a definição enviada, com os campos de variável já herdados. `current` é a
        definição RESOLVIDA da versão atual (None ao criar). Levanta `DefinitionError`."""
        raw_fields = raw.get("fields") if isinstance(raw, Mapping) else None
        if not isinstance(raw_fields, list):
            return parse_definition(raw)
        known = {f.key: f for f in current.fields} if current is not None else {}
        codes: list[str | None] = []
        checked: list[Any] = []
        for index, item in enumerate(raw_fields):
            code = item.get("variable") if isinstance(item, Mapping) else None
            key = item.get("key") if isinstance(item, Mapping) else None
            old = known.get(key) if isinstance(key, str) else None
            reason = self._refusal(code, old, codes)
            if reason is not None:
                raise DefinitionError(f"fields.{index}.variable", reason)
            codes.append(code)
            # Nome, tipo, unidade, faixa e alternativas da tela não valem num campo de variável.
            checked.append(item if code is None else {**item, "label": code, "type": "text"})
        parsed = parse_definition({**raw, "fields": checked})
        fields = []
        for field, code in zip(parsed.fields, codes, strict=True):
            if code is not None:
                variable = self.variables[code]
                old = known.get(field.key)
                kind = old.type if old is not None else variable.content.type
                field = _inherit(replace(field, type=kind), variable)
            fields.append(field)
        return replace(parsed, fields=tuple(fields))

    def _refusal(self, code: Any, old: FieldDef | None, seen: list[str | None]) -> str | None:
        if old is not None and code != old.variable:
            return "variable-changed"  # a chave guarda o sentido (D-004)
        if code is None:
            return None
        variable = self.variables.get(code) if isinstance(code, str) else None
        if variable is None:
            return "unknown-variable"
        if code in seen:
            return "duplicate-variable"
        if old is None and not variable.active:
            return "inactive-variable"
        return None


def stored(bound: Definition, current: Definition) -> Definition:
    """O que gravar como versão nova. Campo cuja chave é livre na versão gravada continua livre,
    com o conteúdo original: a variável dele vem do vínculo, que pode ser refeito (D-005)."""
    free = {f.key: f for f in current.fields if f.variable is None}
    fields = []
    for field in bound.fields:
        original = free.get(field.key)
        if original is not None and field.variable is not None:
            field = replace(original, group=field.group, required=field.required)
        fields.append(field)
    return replace(bound, fields=tuple(fields))


# Observações (logic/observations.md §1) ----------------------------------------------------------
def observations_of(
    resolved: Definition,
    recorded: Definition,
    values: Mapping[str, Any],
    alerts: Mapping[str, str],
    *,
    only: Iterable[str] | None = None,
) -> list[NewObservation]:
    """Uma linha por valor, na ordem dos campos, com a fotografia da definição `resolved`.
    `recorded` é a versão gravada do modelo: diz se a variável veio do vínculo. `None` (vazio)
    não gera linha; `False` é um valor."""
    linked = {f.key for f in recorded.fields if f.variable is None}
    wanted = None if only is None else set(only)
    found: list[NewObservation] = []
    for field in resolved.fields:
        value = values.get(field.key)
        if value is None or (wanted is not None and field.key not in wanted):
            continue
        base: dict[str, Any] = {
            "field_key": field.key,
            "field_label": field.label,
            "field_type": field.type,
            "variable": field.variable,
            "via_link": field.variable is not None and field.key in linked,
            "unit": field.unit,
            "range_min": field.min,
            "range_max": field.max,
            "alert": alerts.get(field.key),
        }
        if field.type in NUMERIC_TYPES:
            found.append(NewObservation(**base, kind="number", number=Decimal(str(value))))
        elif field.type == "yesno":
            found.append(NewObservation(**base, kind="yesno", flag=value))
        elif field.type == "time":
            found.append(NewObservation(**base, kind="time", moment=time.fromisoformat(value)))
        elif field.type in CHOICE_TYPES:
            options = value if isinstance(value, list) else [value]
            found += [NewObservation(**base, kind="option", text=option) for option in options]
        else:
            found.append(NewObservation(**base, kind="text", text=value))
    return found


# Vincular (§5) -----------------------------------------------------------------------------------
def link_refusal(
    versions: Iterable[Definition],
    template_id: str,
    key: str,
    variable: VariableRecord,
    links: Links,
    *,
    unit_confirmed: bool = False,
) -> str | None:
    """Motivo para não ligar a chave à variável, olhando TODAS as versões em que ela aparece."""
    having = [d for d in versions if any(f.key == key for f in d.fields)]
    mine = [f for d in having for f in d.fields if f.key == key]
    others = [f for d in having for f in d.fields if f.key != key]
    content = variable.content
    if any(f.variable is not None for f in mine):
        return "not-free"
    if not variable.active:
        return "inactive"
    if any(
        f.type != content.type and (f.type, content.type) != ("integer", "decimal") for f in mine
    ):
        return "type"
    if any((f.variable or links.get((template_id, f.key))) == variable.code for f in others):
        return "duplicate"
    if any(f.unit is not None and f.unit != content.unit for f in mine):
        return "unit"
    if content.unit is not None and any(f.unit is None for f in mine) and not unit_confirmed:
        return "unit-unconfirmed"
    labels = {o.label for o in content.options}
    if any(not set(f.options) <= labels for f in mine):
        return "options"
    return None
