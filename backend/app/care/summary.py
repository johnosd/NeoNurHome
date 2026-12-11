"""Resumo de rotinas de UM dia (014): contagem por situação e por hora, sem FastAPI nem banco.

Regras em .sdd/specs/014-painel-rotinas-visao-geral/logic/summary.md. A situação de cada tarefa
vem de `routine.task_status` (a mesma regra da Rotina, 012); a hora é a AGENDADA no fuso da casa,
nunca a do registro. Canceladas contam à parte e ficam fora de `total` e de `hours`.
"""

from collections.abc import Sequence
from datetime import datetime
from typing import Any

from app.care.routine import task_status
from app.care.schedule import local_now
from app.care.task_models import TaskRecord

FLOOR_HOUR = 6  # o eixo mostra 6h-22h no mínimo (FR-012)
CEIL_HOUR = 22

_COUNTED = ("done", "open", "late", "skipped")
# Situação exibida pela Rotina -> chave do painel. "Em atendimento" conta como aberta.
_KEY = {
    "done": "done",
    "pending": "open",
    "in_progress": "open",
    "late": "late",
    "skipped": "skipped",
    "cancelled": "cancelled",
}


def summarize(tasks: Sequence[TaskRecord], now: datetime) -> dict[str, Any]:
    """`counts`, `total` e `hours` das tarefas de um dia. `now` é o relógio injetado (com fuso)."""
    counts = {"done": 0, "open": 0, "late": 0, "skipped": 0, "cancelled": 0}
    by_hour: dict[int, dict[str, int]] = {}
    for task in tasks:
        key = _KEY[task_status(task, now)]
        counts[key] += 1
        if key == "cancelled":
            continue
        hour = local_now(task.scheduled_at).hour
        by_hour.setdefault(hour, dict.fromkeys(_COUNTED, 0))[key] += 1
    low = min([FLOOR_HOUR, *by_hour])
    high = max([CEIL_HOUR, *by_hour])
    hours = [
        {"hour": h, **by_hour.get(h, dict.fromkeys(_COUNTED, 0))} for h in range(low, high + 1)
    ]
    return {"counts": counts, "total": sum(counts[k] for k in _COUNTED), "hours": hours}
