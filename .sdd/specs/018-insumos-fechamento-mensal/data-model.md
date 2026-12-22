# Data model — 018 Materiais

Migração nova: `backend/app/db/migrations/0009_supplies.sql`, aplicada só por `python -m app.db.migrate`, nunca na partida. Nenhuma tabela tem identificador de instituição (ADR-012). Dinheiro em **centavos inteiros** (`integer`), nunca `float` nem `numeric` com arredondamento.

## `supply_items` — material

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | gerado pelo servidor |
| `name` | text | 1 a 100 |
| `name_key` | text | nome sem acentos, minúsculo e com espaços normalizados (FR-002) |
| `code` | text | opcional; 1 a 40, `[A-Za-z0-9._-]`; único (sem diferenciar maiúsculas) entre os não excluídos (FR-002a) |
| `category` | text | 1 a 60 |
| `unit` | text | 1 a 30 |
| `price_cents` | integer | 0 a 999999 (R$ 9.999,99) |
| `active` | boolean | padrão `true` |
| `version` | integer ≥ 1 | concorrência otimista |
| `deleted_at` | timestamptz | exclusão lógica (só sem uso, FR-003) |
| `created_at`, `created_by_name`, `updated_at`, `updated_by_name` | | autoria |

Índices únicos parciais `supply_items_name_key ON (name_key) WHERE deleted_at IS NULL` e `supply_items_code ON (lower(code)) WHERE deleted_at IS NULL AND code IS NOT NULL`.

## `supply_item_changes` — histórico do material (só de anexar)

`id` bigint identity, `item_id` uuid FK, `at`, `actor_name`, `before` jsonb, `after` jsonb (só as chaves que mudaram, com os nomes da API: `name`, `category`, `unit`, `priceCents`, `active`), `request_id` uuid. Trigger `care_append_only()` (já existe desde a 0003) bloqueia UPDATE e DELETE.

## `supply_uses` — uso de material (só de anexar)

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid PK | |
| `resident_id` | uuid FK `residents` | |
| `item_id` | uuid FK `supply_items` | |
| `item_name`, `item_code`, `item_category`, `item_unit` | text | cópia da época (FR-007); `item_code` pode ser nulo |
| `quantity` | integer | 1 a 99 |
| `unit_price_cents` | integer | 0 a 999999, preço vigente no instante da gravação |
| `used_at` | timestamptz | quando foi usado; conta o dia e o período (FR-018) |
| `recorded_at` | timestamptz | quando foi gravado |
| `actor_id` | uuid FK `access_accounts` | autor |
| `actor_name` | text | fotografia do nome |
| `request_id` | uuid UNIQUE | reenvio não duplica (FR-008) |
| `replaces_id` | uuid UNIQUE FK `supply_uses` | correção ou anulação: a linha que esta substitui |
| `voided` | boolean | anulação (FR-014) |
| `void_reason` | text | 1 a 200, só com `voided` |

- Trigger só de anexar. "Vigente" = sem nenhuma linha com `replaces_id = id`.
- Índices: `(resident_id, used_at)`, `(used_at)`, `(item_id)`.
- CHECK: `void_reason IS NULL OR voided`.

## `supply_events` — eventos para Logs (só de anexar)

`id` bigint identity, `type` (CHECK com os 8 tipos de `models.SupplyEventType`), `at`, `actor_id`, `actor_name`, `item_id` uuid, `item_name` text, `resident_id` uuid, `use_id` uuid, `request_id` uuid UNIQUE, `detail` text (só o motivo da anulação). Índices `(at, id)` e `(resident_id, at)`. Trigger só de anexar.

O reenvio de cadastro e de edição de material é achado por `supply_events.request_id`; o de uso, correção e anulação por `supply_uses.request_id` (cada escrita grava as duas linhas na mesma transação, com o mesmo `request_id`).

## Visão `supply_use_series` (leitura para relatórios, histórico, PDF e IA)

```sql
CREATE VIEW supply_use_series AS
SELECT u.id, u.resident_id, u.item_id, u.item_name, u.item_code, u.item_category, u.item_unit, u.quantity,
       u.unit_price_cents, u.quantity * u.unit_price_cents AS value_cents,
       u.used_at, u.recorded_at, u.actor_id, u.actor_name, u.replaces_id IS NOT NULL AS corrected
  FROM supply_uses u
 WHERE NOT u.voided
   AND NOT EXISTS (SELECT 1 FROM supply_uses b WHERE b.replaces_id = u.id);
```

Nenhuma rota expõe a visão nesta feature (FR-027). O período (manhã, tarde, noite) e o dia são derivados de `used_at` no fuso da casa, não gravados.

## Configuração

- `SUPPLIES_ENABLED`: `true`/`false`; vazio = ligado na prévia, desligado em produção. Valor inválido recusa a partida citando só o nome da variável.
- Sem banco e sem injeção (`SuppliesSettings.store`), o módulo fica desligado.
