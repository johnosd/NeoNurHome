# Lógica — Logs centralizados (009)

Contratos: `backend/tests/contracts/test_009_tela_inicial_menu.py` com o fake travado
`backend/tests/contracts/logs_fakes_009.py`. Formato HTTP: `contracts/logs-api.md`.

## Fontes (só leitura)

| Origem | Tabela | Linha vira |
| --- | --- | --- |
| `access` | `access_audit` (+ `access_accounts` do ator e da conta afetada) | evento de acesso |
| `residents` | `resident_history` (+ `residents.data->>'name'`) | evento de residente (inclui `visibility_changed`, sem residente) |

Nada é gravado, alterado ou apagado (FR-004e). Sem migração nova: as tabelas e índices da 004/006
bastam para o volume esperado (dezenas de eventos por dia; R-003).

## Ordem e cursor

- Chave de ordem: `(at, rank, id)` **decrescente**, com `rank = 0` para acesso e `1` para
  residentes. No mesmo instante, residentes vêm antes de acessos; dentro da mesma origem, `id`
  maior primeiro.
- `before` = cursor do **último** evento da página anterior; a página seguinte traz só eventos com
  chave **estritamente menor** (comparação de tupla). Isso evita repetir ou pular eventos quando
  as duas tabelas têm o mesmo `at` (o contrato cria exatamente esse caso).
- `next` = cursor do último evento quando a página veio cheia (`len == limit`), senão `null`
  (mesma regra do registro de acessos atual).
- Formato do cursor na API: texto opaco, `base64url("<at ISO 8601 com fuso>|<rank>|<id>")` sem
  `=`. Malformado → `422 invalid-request`. A tela nunca interpreta o cursor.

PostgreSQL (`backend/app/logs/postgres.py`), uma consulta:

```sql
SELECT * FROM (
  SELECT 'access' AS source, 0 AS rank, au.id, au.at, au.type, au.actor_id::text,
         actor.full_name AS actor_name, actor.username AS actor_username,
         target.username AS target_username, NULL::text AS resident_id,
         NULL::text AS resident_name, au.detail, '{}'::jsonb AS changes, au.target_id::text
    FROM access_audit au
    LEFT JOIN access_accounts actor ON actor.id = au.actor_id
    LEFT JOIN access_accounts target ON target.id = au.target_id
   WHERE %(want_access)s
  UNION ALL
  SELECT 'residents', 1, h.id, h.at, h.type, h.actor_id::text, h.actor_name, NULL, NULL,
         h.resident_id::text, r.data->>'name', '{}'::jsonb, h.changes, NULL
    FROM resident_history h
    LEFT JOIN residents r ON r.id = h.resident_id
   WHERE %(want_residents)s
) e
WHERE (%(since)s::timestamptz IS NULL OR e.at >= %(since)s)
  AND (%(until)s::timestamptz IS NULL OR e.at <= %(until)s)
  AND (%(resident)s::text IS NULL OR e.resident_id = %(resident)s)
  AND (%(account)s::text IS NULL OR e.actor_id = %(account)s OR e.target_id = %(account)s)
  AND (%(b_at)s::timestamptz IS NULL OR (e.at, e.rank, e.id) < (%(b_at)s, %(b_rank)s, %(b_id)s))
ORDER BY e.at DESC, e.rank DESC, e.id DESC
LIMIT %(limit)s
```

(esboço: nomes de colunas e tipos conferidos contra `0001_access.sql`/`0002_residents.sql`;
parâmetros sempre por `%(nome)s`, nunca interpolados.)

## Filtros (`LogQuery`)

| Parâmetro | Regra |
| --- | --- |
| `kind` | `all` (padrão), `access`, `residents`; outro valor → 422 |
| `account` | UUID de conta: acesso = ator **ou** conta afetada; residentes = ator |
| `resident` | UUID: só eventos daquele residente (implica `residents`; acesso nunca casa) |
| `since`/`until` | instantes ISO; inclusivos; a tela manda início/fim do dia local (como hoje) |
| `before` | cursor (acima) |
| `limit` | 1–200, padrão 50 |

- Residentes desligados (`app.state.residents.enabled == False`): `include_residents=False` —
  só eventos de acesso; `kind=residents` ou `resident=` devolvem lista vazia (FR-004f).
- Filtros combinam por E (FR-004c).

## Autorização e privacidade

- Rota exige `ManagerPrincipal` (gestor, senha já trocada): outros perfis `403 {"error":
  "forbidden"}`; sem sessão `401` (FR-004; Constitution I). Erros por `JSONResponse`, nunca
  `HTTPException` (regra da 004).
- Evento de acesso: `detail` passa pelo mesmo filtro de `event_view` (`DETAIL_KEYS`, valores ≤ 40
  caracteres) — extrair esse filtro para uma função reutilizável em vez de duplicar.
- Evento de residente: `changes` passa por `mask_changes(changes, hidden)` com o `hidden` do ator
  (gestor = conjunto vazio hoje; a chamada fica para quando houver perfis novos, FR-004e).
- Nada digitado em login (usuário inexistente, senha) aparece: o registro de acessos já não guarda
  isso; o contrato confere.
- `access/routes.py` reconhece as rotas internas por prefixo em dois lugares; incluir
  `/api/logs` nos dois: o tratador `invalid_request` (senão o 422 ecoaria a entrada) e o
  middleware `access_guard` (`is_api`: cabeçalhos `no-store` e conferência de origem fora de GET).

## Composição

- `backend/app/logs/runtime.py`: `build_logs_runtime(settings, access_runtime, residents_runtime)`
  → `LogsService(store, residents_enabled=...)`; store = `settings.store` ou
  `PostgresLogsStore(access.pool)`; sem store (sem banco) → rotas `503 access-unavailable`.
- `create_app(..., logs=LogsSettings(...))` monta em `lifespan` depois dos residentes, guarda em
  `application.state.logs`; `install_logs_routes(application)` antes de `install_pages`.
