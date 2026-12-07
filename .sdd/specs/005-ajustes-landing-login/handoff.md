# Handoff — 005-ajustes-landing-login

## Contexto

- Repositório `J:\NeoNurHome` (Vitest com **J maiúsculo**), branch `feature/landing-login`. Stack: FastAPI (Python 3.14) servindo o build Vite/React 19 numa imagem única.
- Próximo comando: `/sdd-execute 005-ajustes-landing-login`. Backlog: **Planejada** (0/20 tasks).
- Arquivos novos não commitados: `.docs/ajustes-landing-login.md` (pedido do cliente), esta pasta da feature e `frontend/tests/contracts/005-ajustes-landing-login.test.tsx`. `.planning/backlog.md` ganhou a linha da 005 (e mudou em disco durante a sessão: releia antes de editar).
- Nada foi implementado; só spec, plano, tasks, maquetes, lógica, quickstart e o contrato travado.

## O que a feature entrega

- **P1 (US1):** conteúdo da landing. Três serviços (Moradia permanente, **Moradia temporária**, Day Use) com texto do cliente em acordeão; "Diária" e a **seção própria Day Use somem**; "Sobre" em frase de abertura + dois parágrafos; sem subtítulo no hero; horário "Segunda a sexta, 7:00 às 19:00". Vale para preview e produção.
- **P2 (US2):** `/entrar` em duas colunas (painel de marca à esquerda, formulário à direita), com logo, "Voltar à página institucional" e "Preciso de ajuda com o acesso". **Mantém** o subtítulo atual, o fluxo e as mensagens da 004; **não** traz seletor de perfil, senha de exemplo nem aviso de QR.
- Decisões do usuário que contrariam a expectativa óbvia: uma feature só (não duas); o `approval` de produção **não** é regravado (a promoção fica bloqueada até nova conferência); o `hero.tagline` é removido só do **conteúdo**, o código continua aceitando o campo (contrato 003 C01).

## Leitura obrigatória, em ordem

1. `spec.md`: FR-001–FR-027, decisões da entrevista (2026-12-07), edge cases.
2. `plan.md`: invariantes 1–12, Constitution Check, estratégia de testes e riscos R-001–R-007.
3. `tasks.md`: Phase 0 (gate de maquete T001) → Phase 1 (US1) → Phase 2 (US2) → Phase 3 (Polish).
4. `mockups.md`: maquetes **a mostrar e aprovar** antes de qualquer JSX/CSS (T001).
5. `logic/about-blocks.md`: regra única de divisão do "Sobre" (React e Python), texto aprovado e forma dos serviços.
6. `logic/login-layout.md`: DOM, breakpoints 560/800/1200 e acessibilidade do login.
7. `quickstart.md`: comandos e cenário manual.
8. `.planning/memory/constitution.md` e `.planning/memory/estrutura-visual-aprovacao.md`.

## Testes de contrato

- `frontend/tests/contracts/005-ajustes-landing-login.test.tsx`: **4 casos travados** (1–3 na Phase 1, 4 na Phase 2). Não editar.
- Rodar: `npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx`.
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 005-ajustes-landing-login` (hoje: "Trava íntegra: 4/5 casos").
- Hoje os 4 estão **vermelhos** pelos motivos esperados (tagline ainda presente; 4 serviços em vez de 3; texto "Sobre" ausente; painel de marca ausente).
- Podem ser quebrados por esta feature: 001 (`frontend/tests/contracts/001-landing-institucional.test.tsx`), 002 (`backend/tests/contracts/test_002_deploy_landing.py`, `test_fr006` lê `content/belotti.preview.json`), 003 (`frontend/tests/contracts/003-landing-seo-conversao.test.tsx`), 004 (backend). Rodar as cinco verificações de trava ao final.
- O verificador aceita **um runner por trava**: por isso os checks dos JSONs de conteúdo moram no mesmo arquivo Vitest (leitura com `node:fs`, `resolve('..', 'content', …)`). Não há contrato pytest.

## Stubs criados

Nenhum. Os contratos só usam `LandingPage`, `LoginPage` e `approvedSiteFixture()`, que já existem.

## Armadilhas já mapeadas

- **`hero.tagline` precisa continuar suportado no código:** o contrato 003 C01 renderiza uma tagline sintética no hero. Remova só a chave dos dois JSONs.
- **O contrato 005 compara os textos exatos do cliente** (`SERVICES`, `ABOUT_BLOCKS`). Os itens terminam em `;` e o último em `.`; "Moradia temporária" tem 8 itens (sem a repetição de medicamentos), Day Use 6, permanente 7.
- **`approval` de produção e `content/approvals/conferencia-2026-12-06.md` não podem mudar.** O gate de produção deve passar a acusar a aprovação desatualizada: isso é o resultado esperado, não um defeito.
- **A ajuda do login não pode usar `hidden`:** o contrato usa `queryByText(/gestor da casa/i)` e espera `null` antes do clique. Renderize o parágrafo só com a ajuda aberta, e remova a linha antiga "Esqueceu a senha? Peça ao gestor da casa."
- **`getByAltText(nome da instituição)` precisa achar um só elemento no login:** remova `PublicTop` do `LoginPage` (hoje ele também renderiza a logo).
- **`LoginPage` no estado indisponível** mantém o botão "Voltar ao site" (usado por `access-login-page.test.tsx`, `access-app.test.tsx` e `e2e/access/session.spec.ts`). O texto "Voltar ao site" do formulário normal vira "Voltar à página institucional".
- **`test_seo.py` compara os `h2` do React com os da casca:** ao apagar `DayUseSection.tsx`, tire-o da lista em `_h2s_from_react`, senão o teste quebra por arquivo inexistente.
- **O Vitest quebra com `j:\` minúsculo** ("failed to find the current suite"): use `J:\NeoNurHome`.
- **O E2E sobrescreve evidência da 001/003** (e capturas): restaurar com `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao`.
- **`belotti-simbolo.png` é colorido:** não existe símbolo branco em `frontend/public/brand`. O plano usa filtro CSS (inv. 12); se não ficar bom no navegador, pare e pergunte.
- **Python 3.14:** `except A, B:` sem parênteses é válido (PEP 758); não "corrigir".

## Pendências do Analyze

- **A-1 (MEDIUM):** a SC-004 da spec cita axe, mas o repositório não tem ferramenta de axe. Recomendação: verificar por papéis, rótulos e foco, e corrigir a redação da SC-004 na convergência (R-006).
- **A-2 (MEDIUM):** FR-012/SC-006 (produção bloqueada) não têm teste automatizado, de propósito: um teste travado que afirme "hash diferente" quebraria quando o cliente reaprovar. Cobertura manual em T018; registrar o resultado em `evidence.md`.
- **A-3 (LOW):** a spec diz em Assumptions que o símbolo branco "já existe" em `frontend/public/brand`; só existe o colorido. O plano resolve com filtro CSS; ajustar a frase na convergência.
- **A-4 (LOW):** a spec fala em remover "item de menu" do Day Use, mas o menu atual não tem esse item; só a seção e a âncora somem. Sem ação além de conferir.
- **A-5 (LOW):** FR-015 (casca do servidor em sincronia com o React) não tem contrato travado, só testes complementares (T007/T010), por causa do limite de 5 casos e do runner único.
- **A-6 (aviso):** a maquete é pré-requisito. As duas perguntas de `mockups.md` (destaque do "Sobre" como texto maior ou `h3`; painel à esquerda ou à direita) podem mudar o CSS, mas não o contrato 005. Se o usuário pedir algo que o contrato impeça, pare e avise.

Nenhum achado CRITICAL ou HIGH.

## Gate de pronto

- Contrato 005 4/4 verde e as travas 001–005 íntegras.
- `npm.cmd --prefix frontend run typecheck`, `run lint`, `test`, `run build`; `pytest backend/tests --basetemp=.test-tmp/<novo>`; `ruff check backend`; `ruff format --check backend`.
- E2E landing nos três projetos; E2E de acesso só com PostgreSQL local (senão, declarar "não executado").
- Quickstart manual em 390/768/1440 px; capturas em `.sdd/specs/005-ajustes-landing-login/screenshots/`.
- Documentação a atualizar no Polish: `evidence.md`, `content/approvals/README.md` (nota), backlog. Passada em hardware real: recomendação, não gate.
- **Não publicar nem mexer em nuvem/GitHub**; não commitar sem o usuário pedir.
