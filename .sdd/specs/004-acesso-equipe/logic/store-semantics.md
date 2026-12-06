# Lógica: semântica do `AccessStore` e do PostgreSQL

O `Protocol` em `backend/app/access/store.py` é **congelado** pelo fake travado `backend/tests/contracts/access_fakes_004.py`: `PostgresAccessStore` implementa exatamente as mesmas assinaturas e o mesmo comportamento. O arquivo `backend/tests/test_access_store_conformance.py` roda os mesmos casos contra o fake e contra o PostgreSQL real; divergência é bug do Postgres (o fake é a especificação).

## Regras por operação

| Operação | Comportamento |
| --- | --- |
| `create_account` | Insere ativa, `must_change_password = true`. Usuário repetido → `UsernameTaken` (violação da `UNIQUE`, convertida). O evento recebe `target_id = id novo`. |
| `set_password` | Troca hash, `must_change`, `password_changed_at = now`, zera falhas e bloqueio; revoga as sessões da conta **exceto** `keep_session_id`. |
| `set_active(False)` | Se a conta é gestor ativo e não há outro gestor ativo → `LastManager` (nada é gravado). Senão `active = false` e revoga todas as sessões. |
| `set_active(True)` | `active = true`; se estava inativa, `must_change_password = true`. |
| `set_role` | Se a conta é gestor ativo, o novo perfil não é gestor e não há outro gestor ativo → `LastManager`. |
| `unlock` | Zera `failed_attempts` e `locked_until`. |
| `record_login_failure` | Sempre grava `failed`. Se a conta **não** está bloqueada (`locked_until` nulo ou ≤ `now`): `attempts = failed_attempts + 1`; ao atingir `max_failures`, zera o contador, define `locked_until = now + lock_for`, grava `locked` e devolve `True`. Conta já bloqueada: não incrementa nem prorroga; devolve `False`. |
| `record_login_success` | Zera falhas e bloqueio, `last_login_at = now`, cria a sessão (`last_seen_at = created_at`) e grava o evento, tudo junto. |
| `get_session` | Devolve a sessão com a conta no estado atual, inclusive sessões revogadas (quem chama decide). |
| `end_session` | Idempotente: só preenche `revoked_at` se ainda nulo. `audit` opcional. |
| `list_audit` | `id` decrescente; `before_id` exclusivo; `since`/`until` inclusivos sobre `at`; `username` casa ator OU alvo; resolve nomes por junção. |

## Concorrência (o caso traiçoeiro)

1. **Dois gestores se desativam ao mesmo tempo.** Verificar "existe outro gestor ativo" e depois atualizar, em transações separadas, deixa a casa sem gestor. Em PostgreSQL, dentro de uma transação, travar as linhas de todos os gestores ativos antes de decidir:

   ```sql
   SELECT id FROM access_accounts WHERE role = 'gestor' AND active ORDER BY id FOR UPDATE;
   ```

   A ordem por `id` evita deadlock. Só então contar e aplicar. O teste de conformidade dispara duas desativações simultâneas e exige que exatamente uma vença e a outra levante `LastManager`.
2. **Falhas simultâneas na mesma conta** (várias abas). O incremento é um `UPDATE … SET failed_attempts = failed_attempts + 1 … RETURNING` dentro da transação com `SELECT … FOR UPDATE` da conta, para que o limite de 5 não seja contornado por corrida.
3. **Evento e mudança na mesma transação**: usar `async with conn.transaction()` por operação. Uma falha ao gravar o evento desfaz a mudança.

## Driver e conexão

- `psycopg` 3 com `psycopg_pool.AsyncConnectionPool(open=False)` e `await pool.open()` no `lifespan` (a construção com `open=True` está obsoleta); `await pool.close()` ao encerrar. Linhas como `dict_row`.
- Um `pool` por processo; tamanho pequeno (mínimo 1, máximo 4) para respeitar o limite de conexões do Cloud SQL com `max-instances=2`.
- `DATABASE_URL` é segredo: nunca em log, em mensagem de erro nem no frontend. No Cloud Run, o soquete Unix é `host=/cloudsql/<projeto:região:instância>` com `--add-cloudsql-instances` (confirmar no provisionamento).
- Banco inalcançável na partida: o app sobe, `/healthz` segue `{"status":"ok"}`, e `/api/access/*` responde `503 access-unavailable` até o pool conectar. Esquema desatualizado (`schema_migrations` sem a última versão) é recusa de partida (`access-schema-outdated`), no estilo das demais validações do `lifespan`.

## Migrações

`python -m app.db.migrate` aplica, em ordem de nome, cada `NNNN_*.sql` ainda não registrado, dentro de uma transação, sob `pg_advisory_lock(<constante>)`, gravando `version` e `checksum`. Um arquivo já aplicado com checksum diferente é recusado. Nunca rodar no startup do serviço.
