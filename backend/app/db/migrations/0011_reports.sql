-- 0011_reports: relatório do residente (019).
-- Aplicada só por `python -m app.db.migrate`. Regras: .sdd/specs/019-historico-pdf-residente/
-- (data-model.md). O relatório é só leitura: o único dado gravado é a geração de um PDF, só de
-- anexar, lida pelos Logs (origem `reports`). O PDF não é guardado.

CREATE TABLE report_events (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at           timestamptz NOT NULL,
  actor_id     uuid NOT NULL REFERENCES access_accounts(id),
  actor_name   text NOT NULL,
  resident_id  uuid NOT NULL REFERENCES residents(id),
  date_from    date NOT NULL,
  date_to      date NOT NULL,
  shift_name   text,                                             -- NULL fora do atalho "Plantão"
  blocks       jsonb NOT NULL CHECK (jsonb_typeof(blocks) = 'array'),
  request_id   uuid NOT NULL UNIQUE
);
CREATE INDEX report_events_by_at ON report_events (at DESC, id DESC);
CREATE TRIGGER report_events_no_update_delete
  BEFORE UPDATE OR DELETE ON report_events
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

-- Leitura do período por residente (a 0005 só indexa por dia e por registros concluídos).
CREATE INDEX care_tasks_by_resident_day ON care_tasks (resident_id, day, scheduled_at);
