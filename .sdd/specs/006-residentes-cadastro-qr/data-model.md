# Data Model — 006-residentes-cadastro-qr

Migração nova: `backend/app/db/migrations/0002_residents.sql`, aplicada só por `python -m app.db.migrate` (nunca na partida). A partida passa a exigir `0002_residents` (o `AccessRuntime` confere a versão mais recente): **aplicar a migração no banco da prévia antes do deploy e no da produção antes de qualquer promoção** (R-001).

## Tabelas

```sql
-- 0002_residents: cadastro de residentes, anexos, visibilidade por perfil e histórico (006).

CREATE TABLE residents (
  id               uuid PRIMARY KEY,                     -- gerado pela aplicação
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

CREATE TABLE resident_visibility (
  role   text NOT NULL CHECK (role IN ('enfermeiro','cuidador')),  -- gestor vê tudo
  item   text NOT NULL,
  PRIMARY KEY (role, item)                                         -- linha = item OCULTO
);
INSERT INTO resident_visibility (role, item)
SELECT r, i FROM unnest(ARRAY['enfermeiro','cuidador']) AS r,
                 unnest(ARRAY['cpf','rg','monthlyFee','monthlyFeeStart','paymentDay',
                              'admissionContracts','documents']) AS i;      -- FR-027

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

CREATE FUNCTION resident_history_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'resident_history is append-only'; END $$;
CREATE TRIGGER resident_history_no_update_delete
  BEFORE UPDATE OR DELETE ON resident_history
  FOR EACH ROW EXECUTE FUNCTION resident_history_immutable();
```

Notas:

- `resident_files_one_photo` garante uma foto de identificação por residente; a troca acontece na mesma transação (apaga o metadado antigo, insere o novo).
- `resident_files` não tem `ON DELETE CASCADE`: residente não é apagado nesta feature (só arquivado).
- O valor oculto nunca é apagado pela visibilidade: ela é uma regra de leitura, não de dados.
- O tamanho máximo de `data` é controlado pelo serviço (limites por campo, abaixo), não pelo banco.

## Forma de `data` (JSON, chaves da API)

Ausente ou `""` = "não informado" (FR-008). O serviço normaliza: textos com `strip`, vazio vira ausente.

| Chave | Tipo | Regra |
| --- | --- | --- |
| `name` | texto 1–200 | obrigatório; nome e sobrenome só com letras (D13) |
| `preferredName`, `nationality`, `profession`, `room` | texto ≤ 120 | |
| `birthDate`, `admissionDate`, `monthlyFeeStart` | `YYYY-MM-DD` | data válida; nascimento e entrada de 120 anos atrás até hoje, entrada não antes do nascimento, vigência até hoje + 1 ano (D13) |
| `cpf` | 11 dígitos | aceita máscara na entrada; guarda só dígitos; dígitos verificadores conferidos (FR-035, D14) |
| `rg` | texto ≤ 30 | |
| `sex`, `maritalStatus`, `dependency`, `allergyStatus` | opção do catálogo | `catalog.OPTIONS` |
| `allergies` | texto ≤ 4000 | só com `allergyStatus = "Alergias informadas"`; senão é descartado |
| `healthStatus`, `medicalNotes` | texto ≤ 4000 | |
| `address` | objeto com `ADDRESS_FIELDS` | `postalCode` = 8 dígitos; `state` = uma das 27 UFs (D13); demais ≤ 120 |
| `monthlyFee` | `"1234.56"` | 0 a 9999999.99, duas casas; a tela converte "2.500,00" |
| `paymentDay` | inteiro 1–31 | |
| `birthplace`, `originDetails`, `informantName`, `prostheses`, `physicalActivity`, `religiousPractices` | texto ≤ 120 | ficha de admissão (D12) |
| `admissionReason`, `diagnosis`, `previousTreatments`, `clinicalHistoryNotes`, `surgeries`, `substanceUse`, `sleep`, `eatingHabits` | texto ≤ 4000 | ficha de admissão (D12) |
| `origin`, `arrival`, `informant`, `swallowingDifficulty` | opção do catálogo | `originDetails` só com "Instituição de saúde"/"Outros"; `informantName` só com "Acompanhante" |
| `clinicalHistory` | lista de opções do catálogo | guardada na ordem do catálogo, sem repetição |
| `contacts` | lista ≤ 20 de `{id, name, relationship, cpf, phone, email, primary, address}` | `id` UUID gerado pelo servidor; `name` obrigatório se o responsável tem algum dado; `name` com nome e sobrenome; `phone` com DDD, guardado só em dígitos (D13); `email` válido; `cpf` 11 dígitos com verificadores (não único) |
| `inventory` | lista ≤ 200 de `{id, description, quantity, condition, notes}` | `description` obrigatória; `quantity` inteiro ≥ 1; `condition` do catálogo |

Itens de visibilidade × chaves de `data`: `allergies` cobre `allergyStatus` + `allergies`; `address` cobre `address`; `cpf` cobre `cpf` e `contacts[].cpf`; `contactName/Relationship/Phone/Email/Address` cobrem `contacts[].name/relationship/phone/email/address`; `inventory` cobre `inventory`; as categorias de anexo cobrem os arquivos. `contacts[].id` e `contacts[].primary` acompanham o responsável e não têm item próprio. Detalhe em [logic/visibility-and-history.md](logic/visibility-and-history.md).
