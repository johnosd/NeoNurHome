# Tasks: Observação por horário na Rotina

## Path Conventions

- **Servidor:**
  - `backend/app/care/` (`task_models.py`, `task_store.py`, `task_postgres.py`, `task_service.py`, `task_routes.py`, `models.py`, `routes.py`);
  - `backend/app/logs/postgres.py`;
  - `backend/app/db/migrations/0006_care_task_notes.sql`.
- **Testes do servidor:**
  - `backend/tests/` (novo `test_care_task_notes.py`; `test_db_migrate.py`);
  - contratos travados em `backend/tests/contracts/` (não editar).
- **Telas:**
  - `frontend/src/features/care/routine/` (`types.ts`, `api.ts`, `messages.ts`, `TaskDialog.tsx`, `RoutinePage.tsx`);
  - `frontend/src/features/access/logText.ts`;
  - `frontend/src/styles/care.css` (bloco `rt-`).
- **Testes das telas:**
  - `frontend/tests/unit/care-routine.test.tsx`;
  - `frontend/tests/e2e/access/care-routine.spec.ts`.
- **Protótipo aprovado:** `.docs/prototipos/rotina-compacta/` (capturas 05 a 09).
- **Comandos:** a partir de `J:\NeoNurHome` (drive em maiúscula). `--basetemp` novo a cada pytest.

## Phase 1 - Fundação: migração e store

### Goal

A observação deste horário, o rastro e a fotografia gravados no PostgreSQL, conforme o fake travado.

### Contrato da fase

Sem contrato próprio. A fase prepara os contratos das Phases 2 e 3, que usam o fake travado.

### Implementation

- [X] T001 Migração `backend/app/db/migrations/0006_care_task_notes.sql` conforme `data-model.md`:
  - colunas `note*` e `guidance_*` em `care_tasks`, com os CHECKs;
  - `care_task_notes` só de anexar, com índice, `request_id` único e trigger;
  - CHECK de tipos de `care_events` com `task_note_changed`.

  Aplicar em `neonur_test`, `neonur_dev` e `neonur_e2e`. Atualizar `backend/tests/test_db_migrate.py`: a versão esperada passa a 6.
- [X] T002 `backend/app/care/task_store.py`: `set_note(...)` e `note_changes(task_id)` no Protocol (depois da trava, D-006), com as mesmas regras do fake `task_note_fakes_013.py`.
- [X] T003 `backend/app/care/task_postgres.py`:
  - leitura das colunas novas em `TaskRecord`;
  - `set_note` numa transação (`FOR UPDATE` → `pending` → `note_version` → `UPDATE` → `care_task_notes` → `care_events`, com `RequestReplayed` no reenvio);
  - `note_changes`;
  - fotografia `guidance_*` em `complete`/`skip` (observação da tarefa, senão `care_assignments.notes` não excluída) e limpeza em `undo_skip` (logic/note.md).

### Tests

- [X] T004 [P] `backend/tests/test_care_task_notes.py` (conformidade): os mesmos casos contra `InMemoryNoteTaskStore` e `PostgresTaskStore` (com `TEST_DATABASE_URL`):
  - `set_note` cria, muda e remove, com o rastro e o evento;
  - `TaskClosed` em concluída, cancelada e não realizada;
  - `TaskConflict` com versão velha;
  - reenvio do mesmo `request_id`;
  - fotografia em `complete`/`skip` (origem tarefa, associação e nenhuma), associação excluída (R-004) e limpeza em `undo_skip`;
  - a renovação da reserva não muda `note_version` (D-005).

### Critério de Conclusão

- A `0006` foi aplicada nos bancos locais e `test_db_migrate.py` está verde com `TEST_DATABASE_URL`.
- T004 está verde nos dois stores, sem pular o PostgreSQL.
- Os contratos da 012 continuam 5/5 e as travas 010, 011, 012 e 013 estão íntegras.

### Registro da Fase

Status: Concluída (2026-12-10)
Feito:
- T001: `0006_care_task_notes.sql` (colunas `note*`/`guidance_*` com CHECKs, `care_task_notes` só de anexar com `request_id` único, tipo `task_note_changed`). Aplicada em `neonur_test`, `neonur_dev` e `neonur_e2e`; `test_db_migrate.py` espera a 6.
- T002: `set_note` e `note_changes` no Protocol (`task_store.py`), depois da trava (D-006).
- T003: `PostgresTaskStore`: colunas novas na leitura; `set_note` numa transação (rastro + evento, reenvio pelo índice único dos dois); `note_changes`; fotografia `_guidance` em `complete`/`skip` (associação só se não excluída, R-004) e limpeza em `undo_skip`.
- T004: `backend/tests/test_care_task_notes.py` com 5 casos nos dois stores.
Contrato: sem contrato nesta fase; travas 010, 011, 012 e 013 íntegras.
Testes executados: `pytest backend/tests/test_care_task_notes.py` com `TEST_DATABASE_URL` → 10/10 (memória e PostgreSQL, nenhum ignorado); `test_db_migrate.py` → 12/12; área da Rotina (conformidade 012, contratos 012, pontual, pausa, sincronização, rotas) → 57/57; `ruff check`/`format --check` limpos.
Pendências: nenhuma.

## Phase 2 - US1 + US2 Editar a observação de um horário, com rastro (P1)

### Goal

A ação `/note` com permissão, situação, janela, versão e reenvio; `notes` efetiva e `taskNote` na linha, no detalhe e na previsão; Logs com antes e depois.

### Contrato da fase

`test_us1_fr001_fr003_fr004_fr005_observacao_so_neste_horario`, `test_us1_us2_fr002_fr011_constitution_i_quem_e_quando_pode_editar` e `test_us2_fr006_fr007_fr008_fr009_rastro_conflito_e_reenvio`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_013_observacao_por_horario.py -k "us1 or us2" --basetemp=.test-tmp/<novo>
```

### Implementation

- [X] T005 [US1] `backend/app/care/task_service.py`: `TaskService.set_note(actor, task_id, read)` na ordem de `contracts/note-api.md` e `logic/note.md`:
  - normalização igual à de `schedule._notes`;
  - texto igual ao da associação remove;
  - "nada muda" sem gravar;
  - `task-changed` com `noteVersion`.

  → contratos: `us1`, `us1_us2`, `us2`
- [X] T006 [US1] Visões: `notes` efetiva e `taskNote {by, at, replaces}` na linha, no detalhe e na previsão (`_Names` guarda as observações da associação); `noteVersion` e `permissions.canEditNote` no detalhe. → contratos: `us1`, `us1_us2`
- [X] T007 [US1] `backend/app/care/task_routes.py`: `POST /api/care/tasks/{id}/note`, com o corpo lido só depois da permissão. Em `backend/app/care/routes.py`, `409 task-changed` com `noteVersion` (sem eco do texto). → contratos: `us1_us2`, `us2`
- [X] T008 [US2] `backend/app/logs/postgres.py`: `LEFT JOIN care_task_notes` pelo `request_id` e `detail {before, after}` em `task_note_changed`; `LogsService` sem mudança de forma. → contrato: `us2`

### Tests

- [X] T009 [P] Em `backend/tests/test_care_task_notes.py` (rotas):
  - texto com espaços internos repetidos;
  - `invalid-json`;
  - 401, origem 403 e os dois 503;
  - previsão com `notes` da associação e `taskNote: null` (R-003);
  - a associação muda de `notes` e a linha com observação deste horário não muda (FR-010);
  - Logs no PostgreSQL com `detail {before, after}`.

### Critério de Conclusão

- `pytest backend/tests/contracts/test_013_observacao_por_horario.py -k "us1 or us2"` → 3/3 verdes, e `check-contract-tests.ps1 -Slug 013-observacao-por-horario` íntegro.
- T009 está verde, inclusive no PostgreSQL.
- Os contratos da 009 e da 012 continuam verdes.

### Registro da Fase

Status: Concluída (2026-12-10)
Feito:
- T005: `TaskService.set_note` na ordem de `contracts/note-api.md` (perfil antes do corpo → corpo → reenvio → tarefa → `task-closed` → `window-closed` → `noteVersion` → "nada muda" → grava); `_note_version` (aceita 0) e `_note_text` (mesma normalização da 011, até 500).
- T006: `notes` efetiva e `taskNote {by, at, replaces}` na linha, no detalhe e na previsão (`taskNote: null`); `noteVersion` e `permissions.canEditNote` no detalhe.
- T007: ação `note` em `task_routes.py` (`ACTIONS`); `task-changed` com `noteVersion` pelo `CareError` (sem mudança em `routes.py`).
- T008: Logs PostgreSQL com `LEFT JOIN care_task_notes` pelo `request_id` e `detail {before, after}`; `LogsService` só com o comentário atualizado.
- T009: em `test_care_task_notes.py`: normalização com quebras de linha, JSON quebrado sem eco, 401 e origem 403, previsão com `taskNote: null` (R-003), mudança da associação sem mexer na observação deste horário (FR-010), Logs no PostgreSQL com antes e depois. O 503 com o módulo desligado vem da dependência do roteador, já coberta nos testes de rotas da 012.
- Emenda R-006 (aprovada): o fake de Logs da 013 aplica o filtro por residente aos eventos de cuidados; trava regravada.
Contrato: `pytest backend/tests/contracts/test_013_observacao_por_horario.py -k "us1 or us2"` → 3/3 verdes; trava 013 íntegra (regravada com a emenda).
Testes executados: 1 iteração (o contrato `us2` falhou pelo fake de Logs; emenda R-006). `test_care_task_notes.py` com `TEST_DATABASE_URL` → 13/13; suíte do servidor inteira → 792 verdes, nenhuma falha; `ruff check`/`format --check` limpos; travas 004, 009, 010, 011, 012 e 013 íntegras.
Pendências: nenhuma.

## Phase 3 - FR-012 e US3 Orientação no registro e na atividade pontual (P1/P2)

### Goal

A orientação que valia fica no registro concluído ou não realizado, e a atividade pontual aceita a observação deste horário.

### Contrato da fase

`test_fr010_fr012_orientacao_valendo_fica_no_registro` e `test_us3_observacao_na_atividade_pontual`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_013_observacao_por_horario.py -k "fr012 or us3" --basetemp=.test-tmp/<novo>
```

### Implementation

- [X] T010 [US2] `guidance {text, source}` no detalhe, vindo de `TaskRecord.guidance_*` (`null` antes do atendimento). → contrato: `fr010_fr012`
- [X] T011 [US3] Conferir a pontual: `replaces` falso, `notes` só a deste horário, cancelada → `task-closed`. → contrato: `us3`

### Tests

- [X] T012 [P] Em `backend/tests/test_care_task_notes.py`:
  - fotografia sem nenhuma orientação (`guidance: null`);
  - correção (012) não muda a fotografia;
  - pontual de outro dia (`window-closed`).

### Critério de Conclusão

- Os 5 contratos estão verdes na suíte completa e a trava 013 está íntegra.
- T012 está verde.

### Registro da Fase

Status: Concluída (2026-12-10)
Feito:
- T010: `guidance {text, source}` no detalhe, vindo de `guidance_*` (`null` antes do atendimento ou sem orientação).
- T011: pontual conferida sem mudança de código: `replaces` falso, `notes` só a deste horário, cancelada → `task-closed`.
- T012: coberto sem arquivo novo: fotografia sem orientação e correção que não muda a fotografia em `test_fotografia_da_orientacao_ao_concluir_e_nao_realizado` (dois stores); pontual de outro dia → `window-closed` no contrato `us1_us2`.
Contrato: `pytest backend/tests/contracts/test_013_observacao_por_horario.py` → 5/5 verdes; trava íntegra.
Testes executados: suíte do servidor inteira com `TEST_DATABASE_URL` → 792 verdes.
Pendências: nenhuma.

## Phase 4 - Telas (US1 a US3)

### Goal

O quadro e o editor no popup, conforme o protótipo aprovado, no PC e no celular.

### Contrato da fase

Sem contrato de tela. Os contratos de tela 001 a 009 seguem verdes.

### Implementation

- [X] T013 `frontend/src/features/care/routine/types.ts` e `api.ts`: `taskNote`, `noteVersion`, `permissions.canEditNote`, `guidance` e `routineApi.note(id, {requestId, version, text})`. `messages.ts`: textos de erro (`task-changed` da observação, `window-closed`).
- [X] T014 `frontend/src/features/care/routine/TaskDialog.tsx` (protótipo, capturas 05 a 09):
  - título "Observação deste horário" e a linha "Só neste horário · <autor> às <hora> · substitui a observação do cuidado";
  - "Editar" e "Adicionar observação para este horário" só com `canEditNote`;
  - editor no quadro, com o texto de ajuda do dia e horário, "Cancelar" e "Salvar observação";
  - `requestId` reusado só para o mesmo texto;
  - conflito sem perder o digitado;
  - foco no campo ao abrir e de volta ao botão ao fechar;
  - aviso "Observação deste horário salva." ou "Volta a valer a observação do cuidado.".
- [X] T015 `frontend/src/styles/care.css` (bloco `rt-`, classes próprias, `:where()` onde precisar): editor e linha de autor.
- [X] T016 `frontend/src/features/access/logText.ts`: frase de `task_note_changed` com o antes e o depois.

### Tests

- [X] T017 [P] `frontend/tests/unit/care-routine.test.tsx`:
  - quadro com `taskNote` (título, autor, "substitui");
  - "Editar" só com `canEditNote`;
  - "Adicionar…" sem observação;
  - salvar envia a versão e o texto;
  - limpar volta à da associação;
  - `task-changed` mantém o digitado;
  - foco no campo e de volta;
  - cuidador sem botões.
- [X] T018 [P] Frase de Logs de `task_note_changed` no teste do `logText` existente.

### Critério de Conclusão

- `typecheck`, `lint` e `npm test` estão verdes.
- As telas batem com o protótipo aprovado (capturas do E2E da Phase 5).

### Registro da Fase

Status: Concluída (2026-12-10); conferência visual com o protótipo nas capturas do E2E (T020)
Feito:
- T013: `types.ts` (`taskNote`, `noteVersion`, `guidance`, `permissions.canEditNote`) e `routineApi.note`.
- T014: componente novo `TaskNoteBox.tsx` (no lugar do quadro inline do `TaskDialog`):
  - título "Observação deste horário" ou "Observações do cuidado";
  - linha "Só neste horário · autor às hora · substitui a observação do cuidado";
  - "Editar" e "Adicionar observação para este horário" só com `canEditNote`;
  - editor no quadro com o texto de ajuda do dia e horário;
  - `requestId` reusado só para o mesmo texto e a mesma versão;
  - `task-changed` atualiza o que está por trás e mantém o digitado;
  - Esc fecha só o editor; foco no campo ao abrir e de volta ao botão ao fechar;
  - aviso em `role="status"`;
  - cancelada sem quadro.

  O `TaskDialog` só troca o atendimento e marca que algo mudou, para a lista recarregar ao fechar.
- T015: CSS `rt-obs-body`, `rt-obs-meta`, `rt-obs-btn`, `rt-obs-add`, `rt-obs-edit` e `rt-obs-acts` (classes próprias, sem especificidade descendente).
- T016: `logText.ts` com a frase de `task_note_changed` e as linhas "Antes"/"Depois" ("nenhuma" quando não havia ou foi removida).
- T017/T018: 5 casos novos em `care-routine.test.tsx`, incluindo a frase de Logs. Ficou no mesmo arquivo, e não no teste de Logs da 010/011.
Contrato: sem contrato de tela; as travas 001 a 013 continuam íntegras.
Testes executados: 1 iteração (o teste do foco simulava a atualização fora da ordem real; passou a usar um componente de apoio que atualiza o atendimento como o popup). `npm test` → 46 arquivos, 582 verdes; typecheck e `biome lint` limpos; `npm run build` ok.
Pendências: conferir as telas com o protótipo nas capturas do E2E (T020).

## Phase 5 - Polish

### Goal

E2E, docs, CI, seed e publicação preparada.

### Implementation

- [X] T019 `scripts/dev/seed-access-e2e.py`: esvaziar `care_task_notes` antes de `care_tasks`.
- [X] T020 `frontend/tests/e2e/access/care-routine.spec.ts`: estender uma jornada com `at(390, 1440)`. A enfermeira edita a observação de um horário; o cuidador lê sem "Editar"; o gestor vê o evento em Logs. Capturas em `.sdd/specs/013-observacao-por-horario/screenshots/e2e/`. Restaurar a evidência de outras features com `git checkout`.
- [X] T021 CI: trava 013 em `.github/workflows/ci.yml`. Docs: CLAUDE.md (item da 013), README (seção da Rotina: observação por horário e `0006`), `evidence.md`.
- [X] T022 Aplicar a `0006` no banco da prévia **só com autorização** do usuário (R-001), antes de qualquer push para `main`.
- [X] T024 (descoberta na T020) A 320 px com texto a 200%, o campo do editor empurrava a coluna do popup para além da tela e escondia parte do X. `.rt-dbody` e `.rt-obs-edit` com `grid-template-columns: minmax(0, 1fr)`, e `:where(.rt-obs-edit) > .care-q` sem largura mínima (R-007).

### Tests

- [X] T023 Suíte completa: pytest com `TEST_DATABASE_URL`, Vitest, E2E de acesso inteiro. Anotar a duração do E2E no Registro da Fase.

### Critério de Conclusão

- Todos os gates do Checklist de Release estão marcados.
- A conferência no celular real é recomendada, não é gate.

### Registro da Fase

Status: Concluída (2026-12-10)
Feito:
- T019: o seed do E2E esvazia `care_task_notes`.
- T020: novo teste no fim de `care-routine.spec.ts`, `at(390, 1440)`:
  - o gestor edita a observação de um horário no popup;
  - o editor a 320 px com texto a 200%, só por teclado;
  - o cuidador lê sem "Editar";
  - os Logs com a frase e o "Depois".

  As capturas dos popups são só da área visível (`capture(..., fullPage=false)`) e batem com o protótipo (capturas 06, 07 e 09).
- T021: trava 013 no `ci.yml`; CLAUDE.md (item 14, lista de travas e ajustes da 012); README (observação por horário e `0006`); `evidence.md`.
- T024 (descoberta na T020): coluna do popup e do editor limitada à largura da tela (R-007).
- T023: suíte completa.
- T022: `0006_care_task_notes` aplicada em `neonurhome_preview` com autorização do usuário (`infra/db.ps1 -Environment preview -Migrate`, conta `casaderepousobelotti@gmail.com`).
Contrato: `pytest backend/tests/contracts/test_013_observacao_por_horario.py` → 5/5; travas 001 a 004 e 006 a 013 íntegras.
Testes executados:
- E2E da 013: 2 iterações. Em 390 px o clique no X e no "Editar" travava a 320 px com texto a 200%; a causa era a coluna do popup (T024), e o teste passou a usar o teclado (Enter e Esc).
- E2E de acesso inteiro: **84 verdes, 0 falhas, 249 s** (duração de referência).
- Servidor inteiro com `TEST_DATABASE_URL`: 792 verdes. Vitest: 582. Typecheck, `biome lint`, `ruff` e build limpos.
- Evidências de 004 a 011 restauradas com `git checkout`; as capturas da 012 ficaram com a tela nova (ajustes ad-hoc).
Pendências: celular real e SC-001 são recomendação, não gate.

## Checklist de Release

- [X] Phase 1 concluída (`0006`, store PostgreSQL conforme o fake)
- [X] Phase 2 concluída (US1 + US2)
- [X] Phase 3 concluída (FR-012 + US3)
- [X] Phase 4 concluída (telas)
- [X] Phase 5 concluída (E2E, docs, CI)
- [X] Todos os testes de contrato verdes (5/5) e `check-contract-tests.ps1 -Slug 013-observacao-por-horario` íntegro; travas 004, 009, 010, 011 e 012 íntegras
- [X] Conformidade fake × PostgreSQL verde, sem pular
- [X] `ruff check`/`ruff format --check`, `typecheck`, `biome lint`, `npm test` e `build` limpos
- [X] E2E de acesso inteiro verde
- [X] `0006` aplicada na prévia com autorização antes do push para `main`; produção sem promoção

## Phase 6: Convergence

### Goal

Fechar as lacunas achadas no `sdd-converge` de 2026-12-10.

### Contrato da fase

Sem contrato novo. O contrato `us2` da 013 compara `detail` por igualdade (`{before, after}`) e precisa continuar verde; os contratos da 009 também.

### Implementation

- [X] T025 [US2] (FR-007, US2/AC4) Logs de `task_note_changed` com a data e o horário do atendimento:
  - levar o dia e o horário da tarefa ao evento nos Logs, fora de `detail`, para não quebrar o contrato `us2`;
  - mostrar a linha "Atendimento: <dia> às <hora>" em `logText.ts`, junto de "Antes" e "Depois".

  Opção que não mexe no `detail`: um campo novo e opcional na visão de Logs da origem `care`, vindo de `care_tasks` (`day`, `time`) pelo `task_id`. Conferir os contratos 009 e 013 e o fake `InMemoryLogsStore013` (travado: o campo novo precisa ser opcional, para o fake seguir válido).
- [X] T026 (plan: evidência) Registrar no `evidence.md` e nas Execution Notes a publicação na prévia (commit `4edacf0`, run `48602959214`, `0006` aplicada antes) e a correção do CI (`frontend/tests/setup.ts` limpa o armazenamento depois de cada teste; nova tentativa do job `browser (1)` por pacotes de fonte ausentes no runner).

### Tests

- [X] T027 [P] Teste com PostgreSQL dos Logs com o dia e o horário do atendimento (`test_care_task_notes.py`) e caso de `describeLog` com a linha "Atendimento" (`care-routine.test.tsx`).

### Critério de Conclusão

- Os contratos 009 e 013 continuam verdes e as travas íntegras.
- T027 está verde, inclusive no PostgreSQL.
- `sdd-converge` sem achados acionáveis.

### Registro da Fase

Status: Concluída (2026-12-10)
Feito:
- T025: campo `task {date, time}` nos eventos de `GET /api/logs`, fora de `detail`: `LEFT JOIN care_tasks` pelo `task_id` em `logs/postgres.py`, opcional em `LogEntry` (o fake travado segue válido) e `null` nos eventos sem atendimento. A tela mostra "Atendimento: <dia> às <hora>" antes de "Antes"/"Depois", só em `task_note_changed`. Sem migração. `contracts/note-api.md` atualizado.
- T026: `evidence.md` (seções Prévia e Integração contínua) e Execution Notes. Precisão: a nova tentativa do `browser (1)` foi no run da branch `48600792897`; o da `main` (`48602959214`) passou na primeira.
- T027: `test_postgres_logs_mostram_antes_e_depois` confere dia e horário no store e na visão; o caso "Logs" de `care-routine.test.tsx` confere a linha; o E2E da 013 confere a linha na tela.
Contrato: `pytest backend/tests` inclui os da 009 e da 013, verdes; as 12 travas íntegras.
Testes executados: 1 iteração (os dois testes do T027 falharam antes do código). Servidor com `TEST_DATABASE_URL`: 795 verdes, nenhum ignorado. Vitest: 598. E2E de acesso inteiro: 87 verdes em 4,4 min. Typecheck, `biome lint`, `ruff` e build limpos.
Pendências: nenhuma nesta fase. Publicar na prévia depende do push para `main` (autorização).

## Phase 7: Convergence

### Goal

Fechar as lacunas da segunda passada do `sdd-converge` (2026-12-10).

### Contrato da fase

Sem contrato novo. Os 5 contratos da 013 continuam verdes.

### Implementation

- [X] T028 [US2] (US2/AC2; caso de borda "O horário do agendamento muda"; `logic/note.md`) `TaskNoteBox.tsx`: mostrar o quadro também no atendimento cancelado, só para leitura. Decisão do usuário em 2026-12-10: vale para a observação deste horário e para a da associação, e substitui o "nunca na cancelada" do protótipo `rotina-observacao`.
- [X] T029 (plan: contrato da API) `contracts/note-api.md`, passo 3: o JSON inválido responde `invalid-field` com `field: "body"`, como o resto de `/api/care`, e não `invalid-json`.

### Tests

- [X] T030 [P] `care-routine.test.tsx`: o popup da cancelada mostra a observação, sem "Editar" nem "Adicionar"; sem observação, nenhum quadro.

### Critério de Conclusão

- Contratos e suítes verdes; `sdd-converge` sem achados acionáveis.

### Registro da Fase

Status: Concluída (2026-12-10)
Feito:
- T028: `TaskNoteBox.tsx` sem a exceção da cancelada. O quadro aparece só para leitura, porque o servidor não dá `canEditNote` nessa situação.
- T029: passo 3 de `contracts/note-api.md` igual ao que o servidor responde. Sem mudança de código.
- T030: dois casos existentes de `care-routine.test.tsx`, que conferiam a regra antiga ("nunca na cancelada"), passaram a conferir a nova. Não são testes travados.
Contrato: 5/5 da 013 e 2/2 da 009 (pytest) verdes; trava 013 íntegra.
Testes executados: 1 iteração (os dois casos falharam antes do código). Vitest 598; E2E `care-routine` 12/12; typecheck, `biome lint` e build limpos. O servidor não mudou nesta fase (795 verdes na Phase 6).
Pendências: nenhuma.
