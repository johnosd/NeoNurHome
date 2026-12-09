# Modelo de dados — 011 Associação e agendamento

Migração `backend/app/db/migrations/0004_care_assignments.sql`, aplicada só por `python -m app.db.migrate` (nunca na partida). Nenhum dado clínico: só o vínculo residente × modelo e quando ele acontece.

## `care_assignments`

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | `uuid` PK | gerado pelo servidor |
| `resident_id` | `uuid` NOT NULL → `residents(id)` | |
| `template_id` | `uuid` NOT NULL → `care_templates(id)` | |
| `template_version` | `integer` NOT NULL ≥ 1 | versão do modelo usada pelo residente (FR-019) |
| `starts_on` | `date` NOT NULL | início (FR-007) |
| `ends_on` | `date` NULL | fim planejado, inclusive; ≥ `starts_on` |
| `ended_at` | `timestamptz` NULL | encerramento explícito (FR-016); reabrir volta a NULL |
| `notes` | `text` NULL | até 500 caracteres |
| `paused_on` | `date` NULL | início da pausa (FR-015) |
| `resume_on` | `date` NULL | retomada; > `paused_on` |
| `schedules` | `jsonb` NOT NULL | lista de 1 a 10 agendamentos (abaixo), já normalizada pelo serviço |
| `version` | `integer` NOT NULL ≥ 1 | controle de edição (FR-025) |
| `created_at`, `updated_at` | `timestamptz` NOT NULL | |
| `updated_by_name` | `text` NOT NULL | fotografia do nome do autor |
| `deleted_at` | `timestamptz` NULL | exclusão lógica (FR-017) |

Índice único parcial `care_assignments_pair_unique (resident_id, template_id) WHERE deleted_at IS NULL` (FR-006) e índice por `template_id` WHERE `deleted_at IS NULL` (contagem de uso).

### Agendamento (elemento de `schedules`)

```json
{"kind": "daily|weekly|monthly|once", "times": ["07:00", "14:00"], "weekdays": [1, 2], "monthDays": [31], "onDate": "2026-12-24"}
```

`weekdays` só em `weekly` (1 = segunda … 7 = domingo); `monthDays` só em `monthly` (1..31); `onDate` só em `once`. Os campos que não valem para o tipo ficam vazios (`[]`/`null`). Horários sem repetir, em ordem crescente.

## `care_events` (alteração)

- `ADD COLUMN resident_id uuid NULL REFERENCES residents(id)`, `ADD COLUMN assignment_id uuid NULL REFERENCES care_assignments(id)`.
- O `CHECK` de `type` passa a aceitar também `assignment_created`, `assignment_updated`, `assignment_paused`, `assignment_resumed`, `assignment_ended`, `assignment_reopened`, `assignment_version_updated`, `assignment_deleted`.
- `template_id` e `template_name` continuam obrigatórios (o evento de associação cita o modelo); `version` = versão do modelo associada.
- Continua só de anexar (gatilho da 0003). `request_id` continua único entre todos os eventos.

## Uso do modelo (catálogo)

`used` de um modelo = existe associação com `deleted_at IS NULL`. `usedBy` = contagem dessas associações. `delete_template` recusa (`TemplateInUse`) quando `used`.

## Fake travado

`InMemoryAssignmentStore` (`backend/tests/contracts/assignment_fakes_011.py`) grava os eventos em `InMemoryCareStore.events` e mantém `InMemoryCareStore.used` coerente com as associações não excluídas. `InMemoryLogsStore011` acrescenta o residente (nome atual do cadastro) aos eventos de associação.
