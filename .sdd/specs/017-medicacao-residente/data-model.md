# Data Model: 017 Medicação

Migração nova: `backend/app/db/migrations/0008_medication.sql`. Ela é aplicada só por `python -m app.db.migrate` e nunca na partida. Para o banco da prévia, a migração exige autorização do usuário.

A app recusa partir com o esquema desatualizado mesmo com o módulo desligado, como nas migrações 0002 a 0007. Por isso a `0008` precisa estar na prévia **antes** do push para `main`.

Pela ADR-012, nenhuma tabela tem identificador de instituição. Os nomes das colunas seguem FHIR R5 só como referência (MedicationRequest e MedicationAdministration).

## Tabelas novas

### `med_prescription_files`: arquivo da receita (foto ou PDF)

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | gerado pelo servidor; a chave no armazenamento é `residents/<resident_id>/<id>` (`files.object_key`) |
| `resident_id` | uuid NOT NULL FK `residents` | |
| `content_type` | text NOT NULL | `image/jpeg`, `image/png` ou `application/pdf`, detectado pelo conteúdo |
| `size` | integer NOT NULL | entre 1 e 10 MB |
| `request_id` | uuid NOT NULL UNIQUE | reenvio do upload devolve o mesmo arquivo |
| `uploaded_at` | timestamptz NOT NULL | |
| `uploaded_by_id` | uuid FK `access_accounts` | |
| `uploaded_by_name` | text NOT NULL | |

Um arquivo que nunca foi ligado a uma receita fica órfão (envio em dois passos, R-004). Ele não é servido, porque só se lê o arquivo pela receita.

### `med_prescriptions`: receita (documento opcional)

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | |
| `resident_id` | uuid NOT NULL FK `residents` | |
| `file_id` | uuid NOT NULL FK `med_prescription_files` | do mesmo residente (o serviço e o store conferem) |
| `doctor` | text NOT NULL | 1 a 100 |
| `crm` | text | 1 a 30 |
| `issued_on` | date NOT NULL | |
| `valid_until` | date | `>= issued_on` |
| `notes` | text | 1 a 500 |
| `version` | integer NOT NULL | ≥ 1 |
| `deleted_at` | timestamptz | exclusão lógica (FR-006) |
| `created_at`, `created_by_name`, `updated_at`, `updated_by_name` | | |

### `med_requests`: medicamento do residente

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | |
| `resident_id` | uuid NOT NULL FK `residents` | |
| `prescription_id` | uuid FK `med_prescriptions` | opcional |
| `name` | text NOT NULL | 1 a 100 |
| `strength` | text NOT NULL | concentração, 1 a 100 |
| `form` | text NOT NULL | um de `FORMS` (`models.py`) |
| `route` | text NOT NULL | um de `ROUTES` |
| `dose` | text NOT NULL | 1 a 100 |
| `kind` | text NOT NULL | `scheduled` ou `prn` |
| `schedule` | jsonb | só em `scheduled`: um objeto `schedule_json` da 011 com `kind` `daily` ou `weekly` e de 1 a 12 horários |
| `in_routine` | boolean NOT NULL | `false` em `prn` |
| `prn_when` | text | obrigatório em `prn` (1 a 500); NULL em `scheduled` |
| `prn_limit` | text | só em `prn` (1 a 500) |
| `starts_on` | date NOT NULL | |
| `ends_on` | date | último dia com doses (inclusive); na troca e no encerramento futuro pode ser `starts_on - 1` (D-006) |
| `ended_at` | timestamptz | encerramento "hoje" (logic/lifecycle.md §3) |
| `end_reason` | text | 1 a 200 |
| `guidance` | text | orientações, 1 a 500 |
| `replaces_id` | uuid UNIQUE FK `med_requests` | "Substitui" |
| `replaced_by_id` | uuid UNIQUE FK `med_requests` | "Substituído por" |
| `version` | integer NOT NULL | |
| `created_at`, `created_by_name`, `updated_at`, `updated_by_name` | | |

Os CHECKs garantem os campos de cada `kind`:

- `scheduled`: `schedule` presente, `prn_*` NULL;
- `prn`: `schedule` NULL, `in_routine = false`, `prn_when` presente.

Índices: `(resident_id, created_at)` e `(kind, in_routine) WHERE kind = 'scheduled' AND in_routine`.

### `med_changes`: antes e depois (só de anexar)

`id` bigint identity, `medication_id` uuid FK nulo, `prescription_id` uuid FK nulo (exatamente um dos dois), `at`, `actor_id`, `actor_name`, `before` jsonb, `after` jsonb e `request_id` uuid.

O trigger `care_append_only()` recusa UPDATE e DELETE. Só os campos que mudaram entram em `before` e `after`, com os mesmos nomes da API (`strength`, `schedule`, `inRoutine` etc.).

### `med_administrations`: registro de dose (só de anexar)

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | |
| `medication_id` | uuid NOT NULL FK `med_requests` | |
| `resident_id` | uuid NOT NULL FK `residents` | |
| `task_id` | uuid FK `care_tasks` | NULL no "se necessário" |
| `scheduled_at` | timestamptz | horário previsto (dose); NULL no "se necessário" |
| `given_at` | timestamptz NOT NULL | horário informado (prn) ou instante do registro (dose) |
| `outcome` | text NOT NULL | `given` ou `not_given` |
| `note` | text | 1 a 500; obrigatória em `not_given` e em prn (CHECK) |
| `actor_id` | uuid NOT NULL FK `access_accounts` | |
| `actor_name` | text NOT NULL | |
| `recorded_at` | timestamptz NOT NULL | |
| `med_name`, `med_strength`, `med_form`, `med_route`, `med_dose` | text NOT NULL | cópia vigente no registro (FR-018) |
| `replaces_id` | uuid UNIQUE FK `med_administrations` | correção; um registro é corrigido no máximo uma vez (a cadeia continua no novo) |
| `request_id` | uuid UNIQUE | idempotência |

O trigger `care_append_only()` recusa UPDATE e DELETE. O registro **vigente** é aquele que nenhum outro substitui (`replaced_by_id` é calculado na leitura).

Índices: `(resident_id, given_at)`, `(medication_id, given_at)` e `(task_id) WHERE task_id IS NOT NULL`.

## View para relatórios e IA (FR-018, `dados-reuso.md`)

`med_administration_series`: uma linha por registro **vigente**, com os campos abaixo e sem texto livre além da observação. Ela é a porta de leitura de relatórios futuros (PDF, entrega 4), como a `care_observation_series` da 015. Nenhuma rota a expõe nesta feature.

- `resident_id`, `medication_id`, `task_id`;
- `scheduled_at`, `given_at`, `outcome`, `note`;
- `actor_id`, `actor_name`, `recorded_at`;
- a cópia `med_*`;
- `is_prn`, `corrected` (bool).

## Alterações em tabelas existentes

### `care_tasks` (012)

- Nova coluna `medication_id uuid REFERENCES med_requests(id)`.
- `kind` CHECK passa a `('scheduled','adhoc','medication')`.
- `care_tasks_kind_fields` ganha o ramo `medication`: `assignment_id IS NULL AND template_id IS NULL AND template_version = 0 AND title IS NULL AND added_by_name IS NULL AND cancel_reason IS NULL AND medication_id IS NOT NULL`. Os ramos existentes exigem `medication_id IS NULL`.
- Novo índice único parcial `care_tasks_dose_unique (medication_id, day, "time") WHERE medication_id IS NOT NULL`: uma dose por horário. O `UNIQUE (assignment_id, day, time)` não vale com `assignment_id` NULL.
- Situação da dose: `completed` com `values = {"administered": true}` em "Sim"; `skipped` com `skip_reason = 'other'` e `skip_note` = observação em "Não" (o CHECK `care_tasks_status_fields` já aceita). A verdade é o registro vigente em `med_administrations`, e a tarefa é só a projeção na Rotina (D-003).
- `materialize` usa `ON CONFLICT DO NOTHING` sem alvo fixo, para servir às duas chaves únicas. Conferir a consulta atual em `task_postgres.py`.

### `care_events` (010–015)

- Novas colunas `medication_id uuid REFERENCES med_requests(id)` e `prescription_id uuid REFERENCES med_prescriptions(id)`.
- `care_events_type_check` ganha os 12 tipos novos de `CareEventType` (`models.py`): `medication_*`, `prescription_*`, `dose_recorded`, `dose_corrected` e `prn_recorded`.
- `care_events_refs` ganha os ramos:
  - `medication_*`: `template_name`, `resident_id` e `medication_id` NOT NULL; `template_id`, `assignment_id`, `task_id` e `variable_code` NULL; `detail` = motivo opcional;
  - `prescription_*`: `template_name`, `resident_id` e `prescription_id` NOT NULL; os demais NULL;
  - `dose_*` e `prn_recorded`: `template_name`, `resident_id` e `medication_id` NOT NULL; `task_id` só em `dose_*`; `detail` NULL;
  - nos ramos antigos, `medication_id IS NULL AND prescription_id IS NULL`.
  
  Partir do texto da `0007`, que é o vigente.
- Os eventos `task_started` e `task_released` de uma dose usam os ramos `task_%` da 012 (`template_id` NULL, `template_name` = "nome concentração" do medicamento) e **também** gravam `medication_id`. Por isso o ramo `task_%` passa a aceitar `medication_id` NOT NULL quando a tarefa é dose.
- `template_name` nos eventos de medicação guarda o nome na época: "Losartana potássica 100 mg" ou "Receita · Dr. Paulo Mendes".

## Configuração (sem tabela)

| Variável | Padrão | Regra |
| --- | --- | --- |
| `MEDICATION_ENABLED` | prévia `true`, produção `false` | `true`/`false`; outro valor recusa a partida citando só o nome |
| `MEDICATION_CAREGIVER_ROUTES` | `oral,topica` | códigos de `ROUTES` separados por vírgula, sem repetir; vazio = o cuidador não registra nenhuma via; código desconhecido recusa a partida citando só o nome |

## Estados exibidos (calculados na leitura, nunca gravados)

- **Medicamento** (`status`):
  - `replaced` se `replaced_by_id`;
  - senão `ended` se `ended_at` ou `ends_on < hoje`;
  - senão `future` se `starts_on > hoje`;
  - senão `active`.
- **Grupo** (`group`): `ended` para `ended` e `replaced`; senão `prn` para "se necessário"; senão `scheduled`.
- **Receita** (`validity`):
  - `expired` se `valid_until < hoje`;
  - `expiring` com `days` se `0 <= valid_until - hoje <= 7`;
  - `valid` se a data for mais distante;
  - `none` sem data.
