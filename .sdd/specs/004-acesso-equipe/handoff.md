# Handoff: 004-acesso-equipe → sdd-execute

## Contexto

- Repositório `J:\NeoNurHome`, branch `main`. Stack: FastAPI (Python 3.14) + React/TypeScript/Vite, imagem única no Cloud Run. Banco novo: PostgreSQL (psycopg 3).
- Próximo comando: `/sdd-execute 004-acesso-equipe`. Status no backlog: **Planejada** (0/43 tarefas). Fale em português.
- **Comece pela Fase 0.** T001 (ADR-010 e emendas, via `sdd-adr`, texto aprovado pelo usuário) e T002 (maquetes) bloqueiam o resto. Sem T002 aprovada, nada de JSX/CSS (regra "mostrar estrutura antes").
- Arquivos alterados em disco fora desta sessão: `.planning/backlog.md` (edições do planejamento e do usuário); `.sdd/specs/002-deploy-landing/{plan,spec}.md`, `README.md` e `.docs/brainstorm/casa-repouso-belotti/sobre.md` já vinham modificados antes. Releia o backlog antes de editar. Duas fotos novas não rastreadas em `frontend/public/media/` não são desta feature.
- Mudanças já feitas no código (planejamento): `backend/app/access/{__init__,models,store,passwords,usernames,service}.py`, parâmetro `access` (ignorado) em `create_app` de `backend/app/main.py`, `backend/tests/contracts/{test_004_acesso_equipe,access_fakes_004}.py`.

## O que a feature entrega

- **US1 (P1):** entrar com usuário e senha de conta criada pelo gestor, trocar a senha temporária, sair; resposta de falha única, bloqueio de 5 falhas/15 min, sessão que expira em 30 min parada ou 12 h. Telas `/entrar` e `/app/**`.
- **US2 (P2):** gestor cria, desativa, reativa, redefine senha, desbloqueia e troca o perfil, com efeito na próxima ação; o último gestor ativo nunca sai.
- **US3 (P3):** registro de acessos só de leitura para o gestor, sem segredos.
- **US4 (P2):** CI, imagem e scripts **preparados com `-DryRun`**; recusa de publicar com banco e mínimo 0.
- **Decisões do usuário que contrariam o óbvio:** sem Firebase/Google; **nada de nuvem é criado ou publicado nesta feature**; prévia por link com contas fictícias; senha mínima de 6 sem outras regras; o rodapé **mantém** o `button` "Acesso da equipe" (contrato 003-C02), agora navegando para `/entrar`.

## Leitura obrigatória, em ordem

1. [spec.md](spec.md): requisitos FR-001–028 e SC; status "Planejada", um marcador pendente (retenção do registro, FR-023).
2. [plan.md](plan.md): invariantes (16), Constitution Check, estrutura, riscos R-001–R-014.
3. [tasks.md](tasks.md): 43 tarefas em 8 fases, cada uma com FR e contrato.
4. [logic/login-and-session.md](logic/login-and-session.md): fluxo de entrada, autenticação por requisição, ordem de recusa, cliente.
5. [logic/store-semantics.md](logic/store-semantics.md): semântica do `AccessStore`, concorrência, driver, migrações.
6. [contracts/access-api.md](contracts/access-api.md): rotas, códigos de erro, cookie, páginas, `retorno` seguro.
7. [data-model.md](data-model.md): SQL da migração 0001 e invariantes.
8. [research.md](research.md), [quickstart.md](quickstart.md), [mockups.md](mockups.md).
9. `.planning/memory/constitution.md` e a memória "mostrar-estrutura-antes".

## Testes de contrato

- **Travados (5/5, runner pytest):** `backend/tests/contracts/test_004_acesso_equipe.py` e o helper `backend/tests/contracts/access_fakes_004.py`. Lock: `.sdd/specs/004-acesso-equipe/contract-tests.lock`. Nunca editar.
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/<novo> -q`. Hoje: 5 vermelhos por `assert 404 == …` (rotas inexistentes). Verdes por fase: C1–C3 na Fase 2, C4 na 4, C5 na 5.
- **Integridade:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 004-acesso-equipe`. Conferir também `001-landing-institucional`, `002-deploy-landing` e `003-landing-seo-conversao` (todas íntegras agora).
- **Prova de que são satisfazíveis:** uma implementação de referência descartável (fora do repositório) os deixou 5/5 verdes. Se algum parecer impossível, o erro está na sua implementação, não no teste.
- **Travas de outras features que esta pode quebrar:** 003 (`C02`: "Acesso da equipe" é `button` no rodapé e ausente do cabeçalho), 001 (H1 = nome; um único "Conversar pelo WhatsApp"), 002 (`create_app` sem banco, gate limpo, `index.html` sem marcadores → 200).

## Stubs e arquivos prontos

| Arquivo | Estado |
| --- | --- |
| `app/access/models.py`, `passwords.py`, `usernames.py` | **Prontos.** scrypt N=2^15, r=8, p=3 (OWASP), NFKC, `maxmem` explícito. |
| `app/access/store.py` | **Protocol congelado** pelo fake travado. Não mude assinaturas. |
| `app/access/__init__.py` | `AccessSettings` pronto; `from_env` é stub (T008). |
| `app/access/service.py` | Só assinaturas e exceções; corpos `NotImplementedError` (T012, T027, T031). |
| `app/main.py` | `create_app(access=…)` aceita e **ignora** o parâmetro até T009/T013. |

## Armadilhas já mapeadas

- **`HTTPException` global em `main.py`** troca qualquer status ≠ 404 por `request-failed`: responda erros com `JSONResponse` (invariante 7).
- **Cookie `__session`**: é o único que o Firebase Hosting repassa (ADR-009). Sem `Max-Age`/`Expires`. `Secure` vem de `ACCESS_COOKIE_SECURE` (use `false` só em teste/local http).
- **CSRF por `Origin` em lista**, nunca por `Host` (o Hosting o reescreve). A checagem vem antes de qualquer regra, inclusive de `logout`.
- **Um scrypt em toda tentativa**, também para usuário inexistente; scrypt é CPU-bound: `asyncio.to_thread`. Nos testes `password_log_n=4`.
- **Contagem de falhas:** tentativa durante o bloqueio não incrementa nem prorroga; o bloqueio zera o contador ao ser definido. O contrato C2 conta a falha de `seen` (erro que a referência já achou).
- **Falha para usuário inexistente ou fora do padrão não gera evento**, e o texto digitado nunca é gravado.
- **Último gestor:** a guarda é do store (`SELECT … FOR UPDATE` ordenado), não da rota; duas desativações simultâneas têm de deixar uma só vencer.
- **Migrações nunca no startup**; banco inalcançável sobe com 503; esquema desatualizado recusa a partida.
- **Contratos de pytest:** o adaptador exige `backend/tests/`, 1–5 casos, nome com `fr_NNN|usN|constitution`, sem `skip`/`xfail`. A suíte de conformidade (não travada) **pode** usar `skip` com motivo explícito.
- **Vitest** só de `J:\NeoNurHome` com unidade maiúscula; **pytest** com `--basetemp` novo; E2E padrão grava em `.sdd/specs/001-…/e2e-results.json` (não commitar sem querer) e o de acesso usa porta 8767 e pasta própria.
- **Testes não travados que dependem do aviso antigo** (`team-access-notice.test.tsx`, trechos de `landing.spec.ts` e `conversion.spec.ts`) devem ser atualizados na T023; não são contratos.
- **PostgreSQL local:** 18880 é do contêiner `belotti-001-validation`; imagem de teste em `18881`. Docker 29 disponível.
- **Cloud SQL:** versão 16+ usa edição Enterprise Plus por padrão; escolher Enterprise explicitamente no passo posterior (R-004).
- Dados de teste só fictícios; nunca contas reais de funcionários.

## Pendências do Analyze

Sem CRITICAL. Resolva ao executar:

- **M1 (MÉDIO):** edge cases "cookies bloqueados" e "rede/servidor falha na entrada" da spec não têm tarefa explícita. Recomendação: incluir na T022 e na T025 (mensagem quando o login responde 200 mas `me` volta 401; mensagem de falha de rede sem criar estado).
- **M2 (MÉDIO):** SC-003 (30 s no celular, 2 min no primeiro acesso) e SC-004 (2 min para criar conta) não têm medição. Recomendação: cronometrar no cenário manual do quickstart §3 e registrar no `evidence.md` (T040).
- **L1 (BAIXO):** T043 (conferir ADR-010) ficou numerada fora de ordem, na Fase 0. Mantida para não renumerar.
- **L2 (BAIXO):** a decisão de revogar as **outras** sessões ao trocar a própria senha vem do plano, não da spec. Registrar na ADR-010 ou na `evidence.md`.
- **L3 (BAIXO):** as specs 001 (FR-012/013/017, SC-008) e 003 (FR-008) descrevem o aviso "em preparação". Anotar, na T039, que esta feature as substitui; os contratos travados não mudam.
- **L4 (BAIXO, pendência do usuário):** retenção do registro de acessos (R-009) e revisão da senha mínima de 6 (R-001) antes de dados reais.

## Gate de pronto

- Contratos 004 **5/5 verdes** e travas 001–004 íntegras.
- `npm.cmd --prefix frontend run typecheck`, `lint`, `test`, `build`; `ruff check backend scripts/deploy` e `ruff format --check`; `pytest backend/tests` com `TEST_DATABASE_URL` (relatar também se a conformidade foi ignorada).
- `npm.cmd run test:e2e` e `npm.cmd run test:e2e:access` em 390/768/1440; capturas conferidas contra `mockups.md` aprovado.
- Imagem construída e `scripts/smoke-image.py` aprovado com e sem banco; nenhuma chamada de nuvem feita.
- Docs da T039, `evidence.md` honesto (T040) e `/security-review` (T041).
- **Passo em nuvem real não é gate**: Cloud SQL, mínimo 1 instância, login pelo domínio do Hosting, backup e restauração ficam no quickstart §5, só com autorização do usuário.
