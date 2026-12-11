# Tasks: Variáveis de cuidado

## Path Conventions

- **Servidor:** `backend/app/care/` (novos: `variables.py`, `variable_seed.py`, `variable_service.py`, `variable_postgres.py`, `variable_routes.py`), `backend/app/logs/postgres.py`, `backend/app/db/migrations/0007_care_variables.sql`.
- **Testes do servidor:** `backend/tests/` (novos: `test_care_variables.py`, `test_care_variable_store_conformance.py`, `fixtures/variable_cases_015.json`). Contratos travados em `backend/tests/contracts/`: não editar.
- **Telas:** `frontend/src/features/care/`, `frontend/src/features/care/variables/` (novo), `frontend/src/features/access/`, `frontend/src/styles/care.css` (bloco `cv-`).
- **Testes das telas:** `frontend/tests/unit/`, `frontend/tests/e2e/access/care-variables.spec.ts` (novo).
- **Protótipo:** `.docs/prototipos/variaveis-cuidado/`.
- **Comandos:** a partir de `J:\NeoNurHome` (drive em maiúscula), `--basetemp` novo a cada pytest. Contratos: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_015_variaveis_cuidado.py -k <nome> --basetemp=.test-tmp/<novo>`.

## Phase 1 - Fundação: protótipo, migração e stores

### Goal

Protótipo em aprovação, e variáveis, vínculos e observações gravados no PostgreSQL conforme os fakes travados.

### Contrato da fase

Sem contrato próprio: prepara os das Phases 2 a 5.

### Implementation

- [ ] T001 Protótipo HTML navegável em `.docs/prototipos/variaveis-cuidado/`, com capturas em 390 e 1440 px e os tokens do design system: (a) catálogo de variáveis e onde ele fica em Cuidados; (b) criar, editar e ver o histórico; (c) campo do editor como "Variável do catálogo" ou "Campo livre", com o que é herdado só para leitura; (d) ligar campo livre, com a confirmação de unidade e as recusas. **Pedir a aprovação do usuário** e registrar a data em `evidence.md`. Bloqueia só a Phase 6.
- [ ] T002 `backend/app/db/migrations/0007_care_variables.sql` com o SQL de `data-model.md`. Aplicar em `neonur_test`, `neonur_dev` e `neonur_e2e`. Atualizar `backend/tests/test_db_migrate.py` (lista, versão final e tabelas).
- [ ] T003 `backend/app/care/postgres.py`: `variable` em `definition_json`/`definition_of` (ausente = `None`); `variable_code` em `_EVENT_COLUMNS`, `_event` e `_insert_event`.
- [ ] T004 `backend/app/care/variable_postgres.py`: `PostgresVariableStore` com as regras do fake (reenvio primeiro, `FOR UPDATE`, uso conferido na transação, evento junto). Nome repetido pela constraint `care_variables_name_unique`; código repetido ganha sufixo.
- [ ] T005 `backend/app/care/variable_postgres.py`: `PostgresObservationStore`, com `series` e `out_of_range` só pela visão `care_observation_series` (D-012).
- [ ] T006 `backend/app/care/task_postgres.py`: `complete` e `correct` com `observations` e `replaced`, na transação de `_write` (logic/observations.md §2 e §3).
- [ ] T007 Incluir as tabelas novas nos `TRUNCATE` dos testes PostgreSQL de cuidados e de `scripts/dev/seed-access-e2e.py`, com `care_variables` e `care_variables_seed` **explícitas**: o `CASCADE` a partir dos modelos não as alcança.

### Tests

- [ ] T008 [P] `backend/tests/test_care_variable_store_conformance.py`, os mesmos casos no fake e no PostgreSQL: seed uma vez (inclusive simultâneo); criar, nome repetido e sufixo do código; salvar, conflito e reenvio; trava de uso por versão **antiga** de modelo e por vínculo; desativar; vínculo refeito; concluir e corrigir com observações; série, limites do período e contagem. Só no PostgreSQL: **atomicidade** (uma observação inválida desfaz a conclusão inteira, FR-021), `UPDATE`/`DELETE` recusados, e duas edições simultâneas da mesma variável.

### Critério de Conclusão

- T008 verde nos dois stores, com `TEST_DATABASE_URL` (pulado não conta) e `test_db_migrate.py` verde.
- Suíte do servidor sem regressão além dos 5 contratos da 015; travas 004 a 014 íntegras.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 2 - US1 (P1): formulários com variáveis, servidor

### Goal

Modelos prontos e novos usam as variáveis do catálogo inicial, com tudo herdado e resolvido na leitura.

### Contrato da fase

`test_us1_fr005_fr012_fr013_fr015_fr016_fr017_fr018_formularios_usam_variaveis` (`-k us1`)

### Implementation

- [ ] T009 [US1] `backend/app/care/variables.py`: `parse_variable`, `code_of`, `effective`, `resolve`, `bind` e retirada da variável vinda de vínculo (logic/variables.md §1 a §3; FR-002, FR-003; a faixa segue só informativa, FR-004). Reusar `definitions.py`. → contrato: us1
- [ ] T010 [US1] `backend/app/care/variable_seed.py`: tabela das 31 variáveis de `data-model.md` e montagem dos vínculos em todas as versões dos modelos prontos (§6). → contrato: us1
- [ ] T011 [US1] `backend/app/care/service.py`: catálogo inicial em `_ready`; listar, ver, criar e salvar com a definição resolvida; `definitions.py:field_view` emite `variable` só quando houver (a fixture da 010 compara por igualdade). → contrato: us1
- [ ] T012 [US1] `backend/app/care/variable_service.py` e `variable_routes.py`: `GET /variables` e ativar/desativar, com o perfil antes do corpo; códigos 409 em `routes.py`; instalar em `main.py`. → contrato: us1
- [ ] T013 [US1] `backend/app/care/runtime.py`: montar `PostgresVariableStore` e `PostgresObservationStore` quando houver banco; desligado sem banco e sem injeção (D-009). → contrato: us1

### Tests

- [ ] T014 [P] [US1] `backend/tests/test_care_variables.py` e `backend/tests/fixtures/variable_cases_015.json`: validação, código, `resolve` (alternativa desativada mantida pelo registro, inteiro em variável decimal), cada recusa de `bind`, e modelo salvo sem gravar a variável do vínculo (D-005). Com Cuidados desligado, as rotas novas respondem `503` (FR-001).
- [ ] T015 [P] [US1] Banco já semeado pela 010 (caso da prévia), no PostgreSQL: modelos prontos editados, com versão antiga presa por associação, com campo removido e com unidade trocada recebem só os vínculos compatíveis, sem versão nova (R-001).

### Critério de Conclusão

- `-k us1` → 1/1 verde; contratos 010 e 011 verdes; trava 015 íntegra; T014 e T015 verdes.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 3 - US2 (P1): observações, servidor

### Goal

Cada valor concluído ou corrigido vira uma linha consultável, com a fotografia do momento.

### Contrato da fase

`test_us2_fr021_…_cada_valor_vira_observacao` e `test_fr026_fr027_…_preserva_a_serie_e_a_contagem` (`-k "us2 or fr026"`)

### Implementation

- [ ] T016 [US2] `backend/app/care/variables.py`: `observations_of` (logic/observations.md §1). → contrato: us2
- [ ] T017 [US2] `backend/app/care/task_service.py`: definição resolvida em `_definition` (com os valores do registro quando concluída); `complete` envia `observations`; só com as variáveis ligadas (D-008). → contratos: us2, fr026
- [ ] T018 [US2] `backend/app/care/task_service.py`: `correct` com `replaced` e o alerta recalculado só nos campos alterados (D-010). → contrato: us2

### Tests

- [ ] T019 [P] [US2] `backend/tests/test_care_variables.py`: os 8 tipos, `False`, vazio, múltipla escolha, decimal sem `float`, Atividade livre.
- [ ] T020 [P] [US2] `backend/tests/test_care_task_routes.py`: esvaziar um campo na correção; trocar uma alternativa de múltipla escolha; corrigir atendimento anterior à entrega (R-007); desfazer o não realizado e concluir.

### Critério de Conclusão

- `-k "us2 or fr026"` → 2/2 verdes; contratos 012, 013 e 014 verdes; T008, T019 e T020 verdes no PostgreSQL.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 4 - US3 (P2): gestor mantém as variáveis, servidor

### Goal

Criar, editar e consultar o histórico, com a trava depois do uso e eventos em Logs.

### Contrato da fase

`test_us3_fr005_…_gestor_mantem_as_variaveis` (`-k us3`)

### Implementation

- [ ] T021 [US3] `backend/app/care/variable_service.py` e `variable_routes.py`: criar, salvar e versões (logic/variables.md §4), com a trava de uso virando `409 variable-in-use`. → contrato: us3
- [ ] T022 [US3] `backend/app/logs/postgres.py`: `detail {"variable": <nome>}` nos `variable_*` (hoje o `detail` vira `reason`). → contrato: us3 (eventos)

### Tests

- [ ] T023 [P] [US3] `backend/tests/test_logs_postgres.py`: os cinco tipos, com o nome da variável e o modelo só em `variable_linked`.
- [ ] T024 [P] [US3] `backend/tests/test_care_variables.py`: resumo das mudanças, menos de 2 alternativas ativas recusado, e edição sem mudança sem versão.

### Critério de Conclusão

- `-k us3` → 1/1 verde; T023 e T024 verdes.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 5 - US4 (P2): ligar campo livre, servidor

### Goal

O gestor liga um campo livre a uma variável, e o histórico dele entra na série.

### Contrato da fase

`test_us4_fr028_fr029_fr030_ligar_campo_livre_traz_o_historico` (`-k us4`)

### Implementation

- [ ] T025 [US4] `backend/app/care/variables.py` (recusas na ordem de logic/variables.md §5), `variable_service.py` e a rota `…/fields/{key}/link`. → contrato: us4

### Tests

- [ ] T026 [P] [US4] `backend/tests/test_care_variables.py`: cada recusa, em especial tipo ou unidade diferentes só numa versão **antiga**, e alternativa ausente na variável.

### Critério de Conclusão

- Contratos da 015 → 5/5 verdes; as travas 004 a 015 íntegras; T026 verde.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 6 - US1, US3 e US4: telas

### Goal

Editor, catálogo de variáveis e vínculo conforme o protótipo aprovado. **Não começar sem a aprovação da T001.**

### Contrato da fase

Sem contrato novo: a estrutura depende do protótipo. Os contratos Vitest existentes continuam verdes.

### Implementation

- [ ] T027 [P] [US3] `frontend/src/features/care/variables/`: `types.ts`, `api.ts` e `variable.ts` (espelho da validação).
- [ ] T028 [US1] `frontend/src/features/care/types.ts`, `definition.ts` e `draft.ts`: `variable` opcional no campo, presente só quando houver; chave **nova** ao trocar um campo já salvo entre livre e variável, ou entre variáveis (D-004).
- [ ] T029 [US1] `FieldEditor.tsx`, `FieldSheet.tsx` e `TemplateEditorPage.tsx`: escolha com busca, atributos herdados só para leitura, variável já usada indisponível, aviso da desativada, criar ali mesmo (só gestor) e mensagens dos erros novos. A prévia usa os atributos atuais da variável (FR-020).
- [ ] T030 [US3] Catálogo de variáveis, com formulário e histórico, e a entrada em `menu.ts`, `routes.ts` e `AccessApp.tsx`. O cuidador não vê.
- [ ] T031 [US4] Janela de ligar campo livre (só gestor), com a confirmação de unidade.
- [ ] T032 [US3] `frontend/src/features/access/logText.ts`: frases dos cinco eventos.
- [ ] T033 `frontend/src/styles/care.css`: bloco `cv-`, sem rolagem horizontal em 390, 768 e 1440, alvos de 44 px e texto a 200%.

### Tests

- [ ] T034 [P] `frontend/tests/unit/care-variables.test.ts`: fixture compartilhada `variable_cases_015.json`.
- [ ] T035 [P] `frontend/tests/unit/care-variables-page.test.tsx` e `care-editor.test.tsx`: perfis, herança, chave nova, erros com foco no campo, vínculo e anúncios ao leitor de tela.

### Critério de Conclusão

- Telas iguais ao protótipo aprovado; typecheck, lint e Vitest verdes; FR-031 conferido no navegador.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 7 - Polish

### Goal

Jornada no navegador, CI, documentação e publicação preparada.

### Implementation

- [ ] T036 `frontend/tests/e2e/access/care-variables.spec.ts`: uma jornada, `at(390, 1440)` (SC-007), com capturas em `.sdd/specs/015-variaveis-cuidado/screenshots/e2e/`. Ajustar as jornadas existentes que os rótulos novos afetarem (R-005).
- [ ] T037 `.github/workflows/ci.yml`: linha da trava 015. Conferir se a da 014, hoje ausente, já entrou.
- [ ] T038 [P] Documentação: `CLAUDE.md` (arquitetura, travas, migração), `AGENTS.md`, `.planning/memory/dados-reuso.md` (a visão é a porta de leitura) e `README.md` se algo relevante mudar.
- [ ] T039 `quickstart.md` percorrido; `evidence.md` com o que foi executado e os limites.
- [ ] T040 Aplicar a `0007` na prévia **com autorização do usuário** e só depois publicar (R-003).

### Tests

- [ ] T041 Suítes inteiras: servidor com PostgreSQL, Vitest, typecheck, lint, ruff, build e E2E de acesso. Restaurar com `git checkout` as evidências de outras features que o E2E sobrescreve.

### Critério de Conclusão

- Checklist de Release completo, ou pendência registrada com motivo.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Checklist de Release

- [ ] Phase 1: stores e migração conformes no PostgreSQL
- [ ] Phase 2: US1 servidor
- [ ] Phase 3: US2 servidor
- [ ] Phase 4: US3 servidor
- [ ] Phase 5: US4 servidor
- [ ] Phase 6: telas conforme o protótipo aprovado
- [ ] Todos os contratos verdes e `check-contract-tests.ps1` íntegro (004 a 015), sem editar contrato algum (SC-009)
- [ ] Nenhuma rota expõe observação; nenhum dado real em código, fixture ou log
- [ ] Faixas do catálogo inicial sinalizadas como exemplo a validar com a enfermagem (FR-014)
- [ ] `0007` na prévia, com autorização, antes do push para `main`
