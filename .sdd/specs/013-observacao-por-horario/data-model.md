# Data Model: Observação por horário (013)

Migração nova: `backend/app/db/migrations/0006_care_task_notes.sql`. Ela só acrescenta: nenhuma coluna existente muda de sentido.

## `care_tasks` (012): colunas novas

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `note` | `text` | `NULL` ou de 1 a 500 caracteres. É a observação só deste horário. |
| `note_by_id` | `uuid REFERENCES access_accounts(id)` | Autor da última mudança. `NULL` quando `note` é `NULL`. |
| `note_by_name` | `text` | Fotografia do nome do autor. |
| `note_at` | `timestamptz` | Momento da última mudança. |
| `note_version` | `integer NOT NULL DEFAULT 0 CHECK (note_version >= 0)` | Conta as mudanças da observação (edição otimista, FR-008). É separada de `version` para que a renovação da reserva não gere conflito com quem edita. |
| `guidance_text` | `text` | Fotografia da orientação que valia ao concluir ou ao marcar não realizado (FR-012). `NULL` sem orientação. |
| `guidance_source` | `text CHECK (guidance_source IN ('task','assignment'))` | Origem da fotografia: observação deste horário ou da associação. |

CHECKs:

- `(note IS NULL) = (note_by_name IS NULL AND note_at IS NULL)`: o autor só existe com o texto.
- `(guidance_text IS NULL) = (guidance_source IS NULL)`.
- `guidance_text IS NULL OR status IN ('completed','skipped')`: só há fotografia depois do atendimento.

## `care_task_notes` (nova, só de anexar)

O rastro de cada criação, mudança ou remoção (FR-006). Base para Logs, relatórios e IA (`.planning/memory/dados-reuso.md`).

| Coluna | Tipo |
| --- | --- |
| `id` | `bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY` |
| `task_id` | `uuid NOT NULL REFERENCES care_tasks(id)` |
| `at` | `timestamptz NOT NULL` |
| `actor_id` | `uuid NOT NULL REFERENCES access_accounts(id)` |
| `actor_name` | `text NOT NULL` |
| `before` | `text` (`NULL` = não havia observação deste horário) |
| `after` | `text` (`NULL` = removida) |
| `request_id` | `uuid NOT NULL UNIQUE`, o mesmo `request_id` do evento em `care_events` |

- Índice `care_task_notes_by_task (task_id, id)`.
- `CHECK (before IS DISTINCT FROM after)`: só grava mudança real.
- Trigger `care_task_notes_no_update_delete` com `care_append_only()` (0003).

## `care_events`

- O CHECK de tipos ganha `'task_note_changed'` (lista completa da 0005 + este).
- `care_events_refs` não muda: `task_note_changed` cai no ramo `task\_%` (residente, tarefa e nome do cuidado obrigatórios; `detail` nulo). Na Atividade livre o "nome" é o título, como nos outros `task_*`.

## Logs (009)

O ramo `care` de `backend/app/logs/postgres.py` faz `LEFT JOIN care_task_notes n ON n.request_id = c.request_id` e, quando `c.type = 'task_note_changed'`, devolve `detail = {"before": n.before, "after": n.after}` (texto completo, até 500). Os outros tipos não mudam.

## Domínio (`backend/app/care/task_models.py`)

- `TaskRecord`: `note`, `note_by_id`, `note_by_name`, `note_at`, `note_version`, `guidance_text` e `guidance_source`, com padrão no fim. Os fakes travados da 012 continuam válidos.
- `NoteChange(task_id, at, actor_id, actor_name, before, after, request_id)`.
- `GuidanceSource = Literal["task", "assignment"]`.

## Regras de gravação

- `set_note` numa transação: `SELECT … FOR UPDATE` → `status = 'pending'` (senão `TaskClosed`) → `note_version` igual ao esperado (senão `TaskConflict`) → `UPDATE` das colunas `note_*` (`note_version + 1`, `version + 1`, `updated_at`) → `INSERT care_task_notes` → `INSERT care_events`. O reenvio do mesmo `request_id` levanta `RequestReplayed`, como os outros.
- `complete` e `skip` (012) passam a gravar, na mesma transação, `guidance_text`/`guidance_source`: `note`, se houver (`task`); senão `care_assignments.notes` da associação não excluída, se houver (`assignment`); senão `NULL`.
- `undo_skip` limpa `guidance_*`.
- `correct` não mexe em `guidance_*` nem em `note_*`.
