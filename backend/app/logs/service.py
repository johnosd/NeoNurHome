"""Caso de uso dos logs (009). Sem FastAPI nem psycopg. Ver logic/logs.md e contracts/logs-api.md.

Só leitura: junta o que o registro de acessos (004) e o histórico dos residentes (006) já
guardaram, com os mesmos filtros de privacidade das telas de origem. A 010 soma o catálogo de
cuidados (`care_events`) como terceira origem.
"""

import base64
from collections.abc import Mapping
from dataclasses import replace
from datetime import date, datetime
from typing import Any

from app.access.models import public_detail
from app.logs.store import SOURCE_RANK, LogCursor, LogEntry, LogQuery, LogsStore
from app.reports.builder import ALL_BLOCKS, BLOCK_LABELS
from app.residents.visibility import hidden_for, mask_changes

MAX_CURSOR = 200
# "reports" não pode usar "r" (é dos residentes).
ID_PREFIX = {"access": "a", "residents": "r", "care": "c", "supplies": "s", "reports": "g"}
MAX_ID = 2**63 - 1  # bigint


def encode_cursor(cursor: LogCursor) -> str:
    raw = f"{cursor.at.isoformat()}|{cursor.rank}|{cursor.id}"
    return base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")


def decode_cursor(raw: str) -> LogCursor:
    """Levanta ValueError para cursor malformado (a rota responde 422 invalid-request)."""
    if not raw or len(raw) > MAX_CURSOR:
        raise ValueError("cursor")
    padded = raw + "=" * (-len(raw) % 4)
    text = base64.b64decode(padded, altchars=b"-_", validate=True).decode()
    at_text, rank_text, id_text = text.split("|")
    at = datetime.fromisoformat(at_text)
    rank, event_id = int(rank_text), int(id_text)
    if at.tzinfo is None or rank not in SOURCE_RANK.values() or not 0 < event_id <= MAX_ID:
        raise ValueError("cursor")
    return LogCursor(at, rank, event_id)


def _report_detail(detail: Mapping[str, Any]) -> dict[str, str]:
    """Período e blocos do PDF gerado (019), já em texto."""
    since, until = (date.fromisoformat(detail[key]) for key in ("from", "to"))
    if detail.get("shift"):
        period = f"Plantão {detail['shift']} de {since:%d/%m/%Y}"
    else:
        period = f"{since:%d/%m/%Y} a {until:%d/%m/%Y}"
    blocks = detail.get("blocks") or []
    if len(blocks) == len(ALL_BLOCKS):
        return {"period": period, "blocks": "Todos"}
    return {"period": period, "blocks": ", ".join(BLOCK_LABELS.get(b, b) for b in blocks)}


def _detail(entry: LogEntry) -> dict[str, Any]:
    if entry.source == "reports":
        return _report_detail(entry.detail)
    if entry.source in ("care", "supplies"):
        return dict(entry.detail)
    return public_detail(entry.detail)


def _view(entry: LogEntry, hidden: frozenset[str]) -> dict[str, Any]:
    view = {
        # único entre as origens: a-<id>, r-<id>, c-<id>, s-<id> (018) e g-<id> (019)
        "id": f"{ID_PREFIX[entry.source]}-{entry.id}",
        "at": entry.at.isoformat(),
        "kind": entry.source,
        "type": entry.type,
        "actor": {"name": entry.actor_name, "username": entry.actor_username},
        "target": {"username": entry.target_username} if entry.target_username else None,
        "resident": {"id": entry.resident_id, "name": entry.resident_name}
        if entry.resident_id
        else None,
        # care: motivo da pausa geral (012) ou o antes/depois da observação deste horário (013)
        "detail": _detail(entry),
        "changes": mask_changes(entry.changes, hidden),
        # 010: o cuidado do evento (nome como estava na hora); as outras origens vêm com null.
        "template": (
            {
                "id": entry.care.get("id"),
                "name": entry.care.get("name"),
                "version": entry.care.get("version"),
            }
            if entry.source == "care" and entry.care
            else None  # 012: pausa geral sem modelo (R-011)
        ),
        # 013 (FR-007): dia e horário do atendimento do evento; null nos demais
        "task": dict(entry.task) or None,
    }
    if entry.source == "supplies":
        # 018: o material do evento (nome da época); só nesta origem, para não mudar as outras.
        view["supply"] = {"itemId": entry.supply.get("itemId"), "name": entry.supply.get("name")}
    return view


class LogsService:
    def __init__(
        self,
        store: LogsStore,
        *,
        residents_enabled: bool,
        care_enabled: bool = False,
        medication_enabled: bool = False,
        supplies_enabled: bool = False,
        reports_enabled: bool = False,
    ) -> None:
        self.store = store
        self.residents_enabled = residents_enabled
        self.care_enabled = care_enabled
        self.medication_enabled = medication_enabled
        self.supplies_enabled = supplies_enabled
        self.reports_enabled = reports_enabled

    async def list(self, query: LogQuery) -> dict[str, Any]:
        """{"events": [...], "next": str | None}; o chamador já conferiu que é gestor."""
        if not self.residents_enabled:
            query = replace(query, include_residents=False)  # FR-004f
        if not self.care_enabled:
            query = replace(query, include_care=False)  # 010: módulo desligado, sem eventos
        if not self.medication_enabled:
            query = replace(query, include_medication=False)  # 017: módulo desligado
        if not self.supplies_enabled:
            query = replace(query, include_supplies=False)  # 018: módulo desligado (FR-025)
        if not self.reports_enabled:
            query = replace(query, include_reports=False)  # 019: módulo desligado
        entries = await self.store.list_logs(query)
        # Só o gestor chega aqui e nada é oculto para ele; a máscara continua aplicada para que um
        # perfil novo, no futuro, não receba por aqui o que o histórico do residente esconde.
        hidden = hidden_for("gestor", {})
        return {
            "events": [_view(entry, hidden) for entry in entries],
            "next": encode_cursor(entries[-1].cursor) if len(entries) == query.limit else None,
        }
