# Tasks: Acesso da equipe por usuário e senha com cadastro prévio

## Path Conventions

Caminhos reais do repositório (`J:\NeoNurHome`, PowerShell): backend em `backend/app/` (módulo novo `access/` e `db/`) e testes em `backend/tests/`; frontend em `frontend/src/features/access/`, estilos em `frontend/src/styles/`, testes em `frontend/tests/{unit,e2e}/`; migrações em `backend/app/db/migrations/`; scripts em `scripts/`; especificação em `.sdd/specs/004-acesso-equipe/`. Contratos travados: `backend/tests/contracts/test_004_acesso_equipe.py` e `access_fakes_004.py`. Pytest usa `--basetemp=.test-tmp/<nome novo>`; Vitest roda de `J:\NeoNurHome` com unidade maiúscula.

Legenda: `[P]` pode rodar em paralelo; `[US1]`, `[US2]`, `[US3]`, `[US4]` ligam à story; `→ contrato: Cn` aponta o contrato que a task ajuda a deixar verde. **Nenhuma task cria recurso de nuvem, publica ou mexe no GitHub remoto**; `-DryRun` e arquivos locais apenas.

## Phase 0 - Decisões e gates (bloqueia as demais)

### Goal

Registrar formalmente a mudança de autenticação e obter a aprovação visual antes de qualquer código dependente.

### Contrato da fase

Não há teste de contrato nesta fase.

### Implementation

- [X] T001 Rodar `sdd-adr` e registrar **ADR-010 (autenticação própria por usuário e senha)**, com emendas explícitas em `.sdd/adr/ADR-001-…md` (§16 e emenda "Landing primeiro e login Google"), `ADR-002` (acesso do preview), `ADR-007` (condição de retorno da prévia: restrição vale para dado real ou interno; login com contas fictícias é permitido), `ADR-009` (cookie `__session` adotado); atualizar `.docs/arquitetura/arquitetura-referencia.md`, `.planning/memory/constitution.md` (1.1.0: restrição "Firebase Authentication/Google" substituída) e menções em `AGENTS.md`, `CLAUDE.md` e `PRODUCT.md`. Texto aprovado pelo usuário antes de gravar. (FR-026, Constitution III)
- [X] T002 Apresentar ao usuário as maquetes de `.sdd/specs/004-acesso-equipe/mockups.md` e registrar o "ok" (ou os ajustes) na seção de notas do `plan.md`. Fases 3, 4 e 5 não começam sem isso. (FR-003, FR-027)

### Tests

- [X] T043 Conferir que a ADR-010 cita as fontes de scrypt e do Hosting (research R2/R3) e que nenhuma ADR anterior perdeu histórico (só emendas); conferir que as emendas não apagaram texto das ADRs.

### Critério de Conclusão

ADR-010 e emendas gravadas e aceitas pelo usuário; constitution em 1.1.0; maquetes aprovadas. Sem T001 nenhuma fase seguinte é iniciada (Constitution III).

### Registro da Fase

Status: Concluída em 2026-12-06.
Feito: ADR-010 gravada (`.sdd/adr/ADR-010-autenticao-prpria-por-usurio-senha.md`) com texto aprovado pelo usuário; notas inline "Atualização (ADR-010)" em ADR-001 (3 emendas), ADR-002, ADR-004, ADR-007 e ADR-009; constitution 1.0.0 → 1.1.0 (só a restrição Firebase/Google); menções ajustadas em `arquitetura-referencia.md`, `AGENTS.md`, `CLAUDE.md` e `PRODUCT.md`. Maquetes A a F aprovadas integralmente (remoção do aviso do rodapé, textos e rotas `/entrar` e `/app`). A decisão L2 do Analyze (trocar a própria senha encerra as demais sessões) está registrada na ADR-010.
Contrato: sem contrato nesta fase; trava 004 íntegra (5/5 casos; 2 arquivos).
Testes executados: T043 por `git diff --numstat`: as ADRs só receberam linhas acrescentadas (0 removidas); a ADR-010 cita OWASP, Firebase Hosting e Cloud SQL (research R2, R3, R6). A constitution (4 linhas acrescentadas, 2 removidas) e os documentos de contexto trocaram só as menções a Firebase/Google; o histórico da 1.0.0 fica no git.
Pendências: `PRODUCT.md` já descreve o acesso novo; o rodapé da landing só muda na T023. Retenção do registro (R-009) e revisão da senha mínima (R-001) seguem em aberto para antes de dados reais.

## Phase 1 - Fundação: banco, migrações e store PostgreSQL

### Goal

Ter PostgreSQL local reproduzível, o esquema versionado e um `PostgresAccessStore` que obedece à mesma especificação do fake.

### Contrato da fase

Esta fase não deixa contrato verde sozinha, mas **não pode quebrar** os existentes: `.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>` e `check-contract-tests.ps1` de 001, 002, 003 e 004 íntegros.

### Implementation

- [X] T003 [P] Adicionar `psycopg[binary,pool]` em `backend/pyproject.toml` e regenerar `backend/requirements.lock` e `backend/requirements-dev.lock` com hashes (`uv pip compile --generate-hashes`, uv 0.11.29); confirmar wheel `cp314` no Windows e no Linux e `docker build` da imagem (R-003; research R4). Consultar Context7 `/psycopg/psycopg` para a versão.
- [X] T004 [P] Criar `docker-compose.dev.yml` (PostgreSQL 17 fixado por digest, porta 127.0.0.1:55432, bancos `neonur_dev` e `neonur_test`, volume descartável) e atualizar `.env.example` com `DATABASE_URL`, `TEST_DATABASE_URL`, `ACCESS_ALLOWED_ORIGINS`, `ACCESS_COOKIE_SECURE`, `ACCESS_IDLE_MINUTES`, `ACCESS_MAX_SESSION_HOURS`, `ACCESS_LOCK_FAILURES`, `ACCESS_LOCK_MINUTES`, `ACCESS_MIN_PASSWORD_LENGTH`, `ACCESS_PASSWORD_LOG_N` (sem segredos reais). Conferir que `.dockerignore` e `.gitignore` excluem `.env`.
- [X] T005 Criar `backend/app/db/migrate.py` (`python -m app.db.migrate`: ordem por nome, transação por arquivo, `pg_advisory_lock`, checksum, recusa de divergência) e `backend/app/db/migrations/0001_access.sql` exatamente como em [data-model.md](data-model.md). Ver [logic/store-semantics.md](logic/store-semantics.md) § Migrações. (FR-011, FR-022, Constitution V)
- [X] T006 Escrever `backend/tests/test_access_store_conformance.py`: os mesmos casos contra `InMemoryAccessStore` (importado do helper travado) e `PostgresAccessStore` (exige `TEST_DATABASE_URL`; sem a variável, `pytest.skip` **com motivo explícito**); incluir os casos de concorrência de [logic/store-semantics.md](logic/store-semantics.md). Rodar primeiro só contra o fake (verde) e contra o Postgres (vermelho, sem implementação). (FR-005, FR-016, FR-022)
- [X] T007 Implementar `backend/app/access/postgres.py` (`PostgresAccessStore` sobre `psycopg_pool.AsyncConnectionPool(open=False)`, `dict_row`, uma transação por operação, `SELECT … FOR UPDATE` conforme a semântica) sem alterar `store.py`. → conformidade verde contra o PostgreSQL.
- [X] T008 Implementar `AccessSettings.from_env` em `backend/app/access/__init__.py` (leitura e validação das variáveis `ACCESS_*`; valor inválido recusa a partida; `allowed_origins` obrigatório quando houver banco) e escolher o `store` por `DATABASE_URL` quando não injetado.
- [X] T009 Ligar no `lifespan` de `backend/app/main.py`: criar pool/store/`AccessService`, `await pool.open()`/`close()`, conferir `schema_migrations` (recusa `access-schema-outdated`), banco inalcançável → sobe e responde `503 access-unavailable`; sem banco e sem store injetado, comportamento atual intacto (invariante 11). Avaliar `--proxy-headers` e registrar em R-013.

### Tests

- [X] T010 [P] `backend/tests/test_db_migrate.py` (PostgreSQL): idempotência, checksum divergente recusado, duas execuções simultâneas aplicam uma vez, esquema desatualizado recusa a partida.
- [X] T011 [P] `backend/tests/test_access_settings.py`: padrões, valores inválidos (negativos, `lock_failures = 0`, origem malformada), segredo nunca aparece em mensagem de erro, sem banco → acesso indisponível e `/healthz` = `{"status":"ok"}`.

### Critério de Conclusão

`docker compose up -d db` + `python -m app.db.migrate` aplicam o esquema; `test_access_store_conformance.py` e `test_db_migrate.py` verdes com `TEST_DATABASE_URL`; sem banco, a suíte existente continua verde e o relato diz que a conformidade foi ignorada. `ruff check` e `ruff format --check` limpos; as quatro travas íntegras.

### Registro da Fase

Status: Concluída em 2026-12-06.
Feito: `psycopg[binary,pool]==3.3.9` nos dois locks com hashes (wheel `cp314` no Windows e no Linux; imagem construída e `import psycopg` confere `binary` dentro dela); `docker-compose.dev.yml` (PostgreSQL 17-alpine por digest, `127.0.0.1:55432`, bancos `neonur_dev` e `neonur_test`) e `.env.example`; `app/db/migrate.py` + `0001_access.sql` (checksum com fins de linha normalizados, `pg_advisory_lock`, uma transação por arquivo); `PostgresAccessStore` + `open_pool` em `app/access/postgres.py`; `AccessSettings.from_env`; `app/access/runtime.py` (`build_runtime`, `AccessRuntime`) ligado ao `lifespan`; `app/loop.py` (fábrica de loop para Windows); `backend/tests/conftest.py` (isola `DATABASE_URL` e `ACCESS_*`).
Contrato: sem contrato verde nesta fase; `pytest backend/tests` com `TEST_DATABASE_URL` → 106 passam e só os 5 contratos de 004 falham (`assert 404 == …`, esperado); travas íntegras: 001 (3/5), 002 (4/5), 003 (5/5), 004 (5/5).
Testes executados: `pytest backend/tests --basetemp=.test-tmp/t011-b` com `TEST_DATABASE_URL=postgresql://…/neonur_test` → 5 failed (contratos 004), 106 passed, 0 skipped. Conformidade fake × PostgreSQL 21/21 (concorrência repetida 5 vezes, sem instabilidade); `test_db_migrate.py` 9/9; `test_access_settings.py` 15 casos. Sem `TEST_DATABASE_URL`: conformidade de PostgreSQL e migrações são IGNORADAS com motivo explícito, e isso não conta como aprovação. `ruff check` e `ruff format --check` limpos. Iterações: a conformidade falhou 1 vez por erro de expectativa no meu teste de `list_audit`; todos os casos de PostgreSQL falharam antes do ajuste do loop (ver pendências).
Pendências: (1) **Windows:** o psycopg assíncrono não roda no `ProactorEventLoop` (padrão do uvicorn no Windows). Local com `DATABASE_URL`, iniciar com `--loop app.loop:selector_loop_factory`; sem isso a partida recusa com `access-requires-selector-loop` e orientação. A T024 (Playwright) e a T039 (docs) precisam usar a flag. Linux (imagem, Cloud Run, CI) não é afetado. (2) `--proxy-headers`: a aplicação não usa esquema, host nem IP detectados (cookie `Secure` e origens vêm de configuração), então nada muda; registrado em R-013.

## Phase 2 - US1 (P1): entrar, trocar a senha e sair — servidor

### Goal

Profissional cadastrado entra com usuário e senha, é obrigado a trocar a temporária e sai com segurança; quem não tem conta não entra.

### Contrato da fase

Deixar verdes: `test_us1_fr001_fr002_fr008_fr018_ciclo_do_primeiro_acesso_ate_sair` (C1), `test_us1_fr004_fr005_falhas_indistinguiveis_e_bloqueio_temporario` (C2), `test_us1_fr017_sessao_expira_por_inatividade_e_por_limite_de_plantao` (C3).
Comando: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/<novo> -q -k "us1"` → 3 verdes (os de US2/US3 só ficam verdes nas fases 4 e 5).

### Implementation

- [X] T012 [US1] Implementar em `backend/app/access/service.py` `login`, `authenticate`, `logout`, `change_password` conforme [logic/login-and-session.md](logic/login-and-session.md) §1, §2 e §4 (scrypt em `asyncio.to_thread`, `DUMMY_HASH` por processo, bloqueio via `record_login_failure`, idle/absoluta/`touch` ≥ 60 s, `session_expired` ao detectar). → contrato: C1, C2, C3. (FR-001, FR-004, FR-005, FR-006, FR-008, FR-009, FR-012, FR-017)
- [X] T013 [US1] Criar `backend/app/access/routes.py` conforme [contracts/access-api.md](contracts/access-api.md): `login`, `logout`, `me`, `password`; middleware de origem em `/api/access/*` (antes de tudo); cookie `__session` (`HttpOnly`, `SameSite=Lax`, `Secure` por configuração, sem `Max-Age`); `Cache-Control: no-store` e `X-Robots-Tag: noindex, nofollow`; erros por `JSONResponse`; cookie expirado em todo 401; dependência com a ordem 401 → `password-change-required` → `forbidden`; incluir o router no `create_app`. → contrato: C1, C2, C3. (FR-001, FR-002, FR-004, FR-018, Constitution I)
- [X] T014 [US1] Criar `backend/app/access/returnpath.py` (regra de `retorno` seguro) e `backend/app/access/pages.py`: `GET /entrar` (302 `/app` ou ao retorno seguro se houver sessão) e `GET /app`/`/app/**` (sem sessão: 302 `/entrar?retorno=…`; com sessão: shell). Estender `backend/app/seo.py` com as páginas `"login"` e `"app"` (título, `noindex`, sem canônico/OG/JSON-LD) preservando `test_seo.py`. Build ausente → mesma resposta 503 da raiz. (FR-002, FR-019, FR-025)
- [X] T015 [US1] Criar `backend/app/access/bootstrap.py` (`python -m app.access.bootstrap create-manager|reset-password`): senha por `getpass`/entrada sem eco, nunca por argumento nem variável; cria o gestor com troca pendente; evento com ator nulo; recusa se `DATABASE_URL` não existir; aviso claro de que contas reais só após o passo operacional. (FR-024)
- [X] T016 [US1] [P] `backend/app/release_gate.py`: `production_warnings` passa a emitir `access-unconfigured` quando o ambiente de verificação não tem acesso configurado, **sem bloquear** (o gate de 002 e os testes travados continuam exigindo gate limpo). Estender `scripts/smoke-image.py` com `/entrar` (200, `noindex`, sem canônico) e `/api/access/me` (401 ou 503 conforme o banco). (FR-025, FR-026)

### Tests

- [X] T017 [P] [US1] `backend/tests/test_access_passwords.py` e `test_access_usernames.py`: formato `scrypt$…`, parâmetros embutidos, NFKC, hash inválido → falso, senha > 128 recusada, verificador chamado para usuário inexistente, normalização e padrão de usuário.
- [X] T018 [P] [US1] `backend/tests/test_access_routes.py`: origem ausente/ajena em `login`, `logout` e `password` (403), `Secure` por configuração, expiração do cookie, `no-store`/`noindex`, `422` sem vazar conta, `503 access-unavailable`, `/healthz` intocado, sem `Set-Cookie` em falhas.
- [X] T019 [P] [US1] `backend/tests/test_access_pages.py`: `/app` sem sessão → 302 com retorno codificado; retornos hostis (`//x`, `/\x`, `https:`, `javascript:`, `..`, `%2f`, controle) caem em `/app`; `/entrar` com sessão redireciona; `sitemap.xml` não lista `/entrar` nem `/app`; `robots.txt` inalterado; `index.html` sem marcadores continua 200.
- [X] T020 [P] [US1] `backend/tests/test_access_bootstrap.py` (PostgreSQL): cria gestor com troca pendente, recusa nome inválido, não grava a senha em lugar algum (saída, log, banco em claro).

### Critério de Conclusão

`pytest … -k us1` → **3/3 verdes** (C1, C2, C3) e `check-contract-tests.ps1 -Slug 004-acesso-equipe` íntegro; testes T017–T020 verdes (os de PostgreSQL com `TEST_DATABASE_URL`); suíte completa sem regressão; lint e formato limpos.

### Registro da Fase

Status: Concluída em 2026-12-06.
Feito: `AccessService` completo (`login`, `authenticate`, `logout`, `change_password` e, já escritos, `create_account`, `reset_password`, `set_active`, `set_role`, `unlock`, `list_accounts`, `list_audit` das fases 4 e 5, ainda sem rotas nem testes próprios); `routes.py` (login, logout, me, password e `GET /accounts`, exigida pelo contrato C1) com guarda de origem em middleware, cookie `__session`, `no-store`/`noindex`, erros por `JSONResponse`, 422 sem eco da entrada e 503 `access-unavailable` para falhas de banco; `returnpath.py`; `pages.py` (`/entrar`, `/app`, `/app/**`); `seo.py` com as páginas `login` e `app`; `bootstrap.py` (senha sem eco, ator nulo, aviso de contas reais); `release_gate.production_warnings` com o aviso `access-unconfigured`; `scripts/smoke-image.py` estendido (`/entrar`, redirecionamento de `/app`, `/api/access/me`, `com-banco`/`sem-banco`).
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/t012-c -q -k us1` → 3/3 verdes (C1, C2, C3); trava 004 íntegra (5/5 casos; 2 arquivos); 001 (3/5), 002 (4/5), 003 (5/5) íntegras.
Testes executados: `pytest backend/tests --basetemp=.test-tmp/t020-b` com `TEST_DATABASE_URL` → 196 passam, 2 falham (C4 e C5, esperados nas fases 4 e 5); sem `TEST_DATABASE_URL` (`t020-c`) → 170 passam, 26 ignorados com motivo explícito, 2 falham. Novos: `test_access_passwords`, `test_access_usernames`, `test_access_routes`, `test_access_pages`, `test_access_bootstrap` (PostgreSQL). `ruff check` e `ruff format --check` limpos. Smoke local `python scripts/smoke-image.py http://127.0.0.1:8001 sem-banco` aprovado contra um uvicorn sem `DATABASE_URL` (a imagem em si fica para a T037). Iterações: C1 falhou uma vez porque pedia `GET /api/access/accounts` (rota de gestão); adicionada aqui, o resto da gestão segue na fase 4.
Pendências: (1) o 422 padrão do FastAPI devolveria a entrada (inclusive senhas) no campo `input`; `/api/access/*` agora responde `422 {"error":"invalid-request"}`, ajuste documentado em `contracts/access-api.md`. (2) Códigos novos `invalid-name` (nome fora de 2–120 caracteres, evita erro 500 do CHECK do banco) e `password-too-long` (acima de 128); também documentados. (3) O teste do bootstrap com banco inalcançável espera os 10 s do `pool.open`; aceito. (4) O gate de 002 continua sem pendências (`access-unconfigured` é só aviso) e o teste `test_cli_prints_warning_codes_and_exits_zero` (não travado) foi atualizado para a nova saída.

## Phase 3 - US1 (P1): telas de entrada, troca de senha e área interna

### Goal

Interface responsiva e acessível da entrada, da troca obrigatória e da área inicial, conforme as maquetes aprovadas (T002).

### Contrato da fase

Sem contrato travado de interface (limite do adaptador, ver plano). Não podem quebrar `frontend/tests/contracts/001-…` nem `003-…` (inclui "Acesso da equipe" como `button` só no rodapé).

### Implementation

- [X] T021 [US1] Criar `frontend/src/features/access/` base: `types.ts`, `api.ts` (`fetch` com `credentials: 'same-origin'`, `Origin` automático do navegador, 401 → entrada com retorno), `returnPath.ts` (espelho do Python, comentário de sincronia), `useSession.ts` (consulta `me`, reconsulta em `pageshow` persistido e foco, limpa estado ao sair), `labels.ts` (perfis e tipos de evento em português). Nenhum dado interno em `localStorage`/`sessionStorage`. (FR-018, FR-019, FR-020)
- [X] T022 [US1] Criar `frontend/src/styles/access.css` e as telas `LoginPage.tsx` (estados B1–B3 da maquete, `autocomplete`, mostrar/ocultar senha, foco no erro, `role="alert"`), `PasswordPage.tsx` (quatro erros em linha; modo obrigatório sem menu), `AppShell.tsx` (nome, perfil e **Sair** em toda tela interna; links de gestor só para gestor) e `HomePage.tsx`; roteamento por caminho em `frontend/src/main.tsx` (`/entrar`, `/app`, `/app/senha`, `/app/equipe`, `/app/acessos`), com `document.title` e sem tocar a rota da landing e de `/privacidade`. Seguir [mockups.md](mockups.md) e `tokens.css`. (FR-003, FR-008, FR-009, FR-018, FR-021, FR-027)
- [X] T023 [US1] `frontend/src/features/landing/TeamAccessNotice.tsx`: o botão "Acesso da equipe" do rodapé navega para `/entrar`; remover o aviso e o "Fechar aviso"; manter `button`, o nome e o ponto único no rodapé (003-C02). Atualizar `frontend/tests/unit/team-access-notice.test.tsx` e os trechos de `e2e/landing.spec.ts` e `e2e/conversion.spec.ts` que esperavam o aviso. (FR-003, FR-028)
- [X] T024 [US1] Infra do E2E de acesso: `frontend/playwright.access.config.ts` (porta 8767; resultados em `../.sdd/specs/004-acesso-equipe/e2e-results.json`; `DATABASE_URL` de teste; `ACCESS_COOKIE_SECURE=false`; `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:8767`), `scripts/dev/seed-access-e2e.py` (contas fictícias; **recusa** `DATABASE_URL` cujo host não seja local), script `test:e2e:access` em `frontend/package.json`, `global-setup` que migra e semeia um banco limpo.

### Tests

- [X] T025 [P] [US1] Vitest: `returnPath` (mesmos casos do Python), `api.ts` (401 → `/entrar?retorno=…`), `LoginPage` (enviando, erro genérico único, indisponível, mostrar/ocultar), `PasswordPage` (quatro erros, modo obrigatório sem outros links), `AppShell` (Sair presente em todas as telas, links de gestor só para gestor), `TeamAccessNotice` (navega, é `button`).
- [X] T026 [US1] E2E `frontend/tests/e2e/access/session.spec.ts` em 390/768/1440: entrar, trocar a senha obrigatória, ver `HomePage`; Sair + "voltar" sem conteúdo; troca de conta no mesmo aparelho sem vazamento; `/app` sem sessão volta com retorno; texto a 200% e teclado; erro único; estado "indisponível" contra um segundo servidor iniciado sem `DATABASE_URL`. Revisar capturas contra as maquetes. (FR-003, FR-018, FR-019, FR-020, FR-021, FR-027)

### Critério de Conclusão

`npm.cmd --prefix frontend run typecheck`, `lint`, `test` e `build` verdes; contratos 001 e 003 íntegros e verdes; `npm.cmd run test:e2e` (landing, com o aviso removido) e `npm.cmd run test:e2e:access` verdes nas três larguras; capturas conferidas contra as maquetes aprovadas e sem rolagem horizontal; `pytest … -k us1` segue 3/3.

### Registro da Fase

Status: Concluída em 2026-12-06.
Feito: `frontend/src/features/access/` (`types`, `api`, `returnPath` espelho do Python, `navigation`, `labels`, `routes`, `useSession` com reconsulta em `pageshow` persistido e na volta da aba, `AccessChrome`, `LoginPage`, `PasswordPage`, `AppShell`, `HomePage`, `AccessApp`); `styles/access.css`; roteamento por caminho em `main.tsx` (`/entrar`, `/app/**`) sem tocar a landing nem `/privacidade`; `TeamAccessNotice` agora é só um `button` que navega para `/entrar` (aviso, "Fechar aviso" e o CSS `.team-notice` removidos); infraestrutura do E2E de acesso (`playwright.access.config.ts` nas portas 8767 e 8768, `scripts/dev/seed-access-e2e.py` que recusa host não local, script `test:e2e:access`, `tests/e2e/access/{support,session.spec}.ts`). Edge cases do Analyze M1 tratados: cookies bloqueados (login 200, `me` 401, mensagem própria) e falha de rede (mensagem própria, formulário e senha preservados). Maquetes B, C e D conferidas por captura em 390/768/1440 (`.sdd/specs/004-acesso-equipe/screenshots/`).
Contrato: sem contrato travado de interface; contratos 001 e 003 verdes e íntegros (`npm.cmd --prefix frontend test`: 14 arquivos, 91 testes, inclui `tests/contracts/001` e `003`; `run test:contract` 3/3); travas 001 (3/5), 002 (4/5), 003 (5/5), 004 (5/5) íntegras; `pytest … -k us1` segue 3/3.
Testes executados: `npm.cmd --prefix frontend run typecheck`, `run lint` (0 avisos) e `run build` verdes; `npm.cmd --prefix frontend test` → 91 passam (3 execuções seguidas, sem instabilidade), com 8 arquivos novos/atualizados de acesso (`access-api`, `access-return-path`, `access-login-page`, `access-password-page`, `access-app`, `team-access-notice`); `npm.cmd run test:e2e` (landing, com o aviso removido) → 51 passam; `npm.cmd run test:e2e:access` → 24 passam (8 cenários × 390/768/1440, PostgreSQL local real, contas fictícias). Iterações: o E2E de acesso falhou 3 testes (regex do retorno, link duplicado "Voltar ao site", CSP bloqueando `addStyleTag` no zoom) e depois 1 (seletor do botão alternado); um teste de senha pegou um defeito real (`handleUnauthenticated` tratava como sessão vencida o 401 `invalid-credentials` da senha atual errada; agora só o código `unauthenticated` redireciona); a captura a 200% mostrou o botão "Ocultar senha" sobre o texto digitado, corrigido pondo o botão no fluxo do campo (flex).
Pendências: (1) Desvios pequenos das maquetes aprovadas: o perfil aparece como "Gestor(a)", "Enfermeiro(a)" e "Cuidador(a)" (a maquete misturava "Enfermeira" e "Enfermeiro"); o ☰ do cabeçalho de 390 px não existe: o menu do cabeçalho só aparece a partir de 768 px e os atalhos de gestor ficam no corpo da página inicial (previstos nas fases 4 e 5). (2) O E2E padrão e o de acesso regravam evidências rastreadas (`.sdd/specs/001…/e2e-results.json` e capturas de 001 e 003); restaurei 001 e 003 com `git checkout` para não alterar evidência antiga. (3) Os atalhos e links de gestor, e seus testes ("só para gestor"), entram com as telas das fases 4 e 5.

## Phase 4 - US2 (P2): gestão da equipe

### Goal

O gestor cria, desativa, reativa, redefine senha, desbloqueia e troca o perfil das contas, com efeito na próxima ação.

### Contrato da fase

Deixar verde: `test_us2_fr012_fr014_fr015_fr016_efeito_imediato_e_autorizacao_no_servidor` (C4).
Comando: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/<novo> -q -k "us2"` → 1 verde.

### Implementation

- [X] T027 [US2] `service.py` e `routes.py`: `list_accounts`, `create_account`, `reset_password`, `set_active`, `set_role`, `unlock` conforme [logic/login-and-session.md](logic/login-and-session.md) §5 e [contracts/access-api.md](contracts/access-api.md): `cannot-change-own-role` antes de tudo, `last-manager` vindo do store, `404 not-found` depois de autorizar, senha temporária nunca devolvida nem registrada. → contrato: C4. (FR-007, FR-010, FR-011, FR-012, FR-013, FR-014, FR-015, FR-016)
- [X] T028 [US2] `frontend/src/features/access/AccountsPage.tsx` (cartões em 390 px e tabela em 1440 px, menu de ações, painéis de nova conta/redefinição/perfil, confirmação de desativar/reativar, mensagens de erro do servidor, sem ação de perfil no próprio gestor) conforme maquete E. (FR-007, FR-013, FR-014, FR-027)

### Tests

- [X] T029 [P] [US2] `backend/tests/test_access_manage.py` (fake): nome duplicado ignorando caixa, perfil inválido, 404, 422, desativar derruba sessões em outro cliente, reativar exige troca, `unlock` libera de imediato, gestor sem troca pendente.
- [X] T030 [P] [US2] Vitest de `AccountsPage` (estados vazio, erro e carregando; ações por estado da conta) e E2E `frontend/tests/e2e/access/manage.spec.ts`: gestor cria enfermeira, ela entra em outro contexto, gestor desativa e a sessão dela cai, redefine, reativa, desbloqueia; layouts 390 e 1440.

### Critério de Conclusão

`pytest … -k us2` → **1/1 verde** (C4) e contrato íntegro; suíte completa e E2E de acesso verdes; telas conferidas contra a maquete E.

### Registro da Fase

Status: Concluída em 2026-12-06.
Feito: rotas de gestão em `routes.py` (`POST /accounts`, `/accounts/{id}/password|deactivate|activate|unlock|role`, além do `GET /accounts` já da Fase 2) sobre o `AccessService` já escrito; `AccountsPage.tsx` (cartões abaixo de 1000 px e tabela acima, escolhidos por `useMediaQuery` para manter uma só estrutura no DOM; menu "Ações" por estado da conta; painéis de nova conta, redefinição, perfil e confirmação de desativar/reativar; erros do servidor em alerta com foco; seu próprio perfil sem "Alterar perfil"; último gestor ativo sem "Desativar"); rota `/app/equipe` (só gestor, os outros perfis veem "Página não encontrada") e link "Equipe" no cabeçalho a partir de 768 px, mais o atalho "Gestão da equipe" na página inicial só para gestor.
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/t027-a -q` → 5/5 verdes (C4 verde nesta fase; C5 também, porque C4 usa `GET /audit` para provar a recusa de perfil sem gestão, então a rota de registro já foi entregue aqui); `-k us2` → 1 verde; trava 004 íntegra (5/5 casos; 2 arquivos); 001 (3/5), 002 (4/5), 003 (5/5) íntegras.
Testes executados: `pytest backend/tests --basetemp=.test-tmp/t030-a` com `TEST_DATABASE_URL` → 231 passam, 0 falham, 0 ignorados; `test_access_manage.py` 33 casos (duplicado sem caixa, perfil/nome/usuário/senha inválidos, 404 e UUID inválido, 401 antes de 404 e 403, derrubada de sessão em outro cliente, reativação com troca, redefinição, desbloqueio imediato, gestor com troca pendente, `cannot-change-own-role` antes de tudo, último gestor, origem). Frontend: `npm.cmd --prefix frontend run typecheck`, `run lint` (0 avisos) e `run build` verdes; `npm.cmd --prefix frontend test` → 106 passam (15 arquivos, `access-accounts-page.test.tsx` com 14 casos e o menu de gestor em `access-app.test.tsx`); `npm.cmd run test:e2e:access` → 30 passam (sessão e gestão × 390/768/1440): gestor cria Duda, ela entra em outro contexto e troca a senha, perfil sem gestão não vê a tela nem a API, desativar derruba a sessão, reativar/redefinir exige nova troca, cinco falhas bloqueiam e o gestor desbloqueia, alterar perfil vale na próxima ação. Iterações: o E2E de gestão pediu 4 ajustes de seletor (rótulo "Perfil" ambíguo com o título do painel, texto "Desativada" repetido, atalho de gestor); a captura mostrou o texto do nome da conta menor que as outras colunas e o selo "Troca de senha pendente" colado, ajustados no CSS; a falha do desbloqueio com 404 agora mostra alerta próprio e recarrega a lista.
Pendências: (1) `GET /audit` e `service.list_audit` entraram aqui (necessários ao C4); a tela, os testes e a conferência da Fase 5 seguem pendentes (T032 a T034). (2) A tela usa o perfil "(a)" como na Fase 3.

## Phase 5 - US3 (P3): registro de acessos

### Goal

O gestor consulta, só para leitura, quem entrou e quem administrou contas.

### Contrato da fase

Deixar verde: `test_us3_fr022_fr023_constitution_registro_de_acessos_sem_segredos` (C5).
Comando: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/<novo> -q` → **5/5 verdes**.

### Implementation

- [X] T031 [US3] `service.list_audit` e `GET /api/access/audit` (filtros, `before`/`next`, limite 1–200, ator/alvo como nomes de usuário, sem `detail` sensível). → contrato: C5. (FR-022, FR-023, Constitution I)
- [X] T032 [US3] `frontend/src/features/access/AuditPage.tsx` (filtros, lista, "Carregar mais", estado vazio, só leitura) conforme maquete F. (FR-023, FR-027)

### Tests

- [X] T033 [P] [US3] `backend/tests/test_access_audit.py`: filtros por período e usuário, paginação até esgotar, `limit` fora da faixa, perfil sem gestão recusado, nenhum evento para usuário inexistente, tentativa de `UPDATE`/`DELETE` direto rejeitada pelo gatilho (PostgreSQL).
- [X] T034 [P] [US3] Vitest de `AuditPage` e E2E `frontend/tests/e2e/access/audit.spec.ts` (390 e 1440): gerar eventos, filtrar, carregar mais; conferir que a tela não exibe senha nem texto digitado.

### Critério de Conclusão

`pytest backend/tests/contracts/test_004_acesso_equipe.py` → **5/5 verdes**; `check-contract-tests.ps1 -Slug 004-acesso-equipe` íntegro; nenhuma senha, hash ou token em respostas, logs de teste ou capturas.

### Registro da Fase

Status: Concluída em 2026-12-06.
Feito: `service.list_audit` e `GET /api/access/audit` (filtros `username`/`since`/`until`, cursor `before` e `next`, `limit` de 1 a 200, datas sem fuso lidas como UTC, ator e alvo como nomes de usuário, `detail` só com as chaves `reason`, `from`, `to` e `role` e valores curtos), entregues já na Fase 4 porque o C4 os usa; `AuditPage.tsx` (filtros Usuário, De e Até, lista em cartões abaixo de 768 px e tabela acima, "Carregar mais", estado vazio, erro com tentar de novo, só leitura, "quem → conta" como na maquete F); rota `/app/acessos` (só gestor) e link "Acessos" no cabeçalho.
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/t027-a -q` → 5/5 verdes (C5 `test_us3_fr022_fr023_constitution_registro_de_acessos_sem_segredos` incluído); trava 004 íntegra (5/5 casos; 2 arquivos); 001 (3/5), 002 (4/5), 003 (5/5) íntegras. Nenhuma senha, hash ou token em respostas, capturas ou na tela (testes abaixo).
Testes executados: `pytest backend/tests --basetemp=.test-tmp/t034-a` com `TEST_DATABASE_URL` → 252 passam; `test_access_audit.py` 21 casos (paginação até esgotar sem repetir, `next` só com página cheia, filtro por usuário sem diferenciar caixa, período inclusivo e sem fuso, 8 parâmetros fora da faixa em 422 sem eco, só gestor, usuário inexistente sem evento, `detail` filtrado, sem segredos, e em PostgreSQL o gatilho recusa `UPDATE` e `DELETE` e o `CHECK` recusa tipo desconhecido). Frontend: `typecheck`, `lint` (0 avisos) e `build` verdes; `npm.cmd --prefix frontend test` → 113 passam (16 arquivos; `access-audit-page.test.tsx` com 7 casos); `npm.cmd run test:e2e:access` → 36 passam (sessão, gestão e registro × 390/768/1440): gera eventos (falhas, texto digitado que NÃO pode ser gravado, entradas, saída), confere que a tela e o HTML não contêm senha, hash nem o texto digitado, filtra por usuário e período, vê o estado vazio, e carrega mais com 60 eventos. Capturas `acessos-*` conferidas contra a maquete F (altura dos campos de filtro ajustada). Iterações: 4 ajustes de seletor no E2E (rótulo "De" casava com o nome da instituição, espera da entrada antes de navegar) e uma contagem errada de eventos no teste de paginação.
Pendências: nenhuma bloqueante. A retenção do registro continua indefinida (R-009): o gatilho impede apagar e não há rotina de expurgo.

## Phase 6 - US4 (P2): imagem, CI e passos de nuvem preparados

### Goal

Deixar a imagem, o CI e os scripts de nuvem prontos para o acesso, **sem executar nada na nuvem**, e impedir por código que a produção com banco suba sem a instância mínima (ADR-007).

### Contrato da fase

Sem contrato próprio. Contratos 001–004 íntegros; a imagem passa no smoke.

### Implementation

- [X] T035 [US4] `.github/workflows/ci.yml`: serviço PostgreSQL 17 no job, `TEST_DATABASE_URL`, migração do banco de teste, passos de conformidade e de `test:e2e:access`, `check-contract-tests` para 004 e para 003 se faltar; **sem alterar** a publicação nem as permissões do pipeline. Só validar o YAML localmente; o CI remoto só roda quando o usuário autorizar o push. (FR-026)
- [X] T036 [US4] `scripts/deploy/provision.ps1` e `scripts/deploy/release.sh`: novo passo `sql` (Cloud SQL, **edição Enterprise explícita**, versão e região como parâmetros, `-DryRun` obrigatório por padrão), flags `--add-cloudsql-instances` e segredo `DATABASE_URL`, e **recusa** de publicar com `DATABASE_URL` e `--min-instances=0` (ADR-007). Teste com `-DryRun`; nada é executado. Verificar preço e disponibilidade atuais antes de escrever a estimativa no `quickstart.md` §5. (FR-026, R-004)
- [X] T037 [US4] Verificar a imagem: `docker build`, `scripts/smoke-image.py` sem banco (`/entrar` 200 `noindex`, `/api/access/me` 503, landing intacta) e com o PostgreSQL local (`/api/access/me` 401, login fictício 200); usuário não root, sem `uv`/Node; registrar o ID da imagem. (FR-025, FR-026)

### Tests

- [X] T038 [US4] Teste de que o script de publicação recusa mínimo 0 com banco, e de que o gate de 002 continua limpo (`python -m app.release_gate` na imagem) com `access-unconfigured` só como aviso.

### Critério de Conclusão

CI validado como YAML e executável localmente por partes; scripts em `-DryRun` com saída conferida; imagem construída e smoke aprovado com e sem banco; nenhuma chamada de nuvem foi feita (conferir histórico de comandos).

### Registro da Fase

Status: Concluída em 2026-12-06. Nenhuma chamada à nuvem foi feita (nem leitura): nenhum `gcloud` real, `gh` ou push.
Feito: `.github/workflows/ci.yml` com serviço PostgreSQL 17 (mesmo digest do compose), `TEST_DATABASE_URL` e `E2E_DATABASE_URL`, migração do banco de teste, travas 003 e 004, `-rs` no pytest, ruff também em `scripts/dev`, `test:e2e:access` e smoke da imagem sem e com banco; permissões, publicação e deploy intactos (conferido por leitura do YAML). `scripts/deploy/provision.ps1` com a etapa `sql` (instância Cloud SQL **Enterprise** explícita, `POSTGRES_12` a `18` e região por parâmetro, backup diário com 14 cópias e recuperação pontual, proteção contra exclusão, papéis `cloudsql.client` e `cloudsql.viewer`), sempre em dry-run sem `-Execute`, sem consulta à nuvem no dry-run, e com os passos manuais (usuário, segredo, migração, publicação) impressos. `scripts/deploy/release.sh` com `CLOUDSQL_INSTANCE`, `DATABASE_URL_SECRET`, `ACCESS_ALLOWED_ORIGINS` e `MIN_INSTANCES`: valida tudo antes de qualquer `gcloud`, **recusa banco com mínimo 0** (`min-instances-with-database`), acrescenta `--add-cloudsql-instances`, `--set-secrets` e `--min-instances` aos dois `gcloud run deploy` e usa o delimitador `^@^` para as origens. Sem banco, o script é o mesmo de antes.
Contrato: sem contrato próprio; travas íntegras por `node scripts/check-contract-tests.cjs` (001 3/5, 002 4/5, 003 5/5, 004 5/5) e contratos 004 5/5 verdes.
Testes executados: YAML do CI e do compose validados com PyYAML isolado (`uv run --no-project --with pyyaml`); `ruff check` e `ruff format --check backend scripts/deploy scripts/dev` limpos; `bash -n scripts/deploy/release.sh` ok; `provision.ps1 -Step sql` (padrão), `-DryRun -SqlVersion POSTGRES_16`, e recusa de `ENTERPRISE_PLUS` e `POSTGRES_9` conferidos; `test_release_script.py` 17 casos com `gcloud` e `docker` falsos (recusa mínimo 0/ausente/inválido, instância, segredo e origens inválidos ou ausentes, segredo sem instância, nenhuma chamada registrada; configuração válida chega ao gcloud; sem banco o caminho antigo; gate da imagem continua antes de qualquer deploy). Imagem: `docker build` → `neonurhome:004-final`, ID `sha256:a883e5cbb0a155397485f44d23eeaf665b2ff7d0cdc767fb4b61f9845b88ac8c`, usuário `10001` (`appuser`), sem `uv`, Node, npm nem pytest; `scripts/smoke-image.py http://127.0.0.1:18881 sem-banco` e `com-banco` aprovados (esta com o PostgreSQL local por `host.docker.internal`); login fictício `gestor.e2e` → 200 com cookie `__session` `HttpOnly; SameSite=lax; Path=/` (sem `Secure` porque o teste é http), `me` 200, origem alheia 403, logout 204 e `me` 401; logs do contêiner sem URL, senha nem hash (0 ocorrências). Gate na imagem: `python -m app.release_gate` com o conteúdo da prévia segue `blocked: content-not-approved`, como antes (o `access-unconfigured` é só aviso e aparece apenas quando o resto está aprovado, caso coberto por `test_release_gate.py::test_cli_prints_warning_codes_and_exits_zero` e pelo contrato 002).
Pendências: (1) O CI remoto só roda quando o usuário autorizar o push; localmente foram executadas as partes equivalentes (pytest com PostgreSQL, E2E, imagem), mas o YAML novo nunca rodou no GitHub. (2) O `release.yml` não repassa as novas variáveis (de propósito: mexer nele é passo operacional). (3) Preço do Cloud SQL **não** verificado em fonte oficial (ver quickstart §5.1). (4) `ruff` do CI agora cobre `scripts/dev`; `scripts/smoke-image.py` continua fora do escopo do CI.

## Phase 7 - Polish e evidências

### Goal

Fechar documentação, evidências honestas e o checklist de release técnico.

### Contrato da fase

Todos os contratos verdes e travas íntegras: 004 (5/5), 001, 002, 003.

### Implementation

- [X] T039 Atualizar `README.md`, `CLAUDE.md`, `AGENTS.md`, `PRODUCT.md`, `.docs/arquitetura/arquitetura-referencia.md` e `.planning/backlog.md` (comandos novos, módulo `access`, banco local, cookie `__session`, passo posterior), preservando o histórico.
- [X] T040 Escrever `.sdd/specs/004-acesso-equipe/evidence.md` separando **o que foi comprovado** (contratos, conformidade em PostgreSQL local, E2E, imagem) do **que não foi** (Cloud SQL, domínio do Hosting e cookie `__session` pelo proxy, login real em nuvem, backup/restauração, custo, aceite). Incluir a decisão pendente de retenção (R-009) e o risco R-001.
- [X] T041 Revisão final de segurança do diff (`/security-review`): segredos, logs, cabeçalhos, tempo de resposta, SQL parametrizado, `Origin`, cache. Corrigir achados antes de convergir.

### Tests

- [X] T042 Rodar todos os comandos do Checklist de Release e anexar as saídas resumidas ao `evidence.md`.

### Critério de Conclusão

Checklist de Release inteiro marcado, evidência honesta publicada no `evidence.md`, backlog e status coerentes; pronto para `sdd-converge`. Cloud SQL, mínimo 1 instância e domínio permanecem como passo operacional pendente de autorização.

### Registro da Fase

Status: Concluída em 2026-12-06.
Feito: documentação atualizada: `README.md` (visão geral, seção "Acesso da equipe", verificações), `CLAUDE.md` (comandos de banco, E2E de acesso, item 6 da arquitetura, travas 003 e 004), `AGENTS.md`, `PRODUCT.md`, `.docs/arquitetura/arquitetura-referencia.md` (na Fase 0), `.planning/backlog.md` e notas posteriores em `.sdd/specs/001-landing-institucional/spec.md` e `003-landing-seo-conversao/spec.md` (L3 do Analyze: o aviso antigo foi substituído; contratos intactos). `evidence.md` escrito separando comprovado, não comprovado, desvios e decisões em aberto, com o SC-003 e o SC-004 declarados **não medidos com pessoas** (M2 do Analyze). Revisão de segurança (T041) feita sobre o diff: nenhuma vulnerabilidade de alta confiança, nada a corrigir. Checklist de release executado (T042).
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/t042-c -q` → 5/5 verdes; `node scripts/check-contract-tests.cjs` para 001 (3/5), 002 (4/5), 003 (5/5) e 004 (5/5): todas íntegras.
Testes executados: pytest com `TEST_DATABASE_URL` → 269 passam; sem ela → 238 passam e 31 ignorados com motivo; `ruff check` e `ruff format --check backend scripts/deploy scripts/dev` limpos; `typecheck`, `lint` e `build` do frontend verdes; Vitest 113 (16 arquivos); `test:e2e` 51 passam; `test:e2e:access` 36 passam; imagem `neonurhome:004-final` com smoke aprovado sem e com banco. Varredura de segredos: nenhum hash real no repositório (o único padrão `scrypt$…` é um valor inválido de teste), `.env` ignorado pelo git, senhas de teste são fictícias.
Pendências: as de §3 e §5 do `evidence.md` (nuvem, CI remoto, preço, retenção do registro, senha mínima, cronometragem humana). As evidências de 001 e 003 regravadas pelo E2E padrão foram restauradas com `git checkout`.

## Checklist de Release

- [X] Fase 0 concluída: ADR-010 e emendas aceitas, constitution 1.1.0, maquetes aprovadas.
- [X] Fase 1 concluída: migrações e `PostgresAccessStore` aprovados na conformidade com PostgreSQL real.
- [X] Fase 2 concluída: C1, C2 e C3 verdes; unitários de servidor verdes.
- [X] Fase 3 concluída: telas conferidas contra as maquetes em 390/768/1440; E2E de acesso verde.
- [X] Fase 4 concluída: C4 verde; gestão conferida na interface.
- [X] Fase 5 concluída: C5 verde (5/5) e registro conferido.
- [X] Fase 6 concluída: CI, scripts `-DryRun` e imagem verificados.
- [X] Fase 7 concluída: documentação e `evidence.md` honestos.
- [X] Todos os testes de contrato verdes e `check-contract-tests.ps1` íntegro para 001, 002, 003 e 004.
- [X] `npm.cmd --prefix frontend run typecheck`, `lint`, `test` e `build` verdes; `ruff check` e `ruff format --check` limpos; `pytest backend/tests` verde (com e sem `TEST_DATABASE_URL`, relatando qual rodou).
- [X] Nenhum segredo, senha ou hash em código, logs, capturas e `evidence.md`.
- [X] Nenhum recurso de nuvem criado, nada publicado, nenhuma conta real cadastrada.

## Ajustes posteriores à implementação (06/12/2026, pedidos do usuário)

- Ícone de olho para mostrar a senha em todos os campos de senha e senha atual já preenchida na troca obrigatória (só em memória). Arquivos: `frontend/src/features/access/{PasswordInput,handoff}.ts(x)`, `LoginPage.tsx`, `PasswordPage.tsx`, `AccessApp.tsx`, `main.tsx`.
- Equipe (filtro de Estado e paginação) e registro de acessos (paginação por cursor) com 10, 30 ou 50 por página: `Pager.tsx`, `AccountsPage.tsx`, `AuditPage.tsx`. Substitui o "Carregar mais" da maquete F.
- Verificado: Vitest, lint e typecheck; E2E de acesso (39 casos). Detalhes em `evidence.md` §4.1.

