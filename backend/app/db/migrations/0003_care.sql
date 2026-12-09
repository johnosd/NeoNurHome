-- 0003_care: catálogo de modelos de cuidado com versões e eventos (010).
-- Aplicada só por `python -m app.db.migrate`. Dados e regras: .sdd/specs/010-catalogo-cuidados/
-- Nenhum dado de residente entra aqui.

CREATE TABLE care_templates (
  id               uuid PRIMARY KEY,
  version          integer NOT NULL CHECK (version >= 1),       -- versão atual
  definition       jsonb NOT NULL,                              -- conteúdo da versão atual
  name_key         text NOT NULL CHECK (char_length(name_key) BETWEEN 1 AND 100),
  active           boolean NOT NULL DEFAULT true,                -- FR-029
  built_in         boolean NOT NULL DEFAULT false,               -- FR-033
  deleted_at       timestamptz,                                  -- exclusão lógica (FR-030)
  created_at       timestamptz NOT NULL,
  updated_at       timestamptz NOT NULL,
  updated_by_name  text NOT NULL
);
-- Nome único entre os não excluídos (FR-010); o excluído libera o nome.
CREATE UNIQUE INDEX care_templates_name_unique ON care_templates (name_key)
  WHERE deleted_at IS NULL;

CREATE TABLE care_template_versions (                            -- só de anexar (FR-026)
  template_id  uuid NOT NULL REFERENCES care_templates(id),
  number       integer NOT NULL CHECK (number >= 1),
  definition   jsonb NOT NULL,
  at           timestamptz NOT NULL,
  actor_name   text NOT NULL,
  summary      jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (template_id, number)
);

CREATE TABLE care_events (                                       -- só de anexar; lido por Logs
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at             timestamptz NOT NULL,
  type           text NOT NULL CHECK (type IN ('template_created','template_updated',
                   'template_deactivated','template_activated','template_deleted')),
  actor_id       uuid REFERENCES access_accounts(id),             -- NULL só nos modelos prontos
  actor_name     text NOT NULL,
  template_id    uuid NOT NULL REFERENCES care_templates(id),
  template_name  text NOT NULL,                                   -- fotografia do nome
  version        integer,
  request_id     uuid UNIQUE                                      -- idempotência (FR-028)
);
CREATE INDEX care_events_by_at ON care_events (at DESC, id DESC);

-- Marcador dos modelos prontos: uma linha, gravada na mesma transação dos 10 modelos (FR-033).
CREATE TABLE care_catalog_seed (
  singleton  boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  seeded_at  timestamptz NOT NULL
);

-- Versões e eventos são só de anexar (FR-026, Constitution V).
CREATE FUNCTION care_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;
CREATE TRIGGER care_template_versions_no_update_delete
  BEFORE UPDATE OR DELETE ON care_template_versions
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER care_events_no_update_delete
  BEFORE UPDATE OR DELETE ON care_events
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
