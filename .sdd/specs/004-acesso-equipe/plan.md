# Implementation Plan: Acesso da equipe por usuário e senha com cadastro prévio

## Summary

A aplicação ganha a porta de entrada do sistema interno, **dentro do mesmo serviço FastAPI e da mesma imagem**, sem Firebase Authentication nem Google (decisão do usuário em 06/12/2026):

1. **Autenticação própria.** Contas, hash de senha (`scrypt` da biblioteca padrão), bloqueio por tentativas, sessões opacas e registro de acessos ficam no **PostgreSQL**, atrás de um `Protocol` pequeno (`AccessStore`). O cookie da sessão se chama `__session` (o Firebase Hosting descarta os outros, ADR-009).
2. **P1 — entrar e sair.** `/entrar` e `/app/**` (React), `POST /api/access/login|logout|password`, `GET /api/access/me`, troca de senha obrigatória, expiração por inatividade (30 min) e por plantão (12 h), bloqueio (5 falhas/15 min), resposta genérica indistinguível.
3. **P2 — gestão da equipe.** Criar, desativar, reativar, redefinir senha, desbloquear e trocar perfil, com efeito na próxima ação e regra do último gestor.
4. **P3 — registro de acessos** do gestor, só de anexar, sem segredos.
5. **Infraestrutura preparada, não ativada.** Dependência de banco, migrações, imagem, CI com PostgreSQL de teste e passos de Cloud SQL/mínimo 1 instância descritos com `-DryRun`. **Nada é provisionado, publicado ou alterado na nuvem** (decisão do usuário). Sem `DATABASE_URL`, a landing funciona como hoje e `/entrar` informa "acesso ainda não disponível".

## Technical Context

- **Linguagens/versões:** Python 3.14 (FastAPI 0.165.1, Pydantic 2.14), TypeScript 7.0.2, React 19.3.1, Vite 8.4.1, Node 22.
- **Dependências novas:** `psycopg[binary,pool]` (runtime, fixado nos dois locks com hashes). Hash de senha sem dependência (`hashlib.scrypt`). Frontend: **nenhuma**.
- **Storage:** PostgreSQL externo (ADR-001). Local e CI: contêiner PostgreSQL 17 fixado por digest, dados fictícios. Nuvem: Cloud SQL (passo posterior; **NEEDS CLARIFICATION** de versão, região, edição e custo, R-004).
- **Testes:** pytest 9.2 (5 contratos travados com fake em memória, conformidade fake×PostgreSQL, unitários), Vitest 5.1 + Testing Library, Playwright 1.65 em 390/768/1440 com PostgreSQL real e contas fictícias.
- **Plataforma:** imagem única no Cloud Run atrás do Firebase Hosting (ADR-009). Cookie `__session`, `no-store` em tudo que é interno.
- **Performance:** login ≈ 330 ms de CPU em thread (scrypt); demais chamadas = 1 consulta (sessão+conta) e, no máximo a cada 60 s, 1 gravação (`touch`). Pool de 1–4 conexões.
- **Constraints:** contratos travados da 001 (3), 002 (4) e 003 (5) intocáveis; `/healthz` exatamente `{"status":"ok"}`; CSP inalterada (sem `unsafe-inline`; o formulário usa `fetch`, `form-action 'none'` permanece); teto de R$ 150/mês sem contratar nada agora; Python ⇄ TypeScript em sincronia (usuário e retorno seguro).
- **Escala:** 8 usuários iniciais (2 gestores, 2 enfermeiros, 4 cuidadores).
- **NEEDS CLARIFICATION (bloqueiam publicação real, não a execução):** retenção do registro de acessos (R-009); versão/região/edição/custo do Cloud SQL (R-004); validação do cookie `__session` pelo domínio do Hosting (só no passo posterior, R-002).

## Decisões Invariantes

1. **Autenticação própria, sem fornecedor de identidade.** Não importar SDK Firebase/Google no backend nem no frontend. Identidade interna = UUID (`access_accounts.id`); autoria futura referencia esse UUID.
2. **A autoridade é o servidor.** Cada rota protegida resolve a sessão e a conta no banco a cada requisição; o frontend só reflete (Constitution I). Ordem de recusa fixa: 401 → `password-change-required` → `forbidden`.
3. **`AccessStore` é congelado** pelo fake travado. O `PostgresAccessStore` implementa o mesmo contrato e passa na mesma suíte de conformidade. Mudar a assinatura exige reabrir o plano.
4. **Resposta de falha única** (`401 invalid-credentials`, sem `Set-Cookie`) e **um scrypt em toda tentativa**, inclusive para usuário inexistente.
5. **Token opaco de 256 bits**, só o SHA-256 no banco. Cookie `__session`, `HttpOnly`, `SameSite=Lax`, `Secure` por configuração, de sessão. Expiração decidida no servidor (idle 30 min, absoluta 12 h, `touch` a cada ≥ 60 s).
6. **CSRF por `Origin` em lista de permissão** (`ACCESS_ALLOWED_ORIGINS`), antes de qualquer outra regra. Nunca usar `Host` (o Hosting o reescreve).
7. **Erros por `JSONResponse` direto.** O handler global de `HTTPException` em `main.py` converte tudo que não é 404 em `request-failed` e apagaria os códigos do contrato.
8. **Evento e mudança na mesma transação**; o registro só anexa (gatilho no banco). Nunca gravar senha, hash, token ou texto livre digitado; falhas para usuário inexistente não geram evento.
9. **Último gestor ativo protegido no store**, com `SELECT … FOR UPDATE` em ordem estável, não só na rota.
10. **Migrações por comando próprio**, nunca no startup. Banco inalcançável não derruba o app; esquema desatualizado sim.
11. **Acesso é opcional na partida.** Sem `DATABASE_URL` nem store injetado, `create_app` funciona como hoje (contratos 002 e demais intactos) e `/api/access/*` responde `503 access-unavailable`.
12. **Contratos de outras features são lei.** O rodapé mantém `button` "Acesso da equipe" (003-C02): vira botão que navega para `/entrar`, sem trocar o papel. Não editar testes travados.
13. **Mudança de estrutura visual só com maquete aprovada** (`mockups.md`, gate T002). Sem alterar H1, WhatsApp nem outras seções.
14. **Preparar, não ativar** (decisão do usuário, 06/12/2026): nenhum recurso de nuvem, GitHub remoto, domínio ou conta real é tocado. Contas reais só depois do passo operacional autorizado (quickstart §5).
15. **Prévia por link com contas fictícias** (decisão do usuário): a restrição da ADR-007 passa a valer para dados reais ou internos, não para a existência do login. Exige a emenda da T001.
16. **Senha mínima de 6 caracteres sem outras regras** (decisão do usuário, risco aceito R-001). O limite máximo é 128 caracteres para proteger a CPU.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | **Condicional** | OK, condicionado a T001 e a R-001/R-002 | Autorização no servidor a cada requisição; senha só como scrypt; token só em hash; resposta de falha única com tempo igualado; CSRF por origem; sem segredo em log/registro (contrato C5); `DATABASE_URL` fora do código. Senha de 6 caracteres é risco aceito e registrado. |
| II. Modularidade e fronteiras com fornecedores | OK | OK | `AccessStore` pequeno e travado; serviço sem FastAPI/psycopg; PostgreSQL isolado em `postgres.py`; identidade interna UUID. Sem SDK de fornecedor de identidade. |
| III. Escopo explícito e decisões rastreáveis | **Violação resolvida por emenda** | OK, condicionado a T001 | A decisão contraria ADR-001 §16, a emenda "Landing primeiro e login Google", a ADR-007 (reversões) e a constitution (restrição Firebase/Google). Emenda formal (ADR-010 + constitution 1.1.0) é a **primeira tarefa** e bloqueia as demais. Sem módulos assistenciais, sem Google, sem 2FA. |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos pytest travados e validados contra uma referência descartável; conformidade fake×PostgreSQL real; E2E com PostgreSQL real em 3 larguras. Login real pelo domínio do Hosting e Cloud SQL ficam como **evidência separada** no passo posterior; PostgreSQL local não prova Cloud SQL. |
| V. Integridade, autoria e recuperação | **Aplicável** | OK, condicionado ao passo posterior | Dados duráveis fora do contêiner; evento atômico com a mudança; registro imutável; conta nunca excluída. **Backup e ensaio de restauração do Cloud SQL são pré-requisito para dados reais** (quickstart §5.6); não executados aqui. |
| Restrições: custo, stack, titularidade | OK | OK | Nenhum recurso pago contratado. Mínimo 1 instância e Cloud SQL (edição Enterprise explícita) serão levados ao usuário com custo antes de existir (R-004). Stack aceita. |

## Project Structure

Estrutura real (`+` novo, `~` alterado, `=` travado/inalterado, `✔` já criado no planejamento):

```text
NeoNurHome/
├── docker-compose.dev.yml            + PostgreSQL 17 local (porta 55432), volumes descartáveis
├── .env.example                      ~ DATABASE_URL, ACCESS_* (sem segredos)
├── Dockerfile                        ~ (só se necessário para o wheel do psycopg)
├── backend/
│   ├── pyproject.toml, requirements*.lock   ~ psycopg[binary,pool] com hashes
│   ├── app/
│   │   ├── main.py                   ~ ✔ parâmetro `access`; falta: store/serviço/pool no lifespan, router, páginas, noindex
│   │   ├── seo.py                    ~ páginas "login" e "app": sem canônico/OG/JSON-LD, com noindex
│   │   ├── release_gate.py           ~ aviso `access-unconfigured` (não bloqueia)
│   │   ├── db/
│   │   │   ├── __init__.py, migrate.py                 +
│   │   │   └── migrations/0001_access.sql              +
│   │   └── access/
│   │       ├── __init__.py           ✔ AccessSettings; falta `from_env`
│   │       ├── models.py, passwords.py, usernames.py   ✔ prontos
│   │       ├── store.py              ✔ Protocol CONGELADO
│   │       ├── service.py            ✔ stub → implementar
│   │       ├── routes.py             + rotas /api/access/*, cookie, origem, erros JSON
│   │       ├── pages.py              + /entrar e /app/**: sessão, redirecionamento, retorno seguro
│   │       ├── returnpath.py         + regra do `retorno`
│   │       ├── postgres.py           + PostgresAccessStore
│   │       └── bootstrap.py          + CLI create-manager / reset-password
│   └── tests/
│       ├── contracts/test_004_acesso_equipe.py, access_fakes_004.py   = ✔ TRAVADOS (5)
│       ├── contracts/test_002_deploy_landing.py                        = travado (002)
│       ├── test_access_passwords.py, test_access_usernames.py          +
│       ├── test_access_routes.py, test_access_pages.py                 +
│       ├── test_access_settings.py, test_access_bootstrap.py           +
│       ├── test_db_migrate.py                                          + (PostgreSQL)
│       └── test_access_store_conformance.py                            + (fake e PostgreSQL)
├── frontend/
│   ├── package.json                  ~ script test:e2e:access
│   ├── playwright.access.config.ts   + porta 8767, resultados em .sdd/specs/004-…/e2e-results.json
│   ├── src/
│   │   ├── main.tsx                  ~ rotas /entrar e /app/**
│   │   ├── styles/access.css         +
│   │   └── features/
│   │       ├── landing/TeamAccessNotice.tsx   ~ botão que navega (mantém role e nome)
│   │       └── access/                        + api.ts, types.ts, returnPath.ts, useSession.ts,
│   │                                            LoginPage, PasswordPage, AppShell, HomePage,
│   │                                            AccountsPage, AuditPage, labels.ts
│   └── tests/
│       ├── contracts/…001…, …003…        = travados
│       ├── unit/team-access-notice.test.tsx   ~ ; unit/access-*.test.ts(x)  +
│       └── e2e/landing.spec.ts, conversion.spec.ts   ~ (aviso removido) ; e2e/access/*.spec.ts  +
├── scripts/
│   ├── dev/seed-access-e2e.py        + contas fictícias; recusa host que não seja local
│   ├── smoke-image.py                ~ /entrar e /api/access/me
│   └── deploy/provision.ps1, release.sh   ~ passos de Cloud SQL e min=1, apenas com -DryRun
├── .github/workflows/ci.yml          ~ serviço PostgreSQL, conformidade, E2E de acesso, trava 004
└── .sdd/
    ├── adr/ADR-010-…md               + (T001, via sdd-adr); emendas ADR-001/002/007/009
    ├── (fora de .sdd) .planning/memory/constitution.md ~ 1.1.0 (T001)
    └── specs/004-acesso-equipe/      spec, plan, tasks, research, data-model, contracts/, logic/, mockups, quickstart, handoff, contract-tests.lock
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Autenticação própria em vez de serviço gerenciado | A spec exige usuário sem e-mail, senha temporária do gestor, bloqueio configurável, expiração exata e revogação imediata; o banco já é necessário para perfil e registro | Firebase Auth com e-mail sintético não atende a esses controles sem refazê-los por fora, e adiciona uma peça (decisão do usuário) |
| Executor de migrações próprio | Evita SQLAlchemy+Alembic para 3 tabelas; mantém uma só autoridade de esquema | Alembic arrasta ORM sem necessidade nesta fase |
| Protocol + fake travado + conformidade | Permite contratos sem skip e sem banco, e prova que o Postgres obedece à mesma especificação | Contratos contra PostgreSQL real falhariam para quem não tem Docker e não podem usar skip |
| Regras duplicadas Python/TypeScript (usuário, retorno seguro) | O cliente precisa validar sem round-trip | Só validar no servidor piora a experiência e mantém o servidor como autoridade de qualquer forma |

## Estratégia de Testes

Prioridade: unitário → contrato/conformidade/integração (pytest) → E2E (Playwright) → manual (quickstart §3 e §5).

### Testes de contrato (travados)

- **Arquivos:** `backend/tests/contracts/test_004_acesso_equipe.py` e o helper `backend/tests/contracts/access_fakes_004.py` (`InMemoryAccessStore`, `FakeClock`). Trava: `.sdd/specs/004-acesso-equipe/contract-tests.lock` (5/5, runner `pytest`).
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/<novo> -q`
- **Integridade:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 004-acesso-equipe` (e `-Slug 001-landing-institucional`, `002-deploy-landing`, `003-landing-seo-conversao`).
- **Saída vermelha confirmada em 2026-12-06** (rotas ainda inexistentes): todos falham em `AssertionError: assert 404 == …`, nunca por import, sintaxe ou tipo.
- **Satisfazibilidade provada:** uma implementação de referência descartável, fora do repositório, deixou os 5 contratos **verdes** (e achou um erro de contagem de falhas no próprio contrato, corrigido antes da trava).

| Caso | Origem | Vermelho esperado |
| --- | --- | --- |
| C1 `test_us1_fr001_fr002_fr008_fr018_ciclo_do_primeiro_acesso_ate_sair` | US1/AC1+AC2+AC5+AC6, FR-001/002/008/018, Constitution I (CSRF) | `assert 404 == 401` (sem `/api/access/me`) |
| C2 `test_us1_fr004_fr005_falhas_indistinguiveis_e_bloqueio_temporario` | US1/AC3+AC4, FR-004/005 | `assert 404 == 401` (sem `/api/access/login`) |
| C3 `test_us1_fr017_sessao_expira_por_inatividade_e_por_limite_de_plantao` | US1/AC7, FR-017 | `assert 404 == 200` |
| C4 `test_us2_fr012_fr014_fr015_fr016_efeito_imediato_e_autorizacao_no_servidor` | US2/AC1–AC4, AC7–AC9, FR-007/012/014/015/016 | `assert 404 == 200` |
| C5 `test_us3_fr022_fr023_constitution_registro_de_acessos_sem_segredos` | US3/AC1–AC4, FR-022/023, Constitution I | `assert 404 == 401` |

- **Limite do adaptador:** a trava aceita um runner por vez e até 5 casos; a interface React (US1/AC1, AC8, AC9; FR-003/027) fica nos testes Vitest/E2E não travados e no gate de maquete. Troca de conta em aparelho compartilhado (FR-020) e retorno seguro ficam em unit/E2E.
- **Fora do contrato por orçamento:** bloqueio por origem em `logout`, retorno seguro, páginas, `access-unavailable`, `Secure` do cookie, CLI do primeiro gestor, migrações, concorrência.

### Demais testes (escritos pelo executor)

- **pytest unitário:** scrypt (formato, parâmetros, NFKC, hash inválido → falso, tempo com usuário inexistente chama o verificador), usuários (padrão, caixa, acento, tamanho), `returnpath` (`//x`, `/\x`, `https:`, `javascript:`, `..`, `%2f`, controle), `AccessSettings.from_env` (valores inválidos recusam a partida), cookie (`Secure` por configuração, expiração no 401), cabeçalhos (`no-store`, `noindex`), `503 access-unavailable` sem banco, `/healthz` intocado, `sitemap.xml` sem `/entrar` e `/app`, `422` sem informação de conta.
- **Conformidade (`test_access_store_conformance.py`):** os mesmos casos contra `InMemoryAccessStore` e `PostgresAccessStore` (exige `TEST_DATABASE_URL`; sem ele, **ignorado com motivo explícito**): criação/unicidade, bloqueio e não prorrogação, último gestor, desativar revoga, `set_password` com `keep_session_id`, `list_audit` (filtro, `before`, ordem), atomicidade (falha no evento desfaz a mudança), gatilho do registro, **duas desativações simultâneas** (uma vence), **falhas simultâneas** não passam do limite.
- **Migração:** idempotência, checksum divergente recusado, trava de concorrência, partida recusada com esquema desatualizado.
- **Vitest:** `returnPath` (mesmos casos do Python), `api.ts` (401 → entrada com retorno), `LoginPage` (estados: enviando, erro genérico, indisponível, foco no erro, mostrar/ocultar senha), `PasswordPage` (4 erros), `AppShell` (Sair sempre presente; links de gestor só para gestor), `AccountsPage` e `AuditPage` (estados vazio/erro/carregando), `TeamAccessNotice` navega e mantém `button`.
- **E2E (Chromium, 390/768/1440, PostgreSQL real, contas fictícias):** entrada, troca obrigatória, Sair + "voltar" sem conteúdo (inclui bfcache), troca de conta no mesmo aparelho sem vazamento, gestor cria/desativa/redefine e a sessão dela cai, bloqueio e desbloqueio, registro, zoom 200%, teclado, `/app` sem sessão redireciona com retorno, estado "indisponível" sem banco.
- **Imagem:** `scripts/smoke-image.py` estendido e execução com PostgreSQL local.
- **Evidências separadas:** contratos/unit/E2E locais ≠ PostgreSQL real em contêiner ≠ Cloud SQL ≠ domínio do Hosting. Só os dois primeiros são produzidos nesta feature.

### Comandos-base

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend scripts/deploy; .\.venv\Scripts\python.exe -m ruff format --check backend scripts/deploy
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test; npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e; npm.cmd run test:e2e:access
```

## Estado Atual

| Área | Estado |
| --- | --- |
| Decisões e gates (Fase 0) | Concluída: ADR-010 e emendas gravadas, constitution 1.1.0, maquetes A a F aprovadas pelo usuário em 2026-12-06 (T002: aprovação integral, sem ajustes). |
| Banco e store PostgreSQL (Fase 1) | Concluída: psycopg nos locks, compose, migrador, `0001_access.sql`, `PostgresAccessStore` (conformidade 21/21 com PostgreSQL 17 local), `from_env`, runtime ligado ao `lifespan`. |
| Servidor US1 (Fase 2) | Concluída: serviço, rotas de sessão, guarda de origem, páginas `/entrar` e `/app/**`, `returnpath`, bootstrap, aviso `access-unconfigured`, smoke estendido. C1, C2 e C3 verdes. |
| Telas US1 (Fase 3) | Concluída: entrada, troca de senha, área inicial, rodapé da landing navegando para `/entrar`; Vitest 91 e E2E de acesso 24 (390/768/1440) verdes; capturas conferidas contra as maquetes. |
| Gestão (Fase 4) | Concluída: rotas de gestão, `AccountsPage`, menu e atalhos de gestor; C4 verde; 231 testes de backend, 106 de frontend e 30 E2E de acesso verdes. |
| Registro (Fase 5) | Concluída: `GET /audit`, `AuditPage`, gatilho de só anexar conferido em PostgreSQL; C5 verde; 252 testes de backend, 113 de frontend e 36 E2E de acesso verdes. |
| Imagem/CI (Fase 6) | Concluída: CI com PostgreSQL e E2E de acesso (YAML validado, nunca executado no GitHub), `provision.ps1 -Step sql` em dry-run, `release.sh` recusando banco com mínimo 0, imagem `neonurhome:004-final` verificada com e sem banco. Nenhuma chamada à nuvem. |
| Polish (Fase 7) | Concluída: documentação, `evidence.md` honesto, revisão de segurança sem achados e checklist de release verde. |
| Contratos 004 | 5/5 verdes (C1 a C5); trava íntegra. Suíte do backend: 231 passam com `TEST_DATABASE_URL`. |

## Riscos e Decisões

| ID | Tipo | Descrição | Tratamento |
| --- | --- | --- | --- |
| R-001 | Risco aceito | Senha mínima de 6 caracteres, sem outras regras, é fraca para dados de saúde (decisão do usuário). | Mitigações: bloqueio, troca obrigatória da temporária, registro de acessos. Elevar o mínimo é mudar `min_password_length`. Revisar antes de haver dados de residentes. |
| R-002 | Risco | O Firebase Hosting só repassa o cookie `__session` e põe um CDN na frente. | Resolvido: cookie `__session` atravessou o Firebase Hosting na prévia e na produção (login 200, me 200, logout 204 pelo domínio oficial; evidence §3.1 e §3.2). Cookie com esse nome; tudo interno `no-store`. **Só se prova pelo domínio real** (quickstart §5.5); não é verificável localmente. |
| R-003 | Risco | Wheel `cp314` do `psycopg-binary` ausente para alguma plataforma. | Resolvido: wheel `cp314` instalada na imagem e no CI (build e smoke aprovados no GitHub). T004 verifica Windows e Linux; plano B `psycopg[c]` com `libpq-dev` no estágio de build. |
| R-004 | Risco/decisão | Cloud SQL e mínimo 1 instância têm custo; PostgreSQL 16+ usa a edição Enterprise Plus por padrão; região/versão não confirmadas. | Nada é criado. No passo posterior: Enterprise explícita, custo exato ao usuário, teto R$ 150/mês, `-DryRun`. |
| R-005 | Risco | Sem limite por IP, um invasor pode bloquear contas conhecidas (negação de serviço) e tentar senhas em contas inexistentes sem efeito. | Bloqueio expira em 15 min e o gestor desbloqueia. Limite por IP fica como melhoria futura; a prévia só tem contas fictícias. |
| R-006 | Decisão | "Acesso da equipe" continua `button` (contrato 003-C02), embora semanticamente fosse um link. | Resolvido: botão preservado, navega para `/entrar`; contrato 003-C02 verde e íntegro. Botão que navega, mesmo nome. Não editar o contrato. |
| R-007 | Risco | Regras duplicadas Python/TypeScript (usuário, retorno seguro) divergem. | Resolvido: mesmos casos de teste nos dois lados (`test_access_pages.py` e `access-return-path.test.ts`). Mesmos casos de teste nos dois lados; comentário de espelho nos arquivos. |
| R-008 | Risco | Enumeração de usuários por tempo ou tamanho da resposta. | Resolvido: um scrypt em toda tentativa, verificado por teste (`test_access_passwords.py`) e resposta única (C2). Um scrypt sempre; resposta única; teste de que o verificador roda para usuário inexistente. |
| R-009 | Pendência | Retenção do registro de acessos indefinida (spec FR-023). | Mantém tudo, sem rotina de expurgo; o gatilho impede apagar. Confirmar prazo com o usuário/LGPD antes de dados reais. |
| R-010 | Risco | `HTTPException` global apaga os códigos de erro. | Resolvido: erros por `JSONResponse` em todas as rotas; contratos C1 a C5 verdes. Invariante 7. |
| R-011 | Risco | "Voltar" do navegador mostrar tela interna (bfcache). | Resolvido: `no-store` em páginas e API, reconsulta em `pageshow` (teste de unidade) e E2E; aparelho real não testado (achado C-04). `no-store` + reconsulta em `pageshow`; E2E cobre. |
| R-012 | Risco | Banco de teste ausente em quem roda só `pytest backend/tests`. | Resolvido: o CI sobe PostgreSQL e roda conformidade, migrações e bootstrap (execução remota passou); localmente, ignorados com motivo. Conformidade e migração ignoradas **com motivo explícito**; o relato de evidências deve dizer se rodaram. CI sempre roda. |
| R-013 | Risco | Proxy: esquema/host/IP vistos pela aplicação não são os do navegador. | Resolvido: `Secure` e origens vêm de configuração, não de detecção; a aplicação não usa esquema, host nem IP detectados, então `--proxy-headers` não muda nada (avaliado na T009). |
| R-014 | Decisão | O E2E padrão grava em `.sdd/specs/001-…/e2e-results.json`. | Resolvido: o E2E de acesso tem config e pasta próprias; a ressalva do E2E padrão está nos Cuidados para Retomada. O de acesso tem config e pasta próprias; não commitar o de 001 sem intenção. |
| R-015 | Risco | psycopg assíncrono não funciona no `ProactorEventLoop`, padrão do uvicorn no Windows. | Resolvido: `app/loop.py` e recusa clara na partida; validado no Windows e em Linux (CI e nuvem). Descoberto na T007. `app/loop.py` fornece `selector_loop_factory`; local no Windows com `DATABASE_URL`: `--loop app.loop:selector_loop_factory`. A partida recusa com mensagem clara se o loop for Proactor. Testes usam `asyncio.run(..., loop_factory=asyncio.SelectorEventLoop)`. Linux não é afetado. |
| D-001 | Decisão | Prévia por link com contas fictícias (ADR-007 emendada), nuvem como passo posterior, autenticação própria. | Resolvido: prévia por link com contas fictícias e banco separado; nuvem criada depois, com autorização, e produção publicada. Do usuário, 06/12/2026; registradas na T001. |

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-06 | Fase 0 (T001, T002, T043) | ADR-010 e emendas (ADR-001, 002, 004, 007, 009), constitution 1.1.0, menções em arquitetura/AGENTS/CLAUDE/PRODUCT; maquetes A a F aprovadas. | Retenção do registro (R-009) e senha mínima (R-001) antes de dados reais. |
| 2026-12-06 | Fase 1 (T003 a T011) | Banco local, migrador, esquema 0001, `PostgresAccessStore` com conformidade fake × PostgreSQL, `from_env`, runtime e `lifespan`. | Windows exige `--loop app.loop:selector_loop_factory` com `DATABASE_URL` (R-015); T024 e T039 devem refletir. |
| 2026-12-06 | Fase 2 (T012 a T020) | Serviço, rotas de sessão, páginas, bootstrap, gate e smoke; C1 a C3 verdes; 196 testes passam. | Interface (Fase 3) e rotas de gestão (Fase 4); 422 sem eco e códigos `invalid-name`/`password-too-long` documentados. |
| 2026-12-06 | Fase 3 (T021 a T026) | Telas de entrada, troca de senha e início; roteador interno; rodapé navega para `/entrar`; E2E de acesso com PostgreSQL real; 91 testes Vitest e 24 E2E de acesso verdes. | Atalhos de gestor e telas de gestão/registro nas fases 4 e 5; perfis exibidos como "(a)" e sem ☰ no 390 px (desvios das maquetes registrados). |
| 2026-12-06 | Fase 4 (T027 a T030) | Rotas de gestão, `AccountsPage`, menu e atalhos de gestor; `GET /audit` entregue junto (C4 o usa); 5/5 contratos verdes; 231 + 106 + 30 testes verdes. | Tela, testes e conferência do registro (Fase 5). |
| 2026-12-06 | Fase 5 (T031 a T034) | `AuditPage`, rota `/app/acessos`, testes do registro (backend, Vitest, E2E) e conferência contra a maquete F; gatilho de só anexar provado em PostgreSQL. | Retenção do registro (R-009) segue indefinida. |
| 2026-12-06 | Fase 6 (T035 a T038) | CI com PostgreSQL 17 e E2E de acesso, etapa `sql` do provisionamento (dry-run), `release.sh` com recusa de mínimo 0 com banco, imagem verificada com e sem banco e login fictício. | Preço do Cloud SQL sem fonte oficial; CI remoto nunca executado; `release.yml` sem as novas variáveis. |
| 2026-12-06 | Fase 7 (T039 a T042) | Documentação, `evidence.md`, revisão de segurança (sem achados) e checklist: pytest 269 (com banco) / 238+31 ignorados (sem), Vitest 113, E2E 51 e 36, imagem verificada. | Passo em nuvem, preço do Cloud SQL, retenção do registro, senha mínima e cronometragem humana (SC-003/004). |

PRÓXIMO: `sdd-converge` (conferir spec, plano e código) e, só com autorização do usuário, o passo operacional em nuvem do quickstart §5.

## Arquivos Principais

- `.sdd/adr/ADR-010-autenticao-prpria-por-usurio-senha.md` e notas "Atualização (ADR-010)" nas ADRs 001, 002, 004, 007 e 009.
- `.planning/memory/constitution.md` (1.1.0).
- `backend/app/access/` (modelos, store, senha, usuário prontos; `service.py` e `from_env` em stub) e `backend/tests/contracts/{test_004_acesso_equipe,access_fakes_004}.py` (travados).
- Fase 1 entregue: `backend/app/db/{migrate.py,migrations/0001_access.sql}`, `backend/app/access/{postgres,runtime,__init__}.py`, `backend/app/loop.py`, `docker-compose.dev.yml`, `backend/tests/{conftest,test_access_store_conformance,test_db_migrate,test_access_settings}.py`.
- Fase 2 entregue: `backend/app/access/{service,routes,returnpath,pages,bootstrap}.py`, `backend/app/seo.py` (páginas `login` e `app`), `backend/app/release_gate.py`, `scripts/smoke-image.py` e os testes `test_access_{passwords,usernames,routes,pages,bootstrap}.py`.
- Fase 3 entregue: `frontend/src/features/access/`, `frontend/src/styles/access.css`, `frontend/src/main.tsx`, `frontend/src/features/landing/TeamAccessNotice.tsx`, `frontend/playwright.access.config.ts`, `scripts/dev/seed-access-e2e.py`, `frontend/tests/e2e/access/`, `frontend/tests/unit/access-*.test.ts(x)`.
- Fase 4 entregue: `backend/app/access/routes.py` (rotas de gestão e `GET /audit`), `frontend/src/features/access/{AccountsPage.tsx,useMediaQuery.ts,routes.ts,AccessApp.tsx}`, `backend/tests/test_access_manage.py`, `frontend/tests/unit/access-accounts-page.test.tsx`, `frontend/tests/e2e/access/manage.spec.ts`.
- Fase 5 entregue: `frontend/src/features/access/{AuditPage.tsx,routes.ts,AccessApp.tsx}`, `backend/tests/test_access_audit.py`, `frontend/tests/unit/access-audit-page.test.tsx`, `frontend/tests/e2e/access/audit.spec.ts`.
- Fase 6 entregue: `.github/workflows/ci.yml`, `scripts/deploy/{provision.ps1,release.sh}`, `scripts/smoke-image.py`, `backend/tests/test_release_script.py`.
- Próxima fase: `README.md`, `CLAUDE.md`, `AGENTS.md`, `PRODUCT.md`, `.docs/arquitetura/arquitetura-referencia.md`, `.planning/backlog.md`, `.sdd/specs/004-acesso-equipe/evidence.md`.

## Cuidados para Retomada

- Gate de interface cumprido: as maquetes de `mockups.md` foram aprovadas sem ajustes em 2026-12-06. Qualquer mudança de estrutura além delas volta a exigir aprovação.
- Nas ADRs, só acrescentar notas "Atualização (…)"; nunca reescrever o texto original.
- Banco local: `docker compose -f docker-compose.dev.yml up -d db`; `TEST_DATABASE_URL=postgresql://neonur:neonur@127.0.0.1:55432/neonur_test`. Sem ela, conformidade e migrações são ignoradas com motivo e isso não vale como aprovação.
- Em ruff, rode `ruff format` só em `backend` e nos arquivos que você mudou: `scripts/prepare-brand-assets.py` não é desta feature e não deve ser reformatado.
- Heredocs do Bash da ferramenta reduzem `\` para `\`: ao escrever uma barra invertida literal em fonte (casos hostis `/\evil`), confira o arquivo depois ou use a ferramenta Edit.
- O E2E padrão (`npm.cmd run test:e2e`) e o de acesso regravam evidências rastreadas (001 e 003); restaure com `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao` se não for intencional. O E2E padrão ignora `tests/e2e/access/`.
- Windows + `DATABASE_URL`: uvicorn com `--loop app.loop:selector_loop_factory` (R-015).
- Vitest só de `J:\NeoNurHome` (unidade maiúscula); pytest sempre com `--basetemp` novo.

## Resultado Final

**Convergida em 2026-12-06.** O acesso da equipe por usuário e senha (ADR-010) foi construído como planejado e, depois, publicado na nuvem do cliente por autorizações expressas do usuário.

**O que existe:**
- Backend `backend/app/access/` (modelos, `AccessStore`, `PostgresAccessStore`, serviço, rotas, páginas, bootstrap, scrypt, retorno seguro, runtime opcional na partida), migração SQL aplicada por `python -m app.db.migrate` e frontend `frontend/src/features/access/` (entrada, troca de senha, área inicial, gestão da equipe, registro de acessos).
- 5 contratos travados verdes e íntegros; no último checklist, 275 testes de backend (com PostgreSQL), 132 de frontend, 54 E2E da landing e 39 E2E de acesso; CI remoto verde.
- Nuvem (projeto `app-casa-repouso`, conta do cliente): Cloud SQL `neonurhome-db` (PostgreSQL 17 Enterprise, São Paulo) com bancos `neonurhome` e `neonurhome_preview`, usuários e segredos, buckets privados `app-casa-repouso-arquivos` e `-teste`, alerta de orçamento, prévia com banco de teste e produção publicada com mínimo 1 instância; domínio oficial apontando para a produção. Roteiro e estado em `infra/README.md`.

**Desvios do plano original:**
- O plano e a spec diziam que nada de nuvem seria criado nesta feature (passo operacional posterior). O passo foi executado depois, com autorização, e o Checklist de Release do `tasks.md` descreve o estado ao fim da implementação, não o atual.
- Contas e segredos reais: primeiro gestor real `admin` em produção; `gestor.demo` só na prévia.
- Códigos de erro acrescentados (`invalid-name`, `password-too-long`, `422 invalid-request`) e rotas de gestão e de registro entregues já na Fase 2 e 4 (os contratos C4 e C1 as exigem).
- Pedidos posteriores do usuário (registrados em `tasks.md`, "Ajustes posteriores", e em `evidence.md` §4.1): ícone de olho nos campos de senha, senha atual preenchida na troca obrigatória (só em memória), paginação de 10/30/50 e filtro de Estado na equipe, paginação do registro no lugar de "Carregar mais", opção `--password-stdin`, `.tools/start.sh`, ADR-011 (Firebase Storage no lugar do R2) com constitution 1.2.0 e `infra/` (orquestrador, banco, ensaio de restauração).
- O aceite do conteúdo de produção usa como comprovante a declaração do solicitante do projeto, sem documento externo; a validação da produção também é declaração do solicitante.
- Em Windows, o servidor com banco exige `--loop app.loop:selector_loop_factory` (R-015).

**Decisões e riscos que continuam abertos** (não são lacunas de código):
- R-001: senha mínima de 6 caracteres (decisão do usuário), a revisar antes de dados de residentes.
- R-004: custo recorrente do Cloud SQL e dos buckets sem preço oficial verificado; alerta de orçamento ativo.
- R-005: sem limite por IP; o bloqueio por conta pode ser provocado por terceiros.
- R-009 (FR-023): prazo de retenção do registro de acessos indefinido; o marcador `[NEEDS CLARIFICATION]` da spec segue.
- SC-003 e SC-004 sem cronometragem com pessoas; backup de arquivos a redefinir (ADR-011); medição de conversão desligada.
