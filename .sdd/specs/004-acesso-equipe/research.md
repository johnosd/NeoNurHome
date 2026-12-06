# Research: Acesso da equipe

Consultas de 06/12/2026 (Context7, documentação oficial e OWASP). Cada item: Decisão / Justificativa / Alternativas.

## R1. Autenticação própria no FastAPI, sem Firebase Authentication

- **Decisão (do usuário):** contas, hash de senha, bloqueio, sessão e registro no PostgreSQL, implementados no FastAPI. O Firebase Authentication deixa de ser usado para a equipe. Exige emenda formal (T001).
- **Justificativa:** a spec pede usuário sem e-mail, senha temporária definida pelo gestor, bloqueio de 5 falhas/15 min, expiração por inatividade e revogação imediata. O Firebase Auth exige e-mail por conta, tem limitação de tentativas própria e não configurável, e sessões sem revogação síncrona; seria preciso refazer tudo isso por fora. O PostgreSQL é necessário de qualquer forma (perfil, registro de acessos). A identidade interna já é um UUID próprio (ADR-004), então nada de negócio depende do fornecedor.
- **Alternativas:** Firebase Auth com e-mail sintético (rejeitada: mais peças, ganho pequeno); Google (rejeitada pelo usuário).

## R2. Hash de senha: `hashlib.scrypt`

- **Decisão:** scrypt da biblioteca padrão, N=2^15, r=8, p=3 (≈ 32 MiB e ≈ 330 ms medidos no ambiente local), parâmetros gravados no próprio hash, NFKC antes de derivar, comparação com `hmac.compare_digest`, execução em `asyncio.to_thread`. `maxmem` explícito (o padrão do OpenSSL, 32 MiB, recusa N=2^15 com r=8).
- **Justificativa:** o guia de armazenamento de senhas da OWASP prefere Argon2id e aceita scrypt quando ele não está disponível, com N=2^17/r=8/p=1 ou combinações equivalentes (N=2^16/p=2, **N=2^15/p=3**, N=2^14/p=5). Escolhida a de menor memória para caber em 512 MiB do Cloud Run com poucos logins simultâneos. Sem dependência nova na imagem.
- **Alternativas:** Argon2id via `argon2-cffi` (preferível pela OWASP, rejeitada por ora por exigir dependência binária e por scrypt atender ao caso; revisar se a dependência for aceita depois, pois o formato do hash permite migrar no login); bcrypt (limite de 72 bytes).
- **Verificar na execução:** tempo em ambiente Linux/Cloud Run. Fonte: [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## R3. Sessão: token opaco no servidor, cookie `__session`

- **Decisão:** token aleatório de 256 bits; no banco só o SHA-256; cookie `HttpOnly`, `SameSite=Lax`, `Secure`, de sessão, nome `__session`. Idle e duração são verificados no servidor a cada requisição.
- **Justificativa:** o Firebase Hosting remove todos os cookies das requisições ao Cloud Run exceto `__session` (ADR-009, confirmado em 06/12/2026). Token opaco permite revogação imediata e expiração exata, o que JWT sem estado não dá.
- **CSRF:** `Origin` obrigatório e dentro de `ACCESS_ALLOWED_ORIGINS` em todo `POST`, mais corpo JSON. Não depende de `Host`, que o Hosting reescreve. `SameSite=Lax` mantém a navegação de links externos a `/app`.
- **Alternativas:** JWT (revogação difícil); `SameSite=Strict` (quebra o retorno de links externos e QR).

## R4. Driver e pool: `psycopg` 3 + `psycopg_pool`

- **Decisão:** `psycopg[binary,pool]` fixado nos locks com hashes (`uv pip compile --generate-hashes`), `AsyncConnectionPool(open=False)` aberto no `lifespan` e fechado ao encerrar, `dict_row`, uma transação por operação do store.
- **Justificativa (Context7, `/psycopg/psycopg`):** a documentação indica `open=False` + `await pool.open()` ou `async with` no pool; abrir no construtor está obsoleto. O wheel `binary` embute a libpq, então a imagem `python:3.14-slim` não precisa de pacote do sistema.
- **Risco:** confirmar na T004 que existe wheel `cp314` para Windows e Linux. Alternativa: `psycopg[c]` com `libpq-dev` na etapa de build.
- **Alternativas:** `asyncpg` (outro formato de parâmetros e menos usado com o pool oficial); SQLAlchemy+Alembic (camada grande para 3 tabelas).

## R5. Migrações: arquivos SQL e um executor pequeno

- **Decisão:** `backend/app/db/migrations/NNNN_*.sql` + `python -m app.db.migrate` (transação por arquivo, trava `pg_advisory_lock`, checksum). Não roda no startup; a partida só confere a versão (R-001 da ADR-001: "evitar autoridades concorrentes de alteração do schema").
- **Alternativas:** Alembic (rejeitada: arrasta SQLAlchemy sem necessidade).

## R6. Cloud SQL: edição e versão (para o passo posterior)

- **Achado:** a documentação do Cloud SQL lista PostgreSQL de 9.6 a 18; instâncias na versão 16 ou superior usam **por padrão a edição Enterprise Plus**, mais cara. A edição Enterprise aceita 12–18. A disponibilidade por região fica em página própria que não foi lida.
- **Decisão:** desenvolver e testar em PostgreSQL 17 (imagem local fixada por digest). No provisionamento, escolher a edição **Enterprise** explicitamente, confirmar a versão e a região `southamerica-east1`, e levar o custo exato ao usuário antes de qualquer criação (R-004). Fonte: [versões do Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/db-versions).

## R7. Retorno após login seguro

- **Decisão:** parâmetro `retorno` aceito só se for caminho interno `/app…` (regra no contrato), em Python e em TypeScript, com os mesmos casos de teste. Qualquer outro valor é ignorado.
