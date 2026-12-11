# Data model — variáveis, vínculos e observações

```text
care_variables 1──n care_variable_versions
      │ 1
      ├──n care_variable_links (modelo, chave) → variável; vale o mais recente
      └──n care_observations n──1 care_tasks, residents, care_templates
                 1──0..1 care_observation_supersessions
visão care_observation_series = vigentes + variável em vigor
```

- **Definição do modelo** (`care_templates.definition`, `care_template_versions.definition`): o campo ganha `"variable": "<code>"` quando a variável foi escolhida no editor. Definições antigas, sem a chave, são campos livres. Nenhuma linha existente é regravada.
- **`care_variable_versions.content`**: `{name, type, unit, min, max, options, active}`, com números em texto decimal, como na 010.
- **`care_tasks.values`** continua sendo o registro do atendimento. As observações são a leitura para relatório.

## Catálogo inicial (31 variáveis)

Chave e tipo casam com `seed.py`; tipo, unidade, faixa e alternativas são lidos de lá. Os 13 campos de texto e texto longo ficam livres (observações, evolução, intercorrências em texto, local da lesão, material, aspecto em texto, urina SVD).

| Chave (tipo) | Código | Nome |
| --- | --- | --- |
| `temperature` | `temperatura` | Temperatura |
| `heartRate` | `frequencia_cardiaca` | Frequência cardíaca (FC) |
| `respiratoryRate` | `frequencia_respiratoria` | Frequência respiratória (FR) |
| `saturation` | `saturacao` | Saturação |
| `systolic` | `pressao_sistolica` | Pressão sistólica |
| `diastolic` | `pressao_diastolica` | Pressão diastólica |
| `glucose` | `glicemia` | Glicemia |
| `volume` | `hidratacao_volume` | Volume de hidratação |
| `status` | `hidratacao_situacao` | Situação da hidratação |
| `oralHygieneTimes` | `higiene_bucal_vezes` | Higiene bucal, quantas vezes |
| `bodyHygiene` | `higiene_corporal` | Higiene corporal |
| `otherCare` | `higiene_outros_cuidados` | Outros cuidados de higiene |
| `skin` | `pele` | Pele |
| `nails` | `unhas` | Unhas |
| `toeWounds` | `feridas_dedos_pes` | Feridas entre os dedos dos pés |
| `mobility` | `mobilidade` | Mobilidade |
| `assistance` | `mobilidade_auxilio` | Auxílio na mobilidade |
| `urineForm` | `urina_forma` | Forma da eliminação urinária |
| `urineChanges` | `urina_alteracoes` | Alterações urinárias |
| `urineOdor` | `urina_odor` | Odor da urina |
| `urineAspect` | `urina_caracteristicas` | Características da diurese |
| `stoolPlace` | `fezes_local` | Local da evacuação |
| `stoolOdor` | `fezes_odor` | Odor das fezes |
| `stoolAspect` (`multiple`) | `fezes_aspecto` | Aspecto das fezes |
| `evacuated` | `evacuou` | Evacuou |
| `sleepTime` | `sono_horario` | Horário em que dormiu |
| `occurrences` | `sono_ocorrencias` | Ocorrências do sono |
| `route` | `nutricao_via` | Via da nutrição |
| `allMeals` | `refeicoes_completas` | Fez todas as refeições |
| `ateWell` | `alimentou_bem` | Se alimentou bem |
| `incidents` (`multiple`) | `intercorrencias` | Intercorrências |

## Migração `0007_care_variables.sql`

Validada em 2026-12-11 num banco local temporário, sobre a `0006`: aplica numa transação, os CHECKs recusam o inválido, os gatilhos recusam `UPDATE`/`DELETE`, e refazer o vínculo muda a variável da série inclusive nas linhas antigas.

```sql
-- 0007_care_variables: variáveis de cuidado, vínculos e observações (015).
-- Aplicada só por `python -m app.db.migrate`. Só acrescenta: nada do que existe muda de sentido.

CREATE TABLE care_variables (
  code             text PRIMARY KEY CHECK (code ~ '^[a-z0-9][a-z0-9_]{0,79}$'),  -- nunca muda
  version          integer NOT NULL CHECK (version >= 1),
  name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  name_key         text NOT NULL CONSTRAINT care_variables_name_unique UNIQUE,
  type             text NOT NULL CHECK (type IN ('text','textarea','integer','decimal','single',
                     'multiple','yesno','time')),
  unit             text CHECK (unit IS NULL OR char_length(unit) BETWEEN 1 AND 30),
  range_min        numeric(10,2),
  range_max        numeric(10,2),
  options          jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(options) = 'array'),
  active           boolean NOT NULL DEFAULT true,
  built_in         boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL,
  updated_at       timestamptz NOT NULL,
  updated_by_name  text NOT NULL,
  CONSTRAINT care_variables_range CHECK (
    (range_min IS NULL AND range_max IS NULL)
    OR (type IN ('integer','decimal') AND (range_min <= range_max) IS NOT FALSE)),
  CONSTRAINT care_variables_options CHECK (
    (type IN ('single','multiple')) = (jsonb_array_length(options) > 0))
);

CREATE TABLE care_variable_versions (                            -- só de anexar (FR-009)
  code        text NOT NULL REFERENCES care_variables(code),
  number      integer NOT NULL CHECK (number >= 1),
  content     jsonb NOT NULL,                                    -- conteúdo e situação da versão
  at          timestamptz NOT NULL,
  actor_name  text NOT NULL,
  summary     jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (code, number)
);

CREATE TABLE care_variables_seed (                               -- uma vez por banco (FR-012)
  singleton  boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  seeded_at  timestamptz NOT NULL
);

CREATE TABLE care_variable_links (                               -- só de anexar (FR-029)
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  template_id    uuid NOT NULL REFERENCES care_templates(id),
  field_key      text NOT NULL CHECK (char_length(field_key) BETWEEN 1 AND 48),
  variable_code  text NOT NULL REFERENCES care_variables(code),
  at             timestamptz NOT NULL,
  actor_id       uuid REFERENCES access_accounts(id),            -- NULL só no "Sistema"
  actor_name     text NOT NULL
);
CREATE INDEX care_variable_links_current ON care_variable_links (template_id, field_key, id DESC);

CREATE TABLE care_observations (                                 -- só de anexar (FR-024)
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id           uuid NOT NULL REFERENCES care_tasks(id),
  resident_id       uuid NOT NULL REFERENCES residents(id),
  template_id       uuid REFERENCES care_templates(id),          -- NULL só na Atividade livre
  template_version  integer NOT NULL CHECK (template_version >= 0),
  measured_at       timestamptz NOT NULL,                        -- conclusão; a correção não muda
  recorded_at       timestamptz NOT NULL,
  recorded_by_id    uuid NOT NULL REFERENCES access_accounts(id),
  recorded_by_name  text NOT NULL,
  field_key         text NOT NULL,
  field_label       text NOT NULL,
  field_type        text NOT NULL,
  variable_code     text REFERENCES care_variables(code),        -- NULL = campo livre
  via_link          boolean NOT NULL DEFAULT false,
  kind              text NOT NULL CHECK (kind IN ('number','text','yesno','time','option')),
  value_number      numeric(10,2),
  value_text        text,
  value_bool        boolean,
  value_time        time,
  unit              text,
  range_min         numeric(10,2),
  range_max         numeric(10,2),
  alert             text CHECK (alert IN ('low','high')),
  CONSTRAINT care_observations_value CHECK (
    num_nonnulls(value_number, value_text, value_bool, value_time) = 1
    AND CASE kind
      WHEN 'number' THEN value_number IS NOT NULL
      WHEN 'yesno' THEN value_bool IS NOT NULL
      WHEN 'time' THEN value_time IS NOT NULL
      ELSE value_text IS NOT NULL END),
  CONSTRAINT care_observations_alert CHECK (alert IS NULL OR kind = 'number'),
  CONSTRAINT care_observations_link CHECK (NOT via_link OR variable_code IS NOT NULL)
);
CREATE INDEX care_observations_by_task ON care_observations (task_id, id);
CREATE INDEX care_observations_by_resident ON care_observations (resident_id, measured_at, id);
CREATE INDEX care_observations_by_time ON care_observations (measured_at);

CREATE TABLE care_observation_supersessions (                    -- só de anexar (FR-024)
  observation_id  bigint PRIMARY KEY REFERENCES care_observations(id),
  at              timestamptz NOT NULL,
  actor_id        uuid NOT NULL REFERENCES access_accounts(id),
  actor_name      text NOT NULL
);

CREATE TRIGGER care_variable_versions_no_update_delete
  BEFORE UPDATE OR DELETE ON care_variable_versions
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER care_variable_links_no_update_delete
  BEFORE UPDATE OR DELETE ON care_variable_links
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER care_observations_no_update_delete
  BEFORE UPDATE OR DELETE ON care_observations
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER care_observation_supersessions_no_update_delete
  BEFORE UPDATE OR DELETE ON care_observation_supersessions
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

-- Leitura (FR-026): só as vigentes, com a variável EM VIGOR (o vínculo mais recente do campo).
-- É o único lugar da regra no SQL: relatórios consultam esta visão, nunca a tabela.
CREATE VIEW care_observation_series AS
SELECT o.id, o.task_id, o.resident_id, o.template_id, o.template_version, o.measured_at,
       o.recorded_at, o.recorded_by_id, o.recorded_by_name, o.field_key, o.field_label,
       o.field_type, v.code AS variable_code, v.name AS variable_name, o.kind, o.value_number,
       o.value_text, o.value_bool, o.value_time, o.unit, o.range_min, o.range_max, o.alert
  FROM care_observations o
  LEFT JOIN LATERAL (
    SELECT l.variable_code FROM care_variable_links l
     WHERE (o.via_link OR o.variable_code IS NULL)
       AND l.template_id = o.template_id AND l.field_key = o.field_key
     ORDER BY l.id DESC LIMIT 1
  ) link ON true
  LEFT JOIN care_variables v ON v.code = COALESCE(link.variable_code, o.variable_code)
 WHERE NOT EXISTS (
   SELECT 1 FROM care_observation_supersessions s WHERE s.observation_id = o.id);

-- Eventos das variáveis no mesmo registro só de anexar (Logs, origem "care").
ALTER TABLE care_events
  ADD COLUMN variable_code text REFERENCES care_variables(code);
ALTER TABLE care_events DROP CONSTRAINT care_events_type_check;
ALTER TABLE care_events ADD CONSTRAINT care_events_type_check CHECK (type IN (
  'template_created','template_updated','template_deactivated','template_activated',
  'template_deleted',
  'assignment_created','assignment_updated','assignment_paused','assignment_resumed',
  'assignment_ended','assignment_reopened','assignment_version_updated','assignment_deleted',
  'task_started','task_released','task_completed','task_skipped','task_skip_undone',
  'task_corrected','task_added','task_cancelled','task_note_changed',
  'routine_paused','routine_resumed',
  'variable_created','variable_updated','variable_deactivated','variable_activated',
  'variable_linked'));
ALTER TABLE care_events DROP CONSTRAINT care_events_refs;
ALTER TABLE care_events ADD CONSTRAINT care_events_refs CHECK (
  (type LIKE 'variable\_%') = (variable_code IS NOT NULL)
  AND CASE
    WHEN type LIKE 'template\_%' THEN template_id IS NOT NULL AND template_name IS NOT NULL
      AND resident_id IS NULL AND assignment_id IS NULL AND task_id IS NULL AND detail IS NULL
    WHEN type LIKE 'assignment\_%' THEN template_id IS NOT NULL AND template_name IS NOT NULL
      AND resident_id IS NOT NULL AND assignment_id IS NOT NULL AND task_id IS NULL
      AND detail IS NULL
    WHEN type LIKE 'task\_%' THEN template_name IS NOT NULL
      AND resident_id IS NOT NULL AND task_id IS NOT NULL AND detail IS NULL
    WHEN type LIKE 'variable\_%' THEN detail IS NOT NULL
      AND resident_id IS NULL AND assignment_id IS NULL AND task_id IS NULL
      AND (type = 'variable_linked') = (template_id IS NOT NULL AND template_name IS NOT NULL)
    ELSE template_id IS NULL AND template_name IS NULL AND resident_id IS NULL
      AND assignment_id IS NULL AND task_id IS NULL
      AND (type = 'routine_resumed' OR detail IS NOT NULL)
  END);
```
