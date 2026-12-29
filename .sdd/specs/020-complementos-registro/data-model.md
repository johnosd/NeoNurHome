# Data Model: 020 Complementos de registro

Uma migração: `backend/app/db/migrations/0010_complementos_registro.sql` (a 016, adiada, planejou `0008`; quando voltar, usa a próxima livre, R-004). Tudo é **aditivo**: nenhuma coluna existente muda de tipo, nenhum dado antigo é reescrito, exceto o preenchimento do prontuário dos residentes existentes (FR-011).

## 1. Medicação (US1)

### `med_requests` (+3 colunas)

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `dose_variable` | boolean NOT NULL DEFAULT false | FR-001 |
| `dose_unit` | text | 1 a 20 caracteres |
| `dose_rule` | text | 1 a 500 caracteres |

`CHECK (dose_variable = (dose_unit IS NOT NULL AND dose_rule IS NOT NULL))`. Com dose variável, `dose` (NOT NULL na 0008) guarda `"Dose variável (<unidade>)"` (D-006), e é isso que a cópia do registro (`med_dose`) leva.

### `med_administrations` (+3 colunas)

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `applied_amount` | numeric(6,2) | `> 0` e `<= 9999.99`; só com `outcome = 'given'` |
| `applied_unit` | text | cópia de `dose_unit` no momento; junto com `applied_amount` |
| `reason` | text | `IN ('refused','away','hospital','asleep','held','out_of_stock','other')`; só com `outcome = 'not_given'` |

`CHECK ((applied_amount IS NULL) = (applied_unit IS NULL))`, `CHECK (applied_amount IS NULL OR outcome = 'given')`, `CHECK (reason IS NULL OR outcome = 'not_given')`. A regra "dose variável exige dose aplicada" e "não administrado exige motivo" fica no serviço (as linhas antigas não têm nenhum dos dois; R-001). O CHECK de nota da 0008 não muda (nota continua obrigatória no "não", decisão de 2026-12-27).

`med_administration_series`: `CREATE OR REPLACE VIEW` com as colunas atuais na mesma ordem e, no fim, `applied_amount`, `applied_unit`, `reason`.

## 2. Registro profissional (US2)

### `access_registrations` (nova, só de anexar)

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | bigint identity PK | ordem de gravação |
| `account_id` | uuid NOT NULL → `access_accounts` | |
| `council` | text | `IN ('COREN','CRM','CRN','CREFITO','CRP','CRESS','CRF','OUTRO')`; NULL = registro removido |
| `other` | text | `^[A-Z0-9]{2,12}$`; obrigatório só com `OUTRO` |
| `number` | text | `^[A-Z0-9-]{1,20}$` |
| `uf` | text | 2 letras (lista em `catalog.UFS`, conferida no serviço) |
| `at` | timestamptz NOT NULL | |
| `actor_id` | uuid → `access_accounts` | |
| `actor_name` | text NOT NULL | |

`CHECK ((council IS NULL) = (number IS NULL) AND (council IS NULL) = (uf IS NULL))`, `CHECK ((council = 'OUTRO') = (other IS NOT NULL))` (com `council` NULL, `other` NULL). Índice `(account_id, at, id)`. Trigger `care_append_only` (já existe desde a 0003). Vigente = última linha da conta. "Registro de X no instante T" = última linha com `at <= T` (D-004).

`access_audit.type` ganha `'registration_changed'` (`detail = {"from": rótulo|null, "to": rótulo|null}`). `AuditType` (models.py) ganha o mesmo literal.

## 3. Prontuário (US2)

### `residents` (+1 coluna) e `resident_record_counter` (nova)

- `residents.record_number integer`: preenchida na migração por `ROW_NUMBER() OVER (ORDER BY created_at, id)` (FR-011), depois `SET NOT NULL` e `UNIQUE`.
- Trigger `BEFORE UPDATE OF record_number` que recusa qualquer mudança (nunca muda, FR-010).
- `resident_record_counter (id boolean PRIMARY KEY DEFAULT true CHECK (id), last integer NOT NULL)`, uma linha, iniciada com `COALESCE(max(record_number), 0)`.
- Um trigger `BEFORE INSERT` faz `UPDATE resident_record_counter SET last = last + 1 RETURNING last INTO NEW.record_number` **na mesma transação** do `INSERT` (D-005; o store de residentes não muda o `INSERT`): sem lacuna quando a criação falha (CPF repetido) e serializada entre criações simultâneas (bloqueio da linha). Sequência (`nextval`) foi rejeitada porque não volta atrás no erro.

## 4. Avaliação de enfermagem (US3)

### `nursing_assessments` (nova; estado vigente)

`id uuid PK`, `resident_id uuid NOT NULL → residents`, `version integer NOT NULL CHECK (version >= 1)`, `assessed_on date NOT NULL`, `created_at`, `created_by_id → access_accounts`, `created_by_name`, `updated_at`, `updated_by_name`. Índice `(resident_id, assessed_on, created_at, id)`. O tipo ("Admissão"/"Reavaliação") **não** é gravado: é calculado na leitura (a menor `(assessed_on, created_at, id)` do residente é a Admissão).

### `nursing_assessment_versions` (nova, só de anexar)

`assessment_id → nursing_assessments`, `version integer`, PK `(assessment_id, version)`, `assessed_on date`, `data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object')`, `actor_id → access_accounts NOT NULL`, `actor_name text NOT NULL`, `actor_registration text` (rótulo copiado no momento, FR-009), `recorded_at timestamptz NOT NULL`, `request_id uuid UNIQUE`.

### `nursing_assessment_measures` (nova, só de anexar)

`id bigint identity PK`, `assessment_id`, `version`, FK `(assessment_id, version)` → versões, `resident_id`, `variable_code text NOT NULL` (sem FK: `altura` e `pulso` não são variáveis do catálogo, logic/avaliacao.md §3), `value_number numeric(10,2) NOT NULL`, `unit text NOT NULL`, `measured_at timestamptz NOT NULL` (meio-dia no fuso da casa da data da avaliação, D-008). Sem faixa nem alerta nesta entrega (R-007).

### Eventos

`resident_history.type` ganha `'assessment_recorded'` e `'assessment_corrected'` com `changes = {"nursingAssessment": {"before": {...}|null, "after": {"assessedOn": "AAAA-MM-DD", "version": n}}}`: a projeção da 006 mascara o item oculto como `"hidden"` sem código novo (D-010).

### `resident_measurement_series` (visão nova, porta de leitura do relatório)

`UNION ALL` de:

1. `care_observation_series` com `kind = 'number'` e `variable_code IS NOT NULL`: `source = 'routine'`, `date_only = false`, `task_id`, `assessment_id = NULL`, faixa e alerta da época;
2. as medidas da versão vigente de cada avaliação: `source = 'assessment'`, `date_only = true`, `task_id = NULL`, faixa e alerta NULL, autor da versão.

Colunas: `resident_id, variable_code, measured_at, date_only, value_number, unit, range_min, range_max, alert, source, task_id, assessment_id, recorded_by_id, recorded_by_name`. Não é exposta por rota (como as outras séries).

## 5. Plantões (US4)

### `care_shift_configs` (nova, só de anexar)

`version integer PRIMARY KEY CHECK (version >= 1)`, `shifts jsonb NOT NULL CHECK (jsonb_typeof(shifts) = 'array')` (lista `[{key, name, start, end}]` já validada; vazia = "Remover todos"), `at timestamptz NOT NULL`, `actor_id → access_accounts NOT NULL`, `actor_name text NOT NULL`, `request_id uuid UNIQUE`. Vigente = maior `version`; nenhuma linha = sem plantões (versão 0). A gravação usa `INSERT ... version = vigente + 1`; a PK recusa a corrida (vira `ShiftsConflict`).

`care_events.type` ganha `'shifts_changed'` (cai no ramo `ELSE` do `care_events_refs`: sem modelo, sem residente, `detail` = "Diurno 07:00–19:00 · Noturno 19:00–07:00" depois de "antes → "). `CareEventType` ganha o literal **junto com a migração** (há teste que confere os dois, `test_db_migrate.py::test_0008…`).

## Reuso dos dados (`.planning/memory/dados-reuso.md`)

- Dose: `med_administration_series` passa a ter a dose aplicada com a unidade da época e o motivo categorizado.
- Medidas: o relatório lê `resident_measurement_series` (rotina + avaliação), pelo `variable_code`.
- Autoria: `access_registrations` responde o registro profissional de qualquer autor em qualquer instante, sem copiar colunas em cada tabela.
- Avaliação: `data` é JSON com chaves estáveis em inglês (logic/avaliacao.md §2), opções com o texto do papel; nenhuma pontuação.
