# Tasks: Tela inicial com menu lateral, barra inferior no celular e Configurações (Contas, Perfis de acesso, Logs)

## Path Conventions

- Backend: `backend/app/logs/` (novo), `backend/app/access/routes.py`, `backend/app/main.py`; testes em `backend/tests/` (contratos em `backend/tests/contracts/`).
- Frontend: `frontend/src/features/access/` (moldura, Visão geral, Logs), `frontend/src/features/residents/VisibilityPage.tsx`, `frontend/src/styles/{access,residents}.css`; testes em `frontend/tests/{unit,contracts,e2e/access}/`.
- Docs: `.sdd/specs/009-tela-inicial-menu/`, `.docs/prototipos/tela-inicial/` (aprovado), `.docs/design-system/wireframes/`.
- Comandos sempre de `J:\NeoNurHome` (letra maiúscula para o Vitest).

## Phase 0 - Preparação

### Goal

Linha de base registrada e trava da 009 no CI antes de qualquer código.

### Implementation

- [X] T001 Conferir a aprovação do protótipo em `.sdd/specs/009-tela-inicial-menu/evidence.md` (gate FR-021, já registrado em 2026-12-08). Se o usuário pediu mudança depois disso, parar e mostrar de novo.
- [X] T002 Linha de base: rodar Vitest, pytest, typecheck, lint e as travas 001–009. Anotar em `evidence.md` o que já falha: os 5 contratos 009 e R-007.
- [X] T003 Acrescentar `node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu` em `.github/workflows/ci.yml`, depois da linha da 008.
- [X] T004 Confirmar com o usuário o nome na marca da barra lateral (R-005 / Analyze A1) antes da Phase 1.

### Tests

- [X] T005 `node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu` → "Trava íntegra: 3/5 casos; 3 arquivos."

### Critério de Conclusão

Linha de base em `evidence.md`, trava 009 no CI e nome da marca decidido.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: aprovação do protótipo conferida; linha de base em `evidence.md`; trava 009 no CI; nome "Casa de Repouso Belotti" decidido; divergência de Contas (R-009) decidida pelo usuário: ações atuais.
Contrato: sem contrato nesta fase; trava 009 íntegra (3/5 casos; 3 arquivos); travas 001–008 íntegras.
Testes executados: `check-contract-tests` 001–009; `typecheck`; `lint`; `npm test` (266 ok, 3 contratos 009 vermelhos); pytest com `TEST_DATABASE_URL` (427 ok, 5 falhas esperadas); ruff.
Pendências: 3 testes de `test_release_script.py` falham só no Windows (R-007, herdado).

## Phase 1 - US1 (P1): barra lateral, topo e chip no PC/tablet

### Goal

Toda tela interna em ≥ 768 px com a barra lateral (trilho/completa), o topo com contexto e o chip, e Configurações agrupando Contas, Perfis de acesso e Logs.

### Contrato da fase

`US1/AC1 AC2 AC3 AC4 AC5 FR-001 FR-002 FR-003 FR-004 FR-011: barra lateral na ordem do wireframe, módulos futuros desabilitados e Configurações só do gestor`: `npm.cmd --prefix frontend test -- tests/contracts/009-tela-inicial-menu.test.tsx -t "US1"`

### Implementation

- [X] T006 [US1] `frontend/src/features/access/menu.ts`: `mainMenu`, `currentKey`, `currentSub` e `showBottomBar`, conforme `logic/navigation.md` (funções puras). → contrato US1
- [X] T007 [P] [US1] `frontend/src/features/access/icons.tsx`: traços do wireframe (home, users, clipboard, pill, droplet, history, settings, logout, menu, chevron-down, search, plus, close), reusando `LineIcon` de `features/residents/icons.tsx` (mover para um lugar comum, se preferir, sem mudar a 006).
- [X] T008 [US1] `frontend/src/features/access/routes.ts`: títulos `/app` "Visão geral", `/app/equipe` "Contas", `/app/equipe/visibilidade` "Perfis de acesso", `/app/logs` "Logs"; tirar `menu`/`visibleMenu`/`managerShortcuts`, que passam a `menu.ts`; manter `titleFor`.
- [X] T009 [US1] `frontend/src/features/access/AppShell.tsx` (PC/tablet):
  - `<aside>` com marca (máscara do símbolo + `site.institution.name`), `<nav aria-label="Navegação principal">` e rodapé com "Ver página institucional" (`/`) e botão "Sair";
  - topo com contexto e chip (`button` + menu "Alterar senha"/"Sair", Esc e clique fora);
  - `limited` sem menu e sem "Alterar senha";
  - todos os links via `AppLink`/`confirmLeave`;
  - foco no `h1` a cada troca de tela (já existe).

  → contrato US1
- [X] T010 [P] [US1] `frontend/src/features/access/ConfigTabs.tsx`: `nav aria-label="Configurações"` com Contas · Perfis de acesso · Logs (atual com `aria-current`); usar em `AccountsPage.tsx` (h1 "Contas", sem o link "Visibilidade dos campos") e em `features/residents/VisibilityPage.tsx` (h1 "Perfis de acesso", h2 "Visibilidade dos campos", sem "← Gestão da equipe").
- [X] T011 [US1] `frontend/src/features/access/AccessApp.tsx`: passar à moldura `residentsOn`, `path` e `session`; tratar `/app/logs` por enquanto como placeholder até a Phase 4 (gestor). `/app/acessos` faz `replaceState` para `/app/logs?tipo=acessos`.
- [X] T012 [US1] `frontend/src/styles/access.css`: grade da moldura (96 px de 768 a 1199; 232 px a partir de 1200), item atual, desabilitado (`#a99c90`), subitens, rodapé, topo, chip e menu, seguindo `.docs/prototipos/tela-inicial/index.html` e `tokens.css`. Tirar os estilos do `.app-header` antigo que ficarem sem uso.

### Tests

- [X] T013 [P] [US1] `frontend/tests/unit/access-menu.test.ts`: ordem por perfil; Residentes desligado; `currentKey` para `/app/residentes/x/editar`, `/app/equipe/visibilidade`, `/app/logs`, rota desconhecida; `showBottomBar` para novo, editar, senha e `limited`.
- [X] T014 [US1] Atualizar `frontend/tests/unit/access-app.test.tsx`: "Sair" na barra lateral e no chip, no lugar do `banner`; Contas no lugar de "Gestão da equipe"; senha temporária sem menu. Atualizar `residents-visibility.test.tsx` (título e abas).
- [X] T015 [P] [US1] `frontend/tests/unit/access-shell.test.tsx`: o chip abre e fecha (Esc devolve o foco); link da moldura com alteração não salva pede confirmação; iniciais de "Ana Souza" = "AS"; desabilitado fora do Tab.

### Critério de Conclusão

Contrato US1 verde; trava 009 íntegra; testes unitários verdes; typecheck e lint limpos; tela comparada ao `prints/1-visao-geral-1440.png` e `4-visao-geral-1024.png`.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: `menu.ts`, `icons.tsx`, `AppLink.tsx`, `Sidebar.tsx`, `ProfileChip.tsx`, `ConfigTabs.tsx` e `AppShell.tsx`; títulos novos em `routes.ts`; Contas e Perfis de acesso com abas; `/app/acessos` leva a `/app/logs?tipo=acessos` (por ora `/app/logs` mostra o registro de acessos antigo); estilos da moldura em `access.css`. Sem residentes, "Perfis de acesso" some (decisão do usuário).
Contrato: `npm test -- tests/contracts/009-tela-inicial-menu.test.tsx -t "US1"` → 1/1 verde; trava íntegra (009, 004, 006, 008).
Testes executados: `typecheck` e `lint` limpos; Vitest 281 ok, 2 vermelhos esperados (contratos US2 e US3); `build` ok. Ajustados `access-app`, `residents-visibility` e `residents-leave` (nome do menu); novos `access-menu` e `access-shell`. Capturas conferidas em 768, 1024 e 1440 px sem rolagem lateral; corrigidos "Configurações" quebrando no trilho e o nome em três linhas.
Pendências: a moldura do celular é da Phase 3.

## Phase 2 - US2 (P1): Visão geral

### Goal

`/app` vira a Visão geral: ações, total de ativos e nenhum dado individual de residente.

### Contrato da fase

`US2/AC1 AC2 AC4 AC5 FR-012 FR-013 FR-014 FR-015: Visão geral com ações e total de ativos, sem nenhum dado de residente`: `npm.cmd --prefix frontend test -- tests/contracts/009-tela-inicial-menu.test.tsx -t "US2"`

### Implementation

- [X] T016 [US2] Reescrever `frontend/src/features/access/HomePage.tsx`:
  - h1 "Visão geral" e o subtítulo D8; `notice` abaixo do subtítulo;
  - `residentsApi.list()`: "Cadastrar residente" só com `canCreate`, "Localizar residente" e "{n} Residentes ativos";
  - 503 → aviso e `onUnavailable`; outra falha → "Não foi possível carregar o total de residentes." com "Tentar novamente";
  - uma versão por largura (botões em largura total e cartão do total no celular), conforme `logic/navigation.md`.

  → contrato US2
- [X] T017 [US2] `AccessApp.tsx`: entregar `onUnavailable` à Visão geral (mesmo `residentsOff` da lista) e tirar a busca duplicada da lista, se a Visão geral já informar.
- [X] T018 [US2] CSS da Visão geral em `access.css` (cabeçalho com botão à direita no PC, números em Fraunces, cartão no celular), conforme os prints 1, 4 e 5.

### Tests

- [X] T019 [P] [US2] `frontend/tests/unit/access-home.test.tsx`: falha de rede → mensagem e "Tentar novamente" recupera; `notice` aparece; nenhum `img`/nome de residente; contagem 0 com "Cadastrar residente".

### Critério de Conclusão

Contratos US1 e US2 verdes; unitários verdes; comparado aos prints 1, 4, 5 e 9.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: `HomePage.tsx` reescrita (ações, total, falha com "Tentar novamente", sem residentes); `AccessApp` entrega `onUnavailable` e não repete a consulta na Visão geral; a espera "Verificando o acesso…" deixou de declarar um `main` próprio (R-010); estilos em `access.css`.
Contrato: US1 e US2 → verdes; trava 009 íntegra.
Testes executados: `typecheck`, `lint` limpos; Vitest 288 ok, 1 vermelho esperado (contrato US3); `build` ok; novo `access-home.test.tsx` (6 casos). Capturas em 1440 px (com e sem residentes) e 1024 px sem rolagem lateral.
Pendências: o desenho do celular (prints 5 e 9) é conferido na Phase 3.

## Phase 3 - US3 (P2): celular com barra inferior e folha "Mais"

### Goal

Abaixo de 768 px: topo compacto, barra inferior Painel · Residentes · Mais, folha "Mais" acessível e a barra fora dos formulários.

### Contrato da fase

`US3/AC1 AC2 AC3 AC4 FR-007 FR-008 FR-009 FR-011: no celular, barra inferior com Painel, Residentes e Mais; a folha Mais tem tudo e devolve o foco; some no cadastro`: `npm.cmd --prefix frontend test -- tests/contracts/009-tela-inicial-menu.test.tsx -t "US3"`

### Implementation

- [X] T020 [US3] `AppShell.tsx` (celular, via `useMobile()`):
  - topo com marca e só o círculo do chip (`aria-label` "Conta de {nome}, {perfil}"), sem barra lateral;
  - `<nav aria-label="Navegação no celular">` quando `showBottomBar`;
  - folha `role="dialog"` "Mais opções": grupos Módulos, Configurações (gestor) e Sua conta; foco inicial no "Fechar" e preso na folha; Esc, fundo e link fecham; o foco volta ao "Mais".

  → contrato US3
- [X] T021 [US3] `access.css`: topo compacto, barra fixa com área segura, folha (puxador, grupos, ladrilhos desabilitados tracejados), `--app-bottom-bar` e `padding-bottom` do `main`; alvos ≥ 44 px.
- [X] T022 [US3] `frontend/src/styles/residents.css`: `.rs-fab` com `bottom: calc(20px + var(--app-bottom-bar, 0px) + env(safe-area-inset-bottom))` (FR-010), sem mudar a 008 fora da barra.

### Tests

- [X] T023 [P] [US3] Ampliar `access-shell.test.tsx` (celular): Tab circula dentro da folha; clique no fundo fecha; link da folha navega e fecha; barra ausente em `/app/residentes/x/editar` e `/app/senha`; "Mais" marcado em `/app/logs`.
- [X] T024 [US3] Conferir que o contrato 008 (＋ flutuante) continua verde e íntegro: `node scripts/check-contract-tests.cjs --slug 008-residentes-celular`.

### Critério de Conclusão

Contratos US1–US3 verdes; trava 008 íntegra; comparado aos prints 5, 6 e 7.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: `MobileNav.tsx` (barra inferior e folha "Mais" com foco preso, Esc, fundo e link), topo compacto com a marca e o círculo do perfil, `--app-bottom-bar` e `.rs-fab` acima da barra (o valor já inclui a área segura, por isso não é somada de novo).
Contrato: os 3 casos Vitest verdes; travas 009 e 008 íntegras.
Testes executados: Vitest 289/289 antes dos testes do celular; `access-shell.test.tsx` 14/14; `typecheck`, `lint`, `build` ok; capturas em 320 e 390 px sem rolagem lateral (início, "Mais", lista com ＋, chip, sem residentes, senha obrigatória, Contas, Perfis de acesso).
Pendências: 200 % de texto e área segura em aparelho real ficam para a Phase 5.

## Phase 4 - US4 (P3): Logs centralizados

### Goal

Gestor consulta em `/app/logs` os acessos e as alterações de cadastro de todos os residentes, com filtros e páginas; o servidor recusa os demais perfis.

### Contrato da fase

`test_fr004b_fr004c_us4_logs_reunem_acessos_e_residentes_em_ordem_com_filtros_e_paginas` e `test_fr004_fr004e_fr004f_constitution_i_so_gestor_e_residentes_desligados`: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_009_tela_inicial_menu.py --basetemp=.test-tmp/<nome-novo>`

### Implementation

- [X] T025 [US4] `backend/app/logs/service.py`: `encode_cursor`/`decode_cursor` (base64url de `at|rank|id`, `ValueError` se malformado) e `LogsService.list`: `include_residents`, `resident` implica residentes, visões de evento conforme `contracts/logs-api.md`, `next` quando a página vem cheia. Ver `logic/logs.md`. → contrato pytest 1
- [X] T026 [US4] `backend/app/access/routes.py`: extrair o filtro de `detail` de `event_view` para uma função reutilizada por Logs; acrescentar `/api/logs` ao `invalid_request` e ao `access_guard`.
- [X] T027 [US4] `backend/app/logs/routes.py` (`GET /api/logs` com `ManagerPrincipal`, parâmetros validados, 422 por `JSONResponse`, nunca `HTTPException`) e `backend/app/logs/runtime.py` (`build_logs_runtime`). Em `backend/app/main.py`, montar no `lifespan` depois dos residentes (`application.state.logs`) e `install_logs_routes` antes de `install_pages`; sem store → 503 `access-unavailable`. → contratos pytest 1 e 2
- [X] T028 [US4] `backend/app/logs/postgres.py`: `PostgresLogsStore` com a consulta `UNION ALL` de `logic/logs.md` (parâmetros nomeados, uma conexão do pool do acesso, sem transação de escrita).
- [X] T029 [US4] Frontend: `api.ts` `logs(params)` e `types.ts` `LogEventView`; `frontend/src/features/access/LogsPage.tsx` substitui `AuditPage.tsx`, levando `formatWhen`/`who`.
  - `ConfigTabs`.
  - PC: filtros Tipo/Pessoa/Residente/De/Até + "Filtrar" e tabela Quando/Tipo/Quem/O que aconteceu/Residente.
  - Celular: botão "Filtros" que abre os campos, atalhos Todos/Acessos/Residentes e cartões.
  - `?tipo=acessos|residentes` inicial; `Pager`; link do residente; sem residentes, o filtro de residente some.
  - Descrições: rótulos de `eventLabel` + nomes dos itens do catálogo da 006 para alterações de cadastro; `visibility_changed` como "Perfis de acesso: …" (R-004).
- [X] T030 [US4] `AccessApp.tsx`: `/app/logs` (gestor) → `LogsPage`; remover `AuditPage.tsx`.

### Tests

- [X] T031 [P] [US4] `backend/tests/test_logs.py` (fakes): `kind` inválido, `limit` fora de faixa, `since`/`until`, `visibility_changed` sem residente, `detail` só com chaves permitidas, `next` nulo na última página, senha temporária → 403.
- [X] T032 [P] [US4] `backend/tests/test_logs_postgres.py` com `TEST_DATABASE_URL` (pula com motivo sem ela): ordem e cursor no mesmo instante, filtros e nome do residente vindo de `residents.data`, contra o banco real.
- [X] T033 [US4] `frontend/tests/unit/access-logs-page.test.tsx` (substitui `access-audit-page.test.tsx`): `?tipo=`, filtros combinados na URL da API, paginação, link do residente, 403 e 503 com mensagens, celular (cartões e "Filtros").

### Critério de Conclusão

2 contratos pytest verdes; trava 009 íntegra; `test_logs*.py` verdes, os de PostgreSQL rodados com `TEST_DATABASE_URL` (pulado ≠ passou); unitários verdes; comparado aos prints 3 e 8.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: `app/logs/{service,routes,runtime,postgres}.py`; `/api/logs` no 422 sem eco e no `access_guard`; filtro de `detail` em `access/models.public_detail`; `LogsPage.tsx` e `logText.ts` no lugar de `AuditPage.tsx`; textos de valores do histórico em `residents/values.ts` (perfil e Logs); cliente `api.logs` no lugar de `api.audit` (a rota `/api/access/audit` continua no servidor).
Contrato: 2/2 pytest verdes; 3/3 Vitest verdes; trava 009 íntegra (também 004, 006 e 008).
Testes executados: pytest com `TEST_DATABASE_URL`: 447 ok, 3 falhas conhecidas de `test_release_script.py` (R-007), 0 pulados; novos `test_logs.py` e `test_logs_postgres.py`; Vitest 301/301 (`access-logs-page.test.tsx` substitui `access-audit-page`); `typecheck`, `lint`, `ruff`, `build` ok. Capturas em 320, 390, 768, 1024 e 1440 px sem rolagem lateral.
Pendências: Logs tem 50 eventos por página, sem o seletor "Por página" do registro antigo (plano e protótipo).

## Phase 5 - Polish

### Goal

Provar no navegador, atualizar os testes E2E e os documentos, e deixar tudo pronto para a prévia.

### Implementation

- [X] T034 Atualizar os E2E de acesso que mudam (R-001), sem mudar o que provam:
  - `frontend/tests/e2e/access/support.ts` (`logout` pela moldura nas duas larguras);
  - `session.spec.ts`, `manage.spec.ts` (Contas), `audit.spec.ts` (Logs por Configurações e `/app/acessos`), `residents.spec.ts` (Perfis de acesso), `residents-mobile.spec.ts` ("Sair" pela folha "Mais").
- [X] T035 Novo `frontend/tests/e2e/access/shell.spec.ts` (390/768/1440):
  - moldura por perfil, desabilitados pelo teclado e folha "Mais" pelo teclado;
  - Logs ponta a ponta (alterar um residente e vê-lo em Logs);
  - ＋ acima da barra; sem rolagem lateral a 200% e também em 320 e 1024 px (SC-002, com `page.setViewportSize` dentro do teste);
  - capturas em `.sdd/specs/009-tela-inicial-menu/screenshots/e2e/`.
- [X] T036 Rodar o gate completo: E2E da área e da landing, pytest com `TEST_DATABASE_URL`, build, travas 001–009 e `python scripts/smoke-image.py` na imagem local. Restaurar as evidências de 001/003 sobrescritas pelo E2E (`git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao`), salvo se a mudança for intencional.
- [X] T037 FR-022:
  - nota de emenda na 004 (FR-018 no celular; FR-021: atalhos e "Alterar senha" saem da tela inicial) e na 008 (cabeçalho do app), apontando para esta spec;
  - wireframe de referência atualizado para V8 (moldura, Visão geral, folha "Mais", Configurações e Logs), mostrando ao usuário antes de gravar.
- [X] T038 README/CLAUDE.md: rota `/api/logs`, módulo `app/logs`, moldura (`menu.ts`, `AppShell`) e trava 009.
- [X] T039 Revisão de segurança da superfície nova (`/api/logs`: perfil, 422 sem eco, sem segredo no `detail`) e registro em `evidence.md`.

### Tests

- [X] T040 Celular real, recomendação e não gate: área segura da barra inferior e do ＋. Registrar em `evidence.md` ou deixar como pendência em `.planning/backlog.md`. **Não testado em aparelho; registrado como pendência no backlog.**
- [X] T041 (descoberta na T035) Rolagem lateral a 200 %: tabela de Contas em 1024 px (causada pela barra lateral) e, a pedido do usuário, Perfis de acesso em 320/390 px e filtro de Contas em 320 px (anteriores à 009).

### Critério de Conclusão

5 contratos verdes e travas 001–009 íntegras; Vitest, pytest (com PostgreSQL), E2E (área e landing), typecheck, lint, ruff e build verdes; capturas em `screenshots/e2e/` conferidas com os prints aprovados; documentação e backlog atualizados.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: E2E de acesso atualizados (`support.ts`, `session`, `manage`, `audit`, `residents`; `residents-mobile` não precisou mudar, o "Sair" dele é o link do passo a passo) e novo `shell.spec.ts`; correções de rolagem (T041); emendas na 004 (FR-018, FR-021) e na 008; wireframe V8 aprovado e gravado; README e CLAUDE.md; revisão de segurança em `evidence.md`.
Contrato: 3/3 Vitest e 2/2 pytest verdes; travas 001–009 íntegras.
Testes executados: `typecheck`, `lint`, `build`; Vitest 302/302; pytest com `TEST_DATABASE_URL` 447 ok, 3 falhas conhecidas (R-007), 0 pulados; ruff; `test:e2e:access` (porta 8770) 76 ok e 17 pulados por largura; `test:e2e` da landing 54/54; imagem Docker local sem e com banco. Evidências de 001–008 devolvidas ao estado anterior aos testes, conferidas por SHA-256 (sem `git checkout`).
Pendências: celular real (área segura) não testado; 3 testes de `test_release_script.py` só falham no Windows e precisam ser conferidos no CI; nada commitado nem publicado.

## Checklist de Release

- [X] Phase 0 concluída (linha de base, trava no CI, nome da marca decidido)
- [X] Phase 1 concluída (US1)
- [X] Phase 2 concluída (US2)
- [X] Phase 3 concluída (US3)
- [X] Phase 4 concluída (US4)
- [X] Phase 5 concluída (Polish)
- [X] Todos os testes de contrato verdes e `check-contract-tests` íntegro para 001–009
- [X] Nenhuma migração nova; nenhum recurso de nuvem criado; prévia só com dados fictícios
- [X] Telas conferidas com o protótipo aprovado (390/1024/1440) e sem rolagem lateral a 200%
- [X] Emendas 004/008 e wireframe atualizados (FR-022)
- [X] Publicação na prévia só com autorização do usuário (push em `main`): nada foi publicado

## Phase 6: Convergence

Achados do `sdd-converge` de 2026-12-08, sobre o commit `4582ff1`.

- [X] T042 (FR-011, US1 — HIGH, parcial) Manter "Sair" do rodapé da barra lateral sempre à vista em telas baixas: rodapé fixo e o menu rolando quando faltar altura (`frontend/src/styles/access.css`, `.app-side`). Medido fora da tela em 1366×657 e 1280×600 (telas de Configurações), 1024×650 e 1180×700 (todas). Sem mudança visual quando há altura. Acrescentar a verificação em `shell.spec.ts`.
- [X] T043 (SC-001 — MEDIUM, contradiz) Decidir com o usuário: no PC, Perfis de acesso, Logs e Alterar senha ficam a 2 cliques (desenho aprovado em US1/AC4 e AC6), e o SC-001 diz 1. Ajustar o texto do SC-001 (recomendado) ou mudar o desenho, com protótipo e aprovação.
- [X] T044 (FR-005 — LOW, parcial) Com residentes desligados, o acesso direto a `/app/equipe/visibilidade` não deve mostrar a aba "Perfis de acesso" nem só um erro de carregamento (`AccessApp.tsx`, `VisibilityPage.tsx`).
- [X] T045 (FR-020, SC-006 — LOW, divergência) Obter a confirmação do usuário para as diferenças do protótipo: "— → usuário" em "Entrada recusada"; "Anterior" e "Próxima" nas pontas do paginador; etiqueta "Período: todo" no celular.
- [X] T046 (descoberta na T042; FR-019, FR-020) Filtros de Logs: o campo de data passava da coluna e encostava no "Filtrar" (1180 px); o tablet usava colunas diferentes do protótipo. Agora três colunas no tablet e uma linha no PC (`access.css`).

### Critério de Conclusão

"Sair" visível sem rolar em 1366×657, 1280×600, 1024×650 e 1180×700; decisões de T043 e T045 registradas em `evidence.md`; contratos verdes e trava 009 íntegra.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: menu compacto abaixo de 760 px de altura, rodapé sempre à vista e item atual trazido à área visível (T042, opção B aprovada); endereço de Perfis de acesso sem residentes leva a Contas (T044); SC-001 ajustado (T043); diferenças de Logs aprovadas (T045); filtros de Logs corrigidos (T046).
Contrato: 3/3 Vitest e 2/2 pytest verdes; travas 001–009 íntegras.
Testes executados: `typecheck` e `lint` limpos; Vitest 304/304; `build`; `test:e2e:access` (porta 8770) 77 ok e 19 pulados por largura, na terceira rodada completa (1ª: o teste novo exigia o subitem que o trilho esconde, e revelou que o código tentava rolar até ele; ajustes de tolerância de fração de pixel numa rodada parcial). Backend não mudou: só os 2 contratos pytest foram repetidos.
Pendências: as evidências de 001–008 sobrescritas pelo E2E continuam modificadas no diretório de trabalho (a restauração por `git checkout` foi bloqueada; fica com o usuário). Celular real continua não testado.

## Phase 7: Convergence

Achados do segundo `sdd-converge` de 2026-12-08, sobre o diretório de trabalho depois da Phase 6. Os três só aparecem com o texto ampliado; no tamanho normal as telas não devem mudar.

- [X] T047 (FR-019, Constitution IV — MEDIUM, parcial) Filtros de Logs legíveis com texto a 200 %: campos com altura que acompanha o texto (hoje `height: var(--bl-touch-target)` em `.logs-filters :where(input, select)` corta o valor) e datas inteiras no PC (as seis colunas deixam "mm/dc"; voltar a três quando não couberem), em `frontend/src/styles/access.css`.
- [X] T048 (Edge case "Zoom de 200 % e texto ampliado" — MEDIUM, parcial) "Ver página institucional" e "Sair" inteiros na barra de ícones (768–1199 px) com texto a 200 % (`.app-side-foot`).
- [X] T049 (mesmo edge case — LOW, parcial) Barra inferior do celular sem quebrar "Residentes" em "Residente / s" com texto a 200 % (`.app-bottom`).
- [X] T050 (descoberta na T047; FR-019, mesmo edge case) Abas de Configurações: a atual ficava fora da vista no celular a 200 % e "Logs" saía cortado em 320 px no tamanho normal. As abas quebram linha quando não cabem e têm menos espaço lateral até 360 px.

### Critério de Conclusão

Com o texto a 200 %, nenhum rótulo ou valor cortado nos filtros de Logs (390, 1024, 1366 px), no rodapé da barra de ícones (1024 px) e na barra do celular (390 px), com verificação de corte (não só de rolagem) em `shell.spec.ts`; no tamanho normal, capturas iguais às atuais; contratos verdes e trava 009 íntegra.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito: filtros de Logs com altura em rem e colunas que diminuem com o texto (T047); rodapé da barra de ícones quebra o texto (T048); barra do celular alarga a coluna do rótulo longo (T049); abas de Configurações (T050). Tudo em `access.css`.
Contrato: 3/3 Vitest e 2/2 pytest verdes; travas 001–009 íntegras.
Testes executados: verificação nova de corte em `shell.spec.ts`, vista vermelha antes da correção; `typecheck`, `lint`, `build`; Vitest 304/304; `test:e2e:access` (porta 8770) 78 ok e 21 pulados por largura.
Diferenças no tamanho normal (o critério pedia "iguais"): em 1200 px a data aparecia sem o último caractere e as colunas de data ficaram mais largas; em 320 px "Logs" saía cortado e agora cabe; em 1024 px há 2 px de diferença na altura das linhas dos filtros. Em 1366 px e no celular de 390 px as capturas ficaram idênticas.
Pendências: evidências de 004/006/007/008 sobrescritas pelo E2E seguem modificadas no diretório de trabalho (com o usuário); celular real não testado.
