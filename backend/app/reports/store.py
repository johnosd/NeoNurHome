"""Portas do relatório (019). Congeladas pelo fake travado
`backend/tests/contracts/reports_fakes_019.py`: o PostgreSQL cumpre os mesmos casos.

O `ReportReader` é a ÚNICA leitura nova: o resto (residente, medicação, materiais, avaliação,
registro profissional, contas) sai dos stores que já existem, sem mudar os Protocols antigos.
"""

from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from typing import Protocol

from app.care.task_models import Correction, TaskRecord
from app.care.variable_models import Observation


@dataclass(frozen=True, slots=True)
class ReportEvent:
    """Geração de um PDF (FR-028): o único dado que a feature grava, e não é clínico."""

    at: datetime
    actor_id: str
    actor_name: str
    resident_id: str
    date_from: date
    date_to: date
    shift_name: str | None  # None fora do atalho "Plantão"
    blocks: tuple[str, ...]  # chaves dos blocos de conteúdo incluídos, na ordem do documento
    request_id: str


class ReportReader(Protocol):
    async def tasks(self, resident_id: str, *, start: date, end: date) -> list[TaskRecord]:
        """Todas as tarefas do residente com `start <= day <= end` (cuidados, pontuais e doses,
        em qualquer situação), por (`scheduled_at`, `id`)."""
        ...

    async def corrections(self, task_ids: Collection[str]) -> Mapping[str, Sequence[Correction]]:
        """Correções por tarefa, mais antiga primeiro; tarefa sem correção fica de fora."""
        ...

    async def observations(self, resident_id: str, *, start: date, end: date) -> list[Observation]:
        """Observações VIGENTES das tarefas do residente com `start <= day <= end`, já com a
        variável em vigor (vínculos), por (`measured_at`, `id`)."""
        ...


class ReportStore(Protocol):
    async def add_event(self, event: ReportEvent) -> bool:
        """Anexa o evento. False (nada gravado) se o `request_id` já foi usado."""
        ...
