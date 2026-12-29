"""019: a origem `reports` em Logs (vista e módulo desligado), sem banco."""

import asyncio
from datetime import UTC, datetime

from app.logs.service import LogsService, decode_cursor
from app.logs.store import LogEntry, LogQuery

AT = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)


def entry(**detail) -> LogEntry:
    base = {"from": "2026-12-05", "to": "2026-12-06", "shift": None, "blocks": ["highlights"]}
    return LogEntry(
        source="reports",
        id=7,
        at=AT,
        type="report_generated",
        actor_id="u",
        actor_name="Ana Lima",
        actor_username=None,
        target_username=None,
        resident_id="r",
        resident_name="Fictícia",
        detail=base | detail,
    )


class Store:
    def __init__(self, *entries):
        self.entries = list(entries)
        self.query = None

    async def list_logs(self, query):
        self.query = query
        return self.entries if query.include_reports else []


def view(store, **flags):
    service = LogsService(store, residents_enabled=True, **flags)
    return asyncio.run(service.list(LogQuery(limit=1)))


def test_vista_tem_prefixo_proprio_periodo_blocos_e_cursor():
    found = view(Store(entry(blocks=["highlights", "supplies"])), reports_enabled=True)
    [event] = found["events"]
    assert event["id"] == "g-7"
    assert event["detail"] == {
        "period": "05/12/2026 a 06/12/2026",
        "blocks": "Destaques, Materiais",
    }
    assert decode_cursor(found["next"]).rank == 4


def test_plantao_no_periodo():
    [event] = view(Store(entry(shift="Noturno")), reports_enabled=True)["events"]
    assert event["detail"]["period"] == "Plantão Noturno de 05/12/2026"


def test_modulo_desligado_esconde_a_origem():
    store = Store(entry())
    assert view(store)["events"] == [] and store.query.include_reports is False
