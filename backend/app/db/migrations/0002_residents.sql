-- 0002_residents: cadastro de residentes, anexos, visibilidade por perfil e histórico (006).
-- Aplicada só por `python -m app.db.migrate`. Dados e regras: .sdd/specs/006-residentes-cadastro-qr/

CREATE TABLE residents (
  id               uuid PRIMARY KEY,
  version          integer NOT NULL CHECK (version >= 1),
  data             jsonb NOT NULL,                       -- cadastro validado (chaves da API)
  cpf              char(11) GENERATED ALWAYS AS (NULLIF(data->>'cpf', '')) STORED,
  archived         boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL,
  created_by_name  text NOT NULL,
  updated_at       timestamptz NOT NULL,
  updated_by_name  text NOT NULL,
  CHECK (char_length(btrim(data->>'name')) BETWEEN 1 AND 200)
);
CREATE UNIQUE INDEX residents_cpf_unique ON residents (cpf) WHERE cpf IS NOT NULL;  -- FR-035
CREATE INDEX residents_by_status ON residents (archived);

CREATE TABLE resident_files (
  id                uuid PRIMARY KEY,
  resident_id       uuid NOT NULL REFERENCES residents(id),
  category          text NOT NULL CHECK (category IN
                      ('photo','admissionPhotos','documents','admissionContracts')),
  name              text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  content_type      text NOT NULL CHECK (content_type IN
                      ('image/jpeg','image/png','image/webp','application/pdf')),
  size              integer NOT NULL CHECK (size > 0 AND size <= 10485760),
  object_key        text NOT NULL UNIQUE,
  uploaded_at       timestamptz NOT NULL,
  uploaded_by_name  text NOT NULL
);
CREATE INDEX resident_files_by_resident ON resident_files (resident_id, category);
CREATE UNIQUE INDEX resident_files_one_photo ON resident_files (resident_id)
  WHERE category = 'photo';

-- Uma linha = item OCULTO para o perfil. O gestor vê tudo (não tem linhas).
CREATE TABLE resident_visibility (
  role   text NOT NULL CHECK (role IN ('enfermeiro','cuidador')),
  item   text NOT NULL,
  PRIMARY KEY (role, item)
);
INSERT INTO resident_visibility (role, item)
SELECT r, i
  FROM unnest(ARRAY['enfermeiro','cuidador']) AS r,
       unnest(ARRAY['cpf','rg','monthlyFee','monthlyFeeStart','paymentDay',
                    'admissionContracts','documents']) AS i;             -- spec FR-027

CREATE TABLE resident_history (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at           timestamptz NOT NULL,
  type         text NOT NULL CHECK (type IN ('resident_created','resident_updated',
                 'resident_archived','resident_reactivated','file_added','file_removed',
                 'visibility_changed')),
  actor_id     uuid NOT NULL REFERENCES access_accounts(id),
  actor_name   text NOT NULL,
  resident_id  uuid REFERENCES residents(id),        -- NULL só em visibility_changed
  changes      jsonb NOT NULL DEFAULT '{}',
  request_id   uuid UNIQUE,                          -- idempotência (FR-037)
  CHECK ((type = 'visibility_changed') = (resident_id IS NULL))
);
CREATE INDEX resident_history_by_resident ON resident_history (resident_id, id DESC);

-- Histórico é só de anexar (spec FR-033, Constitution V).
CREATE FUNCTION resident_history_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'resident_history is append-only'; END $$;
CREATE TRIGGER resident_history_no_update_delete
  BEFORE UPDATE OR DELETE ON resident_history
  FOR EACH ROW EXECUTE FUNCTION resident_history_immutable();
