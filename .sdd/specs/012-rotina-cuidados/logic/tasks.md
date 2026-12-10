# Lógica: geração, reconciliação, situação e reserva (012)

Funções puras em `backend/app/care/routine.py`. Casos de uso em `backend/app/care/task_service.py`. Persistência condicional em `TaskStore` (Protocol congelado por `task_fakes_012.py`).

## Por que não há um job agendado

A prévia roda no Cloud Run com mínimo de 0 instâncias e não há agendador. Para que as tarefas "existam sem ninguém abrir o painel" (FR-004 e SC-003), a geração é de **recuperação determinística**:

- Os dias ainda não gerados são gerados na primeira leitura ou escrita que precisa deles.
- O resultado é o mesmo da geração na hora certa, porque **toda mudança que afeta a geração gera antes os dias pendentes até hoje com o estado antigo**. Isso vale para criar, editar, pausar, retomar, encerrar, reabrir, atualizar a versão ou excluir uma associação, e para arquivar ou reativar um residente.
- Por indução, o estado atual de cada associação é o estado que valeu em todo dia ainda não gerado.

## `ensure(now)`

1. `today = local_now(now).date()`.
2. `last = store.last_materialized()`.
3. Escolher o primeiro dia a gerar:
   - com `last`, é `last + 1`;
   - sem `last`, é a menor data local de `created_at` entre as associações vivas de residentes ativos;
   - sem associação, é `today`.
4. Para cada dia `d`, do primeiro até `today` inclusive:
   - `tasks = ⋃ desired_tasks(a, d, after=a.created_at)` para cada associação viva `a` de cada residente **ativo** (residentes: `list_residents(archived=False)`; associações: `list_for_resident`);
   - `store.materialize(d, tasks, at=now)`.
5. Se `last >= today`, não há nada a fazer. É o caminho comum: uma leitura.

O custo é N+1 consultas (residentes × associações), uma vez por dia, para dezenas de residentes (R-004).

## `desired_tasks(record, day, after)`

`occurrences_on(record, day)`:

- devolve vazio se `day < starts_on`, se `ends_on` existe e `day > ends_on`, ou se o dia está em pausa (`paused_on <= day < resume_on`, a mesma regra de `schedule._paused_on_day`);
- senão, devolve `schedule.times_on(schedules, day)`, sem repetição;
- com `ended_at`, ficam só os horários com `house_instant(day, t) <= ended_at`.

Para cada horário, cria `NewTask(template_version=record.state.template_version, scheduled_at=house_instant(day, t))`. Ficam só os de `scheduled_at > after`.

## `reconcile_assignment(record, now)`

Roda depois de toda mudança de associação.

```text
ensure(now)                      # já chamado ANTES da mudança; idempotente
today = local_now(now).date()
desired = desired_tasks(record, today, after=now)   # vazio se excluída, encerrada ou residente arquivado
store.reconcile(record.id, after=now, now=now, ttl=LOCK_TTL, desired=desired)
```

- Só o dia de hoje: os dias seguintes ainda não existem e vão nascer do estado novo.
- O store só mexe em tarefas `pending` ou `cancelled` sem reserva ativa e com `scheduled_at > now`.
- "Em atendimento", concluídas, não realizadas e atrasadas nunca mudam (atrasadas têm `scheduled_at < now`). Isso cumpre FR-027 e SC-006.
- Uma tarefa cancelada que volta a ser desejada é a **mesma** linha: ela volta a `pending`, sem duplicar.
- Na atualização de versão, a tarefa pendente futura recebe a nova `template_version`.

## Ganchos

- **`AssignmentService`** (011) ganha o parâmetro opcional `tasks` (o `TaskSync`). Em `create`, `_change` e `delete`:
  - `await tasks.ensure(now)` **antes** de gravar;
  - `await tasks.reconcile_assignment(record, now)` **depois** de gravar.

  Uma ação sem efeito (estado igual) não chama nada.
- **`ResidentsService.set_archived`** (006) ganha observadores opcionais (`archive_watchers`), ligados em `main.py` depois de montar o runtime de cuidados:
  - antes de gravar, `before_archive(resident_id)` chama `ensure`;
  - depois de gravar, `after_archive(resident_id, archived)` reconcilia cada associação do residente. Com `archived=True`, o `desired` é vazio.
- Falha no gancho:
  - a mudança da associação ou do residente já foi gravada, e o erro é registrado no log do servidor;
  - a próxima leitura da Rotina **não** conserta sozinha (R-005). Por isso, os ganchos rodam na mesma requisição e os testes cobrem o caminho feliz.

## Situação exibida (`task_status(task, now)`)

```text
completed -> done; skipped -> skipped; cancelled -> cancelled
pending:  reserva ativa (now < seen_at + 15 min)        -> in_progress
          now > scheduled_at + 30 min                   -> late
          senão                                         -> pending
```

## Janela de registro (`window_open(task, now)`)

`local_now(now).date() <= task.day + 1 dia`: até 23:59 do dia seguinte, no horário local (FR-021).

| Ação | Precisa da janela aberta? |
| --- | --- |
| `start`, `complete`, `undo-skip` | sim |
| `skip`, `correct` | não |

`late_record(task, done_at)` = `done_at > scheduled_at + 30 min`.

## Reserva

- **`start`**:
  - reserva nova grava o evento `task_started`;
  - com reserva do próprio ainda ativa, só renova `seen_at`, sem evento;
  - reserva ativa de outra pessoa levanta `TaskTaken`.
- **PostgreSQL**:
  - `SELECT … FOR UPDATE` na linha, decisão e `UPDATE` mais o evento, tudo na mesma transação;
  - duas reservas simultâneas: exatamente uma vence (SC-002, teste de conformidade com `asyncio.gather`).
- **Renovação pela tela**: enquanto o popup do dono está aberto e há interação, a tela chama `start` de novo, no máximo uma vez por minuto e sempre antes de 15 minutos. Sem interação, a tela não renova e a reserva expira.
- **`release`**: com reserva ativa, a liberação grava o evento `task_released`. A expiração não grava nada.
- **`complete` e `skip`**: valem se não houver reserva ativa de outra pessoa, sem reserva ou com reserva expirada. Isso cumpre FR-018.

## Visões

- **Nomes**:
  - residente: `residents.get` (inclui arquivados), uma busca por residente da página;
  - modelo e campos da versão: `care.get_version(template_id, version)`;
  - `period`: `schedule.summary` da associação atual. Associação excluída mostra `period: null`.
- **Previsão (`date > today`)**: para cada residente ativo e cada associação viva, `occurrences_on(a, date)`. As linhas têm `id: null`, `status: "pending"` e `canStart: false`.

## Pausa geral (US8, D-013) e limite da recuperação (D-014)

Estado em `RoutineStateStore` (`backend/app/care/routine_state.py`):

- `pauses() -> list[RoutinePause]`, onde `RoutinePause` tem `id`, `started_at`, `started_by_id`/`name`, `reason`, `resume_on: date | None`, `ended_at` e `ended_by_id`/`name`.
- `start_pause(...)` e `end_pause(...)`: cada uma grava o evento na mesma transação (`routine_paused`/`routine_resumed`, com `request_id`).
- `mark_not_generated(days)` e `not_generated(day) -> bool`.

Implementação PostgreSQL e implementação em memória no app (R-010).

```text
pause_end(p)  = p.ended_at  ou  house_instant(p.resume_on, 00:00)  ou  +infinito
paused_at(t)  = existe p com p.started_at <= t < pause_end(p)
ativa agora   = paused_at(now)
```

- **`desired_tasks`** descarta todo `NewTask` com `paused_at(scheduled_at)`. A previsão e o `ensure` usam a mesma regra.
- **`pause(actor, reason, resume_on)`**:
  - só o gestor;
  - motivo de 1 a 200 caracteres, espaços reduzidos;
  - `resume_on > hoje`;
  - com uma pausa já ativa: 200 sem efeito.

  Ordem: `ensure(now)` → `start_pause` → para cada associação viva de residente ativo, `reconcile(after=now, desired=desired_tasks(..., after=now))`. Esse `desired` sai vazio, porque tudo depois de `now` está pausado.
- **`resume(actor)`**:
  - só o gestor;
  - sem pausa ativa: 200 sem efeito.

  Ordem: `ensure(now)` → `end_pause(ended_at=now)` → `reconcile` de todas com `after=now`. As tarefas canceladas de horário futuro voltam; as do período pausado continuam canceladas.
- **Volta pela data:** nada é gravado. Os dias `>= resume_on` simplesmente nascem no `ensure`.

**`ensure` com limite (D-014)**

```text
first = max(dia seguinte a last_materialized (ou menor created_at), today - 1)
dias entre (last_materialized + 1) e (first - 1)  -> mark_not_generated
gerar first..today
```

A visão do dia traz:

- `notGenerated: true` quando `not_generated(date)`;
- `pause: {since, by, reason, resumeOn} | null`, quando a pausa ativa ou alguma pausa cobre a data.

## Atividade pontual (US9, D-015)

- **`add(actor, resident_id, body)`**:
  1. Qualquer perfil.
  2. Residente ativo; senão, `409 resident-archived`.
  3. `requestId` com replay.
  4. `templateId` (modelo **ativo**; senão, `409 template-unavailable`) **ou** `title` (1 a 100 caracteres, espaços reduzidos); exatamente um dos dois. Senão, `400 invalid-field template required`.
  5. `when`:
     - `"now"`: `day`/`time` = minuto atual local, `claim = True`;
     - ou `{date, time}`, com `date` de hoje até hoje + 60 dias (`past-date`, `too-far`) e `time` `HH:MM`.
  6. `store.add_adhoc(NewAdhocTask(... template_version = versão atual ou 0), event = task_added)`.

  Na pausa geral, a inclusão é permitida.
- **`cancel(actor, task_id, body)`**:
  1. `kind = adhoc`; senão, `409 task-closed`.
  2. Quem incluiu, enfermeiro ou gestor; senão, 403.
  3. `reason` de 1 a 200 caracteres.
  4. `store.cancel_adhoc` (`pending` e sem reserva ativa de outro); evento `task_cancelled`.
- **Formulário da Atividade livre** (`record.FREE_ACTIVITY`): um campo `note`, `textarea`, opcional, até 2000 caracteres. `alerts` é sempre `{}`.
- **Arquivar o residente** (`reconcile_resident`): além das associações, cancela as pontuais `pending` futuras sem reserva ativa, com o motivo "Residente arquivado" e o autor = quem arquivou.
- **Lista do dia e previsão:** as pontuais gravadas da data entram na lista. Na previsão (data futura), aparecem com `id`, mas com `canStart: false`.
