# Data Model: Acesso da equipe

PostgreSQL 17 (a confirmar no provisionamento do Cloud SQL, R-004). Migrações em `backend/app/db/migrations/NNNN_nome.sql`, aplicadas por `python -m app.db.migrate` (nunca pelo startup). Datas em `timestamptz`, sempre fornecidas pela aplicação (`clock()`), nunca por `now()` do SQL, para que testes e produção usem a mesma regra de tempo.

## Migração 0001

```sql
CREATE TABLE schema_migrations (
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
```

## Entidades

| Entidade | Chave | Regras |
| --- | --- | --- |
| Conta (`access_accounts`) | `id` uuid interno estável | Nunca excluída (FR-011). `username` normalizado, único, imutável e nunca reutilizado (a linha permanece). Perfil só muda por `set_role`. `password_hash` só no formato `scrypt$…` (`passwords.py`). |
| Sessão (`access_sessions`) | `id`; busca por `token_hash` | O token opaco só existe no cookie; no banco fica o SHA-256. `revoked_at` marca fim por Sair, expiração, redefinição, desativação ou troca de senha. Linhas encerradas ficam (limpeza futura, fora do escopo). |
| Registro (`access_audit`) | `id` identidade crescente | Só anexa. `actor_id` nulo = operação técnica ou ator não autenticado (falha de entrada). `target_id` nulo quando a falha não corresponde a uma conta (FR-022: o texto digitado nunca é gravado). `detail` aceita só valores curtos (`reason`, `from`, `to`, `role`); nunca senha, hash, token ou texto livre do usuário. |

## Invariantes (garantidas pelo store, não pela rota)

1. Sempre existe ao menos um gestor ativo depois de qualquer `set_active` ou `set_role` (FR-016), inclusive sob concorrência (ver `logic/store-semantics.md`).
2. Cada mudança de estado e seu(s) evento(s) de registro são gravados na mesma transação (Constitution V).
3. `failed_attempts` e `locked_until` mudam só por `record_login_failure`, `record_login_success`, `unlock` e `set_password`.
4. Sessão e conta formam a visão de autenticação: uma sessão só vale se a conta estiver `active` no momento da requisição (FR-012).

## Fora do modelo

Perfis, permissões por módulo, dados de residentes, convites e e-mail/telefone do profissional não existem nesta feature. Retenção e expurgo do registro: pendência R-009.
