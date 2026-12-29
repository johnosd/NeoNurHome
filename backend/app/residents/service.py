"""Casos de uso do cadastro de residentes (006). Sem FastAPI e sem psycopg.

Regras: logic/visibility-and-history.md e logic/store-semantics.md. Toda saída passa por
`visibility.project`/`mask_changes` (um valor oculto nunca sai do servidor). Os erros são
`ResidentsError(code, **extra)`; quem traduz em HTTP é `routes.py`.
"""

import io
import json
import logging
import re
import uuid
from collections.abc import Callable, Mapping
from dataclasses import asdict, dataclass
from datetime import datetime
from typing import Any, Protocol

import segno

from app.access.models import Account, Role
from app.residents.catalog import (
    CONFIGURABLE,
    CONFIGURABLE_ROLES,
    FILE_CATEGORIES,
    IMAGE_ONLY_CATEGORIES,
    ITEMS,
    MAX_DOCUMENT_BYTES,
    MAX_IMAGE_BYTES,
)
from app.residents.cep import CepLookup, CepUnavailable
from app.residents.completion import completion, summary
from app.residents.files import FileStorage, StoredFileMissing, object_key
from app.residents.models import FileRecord, HistoryEvent, NewResident, ResidentRecord
from app.residents.store import (
    CpfTaken,
    FileLimit,
    FileNotFound,
    RequestReplayed,
    ResidentNotFound,
    ResidentsStore,
    VersionConflict,
)
from app.residents.validation import InvalidField, apply_changes, check_dates, normalize_changes
from app.residents.visibility import (
    FieldHidden,
    check_writable,
    hidden_for,
    mask_changes,
    merge_contacts,
    project,
)

logger = logging.getLogger("app.residents")
EDITORS: frozenset[Role] = frozenset({"gestor", "enfermeiro"})
_NAME_BAD = re.compile(r"[\\/\x00-\x1f\x7f]")
# 007: de qual endereço partiu a consulta -> item de visibilidade que a autoriza.
CEP_TARGETS = {"resident": "address", "contact": "contactAddress"}
_CEP_MASK = re.compile(r"[.\-/() ]")
SIGNATURES = (
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"%PDF-", "application/pdf"),
)


class ResidentsError(Exception):
    """Recusa de regra com código estável do contrato (`contracts/residents-api.md`)."""

    def __init__(self, code: str, **extra: Any) -> None:
        super().__init__(code)
        self.code = code
        self.extra = extra


def sniff(data: bytes) -> str | None:
    """Tipo pelo conteúdo (research R5); o cabeçalho do navegador não decide nada."""
    for signature, kind in SIGNATURES:
        if data.startswith(signature):
            return kind
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def _uuid(value: str | None, field: str) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except ValueError, TypeError:
        raise ResidentsError("invalid-field", field=field) from None


def _record_number(record: ResidentRecord) -> dict[str, int]:
    """020 (FR-010): o prontuário aparece para todos, como o nome; sem número, sem a chave."""
    return {} if record.record_number is None else {"recordNumber": record.record_number}


def _canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=False)


@dataclass(frozen=True, slots=True)
class Actor:
    id: str
    name: str
    role: Role

    @classmethod
    def of(cls, account: Account) -> Actor:
        return cls(account.id, account.full_name, account.role)

    @property
    def can_edit(self) -> bool:
        return self.role in EDITORS


class ArchiveWatcher(Protocol):
    """Quem precisa saber do arquivamento (012: a Rotina gera antes e ajusta depois)."""

    async def before_archive(self, resident_id: str) -> None: ...

    async def after_archive(self, resident_id: str, actor: Actor) -> None: ...


class ResidentsService:
    def __init__(
        self,
        store: ResidentsStore,
        files: FileStorage | None,
        *,
        clock: Callable[[], datetime],
        qr_origin: str,
        max_files_per_category: int,
        cep: CepLookup,
    ) -> None:
        self.store = store
        self.files = files
        self._clock = clock
        # Observadores do arquivamento (012): a composição em `main.py` liga a Rotina aqui, sem
        # que residentes conheçam cuidados (Constitution II).
        self.archive_watchers: list[ArchiveWatcher] = []
        self._qr_origin = qr_origin.rstrip("/")
        self._max_files = max_files_per_category
        self._cep = cep

    # Apoio ----------------------------------------------------------------------------------
    async def _hidden(self, actor: Actor) -> frozenset[str]:
        return hidden_for(actor.role, await self.store.get_hidden())

    def _editor(self, actor: Actor) -> None:
        if not actor.can_edit:
            raise ResidentsError("forbidden")

    async def _resident(self, resident_id: str) -> ResidentRecord:
        try:
            canonical = str(uuid.UUID(resident_id))
        except ValueError:
            raise ResidentsError("not-found") from None
        record = await self.store.get_resident(canonical)
        if record is None:
            raise ResidentsError("not-found")
        return record

    def qr_url(self, resident_id: str) -> str:
        return f"{self._qr_origin}/app/residentes/{resident_id}"

    @staticmethod
    def file_url(file: FileRecord) -> str:
        return f"/api/residents/{file.resident_id}/files/{file.id}"

    def file_view(self, file: FileRecord) -> dict[str, Any]:
        return {
            "id": file.id,
            "category": file.category,
            "name": file.name,
            "contentType": file.content_type,
            "size": file.size,
            "uploadedAt": file.uploaded_at.isoformat(),
            "uploadedBy": {"name": file.uploaded_by_name},
            "url": self.file_url(file),
        }

    async def view(self, actor: Actor, record: ResidentRecord) -> dict[str, Any]:
        hidden = await self._hidden(actor)
        files = await self.store.list_files(record.id)
        photo = next((f for f in files if f.category == "photo"), None)
        grouped = {
            category: [self.file_view(f) for f in files if f.category == category]
            for category in FILE_CATEGORIES
            if category != "photo" and category not in hidden
        }
        return {
            "id": record.id,
            **_record_number(record),
            "version": record.version,
            "archived": record.archived,
            "name": record.data.get("name", ""),
            "photo": self.file_url(photo) if photo else None,
            "data": project(record.data, hidden),
            "hidden": sorted(hidden),
            "files": grouped,
            "qrUrl": self.qr_url(record.id),
            "createdAt": record.created_at.isoformat(),
            "createdBy": {"name": record.created_by_name},
            "updatedAt": record.updated_at.isoformat(),
            "updatedBy": {"name": record.updated_by_name},
            "permissions": {
                "canEdit": actor.can_edit,
                "canArchive": actor.can_edit,
                "canViewHistory": actor.can_edit,
            },
            # 008: só números e chaves visíveis; o cálculo vê o cadastro inteiro.
            "completion": completion(record.data, has_photo=photo is not None, hidden=hidden),
        }

    def _event(self, actor: Actor, kind, resident_id, changes, request_id) -> HistoryEvent:
        return HistoryEvent(
            type=kind,
            at=self._clock(),
            actor_id=actor.id,
            actor_name=actor.name,
            resident_id=resident_id,
            changes=changes,
            request_id=request_id,
        )

    def _changes(self, payload: Mapping[str, Any], hidden: frozenset[str]) -> dict[str, Any]:
        if not isinstance(payload, Mapping):
            raise ResidentsError("invalid-field", field="data")
        try:
            check_writable(payload, hidden)
        except FieldHidden as refused:
            raise ResidentsError("field-hidden", field=refused.item) from None
        try:
            return normalize_changes(payload, self._clock().date())
        except InvalidField as invalid:
            raise ResidentsError("invalid-field", field=invalid.field) from None

    @staticmethod
    def _check_dates(data: Mapping[str, Any], hidden: frozenset[str]) -> None:
        # Só compara quando o perfil vê as duas datas: o erro não pode revelar uma data oculta.
        if "birthDate" in hidden or "admissionDate" in hidden:
            return
        try:
            check_dates(data)
        except InvalidField as invalid:
            raise ResidentsError("invalid-field", field=invalid.field) from None

    @staticmethod
    def _require_contact_names(data: Mapping[str, Any]) -> None:
        for index, contact in enumerate(data.get("contacts") or ()):
            if not contact.get("name"):
                raise ResidentsError("invalid-field", field=f"contacts.{index}.name")

    async def _cpf_taken(self, taken: CpfTaken) -> ResidentsError:
        existing = taken.existing
        return ResidentsError(
            "cpf-taken",
            existing={
                "id": existing.id,
                "name": existing.data.get("name", ""),
                "archived": existing.archived,
            },
        )

    # Residentes -----------------------------------------------------------------------------
    async def list_residents(self, actor: Actor, *, archived: bool) -> dict[str, Any]:
        records = await self.store.list_residents(archived=archived)
        hidden = await self._hidden(actor)
        items = []
        for record in records:
            photo = next(
                (f for f in await self.store.list_files(record.id) if f.category == "photo"),
                None,
            )
            item: dict[str, Any] = {
                "id": record.id,
                **_record_number(record),
                "name": record.data.get("name", ""),
                "archived": record.archived,
                "photo": self.file_url(photo) if photo else None,
                "completion": summary(record.data, has_photo=photo is not None),
            }
            # 008: acomodação e nascimento (idade) só quando o perfil vê o item.
            for key in ("room", "birthDate"):
                value = record.data.get(key)
                if value and key not in hidden:
                    item[key] = value
            items.append(item)
        return {
            "residents": items,
            "permissions": {"canCreate": actor.can_edit},
            "hidden": sorted(hidden),  # para o formulário de cadastro novo travar os ocultos
        }

    async def get(self, actor: Actor, resident_id: str) -> dict[str, Any]:
        return await self.view(actor, await self._resident(resident_id))

    async def create(
        self, actor: Actor, request_id: str | None, payload: Mapping[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        self._editor(actor)
        request_id = _uuid(request_id, "requestId")
        replayed = await self.store.find_request(request_id)
        if replayed is not None and replayed.event.resident_id:
            return await self.get(actor, replayed.event.resident_id), False
        hidden = await self._hidden(actor)
        changes = self._changes(payload, hidden)
        if "name" not in changes:
            raise ResidentsError("invalid-field", field="name")
        data = apply_changes({}, changes)
        self._require_contact_names(data)
        self._check_dates(data, hidden)
        event = self._event(
            actor,
            "resident_created",
            None,
            {key: {"before": None, "after": value} for key, value in data.items()},
            request_id,
        )
        try:
            record = await self.store.create_resident(
                NewResident(data, self._clock(), actor.id, actor.name), event
            )
        except CpfTaken as taken:
            raise await self._cpf_taken(taken) from None
        except RequestReplayed as replay:
            return await self.get(actor, str(replay.record.event.resident_id)), False
        return await self.view(actor, record), True

    async def update(
        self,
        actor: Actor,
        resident_id: str,
        request_id: str | None,
        version: int,
        payload: Mapping[str, Any],
    ) -> dict[str, Any]:
        self._editor(actor)
        request_id = _uuid(request_id, "requestId")
        current = await self._resident(resident_id)
        if await self.store.find_request(request_id) is not None:
            return await self.view(actor, current)
        hidden = await self._hidden(actor)
        changes = self._changes(payload, hidden)
        if "contacts" in changes:
            changes["contacts"] = (
                # Lista vazia chega como `None` da validação: sem responsáveis, não erro.
                merge_contacts(
                    current.data.get("contacts") or [], changes["contacts"] or [], hidden
                )
                or None
            )
        data = apply_changes(current.data, changes)
        self._require_contact_names(data)
        self._check_dates(data, hidden)
        changed = {
            key: {"before": current.data.get(key), "after": data.get(key)}
            for key in sorted(set(current.data) | set(data))
            if _canonical(current.data.get(key)) != _canonical(data.get(key))
        }
        if not changed:
            return await self.view(actor, current)
        return await self._save(
            actor, current, version, data, current.archived, changed, request_id
        )

    async def _save(self, actor, current, version, data, archived, changed, request_id, kind=None):
        event = self._event(actor, kind or "resident_updated", current.id, changed, request_id)
        try:
            record = await self.store.update_resident(
                current.id,
                expected_version=version,
                data=data,
                archived=archived,
                now=event.at,
                actor_name=actor.name,
                event=event,
            )
        except VersionConflict as conflict:
            raise ResidentsError(
                "resident-changed", resident=await self.view(actor, conflict.current)
            ) from None
        except CpfTaken as taken:
            raise await self._cpf_taken(taken) from None
        except RequestReplayed:
            return await self.get(actor, current.id)
        except ResidentNotFound:
            raise ResidentsError("not-found") from None
        return await self.view(actor, record)

    async def set_archived(
        self, actor: Actor, resident_id: str, request_id: str | None, version: int, archived: bool
    ) -> dict[str, Any]:
        self._editor(actor)
        request_id = _uuid(request_id, "requestId")
        current = await self._resident(resident_id)
        if current.archived == archived or await self.store.find_request(request_id):
            return await self.view(actor, current)
        for watcher in self.archive_watchers:  # Rotina (012): gerar antes com o estado antigo
            await watcher.before_archive(current.id)
        result = await self._save(
            actor,
            current,
            version,
            current.data,
            archived,
            {"archived": {"before": current.archived, "after": archived}},
            request_id,
            kind="resident_archived" if archived else "resident_reactivated",
        )
        for watcher in self.archive_watchers:  # e ajustar as pendentes futuras (FR-028)
            await watcher.after_archive(current.id, actor)
        return result

    async def history(
        self, actor: Actor, resident_id: str, *, before_id: int | None, limit: int
    ) -> dict[str, Any]:
        self._editor(actor)
        record = await self._resident(resident_id)
        hidden = await self._hidden(actor)
        rows = await self.store.list_history(record.id, before_id=before_id, limit=limit)
        events = [
            {
                "id": row.id,
                "at": row.event.at.isoformat(),
                "type": row.event.type,
                "actor": {"name": row.event.actor_name},
                "changes": mask_changes(row.event.changes, hidden),
            }
            for row in rows
        ]
        return {"events": events, "next": rows[-1].id if len(rows) == limit else None}

    # CEP ------------------------------------------------------------------------------------
    async def lookup_cep(self, actor: Actor, cep: str, target: str) -> dict[str, Any]:
        """Nada é consultado antes de todas as conferências (contracts/cep-api.md).

        Não grava nada e não registra em log: só o CEP segue para o fornecedor (FR-013).
        """
        self._editor(actor)
        item = CEP_TARGETS.get(target)
        if item is None:
            raise ResidentsError("invalid-field", field="target")
        if item in await self._hidden(actor):
            raise ResidentsError("field-hidden", field=item)
        digits = _CEP_MASK.sub("", cep)
        if not re.fullmatch(r"[0-9]{8}", digits):
            raise ResidentsError("invalid-field", field="cep")
        try:
            address = await self._cep.lookup(digits)
        except CepUnavailable:
            raise ResidentsError("cep-unavailable") from None
        if address is None:
            raise ResidentsError("cep-not-found")
        return {"address": {key: value for key, value in asdict(address).items() if value}}

    # QR -------------------------------------------------------------------------------------
    async def qr_png(self, actor: Actor, resident_id: str) -> bytes:
        record = await self._resident(resident_id)
        buffer = io.BytesIO()
        segno.make(self.qr_url(record.id), error="m").save(buffer, kind="png", scale=10, border=4)
        return buffer.getvalue()

    # Anexos ---------------------------------------------------------------------------------
    def _storage(self) -> FileStorage:
        if self.files is None:
            raise ResidentsError("files-unavailable")
        return self.files

    async def _category(self, actor: Actor, category: str) -> frozenset[str]:
        if category not in FILE_CATEGORIES:
            raise ResidentsError("invalid-field", field="category")
        hidden = await self._hidden(actor)
        if category in hidden:
            raise ResidentsError("field-hidden", field=category)
        return hidden

    async def upload(
        self,
        actor: Actor,
        resident_id: str,
        *,
        category: str,
        name: str | None,
        request_id: str | None,
        body: bytes,
    ) -> tuple[dict[str, Any], bool]:
        self._editor(actor)
        record = await self._resident(resident_id)
        await self._category(actor, category)
        storage = self._storage()
        request_id = _uuid(request_id, "requestId")
        replayed = await self.store.find_request(request_id)
        if replayed is not None:
            after = (replayed.event.changes.get(category) or {}).get("after") or {}
            found = await self.store.get_file(record.id, str(after.get("id")))
            if found is None:
                raise ResidentsError("not-found")
            return self.file_view(found), False
        clean = (name or "").strip()
        if not clean or len(clean) > 200 or _NAME_BAD.search(clean):
            raise ResidentsError("invalid-field", field="name")
        kind = sniff(body)
        if kind is None or (category in IMAGE_ONLY_CATEGORIES and not kind.startswith("image/")):
            raise ResidentsError("invalid-file-type")
        limit = MAX_DOCUMENT_BYTES if kind == "application/pdf" else MAX_IMAGE_BYTES
        if len(body) > limit:
            raise ResidentsError("file-too-large")
        file_id = str(uuid.uuid4())
        key = object_key(record.id, file_id)
        now = self._clock()
        file = FileRecord(
            file_id, record.id, category, clean, kind, len(body), key, now, actor.name
        )
        previous = None
        if category == "photo":
            previous = next(
                (f for f in await self.store.list_files(record.id) if f.category == "photo"), None
            )
        event = self._event(
            actor,
            "file_added",
            record.id,
            {
                category: {
                    "before": {"id": previous.id, "name": previous.name} if previous else None,
                    "after": {"id": file_id, "name": clean},
                }
            },
            request_id,
        )
        await storage.put(key, body, kind)
        try:
            removed = await self.store.add_file(
                file,
                max_per_category=self._max_files,
                replace=category == "photo",
                event=event,
            )
        except BaseException as failure:
            await storage.delete(key)
            if isinstance(failure, FileLimit):
                raise ResidentsError("file-limit") from None
            if isinstance(failure, ResidentNotFound):
                raise ResidentsError("not-found") from None
            if isinstance(failure, RequestReplayed):
                return await self.upload(
                    actor,
                    resident_id,
                    category=category,
                    name=name,
                    request_id=request_id,
                    body=body,
                )
            raise
        for old in removed:
            await self._delete_object(old.object_key)
        return self.file_view(file), True

    async def _delete_object(self, key: str) -> None:
        try:
            await self._storage().delete(key)
        except Exception as exc:  # o metadado já saiu: objeto órfão nunca é servido (R-004)
            logger.warning("residentes: objeto órfão após remoção (%s)", type(exc).__name__)

    async def _file(self, actor: Actor, resident_id: str, file_id: str) -> FileRecord:
        record = await self._resident(resident_id)
        try:
            canonical = str(uuid.UUID(file_id))
        except ValueError:
            raise ResidentsError("not-found") from None
        file = await self.store.get_file(record.id, canonical)
        if file is None:
            raise ResidentsError("not-found")
        hidden = await self._hidden(actor)
        if file.category in hidden:
            raise ResidentsError("field-hidden", field=file.category)
        return file

    async def read_file(self, actor: Actor, resident_id: str, file_id: str):
        file = await self._file(actor, resident_id, file_id)
        try:
            return file, await self._storage().get(file.object_key)
        except StoredFileMissing:
            logger.warning("residentes: metadado sem objeto no armazenamento")
            raise ResidentsError("not-found") from None

    async def delete_file(
        self, actor: Actor, resident_id: str, file_id: str, request_id: str | None
    ) -> None:
        self._editor(actor)
        file = await self._file(actor, resident_id, file_id)
        self._storage()
        rid = _uuid(request_id, "requestId") if request_id else str(uuid.uuid4())
        event = self._event(
            actor,
            "file_removed",
            file.resident_id,
            {file.category: {"before": {"id": file.id, "name": file.name}, "after": None}},
            rid,
        )
        try:
            await self.store.remove_file(file.resident_id, file.id, event)
        except FileNotFound:
            raise ResidentsError("not-found") from None
        except RequestReplayed:
            return
        await self._delete_object(file.object_key)

    # Visibilidade -----------------------------------------------------------------------------
    async def visibility(self, actor: Actor) -> dict[str, Any]:
        if actor.role != "gestor":
            raise ResidentsError("forbidden")
        rules = await self.store.get_hidden()
        changes = []
        for row in await self.store.list_history(None, before_id=None, limit=50):
            for key, change in row.event.changes.items():
                role, _, item = key.partition(".")
                changes.append(
                    {
                        "at": row.event.at.isoformat(),
                        "actor": {"name": row.event.actor_name},
                        "role": role,
                        "item": item,
                        "visible": bool(change.get("after")),
                    }
                )
        return {
            "items": [
                {"key": key, "label": ITEMS[key][1], "section": ITEMS[key][0]}
                for key in CONFIGURABLE
            ],
            "hidden": {role: sorted(rules.get(role, ())) for role in CONFIGURABLE_ROLES},
            "changes": changes,
        }

    async def set_visibility(
        self, actor: Actor, request_id: str | None, role: str, item: str, visible: bool
    ) -> dict[str, Any]:
        if actor.role != "gestor":
            raise ResidentsError("forbidden")
        if role not in CONFIGURABLE_ROLES:
            raise ResidentsError("invalid-role")
        if item not in CONFIGURABLE:
            raise ResidentsError("invalid-item")
        request_id = _uuid(request_id, "requestId")
        rules = await self.store.get_hidden()
        was_visible = item not in rules.get(role, ())  # type: ignore[call-overload]
        if was_visible != visible and await self.store.find_request(request_id) is None:
            event = self._event(
                actor,
                "visibility_changed",
                None,
                {f"{role}.{item}": {"before": was_visible, "after": visible}},
                request_id,
            )
            try:
                await self.store.set_visibility(role, item, visible, event)  # type: ignore[arg-type]
            except RequestReplayed:
                pass
        return await self.visibility(actor)
