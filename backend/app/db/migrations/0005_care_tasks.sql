-- 0005_care_tasks: Rotina (012): tarefas gravadas, registros, pausa geral e atividade pontual.
-- Aplicada só por `python -m app.db.migrate`. Regras: .sdd/specs/012-rotina-cuidados/
-- (data-model.md, logic/tasks.md). Situação gravada: pending | completed | skipped | cancelled;
-- "Atrasado" e "Em atendimento" são calculados na leitura.

CREATE TABLE care_tasks (
  id                uuid PRIMARY KEY,
  kind              text NOT NULL DEFAULT 'scheduled' CHECK (kind IN ('scheduled','adhoc')),
  resident_id       uuid NOT NULL REFERENCES residents(id),
  assignment_id     uuid REFERENCES care_assignments(id),        -- NULL só na pontual
  template_id       uuid REFERENCES care_templates(id),          -- NULL só na Atividade livre
  template_version  integer NOT NULL CHECK (template_version >= 0),
  title             text CHECK (title IS NULL OR char_length(title) BETWEEN 1 AND 100),
  day               date NOT NULL,                               -- data local da casa
  "time"            time NOT NULL,                               -- horário local da casa
  scheduled_at      timestamptz NOT NULL,
  status            text NOT NULL CHECK (status IN ('pending','completed','skipped','cancelled')),
  lock_holder_id    uuid REFERENCES access_accounts(id),
  lock_holder_name  text,
  lock_started_at   timestamptz,
  lock_seen_at      timestamptz,
  "values"          jsonb CHECK ("values" IS NULL OR jsonb_typeof("values") = 'object'),
  alerts            jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(alerts) = 'object'),
  done_by_id        uuid REFERENCES access_accounts(id),
  done_by_name      text,
  done_at           timestamptz,
  skip_reason       text CHECK (skip_reason IS NULL
                      OR skip_reason IN ('refused','away','hospital','asleep','other')),
  skip_note         text CHECK (skip_note IS NULL OR char_length(skip_note) BETWEEN 1 AND 500),
  added_by_id       uuid REFERENCES access_accounts(id),
  added_by_name     text,
  cancel_reason     text CHECK (cancel_reason IS NULL OR char_length(cancel_reason) BETWEEN 1 AND 200),
  version           integer NOT NULL CHECK (version >= 1),
  created_at        timestamptz NOT NULL,
  updated_at        timestamptz NOT NULL,
  -- Um horário de uma associação, uma tarefa (FR-006); pontuais (assignment_id NULL) à vontade.
  CONSTRAINT care_tasks_slot_unique UNIQUE (assignment_id, day, "time"),
  -- Reserva completa ou ausente, e só em pendente.
  CONSTRAINT care_tasks_lock CHECK (
    (lock_holder_id IS NULL AND lock_holder_name IS NULL AND lock_started_at IS NULL
       AND lock_seen_at IS NULL)
    OR (status = 'pending' AND lock_holder_id IS NOT NULL AND lock_holder_name IS NOT NULL
       AND lock_started_at IS NOT NULL AND lock_seen_at IS NOT NULL)),
  -- Campos de cada situação.
  CONSTRAINT care_tasks_status_fields CHECK (
    CASE status
      WHEN 'completed' THEN "values" IS NOT NULL AND done_by_name IS NOT NULL
        AND done_at IS NOT NULL AND skip_reason IS NULL AND skip_note IS NULL
      WHEN 'skipped' THEN "values" IS NULL AND skip_reason IS NOT NULL
        AND done_by_name IS NOT NULL AND done_at IS NOT NULL
      ELSE "values" IS NULL AND done_by_id IS NULL AND done_by_name IS NULL AND done_at IS NULL
        AND skip_reason IS NULL AND skip_note IS NULL
    END),
  -- Agendada × pontual (D-015).
  CONSTRAINT care_tasks_kind_fields CHECK (
    CASE kind
      WHEN 'scheduled' THEN assignment_id IS NOT NULL AND template_id IS NOT NULL
        AND title IS NULL AND added_by_name IS NULL AND cancel_reason IS NULL
      ELSE assignment_id IS NULL AND added_by_name IS NOT NULL
        AND ((template_id IS NOT NULL AND title IS NULL)
          OR (template_id IS NULL AND title IS NOT NULL AND template_version = 0))
    END),
  CONSTRAINT care_tasks_cancel_reason CHECK (
    cancel_reason IS NULL OR (status = 'cancelled' AND kind = 'adhoc'))
);
CREATE INDEX care_tasks_by_day ON care_tasks (day, scheduled_at, id);
CREATE INDEX care_tasks_by_assignment ON care_tasks (assignment_id, scheduled_at)
  WHERE assignment_id IS NOT NULL;
CREATE INDEX care_tasks_records ON care_tasks (resident_id, done_at DESC, id DESC)
  WHERE status IN ('completed','skipped');

-- Dias já gerados por inteiro (recuperação determinística, D-004).
CREATE TABLE care_task_days (
  day              date PRIMARY KEY,
  materialized_at  timestamptz NOT NULL
);

-- Dias antigos que ficaram sem geração (D-014): sem tarefas, sem atrasados.
CREATE TABLE care_routine_not_generated (
  day        date PRIMARY KEY,
  marked_at  timestamptz NOT NULL
);

-- Correções de registros concluídos (FR-026): só de anexar.
CREATE TABLE care_task_corrections (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id     uuid NOT NULL REFERENCES care_tasks(id),
  at          timestamptz NOT NULL,
  actor_id    uuid NOT NULL REFERENCES access_accounts(id),
  actor_name  text NOT NULL,
  "before"    jsonb NOT NULL,
  "after"     jsonb NOT NULL
);
CREATE INDEX care_task_corrections_by_task ON care_task_corrections (task_id, id);
CREATE TRIGGER care_task_corrections_no_update_delete
  BEFORE UPDATE OR DELETE ON care_task_corrections
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

-- Pausa geral da Rotina (US8): uma aberta por vez; a volta pela data é calculada.
CREATE TABLE care_routine_pauses (
  id               uuid PRIMARY KEY,
  started_at       timestamptz NOT NULL,
  started_by_id    uuid NOT NULL REFERENCES access_accounts(id),
  started_by_name  text NOT NULL,
  reason           text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 200),
  resume_on        date,
  ended_at         timestamptz CHECK (ended_at IS NULL OR ended_at >= started_at),
  ended_by_id      uuid REFERENCES access_accounts(id),
  ended_by_name    text
);
CREATE UNIQUE INDEX care_routine_pauses_one_open ON care_routine_pauses ((true))
  WHERE ended_at IS NULL;

-- Eventos da Rotina no mesmo registro só de anexar (Logs, origem "care").
ALTER TABLE care_events
  ADD COLUMN task_id uuid REFERENCES care_tasks(id),
  ADD COLUMN detail text CHECK (detail IS NULL OR char_length(detail) BETWEEN 1 AND 200),
  ALTER COLUMN template_id DROP NOT NULL,
  ALTER COLUMN template_name DROP NOT NULL;
ALTER TABLE care_events DROP CONSTRAINT care_events_type_check;
ALTER TABLE care_events ADD CONSTRAINT care_events_type_check CHECK (type IN (
  'template_created','template_updated','template_deactivated','template_activated',
  'template_deleted',
  'assignment_created','assignment_updated','assignment_paused','assignment_resumed',
  'assignment_ended','assignment_reopened','assignment_version_updated','assignment_deleted',
  'task_started','task_released','task_completed','task_skipped','task_skip_undone',
  'task_corrected','task_added','task_cancelled',
  'routine_paused','routine_resumed'));
-- A regra da 0004 recusaria `task_*` (que têm residente e associação): substituída (R-006).
ALTER TABLE care_events DROP CONSTRAINT care_events_assignment_refs;
ALTER TABLE care_events ADD CONSTRAINT care_events_refs CHECK (
  CASE
    WHEN type LIKE 'template\_%' THEN template_id IS NOT NULL AND template_name IS NOT NULL
      AND resident_id IS NULL AND assignment_id IS NULL AND task_id IS NULL AND detail IS NULL
    WHEN type LIKE 'assignment\_%' THEN template_id IS NOT NULL AND template_name IS NOT NULL
      AND resident_id IS NOT NULL AND assignment_id IS NOT NULL AND task_id IS NULL
      AND detail IS NULL
    WHEN type LIKE 'task\_%' THEN template_name IS NOT NULL
      AND resident_id IS NOT NULL AND task_id IS NOT NULL AND detail IS NULL
    ELSE template_id IS NULL AND template_name IS NULL AND resident_id IS NULL
      AND assignment_id IS NULL AND task_id IS NULL
      AND (type = 'routine_resumed' OR detail IS NOT NULL)
  END);
