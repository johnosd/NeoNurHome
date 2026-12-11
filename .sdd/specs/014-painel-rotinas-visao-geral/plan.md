# Implementation Plan: Painel de rotinas na Visão geral

## Summary

A Visão geral (`/app`) ganha, **só com Cuidados e residentes ligados**, o painel "Rotinas" do protótipo
aprovado `.docs/prototipos/visao-geral-rotinas-v3/`: quatro números (Feitas, Abertas, Em atraso, Não
realizadas), etiqueta de veredito, um único gráfico de colunas por hora, filtro Hoje | Ontem, atualização a
cada minuto e, em P2, o aviso de atrasos de ontem e o link para a Rotina já filtrada. O "Localizar
residente" sai da tela quando o painel aparece; com Cuidados desligado a tela fica como a 009.

Abordagem técnica:

- **Servidor** calcula tudo (regra única de situação da Rotina). Um módulo puro novo `care/summary.py` agrega
  as tarefas de um dia por situação e por hora; `TaskService.routine_summary` o chama e a rota nova
  `GET /api/care/routine/summary?day=today|yesterday` o expõe. Reusa `list_day`, `TaskSync.ensure` e
  `task_status`: **sem migração, sem tabela, sem método novo nos stores**.
- **Frontend** desenha o que o servidor manda: componente `RoutinePanel` (pasta nova `features/care/panel/`),
  hook `useSummary` com o ciclo de 60 s, `HomePage` com a prop `careOn`.
- Em P2, `RoutinePage` passa a ler `?data=` e `?mostrar=` da URL.

## Technical Context

- **Linguagem/stack:** Python 3.14 + FastAPI (backend, `backend/app/care/`); React + TypeScript + Vite
  (`frontend/src/features/`); CSS simples em `frontend/src/styles/`. Descoberto em `CLAUDE.md` e no código.
- **Dependências novas:** nenhuma.
- **Storage:** nenhum dado novo. Lê `care_tasks` pela interface existente `TaskStore.list_day(day)`
  (memória e PostgreSQL já implementam). Migrações permanecem em `0006`.
- **Testes:** pytest (`backend/tests`), Vitest (`frontend/tests/unit`), Playwright (`frontend/tests/e2e/access`).
  Contratos travados da 014: pytest, 4 casos.
- **Plataforma:** a mesma imagem única; nenhuma variável de ambiente nova. O painel depende de
  `session.modules.care` (010) e do módulo de residentes ligado.
- **Performance:** cada aba aberta faz 1 requisição por minuto (só visível); cada requisição faz `ensure` +
  2 consultas `list_day` (hoje e ontem). Volume da casa: poucos usuários e dezenas de tarefas por dia.
- **Constraints:** contrato travado da 009 exige "Localizar residente" e "Residentes ativos" na Visão geral
  com Cuidados desligado; `frontend/tests/unit/access-home.test.tsx` renderiza `HomePage` sem `careOn`
  (= desligado). `useMobile` não é usado no painel (layout só por CSS).
- **ADRs consultadas:** ADR-001 (aplicação única), ADR-010 (acesso próprio). Nenhuma exige emenda.
- **NEEDS CLARIFICATION:** nenhum.

## Decisões Invariantes

- **D-001:** o servidor é a única fonte das situações e das horas. O frontend NUNCA recalcula situação,
  nem usa o relógio do navegador para atraso ou para o dia.
- **D-002:** uma rota nova, somente leitura: `GET /api/care/routine/summary?day=today|yesterday`. Formato em
  `contracts/summary-api.md`. Sem corpo, sem escrita, sem migração, sem alterar o `TaskStore`.
- **D-003:** com Cuidados desligado (ou residentes desligado) a Visão geral é byte a byte a da 009; as
  mudanças só valem sob `careOn && residents`. O contrato 009 não é editado.
- **D-004:** hora do gráfico = hora **agendada** (`scheduled_at`) no fuso da casa. Canceladas ficam fora de
  `total` e de `hours`. O eixo (6–22, estendido) é calculado no servidor.
- **D-005:** o painel falha sozinho: erro do painel não esconde título, "Cadastrar residente" nem
  "Residentes ativos"; erro da contagem de residentes não esconde o painel.
- **D-006:** atualização por polling de 60 s, só com a aba visível, mais uma carga ao voltar a ficar visível.
  Sem WebSocket, sem armazenamento no navegador.
- **D-007:** o gráfico é **um** grupo com **uma parada de Tab** (tabindex em rodízio); setas esquerda/direita,
  Home e End movem; Enter ou Espaço seleciona a hora. Evita 17–19 paradas de teclado.
- **D-008 (P2):** a Rotina lê `?data=AAAA-MM-DD` e `?mostrar=<chave de SHOW>` ao abrir; inválido é ignorado.
- **D-009:** números de situação usam os mesmos nomes da Rotina: Feitas = Concluídos, Abertas = Pendentes +
  Em atendimento, Em atraso = Atrasados, Não realizadas = Não realizados.
- **D-010:** os algarismos dos números grandes usam `font-variant-numeric: lining-nums` (a fonte de títulos
  tem algarismos "antigos" que descem da linha, como se viu no protótipo).

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Rota sob a sessão do acesso (401 sem login, `no-store`); só contagens, sem nome, id, cuidado nem observação (FR-019, contrato `test_us1_fr012_fr019_fr020…`); autoridade no servidor (D-001). |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Agregação em módulo puro `summary.py`, serviço e rota separados como o restante de `care/`; nenhum fornecedor novo. |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Spec 014 com clarificações datadas; protótipo v3 aprovado; conflito com o contrato 009 resolvido por D-003 e registrado (R-001); nada fora do escopo (sem detalhe por cuidado, sem 7 dias). |
| IV. Qualidade verificável e evidência honesta | OK | OK | 4 contratos travados (validados em verde com implementação descartável, revertida); unitários; E2E em 390 e 1440; verificação visual nos 3 larguras no Polish. |
| V. Integridade, autoria e recuperação | N/A | N/A | Leitura derivada: nada é gravado, não há reenvio nem histórico novo. Os dados de origem (tarefas, só de anexar) já cumprem o princípio na 012/013. |

## Project Structure

Estrutura real do repositório (descoberta no passo 2). Arquivos desta feature marcados com `+` (novo),
`~` (editado), `=` (travado, não editar).

```text
backend/
  app/care/
    summary.py                 + agregação pura (counts, total, hours)
    task_service.py            ~ `routine_summary` (ao lado de `routine`)
    task_routes.py             ~ `GET /routine/summary`
    routine.py                   (reuso: task_status, não muda)
  tests/
    test_care_summary.py       + unitários de `summarize`
    contracts/
      test_014_painel_rotinas_visao_geral.py   = 4 contratos (pytest)
frontend/
  src/
    features/
      access/HomePage.tsx            ~ prop `careOn`, layout, sem "Localizar residente" com o painel
      access/AccessApp.tsx           ~ passa `careOn` a `HomePage`
      care/routine/types.ts          ~ tipo `RoutineSummary`
      care/routine/api.ts            ~ `routineApi.summary(day)`
      care/routine/RoutinePage.tsx   ~ (P2) lê `?data=` e `?mostrar=`
      care/panel/
        RoutinePanel.tsx             + cartão: título, veredito, filtro, números, gráfico, rodapé
        HoursChart.tsx               + colunas, linha "agora", rodízio de foco
        useSummary.ts                + carga, ciclo de 60 s, visibilidade, falha com dados antigos
        panel.ts                     + funções puras (alturas, posição de "agora", textos, link)
    styles/care-panel.css            + bloco `rp-` (usar `:where()`)
  tests/
    unit/panel.test.ts               + funções puras
    unit/routine-panel.test.tsx      + componente (fetch simulado, relógio simulado)
    unit/access-home.test.tsx        ~ casos com Cuidados ligado e desligado
    unit/care-routine.test.tsx       ~ (P2) filtro e dia pela URL
    e2e/access/care-routine.spec.ts  ~ um teste novo no fim, `at(390, 1440)`
.sdd/specs/014-painel-rotinas-visao-geral/
  spec.md plan.md tasks.md handoff.md quickstart.md contract-tests.lock
  contracts/summary-api.md  logic/summary.md
```

Não há `data-model.md` (nenhuma entidade gravada) nem `research.md` (sem incerteza técnica).

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Nenhuma | — | — |

## Estratégia de Testes

Prioridade: unitário → contrato → E2E → manual.

**Contratos travados (pytest, 4 de 5 casos)** em `backend/tests/contracts/test_014_painel_rotinas_visao_geral.py`
(trava `contract-tests.lock`, `runner: pytest`). Foram escritos contra a interface HTTP e **provados verdes**
com uma implementação descartável (revertida; o repositório da aplicação não tem nenhuma linha da 014).

| Teste | Origem |
| --- | --- |
| `test_us1_fr005_fr006_fr007_fr009_fr012_numeros_e_horas_batem_com_a_rotina` | US1; FR-005, 006, 007, 009, 012 |
| `test_us4_fr009_fr024_ontem_e_atrasos_que_ficaram_de_ontem` | US4; FR-009, 024 |
| `test_us1_fr008_fr016_atraso_vem_30_minutos_depois_e_em_atendimento_conta_como_aberta` | US1/US3; FR-008, 016 |
| `test_us1_fr012_fr019_fr020_perfis_privacidade_erros_e_dia_vazio` | Constitution I; FR-012, 019, 020 |

Comando e saída vermelha atual (antes da implementação), 1 linha por teste, todas
`AssertionError: {"error":"not-found"}` / `assert 404 == 200` na primeira chamada de
`/api/care/routine/summary` (o cenário de preparação já roda inteiro):

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_014_painel_rotinas_visao_geral.py --basetemp=.test-tmp/<novo-nome> -q
node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral
```

**Sem contrato de frontend (justificativa):** a trava aceita um runner por feature (pytest). As regras de
frontend (US2, painel, gráfico) ficam em Vitest **não travado**; o contrato 009 (travado) já protege a Visão
geral com Cuidados desligado (SC-007). Roda junto: `node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu`.

**Unitários adicionais (executor escreve):**

- `backend/tests/test_care_summary.py`: `summarize` com tarefas de todas as situações, hora fora de 6–22,
  tarefa às 00:30 e às 23:30, horário de verão fictício via `zoneinfo`, cancelada fora, dia vazio, soma das
  horas = totais.
- `frontend/tests/unit/panel.test.ts`: alturas relativas, posição de "agora", veredito, texto de detalhe,
  link da Rotina (com e sem atraso, ontem).
- `frontend/tests/unit/routine-panel.test.tsx` (fetch simulado, `vi.useFakeTimers`, limpar tudo no `afterEach`
  porque Vitest roda com `isolate: false`): carga, números e etiqueta, filtro Ontem, aviso de ontem, destaque
  por número (`aria-pressed`), coluna selecionada e linha de detalhe, rodízio de foco por setas, ciclo de 60 s,
  parar com a aba escondida, falha com dados antigos e primeira falha com "Tentar novamente", resposta atrasada
  descartada, sem nome nem foto no DOM.
- `frontend/tests/unit/access-home.test.tsx`: com `careOn` sem "Localizar residente" e com o painel; sem `careOn`
  como hoje; contagem de residentes falhando não derruba o painel e vice-versa.
- (P2) `frontend/tests/unit/care-routine.test.tsx`: `?data=` e `?mostrar=` válidos e inválidos.

**E2E (um teste novo, no fim de `care-routine.spec.ts`)**, `at(390, 1440)`: reaproveita login, seed e as tarefas
que o arquivo já cria; confere o painel em `/app` (soma dos números = soma das colunas, sem "Localizar
residente", link "Abrir a Rotina") e, no 390, os números em 2×2 sem rolagem horizontal. Variantes: 390 e 1440
porque o layout muda de fato (2×2 + gráfico abaixo × números ao lado do gráfico); 768 não tem DOM próprio, só
é conferido na passada manual do Polish. Screenshots em `.sdd/specs/014-painel-rotinas-visao-geral/screenshots/e2e/`.
Duração atual da suíte E2E: **medir antes** (`npm.cmd run test:e2e:access`) e registrar no Registro da Fase final.

**Comandos-base (PowerShell, na raiz, com `J:` maiúsculo para o Vitest):**

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo-nome>
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint            # Biome (NUNCA `biome check --write`/`format` na árvore)
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access      # restaurar .sdd/specs/004-.../e2e-results.json com git checkout
```

## Estado Atual

| Área | Estado |
| --- | --- |
| Servidor (rota, serviço, `summary.py`) | Pronto; 4 contratos verdes; 805 testes do backend com PostgreSQL |
| Painel na Visão geral | Pronto (US1–US6); 629 testes do frontend; E2E e passada visual em 390/768/1440 |
| Documentação | `CLAUDE.md` item 14, `evidence.md`, plano e tarefas atualizados |
| Publicação | Não publicado (só local; preview e produção aguardam autorização) |

## Riscos e Decisões

- **R-001 (decisão):** o contrato travado da 009 exige "Localizar residente" e "Residentes ativos" na Visão
  geral com Cuidados desligado. Decisão: painel e remoção só com `careOn`; contrato intacto (D-003). O texto
  "Residentes ativos" continua com o mesmo markup (`<strong>n</strong> <span>Residentes ativos</span>`).
  Se um dia o usuário quiser remover o "Localizar residente" também com Cuidados desligado, é uma emenda
  do contrato 009 (decisão e autorização próprias). Resolvido: contrato 009 intacto e verde (convergência 2026-12-11).
- **R-002:** carga do polling. 1 pedido por minuto por aba visível, cada um com `ensure` + 2 `list_day`. Para
  a casa (poucos usuários) é desprezível; se o Cloud SQL `db-f1-micro` mostrar pressão, subir o ciclo ou
  pôr cache curto no servidor (não agora).
- **R-003:** a regra de Atrasado depende do relógio do servidor; o painel aberto só muda a cada ciclo
  (SC-006: até 70 s). A linha "agora" usa `nowAt` do servidor (não o relógio do navegador). Resolvido: confirmado em `useSummary.ts` e `panel.ts` (a linha "agora" vem do `nowAt` do servidor).
- **R-004:** o aviso de ontem (FR-024) e o quarto número foram mostrados ao usuário nas capturas do protótipo
  v3 depois da escolha do desenho; a confirmação foi o "siga" de 2026-12-11. Mudança de estrutura além disso
  exige novo protótipo (`.planning/memory/estrutura-visual-aprovacao.md`). Resolvido: o desenho entregue segue o protótipo v3; as emendas R-009 e R-012 foram aceitas pelo usuário.
- **R-005:** acessibilidade do gráfico com 17–19 colunas: D-007 (uma parada de Tab); cada coluna com nome
  acessível `"15h: 4 feitas, 3 abertas, 0 em atraso, 0 não realizadas"`; a cor nunca é o único sinal (listras
  no atraso, ícones nos números). Resolvido: implementado em `HoursChart.tsx` e testado (rodízio de foco).
- **R-006:** `AccessApp.go` escolhe a tela só pelo caminho; `?data=`/`?mostrar=` ficam na URL e a
  `RoutinePage` os lê ao montar (como `?aba=` do perfil). O link sai da Visão geral para `/app/rotina`, que
  monta do zero, então não há caso de a URL mudar com a Rotina já aberta. Resolvido: `routine/query.ts` e testes em `care-routine.test.tsx`.
- **R-007:** Vitest com `isolate: false`: o hook usa `setInterval` e `visibilitychange`; todo teste que usa
  timers falsos ou define `document.visibilityState` restaura no `afterEach`. Resolvido: `routine-panel.test.tsx` restaura relógio e `visibilityState`; suíte completa verde.
- **R-008:** produção continua sem Cuidados; a feature só entra no preview até a promoção autorizada (sem
  migração nova, então não aumenta a lista de migrações pendentes em produção).

- **R-009 (decisão da execução, 2026-12-11):** a spec (FR-021) pedia os números à esquerda do gráfico "a partir de 768 px". Em 768 px o gráfico ficava com ~160 px e "Não realizadas" quebrava no meio da palavra. Decisão: lado a lado só de **1000 px** em diante; de 768 a 999 px os números ficam em 4 colunas acima do gráfico; abaixo de 768 px, 2×2. O espírito do FR-021 (números e gráfico legíveis sem rolagem lateral) se mantém; a spec não foi reescrita. Resolvido: o usuário aceitou em 2026-12-11 e o FR-021 foi emendado.
- **R-010 (resolvido na execução):** `grid-auto-columns: 1fr` tem mínimo `auto` e os rótulos de hora alargavam o gráfico com texto a 200%; usar `minmax(0, 1fr)`. Os números usam `auto-fit` com `minmax(min(100%, 8rem), 1fr)`.
- **R-011:** regras do painel que disputam com seletores globais da Visão geral (`.home-stats`, títulos `h2`) não podem usar `:where()`; as demais continuam em `:where()`. Resolvido: aplicado em `care-panel.css`.

- **R-012 (decisão do usuário, 2026-12-11, convergência C-01):** as colunas do gráfico ficam isentas dos 44 px de largura (FR-021/SC-008 emendados): são 17 alvos em ~330 px, e o desenho é o do protótipo v3 aprovado. Compensação: o mesmo detalhe sai pelo teclado (setas, Home, End, Enter) e os totais por situação estão nos quatro números (44 px). Alternativa rejeitada: seguir o dedo pelo gráfico.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-11 | Phase 1 (US1 servidor) | Rota de resumo pronta; contratos 4/4; 721 passed, 84 skipped (PostgreSQL) | Nenhuma |
| 2026-12-11 | Phases 2–6 (US1 tela, US2–US6) | Painel completo no frontend; 629 testes do frontend verdes, typecheck/lint/build ok. Componentes feitos de uma vez; testes por fase | Falta E2E, passada visual e docs (Phase 7) |
| 2026-12-11 | Phase 7 (Polish) | E2E novo + 4 specs antigos ajustados; passada visual achou 3 problemas (200%/320 px, especificidade, 768 px) e foram corrigidos; gates verdes; E2E completo 6,7 min | Convergência (sdd-converge) e ciência do usuário sobre R-009 |
| 2026-12-11 | Phase 8 (Convergence) | C-01 a C-03: colunas isentas dos 44 px (R-012) e R-009 aceito, ambos na spec; seleção limpa na virada do dia; E2E trava a altura do cartão; 630 testes do frontend verdes | Nova rodada de `sdd-converge` |

PRÓXIMO: `sdd-converge` desta feature (segunda rodada). Publicar no preview só com autorização do usuário (sem migração).

## Arquivos Principais

- Servidor: `backend/app/care/summary.py`, `task_service.py`, `task_routes.py`; `backend/tests/test_care_summary.py`; contrato travado `backend/tests/contracts/test_014_painel_rotinas_visao_geral.py`
- Painel: `frontend/src/features/care/panel/*`, `frontend/src/styles/care-panel.css`
- Integração: `features/access/{HomePage,AccessApp}.tsx`, `features/care/routine/{types,api,query,RoutinePage}.ts*`
- Testes: `tests/unit/{panel.test.ts,routine-panel.test.tsx,access-home.test.tsx,care-routine.test.tsx}` e `tests/e2e/access/{care-routine,residents,session,shell}.spec.ts`

## Cuidados para Retomada
- Vitest só roda de `J:\NeoNurHome` (J maiúsculo): de `j:\` os 48 arquivos falham sem rodar teste.
- `fieldset` + `legend.visually-hidden` no lugar de `div role="group"` por causa do Biome; o CSS `rp-` zera moldura e padding do `fieldset`.
- O tipo do resumo é `DaySummary` (não `RoutineSummary`, que já é um componente da Rotina).

## Resultado Final

**Construído (convergido em 2026-12-11, duas rodadas):**

- Servidor: `care/summary.py` (agregação pura), `TaskService.routine_summary` e `GET /api/care/routine/summary?day=today|yesterday` (somente leitura, qualquer perfil, só contagens, `no-store`). Sem migração, sem tabela, sem mudança no `TaskStore`.
- Visão geral com Cuidados e residentes ligados: painel "Rotinas" (quatro números, veredito, um gráfico por hora com linha "agora", Hoje | Ontem, aviso "N de ontem ainda em atraso", atualização a cada 60 s só com a aba visível, falha que mantém os números antigos, aviso de pausa) e sem "Localizar residente". Com Cuidados desligado a tela é a da 009 e o contrato 009 passa sem edição.
- Rotina abre no dia e no filtro pedidos pela URL (`?data=`, `?mostrar=`; inválido é ignorado).
- Testes: 4 contratos pytest travados, 6 unitários do servidor, 630 testes do frontend, E2E em 390 e 1440 (inclui altura do cartão, SC-004).

**Desvios em relação ao plano e à spec:**

- R-009: lado a lado só a partir de 1000 px (a spec dizia 768); aceito pelo usuário e levado ao FR-021.
- R-012: colunas do gráfico isentas dos 44 px de largura; decisão do usuário, levada ao FR-021 e ao SC-008.
- Tipo do resumo chama-se `DaySummary` (`RoutineSummary` já era um componente); `fieldset` + `legend` no lugar de `div role="group"` (Biome).
- Oito E2E antigos (residents, session, shell) esperavam o "Localizar residente" e passaram a usar o menu.
- A seleção da hora é limpa na virada do dia (C-02).

**Em aberto, fora desta feature:** SC-001 (5 s com 3 pessoas) e a passada em celular real só no preview publicado; carga do polling (R-002) e produção sem Cuidados (R-008) seguem como itens de acompanhamento. Nada publicado; produção continua sem 006–014 e sem as migrações 0002–0006.
