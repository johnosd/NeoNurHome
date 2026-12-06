-- 0001_access: contas, sessões e registro de acessos (feature 004, ADR-010).
-- O executor (app.db.migrate) cria schema_migrations antes de aplicar este arquivo;
-- IF NOT EXISTS mantém a migração idempotente em um banco já preparado por ele.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     text PRIMARY KEY,           -- '0001_access'
  checksum    text NOT NULL,              -- sha256 do arquivo; divergência recusa a execução
  applied_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE access_accounts (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username             text NOT NULL UNIQUE
                       CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,31}$'),
  full_name            text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  role                 text NOT NULL CHECK (role IN ('gestor','enfermeiro','cuidador')),
  password_hash        text NOT NULL,
  active               boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT true,
  failed_attempts      integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until         timestamptz,
  created_at           timestamptz NOT NULL,
  last_login_at        timestamptz,
  password_changed_at  timestamptz
);

CREATE TABLE access_sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id   uuid NOT NULL REFERENCES access_accounts(id),
  token_hash   bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  created_at   timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  expires_at   timestamptz NOT NULL,       -- limite absoluto (12 h)
  revoked_at   timestamptz
);
CREATE INDEX access_sessions_active_by_account
  ON access_sessions (account_id) WHERE revoked_at IS NULL;

CREATE TABLE access_audit (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at         timestamptz NOT NULL,
  type       text NOT NULL CHECK (type IN (
               'login_success','login_failed','logout','session_expired','account_locked',
               'account_unlocked','account_created','account_deactivated',
               'account_reactivated','password_reset','password_changed','role_changed')),
  actor_id   uuid REFERENCES access_accounts(id),
  target_id  uuid REFERENCES access_accounts(id),
  detail     jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX access_audit_by_time   ON access_audit (id DESC);
CREATE INDEX access_audit_by_target ON access_audit (target_id, id DESC);
CREATE INDEX access_audit_by_actor  ON access_audit (actor_id, id DESC);

-- Registro de acessos é só de anexar (spec FR-023 e Constitution V).
CREATE FUNCTION access_audit_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'access_audit is append-only'; END $$;
CREATE TRIGGER access_audit_no_update_delete
  BEFORE UPDATE OR DELETE ON access_audit
  FOR EACH ROW EXECUTE FUNCTION access_audit_immutable();
