-- 0008_medication: medicamentos do residente, receitas e registros de dose (017).
-- Aplicada só por `python -m app.db.migrate`. Regras: .sdd/specs/017-medicacao-residente/
-- (data-model.md, logic/lifecycle.md, logic/doses.md). Nenhuma tabela tem identificador de
-- instituição (ADR-012). A dose prevista é uma `care_tasks` (`kind = 'medication'`, D-002); o
-- registro vive em `med_administrations`, só de anexar, com a cópia dos dados da época (D-003/4).

CREATE TABLE med_prescription_files (                            -- foto ou PDF da receita
  id                uuid PRIMARY KEY,                            -- chave: residents/<rid>/<id>
  resident_id       uuid NOT NULL REFERENCES residents(id),
  content_type      text NOT NULL CHECK (content_type IN ('image/jpeg','image/png',
                      'application/pdf')),
  size              integer NOT NULL CHECK (size BETWEEN 1 AND 10485760),
  request_id        uuid NOT NULL UNIQUE,                        -- reenvio devolve o mesmo
  uploaded_at       timestamptz NOT NULL,
  uploaded_by_id    uuid REFERENCES access_accounts(id),
  uploaded_by_name  text NOT NULL
);

CREATE TABLE med_prescriptions (                                 -- receita (opcional)
  id               uuid PRIMARY KEY,
  resident_id      uuid NOT NULL REFERENCES residents(id),
  file_id          uuid NOT NULL REFERENCES med_prescription_files(id),
  doctor           text NOT NULL CHECK (char_length(doctor) BETWEEN 1 AND 100),
  crm              text CHECK (crm IS NULL OR char_length(crm) BETWEEN 1 AND 30),
  issued_on        date NOT NULL,
  valid_until      date CHECK (valid_until IS NULL OR valid_until >= issued_on),
  notes            text CHECK (notes IS NULL OR char_length(notes) BETWEEN 1 AND 500),
  version          integer NOT NULL CHECK (version >= 1),
  deleted_at       timestamptz,                                  -- exclusão lógica (FR-006)
  created_at       timestamptz NOT NULL,
  created_by_name  text NOT NULL,
  updated_at       timestamptz NOT NULL,
  updated_by_name  text NOT NULL
);
CREATE INDEX med_prescriptions_by_resident ON med_prescriptions (resident_id, issued_on DESC);

CREATE TABLE med_requests (                                      -- medicamento do residente
  id               uuid PRIMARY KEY,
  resident_id      uuid NOT NULL REFERENCES residents(id),
  prescription_id  uuid REFERENCES med_prescriptions(id),
  name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  strength         text NOT NULL CHECK (char_length(strength) BETWEEN 1 AND 100),
  form             text NOT NULL CHECK (form IN ('comprimido','capsula','gotas','solucao_oral',
                     'xarope','injetavel','pomada_creme','adesivo','colirio','inalacao',
                     'supositorio','outra')),
  route            text NOT NULL CHECK (route IN ('oral','sublingual','topica','ocular','nasal',
                     'inalatoria','retal','sonda','subcutanea','intramuscular','endovenosa')),
  dose             text NOT NULL CHECK (char_length(dose) BETWEEN 1 AND 100),
  kind             text NOT NULL CHECK (kind IN ('scheduled','prn')),
  schedule         jsonb CHECK (schedule IS NULL OR jsonb_typeof(schedule) = 'object'),
  in_routine       boolean NOT NULL,
  prn_when         text CHECK (prn_when IS NULL OR char_length(prn_when) BETWEEN 1 AND 500),
  prn_limit        text CHECK (prn_limit IS NULL OR char_length(prn_limit) BETWEEN 1 AND 500),
  starts_on        date NOT NULL,
  ends_on          date,                                         -- último dia com doses
  ended_at         timestamptz,                                  -- "encerrar hoje"
  end_reason       text CHECK (end_reason IS NULL OR char_length(end_reason) BETWEEN 1 AND 200),
  guidance         text CHECK (guidance IS NULL OR char_length(guidance) BETWEEN 1 AND 500),
  replaces_id      uuid UNIQUE REFERENCES med_requests(id),
  replaced_by_id   uuid UNIQUE REFERENCES med_requests(id),
  version          integer NOT NULL CHECK (version >= 1),
  created_at       timestamptz NOT NULL,
  created_by_name  text NOT NULL,
  updated_at       timestamptz NOT NULL,
  updated_by_name  text NOT NULL,
  -- Na troca e no encerramento futuro, `ends_on` pode ser `starts_on - 1` (D-006).
  CONSTRAINT med_requests_period CHECK (ends_on IS NULL OR ends_on >= starts_on - 1),
  CONSTRAINT med_requests_kind_fields CHECK (
    CASE kind
      WHEN 'scheduled' THEN schedule IS NOT NULL AND prn_when IS NULL AND prn_limit IS NULL
      ELSE schedule IS NULL AND NOT in_routine AND prn_when IS NOT NULL
    END)
);
CREATE INDEX med_requests_by_resident ON med_requests (resident_id, created_at);
CREATE INDEX med_requests_in_routine ON med_requests (kind, in_routine)
  WHERE kind = 'scheduled' AND in_routine;

CREATE TABLE med_changes (                                       -- antes e depois (FR-010)
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  medication_id    uuid REFERENCES med_requests(id),
  prescription_id  uuid REFERENCES med_prescriptions(id),
  at               timestamptz NOT NULL,
  actor_id         uuid REFERENCES access_accounts(id),
  actor_name       text NOT NULL,
  "before"         jsonb NOT NULL,
  "after"          jsonb NOT NULL,
  request_id       uuid,
  CONSTRAINT med_changes_target CHECK (num_nonnulls(medication_id, prescription_id) = 1)
);
CREATE INDEX med_changes_by_medication ON med_changes (medication_id, id)
  WHERE medication_id IS NOT NULL;
CREATE INDEX med_changes_by_prescription ON med_changes (prescription_id, id)
  WHERE prescription_id IS NOT NULL;

-- A dose prevista é uma tarefa da Rotina: a coluna precisa existir antes de `med_administrations`.
ALTER TABLE care_tasks ADD COLUMN medication_id uuid REFERENCES med_requests(id);

CREATE TABLE med_administrations (                               -- registro de dose (FR-017)
  id             uuid PRIMARY KEY,
  medication_id  uuid NOT NULL REFERENCES med_requests(id),
  resident_id    uuid NOT NULL REFERENCES residents(id),
  task_id        uuid REFERENCES care_tasks(id),                 -- NULL no "se necessário"
  scheduled_at   timestamptz,                                    -- NULL no "se necessário"
  given_at       timestamptz NOT NULL,
  outcome        text NOT NULL CHECK (outcome IN ('given','not_given')),
  note           text CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 500),
  actor_id       uuid NOT NULL REFERENCES access_accounts(id),
  actor_name     text NOT NULL,
  recorded_at    timestamptz NOT NULL,
  med_name       text NOT NULL,                                  -- cópia vigente (FR-018)
  med_strength   text NOT NULL,
  med_form       text NOT NULL,
  med_route      text NOT NULL,
  med_dose       text NOT NULL,
  replaces_id    uuid UNIQUE REFERENCES med_administrations(id),  -- correção (só uma por registro)
  request_id     uuid UNIQUE,
  CONSTRAINT med_administrations_task CHECK ((task_id IS NULL) = (scheduled_at IS NULL)),
  -- "Não" e o "se necessário" exigem a observação.
  CONSTRAINT med_administrations_note CHECK (
    note IS NOT NULL OR (outcome = 'given' AND task_id IS NOT NULL))
);
CREATE INDEX med_administrations_by_resident ON med_administrations (resident_id, given_at);
CREATE INDEX med_administrations_by_medication ON med_administrations (medication_id, given_at);
CREATE INDEX med_administrations_by_task ON med_administrations (task_id)
  WHERE task_id IS NOT NULL;

CREATE TRIGGER med_changes_no_update_delete
  BEFORE UPDATE OR DELETE ON med_changes
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER med_administrations_no_update_delete
  BEFORE UPDATE OR DELETE ON med_administrations
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

-- Leitura para relatórios e IA (FR-018, dados-reuso.md): só os registros VIGENTES. Nenhuma rota
-- a expõe nesta feature.
CREATE VIEW med_administration_series AS
SELECT a.id, a.resident_id, a.medication_id, a.task_id, a.scheduled_at, a.given_at, a.outcome,
       a.note, a.actor_id, a.actor_name, a.recorded_at, a.med_name, a.med_strength, a.med_form,
       a.med_route, a.med_dose, a.task_id IS NULL AS is_prn, a.replaces_id IS NOT NULL AS corrected
  FROM med_administrations a
 WHERE NOT EXISTS (SELECT 1 FROM med_administrations b WHERE b.replaces_id = a.id);

-- Rotina (012): a dose de medicamento como terceiro tipo de tarefa.
ALTER TABLE care_tasks DROP CONSTRAINT care_tasks_kind_check;
ALTER TABLE care_tasks ADD CONSTRAINT care_tasks_kind_check
  CHECK (kind IN ('scheduled','adhoc','medication'));
ALTER TABLE care_tasks DROP CONSTRAINT care_tasks_kind_fields;
ALTER TABLE care_tasks ADD CONSTRAINT care_tasks_kind_fields CHECK (
  CASE kind
    WHEN 'scheduled' THEN assignment_id IS NOT NULL AND template_id IS NOT NULL
      AND title IS NULL AND added_by_name IS NULL AND cancel_reason IS NULL
      AND medication_id IS NULL
    WHEN 'medication' THEN assignment_id IS NULL AND template_id IS NULL
      AND template_version = 0 AND title IS NULL AND added_by_name IS NULL
      AND cancel_reason IS NULL AND medication_id IS NOT NULL
    ELSE assignment_id IS NULL AND added_by_name IS NOT NULL AND medication_id IS NULL
      AND ((template_id IS NOT NULL AND title IS NULL)
        OR (template_id IS NULL AND title IS NOT NULL AND template_version = 0))
  END);
-- Uma dose por horário: o UNIQUE (assignment_id, day, time) não vale com assignment_id NULL.
CREATE UNIQUE INDEX care_tasks_dose_unique ON care_tasks (medication_id, day, "time")
  WHERE medication_id IS NOT NULL;

-- Eventos de medicação no mesmo registro só de anexar (Logs, origem "care"). Parte da 0007.
ALTER TABLE care_events
  ADD COLUMN medication_id uuid REFERENCES med_requests(id),
  ADD COLUMN prescription_id uuid REFERENCES med_prescriptions(id);
CREATE INDEX care_events_by_medication ON care_events (medication_id, id)
  WHERE medication_id IS NOT NULL;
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
  'variable_linked',
  'medication_created','medication_updated','medication_replaced','medication_ended',
  'medication_routine_on','medication_routine_off',
  'prescription_added','prescription_updated','prescription_deleted',
  'dose_recorded','dose_corrected','prn_recorded'));
ALTER TABLE care_events DROP CONSTRAINT care_events_refs;
ALTER TABLE care_events ADD CONSTRAINT care_events_refs CHECK (
  (type LIKE 'variable\_%') = (variable_code IS NOT NULL)
  AND (type LIKE 'prescription\_%') = (prescription_id IS NOT NULL)
  -- `task_started`/`task_released` de uma dose também levam o medicamento.
  AND (medication_id IS NULL OR type LIKE 'medication\_%' OR type LIKE 'dose\_%'
    OR type = 'prn_recorded' OR type IN ('task_started','task_released'))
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
    WHEN type LIKE 'medication\_%' THEN template_name IS NOT NULL AND resident_id IS NOT NULL
      AND medication_id IS NOT NULL AND template_id IS NULL AND assignment_id IS NULL
      AND task_id IS NULL
    WHEN type LIKE 'prescription\_%' THEN template_name IS NOT NULL AND resident_id IS NOT NULL
      AND template_id IS NULL AND assignment_id IS NULL AND task_id IS NULL AND detail IS NULL
    WHEN type LIKE 'dose\_%' OR type = 'prn_recorded' THEN template_name IS NOT NULL
      AND resident_id IS NOT NULL AND medication_id IS NOT NULL AND template_id IS NULL
      AND assignment_id IS NULL AND detail IS NULL
      AND (type <> 'dose_recorded' OR task_id IS NOT NULL)
      AND (type <> 'prn_recorded' OR task_id IS NULL)
    ELSE template_id IS NULL AND template_name IS NULL AND resident_id IS NULL
      AND assignment_id IS NULL AND task_id IS NULL
      AND (type = 'routine_resumed' OR detail IS NOT NULL)
  END);
