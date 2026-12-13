"""Modelos da Rotina (012): tarefas gravadas e registros de atendimento. Dados puros.

Regras em .sdd/specs/012-rotina-cuidados/data-model.md e logic/tasks.md. Uma tarefa é UMA
ocorrência (associação × data local × horário local). A situação gravada é só
`pending | completed | skipped | cancelled`; "Atrasado" e "Em atendimento" são calculados na
leitura (`app.care.routine.task_status`) a partir do relógio e da reserva.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime, time
from typing import Any, Literal

StoredStatus = Literal["pending", "completed", "skipped", "cancelled"]
# agendada (011), atividade pontual (US9) ou dose de medicamento (017)
TaskKind = Literal["scheduled", "adhoc", "medication"]
SkipReason = Literal["refused", "away", "hospital", "asleep", "other"]
SKIP_REASONS: tuple[SkipReason, ...] = ("refused", "away", "hospital", "asleep", "other")
GuidanceSource = Literal["task", "assignment"]  # 013: observação deste horário ou da associação


@dataclass(frozen=True, slots=True)
class NewTask:
    """Uma ocorrência desejada. A chave natural é (assignment_id, day, time); na dose de
    medicamento (017) é (medication_id, day, time), com `assignment_id`/`template_id` None e
    `template_version` 0."""

    resident_id: str
    assignment_id: str | None
    template_id: str | None
    template_version: int
    day: date  # data local da casa
    time: time  # horário local da casa (HH:MM)
    scheduled_at: datetime  # o mesmo instante com fuso (UTC no banco)
    medication_id: str | None = None  # 017: só na dose (padrão no fim: fakes travados)


@dataclass(frozen=True, slots=True)
class Lock:
    holder_id: str
    holder_name: str
    started_at: datetime
    seen_at: datetime  # última atividade; expira em `seen_at + ttl`


@dataclass(frozen=True, slots=True)
class TaskRecord:
    id: str  # UUID
    resident_id: str
    assignment_id: str | None  # None na atividade pontual (US9)
    template_id: str | None  # None na Atividade livre (US9)
    template_version: int  # versão do formulário desta tarefa (presa quando registrada)
    day: date
    time: time
    scheduled_at: datetime
    status: StoredStatus
    lock: Lock | None  # pode estar expirada: quem lê compara com o relógio
    values: Mapping[str, Any] | None  # registro (completed); None nos outros casos
    alerts: Mapping[str, str]  # chave do campo -> "low" | "high"
    done_by_id: str | None  # autor da conclusão ou do não realizado
    done_by_name: str | None
    done_at: datetime | None
    skip_reason: SkipReason | None
    skip_note: str | None
    version: int  # muda a cada gravação da tarefa (correção otimista, FR-026)
    created_at: datetime
    updated_at: datetime
    # US9 (atividade pontual). Campos com padrão no fim: o fake travado não os informa e cria
    # sempre tarefas agendadas. Na pontual, `assignment_id` é None; na Atividade livre,
    # `template_id` é None e `template_version` é 0 (sem formulário do catálogo).
    kind: TaskKind = "scheduled"
    title: str | None = None  # título da Atividade livre
    added_by_id: str | None = None  # autor da inclusão (pontual)
    added_by_name: str | None = None
    cancel_reason: str | None = None  # cancelamento de pontual (FR-045)
    # 013 (observação por horário). Padrões no fim: os fakes travados de 012 não os informam.
    note: str | None = None  # observação só deste horário; substitui a da associação aqui
    note_by_id: str | None = None  # autor da última mudança (None sem observação)
    note_by_name: str | None = None
    note_at: datetime | None = None
    note_version: int = 0  # conta as mudanças da observação (edição otimista, FR-008)
    # FR-012: a orientação que valia quando o atendimento foi concluído ou não realizado
    guidance_text: str | None = None
    guidance_source: GuidanceSource | None = None
    # 017: dose de medicamento (`kind == "medication"`); o registro vive em `med_administrations`
    medication_id: str | None = None


@dataclass(frozen=True, slots=True)
class NewAdhocTask:
    """Atividade pontual (US9): sem associação; cuidado do catálogo OU Atividade livre."""

    resident_id: str
    template_id: str | None
    template_version: int  # 0 na Atividade livre
    title: str | None
    day: date
    time: time
    scheduled_at: datetime
    added_by_id: str
    added_by_name: str
    claim: bool  # "agora": nasce reservada para quem incluiu (FR-042)


@dataclass(frozen=True, slots=True)
class Correction:
    task_id: str
    at: datetime
    actor_id: str
    actor_name: str
    before: Mapping[str, Any]
    after: Mapping[str, Any]


@dataclass(frozen=True, slots=True)
class NoteChange:
    """013: uma criação, mudança ou remoção da observação deste horário (só de anexar)."""

    task_id: str
    at: datetime
    actor_id: str
    actor_name: str
    before: str | None
    after: str | None
    request_id: str | None
