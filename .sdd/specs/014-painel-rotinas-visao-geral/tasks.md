# Tasks: Painel de rotinas na Visão geral

## Path Conventions

Caminhos reais do repositório (iguais à Structure Decision do `plan.md`):

- Backend: `backend/app/care/` (`summary.py` novo; `task_service.py`, `task_routes.py` editados); testes em `backend/tests/`.
- Frontend: `frontend/src/features/care/panel/` (novo), `frontend/src/features/care/routine/` (`types.ts`, `api.ts`, `RoutinePage.tsx`), `frontend/src/features/access/` (`HomePage.tsx`, `AccessApp.tsx`), CSS em `frontend/src/styles/care-panel.css`; testes em `frontend/tests/unit/` e `frontend/tests/e2e/access/`.
- Contrato travado (pytest): `backend/tests/contracts/test_014_painel_rotinas_visao_geral.py`. **Não editar.** Trava: `.sdd/specs/014-painel-rotinas-visao-geral/contract-tests.lock`.
- Regras e formato: `contracts/summary-api.md`, `logic/summary.md`. Protótipo: `.docs/prototipos/visao-geral-rotinas-v3/index.html`.
- Comandos em PowerShell, na raiz. Vitest sempre de `J:\NeoNurHome` (J maiúsculo). Pytest com `--basetemp=.test-tmp/<nome novo>` a cada rodada. Nunca `biome check --write` nem `biome format` na árvore.

## Phase 1 - Servidor: resumo de rotinas do dia (US1 backend, Priority: P1)

### Goal

A rota `GET /api/care/routine/summary` devolve contagens por situação e por hora, com as regras da Rotina.

### Contrato da fase

Os 4 testes travados devem ficar verdes (já existem; não viram task de escrita):

- `test_us1_fr005_fr006_fr007_fr009_fr012_numeros_e_horas_batem_com_a_rotina`
- `test_us4_fr009_fr024_ontem_e_atrasos_que_ficaram_de_ontem`
- `test_us1_fr008_fr016_atraso_vem_30_minutos_depois_e_em_atendimento_conta_como_aberta`
- `test_us1_fr012_fr019_fr020_perfis_privacidade_erros_e_dia_vazio`

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_014_painel_rotinas_visao_geral.py --basetemp=.test-tmp/<novo-nome> -q
node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral
```

### Implementation

- [x] T001 [US1] Criar `backend/app/care/summary.py` com `summarize(tasks, now)` puro, conforme `logic/summary.md` (usa `task_status` e `local_now`; hora agendada; cancelada fora de `total` e `hours`; eixo 6–22 estendido) → contrato: `…numeros_e_horas_batem_com_a_rotina`
- [x] T002 [US1] Em `backend/app/care/task_service.py`, `routine_summary(actor, raw_day)` ao lado de `routine()`: `residents_store()`, `_ready()`, `sync.ensure(now)`, `list_day`, `nowAt`, `pause` (`_pause_on` ativa), `previousLate` (ontem em `late`), erro `invalid-field`/`day` → contrato: `…ontem_e_atrasos…`, `…perfis_privacidade_erros…`
- [x] T003 [US1] Em `backend/app/care/task_routes.py`, `GET /routine/summary` por `_run` (sem corpo; `day` da query), declarada **antes** de qualquer rota com parâmetro de caminho que a capture → contrato: todos

### Tests

- [x] T004 [P] [US1] `backend/tests/test_care_summary.py`: `summarize` com todas as situações, hora fora de 6–22 (00:30 e 23:30), fuso (hora agendada, não UTC), cancelada fora, dia vazio e soma de `hours` = `counts`.
- [x] T004b [US1] Em `backend/tests/test_care_summary.py` (ou `test_care_task_routes.py`), por HTTP com os fakes não travados: `pause` = `{since}` com a pausa geral ativa em Hoje, `null` depois de retomada e `null` em `day=yesterday` (FR-018 não está nos contratos travados).

### Critério de Conclusão

`pytest …/test_014_painel_rotinas_visao_geral.py` → 4/4 verdes, `check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → "Trava íntegra: 4/5 casos", `pytest backend/tests` verde, `ruff check backend` e `ruff format --check backend` limpos. A rota não grava nada e não muda `TaskStore`.

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T001–T004b: `summary.py` (puro), `TaskService.routine_summary`, rota `GET /api/care/routine/summary`, 6 testes em `test_care_summary.py` (inclui a pausa por HTTP).
Contrato: `pytest backend/tests/contracts/test_014_painel_rotinas_visao_geral.py` → 4/4 verdes (antes: 4 vermelhos por 404); `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5.
Testes executados: `pytest backend/tests` → 721 passed, 84 skipped (os 84 são de PostgreSQL, sem `TEST_DATABASE_URL`: NÃO contam como aprovação); `ruff check backend` e `ruff format --check backend` limpos.
Pendências: nenhuma.

## Phase 2 - Painel na Visão geral e tela enxuta (US1 frontend + US2, Priority: P1)

### Goal

Com Cuidados e residentes ligados, `/app` mostra o painel de hoje (números, veredito, gráfico) e não tem "Localizar residente"; com Cuidados desligado nada muda.

### Contrato da fase

Sem contrato de frontend (justificativa no `plan.md`). Guarda existente que deve continuar verde sem edição: `node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu` e `npm.cmd --prefix frontend test -- tests/contracts/009-tela-inicial-menu.test.tsx`.

### Implementation

- [x] T005 [US1] `frontend/src/features/care/routine/types.ts`: tipo `RoutineSummary` (campos de `contracts/summary-api.md`); `frontend/src/features/care/routine/api.ts`: `routineApi.summary(day)` (`GET /api/care/routine/summary?day=…`).
- [x] T006 [P] [US1] `frontend/src/features/care/panel/panel.ts`: funções puras (`columnHeight`, `nowPosition`, `verdict`, `hourLabel`, `detailText`, `rotinaLink`) conforme `logic/summary.md`; D-001: nenhuma regra de situação.
- [x] T007 [US1] `frontend/src/features/care/panel/useSummary.ts`: carga ao montar e por dia, contador de pedido (resposta atrasada descartada), `handleUnauthenticated`, estados `loading | ready | failed`.
- [x] T008 [US1] `frontend/src/features/care/panel/HoursChart.tsx`: colunas empilhadas (feitas, abertas, em atraso com listras, não realizadas em cinza), escala comum, linha "agora", rótulos de hora alternados; cada coluna é um botão com nome acessível; D-007 (uma parada de Tab, setas/Home/End) pode ser concluída na Phase 5, mas o grupo e os botões nascem aqui.
- [x] T009 [US1] `frontend/src/features/care/panel/RoutinePanel.tsx`: título "Rotinas" + "Hoje · HH:MM", etiqueta de veredito, quatro números (botões, ícone + nome), gráfico, linha "Canceladas ficam fora da conta: N", link "Abrir a Rotina" simples, estados vazio ("Nenhuma rotina agendada.") e de erro com "Tentar novamente"; aviso de pausa (FR-018).
- [x] T010 [US1] `frontend/src/styles/care-panel.css` (bloco `rp-`, `:where()` para evitar especificidade; `lining-nums` nos números; números 2×2 abaixo de 768 px e em coluna ao lado do gráfico de 768 px em diante; alvos de 44 px; cores e listras do protótipo v3).
- [x] T011 [US2] `frontend/src/features/access/HomePage.tsx`: prop `careOn` (padrão `false`); com `careOn && residents` renderizar o painel, remover "Localizar residente" e deixar "Residentes ativos" como texto discreto sob o título (mesmo markup); a falha do painel não afeta a contagem e vice-versa (D-005); `frontend/src/features/access/AccessApp.tsx`: passar `careOn`.

### Tests

- [x] T012 [P] [US1] `frontend/tests/unit/panel.test.ts` (funções puras de T006).
- [x] T013 [US1] `frontend/tests/unit/routine-panel.test.tsx` (carga, números, etiqueta "N em atraso"/"Sem atrasos"/nenhuma, estado vazio, primeira falha com "Tentar novamente", sem nome/foto no DOM); limpar stubs no `afterEach`.
- [x] T014 [US2] `frontend/tests/unit/access-home.test.tsx`: com `careOn` sem "Localizar residente" e com o painel; sem `careOn` igual a hoje; falhas independentes.

### Critério de Conclusão

`npm.cmd --prefix frontend test` verde (inclui o contrato 009 inalterado), `typecheck` e `lint` limpos, `build` ok; abrindo `/app` no preview local com Cuidados ligado vê-se o painel de hoje e não existe "Localizar residente"; com Cuidados desligado a tela é a da 009. O servidor da Phase 1 está verde.

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T005–T014: tipos e `routineApi.summary`; `panel.ts`; `useSummary`; `HoursChart`; `RoutinePanel`; `care-panel.css`; `HomePage` com `careOn` (sem "Localizar residente", D-005) e `AccessApp`. Troquei `div role="group"` por `fieldset`+`legend` (Biome `useSemanticElements`). O tipo do resumo se chama `DaySummary` (já existe um componente `RoutineSummary` na Rotina).
Contrato: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5; o contrato 009 (`--slug 009-tela-inicial-menu`) segue íntegro 3/5 e verde dentro de `npm test`. Fase sem contrato próprio de frontend.
Testes executados: `panel.test.ts` (6), `routine-panel.test.tsx` (16), `access-home.test.tsx` (+6); `typecheck`, `biome lint` limpos; `build` ok. Suíte completa (de `J:\NeoNurHome`): 48 arquivos, 629 testes verdes.
Pendências: Verificação visual nas 3 larguras fica na Phase 7 (T028).

## Phase 3 - Atualização automática (US3, Priority: P2)

### Goal

O painel aberto atualiza sozinho a cada minuto (só visível) e sobrevive a falhas sem esconder números antigos.

### Contrato da fase

Sem contrato de frontend; o lado do servidor está coberto por `…atraso_vem_30_minutos_depois…` (Phase 1).

### Implementation

- [x] T015 [US3] `useSummary.ts`: `setInterval(60_000)` só com `document.visibilityState === 'visible'`; `visibilitychange` para visível carrega na hora e reinicia o ciclo; escondida para o ciclo; limpar intervalos e listeners ao desmontar.
- [x] T016 [US3] Falha com dados já carregados: manter `data`, aviso "Não foi possível atualizar. Última atualização às HH:MM." (`role="status"`), tentar no ciclo seguinte; `RoutinePanel.tsx` mostra o aviso.

### Tests

- [x] T017 [US3] Em `routine-panel.test.tsx`: `vi.useFakeTimers`, avanço de 60 s busca de novo; aba escondida não busca; volta a ficar visível busca na hora; falha depois de carga boa mantém números e avisa; restaurar relógio e `visibilityState` no `afterEach`.

### Critério de Conclusão

Os testes de T017 verdes; no preview, avançar o relógio do servidor (ou esperar o horário de uma tarefa + 30 min) faz o atraso aparecer em até 70 s sem recarregar (SC-006), conferido na passada manual do Polish.

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T015–T017: `useSummary` com `setInterval(60 s)` só com a aba visível, carga ao voltar a ficar visível, descarte de resposta atrasada e falha que mantém os números ("Não foi possível atualizar. Última atualização às HH:MM."). O código nasceu junto do hook na Phase 2; os testes desta fase o provam.
Contrato: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5; o contrato 009 (`--slug 009-tela-inicial-menu`) segue íntegro 3/5 e verde dentro de `npm test`. Fase sem contrato próprio de frontend.
Testes executados: 3 testes em `routine-panel.test.tsx` com `vi.useFakeTimers` e `visibilityState` simulado (restaurados no `afterEach`). Mutação feita: ciclo de 61 s quebra 2 testes, voltou a 60 s.
Pendências: SC-006 (atraso aparece em até 70 s) só se confere no preview real (T028).

## Phase 4 - Ontem e aviso de atrasos de ontem (US4, Priority: P2)

### Goal

Filtro Hoje | Ontem e aviso "N de ontem ainda em atraso".

### Contrato da fase

Já verde na Phase 1: `…ontem_e_atrasos_que_ficaram_de_ontem` (servidor). Esta fase é só a tela.

### Implementation

- [x] T018 [US4] `RoutinePanel.tsx`: filtro Hoje | Ontem (dois botões com `aria-pressed`, Hoje padrão); título "Ontem · encerrado"; sem linha "agora" em Ontem; a escolha se mantém nas atualizações automáticas; trocar o dia limpa seleção e destaque.
- [x] T019 [US4] `RoutinePanel.tsx`: aviso "N de ontem ainda em atraso" ao lado da etiqueta quando `day === 'today'` e `previousLate > 0`; ativar troca para Ontem; não altera os números de Hoje (FR-024).

### Tests

- [x] T020 [US4] Em `routine-panel.test.tsx`: trocar para Ontem pede `day=yesterday`; atualização automática continua em Ontem; aviso aparece só com `previousLate > 0`, troca de dia ao ativar e some em Ontem.

### Critério de Conclusão

Testes de T020 verdes; os números mostrados em Ontem são exatamente os do servidor (sem cálculo no frontend).

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T018–T020: filtro Hoje | Ontem (`aria-pressed`), "Ontem · encerrado", sem linha "agora", aviso "N de ontem ainda em atraso" que troca para Ontem.
Contrato: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5; o contrato 009 (`--slug 009-tela-inicial-menu`) segue íntegro 3/5 e verde dentro de `npm test`. Fase sem contrato próprio de frontend.
Testes executados: 4 testes (Ontem, atualização continua em Ontem, resposta atrasada de Hoje não sobrescreve Ontem, aviso com e sem atrasos de ontem).
Pendências: nenhuma.

## Phase 5 - Destaque por situação e detalhe por hora (US5, Priority: P2)

### Goal

Tocar num número destaca a situação; tocar numa coluna mostra o detalhe da hora; teclado com uma parada de Tab.

### Contrato da fase

Sem contrato.

### Implementation

- [x] T021 [US5] `RoutinePanel.tsx` e `HoursChart.tsx`: o número é botão com `aria-pressed`; ativar destaca a situação no gráfico (as outras esmaecem, sem esconder o texto), ativar de novo limpa.
- [x] T022 [US5] `HoursChart.tsx`: coluna selecionável, linha de detalhe `aria-live="polite"` com `detailText` ("15h: 4 feitas, 3 abertas, 0 em atraso, 0 não realizadas"); rodízio de foco (D-007): `tabIndex=0` só na coluna ativa, setas esquerda/direita, Home, End, Enter/Espaço seleciona; ativar de novo limpa.

### Tests

- [x] T023 [US5] Em `routine-panel.test.tsx`: `aria-pressed` e esmaecimento; linha de detalhe; setas/Home/End; só uma coluna com `tabIndex=0`; trocar o dia limpa a seleção.

### Critério de Conclusão

Testes de T023 verdes; navegação só por teclado confere na passada manual do Polish.

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T021–T023: números como botões com `aria-pressed` que esmaecem as outras situações; coluna selecionável com linha de detalhe `aria-live`; rodízio de foco (uma parada de Tab; setas, Home e End).
Contrato: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5; o contrato 009 (`--slug 009-tela-inicial-menu`) segue íntegro 3/5 e verde dentro de `npm test`. Fase sem contrato próprio de frontend.
Testes executados: 3 testes (destaque, detalhe e troca de dia limpa, rodízio de foco).
Pendências: Navegação só por teclado e leitor de tela: passada manual na T028.

## Phase 6 - Link para a Rotina no dia e no filtro certos (US6, Priority: P2)

### Goal

"Abrir a Rotina" leva à Rotina do dia mostrado, já filtrada por Atrasados quando há atraso.

### Contrato da fase

Sem contrato.

### Implementation

- [x] T024 [US6] `frontend/src/features/care/routine/RoutinePage.tsx`: ao montar, ler `window.location.search`: `data` (só `AAAA-MM-DD` válido, vai para o primeiro `load`) e `mostrar` (só chaves de `SHOW`, vira o estado inicial de `show`); valores inválidos são ignorados (D-008).
- [x] T025 [US6] `RoutinePanel.tsx`: link `/app/rotina?data=<date>` com `&mostrar=late` quando `counts.late > 0` (`rotinaLink` de `panel.ts`), por `AppLink`.

### Tests

- [x] T026 [US6] `frontend/tests/unit/care-routine.test.tsx`: `?data=` válido pede o dia; inválido pede hoje; `?mostrar=late` abre filtrado; chave inválida abre "Todos". `panel.test.ts`: `rotinaLink` com e sem atraso e em Ontem.

### Critério de Conclusão

Testes de T026 verdes; com atraso, clicar no link abre a Rotina com "Atrasados" ativo.

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T024–T026: `routine/query.ts` (`readRoutineQuery`), `RoutinePage` abre no `?data=` e `?mostrar=` válidos e ignora os inválidos; o painel manda o link `/app/rotina?data=…&mostrar=late` (feito em `panel.ts`/`RoutinePanel`).
Contrato: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5; o contrato 009 (`--slug 009-tela-inicial-menu`) segue íntegro 3/5 e verde dentro de `npm test`. Fase sem contrato próprio de frontend.
Testes executados: 3 testes em `care-routine.test.tsx` (válidos, inválidos incluindo 2026-02-31, sem parâmetros) + `rotinaLink` em `panel.test.ts`. `care-routine.test.tsx`: 38 verdes.
Pendências: nenhuma.

## Phase 7 - Polish

### Goal

Evidência de navegador nas três larguras, E2E, documentação e gates.

### Implementation

- [x] T027 E2E: um teste novo no fim de `frontend/tests/e2e/access/care-routine.spec.ts`, `at(390, 1440)`: abre `/app`, confere que a soma dos quatro números = soma das colunas, que não há "Localizar residente", que "Abrir a Rotina" funciona e, no 390, números em 2×2 sem rolagem horizontal; screenshots em `.sdd/specs/014-painel-rotinas-visao-geral/screenshots/e2e/`. Medir e registrar a duração da suíte `test:e2e:access` antes e depois.
- [x] T028 Passada visual em 390, 768 e 1440 px no preview local (Cuidados ligado e desligado), texto a 200%, só teclado, leitor de tela básico no gráfico; prints em `.sdd/specs/014-painel-rotinas-visao-geral/screenshots/`. Se o desenho divergir do protótipo v3 além de ajustes finos, mostrar ao usuário antes de seguir. Medir a altura do cartão (SC-004: cerca de 300 px em 1440 e cerca de 450 px em 390) e, com o preview publicado, fazer a conferência de 5 segundos com 3 pessoas ou com o usuário (SC-001).
- [x] T029 Documentação: item 14 em `CLAUDE.md` (painel, rota, decisão do contrato 009, `rp-`, D-007), linha em `.planning/backlog.md` (status e progresso), `evidence.md` da feature; restaurar com `git checkout -- .sdd/specs/004-acesso-equipe` (e as outras pastas de evidência) o que o E2E sobrescrever.
- [x] T030 Conferir que nenhum arquivo travado mudou e que `.docs/prototipos/visao-geral-rotinas/` e `visao-geral-rotinas-v2/` (descartados) seguem fora do commit, a menos que o usuário decida o contrário.

### Tests

- [x] T031 Rodar todos os gates do plano (pytest, ruff, typecheck, lint, Vitest, build, contratos 009 e 014, E2E access).

### Critério de Conclusão

Todos os itens do Checklist de Release marcados; evidência em `evidence.md`.

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T027 E2E novo (último de `care-routine.spec.ts`, `at(390, 1440)`) e 4 specs antigos ajustados porque esperavam o "Localizar residente" que a feature remove com Cuidados ligado (`residents.spec.ts` ×3, `session.spec.ts`, `shell.spec.ts`: vão pelo menu). T028 passada visual com resposta simulada cheia em 390/768/1440, 320 px a 200% e só teclado (spec temporário, removido; capturas em `screenshots/`); achou e corrigiu 3 problemas (ver `evidence.md`). T029 item 14 no `CLAUDE.md`, `evidence.md`, R-009 a R-011. T030 nenhuma trava alterada; as pastas de protótipo v1/v2 continuam fora de qualquer commit. T031 gates abaixo.
Contrato: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5; 4/4 verdes. Contrato 009: trava íntegra 3/5 e verde.
Testes executados: Backend: `pytest backend/tests` COM PostgreSQL (`TEST_DATABASE_URL`, Docker local) pelo Git Bash → 805 passed, 0 skipped; `ruff check` e `ruff format --check` limpos. (Pelo PowerShell, `test_release_script.py` falha 3 casos por ambiente do `bash`; no Git Bash passa 19/19 e nenhum script foi tocado.) Frontend de `J:\NeoNurHome`: `typecheck` ok, `biome lint` limpo, 48 arquivos / 629 testes verdes, `build` ok. E2E `test:e2e:access` completo: 81 passaram e 8 falharam só por esperarem o "Localizar residente" (corrigidos; os 3 specs afetados reexecutados: 29/29; o novo da 014, 2/2). Duração da suíte E2E completa: 6,7 min (405 s) em 2026-12-11. Evidências sobrescritas pelo E2E foram restauradas com `git checkout -- .sdd`.
Pendências: Passada em celular real (recomendação) e SC-001 (5 s com 3 pessoas) só no preview publicado. R-009 (lado a lado só de 1000 px) aguarda ciência do usuário. Pastas v1/v2 do protótipo: o usuário decide se apaga.

## Checklist de Release

- [x] Phase 1 concluída (servidor, 4 contratos verdes)
- [x] Phase 2 concluída (painel e tela enxuta)
- [x] Phase 3 concluída (atualização automática)
- [x] Phase 4 concluída (Ontem e aviso)
- [x] Phase 5 concluída (destaque e detalhe)
- [x] Phase 6 concluída (link com filtro)
- [x] Phase 7 concluída (E2E, passada visual, documentação)
- [x] Todos os testes de contrato verdes e `check-contract-tests.cjs` íntegro (014: 4/5; 009 e demais sem alteração)
- [x] `pytest backend/tests`, `ruff check`, `ruff format --check`, `typecheck`, `lint` (Biome), `npm test` e `build` limpos
- [x] E2E `test:e2e:access` verde; evidência restaurada onde o E2E sobrescreveu
- [x] Verificação em navegador em 390, 768 e 1440 px, com Cuidados ligado e desligado
- [x] Publicação só no preview e só com autorização; produção sem mudança (sem migração nova)

## Phase 8: Convergence

### Goal

Fechar as lacunas achadas pelo `sdd-converge` de 2026-12-11 (C-01 a C-03). O C-04 (R-009, lado a lado só de 1000 px) não vira task: aguarda ciência do usuário.

### Contrato da fase

Sem contrato novo. Continuam valendo: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` (4/5, íntegra) e `--slug 009-tela-inicial-menu` (3/5, íntegra).

### Implementation

- [x] T032 [US5] Origem: FR-021, SC-008 (C-01, MEDIUM). Em 390 px as colunas do gráfico têm ~18 px de largura (17 colunas), abaixo dos 44 px exigidos. **Decisão do usuário antes de codar**: (a) recomendada: emendar FR-021/SC-008 para isentar as colunas (17 alvos não cabem em 44 px de largura sem rolagem; o detalhe da hora também sai pelo teclado e a soma por situação já está nos quatro números, que têm 44 px); (b) manter a exigência e deixar o detalhe seguir o dedo, isto é, tocar ou arrastar em qualquer ponto do gráfico seleciona a coluna sob o dedo (`HoursChart.tsx`). Registrar a escolha como `R-012` em `plan.md`.
- [x] T033 [US1] Origem: Edge Case "Meia-noite" (C-02, LOW). Em `frontend/src/features/care/panel/RoutinePanel.tsx`, limpar `selected` (e o destaque) quando `data.date` mudar numa atualização automática com o filtro em Hoje.
- [x] T034 [US2] Origem: SC-004 (C-03, LOW). No E2E da 014 (`frontend/tests/e2e/access/care-routine.spec.ts`), medir o cartão `.rp` no estado normal (sem pausa nem aviso de ontem) e exigir no máximo ~330 px em 1440 e ~470 px em 390; anotar as medidas em `evidence.md`.

### Tests

- [x] T035 [US1] Em `frontend/tests/unit/routine-panel.test.tsx`: com `vi.useFakeTimers`, selecionar uma hora, avançar 60 s com resposta de outra `date` e conferir que a seleção some (T033). Se a opção (b) da T032 for a escolhida, testar também a seleção por posição do toque.

### Critério de Conclusão

T032 decidida e aplicada (spec emendada ou gráfico seguindo o dedo), T033 a T035 verdes, `npm.cmd --prefix frontend test` (de `J:\NeoNurHome`), `typecheck`, `lint` e o E2E da 014 verdes, e as duas travas (014 e 009) íntegras. Depois, rodar `sdd-converge` outra vez.

### Registro da Fase

Status: Concluída (2026-12-11)
Feito: T032 decisão do usuário (opção a): colunas isentas dos 44 px, FR-021 e SC-008 emendados e R-012 registrado; o usuário também aceitou o R-009 (1000 px), que entrou no FR-021. T033 `RoutinePanel` limpa seleção e destaque quando a data da atualização muda. T034 o E2E da 014 exige o cartão com no máximo 330 px (1440) e 470 px (390) no estado normal. T035 teste da virada do dia.
Contrato: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` → trava íntegra 4/5; contrato 009 íntegro 3/5. Sem contrato próprio de frontend.
Testes executados: `routine-panel.test.tsx` 17 verdes (de `J:\NeoNurHome`); suíte completa 48 arquivos / 630 testes verdes; `typecheck` e `biome lint` limpos; `build` ok; E2E `test:e2e:access -g 014` 2/2 (390 e 1440). Backend não mudou nesta fase (805 verdes com PostgreSQL na Phase 7). Evidência dos outros recursos restaurada com `git checkout -- .sdd`.
Pendências: SC-001 (5 s com 3 pessoas) e passada em celular real só no preview publicado.
