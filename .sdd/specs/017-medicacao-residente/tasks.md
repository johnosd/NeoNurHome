# Tasks: 017 Medicação: medicamentos do residente e dose na Rotina

## Path Conventions

- **Backend:**
  - código em `backend/app/` (novo pacote `backend/app/medication/`; extensões em `backend/app/care/`, `backend/app/access/routes.py`, `backend/app/logs/`);
  - migrações em `backend/app/db/migrations/`;
  - testes em `backend/tests/`, com os contratos em `backend/tests/contracts/`.
- **Frontend:**
  - código em `frontend/src/features/medication/` (novo);
  - extensões em `frontend/src/features/{residents,care/routine,care/panel,access}/`;
  - CSS em `frontend/src/styles/medication.css`;
  - testes em `frontend/tests/unit/` e `frontend/tests/e2e/access/`.
- **Rodar os contratos:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_017_medicacao_residente.py --basetemp=.test-tmp/<novo>` (sempre um `--basetemp` novo).
- **Integridade da trava:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 017-medicacao-residente`.

## Phase 1 - Fundação (bloqueia todas as histórias)

### Goal

Pôr no lugar o esquema, a montagem do módulo e os ganchos da Rotina, para que o app parta com a medicação ligada e as doses possam existir em `care_tasks`.

### Contrato da fase

Nenhum fica verde ainda. Ao final, os 5 contratos devem falhar **depois** da criação do medicamento, nunca mais em `404` de rota de módulo desligado.

### Implementation

- [X] T001 Escrever `backend/app/db/migrations/0008_medication.sql` conforme `data-model.md`:
  - tabelas `med_prescription_files`, `med_prescriptions`, `med_requests`, `med_changes` e `med_administrations`, com os triggers `care_append_only()`;
  - a view `med_administration_series`;
  - em `care_tasks`: `medication_id`, `kind`, `care_tasks_kind_fields` e `care_tasks_dose_unique`;
  - em `care_events`: as colunas, `care_events_type_check` (partindo do texto da 0007) e `care_events_refs`.
- [X] T002 [P] `backend/app/care/postgres.py`: gravar e ler `CareEvent.medication_id`/`prescription_id` em `care_events` (append e `find_request`).
- [X] T003 [P] `backend/app/care/task_postgres.py`:
  - `materialize` com doses (`kind='medication'`, `medication_id`; `ON CONFLICT DO NOTHING` sem alvo);
  - `reconcile_doses` e `doses`;
  - ler `medication_id` em `TaskRecord`;
  - `records_for_resident` com `kind <> 'medication'`.
- [X] T004 `backend/app/care/task_service.py`:
  - declarar os Protocols `TaskSource` e `DoseHooks` (logic/doses.md §1);
  - `TaskSync.sources` (nos métodos `ensure`, `reconcile_resident` e `reconcile_all`);
  - `TaskService.doses` com o descarte de `kind == "medication"` quando for `None`;
  - na linha e no detalhe da dose, o bloco `medication` e `canStart` com `may_record`;
  - `start` com `403` por via, e `409 medication-dose` em `complete`, `skip`, `undo_skip`, `correct`, `cancel` e `set_note`;
  - `_forecast` somando `doses.forecast`;
  - `_names`/`_name` com o nome do medicamento;
  - os eventos `task_started` e `task_released` com `medication_id`.
  
  → contrato: `test_us2_fr019_sc004_via_restrita_e_rotas_da_rotina_recusadas`
- [X] T005 `backend/app/care/routes.py`: acrescentar `"medication-dose": 409` ao `STATUS`.
- [X] T006 `backend/app/medication/runtime.py`:
  - `build_medication_runtime(settings, access, care, residents, *, stage, environ)` com `MEDICATION_ENABLED` e `MEDICATION_CAREGIVER_ROUTES` (D-010; inválido → `MedicationConfigError` citando só o nome);
  - store pelo fake injetado ou por `PostgresMedicationStore`;
  - acoplar `MedicationTaskSource` em `care.sync.sources` e `MedicationDoseHooks` em `care.tasks.doses`, só com o módulo ligado.
- [X] T007 `backend/app/main.py`:
  - trocar o stub `application.state.medication_settings` pela chamada de `build_medication_runtime` (com `RuntimeError("invalid-medication-configuration: …")`);
  - `install_medication_routes`.
- [X] T008 `backend/app/access/routes.py`: `modules["medication"] = True` só quando o módulo está ligado (R-002), e `/api/medication` em `INTERNAL_API`.
- [X] T009 [P] `backend/app/medication/postgres.py`: `PostgresMedicationStore`, cumprindo `store.py`. Cada escrita é uma transação; `record_dose` e `correct` atualizam `care_tasks` na mesma transação (`SELECT … FOR UPDATE` da tarefa, condições de `claim`/`complete` da 012).
- [X] T010 [P] `backend/app/medication/rules.py`: `parse_medication`, `parse_prescription`, `summary`, `status`, `group`, `tags`, `validity` e `view`. As regras puras estão em logic/lifecycle.md §2 e §4.
- [X] T011 [P] `backend/app/medication/doses.py`: `occurrences`, `desired`, `today_counts` e `grid` (puros; logic/doses.md).
- [X] T012 `backend/app/medication/hooks.py`: `MedicationTaskSource` (ignora residentes arquivados) e `MedicationDoseHooks` (uma consulta por lista; `may_record` pela via atual).

### Tests

- [X] T013 [P] `backend/tests/test_db_migrate.py`: a `0008` aplica sobre a `0007`; os CHECKs de `care_events` aceitam todos os `CareEventType`; os triggers só de anexar recusam UPDATE e DELETE.
- [X] T014 [P] `backend/tests/test_medication_runtime.py`: variáveis inválidas, produção desligada por padrão, sem banco e sem injeção desligado, `/me` sem a chave.
- [X] T015 [P] `backend/tests/test_medication_store_conformance.py`: os casos rodam no fake travado e no PostgreSQL (`reconcile_doses`, unicidade da dose, `records_for_resident` sem doses, cadeia de correções).

### Critério de Conclusão

- O app parte com `MedicationSettings(store=fake, enabled=True)`.
- `ruff`, `pytest backend/tests` (fora os contratos 016 e 017) e a conformidade PostgreSQL estão verdes.
- `check-contract-tests.ps1` está íntegro para 009 a 017.

### Registro da Fase

Status: Concluída (2026-12-12).
Feito:
- `0008_medication.sql`: tabelas `med_*`, a view `med_administration_series`, a dose em `care_tasks` (com `care_tasks_dose_unique`) e os CHECKs de `care_events` partindo da 0007.
- `care/postgres.py` grava e lê `medication_id`/`prescription_id`. O `task_postgres.py` ganhou:
  - `materialize` com doses (`ON CONFLICT DO NOTHING` sem alvo);
  - `reconcile_doses` (o mesmo `_reconcile` da associação);
  - `doses`;
  - `records_for_resident` sem doses.
- `task_service.py`:
  - os Protocols `TaskSource` e `DoseHooks`;
  - `TaskSync.sources`;
  - `TaskService.doses`, com `_visible` que descarta as doses quando a medicação está desligada;
  - a linha da dose com o bloco `medication`;
  - `start` com 403 por via;
  - `409 medication-dose` nas 6 ações de cuidado;
  - a previsão de doses nos dias futuros;
  - os eventos `task_*` com `medication_id`.
- Pacote `app/medication`: `rules`, `doses`, `hooks`, `runtime`, `postgres`, `service` e `routes`. Mais `main.py` (`build_medication_runtime` e as rotas) e `access/routes.py` (`/me` só com o módulo ligado, e `INTERNAL_API`).
- **Adiantado:** `runtime.py` precisava do serviço, então o backend das fases 2 a 4 já foi escrito aqui: T016, T017, T018, T030, T031 e T036 (os 5 contratos já passam). O front e os testes adicionais dessas fases continuam nelas.

Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_017_medicacao_residente.py` → 5/5 verdes (adiantado), trava íntegra. `node scripts/check-contract-tests.cjs --slug <slug>` íntegro de 001 a 017.

Testes executados:
- `ruff check backend` e `ruff format --check backend`: verdes.
- `pytest backend/tests --ignore=…test_016…` com `TEST_DATABASE_URL`: **919 passed, 0 skipped** (109 s).
- Novos:
  - `test_db_migrate.py`: a 0008, os tipos de evento, a dose única, o "Não" sem nota e os triggers só de anexar;
  - `test_medication_store_conformance.py`: 4 cenários × fake e PostgreSQL;
  - `test_medication_runtime.py`: 8 casos.
- Uma iteração: a cadeia de correções no PostgreSQL saía em ordem aleatória quando `recorded_at` empatava. Corrigido com `_chain` e o desempate `replaces_id IS NOT NULL`.

Pendências:
- A `0008` foi aplicada nos bancos locais `neonur_test`, `neonur_dev` e `neonur_e2e`. A prévia **não** (T053, com autorização).
- Os contratos da 016 continuam vermelhos (feature sem código, R-008).

## Phase 2 - US1: cadastrar medicamentos e receitas (P1) 🎯 MVP

### Goal

Gestor e enfermeiro cadastram, editam, trocam a dose e encerram medicamentos, com ou sem receita. Os três perfis veem a aba.

### Contrato da fase

`test_us1_fr002_fr008_fr011_fr014_cadastro_e_troca_de_dose`, com o comando de "Path Conventions".

### Implementation

- [X] T016 [US1] `backend/app/medication/service.py`:
  - `tab`, `create`, `get`, `update`, `replace`, `end` e `history`;
  - a ordem das checagens de logic/lifecycle.md §1 (cuidador `403` antes do corpo, reenvio `200`);
  - sincronização com `close_today` e `reconcile` (§5).
  
  → contrato: `test_us1_…`
- [X] T017 [US1] `backend/app/medication/service.py`: receitas (arquivo em dois passos com o `FileStorage` da 006 e detecção de tipo pelos bytes, criar, editar, excluir com `prescription-in-use`, servir arquivo). Logic/lifecycle.md §6.
- [X] T018 [US1] `backend/app/medication/routes.py`: as rotas de cadastro e de receita de `contracts/medication-api.md`; leitura do corpo só depois da permissão; upload com `_read_limited`. → contrato: `test_us1_…`
- [X] T019 [P] [US1] `frontend/src/features/medication/{types.ts,api.ts,labels.ts}`: tipos das vistas, chamadas e rótulos de formas, vias e etiquetas.
- [X] T020 [US1] `frontend/src/features/access/{types.ts,AccessApp.tsx}`:
  - `modules.medication` e `medicationOn` (só com `careOn`);
  - as rotas `/app/residentes/<id>/medicamentos/novo|<mid>|<mid>/trocar`.
- [X] T021 [US1] `frontend/src/features/residents/ResidentProfilePage.tsx`:
  - terceira aba "Medicamentos" com o contador de ativos, `?aba=medicamentos`;
  - setas e foco no `tablist` como nas duas abas atuais;
  - sem `medicationOn`, a tela fica exatamente como hoje.
- [X] T022 [US1] `frontend/src/features/medication/MedicationTab.tsx`, conforme os prints 01 a 04, 08 e 09 do protótipo:
  - "Hoje", os grupos, as etiquetas e o item aberto (detalhes, ligação de substituição, doses de hoje, autor);
  - receitas com a visualização do arquivo;
  - o menu ⋯ de gestor e enfermeiro (editar, trocar dose, encerrar, agendamento, histórico).
- [X] T023 [US1] `frontend/src/features/medication/MedicationEditorPage.tsx`, conforme os prints 05, 06, 07 e 16:
  - novo, editar e trocar numa tela só;
  - horários fixos (diário ou dias da semana, de 1 a 12 horários, chave "Agendamento na Rotina") ou se necessário;
  - a prévia da frase;
  - erros por campo vindos do servidor;
  - `leaveGuard`;
  - uma versão de DOM por largura, como a 011.
- [X] T024 [P] [US1] `frontend/src/features/medication/{PrescriptionDialog.tsx,PrescriptionViewer.tsx,EndDialog.tsx,HistoryDialog.tsx}`: diálogos com `ActionDialog`/`BottomSheet` e foco preso.
- [X] T025 [P] [US1] `frontend/src/styles/medication.css`: o bloco `md-`, seguindo o protótipo `.docs/prototipos/medicacao/` e o DESIGN.md (use `:where()` para não subir a especificidade).

### Tests

- [X] T026 [P] [US1] `backend/tests/test_medication_rules.py`: cada `reason`, resumo semanal e diário, etiquetas por papel, validade 0/7/8/vencida, `status`/`group` em troca e encerramento.
- [X] T027 [P] [US1] `backend/tests/test_medication_routes.py`, parte de receitas e ciclo de vida:
  - upload (tipo pelos bytes, 10 MB, reenvio);
  - `prescription-in-use`;
  - arquivo `404` depois de excluir;
  - encerrar hoje e no futuro;
  - `409 medication-ended`;
  - edição sem mudança não grava;
  - arquivado `409`.
- [X] T028 [P] [US1] `backend/tests/test_medication_lists_mirror.py`: `FORMS`/`ROUTES` × `labels.ts`.
- [X] T029 [P] [US1] `frontend/tests/unit/medication-tab.test.tsx` e `medication-editor.test.tsx`.

### Critério de Conclusão

- O contrato `test_us1_…` dá 1/1 verde, e `check-contract-tests.ps1 -Slug 017-medicacao-residente` está íntegro.
- Os testes de perfil da 006, 008 e 011 continuam verdes.
- A aba bate com os prints 01 a 09 em 390 e 1440 px.

### Registro da Fase

Status: Concluída (2026-12-12). A conferência visual com os prints em navegador fica para o E2E (T049).
Feito:
- `features/medication/`:
  - `types.ts`, `api.ts` (upload cru com `requestId` na query), `labels.ts`, `format.ts`, `icons.tsx` e `messages.ts`;
  - `MedicationTab.tsx`: "Hoje"; grupos com horário / se necessário / encerrados; etiquetas do servidor; item aberto com dados, ligação de substituição (abre o item ligado), doses de hoje, última dose do "se necessário" e autor; receitas com validade; menu ⋯ (Histórico, Encerrar); aviso pós-salvamento por `flash`;
  - `MedicationEditorPage.tsx`: novo, editar e trocar numa tela; horários fixos (diário ou dias da semana, até 12) ou se necessário; a chave "Agendamento na Rotina"; aviso da via restrita pela configuração da casa; prévia "Como a equipe vai ver"; erro do servidor no campo; `requestId` por intenção; `leaveGuard`;
  - `PrescriptionDialog`, `PrescriptionViewer`, `EndDialog` e `HistoryDialog`, sobre o `ActionDialog` da 011.
- `ResidentProfilePage.tsx`: terceira aba "Medicamentos" com contador, `?aba=medicamentos` e setas nas três abas. Sem `medicationOn`, fica igual a antes.
- `AccessApp.tsx`: `medicationOn` (só com `careOn`) e as rotas `…/medicamentos/novo|<mid>|<mid>/trocar`. Mais `menu.ts` (sem barra inferior no editor), `routes.ts` (títulos) e `types.ts` (`modules.medication`).
- `styles/medication.css`: bloco `md-`, com `:where()` onde o Biome acusava especificidade descendente.
- Os botões de agendamento on/off (T037) e de "Registrar dose" no "se necessário" (T040) ficam nas fases 4 e 5.

Contrato: `pytest backend/tests/contracts/test_017_medicacao_residente.py` → 5/5 verdes (na suíte completa), trava íntegra.

Testes executados:
- `npm.cmd --prefix frontend run typecheck` e `lint`: limpos (218 arquivos).
- `npm.cmd --prefix frontend test`: **678 passed** (52 arquivos), incluindo os novos `medication-tab.test.tsx` (6) e `medication-editor.test.tsx` (5), e os de perfil, 006, 008 e 011.
- `pytest backend/tests` com `TEST_DATABASE_URL`: **954 passed** (101 s), incluindo os novos:
  - `test_medication_rules.py` (27);
  - `test_medication_routes.py` (6: receitas, encerrar, edição sem mudança, arquivado, módulo desligado);
  - `test_medication_lists_mirror.py` (2).
- `ruff check` e `ruff format --check`: limpos.
- Iterações:
  - o `Cache-Control` do arquivo sai `no-store`, porque o guarda do acesso o fixa nas APIs internas (R-011);
  - substituições multi-linha em arquivo CRLF falharam, e o arquivo foi restaurado e editado de novo.

Pendências:
- Conferir a aba e o editor com os prints 01 a 09 em 390 e 1440 px no navegador: fica para o E2E com capturas (T049).

## Phase 3 - US2: registrar a dose na Rotina (P1)

### Goal

As doses aparecem na Rotina e são registradas ("Sim"/"Não"), restritas pela via e corrigidas com histórico.

### Contrato da fase

- `test_us2_fr015_fr017_fr018_fr024_fr027_dose_na_rotina`
- `test_us2_fr019_sc004_via_restrita_e_rotas_da_rotina_recusadas`
- `test_us2_fr010_fr018_fr020_correcao_preserva_e_copia_dos_dados`

O comando está em "Path Conventions".

### Implementation

- [X] T030 [US2] `backend/app/medication/service.py`: `dose`, `record`, `correct` e `record_prn` (logic/doses.md §4 a §6), o "Hoje" (§7) e as permissões do `DoseView`. → contratos: `test_us2_fr015_…`, `test_us2_fr019_…`, `test_us2_fr010_…`
- [X] T031 [US2] `backend/app/medication/routes.py`: `/doses/{taskId}`, `/doses/{taskId}/record`, `/administrations/{id}/correct` e `/medications/{id}/prn`.
- [X] T032 [US2] `frontend/src/features/medication/DoseSheet.tsx`, conforme os prints 11, 12 e 13:
  - foto, nome, medicamento, dose, via, forma e orientações;
  - "Administrou? Sim | Não", com a observação obrigatória no "Não";
  - o bloqueio "Só enfermagem ou gestor registram esta dose";
  - correção e anteriores;
  - "Sair e liberar" (`/leave`, como a 012, R-018).
- [X] T033 [US2] `frontend/src/features/care/routine/{RoutinePage.tsx,RoutineMobile.tsx,TaskDialog.tsx,types.ts}`:
  - a linha da dose com a etiqueta "Medicamento", o ícone pela forma, a dose, a via, a etiqueta "Enfermagem" e a observação do "Não";
  - abrir uma linha `medication` usa o `DoseSheet` no lugar do `TaskDialog`;
  - as linhas atuais não mudam.

### Tests

- [X] T034 [P] [US2] `backend/tests/test_medication_routes.py`, parte de doses:
  - janela (`window-closed` no dia seguinte do seguinte);
  - `task-taken`;
  - via mudada depois da reserva;
  - correção por outro cuidador `403`;
  - prn (futuro, mais de 24 h, sem nota, via);
  - a aba Cuidados (`records`) sem doses;
  - Logs com `dose_*` e filtro por residente.
- [X] T035 [P] [US2] `frontend/tests/unit/medication-dose.test.tsx`. Os testes da Rotina (`routine*.test.tsx`) continuam verdes.

### Critério de Conclusão

- Os 3 contratos da fase dão 3/3 verdes (4/5 no arquivo, contando a Fase 2), com a trava íntegra.
- Os contratos 012, 013 e 014 seguem verdes.
- O SC-001 foi cronometrado no quickstart §3.2.

### Registro da Fase

Status: Concluída (2026-12-12), com o SC-001 a cronometrar e as telas a comparar com os prints 10 a 13 no navegador (T049/T051).
Feito:
- `features/medication/DoseSheet.tsx`: reserva ao abrir e liberação ao fechar (como a 012, R-018); "Administrou? Sim | Não" com a observação obrigatória no "Não"; registro, anteriores e correção; bloqueio por via, reserva de outra pessoa (com "Liberar a reserva") e prazo encerrado.
- `features/medication/RowMeds.tsx` e a Rotina: linha de dose na tabela do PC e nos cartões do celular, com o ícone pela forma, as etiquetas "Medicamento" e "Enfermagem", dose, via e a observação do "Não"; ações "Não administrou" e "Administrou", ou o texto de bloqueio. As linhas de cuidado não mudaram.
- A liberação ao fechar usa o "Cancelar", o X, o Esc e o clique fora, como no print 12, sem um botão "Sair e liberar" separado.
- Vista da dose: `resident.room` (respeita a visibilidade do cadastro) e `permissions.mayRecord`; linha da Rotina: `medication.mayRecord` (R-013).

Contrato: `pytest backend/tests/contracts/test_017_medicacao_residente.py` → 5/5 verdes, trava íntegra (e as travas de 001 a 015).

Testes executados:
- `typecheck` e `lint` limpos (221 arquivos); `npm run build` passa.
- Vitest: **684 passed** (53 arquivos), com os 6 novos de `medication-dose.test.tsx`; os da Rotina continuam verdes.
- `pytest backend/tests` (fora os contratos da 016) com `TEST_DATABASE_URL`: **958 passed**, com os 4 novos de dose em `test_medication_routes.py`.
- `ruff check` e `ruff format --check`: limpos.

Pendências:
- SC-001 (até 3 toques e 15 s no celular): os 3 toques saem do desenho (linha, "Administrou", "Salvar"); o tempo não foi medido.
- Conferir a linha e o popup com os prints 10 a 13 em 390 e 1440 px.

## Phase 4 - US4: horários sem agendamento na Rotina (P2)

### Goal

Ligar e desligar o "Agendamento na Rotina" no meio do dia, com cancelamento e retorno corretos.

### Contrato da fase

`test_us4_fr013_agendamento_desligado_e_religado_no_meio_do_dia`

### Implementation

- [X] T036 [US4] `backend/app/medication/service.py`: a ação `routine` (on/off) com `close_today` e `reconcile` (logic/lifecycle.md §3 e §5); rota `POST /medications/{id}/routine`. → contrato: `test_us4_…`
- [X] T037 [US4] `frontend/src/features/medication/MedicationTab.tsx`: "Ativar/Desativar agendamento" no ⋯ e na caixa "Fora da Rotina" (prints 15 e 16), com confirmação.

### Tests

- [X] T038 [P] [US4] `backend/tests/test_medication_doses.py`: `occurrences`/`desired` com `in_routine`, início futuro, `ends_on`, `ended_at`, semanal e pausa geral.

### Critério de Conclusão

O contrato `test_us4_…` está verde, e o arquivo dá 5/5 verdes com a trava íntegra.

### Registro da Fase

Status: Concluída (2026-12-12).
Feito:
- "Ativar/Desativar agendamento" no ⋯ e na caixa "Fora da Rotina", com confirmação (`RoutineToggleDialog`).
- Vista do medicamento: `routineOff {by, at}` para o "Desativado por X em …" do print 15.
- Correções de fidelidade da Fase 2: o link "Ligar a uma receita" (print 03) e "hoje às HH:MM" na última dose.
Contrato: `pytest backend/tests/contracts/test_017_medicacao_residente.py` → 5/5 verdes, trava íntegra.
Testes executados: `typecheck` limpo; Vitest `medication*` 18/18; pytest de doses, rotas e contratos 017 verdes.
Pendências: conferir os prints 15 e 16 no navegador (E2E).

## Phase 5 - US3: medicamento "se necessário" (P2)

### Goal

Registrar a dose "se necessário" pela aba e mostrar a última dose e o total do dia.

### Implementation

- [X] T039 [US3] `backend/app/medication/rules.py`/`service.py`: `lastDose` e `dosesToday` na vista `prn` (logic/doses.md §5).
- [X] T040 [US3] `frontend/src/features/medication/PrnDialog.tsx` e a caixa do "se necessário" na aba (prints 03 e 13): o horário padrão é agora, o motivo é obrigatório, a via bloqueia, e "há N min" é calculado no front.

### Tests

- [X] T041 [P] [US3] `backend/tests/test_medication_routes.py`: o último vigente depois de uma correção, o total de hoje sem as substituídas, e o intervalo não bloqueia.

### Critério de Conclusão

Os testes da fase estão verdes, e o print 03 é reproduzido na tela.

### Registro da Fase

Status: Concluída (2026-12-12).
Feito:
- `lastDose`/`dosesToday` já vinham da Fase 1; a caixa da aba ganhou "Registrar dose" (ou o bloqueio por via) e o popup `PrnDialog` (prints 03 e 13), com horário padrão agora e motivo obrigatório.
- `SheetShell`: a casca do popup saiu do `DoseSheet` para ser reusada.
- Horário maior que o de agora conta como ontem (janela de 24 h), com o aviso "Conta como ontem, …": o protótipo tem só o campo de hora.
Contrato: sem contrato nesta fase.
Testes executados: `typecheck` limpo; Vitest `medication*` 20/20; `test_medication_routes.py` 11/11 (último vigente após correção, total sem substituídas, intervalo sem bloqueio).
Pendências: conferir os prints 03 e 13 no navegador (E2E).

## Phase 6 - US5: grade do mês (P2)

### Goal

Uma grade do mês por residente, que bate célula a célula com os registros.

### Implementation

- [X] T042 [US5] `backend/app/medication/service.py`/`routes.py`: `GET /residents/{id}/grid?month=` usando `tasks.doses`, `administrations_for_resident` e `doses.grid`.
- [X] T043 [US5] `frontend/src/features/medication/GridPage.tsx` (print 14):
  - marcas ✓ ✗ ! · e hachurado;
  - contagem do "se necessário";
  - troca de mês;
  - detalhe da célula com "Corrigir" (`DoseSheet`);
  - no celular, rola até hoje;
  - acessível: tabela com cabeçalhos e a célula com o texto completo.

### Tests

- [X] T044 [P] [US5] `backend/tests/test_medication_doses.py`: grade com troca no dia 5, agendamento desligado, se necessário com 2 doses no dia 8, dia não gerado e mês futuro (SC-003).

### Critério de Conclusão

O SC-003 é verificado por teste, e a grade bate com o print 14 em 390 e 1440 px.

### Registro da Fase

Status: Concluída (2026-12-12).
Feito:
- `doses.grid` (puro), `GET /residents/{id}/grid?month=`, e `_person` (identificação com a visibilidade do cadastro) reusado pela vista da dose.
- `GridPage.tsx` (print 14): marcas, "se necessário", troca de mês (12 meses), detalhe com "Corrigir", rolagem até hoje; link "Grade do mês" na aba.
- Ordem das linhas pela do protótipo (horário, nome, início), e não por nome como dizia logic/doses.md §8.
- O botão "PDF (entrega 4)" do protótipo está lá, desativado.
Contrato: sem contrato nesta fase.
Testes executados: `test_medication_doses.py` 10/10 (SC-003: troca, desligado, se necessário, dia não gerado, mês futuro); Vitest `medication-grid.test.tsx` 2/2; `typecheck` e `lint` limpos.
Pendências: conferir o print 14 no navegador (E2E).

## Phase 7 - US6: painel e filtro "Tipo" (P3)

### Goal

O painel da Visão geral conta as doses, e a Rotina filtra por tipo.

### Implementation

- [X] T045 [US6] `frontend/src/features/care/routine/{query.ts,RoutinePage.tsx,RoutineMobile.tsx}`:
  - filtro "Tipo: Todos | Cuidados | Medicamentos", combinável;
  - `?tipo=` válido aplicado e inválido ignorado;
  - chip de filtro ativo no celular.
- [X] T046 [US6] `backend/app/logs/{store.py,postgres.py,runtime.py}`: `LogQuery.include_medication`, que oculta os eventos com `medication_id`/`prescription_id` quando o módulo está desligado. `frontend/src/features/access/LogsPage.tsx` ganha os rótulos dos 12 tipos novos.
- [X] T047 [US6] Conferir o painel 014 (`RoutinePanel`): ele já conta as doses pelo servidor. Atualizar o texto de ajuda só se o protótipo pedir. Nenhuma mudança de layout.

### Tests

- [X] T048 [P] [US6] `frontend/tests/unit/routine-type-filter.test.tsx`, e Logs no `backend/tests/test_medication_routes.py` (oculto com o módulo desligado, no fake e no PostgreSQL).

### Critério de Conclusão

O filtro funciona nas duas larguras, os Logs estão corretos e a tela do painel não mudou.

### Registro da Fase

Status: Concluída (2026-12-12).
Feito:
- Filtro "Tipo: Todos | Cuidados | Medicamentos" (PC: select; celular: chips na folha de filtros e etiqueta ativa), `?tipo=`, e o resumo acompanha o tipo. Só existe com a medicação ligada.
- Logs: `LogQuery.include_medication` e os textos dos 12 eventos em `logText.ts`.
- T047: o painel 014 não mudou; ele já conta as doses pelo servidor (contrato US2).
Contrato: sem contrato nesta fase.
Testes executados: `pytest backend/tests` (fora a 016) com PostgreSQL **971 passed**; Vitest **693 passed** (55 arquivos); `ruff`, `typecheck`, `lint` e `build` limpos.
Pendências: nenhuma além do E2E.

## Phase 8 - Polish

### Implementation

- [X] T049 `frontend/tests/e2e/access/medication.spec.ts`: as 2 jornadas de `plan.md` com `at(390, 1440)` e capturas em `.sdd/specs/017-medicacao-residente/screenshots/e2e/`. `scripts/dev/seed-access-e2e.py` passa a truncar `med_*`.
- [X] T050 `.github/workflows/ci.yml`: `node scripts/check-contract-tests.cjs --slug 017-medicacao-residente`.
- [ ] T051 Quickstart §3 (cenário, SC-001, SC-006, texto a 200%) e §3.6 (desempenho, R-007). Os números vão em `plan.md` → Execution Notes.
- [X] T052 Documentação:
  - `CLAUDE.md`: item "Feature 017" na seção Architecture (módulo, ganchos, armadilhas R-002 e D-002);
  - `.planning/memory/dados-reuso.md`: a view `med_administration_series`;
  - `.planning/backlog.md`: o status.
- [X] T053 Migração `0008` no banco da prévia: **pedir autorização ao usuário** antes; aplicar antes de qualquer push para `main`.

### Critério de Conclusão

Todos os itens do Checklist de Release estão marcados.

### Registro da Fase

Status: Parcial (2026-12-12). Falta T051 (tempos medidos por uma pessoa).
Feito:
- T049: `medication.spec.ts` (2 jornadas em 390 e 1440) e a semente trunca `med_*`.
- T050: trava da 017 no `ci.yml`.
- T052: CLAUDE.md (item 16) e `dados-reuso.md`; o backlog pelo script e pela linha das próximas entregas.
- T051, a parte automatizável: texto a 200% na aba em 390 e 1440; desempenho com 60 residentes e 1.680 doses no dia: `GET /api/care/routine` 404 ms (mediana de 5), painel 59 ms, aba 21 ms, grade 30 ms. É o tempo do servidor local, não o de desenhar a tela.
- Correções achadas pelas capturas: três abas numa linha; grade sem rolagem no PC; filtros da Rotina alinhados com o "Tipo"; textos ocultos da grade alargando a página no celular; etiqueta longa a 200%; "Tipo" e "Adicionar receita nova" no editor; "Hoje" da aba não contava as doses de hoje depois de uma troca a partir de amanhã.
Contrato: 5/5 verdes; travas de 001 a 004 e 006 a 017 íntegras.
Testes executados: `pytest backend/tests` (fora os contratos da 016) com PostgreSQL **972 passed**; Vitest **694 passed**; `ruff`, `typecheck`, `lint` e `build` limpos; E2E `test:e2e:access` **96 passed** (antes de acrescentar as capturas 04, 09, 15 e 16) e `medication.spec.ts` 4/4 depois.
Pendências:
- SC-001 e SC-006: cronometrar com uma pessoa, e rodar o quickstart §3 num celular real.
- Prints 02, 03, 04, 06 e 07: capturados, não comparados um a um. Foco visível e texto a 200% nos popups e na grade: não conferidos.
- T053 feito em 2026-12-12: o usuário autorizou e a `0008` foi aplicada em `neonurhome_preview` (`infra/db.ps1 -Environment preview -Migrate`). Produção intocada.

## Checklist de Release

- [X] Fase 1 (Fundação) concluída.
- [X] Fase 2 (US1) concluída.
- [X] Fase 3 (US2) concluída.
- [X] Fase 4 (US4) concluída.
- [X] Fase 5 (US3) concluída.
- [X] Fase 6 (US5) concluída.
- [X] Fase 7 (US6) concluída.
- [X] Os 5 testes de contrato da 017 estão verdes, e `check-contract-tests.ps1 -Slug 017-medicacao-residente` está íntegro.
- [X] As travas das features 001 a 004 e 006 a 016 estão íntegras, e os contratos de 004 e 006 a 015 seguem verdes (os da 016 só depois da feature dela).
- [X] `ruff check`/`ruff format --check`, `pytest backend/tests` (com `TEST_DATABASE_URL`), `typecheck`, `lint`, Vitest, `build` e E2E `test:e2e:access` estão verdes.
- [ ] Telas conferidas com os prints 01 a 16 do protótipo em 390 e 1440 px, com texto a 200% e foco visível.
- [X] Logs técnicos sem nome de medicamento, observação ou médico.
- [X] Com `MEDICATION_ENABLED=false`, as telas e os contratos 009 a 015 estão iguais.
- [X] Migração `0008` na prévia, com autorização registrada. Produção intocada.
- [X] Documentação atualizada (CLAUDE.md, backlog, dados-reuso).

## Phase 9: Convergence

Achados do `sdd-converge` de 2026-12-20. CRITICAL/HIGH primeiro. O contrato travado `test_us1…troca_de_dose` exige que o antigo saia como `replaced`/`ended` numa troca a partir de amanhã: as correções de T054 e T055 não podem mudar isso sem emenda aprovada.

- [X] T054 [HIGH] "Se necessário" trocado: aceitar o registro no medicamento antigo enquanto ele ainda vale (até o último dia, sem `ended_at`) e oferecer "Registrar dose" na aba. Hoje, com a troca padrão (amanhã), o antigo responde `409 medication-ended` e o novo não tem o botão. Testes de rota e de tela. (FR-011, FR-021, US3)
- [X] T055 [HIGH] Troca agendada: enquanto o antigo ainda gera doses, permitir "Encerrar" (e cancelar as doses dele) e mostrar na aba que ele ainda vale, até quando, com as doses de hoje. Hoje ele aparece em "Encerrados e substituídos" e nenhuma ação o alcança. Registrar a mudança sobre `logic/lifecycle.md` §5 em `## Riscos e Decisões`. (FR-012, FR-014, US1)
- [X] T056 [MEDIUM] Histórico do medicamento em português: traduzir `endedAt` e `endReason`, os códigos de tipo, forma e via, mostrar datas em DD/MM/AAAA e descrever a repetição e os dias da semana (hoje "08:00 → 08:00"). (FR-010, FR-025)
- [X] T057 [MEDIUM] "Trocar dose" como no print 07: campo "Receita" com "Adicionar receita nova", "Último dia" no quadro "Atual" e a chave "Agendamento na Rotina". A rota `replace` passa a aceitar `prescriptionId` e `inRoutine` opcionais; atualizar `contracts/medication-api.md`. (FR-011, protótipo aprovado)
- [X] T058 [MEDIUM] Alvos de toque de 44 px (células da grade hoje 30 × 34 px; `.md-link` sem área) e conferência de foco visível e texto a 200% nos popups e na grade em 390 e 1440. Uma isenção da grade, como na 014 (R-012), depende do usuário. (SC-007)
- [X] T059 [LOW] Recusar "se necessário" de medicamento que ainda não começou (ou com horário anterior a `startsOn`). (FR-021)
- [X] T060 [LOW] Decidir se residente arquivado permite registrar ou corrigir dose pela Rotina e pela grade; hoje permite. Ajustar conforme a decisão. (FR-029)

### Registro da Fase

Status: Concluída (2026-12-20), no branch local `fix/017-convergencia` (a partir de `origin/main`), sem commit.
Feito:
- T054/T055/T059: o substituído com troca agendada ganha `inUseUntil`: registra o "se necessário", pode ser encerrado e aparece junto dos ativos (R-018). O "se necessário" vale pelo horário em que foi dado, dentro do período.
- T056: histórico em português, datas em DD/MM/AAAA e dias da semana.
- T057: "Trocar dose" com "Último dia", "Receita" e "Agendamento na Rotina"; a rota aceita os dois campos.
- T058: 44 px no toque (grade, links, "Fechar"), e a 200% corrigidos o seletor de mês, as iniciais e o histórico.
- T060: decisão do usuário aceita (2026-12-20): arquivado ainda registra e corrige dose já prevista; nada mudou no código, há teste que fixa (R-019).
Contrato: 5/5 verdes; travas de 001 a 015 e 017 íntegras.
Testes executados: `pytest backend/tests` com PostgreSQL **977 passed**; `ruff check`/`format --check`; Vitest **699 passed**; `typecheck`; `lint`; `build`; E2E `test:e2e:access` **96 passed** (antes dos dois últimos ajustes de CSS) e `medication.spec.ts` 4/4 depois.
Pendências:
- T051 (tempos com uma pessoa e celular real).
- A 200% não foi aberto o popup do dia "se necessário" da grade.
- Prints comparados nesta sessão: 03, 04, 06, 07, 09 e 14 em 390 (e 14 em 1440); os demais em 1440 não.
