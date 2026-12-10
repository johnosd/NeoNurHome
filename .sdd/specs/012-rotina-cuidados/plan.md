# Implementation Plan: Rotina — painel por horário e registro dos cuidados do dia

## Summary

Cada horário das associações da 011 vira uma **tarefa gravada** (`care_tasks`), por residente, data e horário local. A Rotina (`/app/rotina`, novo item de menu e da barra inferior, tela de entrada do cuidador) lista as tarefas de uma data em ordem de horário:

- hoje e os dias passados mostram as tarefas reais;
- os dias futuros mostram a previsão, só leitura.

Há filtros, contadores e as ações por tarefa:

- **Iniciar:** reserva atômica que expira com 15 min sem atividade, com renovação e liberação.
- **Concluir:** o formulário da versão presa do modelo, com alerta de faixa.
- **Não realizado:** motivo e observação, com desfazer.
- **Corrigir:** histórico do valor anterior.

O registro pode ser atrasado até o fim do dia seguinte. As mudanças da associação e o arquivamento do residente ajustam só as tarefas pendentes futuras. Os registros aparecem na aba Cuidados do residente e os eventos em Configurações › Logs.

**Abordagem:**

- Um store novo, `TaskStore`, com o Protocol congelado por um fake travado.
- Um serviço `TaskService`/`TaskSync`.
- Regras puras: `routine.py` para geração, situação e janela; `record.py` para valores e alertas, espelhado na tela pela fixture `record_cases_012.json`.
- Geração **por recuperação determinística**, sem agendador (logic/tasks.md, R-003).
- Ganchos na associação (011) e no arquivamento (006).
- Eventos no mesmo `care_events` (`task_*`).

## Technical Context

- **Linguagem/versão:** Python 3.14 (sintaxe nova, ex.: `except A, B:`), TypeScript estrito; React 19, Vite, Biome (CI só `biome lint`).
- **Dependências:** as atuais, **nenhuma nova**. Fuso com `zoneinfo` e `Intl`; números com `Decimal`.
- **Storage:** PostgreSQL (Cloud SQL), pool assíncrono psycopg 3 do acesso. Migração `0005_care_tasks.sql` com as tabelas `care_tasks`, `care_task_days` e `care_task_corrections`, mais `care_events.task_id` e o novo CHECK de referências.
- **Testes:**
  - pytest: contratos travados com fakes; conformidade fake × PostgreSQL com `TEST_DATABASE_URL`, incluindo a reserva simultânea;
  - Vitest (jsdom): espelho `record.ts` com a fixture e as telas;
  - Playwright `test:e2e:access` em 390/768/1440, com texto a 200% e teclado.
- **Plataforma:** contêiner único no Cloud Run, prévia com mínimo de 0 instâncias e **sem agendador**.
- **Fuso:** `America/Sao_Paulo`. "Agora" sempre vem do relógio injetado (`FakeClock` nos testes: 2026-12-07 12:00 UTC = segunda 09:00 local).
- **Performance:** até cerca de 300 tarefas por dia (30 residentes × 10 horários).
  - A lista do dia é uma consulta.
  - A recuperação de dias roda uma vez por dia (N+1 por residente, R-004).
  - Filtros na tela, sem nova ida ao servidor.
  - Meta: SC-004, até 2 s na prévia.
- **Restrições:**
  - CSP estrita, sem origem nova;
  - módulo ligado por `CARE_ENABLED` e dependente de residentes;
  - os contratos 004 e 009 prendem o login (sem `modules`), a ordem do menu com o módulo desligado e o primeiro `main`;
  - só dados fictícios na prévia.
- **Escala:** uma instituição; concorrência real só na reserva (algumas pessoas por plantão).

## Decisões Invariantes

- **D-001 Store próprio.** `TaskStore` (`backend/app/care/task_store.py`) é congelado por `backend/tests/contracts/task_fakes_012.py`. Os stores e fakes de 010 e 011 **não mudam de assinatura**. `CareEvent` só ganha o campo opcional `task_id` e os tipos `task_*`.
- **D-002 Situação gravada × exibida.** A situação gravada é `pending | completed | skipped | cancelled`. As situações `in_progress` (reserva ativa) e `late` (pendente 30 min depois do horário) são **calculadas na leitura** por `routine.task_status`. A expiração da reserva também é calculada (`now < seen_at + 15 min`), sem limpeza em segundo plano.
- **D-003 Uma tarefa por horário.** A chave é única (`assignment_id`, `day`, `time`). Cancelar e reativar reusa a mesma linha.
- **D-004 Geração por recuperação determinística** (logic/tasks.md).
  - `ensure(now)` gera os dias que faltam até hoje com o estado atual.
  - Toda mudança que afeta a geração chama `ensure` **antes** e `reconcile` **depois**.
  - Não há job, agendador nem geração na partida.
  - Os dias futuros são só previsão calculada, nunca gravada.
- **D-005 Reconciliação.** Só mexe em tarefas `pending`/`cancelled` sem reserva ativa e com `scheduled_at > now`. Na atualização de versão, a pendente futura recebe a versão nova. O resto fica intocado (FR-027).
- **D-006 Permissões no servidor**, checadas antes de ler o corpo (padrão D-007 da 011, sem Pydantic nas escritas).
  - Todos os perfis podem: iniciar, concluir e marcar não realizado.
  - Liberar: o dono, enfermeiro ou gestor.
  - Desfazer não realizado e corrigir: o autor, enfermeiro ou gestor.
- **D-007 Janela de registro.** `start`, `complete` e `undo-skip` só até o fim do dia seguinte (horário local). `skip` e `correct` não têm limite. O registro feito depois da tolerância recebe `lateRecord`.
- **D-008 Valores.**
  - `record.py` é a única regra de validação e alerta; `record.ts` a espelha, e os dois rodam a fixture `record_cases_012.json`.
  - Decimais trafegam e são gravados como texto canônico; a comparação usa `Decimal`.
  - Os limites da faixa são inclusivos.
- **D-009 Eventos.** Os eventos `task_*` vão para `care_events`:
  - `request_id` único entre todos os eventos;
  - com residente, associação e tarefa preenchidos;
  - a expiração e a renovação da reserva não geram evento.
- **D-010 Menu e entrada.**
  - Novo item "Rotina" (`/app/rotina`) só com `session.modules.care`; com o módulo desligado, o menu e a barra continuam exatamente como hoje (contrato 009).
  - Cuidador entra na Rotina **só ao chegar do login** sem `retorno`. A tela de entrada marca isso em `sessionStorage`, e o `/app` consome a marca uma vez. Clicar em "Visão geral" depois continua abrindo a Visão geral.
  - A resposta do login não muda (contrato 004).
- **D-011 Rascunho só em memória.** O rascunho que sobra ao clicar fora do popup fica num `Map` em memória da página (por id da tarefa), nunca em `localStorage` ou `sessionStorage`, porque são dados clínicos. Recarregar a página perde o rascunho.
- **D-013 Pausa geral (US8).** Fica num store próprio, `RoutineStateStore` (`backend/app/care/routine_state.py`, não travado), com os períodos de pausa e os dias "Rotina não gerada". O Protocol travado do `TaskStore` não muda.
  - Uma pausa ativa = `ended_at` nulo e (sem `resume_on`, ou hoje < `resume_on`). A volta pela data é **calculada** (00:00 local de `resume_on`), sem job.
  - **Geração:** `desired_tasks` exclui todo horário dentro de algum período pausado, `[started_at, ended_at ou house_instant(resume_on, 00:00))`.
  - **Pausar:** `ensure` antes; depois, `reconcile` de todas as associações vivas, com `desired` vazio após o início.
  - **Retomar:** `ensure` antes; depois, `reconcile` de todas com `after = now`.
  - Só o gestor pausa e retoma. Repetir a ação não grava nada.
  - Os eventos `routine_paused`/`routine_resumed` vão para `care_events`, sem modelo e sem residente (R-011).
- **D-014 Limite da recuperação.** `ensure` gera no máximo **ontem e hoje**, os dias com janela de registro aberta. Os dias anteriores ainda não gerados entram em `RoutineStateStore` como "não gerados", sem tarefas. A Rotina mostra `notGenerated: true` ao consultá-los. Isso evita uma pilha de Atrasados ao religar o módulo ou depois de dias sem uso.
- **D-015 Atividade pontual (US9).** É uma tarefa na mesma tabela `care_tasks`, com `kind = 'adhoc'` e `assignment_id` nulo.
  - **Formulário:** cuidado do catálogo, que fixa a versão atual, ou Atividade livre (`template_id` nulo, `title`). O formulário da Atividade livre é fixo: uma observação opcional `textarea` (`note`), sem alertas. Fica em `record.py` como `FREE_ACTIVITY`.
  - **Fluxo:** o mesmo das agendadas para situação, reserva, janela, conclusão, Não realizado e correção.
  - **"Agora":** nasce no minuto atual, reservada para quem incluiu.
  - **O que não a afeta:** a reconciliação (só olha `assignment_id`) e a pausa geral.
  - **O que a afeta:** o arquivamento cancela as pendentes futuras.
  - **Cancelar:** quem incluiu, enfermeiro ou gestor, só `pending`.
  - **Eventos:** `task_added` e `task_cancelled`.
  - **Store:** `add_adhoc` e `cancel_adhoc` entram no Protocol **depois** da trava (R-012).
- **D-012 Gate visual.** Antes de qualquer task de tela, um protótipo HTML navegável + PNG em 390/768/1440, aprovado pelo usuário. O protótipo mostra:
  - a Rotina com filtros, contadores e a lista em linha com rolagem horizontal (V6/V9);
  - o popup e a tela cheia do celular;
  - a reserva de outra pessoa e o registro concluído com alerta;
  - o Não realizado, a correção e a tarefa cancelada;
  - o menu e a barra inferior com "Rotina";
  - os registros na aba Cuidados.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Permissão por papel e por autor ou dono no servidor, antes do corpo (D-006). `/api/care` em `INTERNAL_API`. Rascunho clínico só em memória (D-011). Contratos `us3` e `us4_us5_us7` (403 de cuidador alheio, 401, 503) |
| II. Modularidade e fronteiras | OK | OK | Store com Protocol + Postgres + serviço sem FastAPI. Regras puras em `routine.py`/`record.py`. Ganchos por injeção (sem import de cuidados dentro de residentes). Nenhum fornecedor novo |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Fora: offline, notificações, avulso, PDF. Mudanças em 006, 009 e 011 limitadas a ganchos, item de menu e registros na aba. Estrutura nova só com protótipo (D-012) |
| IV. Qualidade verificável | OK | OK | 5 contratos travados. Conformidade fake × PostgreSQL, inclusive a corrida da reserva. Fixture espelhada. Vitest. E2E em 3 larguras com 200% e teclado |
| V. Integridade, autoria e recuperação | OK | OK | Eventos e correções só de anexar. `requestId` idempotente. Versão otimista na correção. Horário real e autor no registro. Nada é apagado: cancelar é situação |

Sem violação. Uma complexidade justificada (abaixo).

## Project Structure

```text
backend/
  app/
    care/
      __init__.py            # CareSettings (+ tasks)            [stub feito no planejamento]
      models.py              # CareEvent.task_id, tipos task_*   [feito no planejamento]
      task_models.py         # NOVO: NewTask, Lock, TaskRecord, Correction  [stub]
      task_store.py          # NOVO: Protocol congelado + exceções          [stub]
      task_postgres.py       # NOVO: PostgresTaskStore
      routine.py             # NOVO: occurrences_on, desired_tasks, task_status, window_open  [stub]
      record.py              # NOVO: parse_values, alerts, parse_skip                       [stub]
      task_service.py        # NOVO: TaskSync (ensure/reconcile) + TaskService (casos de uso, visões)
      task_routes.py         # NOVO: /api/care/routine, /api/care/tasks/*, /api/care/residents/{id}/records
      assignment_service.py  # ganchos ensure/reconcile (parâmetro opcional `tasks`)
      runtime.py             # monta TaskStore/TaskService; expõe `tasks`
    residents/service.py     # archive_watchers em set_archived
    db/migrations/0005_care_tasks.sql   # NOVO
    logs/postgres.py         # ramo care: task_id (sem mudança de forma)
    main.py                  # instala task_routes; liga o observador de arquivamento
  tests/
    contracts/test_012_rotina_cuidados.py, task_fakes_012.py   # TRAVADOS
    fixtures/record_cases_012.json                             # NOVO
    test_care_routine.py, test_care_record.py, test_care_task_store_conformance.py,
    test_care_task_routes.py                                    # NOVOS
frontend/
  src/features/
    care/routine/            # NOVO: RoutinePage, TaskDialog, TaskForm, SkipForm, record.ts,
                             #       api.ts, types.ts, messages.ts, drafts.ts
    care/assignments/ResidentCareSection.tsx   # lista de registros (FR-030)
    care/FormPreview.tsx     # reuso dos controles de preenchimento (010)
    access/ menu.ts, AccessApp.tsx, routes.ts, logText.ts, LoginPage (marca de entrada)
  src/styles/care.css        # bloco 012
  tests/unit/ care-record.test.ts, care-routine.test.tsx (NOVOS)
  tests/e2e/access/ care-routine.spec.ts (NOVO)
scripts/dev/seed-access-e2e.py   # esvazia care_tasks*, cria cuidador2
.docs/prototipos/rotina/         # NOVO (gate visual)
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Geração por recuperação com ganchos antes e depois de cada mudança (em vez de um job diário) | Não há agendador e a prévia escala a zero. A recuperação determinística cumpre FR-004/SC-003 sem infraestrutura nova nem custo | Cloud Scheduler + endpoint: infraestrutura e custo novos (precisa de autorização), além de uma janela sem tarefas se o job falhar. Calcular tudo na leitura, sem gravar: contraria a decisão do usuário (tarefas gravadas, R-008 da 011) e perde a identidade da tarefa para reserva e registro |
| Regra de valores espelhada no servidor e na tela | Alerta ao lado do campo enquanto se digita (FR-020), sem ida ao servidor a cada tecla | Pedir validação ao servidor a cada mudança: rede a cada toque no celular. A fixture comum evita divergência (padrão 008/010/011) |

## Estratégia de Testes

Prioridade: unitário (regras puras e fixture) → contrato/integração (API com fakes; conformidade PostgreSQL, inclusive a corrida) → E2E (3 larguras) → manual (celular real, SC-001).

### Contratos travados

Arquivos: `backend/tests/contracts/test_012_rotina_cuidados.py` (5 casos), mais o fake `task_fakes_012.py`.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_012_rotina_cuidados.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 012-rotina-cuidados
```

Saída vermelha confirmada no planejamento (2026-12-09). Os 5 casos falham em `GET /api/care/routine` → `AssertionError: {"error":"not-found"}`, porque a rota não existe:

- `test_us1_..._tarefas_do_dia_sem_ninguem_abrir` → 404 na Rotina.
- `test_us2_..._iniciar_registrar_e_concluir_com_alerta` → 404 na Rotina.
- `test_us3_..._reserva_expira_renova_e_liberacao` → 404 na Rotina.
- `test_us6_..._mudancas_so_nas_pendentes_futuras` → 404 na Rotina.
- `test_us4_us5_us7_..._nao_realizado_atraso_correcao` → 404 na Rotina.

Mapeamento:

| Teste | Cobre |
| --- | --- |
| us1 | US1; FR-003/004/005/008/009/010/011; SC-003 |
| us2 | US2; FR-013/019/020/022/023/031; SC-005 parcial |
| us3 | US3; FR-013 a 018; SC-002 no fake (a corrida real fica na conformidade PostgreSQL) |
| us6 | US6; FR-006/027/028; SC-006 |
| us4_us5_us7 | US4, US5, US7; FR-021/024/025/026/030/032; Constitution I |

**Travas de outras features que esta pode quebrar:**

- **009:** ordem do menu e barra inferior com o módulo desligado (2 links); primeiro `main`.
- **004:** resposta do login sem `modules`.
- **010/011:** `CareEvent` ganha campo opcional; os fakes usam `replace` e seguem válidos.
- **006/008:** `set_archived` ganha observadores.

### Comandos-base

Rodar a partir de `J:\NeoNurHome`, com o drive em maiúscula:

```powershell
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend scripts/dev; .\.venv\Scripts\python.exe -m ruff format --check backend scripts/dev
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; $env:E2E_ACCESS_PORT='8791'; npx.cmd playwright test -c playwright.access.config.ts
```

## Estado Atual

| Área | Estado |
| --- | --- |
| Servidor | Regras, store PostgreSQL (conforme o fake), sincronização, serviço, rotas, ganchos, pausa geral (`routine_state.py`), recuperação limitada a ontem e hoje e atividade pontual prontos |
| Telas | Rotina, popup, incluir atividade, pausa geral e registros no residente prontos (`frontend/src/features/care/routine/`); barra do celular Painel · Rotina · Mais (R-016); conferência com o protótipo nas capturas do E2E (T042) |
| Testes | Contratos 5/5 e 11 travas íntegras; suíte do servidor 773 verdes com PostgreSQL; Vitest 574; E2E de acesso inteiro 147 verdes, 0 falhas; SC-004 medido (300 tarefas: API com mediana de 189 ms, tela em até 313 ms) |
| Fases | 1 a 10 concluídas; todas as 57 tarefas e o Checklist de Release marcados (2026-12-10). Nada commitado |
| Banco | `0005` aplicada nos bancos locais (`neonur_test`/`dev`/`e2e`) e na prévia (`neonurhome_preview`, 2026-12-10, autorizada); produção sem `0002` a `0005` |

## Riscos e Decisões

- **R-001** A partida recusa esquema desatualizado. Com a `0005` no código, a imagem da prévia só sobe depois de aplicá-la no banco da prévia (`infra/db.ps1 -Environment preview -Migrate`, com autorização). Na produção, `0002` a `0005` antes de qualquer promoção.
- **R-002** Resolvido: Fuso e "agora": sempre o relógio injetado convertido para `America/Sao_Paulo`. `date.today()`, `datetime.now()` ou UTC direto quebram os contratos (o `FakeClock` avança entre as chamadas).
- **R-003** Resolvido: Geração por recuperação (D-004): se um caminho de mudança esquecer o `ensure` **antes**, os dias ainda não gerados nascem com o estado novo. Isso dá horários errados no passado. Cobrir com testes de serviço: mudar a associação com um dia em aberto e conferir que esse dia nasce com o estado antigo.
- **R-004** Resolvido: `ensure` faz N+1 consultas (residentes × associações), porque o `AssignmentStore` (Protocol travado na 011) só lista por residente. Aceito: roda uma vez por dia, para dezenas de residentes. Se crescer, uma consulta própria no `PostgresTaskStore`, sem mudar o Protocol da 011.
- **R-005** Os ganchos rodam depois de a mudança da associação ou do residente estar gravada, sem transação comum. Uma falha no meio deixa pendentes futuras desatualizadas até a próxima mudança. Mitigação: log de erro no servidor e reconciliação idempotente. A próxima mudança ou `ensure` não conserta sozinha as pendentes de hoje. Registrar se acontecer.
- **R-006** Resolvido: O CHECK `care_events_assignment_refs` da 0004 recusaria os eventos `task_*`, que têm residente e associação. A 0005 **substitui** essa restrição (data-model.md). Esquecer isso só aparece na conformidade com PostgreSQL.
- **R-007** Resolvido: O E2E do acesso regrava `.sdd/specs/004-acesso-equipe/e2e-results.json` e capturas de outras features: restaurar com `git checkout`. O seed do E2E precisa esvaziar `care_tasks`, `care_task_days` e `care_task_corrections`, e criar o segundo cuidador.
- **R-008** Resolvido: A coluna "Período" do wireframe V9 mostra a recorrência (`task.recurrence`). A API devolve `period` = resumo da associação (`schedule.summary`); a confirmação é no protótipo.
- **R-010** Resolvido: (2026-12-09, pedido do usuário) Pausa geral da Rotina e limite de recuperação a ontem e hoje (D-013, D-014; spec US8, FR-035 a FR-040). Os contratos travados não mudam: o us1 avança só até o dia seguinte, e o us4 acessa terça antes de quarta. O `RoutineStateStore` tem uma implementação em memória **no app**, usada só quando não há banco nem injeção (testes com fakes). Na nuvem o módulo de cuidados sempre tem PostgreSQL. Cobrir a versão PostgreSQL com teste de conformidade.
- **R-011** Resolvido: Os eventos `routine_paused`/`routine_resumed` não têm modelo. A `0005` precisa tornar `care_events.template_id`/`template_name` anuláveis **só** para `routine_*` (CHECK). O ramo `care` dos Logs e o `logText.ts` precisam aceitar `template: null` e mostrar o motivo. Conferir com o contrato 009 e os testes de Logs da 010/011.
- **R-012** Resolvido: (2026-12-09, pedido do usuário) Atividade pontual (US9, FR-041 a FR-046) incluída depois de travar os contratos. Nenhum contrato a cobre. A cobertura vem de testes de serviço, rotas, conformidade e E2E (Phase 8).
  - O fake travado não tem `add_adhoc`/`cancel_adhoc`; a conformidade usa a extensão não travada `backend/tests/care_task_fakes.py` (subclasse do fake).
  - `TaskRecord.kind/title/added_by_*/cancel_reason` têm padrão no fim, para o fake travado seguir válido.
  - Na `0005`, a chave única `(assignment_id, day, time)` admite várias pontuais (`assignment_id` nulo).
  - O CHECK de `care_events` aceita `task_*` sem `assignment_id` e sem modelo (Atividade livre).
- **R-013** Resolvido: (2026-12-09) o protótipo `.docs/prototipos/rotina/` foi aprovado pelo usuário (T003):
  - "Rotina" logo depois de "Visão geral" no menu lateral;
  - barra inferior com Painel, Rotina, Residentes e Mais (4 colunas);
  - colunas Horário, Residente, Cuidado, Período (recorrência da associação), Situação e Ação, com rolagem horizontal até 1199 px como no V9;
  - popup no PC e tela cheia no celular;
  - "Incluir atividade" para todos e "Pausar a Rotina" só para o gestor.

  Resolve R-008 e o A3 do Analyze.
- **R-014** Resolvido: (2026-12-09, emenda aprovada pelo usuário; trava regravada) Os contratos travados `us1` e `us4_us5_us7` avançam o relógio 21–22 h e continuam usando o mesmo cliente logado. A sessão da 004 expira com 30 min de inatividade (`idle_minutes`) e 12 h no máximo, então a resposta é `401 unauthenticated`. Erro do planejamento: o contrato contradiz uma regra já travada da 004. Proposta: emenda mínima, com novo `login(...)` depois de cada avanço longo do relógio, sem mudar nenhuma asserção. Uma cópia temporária assim deu 5/5. Aguarda aprovação do usuário (5b).
- **R-009** Resolvido: A renovação da reserva pela tela (D-011, logic/tasks.md) depende de interação. Quem preenche devagar, sem tocar na tela por mais de 15 min, perde a reserva. A conclusão ainda vale se ninguém a pegou (FR-018).
- **R-016** (2026-12-09, Phase 10) A barra do celular com 4 itens (protótipo aprovado da 012: Painel · Rotina · Residentes · Mais) não cabe numa linha com texto a 200% em 390 px, o que fere o critério da 009 (`shell.spec.ts`, "texto a 200%"). Conflito com critério de aceite: aguarda decisão do usuário. Resolvido: em 2026-12-10 o usuário escolheu a opção A. Com o módulo de cuidados ligado, a barra é Painel · Rotina · Mais, e "Residentes" vira o primeiro bloco de "Módulos" na folha "Mais", que fica marcada nas telas de residentes (`MobileNav.tsx`). Com o módulo desligado, a barra continua a da 009. `shell.spec.ts` confere "Rotina" na barra; o teste novo é `tests/unit/mobile-nav-routine.test.tsx`.
- **R-017** Resolvido: (2026-12-10, T057) "Incluir atividade": se a janela fechasse antes da resposta, a resposta chegava depois e abria o registro sozinha, por cima da tela. Agora a atividade continua incluída, mas só aparece o aviso (`RoutineDialogs.tsx`, marcador `gone`, que volta a `false` na montagem por causa do StrictMode). O E2E de acessibilidade espera o foco entrar na janela antes do Esc, porque o `useEffect` só move o foco depois da pintura.
- **R-018** (2026-12-10, pedido do usuário, depois da convergência) A reserva passa a valer só com o popup aberto: o X, o Esc, clicar fora, "Voltar à rotina" e sair da página liberam na hora. Substitui o FR-017 e a US2/AC5 (o X e o Esc mantinham a reserva, como no wireframe V9). Registro em `.planning/backlog.md`, Melhorias Ad-hoc.
- **R-015** Resolvido: (2026-12-09, Phase 7) `contracts/routine-api.md` pedia `permissions.canPause`, mas o contrato us1, travado antes da US8, compara `permissions` por igualdade (`{canRelease, canAssign}`). O contrato vale mais que a prosa: `canPause` foi para o nível de cima da resposta do `GET /api/care/routine`, e o `routine-api.md` foi corrigido. A tela (Phase 9) lê `canPause` dali.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-09 | Phase 1 | T001 deltas, T002 protótipo e capturas, T003 aprovado, T004 `0005`, T005–T008 regras puras e testes | Phase 2 |
| 2026-12-09 | Phase 2 (parcial) | Store PostgreSQL, sincronização, serviço, rotas, ganchos; contratos 3/5 | Bloqueio 5b (R-014): sessão expira nos contratos us1/us4 |
| 2026-12-09 | Phase 2 | R-014 aprovado (novo login nos contratos, trava regravada); T013 conformidade com corrida; T014 sincronização; 5/5 contratos | Phase 3 (US1: testes de leitura) |
| 2026-12-09 | Phase 3 (US1) | T015/T016 conferidos sem mudança de código; T017 `test_care_task_routes.py` (5 casos de leitura); contrato us1 verde, trava íntegra | Phase 4 (US2 + US3: testes de ações) |
| 2026-12-09 | Phase 4 (US2 + US3) | T018–T021 conferidos sem mudança de código (Logs sem mudança de forma); T022 mais 5 casos de ação; contratos us1–us3 verdes; suíte 751 | Phase 5 (US4/US5/US7) |
| 2026-12-09 | Phase 5 (US4 + US5 + US7) | T023–T026 conferidos sem mudança de código; T027 mais 3 casos (não realizado, janela, correção, registros paginados, 404); contrato us4 verde, trava íntegra; suíte 757 | Phase 6 (US6) |
| 2026-12-09 | Phase 6 (US6) | T028/T029 conferidos sem mudança de código (ganchos em todos os caminhos; cancelada sem ação); T030 mais 2 casos de sincronização; contrato us6 verde; travas 009–012 íntegras; suíte 759 | Phase 7 (pausa geral) |
| 2026-12-09 | Phase 7 (US8) | T047–T050: `routine_state.py` (memória + PostgreSQL), `ensure` só ontem/hoje com dias não gerados, rotas de pausar/retomar, Logs com `template: null`; `canPause` no nível de cima (R-015); 7 testes novos; suíte 766 | Phase 8 (US9) |
| 2026-12-09 | Phase 8 (US9) | T051 já pronto; T052 `open_adhoc` + extensão do fake; T053 opções/incluir/cancelar e cancelamento no arquivamento (`after_archive` recebe quem arquivou); T054 7 casos; suíte 773 | Phase 9 (telas) |
| 2026-12-09 | Phase 9 (telas) | T031–T040, T055, T056: pasta `care/routine/` (espelho `record.ts`, página, popup, diálogos, registros), menu/barra/entrada do cuidador, `logText`, CSS `rt-`; `pause.active` na visão; Vitest 569 | Phase 10 (E2E com capturas para conferir o protótipo) |
| 2026-12-09 | Phase 10 (parcial) | T041–T044: seed, `care-routine.spec.ts` 15/15, CI/docs, smoke; E2E de outras features ajustados à entrada do cuidador e à conta nova; menu baixo da 009 cabe de novo | Decisão: barra do celular com 4 itens a 200% (conflito com a 009); T045 com autorização |
| 2026-12-10 | Phase 10 (T045) | `0005_care_tasks` aplicada em `neonurhome_preview` com autorização (`infra/db.ps1 -Environment preview -Migrate`) | Decisão da barra do celular a 200% (R-016) |
| 2026-12-10 | Phase 10 (T046, T057) | Barra do celular na opção A (R-016); "Incluir atividade" fechada antes da resposta só avisa (R-017); 3 corridas de E2E corrigidas; E2E de acesso inteiro 147/0; SC-004 medido; feature Implementada | Commits (pedido do usuário) e `sdd-converge` |

PRÓXIMO: `sdd-converge 012-rotina-cuidados`. Depois, com pedido do usuário: commits, push para `main` (a prévia já tem a `0005`) e conferência no celular real (SC-001, recomendada).

## Arquivos Principais

- `backend/app/care/task_postgres.py`, `task_service.py`, `task_routes.py`, `routine.py`, `record.py`, `routine_state.py`
- `backend/app/logs/postgres.py`, `backend/app/logs/service.py` (ramo `care` com `template: null` e motivo)
- `backend/app/care/assignment_service.py` (ganchos), `backend/app/residents/service.py` (`archive_watchers`), `backend/app/main.py`
- `frontend/src/features/care/routine/` (página, popup, diálogos, registros, espelho), `frontend/src/features/access/` (menu, `MobileNav.tsx` com a barra da R-016, entrada, `logText`), `frontend/src/styles/care.css` (bloco 012)
- `frontend/tests/e2e/access/care-routine.spec.ts`, `support.ts` (`signInCaregiver`), `frontend/tests/unit/care-routine.test.tsx`, `mobile-nav-routine.test.tsx`
- `backend/tests/test_care_task_store_conformance.py`, `test_care_task_sync.py`, `test_care_task_routes.py`, `test_care_routine_pause.py`, `test_care_adhoc.py`, `backend/tests/care_task_fakes.py`

## Cuidados para Retomada

- Com a `0005` no código, todo banco local usado pelo servidor ou pelos testes precisa de `python -m app.db.migrate` (já aplicada em `neonur_test`/`dev`/`e2e` em 2026-12-09).
- Capturas do protótipo: o script recarrega a página a cada tela (`about:blank` antes), porque trocar só o `#hash` não reinicia o estado.
- Trava de contrato: o verificador recusa sobrescrever uma trava existente. Numa emenda **aprovada**, apague `contract-tests.lock` e grave de novo (`node scripts/check-contract-tests.cjs --slug … --write --paths …`).
- Testes com o relógio avançado em horas precisam de um novo `login(...)`: a sessão da 004 expira com 30 min sem uso (R-014).
- Tarefas com o mesmo horário desempatam pelo `id` (aleatório), não pelo nome: compare sem ordem nesses casos, ou o teste fica intermitente.
- E2E com cuidador: sem `retorno` na URL, o login leva à Rotina (D-010). Use `signInCaregiver` ou espere `/app/rotina`, nunca `/app`, que só passa por acaso, antes do redirecionamento. Antes do Esc numa janela, espere o foco entrar nela: o `useEffect` move o foco depois da pintura.
- `test_release_script.py` precisa de `Git\usr\bin` no PATH; sem ele, 3 casos falham com `no-service`, porque o `gcloud` falso não acha o `bash`. É do ambiente, não regressão.

## Resultado Final

Convergida em 2026-12-10. Os 5 contratos estão verdes. As travas 004, 006, 009, 010, 011 e 012 estão íntegras. As 57 tarefas e o Checklist de Release estão marcados.

**O que foi construído:**

- **Servidor (`backend/app/care/`):**
  - regras puras `routine.py` e `record.py`;
  - `task_store.py` e `task_postgres.py`;
  - `task_service.py`, com `TaskSync` (recuperação determinística, sem job) e `TaskService`;
  - `task_routes.py`;
  - `routine_state.py`: pausa geral e dias "Rotina não gerada", em PostgreSQL ou na memória do app quando não há banco nem injeção.
- **Ganchos:** em `AssignmentService` e em `ResidentsService.archive_watchers`.
- **Logs:** eventos `task_*` e `routine_*`.
- **Migração:** `0005_care_tasks` aplicada na prévia em 2026-12-10, com autorização.
- **Telas (`frontend/src/features/care/routine/`):**
  - Rotina com data, filtros e contadores;
  - popup no PC e tela cheia no celular, com reserva, renovação e rascunho só em memória;
  - Não realizado, correção, pausa geral e atividade pontual;
  - registros na aba Cuidados do residente.
- **Menu e entrada:** item "Rotina" só com o módulo ligado; o cuidador entra na Rotina uma vez depois do login.
- **Testes:**
  - pytest: 773 com PostgreSQL;
  - Vitest: 574;
  - E2E de acesso: 147 verdes, 0 falhas.

**Desvios em relação ao plano original:**

- **Contratos (R-014):** emenda aprovada nos contratos `us1`/`us4_us5_us7`, com um novo login depois de avanços longos do relógio. A trava foi regravada.
- **Pausa geral e limite da recuperação (US8, R-010):** pedidas depois da trava, sem contrato. A cobertura vem de `test_care_routine_pause.py`.
- **Atividade pontual (US9, R-012):** pedida depois da trava, sem contrato.
  - `open_adhoc` entrou no Protocol depois da trava.
  - O fake estendido fica em `backend/tests/care_task_fakes.py`.
- **`canPause` (R-015):** fica no nível de cima da resposta, e não em `permissions`.
- **`pause.active`:** a visão ganhou esse campo para a tela escolher entre Pausar e Retomar.
- **`start`/`release`:** não leem o corpo.
- **Barra do celular (R-016, decisão A do usuário):** Painel · Rotina · Mais, com "Residentes" na folha "Mais". O protótipo aprovado mostrava 4 itens.
- **"Incluir atividade" (R-017):** quando a janela é fechada antes da resposta, a tela só avisa.
- **E2E de outras features:** passaram a usar `signInCaregiver`, porque o cuidador agora entra pela Rotina. A contagem de contas em `manage.spec.ts` mudou com a segunda cuidadora fictícia.
- **Menu lateral em telas baixas:** ajustado em `access.css` para caber com o item novo.

**O que continua aberto (não bloqueia a convergência):**

- **SC-004 na prévia:** medido só localmente (API com mediana de 189 ms, tela em até 313 ms). Medir na prévia depois do push autorizado.
- **SC-001:** teste no celular real recomendado.
- **R-001:** a produção ainda não tem `0002` a `0005`. Aplicar antes de qualquer promoção, com autorização.
- **R-005:** os ganchos rodam sem transação comum com a mudança. É um risco residual aceito.
