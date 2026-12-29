-- 0010_complementos_registro: campos complementares de registro (020).
-- Aplicada só por `python -m app.db.migrate`. Regras: .sdd/specs/020-complementos-registro/
-- (data-model.md e logic/*.md). Tudo aditivo; nenhuma tabela tem identificador de instituição
-- (ADR-012). Tabelas novas são só de anexar (`care_append_only`, da 0003).

-- 1. Medicação (US1): dose variável, dose aplicada e motivo -------------------------------------
ALTER TABLE med_requests
  ADD COLUMN dose_variable boolean NOT NULL DEFAULT false,
  ADD COLUMN dose_unit text CHECK (dose_unit IS NULL OR char_length(dose_unit) BETWEEN 1 AND 20),
  ADD COLUMN dose_rule text CHECK (dose_rule IS NULL OR char_length(dose_rule) BETWEEN 1 AND 500),
  ADD CONSTRAINT med_requests_dose_variable
    CHECK (dose_variable = (dose_unit IS NOT NULL AND dose_rule IS NOT NULL));

ALTER TABLE med_administrations
  ADD COLUMN applied_amount numeric(6,2)
    CHECK (applied_amount IS NULL OR (applied_amount > 0 AND applied_amount <= 9999.99)),
  ADD COLUMN applied_unit text
    CHECK (applied_unit IS NULL OR char_length(applied_unit) BETWEEN 1 AND 20),
  ADD COLUMN reason text CHECK (reason IS NULL OR reason IN ('refused','away','hospital','asleep',
    'held','out_of_stock','other')),
  ADD CONSTRAINT med_administrations_applied_pair
    CHECK ((applied_amount IS NULL) = (applied_unit IS NULL)),
  ADD CONSTRAINT med_administrations_applied_given
    CHECK (applied_amount IS NULL OR outcome = 'given'),
  ADD CONSTRAINT med_administrations_reason_not_given
    CHECK (reason IS NULL OR outcome = 'not_given');

CREATE OR REPLACE VIEW med_administration_series AS
SELECT a.id, a.resident_id, a.medication_id, a.task_id, a.scheduled_at, a.given_at, a.outcome,
       a.note, a.actor_id, a.actor_name, a.recorded_at, a.med_name, a.med_strength, a.med_form,
       a.med_route, a.med_dose, a.task_id IS NULL AS is_prn, a.replaces_id IS NOT NULL AS corrected,
       a.applied_amount, a.applied_unit, a.reason
  FROM med_administrations a
 WHERE NOT EXISTS (SELECT 1 FROM med_administrations b WHERE b.replaces_id = a.id);

-- 2. Registro profissional (US2) -----------------------------------------------------------------
CREATE TABLE access_registrations (                              -- só de anexar; a última vale
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id  uuid NOT NULL REFERENCES access_accounts(id),
  council     text CHECK (council IN ('COREN','CRM','CRN','CREFITO','CRP','CRESS','CRF','OUTRO')),
  other       text CHECK (other IS NULL OR other ~ '^[A-Z0-9]{2,12}$'),
  number      text CHECK (number IS NULL OR number ~ '^[A-Z0-9-]{1,20}$'),
  uf          text CHECK (uf IS NULL OR uf ~ '^[A-Z]{2}$'),
  at          timestamptz NOT NULL,
  actor_id    uuid REFERENCES access_accounts(id),
  actor_name  text NOT NULL,
  CONSTRAINT access_registrations_complete
    CHECK ((council IS NULL) = (number IS NULL) AND (council IS NULL) = (uf IS NULL)),
  CONSTRAINT access_registrations_other
    CHECK ((council IS NOT DISTINCT FROM 'OUTRO') = (other IS NOT NULL))
);
CREATE INDEX access_registrations_by_account ON access_registrations (account_id, at, id);
CREATE TRIGGER access_registrations_no_update_delete
  BEFORE UPDATE OR DELETE ON access_registrations
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

ALTER TABLE access_audit DROP CONSTRAINT access_audit_type_check;
ALTER TABLE access_audit ADD CONSTRAINT access_audit_type_check CHECK (type IN (
  'login_success','login_failed','logout','session_expired','account_locked',
  'account_unlocked','account_created','account_deactivated',
  'account_reactivated','password_reset','password_changed','role_changed',
  'registration_changed'));

-- 3. Prontuário (US2) ------------------------------------------------------------------------------
ALTER TABLE residents ADD COLUMN record_number integer;
UPDATE residents r SET record_number = n.number
  FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS number FROM residents) n
 WHERE r.id = n.id;
ALTER TABLE residents ALTER COLUMN record_number SET NOT NULL;
ALTER TABLE residents ADD CONSTRAINT residents_record_number_unique UNIQUE (record_number);
ALTER TABLE residents ADD CONSTRAINT residents_record_number_check CHECK (record_number >= 1);

CREATE TABLE resident_record_counter (                           -- uma linha: o último número
  id    boolean PRIMARY KEY DEFAULT true CHECK (id),
  last  integer NOT NULL CHECK (last >= 0)
);
INSERT INTO resident_record_counter (id, last)
  SELECT true, COALESCE(max(record_number), 0) FROM residents;

-- Atribuição na criação (D-005): o contador sobe na MESMA transação do INSERT, então um erro
-- depois (CPF repetido) desfaz os dois (sem lacuna) e o bloqueio da linha serializa as criações.
CREATE FUNCTION residents_record_number_assign() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE resident_record_counter SET last = last + 1 RETURNING last INTO NEW.record_number;
  RETURN NEW;
END $$;
CREATE TRIGGER residents_record_number_next
  BEFORE INSERT ON residents
  FOR EACH ROW EXECUTE FUNCTION residents_record_number_assign();

CREATE FUNCTION residents_record_number_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.record_number IS DISTINCT FROM OLD.record_number THEN
    RAISE EXCEPTION 'residents.record_number never changes';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER residents_record_number_fixed
  BEFORE UPDATE OF record_number ON residents
  FOR EACH ROW EXECUTE FUNCTION residents_record_number_immutable();

-- 4. Avaliação de enfermagem (US3) ---------------------------------------------------------------
CREATE TABLE nursing_assessments (                               -- estado vigente
  id               uuid PRIMARY KEY,
  resident_id      uuid NOT NULL REFERENCES residents(id),
  version          integer NOT NULL CHECK (version >= 1),
  assessed_on      date NOT NULL,
  created_at       timestamptz NOT NULL,
  created_by_id    uuid NOT NULL REFERENCES access_accounts(id),
  created_by_name  text NOT NULL,
  updated_at       timestamptz NOT NULL,
  updated_by_name  text NOT NULL
);
CREATE INDEX nursing_assessments_by_resident
  ON nursing_assessments (resident_id, assessed_on, created_at, id);

CREATE TABLE nursing_assessment_versions (                       -- só de anexar
  assessment_id       uuid NOT NULL REFERENCES nursing_assessments(id),
  version             integer NOT NULL CHECK (version >= 1),
  assessed_on         date NOT NULL,
  data                jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  actor_id            uuid NOT NULL REFERENCES access_accounts(id),
  actor_name          text NOT NULL,
  actor_registration  text CHECK (actor_registration IS NULL
                        OR char_length(actor_registration) BETWEEN 1 AND 60),
  recorded_at         timestamptz NOT NULL,
  request_id          uuid UNIQUE,
  PRIMARY KEY (assessment_id, version)
);

CREATE TABLE nursing_assessment_measures (                       -- só de anexar
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assessment_id  uuid NOT NULL,
  version        integer NOT NULL,
  resident_id    uuid NOT NULL REFERENCES residents(id),
  variable_code  text NOT NULL CHECK (char_length(variable_code) BETWEEN 1 AND 60),
  value_number   numeric(10,2) NOT NULL,
  unit           text NOT NULL CHECK (char_length(unit) BETWEEN 1 AND 20),
  measured_at    timestamptz NOT NULL,
  FOREIGN KEY (assessment_id, version)
    REFERENCES nursing_assessment_versions (assessment_id, version),
  UNIQUE (assessment_id, version, variable_code)
);
CREATE INDEX nursing_assessment_measures_by_resident
  ON nursing_assessment_measures (resident_id, measured_at);

CREATE TRIGGER nursing_assessment_versions_no_update_delete
  BEFORE UPDATE OR DELETE ON nursing_assessment_versions
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER nursing_assessment_measures_no_update_delete
  BEFORE UPDATE OR DELETE ON nursing_assessment_measures
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

ALTER TABLE resident_history DROP CONSTRAINT resident_history_type_check;
ALTER TABLE resident_history ADD CONSTRAINT resident_history_type_check CHECK (type IN (
  'resident_created','resident_updated','resident_archived','resident_reactivated',
  'file_added','file_removed','visibility_changed',
  'assessment_recorded','assessment_corrected'));

-- Porta de leitura das medições para relatórios (FR-020): Rotina (015) + avaliação.
CREATE VIEW resident_measurement_series AS
SELECT o.resident_id, o.variable_code, o.measured_at, false AS date_only, o.value_number, o.unit,
       o.range_min, o.range_max, o.alert, 'routine'::text AS source, o.task_id,
       NULL::uuid AS assessment_id, o.recorded_by_id, o.recorded_by_name
  FROM care_observation_series o
 WHERE o.kind = 'number' AND o.variable_code IS NOT NULL AND o.value_number IS NOT NULL
UNION ALL
SELECT m.resident_id, m.variable_code, m.measured_at, true AS date_only, m.value_number, m.unit,
       NULL::numeric, NULL::numeric, NULL::text, 'assessment'::text AS source, NULL::uuid,
       m.assessment_id, v.actor_id, v.actor_name
  FROM nursing_assessment_measures m
  JOIN nursing_assessments a ON a.id = m.assessment_id AND a.version = m.version
  JOIN nursing_assessment_versions v ON v.assessment_id = m.assessment_id AND v.version = m.version;

-- 5. Plantões (US4) ------------------------------------------------------------------------------
CREATE TABLE care_shift_configs (                                -- só de anexar; a maior vale
  version     integer PRIMARY KEY CHECK (version >= 1),
  shifts      jsonb NOT NULL CHECK (jsonb_typeof(shifts) = 'array'),
  at          timestamptz NOT NULL,
  actor_id    uuid NOT NULL REFERENCES access_accounts(id),
  actor_name  text NOT NULL,
  request_id  uuid UNIQUE
);
CREATE TRIGGER care_shift_configs_no_update_delete
  BEFORE UPDATE OR DELETE ON care_shift_configs
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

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
  'dose_recorded','dose_corrected','prn_recorded',
  'shifts_changed'));
