-- 0006_care_task_notes: observação por horário (013).
-- Aplicada só por `python -m app.db.migrate`. Regras: .sdd/specs/013-observacao-por-horario/
-- (data-model.md, logic/note.md). Só acrescenta: nada do que existe muda de sentido.

-- Observação só deste horário (substitui a da associação neste atendimento) e a fotografia da
-- orientação que valia ao concluir ou marcar não realizado (FR-012, reuso de dados).
ALTER TABLE care_tasks
  ADD COLUMN note             text CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 500),
  ADD COLUMN note_by_id       uuid REFERENCES access_accounts(id),
  ADD COLUMN note_by_name     text,
  ADD COLUMN note_at          timestamptz,
  ADD COLUMN note_version     integer NOT NULL DEFAULT 0 CHECK (note_version >= 0),
  ADD COLUMN guidance_text    text CHECK (guidance_text IS NULL
                                OR char_length(guidance_text) BETWEEN 1 AND 500),
  ADD COLUMN guidance_source  text CHECK (guidance_source IN ('task','assignment'));
ALTER TABLE care_tasks ADD CONSTRAINT care_tasks_note_author CHECK (
  (note IS NULL) = (note_by_name IS NULL AND note_at IS NULL));
ALTER TABLE care_tasks ADD CONSTRAINT care_tasks_guidance_pair CHECK (
  (guidance_text IS NULL) = (guidance_source IS NULL));
ALTER TABLE care_tasks ADD CONSTRAINT care_tasks_guidance_after CHECK (
  guidance_text IS NULL OR status IN ('completed','skipped'));

-- Rastro de cada criação, mudança ou remoção (só de anexar; Logs pelo mesmo request_id).
CREATE TABLE care_task_notes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id     uuid NOT NULL REFERENCES care_tasks(id),
  at          timestamptz NOT NULL,
  actor_id    uuid NOT NULL REFERENCES access_accounts(id),
  actor_name  text NOT NULL,
  "before"    text,
  "after"     text,
  request_id  uuid NOT NULL UNIQUE,
  CHECK ("before" IS DISTINCT FROM "after")
);
CREATE INDEX care_task_notes_by_task ON care_task_notes (task_id, id);
CREATE TRIGGER care_task_notes_no_update_delete
  BEFORE UPDATE OR DELETE ON care_task_notes
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

ALTER TABLE care_events DROP CONSTRAINT care_events_type_check;
ALTER TABLE care_events ADD CONSTRAINT care_events_type_check CHECK (type IN (
  'template_created','template_updated','template_deactivated','template_activated',
  'template_deleted',
  'assignment_created','assignment_updated','assignment_paused','assignment_resumed',
  'assignment_ended','assignment_reopened','assignment_version_updated','assignment_deleted',
  'task_started','task_released','task_completed','task_skipped','task_skip_undone',
  'task_corrected','task_added','task_cancelled','task_note_changed',
  'routine_paused','routine_resumed'));
