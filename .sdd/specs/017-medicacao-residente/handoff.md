# Handoff: 017-medicacao-residente (sdd-plan → sdd-execute)

## Contexto

- **Repositório e branch:** `J:\NeoNurHome`, branch `feature/cuidados`.
- **Stack:** FastAPI (Python 3.14) + React/TS/Vite, num container só, com PostgreSQL.
- **Próximo comando:** `/sdd-execute 017-medicacao-residente`.
- **Backlog:** "Planejada", 0/53 tasks.
- **Nada desta sessão foi commitado.** Estão no disco:
  - pesquisa;
  - ADR-012 e nota na ADR-003;
  - constitution 1.3.0;
  - protótipo `.docs/prototipos/medicacao/`;
  - spec, plan, tasks e docs da 017;
  - stubs e contratos.
- **Arquivos de código mudados no plano** (releia antes de editar):
  - `backend/app/care/{models.py,task_models.py,task_store.py}`;
  - `backend/app/main.py`;
  - novo `backend/app/medication/{__init__,models,store}.py`.

## O que a feature entrega

- **US1 (P1):** a aba "Medicamentos" no perfil. Gestor e enfermeiro cadastram, editam (tudo, com histórico), trocam a dose (encerra e cria, ligados) e encerram. A receita é opcional. O cuidador **vê tudo**, inclusive as fotos, mas não edita.
- **US2 (P1):** a dose vira uma linha da Rotina, com "Administrou? Sim | Não" (observação obrigatória no "Não"). Há restrição por via (o cuidador registra só oral e tópica por padrão) e correção com histórico.
- **US4 (P2):** com o "Agendamento na Rotina" desligado, os horários ficam só para consulta. **Desligar cancela também as doses atrasadas de hoje**; religar volta só as futuras.
- **US3 (P2):** o "se necessário" é registrado pela aba, sem nunca gerar dose na Rotina e sem bloquear pelo intervalo.
- **US5 (P2):** grade do mês.
- **US6 (P3):** o painel 014 conta as doses, e a Rotina ganha o filtro "Tipo".
- **Excluídos pelo contrato:** alertas, notificações, estoque, cálculo e catálogo Anvisa. **Não acrescente nada disso.**

## Leitura obrigatória, em ordem

1. `spec.md`: 31 FRs, clarificações e fora de escopo.
2. `plan.md`: as decisões D-001 a D-012, os riscos R-001 a R-008 e a Estratégia de Testes.
3. `tasks.md`: as 8 fases, T001 a T053.
4. `data-model.md`: a `0008`, as tabelas `med_*`, as mudanças em `care_tasks` e `care_events`, e a configuração.
5. `logic/lifecycle.md`: a ordem das checagens, a validação, as ações e a sincronização com a Rotina (§5), e as receitas em dois passos.
6. `logic/doses.md`: os ganchos `TaskSource`/`DoseHooks`, a Rotina, a via, o registro, a correção, o prn, o "Hoje" e a grade.
7. `contracts/medication-api.md`: as rotas, as vistas, os códigos de erro e as mudanças em rotas existentes.
8. `quickstart.md`: o cenário ponta a ponta, o desempenho e os itens de publicação.
9. `.planning/memory/constitution.md` (1.3.0) e a ADR-012.

O desenho visual está no protótipo `.docs/prototipos/medicacao/index.html`, com os prints 01 a 16 em `prints/`. **Siga-o fielmente**: mudar a estrutura exige aprovação do usuário.

## Testes de contrato

- **Arquivos travados:**
  - `backend/tests/contracts/test_017_medicacao_residente.py` (5 casos: 1 da Fase 2, 3 da Fase 3 e 1 da Fase 4);
  - `backend/tests/contracts/medication_fakes_017.py` (fakes `InMemoryDoseTaskStore` e `InMemoryMedicationStore`; a especificação executável do store).
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_017_medicacao_residente.py --basetemp=.test-tmp/<novo>`
- **Trava:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 017-medicacao-residente` (hoje íntegra, 5/5). **Nunca edite** esses arquivos.
- **Vermelho hoje:** os 5 falham em `404` no `POST /api/medication/residents/{id}/medications`.
- **Travas de outras features que esta pode quebrar:**
  - 010 (`modules` por igualdade);
  - 012, 013 e 014 (linha e detalhe da Rotina, contagens, ordem das checagens);
  - 009 (Logs);
  - 004 (login sem `modules`).

## Stubs criados

| Arquivo | O que existe | O que é provisório |
| --- | --- | --- |
| `backend/app/medication/models.py` | dados puros completos (`MedState`, `MedRecord`, `AdministrationRecord`, `FORMS`, `ROUTES`, limites) | nada; ajustar só se necessário, sem quebrar o fake travado |
| `backend/app/medication/store.py` | Protocol `MedicationStore` mais as exceções | congelado pelo fake travado |
| `backend/app/medication/__init__.py` | `MedicationSettings(store, enabled, caregiver_routes)` | — |
| `backend/app/main.py` | `create_app(medication=…)` guardando `application.state.medication_settings` | **trocar** por `build_medication_runtime` (T007) |
| `backend/app/care/task_models.py` | `TaskKind` com "medication"; `NewTask` com `assignment_id`/`template_id` opcionais e `medication_id=None`; `TaskRecord.medication_id=None` | — |
| `backend/app/care/models.py` | 12 `CareEventType` novos; `CareEvent.medication_id`/`prescription_id` | o banco só aceita depois da `0008` |
| `backend/app/care/task_store.py` | Protocol com `reconcile_doses` e `doses` | implementar no `PostgresTaskStore` (T003) |

## Armadilhas já mapeadas

- **`modules` no `/me`:** só ganha `"medication": true` com o módulo **ligado**; desligado, a chave não aparece, porque o contrato 010 compara por igualdade (R-002). Sem injeção e sem banco, a medicação fica **desligada** (D-010). É isso que mantém os contratos antigos verdes.
- **Fake travado da 012:** `_key` usa `(assignment_id, day, time)`. Com dose `assignment_id=None`, as doses colidiriam: por isso o `InMemoryDoseTaskStore._insert` usa a chave de dose. No PostgreSQL, o `UNIQUE (assignment_id, day, time)` não vale com NULL; crie `care_tasks_dose_unique` e use `ON CONFLICT DO NOTHING` sem alvo.
- **Rotas da 012:** `complete`, `skip`, `undo-skip`, `correct`, `cancel` e `note` sobre uma dose dão `409 medication-dose`, logo depois de achar a tarefa e antes de ler o corpo. `start` dá `403` sem a via. O contrato `test_us2_fr019` confere isso.
- **Projeção na tarefa:** "Sim" = `completed` com `values={"administered": True}`; "Não" = `skipped` com `skip_reason="other"` e `skip_note` = nota. A correção mantém `done_by`/`done_at` do primeiro registro. O fake já faz assim, e o PostgreSQL precisa fazer igual.
- **Desligar o agendamento e "encerrar hoje":** reconciliam com `after` = **00:00 de hoje** e `desired=[]`. Assim cancelam as pendentes **e as atrasadas** sem reserva ativa. Editar e ligar usam `after=now` (contrato `test_us4`).
- **Reenvio de criação:** responde `200`, não `201` (contrato `test_us1`). O reenvio de registro devolve o mesmo `record.id`.
- **Cópia (`snapshot`):** vem do estado **atual** do medicamento no momento do registro, nunca do momento da reserva.
- **Janela da correção:** até o fim do dia seguinte ao **previsto**, igual para todos. No dia+2 é `409 window-closed`, também para gestor e enfermeiro (contrato `test_us2_fr010`).
- **Contas na janela:** o cuidador corrige só o próprio registro (outro cuidador recebe `403`); gestor e enfermeiro corrigem qualquer um.
- **`care_events`:** o CHECK de tipos e de referências foi redefinido em cada migração; parta do texto da **0007**. Os eventos `task_started` e `task_released` de dose levam `medication_id`.
- **Ganchos:** `app.care` **não** importa `app.medication`. Os ganchos são injetados pelo runtime (D-001). `TaskService.doses is None` descarta as tarefas `medication` em tudo.
- **Receita:** nada de dado pessoal na URL. O upload é cru com `requestId` na query, e os campos vão em JSON (D-009). A chave do arquivo usa o formato da 006 (`residents/<rid>/<fileId>`).
- **Biome:** nunca rode `biome check --write` nem `biome format` no repositório inteiro. O CI roda só `biome lint`.
- **Vitest:** rode a partir de `J:\NeoNurHome`, com o J maiúsculo.
- **pytest:** use um `--basetemp` novo a cada execução.
- **E2E da 004:** sobrescreve `.sdd/specs/004-acesso-equipe/e2e-results.json`; restaure com `git checkout`.
- **Contratos da 016:** estão vermelhos (feature planejada, sem código). Não é regressão desta feature, mas um push para `main` falha o CI enquanto 016 e 017 estiverem vermelhos (R-008).
- **Migração `0008` na prévia:** exige autorização do usuário e deve ser aplicada **antes** do push para `main`, porque a app recusa o esquema desatualizado.

## Pendências do Analyze

- **A-01 (MEDIUM):** a US2/AC6 da spec diz que, "no dia depois desse, só gestor ou enfermeiro poderiam corrigir", o que contradiz o FR-020 (janela igual para todos). O contrato segue o FR-020. Recomendação: corrigir o texto da AC6 no `sdd-converge` ou com o usuário.
- **A-02 (LOW):** a US1/AC1 escreve "diário às", e o FR-008 escreve "Todos os dias às". O contrato fixa o FR-008 (R-003).
- **A-03 (LOW):** o FR-031 (nada de marca ou fuso fixos) não tem task própria. Conferir no Polish (checklist) que nenhum texto novo cita a casa.
- **A-04 (LOW):** o FR-024 conta no "Hoje" só os medicamentos com agendamento ativo. Uma dose registrada de um medicamento desligado depois sai do "Hoje" (logic/doses.md §7). Confirmar com o usuário se incomodar.

## Gate de pronto

- Os 5 contratos da 017 estão verdes e as travas de 001 a 004 e 006 a 017 estão íntegras (a 016 continua vermelha até a feature dela).
- `ruff check`, `ruff format --check` e `pytest backend/tests` estão verdes, **com `TEST_DATABASE_URL`**, porque a conformidade PostgreSQL pulada não conta.
- `typecheck`, `lint`, Vitest, `build` e `test:e2e:access` estão verdes.
- Quickstart §3: SC-001, SC-006, texto a 200%, 390 e 1440 px, e desempenho.
- Docs do Polish: `CLAUDE.md`, backlog, `dados-reuso.md` e `ci.yml` com o slug 017.
- A passada em celular real é **recomendação**, não gate.
