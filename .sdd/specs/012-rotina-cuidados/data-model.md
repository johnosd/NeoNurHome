# Data Model: Rotina (012)

Migração nova `backend/app/db/migrations/0005_care_tasks.sql`, aplicada só por `python -m app.db.migrate`. A partida recusa um esquema desatualizado **mesmo com o módulo desligado**, por isso a `0005` precisa ir para o banco da prévia antes do push para `main` (R-001).

## `care_tasks`: uma ocorrência agendada

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | gerado pelo servidor |
| `resident_id` | uuid NOT NULL → `residents(id)` | |
| `assignment_id` | uuid NOT NULL → `care_assignments(id)` | |
| `template_id` | uuid NOT NULL → `care_templates(id)` | |
| `template_version` | integer NOT NULL ≥ 1 | versão do formulário; só muda enquanto a tarefa está pendente futura (FR-027) |
| `day` | date NOT NULL | data local da casa |
| `time` | time NOT NULL | horário local da casa (minuto cheio) |
| `scheduled_at` | timestamptz NOT NULL | `day` + `time` em America/Sao_Paulo (`routine.house_instant`) |
| `status` | text NOT NULL | `pending` \| `completed` \| `skipped` \| `cancelled` |
| `lock_holder_id` | uuid → `access_accounts(id)` | reserva; NULL = sem reserva |
| `lock_holder_name` | text | fotografia do nome |
| `lock_started_at`, `lock_seen_at` | timestamptz | ativa enquanto `now < lock_seen_at + 15 min` |
| `values` | jsonb | só em `completed`; chaves = `key` dos campos da versão |
| `alerts` | jsonb NOT NULL DEFAULT `'{}'` | `{key: "low"\|"high"}` |
| `done_by_id` | uuid → `access_accounts(id)` | autor da conclusão ou do não realizado |
| `done_by_name` | text | |
| `done_at` | timestamptz | horário real (FR-022) |
| `skip_reason` | text | `refused` \| `away` \| `hospital` \| `asleep` \| `other` |
| `skip_note` | text | 1 a 500 caracteres; obrigatória em `other` |
| `version` | integer NOT NULL ≥ 1 | +1 a cada gravação (FR-026) |
| `created_at`, `updated_at` | timestamptz NOT NULL | |

Restrições:

- `UNIQUE (assignment_id, day, time)`: um horário gera uma tarefa (FR-006). A geração usa `ON CONFLICT DO NOTHING`.
- Um CHECK amarra os campos de cada situação:
  - `completed` exige `values`, `done_*`, e `skip_*` nulos;
  - `skipped` exige `skip_reason`, `done_*`, e `values` nulo;
  - `pending` e `cancelled` exigem `values`, `done_*` e `skip_*` nulos;
  - só `pending` pode ter reserva.
- Índices:
  - `(day, scheduled_at, id)`: lista do dia;
  - `(assignment_id, scheduled_at)`: reconciliação;
  - `(resident_id, done_at DESC, id DESC) WHERE status IN ('completed','skipped')`: registros do residente.

## `care_task_days`: marca dos dias já gerados

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `day` | date PK | dia local gerado por inteiro |
| `materialized_at` | timestamptz NOT NULL | |

Fica na mesma transação das tarefas do dia. `last_materialized()` lê `max(day)`.

## `care_task_corrections`: histórico das correções (só de anexar)

| Coluna | Tipo |
| --- | --- |
| `id` | bigint IDENTITY PK |
| `task_id` | uuid NOT NULL → `care_tasks(id)` |
| `at` | timestamptz NOT NULL |
| `actor_id` | uuid NOT NULL → `access_accounts(id)` |
| `actor_name` | text NOT NULL |
| `before`, `after` | jsonb NOT NULL |

Gatilho `care_append_only()` (0003) contra UPDATE e DELETE.

## `care_events`: eventos da Rotina no mesmo registro

- Nova coluna `task_id uuid REFERENCES care_tasks(id)`.
- O CHECK de tipo ganha `task_started`, `task_released`, `task_completed`, `task_skipped`, `task_skip_undone` e `task_corrected`.
- **Substituir** `care_events_assignment_refs` da 0004. Ela exige `(type LIKE 'assignment\_%') = (resident_id IS NOT NULL AND assignment_id IS NOT NULL)`, o que recusaria os eventos `task_*`, que têm residente e associação. A nova regra:
  - `template_*`: `resident_id`, `assignment_id` e `task_id` nulos;
  - `assignment_*`: `resident_id` e `assignment_id` preenchidos, `task_id` nulo;
  - `task_*`: os três preenchidos.
- `template_id`, `template_name` e `version` dos eventos `task_*` = o modelo e a versão da tarefa.
- `request_id` continua único entre catálogo, associações e Rotina. `task_started` e `task_released` gravam `request_id` nulo.

## Entidades em código (`backend/app/care/task_models.py`)

- `NewTask`: a ocorrência desejada.
- `TaskRecord`: a linha completa. `lock` pode estar expirada; quem lê compara com o relógio.
- `Lock`: a reserva.
- `Correction`: uma correção do histórico.
- Situação exibida (`routine.task_status`):
  - `in_progress` = `pending` com reserva ativa;
  - `late` = `pending`, sem reserva ativa, com `now > scheduled_at + 30 min`;
  - `done` = `completed`;
  - os demais repetem o valor gravado.

## Pausa geral e dias não gerados (US8, D-013/D-014)

**`care_routine_pauses`**

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | |
| `started_at` | timestamptz NOT NULL | |
| `started_by_id` | uuid NOT NULL → `access_accounts(id)` | |
| `started_by_name` | text NOT NULL | |
| `reason` | text NOT NULL | 1 a 200 caracteres |
| `resume_on` | date | data de retorno opcional |
| `ended_at` | timestamptz | retomada manual |
| `ended_by_id` | uuid → `access_accounts(id)` | |
| `ended_by_name` | text | |

- Só pode haver uma pausa aberta: índice único parcial `WHERE ended_at IS NULL`.
- Uma pausa vencida pela data **não** é fechada no banco. Por isso, antes de abrir uma nova, o serviço fecha a anterior vencida com `ended_at = house_instant(resume_on, 00:00)`, sem evento.

**`care_routine_not_generated`**

| Coluna | Tipo |
| --- | --- |
| `day` | date PK |
| `marked_at` | timestamptz NOT NULL |

**`care_events`**

- Os tipos ganham `routine_paused` e `routine_resumed`.
- `template_id` e `template_name` passam a ser anuláveis **só** nesses dois tipos (CHECK). Nos outros, continuam obrigatórios.
- Para `routine_*`, `resident_id`, `assignment_id` e `task_id` ficam nulos.
- O motivo da pausa entra na coluna nova `detail text`, preenchida só em `routine_paused`.

## Atividade pontual (US9, D-015)

**`care_tasks`** ganha estas colunas:

- `kind text NOT NULL DEFAULT 'scheduled' CHECK (kind IN ('scheduled','adhoc'))`;
- `title text`: de 1 a 100 caracteres, só na Atividade livre;
- `added_by_id uuid` → `access_accounts(id)` e `added_by_name text`;
- `cancel_reason text`: de 1 a 200 caracteres.

Regras (CHECK):

- `scheduled`: `assignment_id` e `template_id` obrigatórios; `title`, `added_by_*` e `cancel_reason` nulos.
- `adhoc`:
  - `assignment_id` nulo e `added_by_*` obrigatórios;
  - exatamente um entre `template_id` e `title`;
  - `template_version = 0` quando é Atividade livre.
- `cancel_reason` só com `status = 'cancelled'` e `kind = 'adhoc'`.

O CHECK de `care_events` aceita os eventos `task_*`:

- `task_id` e `resident_id` são obrigatórios;
- `assignment_id` e o modelo ficam nulos na pontual e na Atividade livre;
- novos tipos: `task_added`, `task_cancelled`;
- `template_name` usa o título da Atividade livre como fotografia.
