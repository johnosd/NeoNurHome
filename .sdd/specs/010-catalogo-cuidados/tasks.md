# Tasks: Catálogo de cuidados e menu Cuidados

## Path Conventions

- Backend: `backend/app/care/` (pacote novo), `backend/app/access/routes.py`, `backend/app/logs/`, `backend/app/main.py`, migração `backend/app/db/migrations/0003_care.sql`.
- Testes backend: `backend/tests/` (pytest; contratos travados em `backend/tests/contracts/`; fixtures em `backend/tests/fixtures/`).
- Frontend: `frontend/src/features/care/` (novo), `frontend/src/features/access/`, `frontend/src/styles/care.css`.
- Testes frontend: `frontend/tests/unit/` (Vitest), `frontend/tests/e2e/access/` (Playwright, `test:e2e:access`).
- Protótipo e capturas: `.docs/prototipos/catalogo-cuidados/`; evidências: `.sdd/specs/010-catalogo-cuidados/evidence.md` e `screenshots/`.
- `[P]` = pode correr em paralelo; `[USn]` = história.

## Phase 1 - Preparação e gate visual

### Goal

Ter a estrutura das telas aprovada, a migração e a fixture de regras prontas antes de qualquer código de tela ou de regra.

### Contrato da fase

Nenhum (os contratos começam na Phase 2).

### Implementation

- [X] T001 Abrir o wireframe (`.docs/design-system/wireframes/wireframes-casa-belotti.html`, rotas `#care-catalog` e `#care-template`) no navegador e anotar em `evidence.md` o que muda em relação a ele. As mudanças autorizadas são as da spec (Clarifications), e qualquer outra exige parar e perguntar.
- [X] T002 Protótipo HTML navegável com os tokens do design system em `.docs/prototipos/catalogo-cuidados/index.html`, cobrindo:
  - menu com Cuidados ativo e abas Rotina/Residente "Em breve";
  - lista (cards no celular, ＋ flutuante, Disponíveis/Indisponíveis, Ver campos, ⋯);
  - editor a 1440 (prévia lateral), 768 (Campos | Prévia) e 390 (lista compacta e folha do campo com etiquetas e grupo);
  - histórico.

  Capturas PNG em 390, 768 e 1440 ficam em `.docs/prototipos/catalogo-cuidados/prints/`.
- [X] T003 **Gate:** apresentar o protótipo ao usuário e só seguir com a aprovação explícita, registrada com data em `.sdd/specs/010-catalogo-cuidados/evidence.md`. Ajustes pedidos voltam a T002.
- [X] T004 [P] Criar `backend/app/db/migrations/0003_care.sql` conforme `data-model.md`: 4 tabelas, índice único parcial, índice de eventos e gatilhos só de anexar em versões e eventos.
- [X] T005 [P] Criar `backend/tests/fixtures/care_definition_cases_010.json` com entradas válidas e inválidas e `{field, reason}` esperados, cobrindo todos os motivos de `logic/catalog.md` §3 e a ordem das checagens.
- [X] T006 Atualizar `backend/tests/test_db_migrate.py` (linhas 57, 68 e 103) para a lista com `0003_care` (R-011).

### Tests

- [X] `test_db_migrate.py` com `TEST_DATABASE_URL` aplica a `0003_care`; os gatilhos recusam `UPDATE`/`DELETE` em `care_template_versions` e `care_events`.

### Critério de Conclusão

Protótipo aprovado e registrado (T003). A migração aplica num banco limpo e num banco com 0001 e 0002. A fixture existe. Nenhum código de tela foi escrito antes de T003.

### Registro da Fase

Status: Concluída (2026-12-08).
Feito:
- T001: o wireframe foi conferido e as divergências estão listadas em `evidence.md`.
- T002: protótipo `.docs/prototipos/catalogo-cuidados/index.html` e capturas em 390/768/1440, sem rolagem horizontal.
- T003: aprovado pelo usuário em 2026-12-08:
  - a situação sai do editor;
  - "faixa de referência" no lugar de "alerta";
  - Duplicar dentro do ⋯ no celular;
  - o selo "Modelo pronto" foi **recusado** e retirado.
- T004: `0003_care.sql`, aplicada em `neonur_dev` e `neonur_test`.
- T005: fixture `care_definition_cases_010.json` (6 válidos e 47 inválidos), com os geradores `@repeat`/`@fields`/`@options`. A chave repetida é checada ao fim de cada campo; um valor de tipo errado dá `invalid`.
- T006: `test_db_migrate.py` com `0003_care` e um caso novo dos gatilhos e do nome único parcial.

Contrato: sem contrato nesta fase. A trava continua íntegra: `check-contract-tests.ps1 -Slug 010-catalogo-cuidados` deu 5/5.
Testes executados: `$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'; .\.venv\Scripts\python.exe -m pytest backend/tests/test_db_migrate.py --basetemp=.test-tmp/p1mig1 -q` resultou em 11 passed.
Pendências: nenhuma.

## Phase 2 - US1 servidor: catálogo pronto, permissões e módulo (P1)

### Goal

Ter `/api/care/templates` funcionando para todos os perfis, com os 10 modelos prontos, o módulo informado no `/me`, as escritas recusadas para o cuidador e a API sob as regras do acesso.

### Contrato da fase

- `test_us1_fr002_fr004_fr033_fr034_sc002_catalogo_nasce_com_os_10_modelos_para_todos_os_perfis`
- `test_us1_ac5_fr004_constitution_i_cuidador_nao_altera_e_a_api_exige_sessao_e_origem`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k "us1" --basetemp=.test-tmp/<novo>`

### Implementation

- [X] T007 [US1] Implementar `backend/app/care/definitions.py`: `name_key`, `parse_definition`, `same_content`, `summarize` e `definition_view`, seguindo `logic/catalog.md` §3 e §4 (ordem das checagens e `reason`). → contratos us1, us2, us3
- [X] T008 [US1] Implementar `backend/app/care/seed.py` com o conteúdo exato do FR-034 (10 modelos), em chaves camelCase legíveis, passando por `parse_definition`. → contrato us1 (FR-034)
- [X] T009 [US1] Implementar `backend/app/care/service.py`: `_ready()` (semente uma vez por processo), views (`canDelete`, `permissions.canEdit`), `list_templates`, `get_template` e a recusa `forbidden` antes de ler o corpo nas escritas. → contratos us1
- [X] T010 [US1] Implementar `backend/app/care/runtime.py` (`CARE_ENABLED`, store injetado ou `PostgresCareStore(access.pool)`, relógio do acesso) conforme `logic/catalog.md` §1.
- [X] T011 [US1] Implementar `backend/app/care/routes.py`: as 9 rotas de `contracts/care-api.md`, tabela `STATUS` de erros, `503 care-unavailable` e rotas fixas antes das com `{id}`. → contratos us1
- [X] T012 [US1] `backend/app/access/routes.py`: `INTERNAL_API` ganha `"/api/care"`; `/me` devolve `modules: {care}` lendo `request.app.state.care`. → contratos us1
- [X] T013 [US1] Implementar `backend/app/care/postgres.py` (`PostgresCareStore`) cumprindo o Protocol e o fake travado:
  - transação por operação;
  - `FOR UPDATE` no modelo;
  - reenvio lido antes;
  - semente com marcador `ON CONFLICT DO NOTHING`;
  - `Decimal` ⇄ texto no jsonb;
  - `used = false`.
- [X] T014 [US1] `backend/app/main.py`: confirmar a ligação (já feita no stub) e passar `care.enabled` a `build_logs_runtime`.

### Tests

- [X] `backend/tests/test_care_definitions.py` roda a fixture `care_definition_cases_010.json`, mais `same_content`/`summarize`.
- [X] `backend/tests/test_care_seed.py` confere os 10 modelos campo a campo conforme o FR-034, com as chaves únicas.
- [X] `backend/tests/test_care_store_conformance.py` roda os mesmos cenários no `InMemoryCareStore` e no `PostgresCareStore` (com `TEST_DATABASE_URL`): semente única, inclusive com duas tarefas simultâneas e depois de excluir tudo.
- [X] `backend/tests/test_care_runtime.py` cobre `CARE_ENABLED` inválido, produção desligada por padrão e ausência de banco (503).

### Critério de Conclusão

`pytest ... -k us1` resulta em 2/2 verdes e `check-contract-tests.ps1 -Slug 010-catalogo-cuidados` fica íntegro. A conformidade passa no PostgreSQL (pulado não conta). A suíte backend completa fica sem regressão, salvo as 3 falhas antigas do R-008.

### Registro da Fase

Status: Concluída (2026-12-09).
Feito:
- T007: `definitions.py` (regras puras; espelho futuro em `definition.ts`).
- T008: `seed.py` com os 10 modelos do FR-034 e descrições só em Sinais vitais, Glicemia e Controle diário.
- T009: `service.py` com **todos** os casos de uso, adiantando o código de T022/T027/T032:
  - `_ready` com trava assíncrona;
  - `forbidden` antes do corpo;
  - id inválido vira `not-found`, para nunca chegar ao banco.
- T010: `runtime.py`.
- T011: `routes.py` com as 9 rotas. A sessão é conferida antes do módulo: sem sessão dá 401, mesmo com o módulo desligado.
- T012: `/me` com `modules.care`. **O login não muda**, porque o contrato 004 compara a resposta do login por igualdade.
- T013: `postgres.py` com o Protocol inteiro, adiantando T028 e a parte de store da T032. O `name_key` de cada versão é recalculado do nome daquela versão.
- T014: `build_logs_runtime(..., care)` e `LogsService(care_enabled=...)` com `include_care=False` quando o módulo está desligado. O campo `template` da visão de Logs e o ramo `care_events` no PostgreSQL ficam para a T033.

Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k us1 --basetemp=.test-tmp/p2us1` resultou em 2/2 verdes, com a trava íntegra.
- Como o serviço ficou completo, us2 e us3 também já passam; os dois serão reconferidos nas Phases 4 e 5.
- us4_us5 falha pelo motivo esperado (`KeyError: 'template'`, a T033).

Testes executados:
- `test_care_definitions.py`: 61 passed (a fixture inteira). Uma iteração corrigiu um erro do próprio teste, não do código.
- `test_care_seed.py`: 2 passed.
- `test_care_store_conformance.py` com `TEST_DATABASE_URL`: 21 passed, inclusive PostgreSQL e nada pulado. Cobre:
  - semente concorrente e semente depois de excluir tudo;
  - nome único;
  - reenvio;
  - conflito;
  - edições simultâneas;
  - exclusão lógica;
  - gatilhos.
- `test_care_runtime.py`: 8 passed.
- Suíte completa: `$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'; .\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/p2full1 -q` resultou em 544 passed e 4 failed: us4_us5 (Phase 6) e as 3 antigas do R-008.
- `ruff check` e `ruff format --check` limpos.
- Travas 002, 004, 006, 007, 008, 009 e 010 íntegras.

Pendências: nenhuma desta fase. Nas Phases 4 e 5, as tasks T022, T027 e T028 só precisam de conferência e dos testes delas, porque o código do servidor já existe.

## Phase 3 - US1 tela: menu, abas e lista do catálogo (P1)

### Goal

Fazer o menu "Cuidados" abrir o catálogo, com abas, busca, Disponíveis/Indisponíveis, Ver campos e Prévia, em celular, tablet e PC, como no protótipo aprovado.

### Contrato da fase

Nenhum novo. Os contratos travados das features 008 e 009 precisam continuar verdes (`npm.cmd --prefix frontend test -- tests/contracts`).

### Implementation

- [X] T015 [US1] `frontend/src/features/access/types.ts`: `Session.modules?: { care?: boolean }`.
- [X] T016 [US1] `frontend/src/features/access/menu.ts`:
  - `mainMenu(role, residentsOn, careOn = false)`;
  - `currentKey` reconhece `care`;
  - `showBottomBar` some no editor (`logic/editor.md` §1).
- [X] T017 [US1] `AccessApp.tsx`, `AppShell.tsx` e `MobileNav.tsx`: calcular `careOn` pela sessão, passá-lo ao menu e criar as rotas de `logic/editor.md` §1 (o redirecionamento de `/app/cuidados` inclusive). `routes.ts:titleFor` ganha os títulos novos.
- [X] T018 [P] [US1] `frontend/src/features/care/types.ts` e `api.ts`: tipos de `contracts/care-api.md`, cliente com erro tipado e `requestId` por intenção.
- [X] T019 [P] [US1] `frontend/src/features/care/definition.ts`: `normalize`, `validate` (espelho de `definitions.py`, com os mesmos `reason`) e mensagens pt-BR por `reason`.
- [X] T020 [US1] `frontend/src/features/care/CareTabs.tsx` (abas com Rotina e Residente desativadas, "Em breve") e `CatalogPage.tsx` (`logic/editor.md` §2), mais `frontend/src/styles/care.css` com os tokens.
- [X] T021 [US1] `frontend/src/features/care/FormPreview.tsx`: os 8 controles, `fieldset` por grupo e indicação de fora da faixa, sem rede (`logic/editor.md` §4).

### Tests

- [X] `frontend/tests/unit/care-definition.test.ts` roda a mesma fixture `backend/tests/fixtures/care_definition_cases_010.json`.
- [X] `frontend/tests/unit/access-menu.test.ts` cobre `careOn` ligado e desligado, `currentKey` e a barra inferior.
- [X] `frontend/tests/unit/care-catalog.test.tsx` cobre:
  - abas com contagem;
  - busca sem acento com anúncio;
  - cuidador sem ações de alteração;
  - estado vazio;
  - Ver campos;
  - Prévia sem `fetch` de escrita;
  - módulo desligado sem rota.

### Critério de Conclusão

Typecheck, lint e Vitest verdes, incluindo os contratos 001/003/005/007/008/009. A tela confere com o protótipo aprovado em 390, 768 e 1440 (captura comparada lado a lado em `evidence.md`).

### Registro da Fase

Status: Concluída 2026-12-09

Feito:
- `Session.modules`, `menu.ts` (`mainMenu(role, residentsOn, careOn)`, `modules(careOn)`, `currentKey` com `care`, barra inferior oculta no editor), rotas e títulos novos, `AppShell`/`MobileNav` com `careOn` (o tile "Cuidados" da folha "Mais" vira link).
- `features/care`: `types.ts`, `api.ts` (erro tipado e `requestId` por intenção), `definition.ts` (espelho de `definitions.py`), `format.ts`, `messages.ts`, `icons.ts`, `CareTabs`, `CatalogPage`, `FormPreview`, `PreviewDialog`, mais `styles/care.css` com os tokens.
- A tela segue o protótipo aprovado: sem selo "Modelo pronto", situação só pelo ⋯ e Duplicar dentro do ⋯ no celular ("Mínimo/Máximo de referência" entra no editor, Phase 4). Quem pode editar vem de `permissions.canEdit`; `Excluir` exige também `canDelete`.
- Rotas `novo`, `editar` e `historico` ainda não existem (Phases 4 e 5): os links já apontam para elas e, até lá, caem em "Página não encontrada".
- Defeito achado na captura real em 768 px e corrigido: o resumo de cada campo em "Ver campos" espremia o nome; abaixo de 1200 px a linha empilha.
- E2E novo `frontend/tests/e2e/access/care-catalog.spec.ts` (3 testes × 3 larguras), com capturas em `screenshots/e2e/`.

Contrato: sem contrato novo. Os contratos de tela das features 001/003/004/006/007/008/009 seguem verdes na suíte do Vitest e as travas 001, 003, 004, 006, 007, 008, 009 e 010 estão íntegras; o us4_us5 segue falhando como esperado (T033).

Testes executados:
- `npm.cmd --prefix frontend test` (de `J:\NeoNurHome`): 38 arquivos, 385 passed. Novos: `care-definition.test.ts` (a fixture inteira), `care-catalog.test.tsx` (17) e 4 casos em `access-menu.test.ts`.
- `npm.cmd --prefix frontend run typecheck` e `run lint` sem erros nem avisos; `run build` ok.
- `$env:E2E_ACCESS_PORT='8791'; npx.cmd playwright test -c playwright.access.config.ts tests/e2e/access/care-catalog.spec.ts`: 9 passed (390, 768 e 1440). Antes disso, 3 iterações: uma asserção minha (a frase aprovada "Use um modelo pronto" casava com a busca pelo selo), um helper usado errado e o defeito de layout em 768 acima.
- A porta 8767 estava ocupada; o E2E usa `E2E_ACCESS_PORT`. O reporter regravou `.sdd/specs/004-acesso-equipe/e2e-results.json`; foi restaurado com `git checkout`.

Pendências: a ordem da lista é por nome (como o contrato da API), não pela ordem do wireframe; o protótipo usava a ordem do wireframe.

## Phase 4 - US2: criar um modelo (P1)

### Goal

Gestor e enfermeiro criam modelos com os 8 tipos e prévia ao vivo, com erros levando o foco ao campo e a proteção contra perder alterações.

### Contrato da fase

- `test_us2_fr010_fr011_fr012_fr013_fr014_fr015_criar_modelo_com_8_tipos_e_recusar_o_invalido`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k "us2" --basetemp=.test-tmp/<novo>`

### Implementation

- [X] T022 [US2] `service.create`: valida o `requestId` (UUID); faz o reenvio pelo `RequestReplayed` (`200`, mesmo modelo); `NameTaken` vira `409 name-taken`; `DefinitionError` vira `400 invalid-field {field, reason}`. → contrato us2
- [X] T023 [US2] `frontend/src/features/care/TemplateEditorPage.tsx`: rascunho em memória, `useUnsavedChanges`, layout por largura (D-011), barra de salvar em `rem`, salvar com `requestId` por intenção, mapeamento de erros com foco (`logic/editor.md` §3).
- [X] T024 [P] [US2] `FieldList.tsx` e `FieldEditor.tsx` (sanfona no PC/tablet), `FieldSheet.tsx` (tela própria no celular, "Concluir", foco devolvido) e aviso de troca de tipo.
- [X] T025 [P] [US2] `OptionChips.tsx` (adicionar, remover e reordenar por teclado; repetição barrada) e `GroupPicker.tsx` (grupos usados, "Sem grupo", "Novo grupo…").
- [X] T026 [US2] Botão "Criar cuidado" na lista: ＋ flutuante no celular, acima de `--app-bottom-bar`.

### Tests

- [X] `frontend/tests/unit/care-editor.test.tsx` cobre:
  - PC largo com prévia lateral, sem `matchMedia`;
  - estreito com o alternador;
  - celular com a folha;
  - etiquetas e grupo;
  - troca de tipo com aviso;
  - erro do servidor `fields.2.max` abrindo e focando o campo;
  - `name-taken` no nome;
  - aviso ao sair;
  - duplo clique em Salvar enviando o mesmo `requestId`.
- [X] `backend/tests/test_care_routes.py` cobre `requestId` inválido (400), corpo malformado (422 sem eco) e limites (100/500/80/30).

### Critério de Conclusão

`pytest ... -k us2` resulta em 1/1 verde e a trava fica íntegra. Vitest fica verde. O editor confere com o protótipo nas 3 larguras.

### Registro da Fase

Status: Concluída 2026-12-09

Feito:
- T022: já entregue com o serviço na Phase 2 (reenvio por `requestId`, `name-taken`, `invalid-field`); aqui só foi conferido pelo contrato us2 e por `test_care_routes.py`.
- Editor `TemplateEditorPage` (criar, editar e duplicar na mesma tela; a edição e o conflito de versão foram entregues junto, ver Phase 5): rascunho só em memória, `useUnsavedChanges`, uma versão por largura (PC largo com prévia ao lado, estreito com alternador Campos | Prévia, celular com a folha), barra de salvar em `rem`.
- `FieldList` (sanfona), `FieldEditor`, `FieldSheet` (celular, com "Concluir" e foco devolvido), aviso de troca de tipo, `OptionChips`, `GroupPicker`, `draft.ts` (rascunho com números como texto), `flash.ts` ("cuidado criado" na lista) e as rotas `novo` e `editar` em `AccessApp`.
- Validação da tela com os mesmos motivos do servidor; o erro abre o campo (ou a folha) e leva o foco ao controle. `name-taken` fica no nome. 401 e 403 ao salvar mantêm o rascunho e explicam (A2 resolvido). Reenvio do mesmo conteúdo reaproveita o `requestId`; conteúdo novo gera outro; clique duplo envia uma vez.
- T026: "Criar cuidado" já existia na lista (＋ flutuante no celular, acima de `--app-bottom-bar`); agora leva ao editor.
- Script do E2E (`scripts/dev/seed-access-e2e.py`) passou a esvaziar e semear o catálogo a cada teste (o servidor em execução só semeia uma vez por processo).

Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k us2 --basetemp=.test-tmp/p4b` resultou em 1/1 verde, com a trava íntegra (5/5 casos).

Testes executados:
- `npm.cmd --prefix frontend test` (de `J:\NeoNurHome`): 40 arquivos, 416 passed. Novos: `care-editor.test.tsx` (28) e `care-reorder.test.ts` (3).
- `backend/tests/test_care_routes.py`: 25 casos (requestId inválido, 422 sem eco, limites 100/500/80/30/40/30 no valor exato).
- E2E `care-editor.spec.ts` (criar com 3 tipos, prévia, editar com versão nova, erros com foco, nome repetido, reordenar): passou em 390, 768 e 1440 (o reordenar por Subir/Descer é pulado no celular, onde esses botões ficam fora da lista).
- typecheck, lint, ruff check/format e build limpos. Iterações: 3 nos testes de Vitest (chaves de teste com acento, asserções frágeis), 1 no E2E (o seed não esvaziava o catálogo entre testes).

Pendências: nenhuma.

## Phase 5 - US3: editar, reordenar e versionar (P1)

### Goal

Editar um modelo cria uma versão nova, preserva a anterior, não duplica no reenvio e avisa o conflito. O histórico mostra o que mudou.

### Contrato da fase

- `test_us3_fr026_fr027_fr028_fr031_constitution_v_nova_versao_preserva_a_anterior_sem_duplicar`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k "us3" --basetemp=.test-tmp/<novo>`

### Implementation

- [X] T027 [US3] `service.update` na ordem de `logic/catalog.md` §4 (reenvio antes do conflito; sem mudança, `changed:false`). Também `service.versions` e `service.version`. → contrato us3
- [X] T028 [US3] `PostgresCareStore.save_version`, `list_versions` e `get_version` (transação, `FOR UPDATE`, conflito, nome, reenvio).
- [X] T029 [P] [US3] `frontend/src/features/care/reorder.ts` (função pura `move`) e arrastar pela alça com Pointer Events em `FieldList.tsx`, mais Subir/Descer, foco no campo movido e anúncio `aria-live`.
- [X] T030 [US3] Editor em modo edição: carrega o modelo, envia `PUT` com `version` e trata o `template-changed` com "Recarregar".
- [X] T031 [US3] `frontend/src/features/care/TemplateHistoryPage.tsx` (`logic/editor.md` §5).

### Tests

- [X] `test_care_store_conformance.py` cobre conflito, reenvio e versões imutáveis no PostgreSQL.
- [X] `frontend/tests/unit/care-editor.test.tsx` cobre reordenar por botão e por arrastar (eventos de ponteiro), com anúncio, e o conflito.
- [X] `frontend/tests/unit/care-history.test.tsx` cobre a lista de versões e os campos de uma versão antiga.

### Critério de Conclusão

`pytest ... -k us3` resulta em 1/1 verde e a trava fica íntegra. Vitest fica verde.

### Registro da Fase

Status: Concluída 2026-12-09

Feito:
- T027 e T028: já entregues na Phase 2 (serviço e armazenamento); conferidos aqui pelo contrato us3 e pela conformidade em PostgreSQL.
- T029: `reorder.ts` (`move`, `dropIndex`), alça ⠿ com Pointer Events (`touch-action: none`), setas na alça, Subir/Descer, foco no campo movido e anúncio por `aria-live`.
- T030: o editor em modo edição carrega o modelo, envia o `PUT` com a versão e trata `template-changed` com "Recarregar" (nada é sobrescrito); `changed:false` avisa que nenhuma versão nova foi criada.
- T031: `TemplateHistoryPage` (versões da mais recente à mais antiga, autor, data, frase do que mudou, "Ver campos desta versão" sob demanda), `FieldSummaryList` compartilhada com a lista e a rota `historico`.

Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k us3 --basetemp=.test-tmp/p4b` resultou em 1/1 verde, com a trava íntegra.

Testes executados:
- Vitest: `care-history.test.tsx` (5) e os casos de reordenar/conflito em `care-editor.test.tsx` (lista, estado e foco; arrastar com ponteiro com retângulos simulados).
- `test_care_store_conformance.py` com `TEST_DATABASE_URL`: passou (conflito, reenvio e versões imutáveis, também no PostgreSQL).
- E2E: o histórico (duas versões, campos da versão antiga com a faixa daquela época) passou em 390, 768 e 1440.

Pendências: nenhuma.

## Phase 6 - US4 e US5: duplicar, desativar, excluir e Logs (P2/P3)

### Goal

Fazer funcionar o ciclo de vida do modelo e deixar tudo auditável em Configurações › Logs.

### Contrato da fase

- `test_us4_us5_fr029_fr030_fr032_desativar_excluir_so_sem_uso_e_tudo_em_logs`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k "us4" --basetemp=.test-tmp/<novo>`

### Implementation

- [X] T032 [US4] `service.set_active` e `service.delete` (ordem de `logic/catalog.md` §5), mais `PostgresCareStore.set_active` e `delete_template` (exclusão lógica). → contrato us4_us5
- [X] T033 [US5] Logs no servidor: `logs/postgres.py` (terceiro ramo `care_events`, coluna `care` em todos os ramos), `logs/service.py` (`care_enabled`, campo `template`) e `logs/runtime.py`. → contrato us4_us5
- [X] T034 [US4] Na tela: Duplicar (`?de=<id>`, chaves novas, "— cópia"), Desativar/Reativar e Excluir com `confirm` no menu ⋯ da lista.
- [X] T035 [US5] `LogsPage.tsx` ganha o filtro "Cuidados" (só com `careOn`) e `logText.ts` ganha as frases dos 5 tipos.

### Tests

- [X] `backend/tests/test_logs.py` e `test_logs_postgres.py` cobrem a origem `care`, a paginação com rank 2 no mesmo instante e o módulo desligado sem eventos.
- [X] `frontend/tests/unit/care-catalog.test.tsx` cobre desativar, reativar e excluir (com `confirm`) e a ausência de Excluir quando `canDelete` é falso.
- [X] `frontend/tests/unit/access-logs-page.test.tsx` cobre o filtro Cuidados e as frases.

### Critério de Conclusão

`pytest backend/tests/contracts/test_010_catalogo_cuidados.py` resulta em **5/5 verdes**, a trava fica íntegra e todas as outras travas também (001 a 009).

### Registro da Fase

Status: Concluída 2026-12-09

Feito:
- T032: `set_active` e `delete` já estavam no serviço e no `PostgresCareStore` desde a Phase 2; aqui foram conferidos pelo contrato us4_us5 e pela conformidade em PostgreSQL.
- T033: `logs/postgres.py` ganhou o terceiro ramo `care_events` (rank 2, coluna `care` em todos os ramos, `want_care`) e `logs/service.py` devolve `template {id, name, version}` nos eventos de cuidados (`null` nas outras origens). O módulo desligado continua sem eventos de cuidados.
- T034: Duplicar, Desativar/Reativar e Excluir (com `confirm`) já funcionavam na lista (Phases 3 e 4); o E2E novo cobre duplicar, excluir e a auditoria.
- T035: `LogsPage` ganhou o filtro e o atalho "Cuidados" (só com `careOn`, também por `?tipo=cuidados`), o selo "Cuidado" e `logText.ts` as cinco frases; `types.ts` ganhou `kind: 'care'` e `template`.
- Corrigida uma corrida antiga do `MobileNav` (R-013).

Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py --basetemp=.test-tmp/p6c10` resultou em **5/5 verdes**; trava 010 íntegra, e as travas 001, 002, 003, 004, 006, 007, 008 e 009 também.

Testes executados:
- pytest completo com `TEST_DATABASE_URL`: 568 passed, 3 failed (as 3 antigas de `test_release_script.py`, R-008).
- `test_logs_postgres.py` ganhou um caso com a origem `care` no PostgreSQL (rank 2 no mesmo instante, paginação com páginas de 1 a 4, filtros, módulo desligado, autor "Sistema"); `test_care_routes.py` ganhou o caso do módulo desligado sem eventos de cuidados nos Logs.
- Vitest: 41 arquivos, 426 passed, repetido 8 vezes seguidas sem falha. `access-logs-page.test.tsx` ganhou 5 casos de Cuidados.
- E2E `care-editor.spec.ts` (duplicar, excluir e Logs com os 10 modelos prontos de autor "Sistema"): passou em 390, 768 e 1440.
- typecheck, lint, ruff check/format e build limpos.
- Instabilidade encontrada e resolvida (não mascarada): (1) `care-editor.test.tsx` afirmava o foco logo depois do alerta, antes do efeito de foco; agora usa `waitFor`. (2) o contrato 009 (folha "Mais") falhou uma vez sob carga da suíte inteira por causa da corrida do `MobileNav`; após a correção, 8 execuções completas passaram e o contrato isolado passou 8/8.

Pendências: nenhuma.

## Phase 7 - Polish

### Goal

Ter a feature verificada no navegador nas 3 larguras, documentada e pronta para a prévia.

### Implementation

- [X] T036 `frontend/tests/e2e/access/care.spec.ts`, no `test:e2e:access`:
  - cuidador lê;
  - enfermeiro cria com 8 tipos, edita com arrastar e Descer e vê o histórico;
  - desativa e exclui;
  - gestor vê em Logs;
  - 390/768/1440, texto a 200% (medir corte, não só rolagem) e tela baixa.

  Capturas em `.sdd/specs/010-catalogo-cuidados/screenshots/e2e/`. Restaurar as evidências de 001/003/004 sobrescritas (ver CLAUDE.md).
- [X] T037 Acessibilidade: varredura por teclado e leitor de tela nas telas novas (foco, anúncios, alvos de 44 px), registrada em `evidence.md`.
- [X] T038 (V9 gerada **como arquivo separado**, `wireframes-casa-belotti-v9.html`; o wireframe atual ficou intacto para comparar, R-015) Wireframe de referência: acrescentar a V9 em `.docs/design-system/wireframes/wireframes-casa-belotti.html`, mudando **só** `#care-catalog` e `#care-template` como aprovado. As outras rotas devem render idênticas (comparar imagens antes e depois).
- [X] T039 Docs:
  - `CLAUDE.md` ganha a seção "Feature 010" (pacote `care`, `CARE_ENABLED`, `modules.care`, fixture espelhada, migração `0003`) e a lista de travas com `010-catalogo-cuidados`;
  - `quickstart.md` revisado;
  - nota em `.planning/memory/` se surgir algo durável.
- [X] T040 `.github/workflows/ci.yml`: incluir `node scripts/check-contract-tests.cjs --slug 010-catalogo-cuidados` junto das outras travas.
- [X] T041 Rodar o quickstart completo (cenário ponta a ponta local com PostgreSQL) e registrar o resultado em `evidence.md`.
- [X] T042 Revisar `docker build` e `scripts/smoke-image.py` com o módulo ligado e desligado (a imagem sobe; `/api/care/templates` responde 401 sem sessão).
- [X] T043 (autorizada pelo usuário em 2026-12-09; feita) **Autorização necessária (nuvem):** aplicar a `0003_care` no banco da **prévia** antes do push para `main` (R-002). Pedir ao usuário, executar só com o OK e registrar em `evidence.md`.
- [X] T044 Registrar como pendência de produção (não executar): `0002` e `0003` antes de qualquer promoção; `CARE_ENABLED` continua ausente na produção; confirmação do R-001 com o cliente.

### Tests

- [X] Playwright `test:e2e:access` verde nas 3 larguras.
- [ ] Passada num telefone real para arrastar com o dedo (recomendada, não é gate).

### Critério de Conclusão

O Checklist de Release está completo, com evidências e capturas registradas.

### Registro da Fase

Status: Parcial 2026-12-09 — falta só o T043 (autorização na nuvem); a V9 do wireframe saiu como arquivo separado (T038)

Feito:
- T036: `care.spec.ts` (enfermeiro com os 8 tipos, Descer e arrastar a alça, histórico, desativar e excluir; texto a 200% medindo corte; tela baixa; varredura por teclado), além de `care-catalog.spec.ts` e `care-editor.spec.ts`. Capturas em `screenshots/e2e/`.
- T037: acessibilidade verificada e registrada em `evidence.md` (T-P7). Achados corrigidos: abas e rodapé da folha que estouravam a 200%, barra de salvar cobrindo o foco, Subir/Descer inacessíveis no celular (R-014) e menu ⋯ atrás da barra inferior.
- T039: `CLAUDE.md` com a seção "Feature 010" e a trava 010 na lista; `quickstart.md` revisado (specs de E2E, semente do E2E, imagem, módulo desligado); nota durável em `.planning/memory/catalogo-cuidados-010.md`.
- T040: `check-contract-tests.cjs --slug 010-catalogo-cuidados` no `ci.yml`.
- T041: quickstart executado (ver evidence.md): E2E contra PostgreSQL local nas 3 larguras e o módulo desligado ao vivo.
- T042: `docker build` e `smoke-image.py ... com-banco` passaram com o módulo ligado e desligado; `/api/care/templates` responde 401 sem sessão.
- T038: V9 do wireframe gerada por `scripts/dev/build-wireframe-v9.py` em `.docs/design-system/wireframes/wireframes-casa-belotti-v9.html`, com capturas em `capturas-v9/`; o `wireframes-casa-belotti.html` (V8) não foi alterado. Mudam só Catálogo de cuidados, Cadastro de cuidado e o novo Histórico do cuidado (e a nota do mapa); nas demais telas, só o destino do item "Cuidados" do menu.
- T044: pendências de produção registradas em `evidence.md` (nada foi executado na nuvem).
- E2E antigos atualizados porque a 010 muda o que eles afirmavam: `shell.spec.ts` (009: "Cuidados" é link com o módulo ligado, entra na ordem do Tab) e `audit.spec.ts` (004: a paginação de 62 acessos passa a filtrar `tipo=acessos`, porque os Logs agora trazem também os eventos de cuidados).

Contrato: `pytest backend/tests/contracts/test_010_catalogo_cuidados.py` com 5/5 verdes; trava 010 íntegra e as travas 001, 002, 003, 004, 006, 007, 008 e 009 também.

Testes executados:
- `npm.cmd run test:e2e:access` (de `frontend/`, com `E2E_ACCESS_PORT=8791`): 114 passed, 21 skipped (os que já eram pulados por largura), 0 failed. Uma primeira passada falhou em 7 testes antigos (004/009), pelos motivos acima, e passou depois do ajuste.
- pytest completo com `TEST_DATABASE_URL`: 568 passed, 3 failed (as antigas de `test_release_script.py`, R-008).
- Vitest: 41 arquivos, 426 passed, 3 execuções seguidas sem falha.
- typecheck, lint, ruff check/format e build limpos.
- As evidências regravadas pelo E2E em 001/002/003/004/006/007/008/009 foram restauradas com `git checkout`.

Pendências:
- T043: aplicar a `0003_care` no banco da prévia (R-002). Precisa da autorização do usuário.
- Passada num telefone real para arrastar com o dedo (recomendada, não é gate).

## Checklist de Release

- [X] Phase 1 concluída (protótipo aprovado e registrado; migração; fixture)
- [X] Phase 2 concluída (US1 servidor; contratos us1 2/2)
- [X] Phase 3 concluída (US1 tela)
- [X] Phase 4 concluída (US2; contrato us2)
- [X] Phase 5 concluída (US3; contrato us3)
- [X] Phase 6 concluída (US4/US5; contrato us4_us5)
- [X] Todos os testes de contrato da 010 verdes (5/5) e `check-contract-tests.ps1 -Slug 010-catalogo-cuidados` íntegro
- [X] Travas 001, 002, 003, 004, 006, 007, 008 e 009 íntegras e verdes
- [X] pytest completo (sem regressão além do R-008), ruff check/format, typecheck, lint, Vitest e build verdes
- [X] Conformidade PostgreSQL executada de fato (`TEST_DATABASE_URL`), não pulada
- [X] E2E `test:e2e:access` verde em 390/768/1440, com texto a 200%
- [X] CSP sem origem nova; nenhuma dependência nova; nenhum segredo
- [X] Migração `0003` aplicada na prévia com autorização antes do push (T043)
- [X] Docs, CLAUDE.md e CI atualizados; backlog com o status

## Phase 8: Convergence

Achados do `sdd-converge` de 2026-12-09. Cada task cita a origem.

- [X] T045 [P] (origem: FR-035 e SC-005, LOW) `frontend/src/styles/care.css`: a alça de arrastar `.care-grip` tem 36 px de largura (`care.css`, `.care-grip`); levá-la a 44 px, sem mudar o desenho. Estender a medição de 44 px do `care.spec.ts` às telas do editor (alça, Subir/Descer, linha do campo). As etiquetas ‹ › ✕ das alternativas (32 px) seguem como exceção do protótipo aprovado e **dependem de decisão do usuário** (dar 44 px muda o desenho aprovado); registrar a decisão em `evidence.md`.
- [X] T046 [P] (origem: SC-007, LOW) `frontend/tests/e2e/access/care-catalog.spec.ts`: asserção de que, a partir do menu, achar um cuidado pela busca e ver os campos leva no máximo 3 interações (Cuidados, buscar, abrir a linha).
- [X] T047 [P] (origem: edge case "Módulo desligado depois da criação de modelos", LOW) `backend/tests/test_care_routes.py`: criar um modelo com o módulo ligado, subir de novo o app com `care_enabled=False` e o mesmo store (rotas 503) e depois com o módulo ligado de novo: o modelo continua lá, na mesma versão.
- [ ] T048 (origem: SC-001, MEDIUM, **manual, com uma pessoa e o aparelho**) Medir se um enfermeiro cria pelo celular (390 px), na primeira tentativa e sem ajuda, um modelo com 6 campos (2 com faixa e 1 de múltipla escolha com 4 alternativas) em até 4 minutos, e registrar o tempo e as dificuldades em `evidence.md`. Se passar de 4 minutos, abrir task de ajuste no editor do celular.

### Registro da Fase

Status: Parcial 2026-12-09 — T045 a T047 feitas; falta a T048 (medição manual do SC-001, com uma pessoa e o aparelho) e a decisão sobre as etiquetas de 32 px

Feito:
- T045: a alça de arrastar passou de 36 para 44 px de largura, sem mudar o desenho; teste novo `care.spec.ts` ("editor: alvos de toque de 44 px") mede alça, linha do campo, botões, abas do editor e caixa de marcação nas três larguras e na folha do campo do celular (Subir/Descer fora da vista no celular não contam, FR-018). As etiquetas ‹ › ✕ das alternativas (32 px) seguem como exceção do protótipo aprovado, **à espera de decisão do usuário**.
- T046: teste novo `care-catalog.spec.ts` (SC-007): menu → buscar → abrir a linha deixa os campos à vista em 3 interações.
- T047: teste novo `test_care_routes.py::test_modelos_sobrevivem_a_desligar_e_ligar_o_modulo`: o modelo criado com o módulo ligado continua lá, na mesma versão, depois de o módulo ser desligado (503) e ligado de novo.

Contrato: `pytest backend/tests/contracts/test_010_catalogo_cuidados.py` com 5/5 verdes; trava 010 íntegra, e as travas 004 e 009 também.

Testes executados:
- pytest completo com `TEST_DATABASE_URL`: 569 passed, 3 failed (as antigas de `test_release_script.py`, R-008).
- Vitest: 41 arquivos, 432 passed.
- E2E dos três specs de cuidados nas três larguras: 42 passed. A primeira passada do teste de 44 px apontou os botões Subir/Descer fora da vista no celular; o teste passou a ignorá-los.
- typecheck, lint, ruff check/format e build limpos. A evidência da 004 regravada pelo E2E foi restaurada.

Pendências:
- T048: medir o SC-001 no celular, com uma pessoa (manual).
- Decidir se as etiquetas das alternativas ficam em 32 px (como aprovado) ou vão a 44 px.

## Phase 9: Convergence

Achado do `sdd-converge` de 2026-12-09 (segunda passada). O SC-001 segue aberto na T048 (Phase 8) e a migração na prévia, na T043 (publicação, não é lacuna de código).

- [X] T049 (origem: FR-035 e SC-005, LOW, **depende de decisão do usuário**) `frontend/src/styles/care.css`: os botões ‹ › ✕ das etiquetas de alternativas (`.care-chip button`, 32 × 32 px) ficam abaixo dos 44 px exigidos. Se o usuário aprovar, levá-los a 44 px (o desenho muda: etiquetas mais altas) e incluí-los na medição do `care.spec.ts`; se mantiver os 32 px do protótipo aprovado, registrar a exceção aceita em `evidence.md` e fechar esta task sem mudar código.

T049 resolvida em 2026-12-09 por decisão do usuário: **manter os 32 px** das etiquetas (exceção aceita do protótipo aprovado); nenhuma mudança de código.
