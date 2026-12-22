-- 0009_supplies: materiais (insumos), registros de uso por residente e eventos (018).
-- Aplicada só por `python -m app.db.migrate`. Regras: .sdd/specs/018-insumos-fechamento-mensal/
-- (data-model.md, logic/supplies.md). Nenhuma tabela tem identificador de instituição (ADR-012).
-- Dinheiro em centavos inteiros. O uso é só de anexar: correção e anulação gravam uma linha nova
-- que substitui a vigente (`replaces_id`).

CREATE TABLE supply_items (                                      -- material (ex.: Fralda M)
  id               uuid PRIMARY KEY,
  name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  name_key         text NOT NULL CHECK (char_length(name_key) BETWEEN 1 AND 100),
  code             text CHECK (code IS NULL OR code ~ '^[A-Za-z0-9._-]{1,40}$'),
  category         text NOT NULL CHECK (char_length(category) BETWEEN 1 AND 60),
  unit             text NOT NULL CHECK (char_length(unit) BETWEEN 1 AND 30),
  price_cents      integer NOT NULL CHECK (price_cents BETWEEN 0 AND 999999),
  active           boolean NOT NULL DEFAULT true,
  version          integer NOT NULL CHECK (version >= 1),
  deleted_at       timestamptz,                                  -- exclusão lógica (sem uso)
  created_at       timestamptz NOT NULL,
  created_by_name  text NOT NULL,
  updated_at       timestamptz NOT NULL,
  updated_by_name  text NOT NULL
);
CREATE UNIQUE INDEX supply_items_name_key ON supply_items (name_key) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX supply_items_code ON supply_items (lower(code))
  WHERE deleted_at IS NULL AND code IS NOT NULL;

CREATE TABLE supply_item_changes (                               -- antes e depois (FR-004)
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id     uuid NOT NULL REFERENCES supply_items(id),
  at          timestamptz NOT NULL,
  actor_name  text NOT NULL,
  "before"    jsonb NOT NULL,
  "after"     jsonb NOT NULL,
  request_id  uuid
);
CREATE INDEX supply_item_changes_by_item ON supply_item_changes (item_id, id);

CREATE TABLE supply_uses (                                       -- uso de material
  id                uuid PRIMARY KEY,
  resident_id       uuid NOT NULL REFERENCES residents(id),
  item_id           uuid NOT NULL REFERENCES supply_items(id),
  item_name         text NOT NULL,                               -- cópia da época (FR-007)
  item_code         text,
  item_category     text NOT NULL,
  item_unit         text NOT NULL,
  quantity          integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  unit_price_cents  integer NOT NULL CHECK (unit_price_cents BETWEEN 0 AND 999999),
  used_at           timestamptz NOT NULL,                        -- conta o dia e o período
  recorded_at       timestamptz NOT NULL,
  actor_id          uuid NOT NULL REFERENCES access_accounts(id),
  actor_name        text NOT NULL,
  request_id        uuid NOT NULL UNIQUE,
  replaces_id       uuid UNIQUE REFERENCES supply_uses(id),
  voided            boolean NOT NULL DEFAULT false,
  void_reason       text CHECK (void_reason IS NULL OR char_length(void_reason) BETWEEN 1 AND 200),
  CONSTRAINT supply_uses_void_reason CHECK (void_reason IS NULL OR voided)
);
CREATE INDEX supply_uses_by_resident ON supply_uses (resident_id, used_at);
CREATE INDEX supply_uses_by_used_at ON supply_uses (used_at);
CREATE INDEX supply_uses_by_item ON supply_uses (item_id);

CREATE TABLE supply_events (                                     -- rastro para Logs (FR-024)
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type         text NOT NULL CHECK (type IN (
                 'supply_item_created','supply_item_updated','supply_item_deactivated',
                 'supply_item_activated','supply_item_deleted',
                 'supply_used','supply_use_corrected','supply_use_voided')),
  at           timestamptz NOT NULL,
  actor_id     uuid REFERENCES access_accounts(id),
  actor_name   text NOT NULL,
  item_id      uuid REFERENCES supply_items(id),
  item_name    text NOT NULL,
  resident_id  uuid REFERENCES residents(id),
  use_id       uuid REFERENCES supply_uses(id),
  request_id   uuid UNIQUE,
  detail       text CHECK (detail IS NULL OR char_length(detail) BETWEEN 1 AND 200)
);
CREATE INDEX supply_events_by_at ON supply_events (at, id);
CREATE INDEX supply_events_by_resident ON supply_events (resident_id, at)
  WHERE resident_id IS NOT NULL;

CREATE TRIGGER supply_item_changes_no_update_delete
  BEFORE UPDATE OR DELETE ON supply_item_changes
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER supply_uses_no_update_delete
  BEFORE UPDATE OR DELETE ON supply_uses
  FOR EACH ROW EXECUTE FUNCTION care_append_only();
CREATE TRIGGER supply_events_no_update_delete
  BEFORE UPDATE OR DELETE ON supply_events
  FOR EACH ROW EXECUTE FUNCTION care_append_only();

-- Leitura para relatórios, histórico, PDF e IA (FR-027, dados-reuso.md): só os usos VIGENTES e
-- não anulados, com o valor do momento. Nenhuma rota a expõe nesta feature.
CREATE VIEW supply_use_series AS
SELECT u.id, u.resident_id, u.item_id, u.item_name, u.item_code, u.item_category, u.item_unit,
       u.quantity, u.unit_price_cents, u.quantity * u.unit_price_cents AS value_cents,
       u.used_at, u.recorded_at, u.actor_id, u.actor_name, u.replaces_id IS NOT NULL AS corrected
  FROM supply_uses u
 WHERE NOT u.voided
   AND NOT EXISTS (SELECT 1 FROM supply_uses b WHERE b.replaces_id = u.id);
