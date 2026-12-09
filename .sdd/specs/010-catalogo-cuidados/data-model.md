# Data Model — 010 Catálogo de cuidados

Migração nova `backend/app/db/migrations/0003_care.sql`, aplicada só por `python -m app.db.migrate`. Nenhum dado de residente entra aqui.

## Tabelas

```sql
-- 0003_care: catálogo de modelos de cuidado com versões e eventos (010).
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
CREATE UNIQUE INDEX care_templates_name_unique ON care_templates (name_key) WHERE deleted_at IS NULL;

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
```

Gatilhos `BEFORE UPDATE OR DELETE` que recusam alteração em `care_template_versions` e `care_events`, como `resident_history_immutable` na 0002.

## `definition` (jsonb)

Mesmo formato do campo `definition` da API (contracts/care-api.md), com números como texto decimal para não perder casas:

```json
{"name": "Sinais vitais", "description": null,
 "fields": [{"key": "temperature", "label": "Temperatura", "type": "decimal", "unit": "°C",
             "group": null, "required": true, "min": "35", "max": "36.9", "options": []}]}
```

`name_key` fica numa coluna, não no JSON. A conversão `Definition` ⇄ JSON fica num único lugar, no `postgres.py`.

## Entidades (Python, `app/care/models.py`, já escritas)

| Entidade | Papel |
| --- | --- |
| `FieldDef` | campo: `key` estável, `label`, `type` (8 tipos), `unit`, `group`, `required`, `min`/`max` (`Decimal`), `options` |
| `Definition` | conteúdo de uma versão: `name`, `name_key`, `description`, `fields` |
| `TemplateRecord` | modelo vivo: id, versão atual, situação, `built_in`, `used`, definição atual, datas, autor |
| `VersionRecord` | versão imutável + resumo |
| `CareEvent` / `CareEventRecord` | evento só de anexar para Logs |
| `NewTemplate` | entrada de criação/semente |

`used` vem do store. Nesta feature ele é sempre `false` no PostgreSQL, porque ainda não existe associação nem registro. A feature de associação passará a calculá-lo (R-010).

## Logs (`app/logs/store.py`, já alterado)

- `LogSource`/`LogKind` ganham `"care"`; `SOURCE_RANK["care"] = 2`.
- `LogQuery.include_care: bool = True`; `LogEntry.care: Mapping = {}` (`{id, name, version}`).
- `PostgresLogsStore` ganha um terceiro ramo `UNION ALL` sobre `care_events`, com `rank` 2 e a coluna `care` como `jsonb_build_object(...)` (`'{}'` nos outros ramos), sob `%(want_care)s`.
