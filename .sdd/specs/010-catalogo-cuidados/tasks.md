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

- [ ] T015 [US1] `frontend/src/features/access/types.ts`: `Session.modules?: { care?: boolean }`.
- [ ] T016 [US1] `frontend/src/features/access/menu.ts`:
  - `mainMenu(role, residentsOn, careOn = false)`;
  - `currentKey` reconhece `care`;
  - `showBottomBar` some no editor (`logic/editor.md` §1).
- [ ] T017 [US1] `AccessApp.tsx`, `AppShell.tsx` e `MobileNav.tsx`: calcular `careOn` pela sessão, passá-lo ao menu e criar as rotas de `logic/editor.md` §1 (o redirecionamento de `/app/cuidados` inclusive). `routes.ts:titleFor` ganha os títulos novos.
- [ ] T018 [P] [US1] `frontend/src/features/care/types.ts` e `api.ts`: tipos de `contracts/care-api.md`, cliente com erro tipado e `requestId` por intenção.
- [ ] T019 [P] [US1] `frontend/src/features/care/definition.ts`: `normalize`, `validate` (espelho de `definitions.py`, com os mesmos `reason`) e mensagens pt-BR por `reason`.
- [ ] T020 [US1] `frontend/src/features/care/CareTabs.tsx` (abas com Rotina e Residente desativadas, "Em breve") e `CatalogPage.tsx` (`logic/editor.md` §2), mais `frontend/src/styles/care.css` com os tokens.
- [ ] T021 [US1] `frontend/src/features/care/FormPreview.tsx`: os 8 controles, `fieldset` por grupo e indicação de fora da faixa, sem rede (`logic/editor.md` §4).

### Tests

- [ ] `frontend/tests/unit/care-definition.test.ts` roda a mesma fixture `backend/tests/fixtures/care_definition_cases_010.json`.
- [ ] `frontend/tests/unit/access-menu.test.ts` cobre `careOn` ligado e desligado, `currentKey` e a barra inferior.
- [ ] `frontend/tests/unit/care-catalog.test.tsx` cobre:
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

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 4 - US2: criar um modelo (P1)

### Goal

Gestor e enfermeiro criam modelos com os 8 tipos e prévia ao vivo, com erros levando o foco ao campo e a proteção contra perder alterações.

### Contrato da fase

- `test_us2_fr010_fr011_fr012_fr013_fr014_fr015_criar_modelo_com_8_tipos_e_recusar_o_invalido`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k "us2" --basetemp=.test-tmp/<novo>`

### Implementation

- [ ] T022 [US2] `service.create`: valida o `requestId` (UUID); faz o reenvio pelo `RequestReplayed` (`200`, mesmo modelo); `NameTaken` vira `409 name-taken`; `DefinitionError` vira `400 invalid-field {field, reason}`. → contrato us2
- [ ] T023 [US2] `frontend/src/features/care/TemplateEditorPage.tsx`: rascunho em memória, `useUnsavedChanges`, layout por largura (D-011), barra de salvar em `rem`, salvar com `requestId` por intenção, mapeamento de erros com foco (`logic/editor.md` §3).
- [ ] T024 [P] [US2] `FieldList.tsx` e `FieldEditor.tsx` (sanfona no PC/tablet), `FieldSheet.tsx` (tela própria no celular, "Concluir", foco devolvido) e aviso de troca de tipo.
- [ ] T025 [P] [US2] `OptionChips.tsx` (adicionar, remover e reordenar por teclado; repetição barrada) e `GroupPicker.tsx` (grupos usados, "Sem grupo", "Novo grupo…").
- [ ] T026 [US2] Botão "Criar cuidado" na lista: ＋ flutuante no celular, acima de `--app-bottom-bar`.

### Tests

- [ ] `frontend/tests/unit/care-editor.test.tsx` cobre:
  - PC largo com prévia lateral, sem `matchMedia`;
  - estreito com o alternador;
  - celular com a folha;
  - etiquetas e grupo;
  - troca de tipo com aviso;
  - erro do servidor `fields.2.max` abrindo e focando o campo;
  - `name-taken` no nome;
  - aviso ao sair;
  - duplo clique em Salvar enviando o mesmo `requestId`.
- [ ] `backend/tests/test_care_routes.py` cobre `requestId` inválido (400), corpo malformado (422 sem eco) e limites (100/500/80/30).

### Critério de Conclusão

`pytest ... -k us2` resulta em 1/1 verde e a trava fica íntegra. Vitest fica verde. O editor confere com o protótipo nas 3 larguras.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 5 - US3: editar, reordenar e versionar (P1)

### Goal

Editar um modelo cria uma versão nova, preserva a anterior, não duplica no reenvio e avisa o conflito. O histórico mostra o que mudou.

### Contrato da fase

- `test_us3_fr026_fr027_fr028_fr031_constitution_v_nova_versao_preserva_a_anterior_sem_duplicar`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k "us3" --basetemp=.test-tmp/<novo>`

### Implementation

- [ ] T027 [US3] `service.update` na ordem de `logic/catalog.md` §4 (reenvio antes do conflito; sem mudança, `changed:false`). Também `service.versions` e `service.version`. → contrato us3
- [ ] T028 [US3] `PostgresCareStore.save_version`, `list_versions` e `get_version` (transação, `FOR UPDATE`, conflito, nome, reenvio).
- [ ] T029 [P] [US3] `frontend/src/features/care/reorder.ts` (função pura `move`) e arrastar pela alça com Pointer Events em `FieldList.tsx`, mais Subir/Descer, foco no campo movido e anúncio `aria-live`.
- [ ] T030 [US3] Editor em modo edição: carrega o modelo, envia `PUT` com `version` e trata o `template-changed` com "Recarregar".
- [ ] T031 [US3] `frontend/src/features/care/TemplateHistoryPage.tsx` (`logic/editor.md` §5).

### Tests

- [ ] `test_care_store_conformance.py` cobre conflito, reenvio e versões imutáveis no PostgreSQL.
- [ ] `frontend/tests/unit/care-editor.test.tsx` cobre reordenar por botão e por arrastar (eventos de ponteiro), com anúncio, e o conflito.
- [ ] `frontend/tests/unit/care-history.test.tsx` cobre a lista de versões e os campos de uma versão antiga.

### Critério de Conclusão

`pytest ... -k us3` resulta em 1/1 verde e a trava fica íntegra. Vitest fica verde.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 6 - US4 e US5: duplicar, desativar, excluir e Logs (P2/P3)

### Goal

Fazer funcionar o ciclo de vida do modelo e deixar tudo auditável em Configurações › Logs.

### Contrato da fase

- `test_us4_us5_fr029_fr030_fr032_desativar_excluir_so_sem_uso_e_tudo_em_logs`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py -k "us4" --basetemp=.test-tmp/<novo>`

### Implementation

- [ ] T032 [US4] `service.set_active` e `service.delete` (ordem de `logic/catalog.md` §5), mais `PostgresCareStore.set_active` e `delete_template` (exclusão lógica). → contrato us4_us5
- [ ] T033 [US5] Logs no servidor: `logs/postgres.py` (terceiro ramo `care_events`, coluna `care` em todos os ramos), `logs/service.py` (`care_enabled`, campo `template`) e `logs/runtime.py`. → contrato us4_us5
- [ ] T034 [US4] Na tela: Duplicar (`?de=<id>`, chaves novas, "— cópia"), Desativar/Reativar e Excluir com `confirm` no menu ⋯ da lista.
- [ ] T035 [US5] `LogsPage.tsx` ganha o filtro "Cuidados" (só com `careOn`) e `logText.ts` ganha as frases dos 5 tipos.

### Tests

- [ ] `backend/tests/test_logs.py` e `test_logs_postgres.py` cobrem a origem `care`, a paginação com rank 2 no mesmo instante e o módulo desligado sem eventos.
- [ ] `frontend/tests/unit/care-catalog.test.tsx` cobre desativar, reativar e excluir (com `confirm`) e a ausência de Excluir quando `canDelete` é falso.
- [ ] `frontend/tests/unit/access-logs-page.test.tsx` cobre o filtro Cuidados e as frases.

### Critério de Conclusão

`pytest backend/tests/contracts/test_010_catalogo_cuidados.py` resulta em **5/5 verdes**, a trava fica íntegra e todas as outras travas também (001 a 009).

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 7 - Polish

### Goal

Ter a feature verificada no navegador nas 3 larguras, documentada e pronta para a prévia.

### Implementation

- [ ] T036 `frontend/tests/e2e/access/care.spec.ts`, no `test:e2e:access`:
  - cuidador lê;
  - enfermeiro cria com 8 tipos, edita com arrastar e Descer e vê o histórico;
  - desativa e exclui;
  - gestor vê em Logs;
  - 390/768/1440, texto a 200% (medir corte, não só rolagem) e tela baixa.

  Capturas em `.sdd/specs/010-catalogo-cuidados/screenshots/e2e/`. Restaurar as evidências de 001/003/004 sobrescritas (ver CLAUDE.md).
- [ ] T037 Acessibilidade: varredura por teclado e leitor de tela nas telas novas (foco, anúncios, alvos de 44 px), registrada em `evidence.md`.
- [ ] T038 Wireframe de referência: acrescentar a V9 em `.docs/design-system/wireframes/wireframes-casa-belotti.html`, mudando **só** `#care-catalog` e `#care-template` como aprovado. As outras rotas devem render idênticas (comparar imagens antes e depois).
- [ ] T039 Docs:
  - `CLAUDE.md` ganha a seção "Feature 010" (pacote `care`, `CARE_ENABLED`, `modules.care`, fixture espelhada, migração `0003`) e a lista de travas com `010-catalogo-cuidados`;
  - `quickstart.md` revisado;
  - nota em `.planning/memory/` se surgir algo durável.
- [ ] T040 `.github/workflows/ci.yml`: incluir `node scripts/check-contract-tests.cjs --slug 010-catalogo-cuidados` junto das outras travas.
- [ ] T041 Rodar o quickstart completo (cenário ponta a ponta local com PostgreSQL) e registrar o resultado em `evidence.md`.
- [ ] T042 Revisar `docker build` e `scripts/smoke-image.py` com o módulo ligado e desligado (a imagem sobe; `/api/care/templates` responde 401 sem sessão).
- [ ] T043 **Autorização necessária (nuvem):** aplicar a `0003_care` no banco da **prévia** antes do push para `main` (R-002). Pedir ao usuário, executar só com o OK e registrar em `evidence.md`.
- [ ] T044 Registrar como pendência de produção (não executar): `0002` e `0003` antes de qualquer promoção; `CARE_ENABLED` continua ausente na produção; confirmação do R-001 com o cliente.

### Tests

- [ ] Playwright `test:e2e:access` verde nas 3 larguras.
- [ ] Passada num telefone real para arrastar com o dedo (recomendada, não é gate).

### Critério de Conclusão

O Checklist de Release está completo, com evidências e capturas registradas.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Checklist de Release

- [X] Phase 1 concluída (protótipo aprovado e registrado; migração; fixture)
- [X] Phase 2 concluída (US1 servidor; contratos us1 2/2)
- [ ] Phase 3 concluída (US1 tela)
- [ ] Phase 4 concluída (US2; contrato us2)
- [ ] Phase 5 concluída (US3; contrato us3)
- [ ] Phase 6 concluída (US4/US5; contrato us4_us5)
- [ ] Todos os testes de contrato da 010 verdes (5/5) e `check-contract-tests.ps1 -Slug 010-catalogo-cuidados` íntegro
- [ ] Travas 001, 002, 003, 004, 006, 007, 008 e 009 íntegras e verdes
- [ ] pytest completo (sem regressão além do R-008), ruff check/format, typecheck, lint, Vitest e build verdes
- [ ] Conformidade PostgreSQL executada de fato (`TEST_DATABASE_URL`), não pulada
- [ ] E2E `test:e2e:access` verde em 390/768/1440, com texto a 200%
- [ ] CSP sem origem nova; nenhuma dependência nova; nenhum segredo
- [ ] Migração `0003` aplicada na prévia com autorização antes do push (T043)
- [ ] Docs, CLAUDE.md e CI atualizados; backlog com o status
