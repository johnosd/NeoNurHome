# Handoff — 011 Associação e agendamento de cuidados no residente

## Contexto

- Repositório `J:\NeoNurHome`, branch `feature/cuidados` (a 010 já está na prévia, commit `9b29d9d`). Stack: FastAPI (Python 3.14) + React 19/Vite, PostgreSQL (psycopg 3), um contêiner no Cloud Run.
- Próximo comando: `/sdd-execute 011-associacao-cuidados`. Backlog: "Planejada".
- Arquivos alterados no planejamento (já commitados): `backend/app/care/models.py` (tipos `assignment_*` e campos `resident_id`/`assignment_id` no `CareEvent`), `backend/app/care/__init__.py` (`CareSettings.assignments`), `assignment_models.py` e `assignment_store.py` novos.

## O que a feature entrega

- **US1 (P1):** no perfil do residente, associar um modelo disponível com vigência, observações e agendamentos; resumo e próximos 5 horários.
- **US2 (P1):** vários agendamentos por associação (todos os dias, dias da semana, dias do mês, data única), até 12 horários cada; dia 29 a 31 vira o último dia em mês curto; horário repetido conta uma vez.
- **US3 (P1):** todos os perfis veem; só gestor e enfermeiro alteram.
- **US4 (P2):** editar (vale daqui para frente), pausar com retomada opcional, retomar, encerrar, reabrir, excluir.
- **US5 (P2):** a associação **fica na versão do modelo** em que foi feita; atualizar é explícito (isto contraria a clarificação antiga da 010).
- **US6 (P3):** catálogo sem a barra de abas (substitui a FR-003 da 010), "usado por N residentes", exclusão de modelo usado recusada, Logs com residente.
- Decisões do usuário: **um cuidado por residente** (sem duplicar o par), **sem lote**, hora exata (sem tolerância), todos os perfis veem.

## Leitura obrigatória, em ordem

1. `spec.md`: histórias, FRs, clarificações (inclusive o que substitui da 010).
2. `plan.md`: D-001 a D-011, riscos R-001 a R-007, estratégia de testes.
3. `tasks.md`: 7 fases; o gate visual (T001–T003) vem antes de qualquer UI.
4. `logic/schedule.md`: validação, resumo, situação e próximos horários (a parte mais fácil de errar).
5. `logic/assignments.md`: ciclo de vida, ordem das checagens, telas.
6. `data-model.md`: migração `0004`, `care_events` estendido.
7. `contracts/assignments-api.md`: rotas, formas, erros; `usedBy` no catálogo.
8. `quickstart.md` e `.planning/memory/constitution.md`.

## Testes de contrato

- `backend/tests/contracts/test_011_associacao_cuidados.py` (5 casos) e o fake `backend/tests/contracts/assignment_fakes_011.py`, **travados** (`contract-tests.lock`).
- us1 e us2 → Phase 2; us3 → Phase 3; us4 → Phase 4; us5_us6 → Phase 5.
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py --basetemp=.test-tmp/<novo>`.
- Trava: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 011-associacao-cuidados`.
- Podem quebrar: **010** (o catálogo ganha `usedBy`; `PostgresCareStore.used`/`delete_template` mudam), **009** (Logs), **006/008** (perfil), **004**.

## Stubs criados

- `backend/app/care/assignment_models.py`: `Schedule`, `AssignmentState`, `NewAssignment`, `AssignmentRecord`, limites (10/12/500). Definitivo, pode ganhar campos só se o fake travado continuar valendo.
- `backend/app/care/assignment_store.py`: Protocol **congelado** + `AssignmentNotFound`, `AlreadyAssigned`, `AssignmentConflict` (o `RequestReplayed` é o da 010).
- `CareSettings.assignments` e os tipos `assignment_*` no `CareEvent`. Rotas, serviço, store PostgreSQL, `schedule.py` e telas **não existem**: os contratos falham com 404/`KeyError`.

## Armadilhas já mapeadas

- **Fuso e relógio:** sempre o relógio injetado do acesso convertido para `America/Sao_Paulo`; nunca `date.today()`/UTC cru (o `FakeClock` dá segunda 09:00 local; os contratos dependem disso).
- **403 antes do corpo:** as escritas não podem usar corpo Pydantic (o 422 sairia antes); leia o JSON depois de checar o perfil. O contrato manda `{"bogus": true}` como cuidador.
- **Horário `7:00`** é aceito e vira `07:00`; repetido depois de normalizar é `duplicate-time` na segunda ocorrência.
- **Situação e próximos:** uma só função pura (`schedule.py`) espelhada em `schedule.ts` com a fixture `schedule_cases_011.json`; não recalcule em outro lugar.
- **Reenvio:** o `request_id` é único entre os eventos do catálogo e das associações (mesmo `care_events`); `find_request` do `CareStore` serve para os dois.
- **`usedBy`:** o fake da 010 é travado; o 011 mantém `InMemoryCareStore.used` coerente. No PostgreSQL, `used`/`TemplateInUse` por `EXISTS` em `care_assignments` não excluídas.
- **Residente arquivado:** leitura continua, escrita `409 resident-archived`.
- **E2E:** o seed (`scripts/dev/seed-access-e2e.py`) precisa esvaziar `care_assignments`; o E2E de acesso regrava `.sdd/specs/004-acesso-equipe/e2e-results.json` (restaurar com `git checkout`); use `E2E_ACCESS_PORT` se a 8767 estiver ocupada.
- **Tela:** uma versão no DOM por largura; editor sem barra inferior no celular; barra de salvar em `rem`; a barra de salvar não pode cobrir o foco (a 010 rola no `focusin`).
- **Estrutura nova só com protótipo aprovado** (memória "mostrar estrutura antes"); o nome do item de menu do cadastro sai do T003.

## Pendências do Analyze

- A1 (LOW): SC-006 (ver os cuidados e os horários de um em até 2 interações a partir do perfil) sem asserção explícita: incluir no E2E da T021.
- A2 (LOW): FR-004 com `[NEEDS CLARIFICATION]` (nome do item de menu): resolver no T003.
- A3 (LOW): US1/AC2 (a escolha mostra só modelos que o residente ainda não tem) não aparece literal numa task: cobrir na T017 e no teste do editor.
- A4 (LOW): o filtro por residente dos Logs (009) não traz eventos de cuidados; a spec só exige filtro por tipo. Registrar como limitação, sem task.

## Gate de pronto

- 5/5 contratos da 011 verdes e trava íntegra; travas 001 a 010 íntegras (010 continua 5/5).
- pytest completo com `TEST_DATABASE_URL` (as 3 falhas antigas de `test_release_script.py` são ambiente), ruff check/format, typecheck, lint, Vitest, build, E2E `test:e2e:access` em 3 larguras com texto a 200%.
- Quickstart executado; docs (CLAUDE.md, README, quickstart) e a trava 011 no CI.
- Migração `0004` na prévia só com autorização do usuário (T025). Celular real (SC-001): recomendado, não é gate.
