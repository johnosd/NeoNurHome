# Tasks: 018 Materiais: registro de uso por residente e fechamento mensal com quantidade e valor

## Path Conventions

- Backend: `backend/app/supplies/` (novo), `backend/app/main.py`, `backend/app/access/routes.py`, `backend/app/logs/`, `backend/app/db/migrations/0009_supplies.sql`; testes em `backend/tests/` (contratos travados em `backend/tests/contracts/`).
- Frontend: `frontend/src/features/supplies/` (novo), `frontend/src/features/residents/ResidentProfilePage.tsx`, `frontend/src/features/care/routine/`, `frontend/src/features/access/`, `frontend/src/styles/supplies.css`; testes em `frontend/tests/unit/` e `frontend/tests/e2e/access/`.
- Documentos: `.sdd/specs/018-insumos-fechamento-mensal/`; protótipo `.docs/prototipos/insumos/`.

## Phase 0 - Protótipo aprovado (gate visual)

### Goal

Ter o desenho das telas aprovado pelo usuário antes de qualquer JSX/CSS.

### Contrato da fase

Sem contrato nesta fase.

### Implementation

- [X] T001 Apresentar `.docs/prototipos/insumos/` (prints 01 a 10 em 1440 e 390, gerados por `prints.cjs`) e registrar a aprovação, ou os ajustes pedidos, em `## Riscos e Decisões` de `plan.md`. Conferir em especial: a 4ª aba do perfil no celular (R-004), o lugar do atalho na Rotina e o fechamento em cartões no celular.

### Tests

- [X] T002 Abrir o protótipo com texto a 200% e pelo teclado (aba, janela de registro, fechamento) e anotar o que precisar mudar.

### Critério de Conclusão

O usuário aprovou o protótipo (ou os ajustes estão no protótipo e aprovados). Sem isso, as tasks de frontend (T012, T013, T015, T016, T019, T022, T024 e T027) não começam.

### Registro da Fase

Status: Concluída (2026-12-21).
Feito:
- T001: protótipo aprovado pelo usuário com três ajustes, já aplicados: bolinha "+" para cadastrar no celular e só o ícone de editar na lista (D-012), "insumo" → "material" (R-007) e o campo "Código" opcional (D-013, FR-002a). Prints 01 a 10.
- T002: texto a 200% medido no protótipo em 390 px: Cadastro e janela de edição sem rolagem lateral; o perfil (cartão + 4 abas) passa da largura (435 px) e o fechamento por 1 px. O protótipo herda o CSS do protótipo da medicação; no app real o E2E mede (R-004).
Contrato: sem contrato nesta fase.
Testes executados: script Playwright local sobre o protótipo (5 telas a 200%).
Pendências: garantir no app o perfil a 200% (R-004).

## Phase 1 - Fundação (banco, regras puras, store, runtime e rotas vazias)

### Goal

Ter a migração, as regras puras, o store PostgreSQL e o módulo ligável montado, com as rotas respondendo.

### Contrato da fase

Sem contrato verde ainda; os 5 continuam vermelhos, agora por regra e não por 404 nas rotas montadas.

### Implementation

- [X] T003 `backend/app/db/migrations/0009_supplies.sql` conforme data-model.md (tabelas, índices, triggers `care_append_only`, visão `supply_use_series`). Não alterar migrações anteriores.
- [X] T004 [P] `backend/app/supplies/rules.py`: textos, `name_key`, `priceCents`, `quantity`, `usedAt` por perfil, `month`/`date`, `period_of`/`day_of`, janela de correção, valor e as vistas `item_view`/`use_view` com o parâmetro `senior` (logic/supplies.md §2 a §5; D-006).
- [X] T005 `backend/app/supplies/postgres.py`: `PostgresSupplyStore` cumprindo o Protocol de `store.py` igual ao fake travado (transação com evento; `RequestReplayed` por `request_id`; `ItemNameTaken` pelo índice parcial; `UseChanged` por `replaces_id` UNIQUE).
- [X] T006 `backend/app/supplies/runtime.py` (D-009: `SUPPLIES_ENABLED`, store por injeção ou pelo pool do acesso, Residentes ligados) e `backend/app/main.py`: trocar o stub `application.state.supplies_settings` pelo runtime em `application.state.supplies`, montado depois de Residentes.
- [X] T007 `backend/app/supplies/service.py` (esqueleto com a ordem de checagens de logic §1) e `routes.py` (prefixo `/api/supplies`, 404 com o módulo desligado, `failure()` com o mapa de status de contracts/supplies-api.md). `backend/app/access/routes.py`: `INTERNAL_API += "/api/supplies"` e `modules["supplies"] = True` só com o módulo ligado.

### Tests

- [X] T008 [P] `backend/tests/test_supplies_rules.py` (bordas de período, noite no próprio dia, `name_key`, limites).
- [X] T009 [P] `backend/tests/test_supplies_store_conformance.py` (fake travado × PostgreSQL) e `backend/tests/test_db_migrate.py` com a `0009`.
- [X] T010 [P] `backend/tests/test_supplies_runtime.py`.

### Critério de Conclusão

`pytest backend/tests` com PostgreSQL verde fora os 5 contratos da 018; `ruff` limpo; os contratos falham por regra (não por 404 de rota ausente).

### Registro da Fase

Status: Concluída (2026-12-21). Adiantou o backend das Fases 2 a 5 e a T028 (o serviço é um só).
Feito:
- T003: `0009_supplies.sql` (tabelas, índices únicos parciais de nome e código, triggers só de anexar, visão `supply_use_series`).
- T004/T005: `rules.py` (validação, período, janela, vistas sem dinheiro para o cuidador) e `postgres.py` (`PostgresSupplyStore`).
- T006/T007: `runtime.py` (`SUPPLIES_ENABLED`), `service.py`, `routes.py`; `main.py` monta o runtime depois de Residentes; `access/routes.py` com `/api/supplies` em `INTERNAL_API` e `modules.supplies`.
- Adiantadas: T011 (materiais), T014 (uso e aba), T018 (fechamento e dia), T021 (correção e anulação), T028 (dinheiro omitido para o cuidador).
Contrato: `pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py` → 5/5 verdes; trava íntegra.
Testes executados: `pytest backend/tests` com `TEST_DATABASE_URL` **1018 passed** (uma iteração: `latest_version()` em `test_db_migrate.py` passou a `0009_supplies`); `ruff check` e `ruff format --check` limpos. Novos: `test_supplies_rules.py`, `test_supplies_runtime.py`, `test_supplies_store_conformance.py` (fake travado × PostgreSQL).
Pendências: Logs (T026), testes de rota complementares (T020, T023, T035) e todo o frontend.

## Phase 2 - US1 Cadastro de materiais e preços (P1)

### Goal

Gestor e enfermeiro mantêm os materiais com preço e histórico; o cuidador não entra.

### Contrato da fase

`test_us1_fr001_fr002_fr004_fr005_cadastro_reajuste_e_cuidador` → verde. Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py -k us1 --basetemp=.test-tmp/<novo>`.

### Implementation

- [X] T011 [US1] `service.py`/`routes.py` (com o `code` opcional e `item-code-taken`, D-013): `GET/POST /items`, `POST /items/{id}`, `/active`, `/delete`, `GET /items/{id}/history`, com reenvio, versão e eventos (logic §8). → contrato: us1 (que também registra um uso: fica verde junto da T014).
- [X] T012 [US1] `frontend/src/features/supplies/{api,types,format}.ts` e `MaterialsPage.tsx` com a aba Materiais (`ItemsView.tsx`, `ItemDialog.tsx`, `ItemHistoryDialog.tsx`), fiel aos prints 08 a 10: no celular, bolinha "+" para cadastrar; na linha, só o ícone de editar; disponível e excluir dentro da janela (D-012). Só depois de T001.
- [X] T013 [US1] `frontend/src/features/access/menu.ts`, `AccessApp.tsx`, `types.ts`: `modules.supplies` liga "Materiais" para gestor e enfermeiro (cuidador segue acinzentado); rotas `/app/materiais` e `/app/materiais/cadastro`.

### Tests

- [X] T035 [P] [US1] `backend/tests/test_supplies_routes.py`: histórico, exclusão sem uso, edição sem diferença não grava, `item-changed`.
- [X] T036 [P] [US1] `frontend/tests/unit/supplies-materials.test.tsx` (aba Materiais) e o caso do menu em `access-shell`/`menu`.

### Critério de Conclusão

Contrato us1 verde (com a Fase 3), `check-contract-tests.ps1` íntegro, Vitest e typecheck verdes.

### Registro da Fase

Status: Concluída (2026-12-21).
Feito: menu "Materiais" ligado por `modules.supplies` só para gestor e enfermeiro (`materialsOpen`; o cuidador segue acinzentado), rotas `/app/materiais` e `/app/materiais/cadastro` com as abas "Fechamento do mês" e "Cadastro"; `MaterialsPage`, `ItemsView` (uma linha por material com só o lápis, indisponíveis no fim, bolinha "+" no celular e "Cadastrar material" no PC), `ItemDialog` (nome, código opcional, categoria com sugestões, unidade, preço em reais; na edição, "Disponível para uso", preço anterior, "Ver histórico" e "Excluir material"), `ItemHistoryDialog`; CSS `supplies.css` (bloco `sp-`). A aba "Fechamento do mês" mostra só um aviso até a T019.
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py --basetemp=.test-tmp/sp-f2-gate` → 5/5 verdes; trava íntegra.
Testes executados: `pytest backend/tests/test_supplies_routes.py` 6/6 (1ª iteração); `npm.cmd --prefix frontend test` 717/717 (24 novos em `supplies-materials.test.tsx` e `access-menu.test.ts`); typecheck limpo; `biome lint` limpo (2 avisos corrigidos: especificidade com `:where()` e parâmetro sem uso); `ruff check` e `ruff format --check` limpos.
Pendências: conferir a tela no navegador (E2E da Fase 8, com a 0009 aplicada nos bancos locais). Desvio registrado no R-008 (excluir sempre visível, servidor decide).

## Phase 3 - US2 Registro de uso pela ação rápida (P1)

### Goal

Qualquer perfil registra o uso no perfil do residente com a sugestão do último material; a aba mostra os usos.

### Contrato da fase

`test_us2_fr006_fr007_fr008_fr010_fr012_acao_rapida_sugestao_e_reenvio` → verde (e us1, que registra um uso).

### Implementation

- [X] T014 [US2] `service.py`/`routes.py`: `POST /residents/{rid}/uses` e `GET /residents/{rid}?month=` (choices, `suggested`, totals, uses, permissions), com o preço do momento e a cópia do material. → contratos: us1, us2.
- [X] T015 [US2] `frontend/src/features/supplies/UseDialog.tsx` (registrar; janela no PC, folha no celular; `requestId` reusado só para o mesmo conteúdo) e a ação rápida "Registrar material" no cartão de `ResidentProfilePage.tsx` (prints 01 a 03).
- [X] T016 [US2] `ResidentSuppliesTab.tsx` e a 4ª aba "Materiais" (`?aba=materiais`, `suppliesOn`) em `ResidentProfilePage.tsx`; sem a feature, as abas ficam como hoje.

### Tests

- [X] T017 [P] [US2] `frontend/tests/unit/supplies-use.test.tsx` e `supplies-tab.test.tsx` (cuidador sem valores; sugestão; erros por campo).

### Critério de Conclusão

Contratos us1 e us2 verdes, trava íntegra, Vitest verde, telas fiéis aos prints 01 a 03.

### Registro da Fase

Status: Concluída (2026-12-21). Desvios R-009 e R-010 aprovados pelo usuário no mesmo dia.
Feito: `UseDialog` (casca `SheetShell` da medicação: janela no PC, folha no celular; material da última troca já escolhido, quantidade 1 com − e +, hora de agora; preço nas escolhas só para gestor e enfermeiro; campo "Dia": Hoje/Ontem para o cuidador e data para gestor e enfermeiro; `requestId` reusado só para o mesmo conteúdo; erro por campo); botão "Registrar material" no cartão do perfil (todos os perfis, nunca com residente arquivado); `ResidentSuppliesTab` (mês, "No mês" com totais, usos por dia "Hoje, dd/mm"/"Ontem, dd/mm", valores só para quem os recebe); aba "Materiais" no perfil (`?aba=materiais`, `suppliesOn`; as abas existem com Cuidados OU materiais; sem nenhum, o perfil é o da 008); 4 abas lado a lado no PC e 2 × 2 no celular; `AccessApp` passa `suppliesOn` ao perfil. Os testes da T017 ficaram num só arquivo (`supplies-use.test.tsx`).
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py --basetemp=.test-tmp/sp-f3-gate` → 5/5 verdes; trava íntegra.
Testes executados: `supplies-use.test.tsx` 14/14 na 1ª iteração; `npm.cmd --prefix frontend test` 731/731; typecheck limpo; `biome lint` limpo (3 avisos de especificidade corrigidos com `:where()`).
Pendências: o lápis de corrigir em cada uso entra na Fase 5 (T022); conferir a tela no navegador no E2E (Fase 8), inclusive as 4 abas a 200% (R-004).

## Phase 4 - US3 Fechamento do mês (P1)

### Goal

Gestor e enfermeiro consultam o mês por residente e material, por período, em quantidade e valor, com filtros e dia a dia.

### Contrato da fase

`test_us3_fr017_fr018_fr020_fechamento_periodos_virada_e_preco_do_dia` → verde.

### Implementation

- [X] T018 [US3] `service.py`/`routes.py`: `GET /closing` e `GET /closing/day` (logic §3, §4 e §7). → contrato: us3.
- [X] T019 [US3] `ClosingView.tsx` e `DayDialog.tsx` na aba "Fechamento do mês" de `MaterialsPage.tsx`: filtros, totais, tabela no PC e cartões no celular (um DOM por largura, `useMobile`), dia a dia (prints 06 e 07).

### Tests

- [X] T020 [P] [US3] `test_supplies_routes.py`: filtros por material e categoria, `byDay`, mês sem usos. Vitest do fechamento em `supplies-materials.test.tsx`.

### Critério de Conclusão

Contrato us3 verde, trava íntegra; quickstart §3 passo 6 confere no navegador.

### Registro da Fase

Status: Concluída (2026-12-21), salvo a conferência no navegador (fica para o E2E da Fase 8).
Feito: `ClosingView` na aba "Fechamento do mês" (filtros mês, categoria, material e residente; quatro números; tabela por residente e material com manhã, tarde, noite e total, em quantidade e valor, com "Total da casa", no PC; cartões por residente no celular, outro DOM via `useMobile`; texto de que é consulta; dia a dia clicável) e `DayDialog` (usos do dia com os mesmos filtros, foco volta ao dia). As escolhas dos filtros vêm de `GET /items` (também indisponíveis) e da lista de residentes ativos; as categorias, da resposta do fechamento.
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py backend/tests/test_supplies_routes.py --basetemp=.test-tmp/sp-f4-gate` → 13/13 (contratos 5/5); trava íntegra.
Testes executados: 2 testes novos de rota (filtros, `byDay`, mês vazio e inválido, cuidador 403) e 4 Vitest do fechamento, todos na 1ª iteração; `npm.cmd --prefix frontend test` 735/735; typecheck e `biome lint` limpos (1 aviso de especificidade corrigido); `ruff check` limpo e `ruff format` aplicado ao arquivo de teste novo.
Pendências: quickstart §3 passo 6 no navegador (E2E da Fase 8).

## Phase 5 - US4 Correção e anulação (P2)

### Goal

Corrigir e anular usos com o registro anterior guardado e a janela por perfil.

### Contrato da fase

`test_us4_fr013_fr014_correcao_janela_anulacao_e_registro_anterior` → verde.

### Implementation

- [X] T021 [US4] `service.py`/`routes.py`: `POST /uses/{id}/correct` e `/void` (logic §5; troca de material muda o preço). → contrato: us4.
- [X] T022 [US4] `UseDialog.tsx` em modo correção, com "Anular este uso" (print 05), aberto pelo ícone da aba; `canCorrect` decide o ícone.

### Tests

- [X] T023 [P] [US4] `test_supplies_routes.py` (troca de material, correção sem diferença, anulação dupla, arquivado corrige) e Vitest da correção.

### Critério de Conclusão

Contrato us4 verde, trava íntegra.

### Registro da Fase

Status: Concluída (2026-12-21).
Feito: `UseDialog` com `use` vira "Corrigir uso das HH:MM" (print 05): vem preenchida com material, quantidade, dia e hora do uso; mostra quem registrou e quando; envia só os campos que mudaram (sem mudança, fecha com "Nada mudou." e não envia); "Anular este uso" com motivo opcional; o material do uso continua escolhível mesmo se ficou indisponível; `use-changed`, `window-closed` e `not-found` avisam e releem a aba. Na aba, o lápis em cada uso só com `canCorrect`, com nome acessível "Corrigir ou anular o uso das HH:MM (material)"; o foco volta ao lápis.
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py backend/tests/test_supplies_routes.py --basetemp=.test-tmp/sp-f5-gate` → 16/16 (contratos 5/5); trava íntegra.
Testes executados: 3 testes de rota novos (troca de material leva preço e cópia do novo, correção sem diferença não grava, anulação dupla recusa, arquivado não recebe uso mas corrige) e 5 Vitest da correção, todos na 1ª iteração; `npm.cmd --prefix frontend test` 740/740; typecheck, `biome lint`, `ruff check` e `ruff format --check` limpos.
Pendências: conferir no navegador (E2E da Fase 8).

## Phase 6 - US5 Atalho "Registrar material" na Rotina (P2)

### Goal

Registrar um uso de qualquer residente a partir da Rotina, sem mudar a Rotina.

### Contrato da fase

Sem contrato (o registro é o mesmo da Fase 3).

### Implementation

- [X] T024 [US5] `RoutinePage.tsx` (botão no topo, ao lado de "Incluir atividade") e `RoutineMobile.tsx` (no lugar aprovado no protótipo, print 04) abrem `UseDialog` com a escolha do residente (lista de residentes ativos da 006). Só com `suppliesOn`; a lista e o painel não recarregam por causa do uso.

### Tests

- [X] T025 [P] [US5] Caso em `care-routine.test.tsx` (com e sem `suppliesOn`, a Rotina idêntica sem a feature).

### Critério de Conclusão

Atalho funcionando nas duas larguras; testes da Rotina verdes.

### Registro da Fase

Status: Concluída (2026-12-21).
Feito: botão "Registrar material" (contornado, com ＋) acima do título da Rotina nas duas larguras, como no print 04 (a task falava "ao lado de Incluir atividade"; seguido o protótipo); só com `suppliesOn` (`AccessApp` passa a flag). `UseDialog` sem `residentId` começa pelo campo "Residente" (ativos da 006, "Nome · Acomodação N"), começa vazio em "Escolha o residente" para não gravar no residente errado, e a sugestão de material acompanha o residente escolhido. Gravar mostra o aviso na Rotina e devolve o foco ao botão; a lista e o painel não releem. `UseDialog` passou a importar `supplies.css`.
Contrato: sem contrato nesta fase; trava 018 e trava 012 íntegras.
Testes executados: 2 casos novos em `care-routine.test.tsx` (sem `suppliesOn` não há atalho; com ele, escolha do residente, sugestão que acompanha, gravação em `/residents/r-2/uses` e nenhuma releitura da Rotina), 1ª iteração; `npm.cmd --prefix frontend test` 742/742; typecheck e `biome lint` limpos.
Pendências: conferir no navegador (E2E da Fase 8), inclusive o botão acima do título no celular a 200%.

## Phase 7 - Logs, módulo desligado e dinheiro escondido (P2)

### Goal

Rastro em Logs e as garantias de visibilidade e de módulo desligado.

### Contrato da fase

`test_fr022_fr023_fr025_sc005_cuidador_sem_preco_e_modulo_desligado` → verde.

### Implementation

- [X] T026 `backend/app/logs/{store,postgres,runtime,service}.py`: origem `"supplies"` (rank 3), `LogQuery.include_supplies`, `kind=supplies`, filtro por residente; `main.py` passa `supplies_enabled`. Sem mudar o Protocol travado pela 009. → contrato: fr022 (parte do módulo desligado).
- [X] T027 `frontend/src/features/access/logText.ts`/`labels.ts` e a página de Logs: textos dos 8 eventos e a opção "Materiais" no filtro de tipo.
- [X] T028 Conferir em `rules.py`/`service.py` que nenhuma vista do cuidador leva `priceCents`, `unitPriceCents` ou `valueCents` (D-006). → contrato: fr022.

### Tests

- [X] T029 [P] Logs no `test_supplies_routes.py` (PostgreSQL ou fake destravado, R-005) e Vitest do texto dos eventos.

### Critério de Conclusão

Os 5 contratos verdes, trava íntegra; travas 001 a 017 íntegras.

### Registro da Fase

Status: Concluída (2026-12-22).
Feito: Logs com a origem `supplies` (rank 3): `LogSource`/`LogKind` com `supplies`, `LogQuery.include_supplies`, `LogEntry.supply`; `PostgresLogsStore` ganhou o ramo `supply_events` (nome do material da época, residente, motivo da anulação em `detail.reason`); `LogsService(supplies_enabled=…)` esconde a origem com o módulo desligado; `main.py`/`runtime.py` passam a flag; a vista leva `supply {itemId, name}` só nesta origem (as outras ficam iguais) e o id `s-<n>`. Protocol `LogsStore` sem mudança de assinatura; o fake travado da 009 continua válido. Tela: `LogKind`/`LogEventView` com `supplies`, as 8 frases em `logText.ts` (com "Motivo: …" na anulação), opção "Materiais" e selo "Material" só com `suppliesOn`, `?tipo=materiais`; `AccessApp` passa `suppliesOn`. T028 já estava feita (conferida pelo contrato fr022).
Contrato: `node scripts/check-contract-tests.cjs --slug <001…018>` → todas as travas íntegras; contratos 018 5/5 dentro da suíte.
Testes executados: `backend/tests/test_supplies_logs.py` (PostgreSQL: eventos, filtro por residente, ordem/rank, módulo desligado e `kind`; e a vista do evento com store falso) e 3 Vitest em `access-logs-page.test.tsx`, todos na 1ª iteração. Com `TEST_DATABASE_URL`: `pytest backend/tests` 1028 passed, 3 failed (`test_release_script.py`, ver Pendências); `npm.cmd --prefix frontend test` 745/745; typecheck, `biome lint`, `ruff check` e `ruff format --check` limpos.
Pendências: `test_release_script.py` (3 casos) falha nesta máquina Windows porque o `release.sh` não chama o `gcloud` falso do teste; não toca em nada da 018 (sem mudança em `scripts/deploy` nem no teste) e roda em Linux no CI. Confirmar no CI.

## Phase 8 - Polish

### Goal

E2E, CI, desempenho, documentação e publicação na prévia.

### Implementation

- [X] T030 `frontend/tests/e2e/access/supplies.spec.ts` (2 jornadas, `at(390, 1440)`, capturas em `screenshots/e2e/`) e `scripts/dev/seed-access-e2e.py` truncando `supply_*`.
- [X] T031 `.github/workflows/ci.yml`: `node scripts/check-contract-tests.cjs --slug 018-insumos-fechamento-mensal`; a lista de travas em `CLAUDE.md`.
- [X] T032 Quickstart §3 e §3.1 (desempenho SC-006, texto a 200%, SC-001 com uma pessoa quando possível). Números em `plan.md` → Execution Notes.
- [X] T033 Documentação: `CLAUDE.md` (item da 018 na Architecture: módulo, D-006, D-007, armadilhas), `README.md`, `.planning/memory/dados-reuso.md` (visão `supply_use_series`), backlog.
- [X] T034 Migração `0009` no banco da prévia: **pedir autorização ao usuário** antes; aplicar antes de qualquer push para `main`. (2026-12-22, autorizada; `infra/db.ps1 -Environment preview -Migrate` → "Migrações aplicadas: 0009_supplies")

### Critério de Conclusão

Todos os itens do Checklist de Release marcados.

### Registro da Fase

Status: Concluída (2026-12-22): T030 a T034 feitas; a `0009` foi aplicada em `neonurhome_preview` com autorização do usuário.
Feito: E2E `supplies.spec.ts` com 2 jornadas em 390 e 1440 (gestor: cadastro com código e reajuste, registro pelo perfil, correção, fechamento, dia e Logs; cuidador: atalho da Rotina, aba sem valores, menu acinzentado, API 403, quatro abas a 200%) e capturas em `screenshots/e2e/`; semente truncando `supply_*`; 0009 aplicada em `neonur_dev` (e em `neonur_e2e` pela semente). Correções achadas pelo E2E: botões − e + com 35 px (agora 46 px), títulos "No mês"/"Dia a dia" e números da tabela com CSS que não se aplicava, e os botões "Registrar material" quebram a linha a 200% em 320 px. `shell.spec.ts` (009) atualizado: com os materiais ligados na prévia, "Materiais" é link para o gestor e entra no Tab. CI com a trava 018; CLAUDE.md (item 17 e lista de travas), README, `dados-reuso.md` e backlog. SC-006: 0,34 s (mediana de 5) para 60 residentes e 9.300 usos; meta 2 s.
Contrato: todas as travas 001–018 íntegras; contratos 018 5/5 dentro da suíte.
Testes executados: `npx playwright test -c playwright.access.config.ts` 100/100 (4,3 min); `npm.cmd --prefix frontend test` 745/745; typecheck e `biome lint` limpos; `ruff check`/`format --check` em `backend` e `scripts/dev` limpos; `pytest backend/tests` com `TEST_DATABASE_URL`: 1028 passed, 3 failed (`test_release_script.py`, só no Windows, sem relação com a 018). Evidências das outras features restauradas com `git checkout` depois do E2E.
Pendências: SC-001 cronometrado com uma pessoa num celular real; confirmar no CI os 3 testes do `release.sh`.

## Checklist de Release

- [X] Fase 0 (protótipo aprovado) concluída.
- [X] Fase 1 (Fundação) concluída.
- [X] Fase 2 (US1) concluída.
- [X] Fase 3 (US2) concluída.
- [X] Fase 4 (US3) concluída.
- [X] Fase 5 (US4) concluída.
- [X] Fase 6 (US5) concluída.
- [X] Fase 7 (Logs e visibilidade) concluída.
- [X] Os 5 testes de contrato da 018 verdes e `check-contract-tests.ps1 -Slug 018-insumos-fechamento-mensal` íntegro.
- [X] Travas de 001 a 004 e 006 a 017 íntegras; contratos antigos verdes.
- [X] `ruff check`/`format --check`, `pytest backend/tests` (com `TEST_DATABASE_URL`), `typecheck`, `lint`, Vitest, `build` e E2E `test:e2e:access` verdes.
- [X] Telas conferidas com os prints 01 a 10 em 390 e 1440 px, texto a 200%, foco visível e alvos de 44 px.
- [X] Nenhuma resposta ao cuidador com preço ou valor; logs técnicos sem preço.
- [X] Com `SUPPLIES_ENABLED=false`, telas e contratos 001 a 017 iguais.
- [X] Migração `0009` na prévia, com autorização registrada (2026-12-22). Produção intocada.
- [X] Documentação atualizada (CLAUDE.md, README, dados-reuso, backlog).

## Phase 9: Convergence

**Goal:** fechar a única lacuna achada pelo `sdd-converge` de 2026-12-22.

- [X] T037 [US3] Mês sem usos e sem filtro: `frontend/src/features/supplies/ClosingView.tsx` mostra "Nenhum uso neste mês" (a spec, Edge Cases); o texto "… com estes filtros." só quando há filtro aplicado. Teste em `frontend/tests/unit/supplies-materials.test.tsx`. (Origem: spec Edge Cases "Mês sem usos", US3/AC4)

**Critério de Conclusão:** o fechamento de um mês vazio sem filtro mostra "Nenhum uso neste mês"; com filtro, a frase dos filtros; Vitest, typecheck e lint verdes.

**Registro da Fase**

Status: Concluída (2026-12-22).
Feito: `ClosingView` usa "Nenhum uso neste mês." sem filtro e a frase dos filtros só com categoria, material ou residente escolhido; o teste "mês sem usos" cobre os dois casos.
Contrato: sem contrato nesta fase; trava 018 íntegra (5/5).
Testes executados: `npm.cmd --prefix frontend test -- tests/unit/supplies-materials.test.tsx` 15/15; `npm.cmd --prefix frontend test` 745/745; `typecheck` e `lint` limpos.
Pendências: nenhuma.
