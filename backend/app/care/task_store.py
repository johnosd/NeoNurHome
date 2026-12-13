"""Porta de persistência da Rotina (012). Protocol congelado pelo fake travado
`backend/tests/contracts/task_fakes_012.py`: o `PostgresTaskStore` cumpre os mesmos casos.

Regras em .sdd/specs/012-rotina-cuidados/logic/tasks.md. O store não calcula agendamento,
janela de registro nem alerta: recebe do serviço o que gravar e garante, em UMA transação, a
condição de cada escrita (reserva atômica, versão otimista, idempotência por `request_id` no
mesmo `care_events` do catálogo e das associações).
"""

from collections.abc import Mapping, Sequence
from datetime import date, datetime, timedelta
from typing import Any, Protocol

from app.care.models import CareEvent
from app.care.task_models import (
    Correction,
    NewAdhocTask,
    NewTask,
    NoteChange,
    SkipReason,
    TaskRecord,
)
from app.care.variable_models import NewObservation


class TaskNotFound(LookupError):
    pass


class TaskTaken(Exception):
    """Reservada por outra pessoa (reserva ativa). `current` traz quem e desde quando."""

    def __init__(self, current: TaskRecord) -> None:
        super().__init__("task-taken")
        self.current = current


class TaskClosed(Exception):
    """A tarefa não está na situação exigida pela ação (ex.: já concluída ou cancelada)."""

    def __init__(self, current: TaskRecord) -> None:
        super().__init__("task-closed")
        self.current = current


class TaskConflict(Exception):
    """Versão otimista diferente (correção ou desfazer simultâneos)."""

    def __init__(self, current: TaskRecord) -> None:
        super().__init__("task-changed")
        self.current = current


class NotHolder(Exception):
    """Liberar só a própria reserva (quando `holder_id` é exigido)."""


class TaskStore(Protocol):
    """Os métodos de atividade pontual (`add_adhoc`, `cancel_adhoc`, `open_adhoc`) vieram depois
    da trava (US9): o fake travado `InMemoryTaskStore` não os tem; os testes de conformidade usam a
    extensão não travada `backend/tests/care_task_fakes.py` (R-012)."""

    # Geração -----------------------------------------------------------------------------
    async def last_materialized(self) -> date | None:
        """Último dia já gerado por inteiro (marca global)."""
        ...

    async def materialize(self, day: date, tasks: Sequence[NewTask], *, at: datetime) -> None:
        """Grava as tarefas do dia (chave existente é ignorada) e marca o dia. Idempotente."""
        ...

    async def reconcile(
        self,
        assignment_id: str,
        *,
        after: datetime,
        now: datetime,
        ttl: timedelta,
        desired: Sequence[NewTask],
    ) -> None:
        """Ajusta só as tarefas desta associação com `scheduled_at > after`, situação
        `pending`/`cancelled` e sem reserva ativa: desejada -> `pending` com a versão do
        modelo de `desired`; não desejada e `pending` -> `cancelled`; desejada e inexistente ->
        criada. Nada mais muda (FR-027)."""
        ...

    # Leitura -----------------------------------------------------------------------------
    async def list_day(self, day: date) -> list[TaskRecord]:
        """Tarefas do dia em ordem de (`scheduled_at`, `id`)."""
        ...

    async def get(self, task_id: str) -> TaskRecord | None: ...

    async def records_for_resident(
        self, resident_id: str, *, before: tuple[datetime, str] | None, limit: int
    ) -> list[TaskRecord]:
        """Concluídas e não realizadas do residente, por (`done_at`, `id`) decrescente."""
        ...

    async def corrections(self, task_id: str) -> list[Correction]:
        """Histórico de correções, mais antiga primeiro."""
        ...

    # Escritas condicionais ---------------------------------------------------------------
    async def claim(
        self,
        task_id: str,
        *,
        actor_id: str,
        actor_name: str,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> TaskRecord:
        """Reserva ou renova (mesmo dono). Exige `pending`. Reserva ativa de outro ->
        `TaskTaken`. O evento só é gravado quando a reserva é nova (renovar não registra)."""
        ...

    async def release(
        self,
        task_id: str,
        *,
        holder_id: str | None,
        now: datetime,
        ttl: timedelta,
        event: CareEvent,
    ) -> TaskRecord:
        """Desfaz a reserva ativa. `holder_id` informado: só a do próprio (`NotHolder`).
        Sem reserva ativa: nada muda e nenhum evento."""
        ...

    async def complete(
        self,
        task_id: str,
        *,
        actor_id: str,
        actor_name: str,
        now: datetime,
        ttl: timedelta,
        values: Mapping[str, Any],
        alerts: Mapping[str, str],
        event: CareEvent,
        observations: Sequence[NewObservation] = (),
    ) -> TaskRecord:
        """`pending` e sem reserva ativa de outro -> `completed`, reserva desfeita.

        015: `observations` entra na mesma transação. O parâmetro veio depois da trava da 012: o
        serviço só o envia com as variáveis ligadas (D-008)."""
        ...

    async def skip(
        self,
        task_id: str,
        *,
        actor_id: str,
        actor_name: str,
        now: datetime,
        ttl: timedelta,
        reason: SkipReason,
        note: str | None,
        event: CareEvent,
    ) -> TaskRecord:
        """`pending` e sem reserva ativa de outro -> `skipped`, reserva desfeita."""
        ...

    async def undo_skip(
        self, task_id: str, *, expected_version: int, now: datetime, event: CareEvent
    ) -> TaskRecord:
        """`skipped` -> `pending`, limpando autor, motivo e observação."""
        ...

    async def correct(
        self,
        task_id: str,
        *,
        expected_version: int,
        actor_id: str,
        actor_name: str,
        now: datetime,
        values: Mapping[str, Any],
        alerts: Mapping[str, str],
        event: CareEvent,
        observations: Sequence[NewObservation] = (),
        replaced: Sequence[str] = (),
    ) -> TaskRecord:
        """`completed` -> novos valores e alertas, mais uma `Correction` (antes/depois).

        015: as observações vigentes dos campos em `replaced` ficam substituídas e
        `observations` entra com o `measured_at` original (`done_at`), na mesma transação."""
        ...

    # Atividade pontual (US9) -------------------------------------------------------------
    async def add_adhoc(self, new: NewAdhocTask, *, at: datetime, event: CareEvent) -> TaskRecord:
        """Cria a tarefa `adhoc` (`pending`; reservada para o autor se `new.claim`)."""
        ...

    async def cancel_adhoc(
        self,
        task_id: str,
        *,
        actor_id: str,
        now: datetime,
        ttl: timedelta,
        reason: str,
        event: CareEvent,
    ) -> TaskRecord:
        """`adhoc` `pending` e sem reserva ativa de outro -> `cancelled` com o motivo."""
        ...

    async def open_adhoc(self, resident_id: str, *, after: datetime) -> list[TaskRecord]:
        """Pontuais `pending` do residente com `scheduled_at > after` (arquivamento, FR-046)."""
        ...

    # Observação por horário (013; depois da trava da 012, D-006) ---------------------------
    async def set_note(
        self,
        task_id: str,
        *,
        expected_version: int,
        text: str | None,
        actor_id: str,
        actor_name: str,
        now: datetime,
        event: CareEvent,
    ) -> TaskRecord:
        """`pending` (qualquer reserva) e `note_version` igual -> grava a observação deste
        horário (`None` remove), mais um `NoteChange` e o evento, numa transação. Concluir ou
        marcar não realizado fotografa a orientação que valia (`guidance_*`, FR-012)."""
        ...

    async def note_changes(self, task_id: str) -> list[NoteChange]:
        """O rastro da observação deste horário, na ordem em que foi gravado."""
        ...

    # Doses de medicamento (017; depois da trava da 012, como a 013) ------------------------
    # `materialize` também grava `NewTask` com `medication_id` (chave medication_id, dia, hora;
    # `kind = "medication"`), e `records_for_resident` NÃO devolve doses (a aba Cuidados não as
    # lista). Fake: `backend/tests/contracts/medication_fakes_017.py` (`InMemoryDoseTaskStore`).
    async def reconcile_doses(
        self,
        medication_id: str,
        *,
        after: datetime,
        now: datetime,
        ttl: timedelta,
        desired: Sequence[NewTask],
    ) -> None:
        """O `reconcile` da 012 para as doses deste medicamento com `scheduled_at > after`."""
        ...

    async def doses(self, resident_id: str, *, start: date, end: date) -> list[TaskRecord]:
        """Doses do residente com `start <= day <= end` (grade do mês), por (`scheduled_at`,
        `id`)."""
        ...
