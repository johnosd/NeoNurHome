# Tasks: Associação e agendamento de cuidados no residente

## Path Conventions

- Backend: `backend/app/care/` (arquivos `assignment_*.py` e `schedule.py` novos; `models.py`, `postgres.py`, `service.py`, `runtime.py`, `routes.py`, `__init__.py` alterados), `backend/app/logs/postgres.py`, `backend/app/main.py`, migração `backend/app/db/migrations/0004_care_assignments.sql`.
- Testes backend: `backend/tests/` (pytest; contratos travados em `backend/tests/contracts/`; fixture `backend/tests/fixtures/schedule_cases_011.json`).
- Frontend: `frontend/src/features/care/assignments/` (novo), `frontend/src/features/care/CatalogPage.tsx`, `frontend/src/features/residents/ResidentProfilePage.tsx`, `frontend/src/features/access/`, `frontend/src/styles/care.css`.
- Testes frontend: `frontend/tests/unit/` (Vitest), `frontend/tests/e2e/access/` (Playwright, `test:e2e:access`).
- Protótipo: `.docs/prototipos/cuidados-residente/`; evidências: `.sdd/specs/011-associacao-cuidados/evidence.md` e `screenshots/`.
- `[P]` = pode correr em paralelo; `[USn]` = história.

## Phase 1 - Preparação e gate visual

### Goal

Ter a estrutura das telas aprovada, a migração e a fixture de recorrência prontas.

### Contrato da fase

Nenhum contrato nesta fase. Os 5 da 011 seguem vermelhos.

### Implementation

- [X] T001 Conferir o wireframe `#care-residents` e `#care-plan` contra a spec e listar os deltas em `evidence.md` (o que muda: associação dentro do residente, vários agendamentos, pausa, versão presa, catálogo sem abas).
- [X] T002 Protótipo HTML navegável em `.docs/prototipos/cuidados-residente/index.html` (tokens do design system; "ver como" enfermeiro/cuidador) com: seção Cuidados no perfil (com e sem cuidados, pausado, versão nova), editor de associação com 3 agendamentos e o aviso de sobreposição, ações, e o catálogo sem abas com "usado por N". Capturas PNG em 390/768/1440 em `prints/`, sem rolagem horizontal.
- [X] T003 Aprovação do usuário registrada em `evidence.md`, **incluindo o nome do item de menu do cadastro** (spec FR-004). Nenhuma task de UI começa antes.
- [X] T004 [P] `backend/app/db/migrations/0004_care_assignments.sql` conforme `data-model.md`, e `backend/tests/test_db_migrate.py` listando `0004_care_assignments`.
- [X] T005 [P] `backend/tests/fixtures/schedule_cases_011.json` com os casos de `logic/schedule.md` §7.

### Tests

- [X] `test_db_migrate.py`: a `0004` aplica e o par residente × modelo é único entre as não excluídas; `care_events` aceita `assignment_*` e continua só de anexar.

### Critério de Conclusão

Protótipo aprovado e registrado (com o nome do menu); migração aplicada em `neonur_test`; fixture escrita.

### Registro da Fase

Status: Concluída (2026-12-09)
Feito: T001 deltas do wireframe em `evidence.md`; T002 protótipo `.docs/prototipos/cuidados-residente/` com 29 capturas (390/768/1440, sem rolagem horizontal; texto a 200% conferido no perfil e no editor); T003 aprovado pelo usuário, menu "Cuidados", seção Cuidados primeira e aberta no perfil; T004 migração `0004_care_assignments.sql`; T005 fixture `schedule_cases_011.json` conferida com implementação independente.
Contrato: sem contrato nesta fase; `check-contract-tests.ps1 -Slug 011-associacao-cuidados` → trava íntegra (5/5 seguem vermelhos).
Testes executados: `$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'; .\.venv\Scripts\python.exe -m pytest backend/tests/test_db_migrate.py --basetemp=.test-tmp/m011b` → 12 passed; ruff check/format no arquivo → ok.
Pendências: nenhuma.

## Phase 2 - US1 e US2 servidor: associar com agendamentos (P1)

### Goal

Criar associações com vários agendamentos, com resumo e próximos horários corretos, pela API.

### Contrato da fase

- `test_us1_fr005_fr006_fr007_fr012_fr025_associar_cuidado_com_horarios`
- `test_us2_fr008_fr009_fr010_fr011_fr013_varios_agendamentos_mes_curto_e_repetidos`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py -k "us1 or us2" --basetemp=.test-tmp/<novo>`

### Implementation

- [X] T006 [US2] `backend/app/care/schedule.py`: parse e validação, resumo, situação e próximos horários (`logic/schedule.md`), no fuso da casa. → contratos us1, us2
- [X] T007 [US1] `backend/app/care/assignment_service.py`: listar, obter e criar (ordem de `logic/assignments.md` §1; reenvio; `already-assigned`; `template-unavailable`; `not-found`). → contrato us1
- [X] T008 [US1] `backend/app/care/assignment_routes.py` (`GET/POST /api/care/residents/{id}/assignments`, `GET /api/care/assignments/{id}`), lendo o JSON **depois** da permissão (D-007), e a fiação em `runtime.py`/`main.py`/`__init__.py` (store pelo `CareSettings.assignments` ou `PostgresAssignmentStore`; residentes pelo runtime da 006). → contrato us1
- [X] T009 [US1] `backend/app/care/assignment_postgres.py`: `PostgresAssignmentStore` completo (Protocol de `assignment_store.py`), evento na mesma transação, `RequestReplayed` antes de tudo, `AlreadyAssigned` pelo índice parcial.

### Tests

- [X] `backend/tests/test_care_schedule.py` roda a fixture inteira (parse, resumo, situação, próximos).
- [X] `backend/tests/test_care_assignment_store_conformance.py` roda os mesmos casos no fake travado e no PostgreSQL (`TEST_DATABASE_URL`): criação, par único, reenvio, conflito, exclusão lógica, evento na mesma transação.

### Critério de Conclusão

`pytest ... -k "us1 or us2"` resulta em 2/2 verdes e a trava fica íntegra; fixture e conformidade verdes.

### Registro da Fase

Status: Concluída (2026-12-09)
Feito: T006 `schedule.py` (parse, resumo, situação, próximos, sobreposição, fuso da casa pelo relógio injetado); T007 `assignment_service.py` (listar, obter, criar e também as ações de US4/US5, no esqueleto `_change`); T008 `assignment_routes.py` (JSON lido só depois da permissão, ações em `POST /assignments/{id}/{action}`), fiação em `runtime.py` (`CareRuntime.assignments`, residentes pelo runtime da 006), `main.py` e `routes.py` (códigos 409/503 novos), `CareService.ready()`; T009 `assignment_postgres.py`; `care/postgres.py` grava e lê `resident_id`/`assignment_id` nos eventos.
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py -k "us1 or us2"` → 2/2 verdes (us3 e us4 também já verdes; us5_us6 vermelho por `usedBy`, da Phase 5); `check-contract-tests.ps1 -Slug 011-associacao-cuidados` → trava íntegra; 010 íntegra.
Testes executados: `test_care_schedule.py` 81 passed (fixture inteira); `test_care_assignment_store_conformance.py` + `test_care_store_conformance.py` com `TEST_DATABASE_URL` → 31 passed (fake e PostgreSQL); `pytest backend/tests` → 665 passed, 4 failed (us5_us6 esperado na Phase 5; 3 de `test_release_script.py`, falhas antigas de ambiente); `ruff check`/`ruff format --check backend scripts/dev` → ok. Uma iteração: nenhuma correção necessária além do formato.
Pendências: nenhuma desta fase.

## Phase 3 - US3 servidor: consulta e permissões (P1)

### Goal

Garantir que todos os perfis consultam e só gestor e enfermeiro alteram, com os módulos respeitados.

### Contrato da fase

- `test_us3_fr002_fr003_fr028_constitution_i_cuidador_so_consulta`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py -k "us3" --basetemp=.test-tmp/<novo>`

### Implementation

- [ ] T010 [US3] Rotas de escrita (PUT e ações) já com a permissão antes do corpo; `503 care-unavailable`/`residents-unavailable`; `401` sem sessão; `/api/care` já está em `INTERNAL_API`. → contrato us3

### Tests

- [ ] `backend/tests/test_care_assignment_routes.py`: `requestId` inválido, JSON malformado sem eco, residentes desligados (`503 residents-unavailable`), limites (10 agendamentos, 12 horários, 500 caracteres).

### Critério de Conclusão

`pytest ... -k "us3"` resulta em 1/1 verde e a trava fica íntegra.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 4 - US4 servidor: editar, pausar, encerrar, excluir (P2)

### Goal

Ciclo de vida completo com conflito de versão, reenvio sem efeito e residente arquivado protegido.

### Contrato da fase

- `test_us4_fr014_fr015_fr016_fr017_fr018_fr025_pausar_encerrar_excluir_e_conflito`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py -k "us4" --basetemp=.test-tmp/<novo>`

### Implementation

- [ ] T011 [US4] `assignment_service.py` e rotas: editar, pausar, retomar, encerrar, reabrir, excluir (`logic/assignments.md` §1), `assignment-changed {version}`, `resident-archived`. → contrato us4

### Tests

- [ ] Conformidade: `save` com versão desatualizada, `delete` e o par liberado depois da exclusão; ação sem efeito não grava evento.

### Critério de Conclusão

`pytest ... -k "us4"` resulta em 1/1 verde e a trava fica íntegra.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 5 - US5 e US6 servidor: versão do modelo, uso no catálogo e Logs (P2/P3)

### Goal

Versão presa com atualização explícita; catálogo com `usedBy` e exclusão de modelo usado recusada; Logs com o residente.

### Contrato da fase

- `test_us5_us6_fr019_fr020_fr022_fr023_fr029_versao_do_modelo_uso_e_logs`

Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py -k "us5" --basetemp=.test-tmp/<novo>`

### Implementation

- [ ] T012 [US5] `update-version` no serviço e nas rotas. → contrato us5_us6
- [ ] T013 [US6] `CareService`: `usedBy` na visão do modelo (`AssignmentStore.usage()`); `PostgresCareStore`: `used`/`TemplateInUse` por associação não excluída. → contrato us5_us6
- [ ] T014 [US6] `backend/app/logs/postgres.py`: ramo `care` com `resident_id` e o nome atual do residente (join em `residents`); `logs/service.py` já põe `resident` na visão. → contrato us5_us6

### Tests

- [ ] `test_logs_postgres.py`: evento de associação com residente, ordem e paginação com a origem `care`.
- [ ] Conformidade da 010 continua verde (sem associação = modelo não usado).

### Critério de Conclusão

`pytest backend/tests/contracts/test_011_associacao_cuidados.py` resulta em **5/5 verdes**; as travas 001 a 011 íntegras; o contrato da 010 continua 5/5.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 6 - Telas: perfil, editor, catálogo e Logs (P1–P3)

### Goal

Fazer as telas como no protótipo aprovado, nas 3 larguras.

### Contrato da fase

Nenhum novo. Os contratos de tela das features 008, 009 e 010 continuam verdes (`npm.cmd --prefix frontend test -- tests/contracts`).

### Implementation

- [ ] T015 [P] `frontend/src/features/care/assignments/types.ts`, `api.ts` (erro tipado, `requestId` por intenção) e `schedule.ts` (espelho de `schedule.py`).
- [ ] T016 [US3] `ResidentCareSection.tsx` na `ResidentProfilePage` (lista, situação, resumo, vigência, versão nova, estado vazio; ações só para quem pode).
- [ ] T017 [US1] [US2] `AssignmentEditorPage.tsx` e `ScheduleEditor.tsx` (escolha do modelo, vigência, observações, agendamentos com chips de dias e etiquetas de horário, resumo e próximos ao vivo, aviso de sobreposição, barra de salvar em `rem`, aviso ao sair, erro com foco); rotas em `AccessApp.tsx`, `menu.ts:showBottomBar` e `routes.ts:titleFor`.
- [ ] T018 [US4] [US5] Ações no detalhe: pausar (retomada opcional), retomar, encerrar, reabrir, atualizar versão (com o resumo do que mudou), excluir (com `confirm`).
- [ ] T019 [US6] `CatalogPage.tsx`: sem `CareTabs` (remover o componente), "usado por N residentes" na linha aberta e o aviso ao desativar modelo em uso; nome do item de menu conforme T003 (`menu.ts`).
- [ ] T020 [US6] `logText.ts`: frases dos 8 tipos `assignment_*` e o link do residente nos Logs.

### Tests

- [ ] `frontend/tests/unit/care-schedule.test.ts` roda a mesma fixture `schedule_cases_011.json`.
- [ ] `frontend/tests/unit/care-assignments.test.tsx`: seção no perfil (cuidador sem ações), editor (vários agendamentos, sobreposição, erro do servidor com foco, `requestId` reaproveitado só no mesmo envio, aviso ao sair, celular com uma versão no DOM), ações e versão nova.
- [ ] `care-catalog.test.tsx` e `access-menu.test.ts` ajustados (sem abas; nome do menu).

### Critério de Conclusão

Typecheck, lint e Vitest verdes (contratos 001 a 010 incluídos). As telas conferem com o protótipo em 390, 768 e 1440 (capturas em `evidence.md`).

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 7 - Polish

### Goal

Feature verificada no navegador nas 3 larguras, documentada e pronta para a prévia.

### Implementation

- [ ] T021 `frontend/tests/e2e/access/care-assignments.spec.ts` (390/768/1440): enfermeiro associa com 3 agendamentos e confere os próximos; pausa, retoma, encerra; cuidador só vê; gestor vê em Logs; catálogo com "usado por" e exclusão recusada; texto a 200% e tela baixa. `scripts/dev/seed-access-e2e.py` passa a esvaziar `care_assignments`. Restaurar as evidências de outras features sobrescritas.
- [ ] T022 Acessibilidade (teclado, leitor de tela, 44 px) nas telas novas, registrada em `evidence.md`.
- [ ] T023 Docs: `CLAUDE.md` (Feature 011, trava 011), `README.md` (seção), `quickstart.md` revisado, nota em `.planning/memory/` se surgir algo durável; trava 011 no `.github/workflows/ci.yml`.
- [ ] T024 Rodar o quickstart completo e o smoke da imagem com o módulo ligado e desligado.
- [ ] T025 **Autorização necessária (nuvem):** aplicar a `0004` na prévia antes do push para `main` (R-001); registrar em `evidence.md`.
- [ ] T026 Registrar como pendência de produção: `0002`, `0003` e `0004` antes de qualquer promoção.

### Tests

- [ ] Playwright `test:e2e:access` verde nas 3 larguras.
- [ ] Medição do SC-001 no celular com uma pessoa (recomendada, não é gate).

### Critério de Conclusão

O Checklist de Release está completo, com evidências e capturas registradas.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Checklist de Release

- [X] Phase 1 concluída (protótipo aprovado com o nome do menu; migração; fixture)
- [X] Phase 2 concluída (US1/US2 servidor; contratos us1 e us2)
- [ ] Phase 3 concluída (US3; contrato us3)
- [ ] Phase 4 concluída (US4; contrato us4)
- [ ] Phase 5 concluída (US5/US6; contrato us5_us6)
- [ ] Phase 6 concluída (telas)
- [ ] Todos os testes de contrato da 011 verdes (5/5) e `check-contract-tests.ps1 -Slug 011-associacao-cuidados` íntegro
- [ ] Travas 001, 002, 003, 004, 006, 007, 008, 009 e 010 íntegras e verdes
- [ ] pytest completo (sem regressão além do R-008 da 010), ruff check/format, typecheck, lint, Vitest e build verdes
- [ ] Conformidade PostgreSQL executada de fato (`TEST_DATABASE_URL`), não pulada
- [ ] E2E `test:e2e:access` verde em 390/768/1440, com texto a 200%
- [ ] CSP sem origem nova; nenhuma dependência nova; nenhum segredo
- [ ] Migração `0004` aplicada na prévia com autorização antes do push (T025)
- [ ] Docs, CLAUDE.md e CI atualizados; backlog com o status
