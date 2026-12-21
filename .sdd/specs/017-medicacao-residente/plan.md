# Implementation Plan: 017 Medicação: medicamentos do residente e dose na Rotina

## Summary

Esta feature cria um módulo novo, `backend/app/medication/`, com o front em `frontend/src/features/medication/`. Ele entrega:

- a aba "Medicamentos" no perfil do residente;
- receitas opcionais com arquivo privado;
- o ciclo de vida do medicamento: cadastrar, editar, trocar a dose, encerrar e ligar ou desligar o agendamento;
- o registro "Administrou? Sim | Não" das doses previstas;
- a grade do mês.

A dose prevista **é uma tarefa da Rotina** (`care_tasks.kind = "medication"`). Com isso ela herda da 012, sem duplicar regra:

- a geração sob demanda (ontem e hoje), a pausa geral e os dias não gerados;
- o atraso após 30 min, a reserva ao abrir e a janela até o fim do dia seguinte;
- a contagem no painel da 014.

O registro e a correção vivem em `med_administrations`, que é só de anexar, com a cópia dos dados do medicamento. A tarefa é só a projeção na Rotina. Os eventos entram em `care_events`, de modo que Logs e a idempotência por `requestId` vêm de graça.

A Rotina não importa a medicação. A medicação injeta uma fonte de tarefas no `TaskSync` e ganchos de exibição e permissão no `TaskService`.

## Technical Context

- **Linguagem e stack:** Python 3.14 (FastAPI, psycopg 3 assíncrono) e React 19/TypeScript/Vite. O container é único (Dockerfile multi-stage). Não há dependência nova.
- **Armazenamento:**
  - PostgreSQL (Cloud SQL) no mesmo pool do acesso, com a migração `0008_medication.sql` (data-model.md);
  - arquivos das receitas no `FileStorage` da 006 (`LocalFileStorage`/`GcsFileStorage`, ADR-011), com a chave `residents/<rid>/<fileId>`, já aceita pelo `_KEY` de `files.py`.
- **Partes reusadas:**
  - `app.care.schedule` (`parse_schedule`, `times_on`, `summarize_schedule`, `local_now`, `HOUSE_TZ`);
  - `app.care.routine` (`house_instant`, `in_pause`, `task_status`, `window_open`, `LOCK_TTL`);
  - `TaskSync`/`TaskService`/`TaskStore` da 012;
  - `CareStore.find_request` para reenvio;
  - os fakes travados de 004/006/010–013;
  - `residents/routes._read_limited` e a detecção de tipo da 006 para upload;
  - `features/access/leaveGuard.ts`, `ActionDialog` (011), `BottomSheet`/`TaskDialog` (012) e `mobile.ts` no front.
- **Testes:**
  - pytest com o contrato HTTP sobre fakes em memória, mais conformidade PostgreSQL (`TEST_DATABASE_URL`);
  - Vitest (jsdom, `isolate: false`) e Playwright (`test:e2e:access`, `at(390, 1440)`);
  - Biome lint, tsc e ruff.
- **Plataforma:** Cloud Run (prévia); produção continua sem a feature e sem as migrações `0002` a `0008`.
- **Performance:**
  - Por casa: até 60 residentes e cerca de 7 medicamentos cada, ou seja, cerca de 420 medicamentos e até cerca de 1.500 doses por dia.
  - A Rotina já lista o dia inteiro. Medir `GET /api/care/routine` com 1.500 linhas (quickstart §3); a meta é a mesma da 012: tela útil em até 2 s.
  - O `blocks()` dos ganchos busca os medicamentos com **uma** consulta por lista (`WHERE id = ANY(...)`), nunca N+1.
- **Restrições:**
  - Constitution 1.3.0 e ADR-012: sem `institution_id`, sem marca e sem fuso fixo em código novo; `HOUSE_TZ` continua a constante única.
  - Contrato Belotti: sem alertas, estoque, cálculo ou prescrição.
  - Contratos travados de 004 a 016 intocados.
- **Escala e ambientes:** uma implantação por casa (ADR-012). Medicação ligada na prévia e desligada em produção (`MEDICATION_ENABLED`).

## Decisões Invariantes

- **D-001: módulo próprio sobre a Rotina.** O backend da medicação fica em `app/medication/` (models, rules, doses, store, postgres, service, routes, runtime, hooks). `app/care` **não** importa `app/medication`: a integração é por Protocols declarados em `app/care/task_service.py` (`TaskSource`, `DoseHooks`) e injetados pelo runtime da medicação.
- **D-002: a dose é uma `care_tasks`.**
  - Ela usa `kind = "medication"` e `medication_id`, sem associação nem modelo.
  - A chave é (medication_id, dia, hora).
  - A geração e a reconciliação seguem a 012: `ensure` ANTES da escrita e `reconcile_doses` DEPOIS.
  - A Rotina, o painel 014 e o filtro "Tipo" leem a mesma lista.
- **D-003: o registro é `med_administrations`, só de anexar; a tarefa é a projeção.**
  - "Sim" → `completed` com `values={"administered": true}`.
  - "Não" → `skipped` com `skip_reason="other"` e `skip_note` = observação.
  - A correção grava um registro novo com `replaces_id` e reflete o resultado na tarefa, mantendo o autor e o instante do primeiro registro.
  - Nenhum UPDATE ou DELETE em registros.
- **D-004: cada registro guarda a cópia** do nome, da concentração, da forma, da via e da dose vigentes no momento (FR-018). Editar o medicamento nunca muda registros passados.
- **D-005: um só registro de eventos.** Os eventos de medicação, receita e dose entram em `care_events`, com as colunas novas `medication_id` e `prescription_id` e `template_name` = nome da época. O `requestId` é único entre cuidados e medicação, e Logs os mostra como `source: "care"`.
- **D-006: vigência por datas mais um instante de encerramento.**
  - `ends_on` é o último dia com doses, inclusive.
  - "Encerrar hoje" grava `ended_at = now` e cancela as doses de hoje pendentes ou atrasadas (`close_today`).
  - "Encerrar em D > hoje" grava `ends_on = D-1`.
  - "Trocar a partir de F" encerra o antigo como "encerrar em F" e cria o novo com `starts_on = F`.
  - Desligar o agendamento também usa `close_today`. Editar e ligar valem só depois de `now`.
  - Ver logic/lifecycle.md §3.
- **D-007: via no servidor, no momento de salvar.**
  - `may_record = gestor/enfermeiro ou via ∈ caregiver_routes`, a configuração institucional (`MEDICATION_CAREGIVER_ROUTES`, padrão `oral,topica`).
  - Vale para reservar, registrar, corrigir e para o "se necessário".
  - As rotas de cuidado da 012 recusam doses com `409 medication-dose`.
- **D-008: o servidor calcula as etiquetas, o grupo, a situação e a validade da receita.** O front só traduz códigos e agrupa: não há espelho de regras no TS, só o teste de espelho das listas de forma e via.
- **D-009: receita em dois passos.** Primeiro sobe o arquivo cru, com `requestId` na query; depois vai o JSON com `fileId`. Nenhum dado pessoal vai em URL.
- **D-010: habilitação.**
  - O módulo liga quando há store (injeção ou PostgreSQL do acesso), Cuidados (com `TaskService`) e Residentes estão ligados, e `MEDICATION_ENABLED` permite (prévia ligada, produção desligada).
  - Sem banco e sem injeção, fica desligado, como a 015. É por isso que os contratos travados antigos rodam sem a medicação.
  - `modules.medication` só aparece em `/api/access/me` quando ligado (R-002).
- **D-011: o "se necessário" não gera tarefa.** O registro vai direto para `med_administrations` (`task_id` NULL), com o horário informado em `[agora-24h, agora]`. O intervalo é só texto.
- **D-012: a grade é calculada na leitura** a partir das tarefas do mês, dos registros vigentes e do agendamento atual (logic/doses.md §8). Não há tabela de versões de agendamento: um dia sem tarefa gravada no passado é "fora do previsto".

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Papel e via conferidos no servidor antes de ler o corpo (D-007; contratos `test_us1`, `test_us2_fr019`). O arquivo da receita é privado e servido só pelo backend com `no-store` (D-009). Nenhum dado pessoal em URL. Logs técnicos sem nome de medicamento nem observação (FR-026). As fixtures são fictícias. |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Módulo próprio. A Rotina conhece só Protocols pequenos (D-001). Armazenamento pelo `FileStorage` existente, sem SDK novo. A chave lógica do arquivo é do domínio. |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Spec com 31 FRs e fora de escopo explícito (alertas, estoque, cálculo e catálogo ficam de fora). Protótipo aprovado. A ADR-012 é respeitada: sem `institution_id`, vias pela configuração institucional e nenhuma marca nova. |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos travados e vermelhos pelo motivo certo (404 de rota ausente). Unitários, conformidade PostgreSQL, Vitest e E2E em 390 e 1440 px estão na Estratégia de Testes. A passada em celular real é recomendação registrada. |
| V. Integridade, autoria e recuperação | OK | OK | `med_administrations` e `med_changes` só de anexar (trigger). Correção preservando o anterior (contrato `test_us2_fr010`). `requestId` em toda escrita (reenvio sem duplicar, contratos `test_us1` e `test_us2_fr015`). Transação única registro + tarefa + evento. O backup de arquivos continua pendente antes de dados reais (ADR-011). |
| Restrição: ADR-012 / white-label | OK | OK | Nenhuma tabela com instituição. As vias vêm de configuração validada na partida. Nenhum texto institucional novo. O fuso só via `HOUSE_TZ`. |
| Restrição: não antecipar estoque, ERP ou IA | OK | OK | Nenhum estoque. A cópia da dose fica para um estoque futuro sem tela. A view `med_administration_series` não é exposta. |

Sem violação. Complexity Tracking vazio.

## Project Structure

```text
backend/
  app/
    main.py                       # create_app(medication=…) [stub já criado]; lifespan liga o runtime
    care/
      models.py                   # CareEventType + CareEvent.medication_id/prescription_id [feito no plano]
      task_models.py              # TaskKind "medication", NewTask/TaskRecord.medication_id [feito no plano]
      task_store.py               # Protocol + reconcile_doses, doses [assinaturas no plano]
      task_postgres.py            # implementar dose: materialize, reconcile_doses, doses, records
      task_service.py             # TaskSource, DoseHooks, TaskSync.sources, TaskService.doses
      routes.py                   # STATUS + "medication-dose"
    medication/                   # NOVO
      __init__.py                 # MedicationSettings [stub]
      models.py                   # dados puros [stub completo]
      store.py                    # Protocol + exceções [stub completo]
      rules.py                    # validação, vista, etiquetas, validade (puro)
      doses.py                    # ocorrências, desired, grade (puro)
      postgres.py                 # PostgresMedicationStore
      service.py                  # casos de uso
      hooks.py                    # MedicationTaskSource + MedicationDoseHooks
      routes.py                   # /api/medication/*
      runtime.py                  # habilitação, config de vias, montagem
    access/routes.py              # /me modules.medication; INTERNAL_API += /api/medication
    logs/store.py, logs/postgres.py, logs/runtime.py  # include_medication
    db/migrations/0008_medication.sql
  tests/
    contracts/test_017_medicacao_residente.py   # TRAVADO (5)
    contracts/medication_fakes_017.py           # TRAVADO
    test_medication_rules.py, test_medication_doses.py, test_medication_routes.py,
    test_medication_store_conformance.py, test_medication_lists_mirror.py, test_medication_runtime.py
frontend/
  src/features/medication/        # NOVO
    api.ts, types.ts, labels.ts
    MedicationTab.tsx             # aba no perfil (grupos, Hoje, receitas, ⋯)
    MedicationEditorPage.tsx      # novo/editar/trocar (/app/residentes/<id>/medicamentos/…)
    PrescriptionDialog.tsx, PrescriptionViewer.tsx
    PrnDialog.tsx, EndDialog.tsx, HistoryDialog.tsx
    DoseSheet.tsx                 # registro da dose (Rotina e grade)
    GridPage.tsx                  # /app/residentes/<id>/medicamentos/grade
  src/features/residents/ResidentProfilePage.tsx  # 3ª aba "Medicamentos" (?aba=medicamentos)
  src/features/care/routine/      # RoutinePage, RoutineMobile, query.ts (?tipo=), TaskDialog → DoseSheet
  src/features/access/            # AccessApp (rotas, medicationOn), types.ts (modules.medication)
  src/styles/medication.css       # bloco md-
  tests/unit/medication-*.test.tsx
  tests/e2e/access/medication.spec.ts
.github/workflows/ci.yml          # + check-contract-tests --slug 017-medicacao-residente
```

## Complexity Tracking

Nenhuma violação a justificar.

## Estratégia de Testes

Prioridade: unitário (regras puras) → contrato e integração HTTP com fakes → conformidade PostgreSQL → E2E → manual.

### Testes de contrato (travados)

- **Arquivos:**
  - `backend/tests/contracts/test_017_medicacao_residente.py` (5 casos);
  - o fake `backend/tests/contracts/medication_fakes_017.py` (`InMemoryDoseTaskStore`, `InMemoryMedicationStore`), também travado.
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_017_medicacao_residente.py --basetemp=.test-tmp/<novo>`
- **Integridade:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 017-medicacao-residente` (CI: `node scripts/check-contract-tests.cjs --slug 017-medicacao-residente`).
- **Saída vermelha confirmada em 2026-12-12:** os 5 falham em `POST /api/medication/residents/{id}/medications` → `404 {"error":"not-found"}`, porque as rotas ainda não existem. Nenhum falha por importação ou tipo.

| Teste | Origem | Cobre |
| --- | --- | --- |
| `test_us1_fr002_fr008_fr011_fr014_cadastro_e_troca_de_dose` | US1/AC1, AC4, AC7; FR-002, FR-003, FR-008, FR-011, FR-014; Constitution V | resumo, etiquetas, reenvio sem duplicar, 403 do cuidador, troca ligada nos dois sentidos |
| `test_us2_fr015_fr017_fr018_fr024_fr027_dose_na_rotina` | US2/AC1-4; FR-015 a FR-018, FR-024, FR-027 | dose na Rotina, atraso, "Hoje", painel, observação obrigatória no "Não", cópia, reenvio |
| `test_us2_fr019_sc004_via_restrita_e_rotas_da_rotina_recusadas` | US2/AC5; FR-009, FR-019, FR-021; SC-004; Constitution I | via restrita no servidor (reservar, registrar, se necessário), `409 medication-dose` nas rotas da 012 |
| `test_us4_fr013_agendamento_desligado_e_religado_no_meio_do_dia` | US4/AC2-3; FR-013 | desligar cancela pendentes e atrasadas, preserva registradas; religar só as futuras |
| `test_us2_fr010_fr018_fr020_correcao_preserva_e_copia_dos_dados` | US2/AC6; FR-010, FR-018, FR-020, FR-025; SC-002; Constitution V | cópia após edição, correção por autor ou sênior na janela, anterior preservado, só o vigente, histórico |

**Travas de outras features que esta pode quebrar:**

- 010 (`modules` por igualdade, R-002);
- 012 e 013 (forma da linha e do detalhe da Rotina, ordem das checagens; as doses só existem com a medicação ligada);
- 014 (contagens);
- 009 (Logs);
- 004 (login sem `modules`).

Todas rodam sem a medicação injetada, ou seja, desligada (D-010).

### Unitários e integração (escritos pelo executor)

- `test_medication_rules.py`: validação (cada `reason`), resumo, `status`, `group`, `tags` por papel, validade da receita (bordas 0, 7 e 8 dias, vencida).
- `test_medication_doses.py`:
  - `occurrences` e `desired` (início futuro, `ends_on`, `ended_at`, semanal, pausa);
  - grade com troca no meio do mês, agendamento desligado, se necessário com 2 doses, dia não gerado e mês futuro.
- `test_medication_routes.py`:
  - receitas: upload com tipo pelos bytes, 10 MB, `prescription-in-use`, arquivo `404` após excluir;
  - encerrar hoje e no futuro;
  - prn: futuro, mais de 24 h, sem nota;
  - módulo desligado: 404, Rotina e painel sem doses, `/me` sem a chave;
  - arquivamento: cancela doses futuras e `409 resident-archived`;
  - Logs: eventos com filtro por residente e ocultos com o módulo desligado.
- `test_medication_runtime.py`: `MEDICATION_ENABLED` e `MEDICATION_CAREGIVER_ROUTES` inválidos recusam a partida citando só o nome; produção desligada por padrão.
- `test_medication_store_conformance.py`: os mesmos casos no fake travado e no `PostgresMedicationStore` (e no `PostgresTaskStore` para `reconcile_doses`/`doses`); triggers só de anexar; unicidade da dose.
- `test_medication_lists_mirror.py`: `FORMS`/`ROUTES` iguais às chaves de `labels.ts`.
- `test_db_migrate.py`: `0008` aplica sobre `0007`, e os tipos de `CareEventType` batem com o CHECK.

### Vitest

- `medication-tab.test.tsx`: grupos, etiquetas por papel, cuidador sem ações, "Hoje".
- `medication-editor.test.tsx`: horários fixos ou se necessário, chave de agendamento, trocar dose, erros do servidor por campo, `leaveGuard`.
- `medication-dose.test.tsx`: Sim/Não, nota obrigatória, bloqueio por via, correção.
- `routine-type-filter.test.tsx`: filtro "Tipo" e `?tipo=`.

Os testes atuais de perfil, Rotina e painel devem continuar verdes.

### E2E

São 2 jornadas novas em `frontend/tests/e2e/access/medication.spec.ts`, com `at(390, 1440)`, porque a aba, a Rotina no celular e o `DoseSheet` têm outro DOM abaixo de 768 px:

1. A enfermeira sobe a receita, cadastra 2 medicamentos (um "se necessário") e troca a dose. A cuidadora vê a aba sem ações.
2. A cuidadora registra "Sim" e "Não" na Rotina (com o filtro "Tipo"). A enfermeira corrige pela grade.

As capturas vão para `.sdd/specs/017-medicacao-residente/screenshots/e2e/`. A semente E2E (`scripts/dev/seed-access-e2e.py`) precisa truncar as tabelas `med_*`.

Referência de custo: a última suíte `browser` verde no CI dividiu em 2 shards. Medir o acréscimo no Polish.

### Comandos-base

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 017-medicacao-residente
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access
```

Com PostgreSQL: `docker compose -f docker-compose.dev.yml up -d db` e `$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'` (sem isso, a conformidade é **pulada**, e pulado não é aprovado).

## Estado Atual

Status: Em Execução. Fases 1 a 7 e 9 (convergência) concluídas; na Fase 8 falta T051 (tempos com uma pessoa).

| Área | Estado |
| --- | --- |
| Migração `0008` | Aplicada nos bancos locais e na prévia (2026-12-12, com autorização); **produção pendente**. A Fase 9 não tem migração |
| Backend | Completo, com a troca agendada em uso (R-018) |
| Frontend | Completo, com os ajustes da convergência |
| Testes | 977 pytest com PostgreSQL, 699 Vitest, E2E de acesso 96; contratos 5/5 |
| Publicação | A prévia ainda serve `8c2ddd7`, **sem** a Fase 9 |
| Commit | Fase 9 não commitada (branch local `fix/017-convergencia`) |

## Riscos e Decisões

- **R-001 (decisão):** a dose vira uma `care_tasks` (D-002) em vez de uma tabela de doses própria. Assim reusa a reserva, o atraso, a janela, a pausa, o painel e a ordem da Rotina sem duplicar regra. O custo é estender a 012 por Protocols e ganchos, pelo caminho da 013, com extensão do `TaskStore` depois da trava.
- **R-002 (armadilha):** o contrato travado 010 compara `GET /api/access/me` → `modules` por igualdade (`{"care": True}`/`{"care": False}`). A chave `medication` só aparece quando o módulo está ligado. Nos contratos antigos ela não está, porque sem injeção e sem banco a medicação fica desligada (D-010).
- **R-003 (decisão de spec, divergência de texto):** a US1/AC1 da spec escreve "diário às 08:00 e 20:00", e o FR-008 escreve "Todos os dias às 08:00 e 20:00". O contrato fixa o `summary` do FR-008 (`schedule.summarize_schedule`, igual ao da 011). A "linha" com dose e via é montada no front.
- **R-004 (risco aceito):** com o envio da receita em dois passos (D-009), um arquivo pode ficar órfão quando o segundo passo não chega. Esse arquivo não é servido nem listado. A limpeza fica para depois e precisa de autorização para apagar objetos na nuvem.
- **R-005 (decisão):** uma receita ligada a medicamento encerrado não pode ser excluída nem desligada (o encerrado não é editável). Ela fica como documento histórico.
- **R-006 (decisão):** desligar o agendamento e "encerrar hoje" cancelam também as doses **atrasadas** de hoje sem registro (clarificação da spec, FR-012/FR-013). Editar e ligar valem só depois de agora.
- **R-007 (risco):** Resolvido: desempenho da Rotina com cerca de 1.500 linhas por dia. Os ganchos fazem uma consulta por lista; medir no quickstart §3.
- **R-008 (pendência fora da feature):** Resolvido: os contratos da 016 estão vermelhos (feature planejada, sem código) e os da 017 também, até o `sdd-execute`. Um push para `main` com eles vermelhos falha o CI.
- **R-009 (decisão de execução, 2026-12-12):** o `DoseHooks` ficou só com `blocks(medication_ids)`, mais simples que os quatro métodos de logic/doses.md §1.
  - `may_record` é calculado no `TaskService` pelo `nurseOnly` do bloco (gestor ou enfermeiro, ou via do cuidador).
  - A previsão dos dias futuros usa `TaskSource.desired`.
  - O nome do evento sai do bloco.
  - Mesma regra, sem método duplicado.
- **R-010 (decisão de execução):** o `PostgresMedicationStore` tem um `many(ids)` fora do Protocol, porque o fake travado não o tem. Ele faz os blocos da Rotina numa consulta (R-007); com o fake, os ganchos caem em `get` por medicamento.
  - A cadeia de correções não tem coluna de sequência: `administrations_of_task` ordena pelo encadeamento (`_chain`).
- **R-011 (constatação, 2026-12-12):** o arquivo da receita sai com `Cache-Control: no-store`, não `private, no-store` como diz contracts/medication-api.md. O guarda do acesso fixa `no-store` em todas as APIs internas, o que é mais restritivo e cumpre a intenção (Constitution I). Nada a mudar no código.
- **R-012 (decisão de execução):** os diálogos da aba (receita, encerrar, histórico) usam o `ActionDialog` da 011, que já prende o foco e fecha com Esc. Abaixo de 768 px ele aparece como janela central, não como folha de baixo. Conferir com o print 08 no E2E e ajustar só o CSS se divergir.
- **R-013 (decisão de execução, 2026-12-12):** a vista da dose ganhou `resident.room` (o print 12 mostra a acomodação; segue a visibilidade do cadastro) e `permissions.mayRecord`, e a linha da Rotina ganhou `medication.mayRecord`. Sem isso a tela não separa o bloqueio pela via do prazo encerrado. Campos só acrescentados; contracts/medication-api.md atualizado.

- **R-014 (decisão de execução):** a grade ordena as linhas por horário, nome e início, como o protótipo (print 14), e não por nome como dizia logic/doses.md §8. Medicamento com agendamento desativado só aparece se já tem dose registrada no mês (FR-023 × SC-003).
- **R-015 (decisão de execução):** no "se necessário", um horário maior que o de agora conta como ontem, com o aviso "Conta como ontem, …". O protótipo tem só o campo de hora e a janela é de 24 h.
- **R-016 (correção):** o "Hoje" da aba contava só medicamentos não substituídos; numa troca a partir de amanhã, as doses de hoje do antigo sumiam da contagem. Agora vale o agendamento ativo hoje, com teste.
- **R-017 (a confirmar com o usuário):** a grade tem o botão desativado "PDF (entrega 4)", como o protótipo; o texto é de planejamento e pode não convir ao usuário final. A vista da receita não mostra o nome do arquivo do print 09, porque ele não é guardado.
- **R-018 (correção, 2026-12-20):** a situação "substituído" vale desde o momento da troca (o contrato travado exige), mas o medicamento **continua em uso até o último dia**. `rules.in_use_until` diz até quando; a vista leva `inUseUntil`. Nesse intervalo ele registra o "se necessário", pode ser encerrado (não depois da data da nova dose: `after-replacement`) e a tela o mostra junto dos ativos. Editar, trocar e ligar o agendamento continuam `409`. Substitui, só para esse caso, a regra de logic/lifecycle.md §3.
- **R-019 (decisão do usuário, 2026-12-20):** residente arquivado ainda registra e corrige dose já prevista, pela Rotina e pela grade, para não perder o registro de uma dose dada. A aba e o "se necessário" ficam só para consulta (FR-029).
- **R-022 (2026-12-21):** o cadastro a 200% mostrava o botão "Cadastrar medicamento" passando da borda; a barra de salvar do editor da medicação agora quebra a linha (`.md-editor .care-bs`). A receita não se cria mais sem medicamento (só pelo popup do cadastro).
- **R-020 (decisão de execução, 2026-12-20):** a grade usa células de 44 px no toque (abaixo de 768 px ou ponteiro grosso); no PC com mouse o mês continua sem rolagem, como no print 14.
- **R-021 (pedido do usuário, 2026-12-21):** a aba deixa de mostrar os cabeçalhos "Com horário" e "Se necessário" (FR-014 e prints 01 a 04 e 15): os medicamentos em uso ficam numa lista só, os de horário fixo primeiro, com a etiqueta "Se necessário" no item. Continuam os blocos "Receitas" e "Encerrados e substituídos". O grupo `group` do servidor não mudou (contrato); o cabeçalho "Medicamentos em uso (N)" existe só para leitor de tela. No celular (abaixo de 768 px, um DOM por largura via `useMobile`), "Cadastrar medicamento" sai do topo e vira uma bolinha flutuante acima da barra inferior (`.md-fab`, nome acessível pelo `aria-label`); no PC fica o botão. **A aba não tem mais "Adicionar receita"** (nem botão, nem bolinha, nem o link de "Receitas"): a receita nasce no cadastro do medicamento (e na troca de dose), onde o campo "Receita" é a lista das já cadastradas mais o botão "Nova receita", que abre o popup do formulário da receita e deixa a nova já escolhida. "Receitas" na aba serve para ver e editar. Mudanças de estrutura pedidas pelo usuário (2026-12-21), ainda **sem publicação**. Descartado: o formulário da receita embutido no cadastro (protótipo feito e recusado em favor do popup).

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-12 | Fase 1 (Fundação) | Migração 0008, ganchos na Rotina, pacote `app/medication` completo no backend (adiantou T016-T018, T030, T031, T036), contratos 5/5 verdes, 919 testes com PostgreSQL | Front da US1 (T019-T025) e testes T026-T029 |

| 2026-12-12 | Fase 2 (US1) | Aba "Medicamentos" no perfil, editor novo/editar/trocar, receitas em dois passos, encerrar e histórico; testes backend (rules, routes, mirror) e Vitest (tab, editor); 954 pytest com PostgreSQL e 678 Vitest | Conferência visual com os prints (T049); dose na Rotina (Fase 3) |
| 2026-12-12 | Fase 3 (US2) | `DoseSheet`, linha de dose na Rotina (PC e celular), `room`/`mayRecord`; 958 pytest com PostgreSQL, 684 Vitest, build ok | SC-001 e conferência visual (T049/T051) |
| 2026-12-12 | Fases 4 a 7 (US4, US3, US5, US6) | On/off do agendamento, `PrnDialog`, grade do mês, filtro "Tipo" e Logs; 971 pytest, 693 Vitest | E2E e documentação |
| 2026-12-12 | Fase 8 (Polish) | E2E, CI, documentação; correções pelas capturas (R-016); 1.680 doses: Rotina 404 ms, painel 59 ms (servidor local) | SC-001, SC-006 e migração na prévia |
| 2026-12-20 | Fase 9 (Convergência) | Troca agendada em uso (se necessário e encerrar), histórico em português, "Trocar dose" como no print 07, 44 px e 200%, regra do período no prn | T051 e publicar na prévia |

PRÓXIMO: commit e publicação da Fase 9 na prévia (com autorização); cronometrar SC-001 e SC-006 (T051) e rodar `sdd-converge`.

Publicada na prévia em 2026-12-12 (`origin/main` = `8c2ddd7`, CI run `49049221497`, revisão `neonurhome-preview-00032-vt6`), sem o commit `323cb13` da 016, cujos contratos ainda falham. A primeira tentativa (run `49048592414`) falhou no E2E: a data sugerida da receita usava o dia do aparelho (corrigido).

## Arquivos Principais

- `backend/app/medication/`, `frontend/src/features/medication/`, `frontend/src/styles/medication.css`
- `frontend/tests/e2e/access/medication.spec.ts`, `backend/tests/test_medication_*.py`
- `.sdd/specs/017-medicacao-residente/screenshots/e2e/`

## Cuidados para Retomada

- **Bancos locais:** já estão na `0008`. Quem recriar o banco local precisa rodar `python -m app.db.migrate`, senão a app recusa partir.
- **Truncar tabelas:** os testes que truncam `residents` ou `care_tasks` com `CASCADE` já limpam as `med_*`. A semente E2E precisa listá-las explicitamente só se truncar sem `CASCADE` (T049).
- **Módulo desligado:** `TaskService._task` responde `not-found` para uma dose. `routine` e `routine_summary` passam por `_visible`. Qualquer leitura nova de `list_day` no `TaskService` precisa passar por `_visible` também.
- **`main.py`:** a medicação é montada depois de Cuidados e Residentes, e acopla `tasks.sync.sources`/`tasks.doses` só com o módulo ligado.
- **E2E completo:** regrava as capturas de evidência das features 004 a 015; restaure com `git checkout -- .sdd/specs` (os arquivos da 017 não são rastreados ainda e ficam).

## Resultado Final

Convergida em 2026-12-21 (`sdd-converge`, sem achado acionável), com uma validação manual pendente.

**O que foi construído**

- Módulo `backend/app/medication/` sobre a Rotina (a dose prevista é uma `care_tasks`; o registro é `med_administrations`, só de anexar, com a cópia do medicamento do momento) e `frontend/src/features/medication/`. Migração `0008_medication.sql`.
- Aba "Medicamentos" no perfil, receitas opcionais, cadastro, edição, troca de dose, encerramento, agendamento na Rotina ligável, "se necessário" pela aba, dose na Rotina com restrição por via, correção, grade do mês, histórico, Logs, doses no painel 014 e filtro "Tipo" na Rotina.
- 5 contratos travados verdes; 977 pytest com PostgreSQL, 703 Vitest e 96 E2E de acesso verdes; CI verde no commit `9187af1`, que a prévia serve.

**Desvios do plano original (todos registrados acima)**

- R-009/R-010: `DoseHooks` só com `blocks`, e `many(ids)` fora do Protocol, por causa do fake travado.
- R-013 a R-016: campos acrescentados nas vistas (`room`, `mayRecord`), ordem da grade e "Hoje" pelo agendamento ativo.
- R-018 (2026-12-20): o substituído com troca agendada continua em uso até o último dia (`inUseUntil`) e aceita "Encerrar" e o "se necessário"; o contrato continua devolvendo `replaced`/`ended`.
- R-019: residente arquivado ainda registra e corrige dose já prevista (decisão do usuário).
- R-020 e R-022: grade com células de 44 px no toque; a barra de salvar do cadastro quebra a linha a 200%.
- R-021 (2026-12-21, pedidos do usuário, desviam dos prints 01 a 04 e 15 e do FR-014): lista única sem os cabeçalhos "Com horário" e "Se necessário"; uma bolinha flutuante no celular; a aba sem "Adicionar receita", com a receita criada pelo botão "Nova receita" (popup) no cadastro e na troca de dose.

**Pendências**

- T051 (SC-001 e SC-006): cronometrar com uma pessoa, num celular real, o registro de uma dose e o cadastro da receita com 7 medicamentos. O tempo do servidor foi medido; o das pessoas não.
- Checklist de Release, "Telas conferidas com os prints": comparadas lado a lado as capturas 03, 04, 06, 07, 09 e 14 (390 px, e a 14 também em 1440); texto a 200% e foco visível conferidos na grade, na dose, no "se necessário", na receita, no encerrar e no histórico.
- R-004 (arquivo de receita órfão) e R-017 (texto do botão "PDF (entrega 4)") seguem abertos.
- Produção: sem a feature, sem as migrações `0002` a `0008` e com `MEDICATION_ENABLED` desligado; promover exige autorização.

