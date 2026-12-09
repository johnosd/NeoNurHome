-- 0004_care_assignments: associação e agendamento de cuidados no residente (011).
-- Aplicada só por `python -m app.db.migrate`. Dados e regras: .sdd/specs/011-associacao-cuidados/
-- Só o vínculo residente × modelo e quando ele acontece; nenhum resultado de atendimento.

CREATE TABLE care_assignments (
  id                uuid PRIMARY KEY,
  resident_id       uuid NOT NULL REFERENCES residents(id),
  template_id       uuid NOT NULL REFERENCES care_templates(id),
  template_version  integer NOT NULL CHECK (template_version >= 1),   -- versão presa (FR-019)
  starts_on         date NOT NULL,                                      -- FR-007
  ends_on           date CHECK (ends_on IS NULL OR ends_on >= starts_on),
  ended_at          timestamptz,                                        -- encerrar (FR-016)
  notes             text CHECK (notes IS NULL OR char_length(notes) BETWEEN 1 AND 500),
  paused_on         date,                                               -- FR-015
  resume_on         date CHECK (resume_on IS NULL OR (paused_on IS NOT NULL AND resume_on > paused_on)),
  schedules         jsonb NOT NULL CHECK (jsonb_typeof(schedules) = 'array'
                      AND jsonb_array_length(schedules) BETWEEN 1 AND 10),
  version           integer NOT NULL CHECK (version >= 1),              -- edição otimista (FR-025)
  created_at        timestamptz NOT NULL,
  updated_at        timestamptz NOT NULL,
  updated_by_name   text NOT NULL,
  deleted_at        timestamptz                                         -- exclusão lógica (FR-017)
);
-- Um cuidado por residente entre os não excluídos (FR-006); o excluído libera o par.
CREATE UNIQUE INDEX care_assignments_pair_unique ON care_assignments (resident_id, template_id)
  WHERE deleted_at IS NULL;
-- Contagem de uso no catálogo (FR-022/FR-023).
CREATE INDEX care_assignments_by_template ON care_assignments (template_id)
  WHERE deleted_at IS NULL;

-- Eventos das associações no mesmo registro do catálogo (só de anexar, origem "care" em Logs).
ALTER TABLE care_events
  ADD COLUMN resident_id uuid REFERENCES residents(id),
  ADD COLUMN assignment_id uuid REFERENCES care_assignments(id);
ALTER TABLE care_events DROP CONSTRAINT care_events_type_check;
ALTER TABLE care_events ADD CONSTRAINT care_events_type_check CHECK (type IN (
  'template_created','template_updated','template_deactivated','template_activated',
  'template_deleted',
  'assignment_created','assignment_updated','assignment_paused','assignment_resumed',
  'assignment_ended','assignment_reopened','assignment_version_updated','assignment_deleted'));
-- Evento de associação sempre cita residente e associação.
ALTER TABLE care_events ADD CONSTRAINT care_events_assignment_refs CHECK (
  (type LIKE 'assignment\_%') = (resident_id IS NOT NULL AND assignment_id IS NOT NULL));
