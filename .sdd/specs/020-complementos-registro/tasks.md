# Tasks: 020 Campos complementares de registro

## Path Conventions

- Backend: `backend/app/<módulo>/` (`access`, `residents`, `care`, `medication`, `logs`), migrações em `backend/app/db/migrations/`, testes em `backend/tests/` (contratos travados em `backend/tests/contracts/`, fixtures em `backend/tests/fixtures/`).
- Frontend: `frontend/src/features/<módulo>/`, estilos em `frontend/src/styles/`, Vitest em `frontend/tests/unit/`, E2E em `frontend/tests/e2e/access/`.
- Documentos da feature: `.sdd/specs/020-complementos-registro/` (data-model.md, contracts/api.md, logic/*.md, quickstart.md).
- Contratos: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_020_complementos_registro.py --basetemp=.test-tmp/<novo>` e `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 020-complementos-registro`.

## Phase 1 - Fundação (migração e tipos)

### Goal

Esquema `0010` aplicado nos bancos locais, com os literais de tipo que dependem dele e a semente E2E e o CI atualizados.

### Contrato da fase

Nenhum (prepara todos).

### Implementation

- [X] T001 Escrever `backend/app/db/migrations/0010_complementos_registro.sql` conforme data-model.md §1 a §5 (colunas de `med_requests`/`med_administrations`, `CREATE OR REPLACE VIEW med_administration_series` com as 3 colunas no fim, `access_registrations`, CHECK de `access_audit.type`, `residents.record_number` com preenchimento por `(created_at, id)`, `resident_record_counter`, trigger de imutabilidade, `nursing_assessments`/`_versions`/`_measures`, CHECK de `resident_history.type`, `care_shift_configs`, CHECK de `care_events.type`, visão `resident_measurement_series`).
- [X] T002 Acrescentar os literais junto com a migração: `registration_changed` em `AuditType` (`backend/app/access/models.py`), `shifts_changed` em `CareEventType` (`backend/app/care/models.py`); `HistoryType` já tem `assessment_*` (stub).
- [X] T003 `scripts/dev/seed-access-e2e.py`: truncar `access_registrations`, `nursing_assessment_measures`, `nursing_assessment_versions`, `nursing_assessments`, `care_shift_configs` e zerar `resident_record_counter` (junto com o truncamento de residentes).
- [X] T004 `.github/workflows/ci.yml`: `node scripts/check-contract-tests.cjs --slug 020-complementos-registro`; `CLAUDE.md`: acrescentar 020 na lista de travas.
- [X] T005 Aplicar a `0010` em `neonur_test`, `neonur_dev` e `neonur_e2e` (`python -m app.db.migrate`). Prévia e produção: só com autorização (Phase 8).

### Tests

- [X] T006 `backend/tests/test_db_migrate.py`: `0010` aplica sobre `0009`; os três literais batem com os CHECKs; preenchimento do prontuário por `(created_at, id)` sem lacuna; trigger recusa `UPDATE` de `record_number`; tabelas novas só de anexar.

### Critério de Conclusão

`pytest backend/tests` com `TEST_DATABASE_URL` verde (incluindo `test_0008…` e o novo teste da `0010`); ruff limpo; contratos 020 ainda vermelhos pelos mesmos motivos.

### Registro da Fase

Status: Concluída (2026-12-27).
Feito: `0010_complementos_registro.sql` (o prontuário é atribuído por trigger `BEFORE INSERT` que sobe o contador na mesma transação, então o store de residentes não muda o `INSERT`; R-014); literais `registration_changed` e `shifts_changed`; semente E2E trunca as tabelas novas e zera o contador; CI e CLAUDE.md com a trava 020; `0010` aplicada em `neonur_test`, `neonur_dev` e `neonur_e2e`.
Contrato: sem contrato nesta fase; `check-contract-tests.ps1 -Slug 020-complementos-registro` íntegro (5/5 seguem vermelhos pelo motivo registrado).
Testes executados: `TEST_DATABASE_URL=… pytest backend/tests/test_db_migrate.py` → 14 passed (novo `test_0010…`: numeração por `(created_at, id)` com empate pelo id, sem lacuna depois de erro, imutável, tipos × CHECKs, tabelas só de anexar, CHECKs de dose e motivo, visão de medições); suíte completa com PostgreSQL → 1032 passed, 5 failed (só os contratos 020); `ruff check backend` limpo.
Pendências: nenhuma.

## Phase 2 - US1 Dose aplicada e motivo (P1)

### Goal

Medicamento de dose variável e registro com dose aplicada e motivo categorizado, no servidor e nas telas da 017.

### Contrato da fase

`test_us1_fr001_fr002_fr003_fr004_dose_aplicada_e_motivo` (comando do Path Conventions).

### Implementation

- [X] T007 `backend/app/medication/rules.py`: `parse_medication`/`state_json`/`view` com `doseVariable`/`doseUnit`/`doseRule` e `dose` derivado (logic/doses.md §1, D-006); `administration_view` com `applied` e `reason` só quando há valor. → contrato: us1
- [X] T008 `backend/app/medication/service.py`: validação de `appliedDose`/`reason` em `record`, `record_prn` e `correct` na ordem de logic/doses.md §2; `require_reason` (D-007); `_dose_view` com os campos do medicamento. → contrato: us1
- [X] T009 `backend/app/medication/postgres.py`: gravar e ler as colunas novas de `med_requests` e `med_administrations`. `backend/app/medication/runtime.py`: resolver `require_reason` (`None` → `settings.store is None`).
- [X] T010 `backend/app/medication/hooks.py` + `backend/app/care/task_service.py`: `doseRecord {applied?, reason?}` nas linhas de dose da Rotina por um método opcional `records(task_ids)` (lido com `getattr`, uma consulta por lista; D-012).
- [X] T011 [P] Front `frontend/src/features/medication/`: `types.ts`, `labels.ts` (`REASON_LABEL`), `format.ts` (dose aplicada com vírgula → ponto; "4 UI"; "motivo não informado (registro anterior)").
- [X] T012 `MedicationEditorPage.tsx`: interruptor "Dose variável" abaixo de Forma/Via; ligado, some "Dose" e entram "Unidade da dose" e "Regra da dose" (prints 01 e 01b).
- [X] T013 `DoseSheet.tsx` e `PrnDialog.tsx`: "Dose aplicada" (número + unidade fixa) no "Sim" de dose variável; no "Não", os 7 motivos em botões e "Observação" obrigatória em todos (R-002); erros por campo (prints 02a, 02b).
- [X] T014 `HistoryDialog.tsx`, `GridPage.tsx`, `RowMeds.tsx` e linha de dose da Rotina (`RoutinePage.tsx`/`RoutineMobile.tsx`): mostrar "4 UI" e o motivo; registro antigo sem motivo com o texto de registro anterior (print 02 histórico).

### Tests

- [X] T015 `backend/tests/test_medication_doses_020.py` (casos do plan.md › Unitários).
- [X] T016 [P] Vitest: `frontend/tests/unit/medication-variable-020.test.tsx` (editor, folha da dose, prn, histórico; celular por `matchMedia`).

### Critério de Conclusão

Contrato us1 verde; contratos 017 (5/5) e 012 verdes sem edição; T015 e T016 verdes; tsc e Biome limpos.

### Registro da Fase

Status: Concluída (2026-12-29).
Feito: dose variável no cadastro (unidade, regra, `dose` derivado), dose aplicada e motivo em `record`/`record_prn`/`correct` com `require_reason`, colunas no PostgreSQL, `doseRecord` na Rotina (`dose_records` nos ganchos, uma consulta por lista), telas (editor, folha da dose, prn, grade, histórico, linha da Rotina) com `OutcomeFields.tsx` e `complementos.css`; troca de dose no variável pede a regra (R-015).
Contrato: `pytest …test_020… -k us1` → 1/1 verde; contratos 017 e 012 verdes sem edição; trava íntegra.
Testes executados: pytest com PostgreSQL → 1040 passed, 4 failed (contratos das próximas fases); `test_medication_doses_020.py` e caso 020 na conformidade; Vitest 771/771 (`medication-variable-020`; 5 expectativas da 017 atualizadas: motivo no "Não" e rótulo "Dose *"); typecheck, lint e ruff limpos.
Pendências: conferência visual contra os prints no E2E (Phase 8).

## Phase 3 - US2 Prontuário (P1)

### Goal

Número de prontuário sequencial, imutável, visível a todos e buscável.

### Contrato da fase

`test_us2_fr010_fr012_prontuario_sequencial_imutavel_e_visivel`.

### Implementation

- [X] T017 `backend/app/residents/postgres.py`: `record_number` na leitura; na criação, `UPDATE resident_record_counter ... RETURNING` na mesma transação do `INSERT` (D-005).
- [X] T018 `backend/app/residents/service.py`: `recordNumber` em `view` e em cada item de `list_residents` quando o registro tem número; **não** no `existing` do `cpf-taken`. → contrato: us2 prontuário
- [X] T019 [P] Front: `frontend/src/features/residents/types.ts`, `ResidentsListPage.tsx` (rótulo "Prontuário 17" nos cards; busca "Buscar por nome ou prontuário" com número exato), `ResidentTable.tsx` (primeira coluna "Nº"), `ResidentProfilePage.tsx` (primeiro selo, escuro) (prints 04 e 05a).

### Tests

- [X] T020 `backend/tests/test_residents_record_number.py` + conformidade PostgreSQL (20 criações simultâneas sem repetição nem lacuna; CPF repetido não consome número; arquivado mantém).
- [X] T021 [P] Vitest `frontend/tests/unit/residents-record-number-020.test.tsx` (cards, lista, perfil, busca "17" acha só o 17 e "1" não acha o 17).

### Critério de Conclusão

Contrato us2 prontuário verde; contratos 006 e 008 verdes sem edição; T020 (com PostgreSQL) e T021 verdes.

### Registro da Fase

Status: Concluída (2026-12-29).
Feito: `record_number` lido do PostgreSQL (atribuído pelo trigger, R-014); `recordNumber` na vista e na lista; cards, coluna "Nº", linha do celular, selo escuro no perfil; busca "Buscar por nome ou prontuário" (só dígitos = número exato).
Contrato: `-k us2_fr010` → verde; contratos 006 e 008 verdes sem edição; trava íntegra.
Testes executados: pytest com PostgreSQL → 1043 passed, 3 failed (contratos das próximas fases), com `test_residents_record_number.py` (20 criações simultâneas, CPF repetido, arquivamento); Vitest 774/774 (`residents-record-number-020`; rótulo da busca atualizado em 2 unitários e 2 E2E); typecheck, lint e ruff limpos.
Pendências: nenhuma.

## Phase 4 - US2 Registro profissional (P1)

### Goal

Gestor edita conselho, número e UF de qualquer conta; Contas mostra; Log de acesso registra antes e depois.

### Contrato da fase

`test_us2_fr007_fr008_registro_profissional_so_gestor_validado_e_auditado`.

### Implementation

- [X] T022 `backend/app/access/registrations.py`: `parse_registration`, `Registration.label`, `registration_json` (logic/registro-profissional.md §1). → contrato: us2 registro
- [X] T023 `backend/app/access/registrations_postgres.py` (`current`, `at`, `history`, `set` com o `access_audit` na mesma transação) e montagem em `backend/app/access/runtime.py` (PostgreSQL quando há banco; com `store` injetado e sem `registrations`, desligado).
- [X] T024 `backend/app/access/service.py` + `routes.py`: `set_registration`, `PUT /accounts/{id}/registration` (gestor antes do corpo), `registration` em `account_view` e opcional em `POST /accounts`; `public_detail` deixa passar `from`/`to` de `registration_changed`. → contrato: us2 registro
- [X] T025 [P] Front `frontend/src/features/access/`: `RegistrationDialog.tsx` (ação "Registro profissional" no "Ações ▾"; conselho "Outro" pede a sigla), registro na linha de baixo do nome em `AccountsPage.tsx`, campo opcional em "Nova conta", `types.ts`, frase de `registration_changed` em `logText.ts` (prints 03, 03b, 03c).

### Tests

- [X] T026 `backend/tests/test_access_registrations.py` + conformidade (`at` por instante; sem mudança não audita).
- [X] T027 [P] Vitest `frontend/tests/unit/access-registration-020.test.tsx`.

### Critério de Conclusão

Contrato us2 registro verde; contratos 004 e 009 verdes sem edição; T026 e T027 verdes.

### Registro da Fase

Status: Concluída (2026-12-29).
Feito: `access/registrations.py` (validação e rótulo), `registrations_postgres.py` (só de anexar + evento na mesma transação), `PUT /api/access/accounts/{id}/registration`, `registration` em `POST /accounts` e nas contas (chave só com o módulo ligado); tela de Contas (ação "Registro profissional", painel, campo opcional em "Nova conta", linha sob o nome) e frase nos Logs.
Desvio do protótipo: a nota "Em Outro… (até 10 letras)" é anotação do protótipo e não virou texto; a sigla aceita 2 a 12 letras ou números, como em `logic/registro-profissional.md`.
Contrato: `-k registro_profissional` → 1/1 verde; trava íntegra.
Testes executados: pytest com PostgreSQL → 1052 passed, 2 failed (contratos das próximas fases), com `test_access_registrations_020.py`; Vitest 777/777 (`access-registration-020`); typecheck, lint e ruff limpos.
Pendências: nenhuma.

## Phase 5 - US3 Avaliação de enfermagem: servidor (P2)

### Goal

Avaliações datadas com versões, visibilidade pelo item `nursingAssessment`, eventos mascarados e medidas na série.

### Contrato da fase

`test_us3_fr013_fr014_fr016_fr017_avaliacao_tipo_assinatura_correcao_e_cuidador`.

### Implementation

- [X] T028 `backend/app/residents/assessment_schema.py` (esquema do protótipo, logic/avaliacao.md §2-§3) e `parse_assessment` em `assessments.py`.
- [X] T029 `backend/app/residents/catalog.py` + `frontend/src/features/residents/catalog.ts`: item `nursingAssessment` ("Avaliações de enfermagem", seção `health`), configurável, nascendo visível; fora de `KNOWN` e de `COUNTED` (R-005).
- [X] T030 `backend/app/residents/assessment_postgres.py`: `create`/`correct` com versão, medidas e evento em `resident_history` numa transação; `list_for_resident`, `get`, `versions`, `find_request`.
- [X] T031 `backend/app/residents/assessment_service.py` + `assessment_routes.py` (`/api/residents/{id}/assessments`, papel antes do corpo, `field-hidden`, tipo e ordem calculados, `previous`, `by` com o registro, `409 resident-archived` só na criação) e montagem em `backend/app/residents/runtime.py` (D-009). O registro vem do `RegistrationStore` do acesso (`app.state.access`), quando ligado. → contrato: us3

### Tests

- [X] T032 `backend/tests/test_assessments.py` e `test_assessment_schema_mirror.py`; conformidade: versões, medidas da versão vigente na `resident_measurement_series` junto com uma observação da Rotina, histórico mascarado para o enfermeiro com o item oculto.

### Critério de Conclusão

Contrato us3 verde; contratos 006 (visibilidade, `invalid-item`) e 008 (percentual) verdes sem edição; T032 verde com PostgreSQL.

### Registro da Fase

Status: Concluída (2026-12-29).
Feito: `assessment_schema.py`, `parse_assessment`, `assessment_postgres.py` (versões, medidas e evento numa transação), `assessment_service.py`, rotas `/api/residents/{id}/assessments` (em `routes.py`, sem arquivo separado; corpo lido só depois do papel), item `nursingAssessment` no catálogo e no espelho TS.
Ajuste: `registrations.py` importa `UFS` dentro da função (ciclo `access` → `residents` → `access` que só aparecia conforme a ordem de importação).
Contrato: us3 → 1/1 verde; contratos 006 e 008 verdes sem edição; trava íntegra.
Testes executados: pytest com PostgreSQL → 1067 passed, 1 failed (contrato us4, próxima fase), com `test_assessments_020.py` (validação, versões, reenvio, visão `resident_measurement_series`); Vitest 777/777; ruff e typecheck limpos.
Pendências: `test_assessment_schema_mirror.py` entra com o `schema.ts` (Phase 6, T033).

## Phase 6 - US3 Avaliação de enfermagem: telas (P2)

### Goal

Seção no perfil, formulário completo de admissão e reavaliação com comparação, leitura, correção e visão do cuidador, como os prints 05a a 05e.

### Contrato da fase

Nenhum novo (o us3 já está verde).

### Implementation

- [X] T033 `frontend/src/features/residents/assessment/schema.ts` (espelho), `api.ts`, `compare.ts` (diferença por campo; "Igual à anterior" por seção).
- [X] T034 `AssessmentSection.tsx` no fim da aba Cadastro de `ResidentProfilePage.tsx`, antes do histórico; mais recente primeiro; só quando o item não está oculto (`resident.hidden`); "Nova avaliação" só com `canCreate`.
- [X] T035 `AssessmentEditorPage.tsx` (nova e corrigir; seções recolhíveis; valor anterior ao lado; "mudou"; `leaveGuard`; uma versão de DOM, ajustada por CSS) e `AssessmentViewPage.tsx` (leitura, versões, "Corrigir" só com `canCorrect`); rotas em `frontend/src/features/access/AccessApp.tsx`.
- [X] T036 `frontend/src/features/residents/values.ts` e Logs: frases dos eventos `assessment_*` (sem valores clínicos).
- [X] T037 CSS `frontend/src/styles/complementos.css` (bloco `cr-`), importado onde os outros blocos são.

### Tests

- [X] T038 Vitest `frontend/tests/unit/assessment-020.test.tsx` (seção, admissão, reavaliação com "Igual à anterior" e "mudou", cuidador sem botões, oculto sem seção, erros por campo).

### Critério de Conclusão

T038 verde; tsc e Biome limpos; telas conferidas contra os prints 05a a 05e no navegador (E2E da Phase 8).

### Registro da Fase

Status: Concluída (2026-12-29).
Feito: `residents/assessment/` (schema, api, compare, seção no perfil, editor, leitura, controles), rotas em `AccessApp`, barra inferior escondida no editor, frases no histórico do perfil e nos Logs, CSS `cr-`, `test_assessment_schema_mirror.py`.
Fidelidade ao protótipo (R-016): motivo da correção e histórico com antes/depois, sem migração nem mudança no contrato travado.
Efeito na 018: no Cadastro do celular, para quem pode avaliar, a bolinha "+" passa a ser "Nova avaliação" (print 05a); "Registrar material" continua na aba Materiais.
Contrato: sem contrato nesta fase (us3 segue verde).
Testes executados: Vitest 783/783 (`assessment-020`, 6 casos); pytest com PostgreSQL 1068 passed, 1 failed (contrato us4); typecheck, lint, ruff e build limpos.
Pendências: conferência visual contra os prints 05a a 05e no E2E (Phase 8).

## Phase 7 - US4 Plantões (P2)

### Goal

Configuração de plantões pelo gestor e Rotina agrupada por plantão; função de janela pronta para o 019.

### Contrato da fase

`test_us4_fr021_fr022_fr023_plantoes_validos_e_rotina_agrupada`.

### Implementation

- [X] T039 `backend/app/care/shifts.py`: `parse_shifts`, `shift_of`, `window`, `shifts_json` (logic/plantoes.md) e `backend/tests/fixtures/shift_cases_020.json`. → contrato: us4
- [X] T040 `backend/app/care/shift_postgres.py` e montagem em `backend/app/care/runtime.py` (D-009).
- [X] T041 `backend/app/care/task_routes.py` + serviço: `GET/PUT /api/care/shifts` (gestor antes do corpo, `requestId`, 409, evento `shifts_changed`); `TaskService`: `shifts` na Rotina e `shift {key, day}` em cada linha só com plantões. → contrato: us4
- [X] T042 [P] Front `frontend/src/features/care/shifts/`: `shifts.ts` (espelho da validação), `api.ts`, `ShiftsPage.tsx` (barra de 24 h com buraco e sobreposição listrados, mensagem com o horário e os plantões, salvar bloqueado, "Remover todos"); aba "Plantões" em `ConfigTabs.tsx` entre "Perfis de acesso" e "Logs", rota `/app/equipe/plantoes` (só gestor e só com Cuidados) (prints 06, 06b, 06c).
- [X] T043 `RoutinePage.tsx` (linhas de título por plantão na tabela) e `RoutineMobile.tsx` (`TaskGroups` pelos plantões; o de ontem no topo, "Noturno de DD/MM · até HH:MM"); sem `shifts`, o DOM de hoje (prints 07 e 07b). Frase de `shifts_changed` nos Logs.

### Tests

- [X] T044 `backend/tests/test_care_shifts.py` (fixture, 24 h com 1 plantão, reenvio, 409, evento, desligado = 404, previsão do dia futuro com `shift`).
- [X] T045 [P] Vitest `frontend/tests/unit/shifts-mirror.test.ts` (fixture) e `frontend/tests/unit/routine-shifts-020.test.tsx` (PC e celular; sem plantões igual).

### Critério de Conclusão

Contrato us4 verde; contratos 012, 013 e 014 verdes sem edição; T044 e T045 verdes.

### Registro da Fase

Status: Concluída (2026-12-29).
Feito: `care/shifts.py`, `shift_postgres.py`, `shift_service.py`, rotas `GET/PUT /api/care/shifts`, `shifts`/`shift` na Rotina; `frontend/src/features/care/shifts/` (tela e espelho), `routine/shiftGroups.ts`, grupos no PC e no celular, aba "Plantões" (só gestor e com Cuidados), frase e detalhe nos Logs.
Arquivos de teste: `backend/tests/test_shifts_020.py`, `frontend/tests/unit/shifts-020.test.tsx` (no lugar de `shifts-mirror.test.ts`) e `routine-shifts-020.test.tsx`; o nome previsto no backend era `test_care_shifts.py`.
Desvio do protótipo (R-017): sem nenhum plantão, a tela mostra "Sem plantões: a Rotina agrupa por Manhã, Tarde e Noite."; "Remover todos" grava na hora, como o aviso do protótipo.
Contrato: os 5 contratos da 020 verdes, trava íntegra.
Testes executados: pytest com PostgreSQL 1085 (1084 + 1 ajuste de teste, `test_shifts_020.py` 16/16); Vitest 801/801; typecheck, lint, ruff e build limpos.
Pendências: conferência visual contra os prints 06 e 07 no E2E (Phase 8).

## Phase 8 - Polish, E2E e publicação

### Goal

Jornadas no navegador, documentação e prévia (com autorização).

### Contrato da fase

Os 5 contratos da 020 verdes e todas as travas íntegras.

### Implementation

- [X] T046 E2E `frontend/tests/e2e/access/complementos.spec.ts` com as 3 jornadas do plan.md (`at(390, 1440)`), capturas em `.sdd/specs/020-complementos-registro/screenshots/e2e/`; restaurar `.sdd/specs/004-acesso-equipe/e2e-results.json` com `git checkout` se não for intencional.
- [X] T047 Conferir no navegador, a 200% e em 390 px, alvos de 44 px nas telas novas (SC-008); registrar no quickstart.
- [X] T048 Docs: `CLAUDE.md` (item da 020; tirar "Especificada" e pôr o estado), `README.md` se mudar algo relevante, `.planning/memory/dados-reuso.md` (série `resident_measurement_series`, `access_registrations.at`, dose aplicada e motivo), backlog.
- [X] T049 Medir a duração do `test:e2e:access` e anotar no plano (R-008).
- [X] T050 Pedir autorização ao usuário e aplicar a `0010` em `neonurhome_preview` antes do push para `main` (R-010). Produção: não (junto com `0002`–`0009`, só com autorização).

### Tests

- [X] T051 Rodar o gate completo (Checklist de Release).

### Critério de Conclusão

Checklist de Release inteiro marcado; nada commitado sem pedido do usuário.

### Registro da Fase

- Status: concluída. `0010` aplicada em `neonurhome_preview` em 29/12/2026, com autorização.
- Feito: E2E das 3 jornadas; correções de texto a 200%, do editor em três colunas, de Plantões em 390 px, do cartão de avaliações no perfil e do menu em tela baixa; specs antigas ajustadas ao motivo obrigatório e ao cartão novo; CLAUDE.md, README e `dados-reuso.md`.
- Contrato: 020 5/5 verdes e travas 001–018 e 020 íntegras.
- Testes executados: pytest com PostgreSQL 1085; Vitest 801; ruff, typecheck, lint e build limpos; `test:e2e:access` 107 (319 s; depois do último ajuste, `residents` 9/9 e `complementos` 6/6 rodados à parte).
- Pendências: aparelho real e cronometragem (SC-001, SC-004).

## Checklist de Release

- [X] Phase 1 concluída (`0010` nos bancos locais; `test_db_migrate` verde)
- [X] Phase 2 concluída (US1)
- [X] Phase 3 concluída (prontuário)
- [X] Phase 4 concluída (registro profissional)
- [X] Phase 5 concluída (avaliação: servidor)
- [X] Phase 6 concluída (avaliação: telas)
- [X] Phase 7 concluída (plantões)
- [X] Phase 8 concluída (E2E, docs)
- [X] Contratos 020 5/5 verdes e `check-contract-tests.ps1 -Slug 020-complementos-registro` íntegro; travas 001–018 íntegras (`node scripts/check-contract-tests.cjs --slug …` de cada uma)
- [X] `pytest backend/tests` verde com `TEST_DATABASE_URL` (pulado não é aprovado)
- [X] ruff check e format limpos; `npm run typecheck`, `npm run lint` e Vitest verdes; `npm run build` ok
- [X] `test:e2e:access` verde em 390 e 1440
- [X] `0010` na prévia só com autorização; produção sem a feature

## Phase 9: Convergence

**Goal:** fechar as lacunas achadas pelo `sdd-converge` em 2026-12-29.

- [X] T052 Logs: mostrar a dose aplicada e o motivo nos eventos `dose_recorded`, `dose_corrected` e `prn_recorded` (servidor grava o detalhe; `logText.ts` mostra), com testes. Origem: FR-004, US1 (HIGH).
- [X] T053 Registro profissional: versão otimista e `requestId` no `PUT /api/access/accounts/{id}/registration`, ou decisão registrada em `plan.md` de aceitar a última gravação. Origem: spec, Edge Cases "Correção concorrente" (LOW).
- [X] T054 E2E: conferir a janela "Registro profissional" com texto a 200% em 390 e 1440 px. Origem: SC-008 (LOW).
- [ ] T055 Uma pessoa cronometra em aparelho real o registro de dose variável e a avaliação de admissão e de reavaliação. Origem: SC-001, SC-004 (LOW).

### Registro da Fase

- Status: T052 a T054 concluídas em 2026-12-29; T055 aguarda uma pessoa com aparelho real.
- Feito: Logs leem a dose aplicada e o motivo do próprio registro (`med_administrations.request_id`), sem migração; `previous` no `PUT` do registro profissional (`409 registration-changed`); largura da janela do registro a 200% corrigida e coberta no E2E.
- Contrato: sem contrato novo; 020 5/5 verdes e trava íntegra.
- Testes executados: pytest com PostgreSQL 1086; Vitest 803; ruff, typecheck, lint e build limpos; `test:e2e:access` 107 (311 s).
- Pendências: T055.
