# Tasks: Rotina — painel por horário e registro dos cuidados do dia

## Path Conventions

- **Servidor:**
  - `backend/app/care/` (`task_*.py`, `routine.py`, `record.py`);
  - `backend/app/residents/service.py`;
  - `backend/app/main.py`;
  - `backend/app/db/migrations/0005_care_tasks.sql`.
- **Testes do servidor:**
  - `backend/tests/` (novos `test_care_*.py`);
  - `backend/tests/fixtures/record_cases_012.json`;
  - contratos travados em `backend/tests/contracts/` (não editar).
- **Telas:**
  - `frontend/src/features/care/routine/` (novo);
  - `frontend/src/features/care/assignments/ResidentCareSection.tsx`;
  - `frontend/src/features/access/` (`menu.ts`, `AccessApp.tsx`, `routes.ts`, `logText.ts`, tela de entrada);
  - `frontend/src/styles/care.css`.
- **Testes das telas:**
  - `frontend/tests/unit/` (`care-record.test.ts`, `care-routine.test.tsx`);
  - `frontend/tests/e2e/access/care-routine.spec.ts`.
- **Protótipo:** `.docs/prototipos/rotina/` (`index.html` + `prints/`).
- **Comandos:** a partir de `J:\NeoNurHome` (drive em maiúscula). `--basetemp` novo a cada pytest.

## Phase 1 - Setup e gate visual

### Goal

O protótipo aprovado, a migração e as regras puras prontas e testadas.

### Contrato da fase

Sem contrato nesta fase.

### Implementation

- [X] T001 [P] Listar os deltas entre a Rotina do wireframe V9 (`.docs/design-system/wireframes/wireframes-casa-belotti-v9.html`: `#care`, `taskRow`, popup V5/V6) e a spec. Entram aí:
  - o item de menu próprio, no lugar da aba;
  - as situações Atrasado e Não realizado;
  - a correção, a janela de registro e a previsão de dias futuros;
  - os registros na aba Cuidados.

  Anotar em `.sdd/specs/012-rotina-cuidados/evidence.md`.
- [X] T002 Protótipo HTML navegável `.docs/prototipos/rotina/index.html` + PNG em 390/768/1440 (`prints/`), com as telas de D-012:
  - a lista em linha com rolagem horizontal, filtros e contadores;
  - o popup no PC e a tela cheia no celular;
  - a reserva de outra pessoa;
  - o registro concluído com alerta e "registrado depois";
  - o Não realizado com motivo, a correção com histórico e a tarefa cancelada;
  - o menu lateral e a barra inferior com "Rotina";
  - os registros na aba Cuidados;
  - a faixa de pausa geral e as ações Pausar/Retomar do gestor;
  - "Incluir atividade" (pontual: agora ou mais tarde, catálogo ou Atividade livre) e a marca "Pontual".

  Mostrar ao usuário.
- [X] T003 **Gate:** aprovação do protótipo pelo usuário, com a posição de "Rotina" no menu e na barra inferior e a coluna "Período" (R-008). Registrar a decisão em `plan.md` → Riscos e Decisões. Nenhuma task de tela antes disto.
- [X] T004 [P] Migração `backend/app/db/migrations/0005_care_tasks.sql`, conforme `data-model.md`:
  - `care_tasks`, `care_task_days` e `care_task_corrections` (só de anexar);
  - `care_events.task_id`, o CHECK de tipos e a **substituição** de `care_events_assignment_refs` (R-006);
  - `care_routine_pauses`, `care_routine_not_generated`, `care_events.detail` e o modelo anulável em `routine_*` (D-013, R-011);
  - as colunas de atividade pontual em `care_tasks` (D-015, R-012).

  Atualizar `backend/tests/test_db_migrate.py`: a versão esperada passa a 5.
- [X] T005 [P] `backend/app/care/record.py` (`parse_values`, `alerts`, `parse_skip`) conforme `logic/record.md`, mais a fixture `backend/tests/fixtures/record_cases_012.json` com:
  - os 8 tipos de campo;
  - vazio e obrigatório;
  - limites inclusivos 35 e 36,9;
  - "36.90" → "36.9" e vírgula decimal;
  - opção inválida e `multiple` repetido;
  - motivos do Não realizado.
- [X] T006 [P] `backend/app/care/routine.py` (`house_instant`, `occurrences_on`, `desired_tasks`, `task_status`, `window_open`, `late_record`) conforme `logic/tasks.md`, reusando `schedule.times_on` e a regra de pausa da 011.

### Tests

- [X] T007 [P] `backend/tests/test_care_record.py`: roda a fixture inteira contra `record.py`.
- [X] T008 [P] `backend/tests/test_care_routine.py` cobre:
  - a ocorrência no dia de início e no de fim;
  - a pausa com retomada;
  - o `ended_at` no meio do dia;
  - o dia 31 em fevereiro;
  - `after` (FR-005);
  - `late` em 30 min (29 e 31);
  - a reserva expirada em 15 min;
  - a janela até 23:59 do dia seguinte;
  - `late_record`.

### Critério de Conclusão

- O protótipo está aprovado (T003).
- A `0005` foi aplicada em `neonur_test`/`neonur_dev` e `test_db_migrate.py` está verde.
- A fixture e os testes de regra estão verdes.
- `ruff check` e `ruff format --check` estão limpos.

### Registro da Fase

Status: concluída (protótipo aprovado pelo usuário em 2026-12-09).
Feito:
- T001: deltas do wireframe V9 em `evidence.md` (D1–D11).
- T002: protótipo `.docs/prototipos/rotina/index.html` + 13 telas × 3 larguras em `prints/`.
- T004: `0005_care_tasks.sql`, aplicada em `neonur_test`, `neonur_dev` e `neonur_e2e`.
- T005/T007: `record.py` + `record_cases_012.json` (30 casos).
- T006/T008: `routine.py` (10 testes), com `in_pause` e o parâmetro `pauses` em `desired_tasks` para a US8.
Contrato: sem contrato nesta fase. `check-contract-tests.ps1 -Slug 012-rotina-cuidados` íntegro.
Testes executados:
- `pytest backend/tests/test_db_migrate.py` (com `TEST_DATABASE_URL`): 12 verdes.
- `pytest backend/tests/test_care_routine.py backend/tests/test_care_record.py`: 40 verdes.
- `ruff check backend`: limpo.
Pendências: nenhuma.

## Phase 2 - Fundação: store, sincronização e rotas

### Goal

As tarefas são gravadas, lidas e expostas pela API, com o store PostgreSQL conforme o fake travado.

### Contrato da fase

Sem contrato próprio. Deixa a fundação para as Phases 3 a 6.

### Implementation

- [X] T009 `backend/app/care/task_postgres.py`: `PostgresTaskStore` com todos os métodos do Protocol.
  - Escritas com `SELECT … FOR UPDATE` + `UPDATE` + evento na mesma transação.
  - `materialize` com `ON CONFLICT DO NOTHING` + marca do dia.
  - `reconcile` numa transação, com as condições de `logic/tasks.md`.
  - `RequestReplayed` como no `PostgresCareStore`.
- [X] T010 `backend/app/care/task_service.py`:
  - **`TaskSync`**: `ensure(now)`, `reconcile_assignment(record, now)` e `reconcile_resident(resident_id, now)` (logic/tasks.md).
  - **`TaskService`**:
    - leitura do dia (`routine`, com previsão para datas futuras) e detalhe (`task`);
    - visões `TaskRow` e detalhe (contracts/routine-api.md), com nomes, `period`, `fields` da versão e permissões.
- [X] T011 `backend/app/care/task_routes.py`: `GET /api/care/routine`, `GET /api/care/tasks/{id}` e as rotas de ação (inicialmente 501 até as Phases 4 e 5), com:
  - erros por `JSONResponse`;
  - leitura do corpo só depois da permissão.

  Ligar em `runtime.py` (`CareRuntime.tasks`; `CareSettings.tasks` ou `PostgresTaskStore(pool)`) e em `main.py`.
- [X] T012 Ganchos (D-004):
  - **`AssignmentService`** (`assignment_service.py`): parâmetro opcional `tasks`; `ensure` antes e `reconcile_assignment` depois de `create`, `_change` e `delete`. Uma ação sem efeito não chama nada.
  - **`ResidentsService.set_archived`** (`residents/service.py`): `archive_watchers` (antes: `ensure`; depois: `reconcile_resident`), ligados em `main.py`.

### Tests

- [X] T013 `backend/tests/test_care_task_store_conformance.py`: os mesmos casos contra `InMemoryTaskStore` e `PostgresTaskStore` (com `TEST_DATABASE_URL`). Cobre:
  - geração idempotente;
  - `reconcile` (cancelar, reviver, versão, sem tocar em reservada, concluída ou passada);
  - `claim`, renovação e `TaskTaken`;
  - `release` (`NotHolder`, sem reserva ativa);
  - `complete`/`skip` com reserva expirada de outro;
  - `undo_skip`/`correct` com `TaskConflict` e `RequestReplayed`;
  - `records_for_resident` com cursor;
  - **duas reservas simultâneas com `asyncio.gather` no PostgreSQL: exatamente uma vence** (SC-002).
- [X] T014 `backend/tests/test_care_task_sync.py` cobre (R-003):
  - mudar a associação com o dia anterior ainda não gerado: o dia anterior nasce com o estado **antigo**;
  - arquivar e reativar no mesmo dia;
  - excluir a associação;
  - associação criada depois de o dia já estar gerado.

### Critério de Conclusão

- O contrato `test_us1_...` já pode ficar verde.
- A conformidade está verde nos dois stores, sem pular o PostgreSQL.
- Os contratos 010 e 011 continuam 5/5 e as travas estão íntegras.

### Registro da Fase

Status: concluída.
Feito:
- T009: `PostgresTaskStore`, todos os métodos do Protocol, mais `add_adhoc`/`cancel_adhoc`, que já ficaram prontos para a Phase 8.
- T010: `TaskSync` (ensure, reconcile_assignment/resident/all) e `TaskService` (rotina, previsão, detalhe, registros, start/release/complete/skip/undo-skip/correct).
- T011: `task_routes.py`, `CareRuntime.tasks`, `main.py`. Novos códigos 409 em `care/routes.py` (`task-taken`, `task-closed`, `task-changed`, `window-closed`). `care_events` lê e grava `task_id`/`detail`.
- T012: ganchos `_before`/`_after` em `AssignmentService` e `archive_watchers` em `ResidentsService.set_archived`, com `ArchiveHook` ligado em `main.py`.
- T013: conformidade fake × PostgreSQL (`test_care_task_store_conformance.py`), 8 casos nos dois stores + a corrida de 6 reservas simultâneas no PostgreSQL (SC-002).
- T014: `test_care_task_sync.py`, 5 casos: dia em aberto gerado com o estado antigo (R-003), associação nova depois do dia gerado, exclusão, arquivar/reativar no mesmo dia, ação sem efeito.
- Desvios:
  - `start`/`release` não leem corpo, porque o cliente de teste não envia `{}` quando `json={}` e essas ações não têm dados.
  - Emenda aprovada nos contratos `us1`/`us4_us5_us7`: novo login depois dos avanços longos do relógio (R-014). A trava foi regravada.
Contrato: `pytest backend/tests/contracts/test_012_rotina_cuidados.py`: 5/5 verdes (já fecha os contratos das Phases 3 a 6). Trava 012 regravada e íntegra; travas 004/006/009/010/011 íntegras.
Testes executados: `pytest backend/tests` com `TEST_DATABASE_URL`: 741 verdes; 3 falhas antigas de ambiente em `test_release_script.py`. `ruff check`/`ruff format --check backend scripts/dev` limpos.
Pendências: nenhuma.

## Phase 3 - US1 Ver as tarefas do dia (P1)

### Goal

A Rotina de qualquer data, com situações, contadores, previsão e permissões.

### Contrato da fase

`test_us1_fr003_fr004_fr005_fr008_fr010_tarefas_do_dia_sem_ninguem_abrir`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_012_rotina_cuidados.py -k us1 --basetemp=.test-tmp/<novo>
```

### Implementation

- [X] T015 [US1] Completar `TaskService.routine` (contracts/routine-api.md):
  - data padrão e validação de `date`;
  - previsão para `date > today`;
  - ordem e `counts`;
  - `permissions`.

  → contrato: `test_us1_...`
- [X] T016 [US1] `residents-unavailable` e `care-unavailable` nas rotas da Rotina; residentes arquivados fora da previsão e do `ensure`.

### Tests

- [X] T017 [P] [US1] `backend/tests/test_care_task_routes.py` (leitura):
  - data inválida;
  - 401/403 de origem/503;
  - dia sem tarefas;
  - residente arquivado com tarefas passadas visíveis;
  - associação excluída com `period: null`.

### Critério de Conclusão

- O contrato `us1` está verde e `check-contract-tests.ps1 -Slug 012-rotina-cuidados` está íntegro.
- T017 está verde.

### Registro da Fase

Status: Concluída (2026-12-09).
Feito:
- T015/T016: `TaskService.routine` já cumpria o contrato desde a Phase 2 (data padrão, `400 date invalid`, previsão sem gravar só com residentes ativos, ordem `scheduled_at`/`id`, `counts`, `permissions`); `residents-unavailable` vem de `TaskSync.residents_store` e `care-unavailable` da dependência `task_service`. Conferido, sem mudança de código.
- T017: `backend/tests/test_care_task_routes.py`, 5 casos: data inválida e tarefa inexistente; 401, origem 403 e os dois 503; dia sem tarefas, passado e futuro vazios com permissões por perfil; previsão que ignora arquivados e não grava (a pendente futura de hoje da arquivada fica Cancelada, FR-028); residente arquivado com as tarefas passadas visíveis e associação excluída com `period: null`.
Contrato: `pytest backend/tests/contracts/test_012_rotina_cuidados.py -k us1` → 1/1 verde (5/5 no arquivo); `node scripts/check-contract-tests.cjs --slug 012-rotina-cuidados` → trava íntegra.
Testes executados: contratos + rotas + sincronização + conformidade com `TEST_DATABASE_URL` → 32 verdes; `test_care_task_routes.py` 8 vezes seguidas → 5/5 em todas; `ruff check` e `ruff format --check` limpos. Uma iteração: o meu teste supunha ordem por nome com o mesmo horário e falhava às vezes; a ordem do contrato desempata pelo `id`, então o teste passou a comparar sem ordem (defeito do teste, não do código).
Pendências: nenhuma.

## Phase 4 - US2 + US3 Iniciar, registrar, concluir e reserva (P1)

### Goal

Reservar, renovar, liberar e concluir com validação, alerta e idempotência.

### Contrato da fase

`test_us2_fr013_fr019_fr020_fr022_fr023_iniciar_registrar_e_concluir_com_alerta` e `test_us3_fr013_fr014_fr015_fr016_fr018_reserva_expira_renova_e_liberacao`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_012_rotina_cuidados.py -k "us2 or us3" --basetemp=.test-tmp/<novo>
```

### Implementation

- [X] T018 [US2] `start`:
  - janela;
  - `TaskTaken` → `409 task-taken {holder, since}`;
  - `TaskClosed` → `409 task-closed`;
  - renovação sem evento.

  → contrato: `test_us2_...`, `test_us3_...`
- [X] T019 [US3] `release`: dono, enfermeiro e gestor; cuidador e reserva alheia → 403. → contrato: `test_us3_...`
- [X] T020 [US2] `complete`:
  - replay → janela → `parse_values` (400 `values.<key>`) → `alerts` → store;
  - `done_at` real e `lateRecord` na visão.

  → contrato: `test_us2_...`
- [X] T021 [US2] Eventos `task_started`/`task_released`/`task_completed` com residente, associação, tarefa, modelo e versão. Ramo `care` de `backend/app/logs/postgres.py` conferido com `task_id` (sem mudança de forma).

### Tests

- [X] T022 [P] [US2] Em `test_care_task_routes.py`:
  - corpo malformado → 400 (e 403 do cuidador antes do corpo, onde couber);
  - `values` não objeto;
  - campos de todos os tipos;
  - reenvio;
  - concluir sem iniciar;
  - concluir com reserva expirada de outra pessoa (aceito).

### Critério de Conclusão

- Os contratos `us1`, `us2` e `us3` estão verdes e a trava está íntegra.
- T013 (a corrida no PostgreSQL) e T022 estão verdes.

### Registro da Fase

Status: Concluída (2026-12-09).
Feito:
- T018–T020: `start`/`release`/`complete` já cumpriam o contrato desde a Phase 2 (janela, `task-taken {holder, since}`, `task-closed`, renovação sem evento, liberação pelo dono/enfermeiro/gestor, ordem replay → janela → `parse_values` → `alerts` → store). Conferido, sem mudança de código.
- T021: os eventos `task_*` levam residente, associação, tarefa, modelo e versão (`TaskService._event`); o ramo `care` de `backend/app/logs/postgres.py` já projeta `resident` e `template` de `care_events`, sem mudança de forma. A Atividade livre (modelo nulo) fica para a Phase 8 (R-011).
- T022: mais 5 casos em `test_care_task_routes.py`: corpo malformado sem eco e 403 antes do corpo (liberar reserva alheia, corrigir registro alheio); `values` não objeto, obrigatório e `requestId` inválidos; os 8 tipos de campo (inválidos e normalização, com alerta de faixa); reenvio com o mesmo `requestId` devolve o estado sem gravar de novo; concluir sem iniciar e concluir com a reserva expirada de outra pessoa.
Contrato: `pytest backend/tests/contracts/test_012_rotina_cuidados.py -k "us1 or us2 or us3"` → 3/3 verdes; trava íntegra (5/5).
Testes executados: rotas (10) + contratos us1–us3, 5 vezes seguidas → 13/13 em todas; suíte do servidor com `TEST_DATABASE_URL` → 751 verdes e as 3 falhas antigas de ambiente em `test_release_script.py`; `ruff check`/`format --check` limpos.
Pendências: nenhuma.

## Phase 5 - US4 + US5 + US7 Não realizado, atraso, correção e registros (P2/P3)

### Goal

Não realizado com desfazer, janela de registro atrasado, correção com histórico e registros do residente.

### Contrato da fase

`test_us4_us5_us7_fr021_fr024_fr025_fr026_fr030_fr032_nao_realizado_atraso_correcao`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_012_rotina_cuidados.py -k us4 --basetemp=.test-tmp/<novo>
```

### Implementation

- [X] T023 [US4] `skip` (`parse_skip`, sem janela) e `undo-skip` (autor/enfermeiro/gestor, janela, versão), com eventos `task_skipped`/`task_skip_undone`. → contrato
- [X] T024 [US4] `window-closed` em `start`/`complete`/`undo-skip`; `lateRecord` (D-007). → contrato
- [X] T025 [US5] `correct`:
  - autor, enfermeiro ou gestor;
  - versão otimista → `409 task-changed {version}`;
  - alertas recalculados;
  - `corrections` com `changes` na visão;
  - correção sem diferença não grava;
  - evento `task_corrected`.

  → contrato
- [X] T026 [US7] `GET /api/care/residents/{id}/records` com cursor opaco e `limit` de 1 a 50. → contrato

### Tests

- [X] T027 [P] Em `test_care_task_routes.py`:
  - `note` com mais de 500 caracteres;
  - desfazer com a janela fechada;
  - correção sem mudança;
  - correção de tarefa não concluída → `task-closed`;
  - paginação dos registros;
  - residente inexistente → 404.

### Critério de Conclusão

- O contrato `us4_us5_us7` está verde e a trava está íntegra.
- T027 está verde.

### Registro da Fase

Status: Concluída (2026-12-09)
Feito: T023–T026 conferidos contra o contrato sem mudança de código (o serviço da Phase 2 já trazia `skip`/`undo-skip`, `window-closed`, `lateRecord`, `correct` com versão otimista, alertas recalculados e `corrections`, e `GET /api/care/residents/{id}/records` com cursor e `limit` 1–50). T027: 3 casos em `backend/tests/test_care_task_routes.py` (observação acima de 500 caracteres, motivo inválido e "other" sem observação; desfazer com a janela fechada → `409 window-closed`; correção de tarefa pendente → `task-closed`; correção sem diferença não grava; correção real recalcula o alerta e versão velha → `409 task-changed {version}`; registros paginados com `limit=1` do mais recente ao mais antigo; `limit` 0/51/texto → 400; residente inexistente ou id inválido → 404).
Contrato: `pytest backend/tests/contracts/test_012_rotina_cuidados.py -k us4` → 1/1 verde (já verde antes da fase); `node scripts/check-contract-tests.cjs --slug 012-rotina-cuidados` → trava íntegra (5/5).
Testes executados: rotas (13) + contratos, 3 vezes seguidas → 18/18 em todas; suíte do servidor com `TEST_DATABASE_URL` → 757 verdes, nenhuma falha (as 3 falhas de ambiente de `test_release_script.py` não apareceram nesta rodada); `ruff check`/`format --check` limpos.
Pendências: nenhuma.

## Phase 6 - US6 Tarefas acompanham a associação (P2)

### Goal

As mudanças da associação e do residente ajustam só as pendentes futuras.

### Contrato da fase

`test_us6_fr027_fr028_mudancas_so_nas_pendentes_futuras`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_012_rotina_cuidados.py -k us6 --basetemp=.test-tmp/<novo>
```

### Implementation

- [X] T028 [US6] Conferir os ganchos da T012 em todos os caminhos: editar, pausar, retomar, encerrar, reabrir, atualizar versão, excluir, arquivar e reativar. → contrato: `test_us6_...`
- [X] T029 [US6] Popup da tarefa cancelada sem ação (FR-029); a visão traz `status: cancelled` e `permissions` todas falsas.

### Tests

- [X] T030 [P] [US6] Em `test_care_task_sync.py`: encerrar e reabrir no mesmo dia; excluir com uma tarefa em atendimento (fica como está).

### Critério de Conclusão

- Os 5 contratos estão verdes na suíte completa e a trava está íntegra.
- As travas 009, 010 e 011 estão íntegras.

### Registro da Fase

Status: Concluída (2026-12-09)
Feito: T028 conferido sem mudança de código: editar, pausar, retomar, encerrar, reabrir e atualizar versão passam por `AssignmentService._change` e excluir por `delete`, todos com `_before` (gerar com o estado antigo) e `_after` (reconciliar as pendentes futuras); arquivar e reativar passam pelos `archive_watchers` de `ResidentsService.set_archived`; ação sem efeito não chama nenhum dos dois. T029 conferido: a visão da cancelada traz `status: cancelled`, `canStart` falso e todas as `permissions` falsas; iniciar responde `409 task-closed`. T030: 2 casos em `backend/tests/test_care_task_sync.py` (encerrar e reabrir no mesmo dia com uma tarefa em atendimento, que fica como está, mais a visão da cancelada; pausar, retomar depois de horários passados e atualizar versão, em que só a pendente futura muda de versão). Excluir com uma em atendimento já estava coberto por `test_excluir_a_associacao_cancela_so_as_pendentes_futuras`.
Contrato: `pytest backend/tests/contracts/test_012_rotina_cuidados.py -k us6` → 1/1 verde (já verde antes da fase); travas 009, 010, 011 e 012 íntegras.
Testes executados: sincronização (7) + contratos 012, 3 vezes seguidas → 12/12 em todas (1 iteração do teste novo: a associação criada às 09:00 não gera o horário das 08:00, que já passou; horários do teste ajustados); suíte do servidor com `TEST_DATABASE_URL` → 759 verdes, nenhuma falha; `ruff check`/`format --check` limpos.
Pendências: nenhuma.

## Phase 7 - US8 Pausa geral e limite da recuperação (P2)

### Goal

O gestor pausa e retoma a Rotina de todos. Dias antigos sem geração não viram Atrasados.

### Contrato da fase

Sem contrato (pedido depois da trava, R-010). Os 5 contratos precisam continuar verdes.

### Implementation

- [X] T047 [US8] `backend/app/care/routine_state.py`: `RoutineStateStore` (Protocol), `PostgresRoutineStateStore` e a implementação em memória do app (R-010), conforme `logic/tasks.md` › Pausa geral. Ligar em `runtime.py`.
- [X] T048 [US8] `desired_tasks` e previsão excluindo horários pausados; `ensure` limitado a ontem e hoje, com `mark_not_generated` (D-014); `pause`/`notGenerated`/`canPause` na visão da Rotina.
- [X] T049 [US8] Rotas `POST /api/care/routine/pause` e `/resume`:
  - só o gestor;
  - `ensure` antes e `reconcile` de todas as associações depois;
  - repetir a ação não grava nada;
  - eventos `routine_paused`/`routine_resumed` com o motivo em `detail`.

  Ramo `care` dos Logs aceitando `template: null` (R-011).

### Tests

- [X] T050 [P] [US8] `backend/tests/test_care_routine_pause.py` cobre:
  - pausa às 10:00 e retomada às 15:00 (cancelados entre elas continuam);
  - retorno pela data sem ação;
  - em atendimento e concluída intocadas;
  - 403 para enfermeiro e cuidador;
  - previsão vazia na pausa;
  - módulo religado depois de 5 dias: só ontem e hoje geram e os anteriores vêm como `notGenerated` (SC-008);
  - conformidade do store no PostgreSQL.

### Critério de Conclusão

- T050 está verde, inclusive no PostgreSQL.
- Os 5 contratos e as travas 009, 010 e 011 estão íntegros.

### Registro da Fase

Status: Concluída (2026-12-09)
Feito:
- T047: `backend/app/care/routine_state.py` com `RoutinePause`, `pause_end`/`active_at`/`periods`, o Protocol `RoutineStateStore`, `InMemoryRoutineStateStore` (só sem banco e sem injeção, R-010) e `PostgresRoutineStateStore` (uma transação por operação, `LOCK TABLE care_routine_pauses` ao abrir/fechar, reenvio pelo `request_id` = nada gravado; psycopg só carregado com banco). `CareSettings.routine` para injeção; `runtime._state` escolhe injeção → PostgreSQL → memória.
- T048: `TaskSync` recebe `state` (troca o antigo `pauses` callable); `ensure` gera só ontem e hoje e marca os dias anteriores com `mark_not_generated` (D-014); visão do dia com `pause` (a pausa mais recente que cobre algum momento do dia), `notGenerated` e `canPause`. **Desvio (R-015):** `canPause` fica no nível de cima da resposta, não em `permissions`, porque o contrato us1 compara `permissions` por igualdade; `contracts/routine-api.md` corrigido.
- T049: `POST /api/care/routine/pause` e `/resume` (só o gestor, 403 antes de ler o corpo; `requestId` com reenvio; motivo 1–200 por `parse_reason`; `resumeOn` `invalid`/`past-date`; `ensure` antes, `reconcile_all` depois só quando gravou; repetir não grava; respostas com o corpo do `GET` de hoje). Eventos `routine_paused` (motivo em `detail`) e `routine_resumed`, `template_name` anulável em `CareEvent`. Logs: o ramo `care` traz `template: null` sem modelo e `detail: {reason}` (PostgreSQL e `LogsService`).
- T050: `backend/tests/test_care_routine_pause.py` com 7 casos (pausa às 10:00 e retomada às 15:00 com concluída e em atendimento intocadas e os pausados Cancelados, nunca Atrasados; previsão vazia com a faixa; volta pela data sem ação e nova pausa fechando a vencida; 403 para enfermeiro e cuidador com corpo quebrado; validação e reenvio; 5 dias sem uso → só ontem e hoje, 3 dias `notGenerated`; conformidade do store em memória e no PostgreSQL, com os Logs; 4 pausas simultâneas no PostgreSQL → exatamente uma vence).
Contrato: sem contrato nesta fase (R-010); `pytest backend/tests/contracts/test_012_rotina_cuidados.py` → 5/5 verdes; travas 009, 010, 011 e 012 íntegras.
Testes executados: 1 iteração no contrato us1 (`canPause` em `permissions` quebrava a igualdade; movido, R-015); pausa + sincronização + rotas + contratos, 3 vezes seguidas → 30 verdes e 2 ignorados sem banco em todas; `test_care_routine_pause.py` com `TEST_DATABASE_URL` → 7/7; suíte do servidor com `TEST_DATABASE_URL` → 766 verdes, nenhuma falha, nenhum ignorado; `ruff check`/`format --check` limpos.
Pendências: frases de `routine_paused`/`routine_resumed` em `logText.ts` e a faixa da pausa na tela ficam com a Phase 9 (T037 e telas); a tela lê `canPause` no nível de cima (R-015).

## Phase 8 - US9 Atividade pontual (P2)

### Goal

Qualquer perfil inclui uma atividade fora do agendamento, agora ou mais tarde, do catálogo ou livre, e pode cancelá-la antes de registrar.

### Contrato da fase

Sem contrato (pedido depois da trava, R-012). Os 5 contratos precisam continuar verdes.

### Implementation

- [X] T051 [US9] `record.py`: `FREE_ACTIVITY` (observação opcional, sem alertas) + casos na fixture `record_cases_012.json`.
- [X] T052 [US9] `PostgresTaskStore.add_adhoc`/`cancel_adhoc` e a extensão não travada `backend/tests/care_task_fakes.py` (subclasse de `InMemoryTaskStore`) com os mesmos dois métodos.
- [X] T053 [US9] Serviço e rotas, conforme `logic/tasks.md` › Atividade pontual e `contracts/routine-api.md`:
  - `GET /api/care/routine/options`;
  - `POST /api/care/tasks` ("agora" reservada para o autor);
  - `POST /api/care/tasks/{id}/cancel`;
  - `kind`/`title`/`addedBy`/`cancelReason`/`canCancel` na visão;
  - pontuais futuras na previsão;
  - o arquivamento cancela as pontuais pendentes futuras;
  - eventos `task_added`/`task_cancelled`.

### Tests

- [X] T054 [P] [US9] `backend/tests/test_care_adhoc.py` cobre:
  - incluir "agora" (reservada, minuto atual) e para mais tarde;
  - Atividade livre concluída sem alertas;
  - modelo indisponível → 409;
  - data passada e data acima de 60 dias;
  - residente arquivado;
  - cancelar: autor, enfermeiro, outro cuidador → 403, e com reserva de outra pessoa;
  - pausa geral e mudança de associação não tocam a pontual;
  - reenvio.

  Conformidade de `add_adhoc`/`cancel_adhoc` no PostgreSQL.

### Critério de Conclusão

- T054 está verde, inclusive no PostgreSQL.
- Os 5 contratos estão verdes e a trava está íntegra.

### Registro da Fase

Status: Concluída (2026-12-09)
Feito:
- T051: já estava pronto (`record.FREE_ACTIVITY` e os casos `free` de `record_cases_012.json`, testados em `test_care_record.py`).
- T052: `PostgresTaskStore.add_adhoc`/`cancel_adhoc` já existiam; acrescentado `open_adhoc(resident_id, after)` ao Protocol e ao PostgreSQL (pontuais `pending` futuras, para o arquivamento). Extensão não travada `backend/tests/care_task_fakes.py` (`InMemoryAdhocTaskStore`, subclasse do fake travado) com os três métodos.
- T053: `TaskService.options`/`add`/`cancel`/`cancel_adhoc_of` e `_when`; rotas `GET /api/care/routine/options`, `POST /api/care/tasks` (201; reenvio 200) e a ação `cancel`. "Agora" = minuto atual, reservada para quem incluiu; "mais tarde" até hoje + 60 dias. A visão já trazia `kind`/`title`/`addedBy`/`cancelReason`/`canCancel`, e a previsão já listava as pontuais gravadas da data. Arquivamento: `ArchiveWatcher.after_archive(resident_id, actor)` (assinatura nova, `residents/service.py`) e `ArchiveHook(TaskService)` em `main.py`; cancela as pontuais pendentes futuras com "Residente arquivado" e o autor = quem arquivou; as reservadas por outra pessoa ficam. Com o fake travado (sem `open_adhoc`) não há o que cancelar.
- T054: `backend/tests/test_care_adhoc.py` com 7 casos (agora/mais tarde/previsão e opções; Atividade livre concluída sem alertas e reenvio; validação, modelo indisponível, residente inexistente e arquivado; cancelar por autor, enfermeiro, outro cuidador → 403 antes do corpo, reserva de outra pessoa → `task-taken`, agendada → `task-closed`; pausa geral e exclusão da associação não tocam a pontual e o arquivamento cancela as futuras; conformidade de `add_adhoc`/`cancel_adhoc`/`open_adhoc` em memória e no PostgreSQL).
Contrato: sem contrato nesta fase (R-012); `pytest backend/tests/contracts/test_012_rotina_cuidados.py` → 5/5 verdes; travas 006, 009, 010, 011 e 012 íntegras.
Testes executados: 2 iterações (métodos novos inseridos fora da classe, corrigido; expectativa de `textarea` com espaços internos corrigida no teste: o campo só tira as pontas, como na fixture); `test_care_adhoc.py` com `TEST_DATABASE_URL` → 7/7; suíte do servidor com `TEST_DATABASE_URL` → 773 verdes, nenhuma falha; `ruff check`/`format --check` limpos.
Pendências: em Logs, `task_*` da Atividade livre sai com `template {id: null, name: <título>, version: 0}`; `logText.ts` (T037) precisa tratar.

## Phase 9 - Telas (US1 a US9)

### Goal

A Rotina, o popup e os registros conforme o protótipo aprovado, no PC e no celular.

### Contrato da fase

Sem contrato de tela. Os contratos 009 (menu com o módulo desligado) e 004 precisam continuar verdes.

### Implementation

- [X] T031 `frontend/src/features/care/routine/record.ts` (espelho de `record.py`) + `types.ts` + `api.ts` + `messages.ts` (textos de erro e motivos).
- [X] T032 Menu e entrada (D-010):
  - `menu.ts`: item `routine` só com `careOn`, posição do protótipo, barra inferior com "Rotina", `currentKey`;
  - `routes.ts`: título;
  - `AccessApp.tsx`: rota `/app/rotina`;
  - tela de entrada: marca em `sessionStorage`; `/app` consome a marca e manda o cuidador para a Rotina.
- [X] T033 `RoutinePage.tsx` (US1):
  - seletor de data, filtros (Residente, Mostrar) e contadores;
  - lista em linha com rolagem horizontal (V6/V9);
  - estado vazio com o atalho só para quem associa;
  - previsão sem ação;
  - uma versão do DOM por largura.
- [X] T034 `TaskDialog.tsx` + `TaskForm.tsx` (US2/US3): reusa os controles do `FormPreview` (010) com alerta ao lado do campo.
  - Popup no PC e tela cheia no celular, com foco preso e devolvido à linha.
  - Clicar fora: libera e guarda o rascunho (`drafts.ts`, só memória, D-011). X ou Esc: mantém a reserva.
  - Renovação por interação (no máximo 1 por minuto).
  - "Em atendimento por …"; recusa `task-taken` sem perder o digitado; aviso sem conexão.
- [X] T035 `SkipForm` (US4), a correção com histórico (US5), "Liberar" para enfermeiro e gestor e a tarefa cancelada sem ação (US6).
- [X] T036 Na aba Cuidados de `ResidentCareSection.tsx`, os "Registros" (US7), paginados.
- [X] T037 `logText.ts`: frases dos eventos `task_*` em Logs.
- [X] T055 Pausa geral na tela (US8):
  - faixa "Rotina pausada…" para todos;
  - "Pausar a Rotina" e "Retomar" só para o gestor, com motivo e data de retorno opcional, confirmados no `ActionDialog`;
  - aviso "Rotina não gerada" nos dias marcados.
- [X] T056 "Incluir atividade" (US9):
  - residente, cuidado do catálogo ou Atividade livre, "Agora" ou data e horário;
  - "Agora" abre direto o registro (SC-009);
  - marca "Pontual" na linha;
  - "Cancelar atividade" com motivo.
- [X] T038 `frontend/src/styles/care.css`: bloco 012, com classes próprias para não haver especificidade descendente (R-010 da 011).

### Tests

- [X] T039 [P] `frontend/tests/unit/care-record.test.ts`: roda `record_cases_012.json` com `readFileSync` em tempo de execução.
- [X] T040 [P] `frontend/tests/unit/care-routine.test.tsx` cobre:
  - menu e barra com e sem o módulo;
  - entrada do cuidador só vindo do login;
  - lista, filtros e contadores;
  - iniciar, concluir com alerta e recusa por reserva;
  - clicar fora mantém o rascunho;
  - Não realizado "Outro" sem texto;
  - correção;
  - registros na aba.

### Critério de Conclusão

- `typecheck`, `lint` e `npm test` estão verdes.
- Os contratos de tela 001 a 009 seguem verdes.
- As telas batem com o protótipo aprovado.

### Registro da Fase

Status: Concluída (2026-12-09), com a conferência visual em capturas pendente para a T042
Feito:
- T031: `frontend/src/features/care/routine/record.ts` (espelho de `record.py`, inclusive `FREE_ACTIVITY`, `parseSkip`, `parseReason`, `parseTitle`), `types.ts`, `api.ts`, `messages.ts` (situações, motivos, erros, datas) e `drafts.ts` (rascunho só em memória, D-011).
- T032: `menu.ts` com o item `routine` logo depois de "Visão geral" só com `careOn` (desligado, igual à 009), `currentKey('/app/rotina')`; `MobileNav` com "Rotina" na barra; `routes.ts` com o título; `AccessApp` com `/app/rotina`; `LoginPage` grava `ENTRY_MARK` em `sessionStorage` quando entra sem `retorno`, e o `/app` consome a marca uma vez e leva só o cuidador à Rotina.
- T033: `RoutinePage.tsx` (data de 7 dias antes a 7 depois, filtros Residente/Mostrar recolhidos no celular, contadores, tabela com rolagem horizontal numa `section` focável, estado vazio com "Programar cuidado" só para quem associa, previsão sem ação, aviso "Rotina não gerada").
- T034/T035: `TaskDialog.tsx` + `TaskForm.tsx` (controles da prévia da 010, controlados, com o alerta de faixa ao lado do campo e o erro por campo). Popup no PC e tela cheia no celular (CSS), foco preso e devolvido ao botão da linha; clicar fora libera e guarda o rascunho; X/Esc mantêm a reserva; renovação por interação no máximo 1 por minuto; "Em atendimento por …" com "Liberar a reserva" para enfermeiro e gestor; `task-taken` sem perder o digitado; aviso sem conexão; Não realizado com motivo e "Outro" obrigando a observação; desfazer; correção com histórico; cancelada sem ação; `requestId` reusado só para o mesmo conteúdo.
- T036: `RecordsList.tsx` dentro da aba Cuidados (`ResidentCareSection`), com "Ver mais registros".
- T037: `logText.ts` com as frases de `task_*` e `routine_*` (motivo da pausa como linha).
- T055: faixa da pausa para todos; "Pausar a Rotina"/"Retomar a Rotina" só com `canPause`, pausa confirmada no `ActionDialog` com motivo e data opcional. Para escolher o botão, a visão do servidor ganhou `pause.active` (`task_service._pause_on`; `routine-api.md` e `test_care_routine_pause.py` atualizados).
- T056: `AddDialog` (residente, cuidado do catálogo ou Atividade livre, Agora ou data e horário); "Agora" abre direto o registro; marca "Pontual" na linha; "Cancelar atividade" com motivo dentro do popup.
- T038: bloco 012 em `frontend/src/styles/care.css` com classes `rt-` e sem especificidade descendente (avisos resolvidos com `:where()` e ordem).
- T039: `frontend/tests/unit/care-record.test.ts` roda `record_cases_012.json` (lido em tempo de execução).
- T040: `frontend/tests/unit/care-routine.test.tsx` com 10 casos (menu; entrada do cuidador só com a marca; lista, contadores, filtro e vazio; iniciar e concluir com alerta; `task-taken` mantendo o valor; clicar fora com rascunho; "Outro" sem texto; correção com versão; pausa ativa com "Retomar"; registros paginados). `access-menu.test.ts` (010, fora da trava) ajustado: com o módulo ligado o menu ganha "Rotina" depois de "Visão geral" (D-010).
Contrato: sem contrato de tela; as 11 travas (001 a 004, 006 a 012) íntegras; contratos de tela 001 a 009 verdes na suíte Vitest.
Testes executados: `npm run typecheck` limpo; `biome lint` limpo (3 erros e 6 avisos do código novo corrigidos); `npm test` → 45 arquivos, 569 verdes; `npm run build` ok; suíte do servidor com `TEST_DATABASE_URL` → 773 verdes; `ruff` limpo. Vitest precisa rodar a partir de `J:\NeoNurHome` (drive maiúsculo).
Pendências: conferir as telas com o protótipo aprovado nas capturas do E2E (T042, 390/768/1440); sem isso o critério "as telas batem com o protótipo" não está provado.

## Phase 10 - Polish

### Goal

E2E, acessibilidade, docs, CI e publicação preparada.

### Implementation

- [X] T041 `scripts/dev/seed-access-e2e.py`: esvaziar `care_tasks`, `care_task_days` e `care_task_corrections`; criar o segundo cuidador fictício.
- [X] T042 `frontend/tests/e2e/access/care-routine.spec.ts` em 390/768/1440, com capturas em `.sdd/specs/012-rotina-cuidados/screenshots/e2e/`. Cobre:
  - entrada do cuidador;
  - associar → concluir com alerta;
  - reserva em dois contextos;
  - Não realizado;
  - correção;
  - previsão;
  - registros no residente;
  - Logs;
  - pausa geral e retomada pelo gestor;
  - atividade pontual agora e mais tarde, e o cancelamento;
  - 320 px com texto a 200%;
  - só por teclado;
  - alvos de 44 px.

  Restaurar a evidência de outras features com `git checkout` (R-007).
- [X] T043 CI: trava 012 em `.github/workflows/ci.yml`. Docs: CLAUDE.md (item 13: Rotina, armadilhas), README (seção 012), `evidence.md`.
- [X] T044 Smoke da imagem (`docker build` + `scripts/smoke-image.py`). Executar o `quickstart.md` de ponta a ponta.
- [X] T045 Aplicar a `0005` no banco da prévia **só com autorização** do usuário (R-001), antes de qualquer push para `main`.

- [X] T057 (descoberta no T046) "Incluir atividade" fechada antes da resposta não abre o registro sozinha; só avisa (R-017). Barra do celular com a Rotina: Painel · Rotina · Mais, com Residentes na folha (decisão A do usuário, R-016).

### Tests

- [X] T046 Suíte completa: pytest com `TEST_DATABASE_URL`, Vitest, E2E de acesso inteira (`care.spec.ts`, `care-assignments.spec.ts`, `shell.spec.ts` incluídos).

### Critério de Conclusão

- Todos os gates do Checklist de Release estão marcados.
- A medição no celular real (SC-001) é recomendada, não é gate.

### Registro da Fase

Status: Concluída (2026-12-10)
Feito:
- T041: `scripts/dev/seed-access-e2e.py` esvazia `care_task_corrections`, `care_tasks`, `care_task_days`, `care_routine_pauses` e `care_routine_not_generated` e cria a segunda cuidadora fictícia `cuidadora2.e2e` ("Bia Cuidadora"; também em `support.ts`).
- T042: `care-routine.spec.ts` → 15/15 em 390/768/1440 (detalhes em `evidence.md`); capturas conferidas com o protótipo.
- T043: trava 012 no `ci.yml`; CLAUDE.md (item 13), README (seção 012) e `evidence.md`.
- T045: `0005_care_tasks` aplicada em `neonurhome_preview` com autorização do usuário (2026-12-10; `evidence.md`).
- T044: `docker build` + `scripts/smoke-image.py` → aprovado. O cenário do `quickstart.md` foi coberto pelo E2E (passos 1–7 e 9) e pelos testes de sincronização (passo 8); passagem manual no navegador não feita.
- Efeitos da 012 em E2E de outras features (fora da trava, ajustados): o cuidador agora entra pela Rotina (D-010) → auxiliar `signInCaregiver` em `support.ts`, usado em `audit`, `care-catalog`, `manage` e `residents`; a conta nova muda as contagens de `manage.spec.ts` (5 e 17 contas). Menu lateral em telas baixas (009 FR-011) voltou a caber com o item "Rotina": `access.css` com itens de 48 px no trilho e sem vão/menos respiro no PC baixo (alvos continuam ≥ 44 px).
- T057: barra do celular na opção A do usuário (R-016): Painel · Rotina · Mais, com "Residentes" na folha "Mais" (`MobileNav.tsx`, teste `mobile-nav-routine.test.tsx`). "Incluir atividade" fechada antes da resposta não abre o registro sozinha (R-017, novo caso em `care-routine.test.tsx`).
- T046: suíte completa verde. O E2E também pegou corridas de teste: Esc antes de o foco entrar na janela, em `care-routine.spec.ts`, e o cuidador conferido em `/app`, em `care-assignments.spec.ts` (US3) e `session.spec.ts` (FR-021). SC-004 medido: 300 tarefas, API com mediana de 189 ms, tela em até 313 ms (`evidence.md`).
Contrato: 5/5 verdes; as 11 travas íntegras (`node scripts/check-contract-tests.cjs --slug <slug>`).
Testes executados: primeira rodada do E2E de acesso inteiro → 131 verdes e 16 falhas (entrada do cuidador, contagem de contas, menu baixo, barra a 200%). Depois dos ajustes e da decisão A, mais 3 rodadas inteiras, cada uma com 1 corrida de teste diferente, corrigida. Rodada final: **147 verdes, 21 ignorados (largura), 0 falhas**. O teste de acessibilidade da Rotina passou 24 de 24 vezes (`--repeat-each=8`). pytest com `TEST_DATABASE_URL` → 773 verdes, nenhum ignorado: `test_release_script.py` precisa de `Git\usr\bin` no PATH (`Cuidados para Retomada`). Vitest 574/574; typecheck, `biome lint`, `ruff check`/`format --check` e build limpos. Evidências de outras features restauradas com `git checkout` (R-007).
Pendências:
- Celular real (SC-001): recomendado, não é gate.
- O protótipo aprovado da 012 mostra a barra com 4 itens; a decisão A (R-016) prevalece.

## Checklist de Release

- [X] Phase 1 concluída (protótipo aprovado, `0005`, regras puras)
- [X] Phase 2 concluída (store PostgreSQL conforme o fake, sincronização, rotas)
- [X] Phase 3 concluída (US1)
- [X] Phase 4 concluída (US2 + US3)
- [X] Phase 5 concluída (US4 + US5 + US7)
- [X] Phase 6 concluída (US6)
- [X] Phase 7 concluída (US8 pausa geral e limite da recuperação)
- [X] Phase 8 concluída (US9 atividade pontual)
- [X] Phase 9 concluída (telas)
- [X] Phase 10 concluída (E2E, docs, CI)
- [X] Todos os testes de contrato verdes (5/5) e `check-contract-tests.ps1 -Slug 012-rotina-cuidados` íntegro; travas 004, 009, 010 e 011 íntegras
- [X] Conformidade fake × PostgreSQL verde, sem pular (incluindo a corrida da reserva, SC-002)
- [X] `ruff check`/`ruff format --check`, `typecheck`, `biome lint`, `npm test` e `build` limpos
- [X] E2E de acesso inteiro verde em 390/768/1440 (texto a 200%, teclado)
- [X] `0005` aplicada na prévia com autorização antes do push para `main`; produção sem promoção
