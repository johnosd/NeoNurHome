"""Normalização e validação do cadastro de residentes (006). Módulo puro.

Regras em .sdd/specs/006-residentes-cadastro-qr/data-model.md (tabela "Forma de `data`") e no
wireframe `#resident-new`. Erros levantam `InvalidField(campo)` e NUNCA carregam o valor
(CPF, saúde e finanças não podem aparecer em mensagem nem em log).

`normalize_changes` devolve, para cada chave enviada, o valor normalizado ou `None` (= remover,
"não informado"). Chaves desconhecidas são recusadas.
"""

import re
import uuid
from collections.abc import Mapping
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any

from app.residents.catalog import ADDRESS_FIELDS, MAX_AGE_YEARS, OPTIONS, UFS

SHORT_TEXT = 120
LONG_TEXT = 4000
NAME_MAX = 200
MAX_CONTACTS = 20
MAX_INVENTORY = 200
MAX_MONTHLY_FEE = Decimal("9999999.99")
ALLERGIES_INFORMED = "Alergias informadas"

_EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
_FEE = re.compile(r"\d{1,7}(\.\d{1,2})?")
# Nome de pessoa: letras (com acento), espaço, apóstrofo, hífen e ponto (abreviação "Ana L.").
_NAME_CHARS = re.compile(r"[^\W\d_]|[ '’.\-]")

TEXT_FIELDS = {
    "preferredName": SHORT_TEXT,
    "nationality": SHORT_TEXT,
    "profession": SHORT_TEXT,
    "room": SHORT_TEXT,
    "rg": 30,
    "healthStatus": LONG_TEXT,
    "allergies": LONG_TEXT,
    "medicalNotes": LONG_TEXT,
    # Ficha de admissão do cliente (D12)
    "birthplace": SHORT_TEXT,
    "originDetails": SHORT_TEXT,
    "informantName": SHORT_TEXT,
    "admissionReason": LONG_TEXT,
    "diagnosis": LONG_TEXT,
    "previousTreatments": LONG_TEXT,
    "clinicalHistoryNotes": LONG_TEXT,
    "surgeries": LONG_TEXT,
    "prostheses": SHORT_TEXT,
    "substanceUse": LONG_TEXT,
    "sleep": LONG_TEXT,
    "eatingHabits": LONG_TEXT,
    "physicalActivity": SHORT_TEXT,
    "religiousPractices": SHORT_TEXT,
}
DATE_FIELDS = ("birthDate", "admissionDate", "monthlyFeeStart")
OPTION_FIELDS = (
    "sex",
    "maritalStatus",
    "dependency",
    "allergyStatus",
    "origin",
    "arrival",
    "informant",
    "swallowingDifficulty",
)
MULTI_OPTION_FIELDS = ("clinicalHistory",)
KNOWN = frozenset(
    {"name", "cpf", "address", "monthlyFee", "paymentDay", "contacts", "inventory"}
    | set(TEXT_FIELDS)
    | set(DATE_FIELDS)
    | set(OPTION_FIELDS)
    | set(MULTI_OPTION_FIELDS)
)


class InvalidField(Exception):
    """Valor recusado. `field` é a chave (ou `contacts.0.email`), nunca o valor."""

    def __init__(self, field: str) -> None:
        super().__init__(field)
        self.field = field


def _blank(value: Any) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def _text(value: Any, field: str, limit: int) -> str | None:
    if _blank(value):
        return None
    if not isinstance(value, str):
        raise InvalidField(field)
    text = value.strip()
    if len(text) > limit or any(ord(c) < 32 and c not in "\n\t" for c in text):
        raise InvalidField(field)
    return text


def digits(value: str) -> str:
    return re.sub(r"[.\-\s/()]", "", value)


def person_name(value: Any, field: str, limit: int = NAME_MAX) -> str | None:
    """Nome e sobrenome: só letras, espaço, apóstrofo, hífen e ponto; ao menos duas palavras."""
    text = _text(value, field, limit)
    if text is None:
        return None
    text = " ".join(text.split())
    words = [word for word in text.split(" ") if any(c.isalpha() for c in word)]
    if any(not _NAME_CHARS.fullmatch(c) for c in text) or len(words) < 2:
        raise InvalidField(field)
    return text


def cpf_valid(number: str) -> bool:
    """Dígitos verificadores do CPF (11 dígitos, sem todos iguais)."""
    if not re.fullmatch(r"\d{11}", number) or len(set(number)) == 1:
        return False
    values = [int(d) for d in number]
    for size in (9, 10):
        total = sum(values[i] * (size + 1 - i) for i in range(size))
        if (total * 10) % 11 % 10 != values[size]:
            return False
    return True


def cpf(value: Any, field: str = "cpf") -> str | None:
    """11 dígitos (aceita máscara) com dígitos verificadores corretos."""
    if _blank(value):
        return None
    if not isinstance(value, str):
        raise InvalidField(field)
    found = digits(value.strip())
    if not cpf_valid(found):
        raise InvalidField(field)
    return found


def phone(value: Any, field: str) -> str | None:
    """Telefone brasileiro com DDD: fixo com 10 dígitos (2 a 5 após o DDD) ou celular com 11 (9)."""
    if _blank(value):
        return None
    if not isinstance(value, str):
        raise InvalidField(field)
    found = digits(value.strip())
    if not re.fullmatch(r"[1-9][1-9][2-5]\d{7}|[1-9][1-9]9\d{8}", found):
        raise InvalidField(field)
    return found


def _years_before(day: date, years: int) -> date:
    try:
        return day.replace(year=day.year - years)
    except ValueError:  # 29 de fevereiro
        return day.replace(year=day.year - years, day=28)


def _date(value: Any, field: str, today: date) -> str | None:
    """Data ISO coerente: nascimento e entrada não ficam no futuro nem há mais de 120 anos."""
    if _blank(value):
        return None
    if not isinstance(value, str):
        raise InvalidField(field)
    try:
        found = date.fromisoformat(value.strip())
    except ValueError:
        raise InvalidField(field) from None
    oldest = _years_before(today, MAX_AGE_YEARS)
    latest = today + timedelta(days=366) if field == "monthlyFeeStart" else today
    if not oldest <= found <= latest:
        raise InvalidField(field)
    return found.isoformat()


def check_dates(data: Mapping[str, Any]) -> None:
    """A entrada não pode ser antes do nascimento (no `data` já mesclado)."""
    birth, admission = data.get("birthDate"), data.get("admissionDate")
    if birth and admission and admission < birth:
        raise InvalidField("admissionDate")


def _option(value: Any, field: str, options: tuple[str, ...]) -> str | None:
    if _blank(value):
        return None
    if value not in options:
        raise InvalidField(field)
    return value


def _options(value: Any, field: str, options: tuple[str, ...]) -> list[str] | None:
    """Várias marcações; guardadas na ordem do catálogo, sem repetição."""
    if _blank(value) or value == []:
        return None
    if not isinstance(value, list) or any(item not in options for item in value):
        raise InvalidField(field)
    return [option for option in options if option in value]


def _fee(value: Any) -> str | None:
    if _blank(value):
        return None
    if not isinstance(value, str | int | float) or isinstance(value, bool):
        raise InvalidField("monthlyFee")
    text = str(value).strip()
    if not _FEE.fullmatch(text):
        raise InvalidField("monthlyFee")
    try:
        amount = Decimal(text)
    except InvalidOperation:
        raise InvalidField("monthlyFee") from None
    if amount < 0 or amount > MAX_MONTHLY_FEE:
        raise InvalidField("monthlyFee")
    return f"{amount:.2f}"


def _payment_day(value: Any) -> int | None:
    if _blank(value):
        return None
    if isinstance(value, bool):
        raise InvalidField("paymentDay")
    try:
        day = int(value)
    except TypeError, ValueError:
        raise InvalidField("paymentDay") from None
    if str(day) != str(value).strip() or not 1 <= day <= 31:
        raise InvalidField("paymentDay")
    return day


def _address(value: Any, field: str) -> dict[str, str] | None:
    if _blank(value):
        return None
    if not isinstance(value, Mapping) or set(value) - set(ADDRESS_FIELDS):
        raise InvalidField(field)
    out: dict[str, str] = {}
    for key in ADDRESS_FIELDS:
        text = _text(value.get(key), f"{field}.{key}", SHORT_TEXT)
        if text is None:
            continue
        if key == "postalCode":
            text = digits(text)
            if not re.fullmatch(r"\d{8}", text):
                raise InvalidField(f"{field}.postalCode")
        elif key == "state":
            text = text.upper()
            if text not in UFS:
                raise InvalidField(f"{field}.state")
        out[key] = text
    return out or None


def _id(value: Any) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except ValueError:
        return str(uuid.uuid4())


def _contacts(value: Any) -> list[dict[str, Any]] | None:
    if _blank(value):
        return None
    if not isinstance(value, list) or len(value) > MAX_CONTACTS:
        raise InvalidField("contacts")
    allowed = {"id", "name", "relationship", "cpf", "phone", "email", "primary", "address"}
    out: list[dict[str, Any]] = []
    for index, raw in enumerate(value):
        prefix = f"contacts.{index}"
        if not isinstance(raw, Mapping) or set(raw) - allowed:
            raise InvalidField(prefix)
        contact: dict[str, Any] = {"id": _id(raw.get("id")) if raw.get("id") else ""}
        name = person_name(raw.get("name"), f"{prefix}.name", SHORT_TEXT)
        if name is not None:
            contact["name"] = name
        relationship = _text(raw.get("relationship"), f"{prefix}.relationship", SHORT_TEXT)
        if relationship is not None:
            contact["relationship"] = relationship
        number = phone(raw.get("phone"), f"{prefix}.phone")
        if number is not None:
            contact["phone"] = number
        email = _text(raw.get("email"), f"{prefix}.email", SHORT_TEXT)
        if email is not None:
            if not _EMAIL.fullmatch(email):
                raise InvalidField(f"{prefix}.email")
            contact["email"] = email
        found = cpf(raw.get("cpf"), f"{prefix}.cpf")
        if found is not None:
            contact["cpf"] = found
        address = _address(raw.get("address"), f"{prefix}.address")
        if address is not None:
            contact["address"] = address
        if raw.get("primary") not in (None, True, False):
            raise InvalidField(f"{prefix}.primary")
        if raw.get("primary"):
            contact["primary"] = True
        has_data = any(k != "id" for k in contact)
        if not has_data:
            continue  # bloco vazio é descartado, como no wireframe
        if "name" not in contact and not _hidden_name(raw):
            raise InvalidField(f"{prefix}.name")
        if not contact["id"]:
            contact["id"] = str(uuid.uuid4())
        out.append(contact)
    return out or None


def _hidden_name(raw: Mapping[str, Any]) -> bool:
    # Responsável existente cujo nome está oculto para o perfil: o nome vem da mescla.
    return bool(raw.get("id")) and "name" not in raw


def _inventory(value: Any) -> list[dict[str, Any]] | None:
    if _blank(value):
        return None
    if not isinstance(value, list) or len(value) > MAX_INVENTORY:
        raise InvalidField("inventory")
    allowed = {"id", "description", "quantity", "condition", "notes"}
    out: list[dict[str, Any]] = []
    for index, raw in enumerate(value):
        prefix = f"inventory.{index}"
        if not isinstance(raw, Mapping) or set(raw) - allowed:
            raise InvalidField(prefix)
        description = _text(raw.get("description"), f"{prefix}.description", SHORT_TEXT)
        notes = _text(raw.get("notes"), f"{prefix}.notes", SHORT_TEXT)
        condition = _option(raw.get("condition"), f"{prefix}.condition", OPTIONS["condition"])
        quantity_raw = raw.get("quantity")
        if description is None and notes is None and condition is None and _blank(quantity_raw):
            continue
        if description is None:
            raise InvalidField(f"{prefix}.description")
        if isinstance(quantity_raw, bool):
            raise InvalidField(f"{prefix}.quantity")
        try:
            quantity = int(quantity_raw)
        except TypeError, ValueError:
            raise InvalidField(f"{prefix}.quantity") from None
        if quantity < 1 or str(quantity) != str(quantity_raw).strip():
            raise InvalidField(f"{prefix}.quantity")
        item: dict[str, Any] = {
            "id": _id(raw.get("id")) if raw.get("id") else str(uuid.uuid4()),
            "description": description,
            "quantity": quantity,
        }
        if condition is not None:
            item["condition"] = condition
        if notes is not None:
            item["notes"] = notes
        out.append(item)
    return out or None


def normalize_changes(payload: Mapping[str, Any], today: date | None = None) -> dict[str, Any]:
    """Valor normalizado (ou `None` = remover) para cada chave enviada."""
    today = today or date.today()
    unknown = set(payload) - KNOWN
    if unknown:
        raise InvalidField(sorted(unknown)[0][:40])
    out: dict[str, Any] = {}
    for key, value in payload.items():
        if key == "name":
            name = person_name(value, "name")
            if name is None:
                raise InvalidField("name")
            out[key] = name
        elif key == "cpf":
            out[key] = cpf(value)
        elif key in TEXT_FIELDS:
            out[key] = _text(value, key, TEXT_FIELDS[key])
        elif key in DATE_FIELDS:
            out[key] = _date(value, key, today)
        elif key in OPTION_FIELDS:
            out[key] = _option(value, key, OPTIONS[key])
        elif key in MULTI_OPTION_FIELDS:
            out[key] = _options(value, key, OPTIONS[key])
        elif key == "address":
            out[key] = _address(value, "address")
        elif key == "monthlyFee":
            out[key] = _fee(value)
        elif key == "paymentDay":
            out[key] = _payment_day(value)
        elif key == "contacts":
            out[key] = _contacts(value)
        elif key == "inventory":
            out[key] = _inventory(value)
    return out


def apply_changes(current: Mapping[str, Any], changes: Mapping[str, Any]) -> dict[str, Any]:
    """Novo `data`: chaves com `None` saem; "Alergias informadas" é condição dos detalhes."""
    data = dict(current)
    for key, value in changes.items():
        if value is None:
            data.pop(key, None)
        else:
            data[key] = value
    if data.get("allergyStatus") != ALLERGIES_INFORMED:
        data.pop("allergies", None)
    if data.get("origin") not in ("Instituição de saúde", "Outros"):
        data.pop("originDetails", None)
    if data.get("informant") != "Acompanhante":
        data.pop("informantName", None)
    return data
