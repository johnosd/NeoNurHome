# Lógica: doses na Rotina, registro, correção e grade

As regras puras ficam em `backend/app/medication/doses.py`, sem banco e sem FastAPI. Os casos de uso ficam em `service.py`. A integração com a Rotina passa por ganchos que a medicação **injeta** no `TaskSync` e no `TaskService` da 012. Assim `app.care` não importa `app.medication` (Constitution II).

## 1. Geração (FR-015)

`doses.occurrences(med, day) -> list[time]`:

- vazio se `kind != "scheduled"`, se `not in_routine`, se `day < starts_on` ou se `ends_on` existe e `day > ends_on`;
- senão `schedule.times_on((med.state.schedule,), day)`;
- com `ended_at`, só os horários com `house_instant(day, t) <= ended_at`.

`doses.desired(med, day, *, after, pauses) -> list[NewTask]` devolve uma `NewTask(resident_id, assignment_id=None, template_id=None, template_version=0, day, time, scheduled_at, medication_id=med.id)` para cada ocorrência com `scheduled_at > after` e fora das pausas gerais (`routine.in_pause`).

Os ganchos ficam em `app/care/task_service.py`, como Protocols pequenos:

```python
class TaskSource(Protocol):
    """Outra origem de tarefas além das associações (017: doses de medicamento)."""
    async def desired(self, day: date, pauses: Sequence[PausePeriod]) -> list[NewTask]: ...
    async def reconcile_resident(self, resident_id: str, now: datetime) -> None: ...
    async def reconcile_all(self, now: datetime) -> None: ...

class DoseHooks(Protocol):
    """O que a Rotina precisa saber de uma dose sem conhecer a medicação."""
    async def blocks(self, tasks: Sequence[TaskRecord], actor: Actor) -> Mapping[str, dict]: ...
    async def may_record(self, actor: Actor, task: TaskRecord) -> bool: ...
    async def forecast(self, day: date) -> list[dict]: ...
    def name(self, block: Mapping[str, Any]) -> str: ...   # "Losartana potássica 50 mg"
```

Mudanças em `TaskSync`:

- `TaskSync.sources: list[TaskSource]`, vazia por padrão;
- `ensure` soma `await s.desired(day, pauses)` de cada fonte, filtrando a criação do medicamento dentro da fonte (`after = med.created_at`);
- `reconcile_resident` e `reconcile_all` também chamam as fontes;
- a fonte da medicação ignora residentes arquivados e medicamentos de residente arquivado.

`TaskService.doses: DoseHooks | None`, com `None` quando o módulo está desligado. Com `None`:

- `routine`, `routine_summary`, `_forecast` e `records` **descartam** as tarefas `kind == "medication"` (FR-030: telas iguais às de antes, mesmo que existam doses antigas no banco);
- `task`, `start`, `release` e `leave` em uma dose respondem `404 not-found`.

## 2. Rotina com o módulo ligado (FR-016, FR-027, FR-028)

- **Linha da dose** (`_row`):
  - `kind: "medication"`, `template: null`, `title: null`, `period: null`, `notes: null`;
  - mais `medication: {id, name, strength, dose, route, form, nurseOnly, note}`, em que `note` é a observação do registro vigente quando "Não";
  - `canStart` = a regra da 012 **e** `may_record`.
- **Previsão de dias futuros:** `_forecast` soma `doses.forecast(day)`, com o mesmo formato de linha e `id: null`.
- **Detalhe** (`GET /api/care/tasks/{id}`) de uma dose: devolve a linha com `fields: []` e todas as permissões de registro `false`. A tela usa `GET /api/medication/doses/{id}`.
- **`start` (reservar):**
  - se `not may_record(actor, task)`, responde `403 forbidden` antes do store;
  - `release` e `leave` não mudam;
  - os eventos `task_started` e `task_released` levam `template_name` = `name(block)` e `medication_id`.
- **Ações de cuidado na dose:** `complete`, `skip`, `undo-skip`, `correct`, `cancel` e `note` sobre uma dose respondem `409 medication-dose` (código novo em `care/routes.py STATUS`). A checagem vem logo depois de achar a tarefa, antes de ler o corpo. Assim ninguém contorna a regra da via pelas rotas da 012 (contrato `test_us2_fr019`).
- **Painel (014):** `summarize(list_day)` já conta as doses quando o módulo está ligado. O contrato `test_us2_fr015` confere `counts.late` e `total`.
- **Filtro "Tipo":** só no front (`kind` da linha). A Rotina lê `?tipo=cuidados|medicamentos` (`routine/query.ts`), e um valor inválido é ignorado.

## 3. Via (FR-019)

`may_record(actor, route) = actor.role in ("gestor", "enfermeiro") or route in caregiver_routes`. A configuração vem de `MedicationSettings.caregiver_routes` ou de `MEDICATION_CAREGIVER_ROUTES`. Ela é lida uma vez na partida.

A via considerada é a **atual** do medicamento no momento de salvar, não a cópia do momento da reserva.

## 4. Registro da dose (FR-017, FR-018)

`POST /api/medication/doses/{taskId}/record {requestId, administered, note?}`. A ordem das checagens é:

1. A tarefa existe e é `medication`; senão `404`.
2. `may_record`; senão `403 forbidden`. O papel e a via vêm antes de ler o corpo.
3. `requestId` válido, e reenvio por `find_administration`, que devolve a vista da dose atual com `200`.
4. Janela da 012: `window_open` e `day <= hoje`; senão `409 window-closed`.
5. Corpo:
   - `administered` bool (`invalid`);
   - `note` normalizada, até 500 (`too-long`);
   - nota vazia com `administered == false` dá `400 {"error":"invalid-field","field":"note","reason":"required"}`.
6. `store.record_dose(task_id, NewAdministration(…, snapshot = estado ATUAL do medicamento, given_at = recorded_at = now, scheduled_at = task.scheduled_at), now, ttl=LOCK_TTL, event=dose_recorded)`. Os erros mapeiam assim:
   - `TaskTaken` → `409 task-taken {holder, since}`;
   - `TaskClosed` → `409 task-closed`.

Não é preciso reservar antes, como no `complete` da 012. A resposta é `{dose: DoseView}`.

## 5. "Se necessário" (FR-021, FR-022)

`POST /api/medication/medications/{id}/prn {requestId, givenAt: "YYYY-MM-DDTHH:MM", note}`:

- só para medicamento `prn` que não esteja `ended` nem `replaced`; senão `409 medication-ended` ou `400 kind`;
- `may_record` pela via;
- `givenAt` no fuso da casa, em `[now - 24 h, now]` (`future` / `too-old`);
- `note` obrigatória (`required`);
- sem checar o intervalo (FR-021).

Resposta: `201 {administration}`, ou `200` no reenvio.

Na vista do medicamento `prn`:

- `lastDose` = o registro **vigente** mais recente por `given_at`, com `{at, by, note, ago}`, em que `ago` é calculado no front;
- `dosesToday` = os registros vigentes `given` com `given_at` hoje.

## 6. Correção (FR-020)

`POST /api/medication/administrations/{id}/correct {requestId, administered, note?}`. A ordem das checagens é:

1. O registro existe; senão `404`.
2. Permissão: autor (`actor_id`) ou gestor e enfermeiro; senão `403`. Também `may_record` pela via atual.
3. `requestId` e reenvio.
4. Vigente (`replaced_by_id is None`); senão `409 administration-changed`.
5. Janela: hoje `<=` o dia (local) de `scheduled_at` ou, no prn, o dia de `given_at`, mais 1; senão `409 window-closed`.
6. Corpo, como no §4. No prn a nota é sempre obrigatória.

O store grava um registro novo com `replaces_id`, a cópia **atual** e `given_at`:

- na dose: `given_at` igual ao do registro corrigido;
- no prn: `givenAt` do corpo ou o anterior.

A tarefa espelha o novo resultado e mantém autor e instante do primeiro registro.

Resposta: `{administration, dose}`, com `dose: null` no prn.

`DoseView.previous` traz os registros substituídos, do mais recente ao mais antigo, cada um com `{id, outcome, note, by, at, snapshot}`.

## 7. "Hoje" da aba (FR-024)

O "Hoje" conta as tarefas `medication` de **hoje** dos medicamentos do residente que estão com `in_routine` e não estão encerrados nem substituídos:

- `total` = situação diferente de `cancelled`;
- `recorded` = `completed` + `skipped`;
- `late` = `routine.task_status == "late"`.

## 8. Grade do mês (FR-023)

`GET /api/medication/residents/{id}/grid?month=YYYY-MM` (padrão: o mês de hoje). `doses.grid(meds, tasks, administrations, month, now)` é puro:

- **Linhas de horário fixo:** a união de:
  - (medicamento, hora) das doses gravadas no mês (`tasks.doses(resident, start, end)`);
  - (medicamento, hora) do agendamento **atual** dos medicamentos `scheduled` com `in_routine` cujo período cruza o mês.

  Medicamentos com `in_routine == false` e sem dose gravada no mês ficam fora. A ordem é por nome, concentração e hora; um encerrado aparece junto do que o substituiu.
- **Linhas "se necessário":** uma linha por medicamento `prn` cujo período cruza o mês, sem hora.
- **Célula de horário fixo**, com `mark` resolvido nesta ordem:

  | Situação | `mark` |
  | --- | --- |
  | Há tarefa no dia, `completed` | `given` |
  | Há tarefa no dia, `skipped` | `not_given` |
  | Há tarefa no dia, `cancelled` | `none` |
  | Há tarefa no dia, `pending` atrasada | `late` |
  | Há tarefa no dia, `pending` não atrasada | `pending` |
  | Sem tarefa, dia futuro em que o agendamento atual prevê a dose | `pending` (previsão) |
  | Qualquer outro caso: fora do período, dia não previsto, dia não gerado | `none` (hachurado) |

  Cada célula leva `taskId` e, quando registrada, `administrationId`. O detalhe abre por `GET /doses/{taskId}`.
- **Célula de "se necessário":** `count` = os registros vigentes `given` do dia. O detalhe lista os registros do dia, a partir do mesmo payload (`entries`).

Resposta: `{month, days, today, rows: [{medicationId, name, strength, time|null, kind, cells: [...]}]}`. A grade não tem rota de escrita própria: "Corrigir" usa a correção do §6.
