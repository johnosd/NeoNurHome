# Handoff: 012-rotina-cuidados (planejamento → execução)

## Contexto

- **Repositório:** NeoNurHome, branch `feature/cuidados`.
- **Stack:** FastAPI + Python 3.14 + psycopg 3 assíncrono / React 19 + Vite + Biome / PostgreSQL / Cloud Run.
- **Próximo comando:** `/sdd-execute 012-rotina-cuidados`.
- **Backlog:** "Planejada", 0/46 tasks.
- **Arquivos fora do Git** (nada commitado; commit só com pedido do usuário):
  - novos: `backend/app/care/task_models.py`, `task_store.py`, `routine.py`, `record.py`;
  - alterados: `models.py`, `__init__.py`;
  - os contratos travados.

## O que a feature entrega

- **US1 (P1)** Rotina por data, em ordem de horário. Tarefas **gravadas**, que existem sem ninguém abrir o painel. Atrasado 30 min depois do horário. Dias futuros só como previsão. Rotina é item próprio de menu e da barra inferior e a tela de entrada do **cuidador** (gestor e enfermeiro continuam em Visão geral).
- **US2 (P1)** Iniciar reserva; concluir no formulário da versão presa; fora da faixa salva **com** alerta; horário real e autor.
- **US3 (P1)** Reserva atômica:
  - expira com **15 min** sem atividade;
  - quem reservou libera a própria; enfermeiro e gestor liberam qualquer uma;
  - quem perdeu a reserva não conclui por cima.
- **US4 (P2)** Não realizado:
  - motivo de uma lista fixa; "Outro" exige texto;
  - desfazer pelo autor, enfermeiro ou gestor.

  Registro atrasado até o fim do **dia seguinte**.
- **US5 (P2)** Correção pelo autor, enfermeiro ou gestor, com histórico antes → depois e alerta recalculado.
- **US6 (P2)** As mudanças da associação e o arquivamento do residente mexem **só** nas pendentes futuras.
- **US7 (P3)** Registros na aba Cuidados do residente e eventos `task_*` em Logs.
- **US8 (P2)** Pausa geral da Rotina:
  - só o gestor; motivo obrigatório, data de retorno opcional (volta sozinha à 00:00);
  - durante a pausa não nasce tarefa e as pendentes futuras de hoje ficam Canceladas;
  - ao retomar, nada vira Atrasado.

  A recuperação de dias não gerados cobre **só ontem e hoje**; os anteriores ficam "Rotina não gerada" (módulo religado ou dias sem uso).
- **US9 (P2)** Atividade pontual, que qualquer perfil inclui:
  - agora (já reservada, registro direto) ou mais tarde (até 60 dias);
  - cuidado do catálogo ou "Atividade livre" (título + observação);
  - cancelável antes de registrar por quem incluiu, enfermeiro ou gestor;
  - a pausa e as mudanças de associação não a afetam.
- **Fora:** offline, notificações, PDF.

## Leitura obrigatória, em ordem

1. `spec.md`: 46 FR, 9 SC e as clarificações (todas respondidas; US8 e US9 vieram depois da trava).
2. `plan.md`: as decisões D-001 a D-015 e os riscos R-001 a R-012 (em especial R-010 a R-012), além da Estratégia de Testes.
3. `tasks.md`: 10 fases e 56 tasks. O gate visual (T003) bloqueia toda tela.
4. `logic/tasks.md`: geração por recuperação, reconciliação, ganchos, situação, janela e reserva. **É o coração da feature.**
5. `logic/record.md`: validação de valores por tipo, alertas e Não realizado.
6. `data-model.md`: a `0005` e o CHECK de `care_events` a substituir.
7. `contracts/routine-api.md`: rotas, formatos, ordem das checagens e erros.
8. `quickstart.md`: cenário ponta a ponta e itens da constitution.
9. `.planning/memory/constitution.md`.

## Testes de contrato

- **Travados:**
  - `backend/tests/contracts/test_012_rotina_cuidados.py`: 5 casos (us1 → Phase 3; us2/us3 → Phase 4; us4_us5_us7 → Phase 5; us6 → Phase 6);
  - `backend/tests/contracts/task_fakes_012.py`: fake = especificação do `TaskStore`.
- **Rodar:**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_012_rotina_cuidados.py --basetemp=.test-tmp/<novo>
  ```
- **Integridade:**
  ```powershell
  .\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 012-rotina-cuidados
  ```
- **Vermelho hoje:** os 5 casos dão `404 not-found` em `GET /api/care/routine`.
- **Travas que podem quebrar:**
  - **009:** o menu e a barra com o módulo **desligado** precisam ficar exatamente como hoje (2 links); primeiro `main`.
  - **004:** login sem `modules`.
  - **010/011:** `CareEvent` só ganhou um campo opcional.

## Stubs criados

- `task_models.py`: `NewTask`, `Lock`, `TaskRecord`, `Correction`, `SKIP_REASONS`. Definitivos: o fake travado depende deles.
- `task_store.py`: Protocol `TaskStore` + `TaskNotFound`/`TaskTaken`/`TaskClosed`/`TaskConflict`/`NotHolder`. Definitivos.
- `routine.py`: as assinaturas e as constantes `LATE_AFTER` (30 min) e `LOCK_TTL` (15 min). Os corpos levantam `NotImplementedError` (T006).
- `record.py`: `RecordError`, `parse_values`, `alerts`, `parse_skip`. Os corpos levantam `NotImplementedError` (T005).
- `models.py`: tipos `task_*` (incluindo `task_added`/`task_cancelled`) e `routine_paused`/`routine_resumed` em `CareEventType`; `CareEvent.task_id` e `CareEvent.detail`. Definitivos.
- **Atividade pontual:**
  - `task_models.py` ganhou `NewAdhocTask`, `TaskKind` e os campos com padrão no fim de `TaskRecord` (`kind`, `title`, `added_by_*`, `cancel_reason`);
  - `assignment_id` e `template_id` de `TaskRecord` aceitam `None`;
  - `task_store.py` ganhou `add_adhoc`/`cancel_adhoc`, que o fake travado **não** tem: use a extensão `backend/tests/care_task_fakes.py` (T052).
- `__init__.py`: `CareSettings.tasks`. Definitivo.

## Armadilhas já mapeadas

- **Ganchos (R-003):** todo caminho que muda a geração precisa de `ensure(now)` **antes** de gravar e de `reconcile` **depois**. Esquecer o "antes" faz dias passados nascerem com o estado novo.
- **Relógio:** "agora" sempre do relógio injetado → `local_now` (America/Sao_Paulo). O `FakeClock` avança entre as chamadas, e `date.today()` quebra tudo.
- **Situações calculadas:** `in_progress` e `late` são calculadas, nunca gravadas. A expiração da reserva é `now < seen_at + 15 min`.
- **`care_events_assignment_refs` (0004):** recusa os eventos `task_*` (R-006); a `0005` precisa substituí-lo.
- **Renovar ≠ reservar:** renovar a própria reserva **não** grava evento (o contrato us3 confere a lista de `task_started`). `release` sem reserva ativa: 200 sem evento.
- **Ordem das checagens:** permissão de papel antes de ler o corpo; replay de `requestId` antes da janela; janela antes da validação (contracts/routine-api.md). O contrato us4 espera `window-closed` mesmo com valores válidos.
- **Formato dos valores:** decimais em texto canônico (`"38.2"`, `"120"`), inteiros como número. O contrato compara `record.values == VALUES`.
- **Rascunho:** só em memória (D-011), nunca em `localStorage` ou `sessionStorage`.
- **Menu (009):** o item "Rotina" aparece só com `session.modules.care`. Os contratos 009 rodam sem `modules`.
- **`AssignmentStore` (011):** só lista por residente. O `ensure` itera os residentes ativos (R-004); não mude o Protocol travado.
- **US8 e US9 sem contrato:** vieram depois da trava (R-010, R-012) e não podem quebrar os 5 contratos. O us1 passa de segunda para terça, e o us4 acessa terça antes de quarta: o limite de recuperação (ontem e hoje) não os afeta.
- **`care_events` na `0005`:**
  - `template_id`/`template_name` anuláveis só em `routine_*`;
  - `task_*` sem `assignment_id` na pontual;
  - na Atividade livre, `template_name` = título.

  Os Logs precisam aceitar `template: null` (R-011).
- **Pausa vencida pela data:** não é fechada no banco. Feche-a ao abrir uma nova pausa (data-model).
- **Biome:** nunca rode `biome check --write` na árvore inteira.
- **Vitest:** rode a partir de `J:\NeoNurHome`, com o drive em maiúscula.
- **Fixture no Vitest:** leia com `readFileSync` em tempo de execução, porque o build Docker só copia `frontend/`.
- **E2E:** regrava evidências de 004 e outras features (R-007). O seed precisa esvaziar as tabelas novas e criar o `cuidador2`.

## Pendências do Analyze

| ID | Severidade | Resumo | Recomendação |
| --- | --- | --- | --- |
| A1 | MEDIUM | SC-004 (300 tarefas em até 2 s) não tem task de medição | Em T044/T046, semear 30 residentes × 10 horários na prévia ou localmente e medir `GET /api/care/routine` e a tela; registrar em `evidence.md` |
| A2 | LOW | FR-009 fala em "residentes ativos"; a API mostra, em dias passados, tarefas de residentes hoje arquivados | Manter (o passado registrado importa) e anotar em R- na execução, ou filtrar se o usuário preferir no protótipo |
| A4 | MEDIUM | US8 e US9 não têm teste de contrato (vieram depois da trava) | Cobrir com T050/T054 com PostgreSQL e com E2E; não regravar a trava sem aprovação |
| A3 | LOW | FR-015 cita "salvar" como atividade, mas não há rascunho no servidor | Coberto pela renovação por interação (R-009); confirmar no protótipo |

## Gate de pronto

- 5/5 contratos verdes e a trava 012 íntegra; travas 004, 009, 010 e 011 íntegras.
- Conformidade fake × PostgreSQL com `TEST_DATABASE_URL`, sem pular, incluindo a corrida da reserva.
- Checagens:
  - `ruff check` e `ruff format --check` (`backend scripts/dev`);
  - `npm run typecheck`, `lint` (Biome lint) e `test`;
  - `build`;
  - E2E de acesso inteiro (`E2E_ACCESS_PORT=8791`).
- `quickstart.md` executado.
- Docs no Polish: CLAUDE.md (item 13), README, `evidence.md` e a trava 012 na CI.
- `0005` na prévia só com autorização. A produção fica intocada.
- Celular real (SC-001): **recomendação**, não é gate.
