# Handoff: 020-complementos-registro

## Contexto

- Repositório `J:\NeoNurHome`, branch `fix/017-convergencia` (nada commitado desta feature; o usuário decide quando). Stack: FastAPI + psycopg 3 e React/Vite num container; PostgreSQL local em `127.0.0.1:55432` (container `neonur-dev-db`).
- Próximo comando: `/sdd-execute 020-complementos-registro`. Backlog: **Planejada** (0/51 tasks).
- Spec com as decisões de 2026-12-27 (protótipo aprovado; nota obrigatória em todo "Não administrado"; tarefas da madrugada no plantão de ontem; "Registro profissional" no menu "Ações" da conta).
- Arquivos fora do código desta feature que estão sujos no disco: `.planning/backlog.md`, `CLAUDE.md`, a spec 019 e o protótipo 019, `scripts/dev/preconfigure_care_fields.py`. `.docs/relatorios/` tem **dados reais**: nunca ler para testes, copiar nem commitar.

## O que a feature entrega

- **P1 US1:** medicamento "dose variável" (unidade + regra; `dose` vira "Dose variável (UI)"); "Administrado" exige a dose aplicada só nele (também no "se necessário"); "Não administrado" exige um de 7 motivos **e a nota, sempre** (o protótipo a deixava opcional: o usuário mandou manter obrigatória).
- **P1 US2:** prontuário sequencial, imutável e visível a todos, com busca por número exato; registro profissional (conselho, número, UF) editado só pelo gestor, auditado.
- **P2 US3:** avaliação de enfermagem datada e repetível (Admissão = a mais antiga), versões, comparação com a anterior, cuidador lê conforme "Perfis de acesso", medidas na série de medições.
- **P2 US4:** 1 a 4 plantões cobrindo 24 h; a Rotina agrupa por plantão (madrugada = plantão de ontem); **sem plantões, a Rotina fica idêntica**.

## Leitura obrigatória, em ordem

1. `spec.md`: requisitos, clarificações de 2026-12-27.
2. `plan.md`: decisões D-001 a D-013, riscos R-001 a R-013, estratégia de testes.
3. `tasks.md`: 8 fases, T001 a T051.
4. `data-model.md`: migração `0010` inteira (colunas, CHECKs, contador, visões).
5. `contracts/api.md`: formato de cada rota e erro.
6. `logic/doses.md`, `logic/registro-profissional.md`, `logic/avaliacao.md` (esquema com as chaves), `logic/plantoes.md`.
7. `quickstart.md`; `.planning/memory/constitution.md`; protótipo `.docs/prototipos/complementos-registro/` (prints em `prints/`, constante `G` com o esquema da avaliação).

## Testes de contrato

- `backend/tests/contracts/test_020_complementos_registro.py` (5 casos: us1 → Phase 2; us2 prontuário → Phase 3; us2 registro → Phase 4; us3 → Phase 5; us4 → Phase 7) e `backend/tests/contracts/complementos_fakes_020.py` (fakes por herança dos travados de 004/006/010/017). Ambos travados: **não editar**.
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_020_complementos_registro.py --basetemp=.test-tmp/<novo>`.
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 020-complementos-registro`.
- Travas que esta feature pode quebrar: **017** (correção para "não" com nota e sem motivo precisa passar: D-007; `snapshot` comparada por igualdade), **012** (`by == {"name"}`; `permissions` por igualdade), **006** (`existing` do `cpf-taken` por igualdade; `invalid-item` para `name`), **008** (`completion` por igualdade), **004**, **009/010** (`modules` por igualdade: a 020 não cria módulo).

## Stubs criados

- `backend/app/access/registrations.py`: `COUNCILS`, `Registration`, `RegistrationRecord`, `InvalidRegistration`, `RegistrationStore`; `parse_registration`, `registration_json`, `Registration.label` com `NotImplementedError`.
- `backend/app/residents/assessments.py`: `ITEM`, `Measure`, `AssessmentVersion`, `AssessmentRecord`, `NewAssessment`, exceções, `AssessmentStore`; `parse_assessment` com `NotImplementedError`.
- `backend/app/care/shifts.py`: `Shift`, `ShiftConfig`, `InvalidShifts`, `ShiftsConflict`, `ShiftStore`; `parse_shifts`, `shift_of`, `window`, `shifts_json` com `NotImplementedError`.
- Campos novos (com padrão, inertes até a implementação): `AccessSettings.registrations`, `ResidentsSettings.assessments`, `CareSettings.shifts`, `MedicationSettings.require_reason`; `ResidentRecord.record_number`; `HistoryType` += `assessment_recorded`/`assessment_corrected`; medicação: `REASONS`, `DOSE_UNIT_MAX`, `APPLIED_MAX`, `MedState.dose_variable/dose_unit/dose_rule`, `NewAdministration`/`AdministrationRecord.applied_amount/applied_unit/reason`.

## Armadilhas já mapeadas

- `shifts_changed` (CareEventType) e `registration_changed` (AuditType) só entram **junto com a `0010`**: `test_db_migrate.py::test_0008…` confere `CareEventType` contra o CHECK do banco (o stub quebrou esse teste e foi desfeito).
- `require_reason`: `None` = ligado só com o store PostgreSQL da partida (`settings.store is None`); com store injetado, desligado. Não "simplifique" para sempre ligado: quebra o contrato 017.
- A ordem de validação do registro de dose é `appliedDose` → `reason` → `note` (contrato us1 compara o erro do `appliedDose` por igualdade).
- `applied` e `reason` só aparecem na visão quando têm valor; **nunca** dentro de `snapshot`.
- O registro profissional **não** entra em `by` das respostas de cuidado, dose e material (contrato 012). Só a avaliação mostra `by.registration`, e só quando existe.
- Prontuário: contador transacional (não `nextval`, que deixa lacuna no `cpf-taken`); `recordNumber` não vai no `existing` do `cpf-taken`.
- `nursingAssessment` é item de visibilidade sem campo: fora de `KNOWN` (`validation.py`), de `COUNTED` (`completion.py`) e de `DEFAULT_HIDDEN`; espelhar em `catalog.ts` (o teste de espelho existe).
- Avaliação: papel conferido antes de ler o corpo (contrato manda `{nada` inválido e espera 403); o tipo é calculado na leitura (uma transcrição antiga vira a Admissão); o evento em `resident_history` não leva valores clínicos.
- Plantões: com 1 plantão, início = fim = 24 h; com 2+, `empty`. A sobreposição é conferida antes do buraco, varrendo de 00:00. Sem plantões, as linhas **não** ganham `shift`.
- Rotina: a semente E2E precisa truncar as tabelas novas e zerar `resident_record_counter`; a app recusa subir com esquema desatualizado (aplicar a `0010` em `neonur_dev` e `neonur_e2e`).
- Vitest só de `J:\NeoNurHome` (J maiúsculo); nunca `biome check --write` na árvore toda; arquivos travados em LF.
- E2E de acesso sobrescreve `.sdd/specs/004-acesso-equipe/e2e-results.json`: restaurar com `git checkout` se não for intencional.
- Nuvem: `0010` na prévia e na produção só com autorização do usuário.

## Pendências do Analyze

- A1 (MEDIUM) FR-009 resolvido por histórico temporal em vez de cópia física nos registros de cuidado, dose e material (D-004, R-003). Seguir assim, salvo se o usuário pedir a cópia física.
- A2 (MEDIUM) Edge case "residente arquivado não recebe avaliação nova" sem contrato: cobrir em `test_assessments.py` (T032).
- A3 (LOW) US1/AC7 (marcar como variável um medicamento em uso, com histórico) sem contrato: cobrir em T015.
- A4 (LOW) FR-024 (filtro de plantão no relatório) aqui é só a função `window`; a tela é da 019.

## Gate de pronto

- Contratos 020 5/5 verdes e trava íntegra; travas 001–018 íntegras.
- `pytest backend/tests` com `TEST_DATABASE_URL` (pulado não é aprovado); ruff check/format; `npm run typecheck`, `npm run lint`, Vitest, `npm run build`; `test:e2e:access` em 390 e 1440.
- Quickstart (cenário ponta a ponta e verificações a 200%). Cronometragem com pessoa: recomendação, não gate.
- Docs no Polish: `CLAUDE.md`, `.planning/memory/dados-reuso.md`, backlog, `README.md` se relevante.
