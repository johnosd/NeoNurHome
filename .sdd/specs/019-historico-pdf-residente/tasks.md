# Tasks: 019 — Relatório do residente

## Path Conventions

Servidor `backend/app/`, testes `backend/tests/`; tela `frontend/src/features/`, testes
`frontend/tests/`. Contratos travados em `backend/tests/contracts/`.

`<contratos>` = `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_019_relatorio_residente.py --basetemp=.test-tmp/<novo>`

## Phase 1 - Setup

### Goal

Fonte do PDF e conferência das dependências.

### Implementation

- [X] T001 Conferir `uv pip sync` com `backend/requirements-dev.lock` (fpdf2 e pypdf já travados no planejamento)
- [X] T002 Adicionar DejaVu Sans Regular, Bold e Oblique (distribuição oficial, dejavu-fonts) e a licença em `backend/app/reports/fonts/`

### Tests

- [X] T003 Rodar `<contratos>` e conferir 5 vermelhos e a trava íntegra

### Critério de Conclusão

Dependências instaladas, fontes com licença no repositório.

### Registro da Fase

Status: concluída (2026-12-29).
Feito: branch `feature/019-relatorio` a partir de `origin/main`; DejaVu Sans Regular, Bold e Oblique 2.37 e a licença em `backend/app/reports/fonts/`, com `▲▼…` e acentos conferidos nos três; dependências sincronizadas.
Contrato: os 5 seguem vermelhos como esperado (rotas não existem), trava íntegra.
Testes executados: `uv pip sync --require-hashes`; `pytest backend/tests/contracts/test_019_relatorio_residente.py` (5 falhas); `check-contract-tests.ps1` (íntegra).
Pendências: nenhuma.

## Phase 2 - Foundational: módulo, período e rotas

### Goal

O módulo liga e desliga, recusa o cuidador e o período inválido, e busca residentes.

### Contrato da fase

`test_us1_us5_fr001_fr004_fr006_acesso_periodo_e_modulo` (`<contratos> -k us1`).

### Implementation

- [X] T004 `backend/app/reports/runtime.py`: `REPORTS_ENABLED`; só liga com `ReportStore` + `ReportReader` (injetados ou pool), residentes e ao menos um de cuidados/medicação/materiais (modelo: `supplies/runtime.py`) → contrato us1
- [X] T005 `backend/app/reports/routes.py` (contracts/api.md), `backend/app/main.py` e `backend/app/access/routes.py` (`INTERNAL_API`, `modules.reports` só ligado) → contrato us1
- [X] T006 `backend/app/reports/service.py`: papel, período e plantão (logic/report.md §3), busca por nome/prontuário, `options`, documento vazio → contrato us1

### Tests

- [X] T007 `backend/tests/test_reports_runtime.py`: env inválida, produção desligada, sem módulos; limites do período e plantão que vira a meia-noite

### Critério de Conclusão

`<contratos> -k us1` 1/1 e trava íntegra.

### Registro da Fase

Status: concluída (2026-12-29).
Feito: `reports/{runtime,routes,service,period}.py`; `modules.reports` e `/api/reports` em `INTERNAL_API`; busca, opções (rota nova `GET /api/reports/options`, já em contracts/api.md) e período por datas ou plantão.
Contrato: `<contratos> -k us1` 1/1 verde; trava íntegra.
Testes executados: `test_reports_runtime.py`; suíte do backend 990 passaram, 119 pulados (sem PostgreSQL), 1 falha esperada (PDF, Phase 4); ruff limpo.
Pendências: nenhuma.

## Phase 3 - US1 e US3: o documento (P1)

### Goal

Documento completo e fiel, em blocos.

### Contrato da fase

`<contratos> -k us3` (3 testes: grade/destaques, doses/materiais, medições).

### Implementation

- [X] T008 [US3] `backend/app/reports/builder.py`: período em trechos, autores, legenda (logic/report.md §3–§6)
- [X] T009 [US3] builder: Cuidados (grade, registros descritivos, correções) → contrato us3 grade
- [X] T010 [US3] builder: Medições (resumo, tabela, PA, fora da faixa, avaliações) → contrato us3 medições
- [X] T011 [US3] builder: Medicamentos (vigentes, grade, exceções, fora da Rotina) → contrato us3 doses
- [X] T012 [US3] builder: Materiais, sem preço → contrato us3 doses
- [X] T013 [US3] builder: Destaques e cartões → contratos us3
- [X] T014 [US1] `service.py`: juntar a fonte (logic/report.md §2), com um único `now`

### Tests

- [X] T015 `backend/tests/test_reports_builder.py`: trechos de 16, iniciais repetidas, RNG e pausa, pontual e cancelada, troca de dose no meio, `inUseUntil`, dose variável, fora da Rotina, intercorrência, avaliação (e oculta), arquivado, módulo único

### Critério de Conclusão

`<contratos> -k "us1 or us3"` 4/4 e trava íntegra.

### Registro da Fase

Status: concluída (2026-12-29).
Feito: `reports/builder.py` (todos os blocos, autores, destaques) e a junção da fonte em `service.py`.
Contrato: `<contratos> -k "us1 or us3"` 4/4 verdes; trava íntegra.
Testes executados: `test_reports_builder.py` (com o espelho dos rótulos das telas) e `test_reports_service.py`; um erro de ordenação dos medicamentos vigentes foi achado e corrigido.
Pendências: nenhuma.

## Phase 4 - US2, US4, US5: PDF, evento, Logs e PostgreSQL (P1/P2)

### Goal

PDF igual à prévia, com rastro e persistência real.

### Contrato da fase

`<contratos>` (os 5; o novo é `test_us2_us4_…pdf_igual_a_previa_e_um_evento`).

### Implementation

- [X] T016 [US2] `backend/app/reports/pdf.py` (logic/pdf.md) → contrato us2
- [X] T017 [US2] `backend/app/public_site.py`: `report.logo` opcional de topo; `content/belotti.preview.json`; runtime lê os bytes do build (data-model.md)
- [X] T018 [US2] rota do PDF: nome do arquivo, `no-store`, `to_thread`, evento depois do PDF, `requestId` → contrato us2
- [X] T019 [US4] blocos escolhidos e recusa sem bloco de conteúdo → contrato us2
- [X] T020 [US5] `backend/app/db/migrations/0011_reports.sql` e `backend/app/reports/postgres.py` (`ReportStore`, `ReportReader`; reusar o mapeamento de `care/variable_postgres.py` e `task_postgres.py`)
- [X] T021 [US5] `backend/app/logs/{store,postgres,service,routes,runtime}.py`: origem `reports` (data-model.md)

### Tests

- [X] T022 `backend/tests/test_reports_pdf.py`: 93 dias, nome de 80 caracteres, 12 variáveis, 10 medicamentos × 4 horários, com e sem logo, sem documento vazio quebrado
- [X] T023 `backend/tests/test_reports_store_conformance.py` (fake e PostgreSQL com `TEST_DATABASE_URL`) e `test_reports_logs.py` (inclusive `test_db_migrate`)

### Critério de Conclusão

`<contratos>` 5/5, trava íntegra, conformidade PostgreSQL rodada de verdade (skip não conta).

### Registro da Fase

Status: concluída (2026-12-29).
Feito: `reports/pdf.py`; `report.logo` no conteúdo (topo) e lido do build; evento depois do PDF e idempotente; migração `0011_reports.sql`; `reports/postgres.py`; origem `reports` em Logs (prefixo `g-`, rank 4).
Contrato: `<contratos>` 5/5 verdes; trava íntegra.
Testes executados: Backend inteiro com `TEST_DATABASE_URL`: 1116 passaram, 0 pulados. Novos: `test_reports_pdf.py`, `test_reports_logs.py`, `test_reports_postgres.py` (fluxo completo no PostgreSQL, no lugar do teste de conformidade isolado; o fake é coberto pelos contratos). PDF fictício conferido visualmente.
Pendências: nenhuma.

## Phase 5 - Telas: aba, página e Logs

### Goal

Ver e baixar o relatório pelo perfil e pelo menu, como no protótipo (prints 01 a 12, 16, 18).

### Implementation

- [X] T024 `frontend/src/features/reports/{types,api}.ts` e `ReportDocument.tsx` (desenha blocos/unidades/células; grades rolam dentro do bloco), `frontend/src/styles/reports.css` (prefixo próprio, conferir que não colide)
- [X] T025 `ReportPanel.tsx`: atalhos (o cliente calcula as datas a partir de `options.today`), plantão, blocos, erro mantendo o período anterior, baixar (blob), "Gerando…", erro com "Tentar de novo", sem duplo clique, sessão expirada vai ao login
- [X] T026 `ResidentProfilePage.tsx`: 5ª aba "Relatório" (`?aba=relatorio`), só gestor/enfermeiro com `modules.reports`; sem bolinha "+" nela
- [X] T027 `ReportsPage.tsx` (`/app/relatorios`, `?residente=`), `access/menu.ts` ("Relatórios" no lugar de "Histórico" só com o módulo; cuidador indisponível), `AccessApp.tsx`, `AppShell`/`MobileNav`/`types.ts`
- [X] T028 `access/logText.ts` e `LogsPage.tsx`: "Gerou o relatório em PDF", período e blocos, filtro "Relatórios"

### Tests

- [X] T029 `frontend/tests/unit/reports.test.tsx` e `menu`/`logText`: atalhos nas viradas de mês, aba e menu por perfil e módulo, estados de gerar/erro, cuidador na rota

### Critério de Conclusão

`typecheck`, `lint`, `test` e `build` verdes; telas conferidas contra os prints em 390 e 1440.

### Registro da Fase

Status: concluída (2026-12-29).
Feito: `features/reports/` (painel, prévia, página), aba no perfil, menu "Relatórios", Logs com filtro; `period.ts` para os atalhos.
Contrato: sem contrato de tela; trava íntegra.
Testes executados: typecheck, lint, build; Vitest 812 (novo `reports.test.tsx`); E2E de acesso completo 111/111, com `reports.spec.ts` (390 e 1440). `shell.spec.ts` atualizado: "Histórico" vira "Relatórios" com o módulo ligado.
Pendências: nenhuma.

## Phase 6 - Polish

### Goal

E2E, desempenho, documentação e CI.

### Implementation

- [X] T030 `frontend/tests/e2e/access/reports.spec.ts` (plan.md) e `scripts/dev/seed-access-e2e.py` (truncar `report_events`); capturas em `screenshots/e2e/`; restaurar evidências de outras features
- [X] T031 Medir SC-002/SC-003 com PostgreSQL local e carga fictícia típica; abrir o PDF, imprimir-pré-visualizar em preto e branco (SC-008) e conferir com o print 13
- [X] T032 `.github/workflows/ci.yml` (trava 019), `CLAUDE.md` (item 20 e lista de travas), `README.md`
- [X] T033 quickstart.md completo; pedir autorização antes de aplicar a `0011` na prévia

### Tests

- [X] T034 Suíte completa de plan.md e imagem (`docker build` + `scripts/smoke-image.py`): a fonte e o fpdf2 funcionam dentro do contêiner

### Critério de Conclusão

Tudo verde, desempenho registrado, documentação coerente.

### Registro da Fase

Status: concluída (2026-12-29).
Feito: E2E `reports.spec.ts`, semente, CI com a trava 019, `CLAUDE.md`, `README.md`, desempenho e imagem.
Contrato: 19 travas íntegras; 019 5/5.
Testes executados: pytest com PostgreSQL 1116/1116; Vitest 812/812; E2E acesso 111/111, landing 54/54, produção sintética 21/21. SC-002/SC-003 (PostgreSQL local, 8 cuidados + 8 doses + 5 materiais por dia): 31 dias prévia 0,29 s e PDF 1,8 s; 93 dias PDF 4,5 s. Imagem: smoke passou (porta 18882) e o PDF foi gerado dentro do contêiner.
Pendências: 0011 na prévia (autorização); cronometragem SC-001 em celular real; aprovação do cliente antes da produção.

## Checklist de Release

- [X] Phase 1 — Setup
- [X] Phase 2 — Módulo, período e rotas
- [X] Phase 3 — Documento
- [X] Phase 4 — PDF, evento, Logs, PostgreSQL
- [X] Phase 5 — Telas
- [X] Phase 6 — Polish
- [x] 5/5 contratos da 019 verdes e `check-contract-tests.ps1` íntegro
- [x] Contratos das features anteriores verdes (SC-009)
- [x] `0011` na prévia com autorização, antes do push para `main`
- [ ] Aprovação do cliente do modelo do PDF antes da produção

## Phase 7: Convergence

Achados do `sdd-converge` de 2026-12-29. CRITICAL e HIGH primeiro. Os contratos travados seguem intocados.

- [X] T035 (CRITICAL, US2/AC6, FR-025, SC-008) `pdf.py`: nenhum texto pode derrubar a geração. Reproduzido: observação de ~1.400 caracteres em `measures` (o `textarea` aceita 2.000) e nota de ~700 em grade de 16 dias lançam `ValueError: row ... too high`. Dividir a linha pela altura real da coluna (o corte fixo `LONG_CELL = 2500` não serve) ou levar a nota para baixo da grade (o protótipo aprovado só mostra `*` na célula), sem cortar texto nem perder a nota exigida pelo FR-017. Teste com os máximos: `textarea` de 2.000, vários no mesmo atendimento, correção com valor anterior longo, 16 dias e 12 variáveis.
- [X] T036 (HIGH, FR-028, SC-007) `reports/service.py`, `postgres.py`: `requestId` repetido só pode devolver PDF sem novo evento quando autor, residente, período, plantão e blocos forem os mesmos; caso contrário, recusar. Hoje o reuso entrega o PDF de outro residente sem rastro nos Logs. Se a `UNIQUE` mudar, a `0011` já está aplicada na prévia: migração nova, com autorização.
- [X] T037 (HIGH, FR-011, US3/AC10) `builder.care_records`: só omitir campo ou observação que o documento mostra em outro bloco incluído. Com Medições desmarcadas, mostrar os valores e a observação; intercorrência sempre nos registros descritivos.
- [X] T038 (MEDIUM, FR-009, US3/AC5) `builder.measures`: faixa e unidade do resumo vêm da última medição que as tem (avaliação de enfermagem não tem faixa).
- [X] T039 (MEDIUM, FR-008, FR-010) `reports/service._routine` e `builder`: no plantão, marcar RNG e o destaque dos dias da janela sem Rotina gerada.
- [X] T040 (MEDIUM, Edge "muitas variáveis") `builder.measures`: dividir a tabela em faixas de colunas, repetindo Dia e Hora, para os títulos não quebrarem no meio das palavras.
- [X] T041 (LOW, Edge "grade em período longo") `builder.grid`: dia da semana no cabeçalho, como no protótipo aprovado.

### Critério de Conclusão

Testes novos para T035 a T041 verdes, contratos 019 5/5 com a trava íntegra, suíte completa verde e PDF conferido visualmente com os textos máximos.

### Registro da Fase

- Status: concluída (2026-12-29).
- Feito: PDF não quebra com texto no limite (linha dividida pela altura; notas das grades abaixo delas); rastro por pedido (R-009: grava evento em vez de recusar); observação e intercorrência não somem; faixa do resumo; RNG no plantão; faixas de 6 variáveis; dia da semana nas grades.
- Contrato: `pytest backend/tests/contracts/test_019_relatorio_residente.py` 5/5 verdes, trava íntegra.
- Testes executados: `test_reports_convergence.py` (8, todos vermelhos sem a correção); pytest com PostgreSQL 1124/1124; ruff; typecheck, lint, Vitest 812/812, build; E2E `reports.spec.ts` 4/4; 93 dias: prévia 0,59 s, PDF 3,9 s; PDF com textos máximos conferido por imagem.
- Pendências: commit e publicação na prévia; novo `sdd-converge`.

## Phase 8: Convergence

Achados do `sdd-converge` de 2026-12-30. Os contratos travados seguem intocados.

- [X] T042 (HIGH, FR-008) `builder.highlights` e `cards`: "se necessário" corrigida para "Não administrado" não pode sair como dose dada. Destacar como não administrada, com motivo e nota, e contar como não administrada, não em "se necessário". Reproduzido: o destaque diz "Se necessário" e a contagem "0 não administradas · 1 se necessário".
- [X] T043 (MEDIUM, FR-014, FR-017) `builder.dose_exceptions`: dose variável da Rotina (corrigida) deve trazer a dose aplicada vigente; hoje a linha mostra só a anterior, na nota.
- [X] T044 (MEDIUM, FR-017, Edge "Correção que muda o dia") `builder.dose_correction` e `service._source`: na correção de horário de "se necessário", a nota traz o horário anterior (hoje não traz), e a marca não pode sumir quando o horário anterior fica fora do período ou do plantão (o registro substituído é descartado pelo filtro).

### Critério de Conclusão

Testes novos para T042 a T044 verdes, contratos 019 5/5 com a trava íntegra e suíte completa verde.

### Registro da Fase

- Status: concluída (2026-12-30).
- Feito: "se necessário" corrigida para "Não administrado" destacada e contada como não administrada; dose variável vigente no detalhamento; nota de correção com o horário anterior, e marca mantida quando o horário anterior fica fora do plantão.
- Contrato: `check-contract-tests.ps1 -Slug 019-historico-pdf-residente` íntegra; contratos 019 verdes na suíte.
- Testes executados: 3 testes novos (vermelhos antes); pytest com PostgreSQL 1127/1127; ruff; E2E `reports.spec.ts` 4/4.
- Pendências: commit e publicação; novo `sdd-converge`.

## Phase 9: Convergence

Achado do `sdd-converge` de 2026-12-30 (segunda passada do dia). Os contratos travados seguem intocados.

- [X] T045 (LOW, FR-017, Edge "Correção que muda o dia") `builder.supplies`: na correção de um uso que muda o horário ou o dia (a tela da 018 permite), a nota traz o horário anterior; hoje sai só "antes {material} {quantidade}", igual ao valor vigente quando só o horário mudou.

### Critério de Conclusão

Teste novo para T045 verde, contratos 019 5/5 com a trava íntegra e suíte completa verde.

### Registro da Fase

- Status: concluída (2026-12-30).
- Feito: a nota de correção de material traz o horário anterior (e o dia, se mudou).
- Contrato: `check-contract-tests.ps1 -Slug 019-historico-pdf-residente` íntegra; contratos 019 verdes na suíte.
- Testes executados: 1 teste novo (vermelho antes); pytest com PostgreSQL 1128/1128; ruff. E2E não repetido: só muda o texto da nota, que ele não exercita.
- Pendências: commit e publicação; novo `sdd-converge`.

## Phase 10: Convergence

Achado do `sdd-converge` de 2026-12-30 (terceira passada do dia). Os contratos travados seguem intocados.

- [X] T046 (MEDIUM, FR-017, SC-005) `builder.measure_rows` e `service._source`: avaliação de enfermagem corrigida (`current.version > 1`) sai em Medições sem a marca "corrigido" e sem nota (`changed` vazio e `note` nulo fixos). Ler a versão anterior com `AssessmentStore.versions`, marcar os valores que mudaram e trazer o valor (e o dia, se mudou) anterior, quem corrigiu e quando.

### Critério de Conclusão

Teste novo para T046 verde, contratos 019 5/5 com a trava íntegra e suíte completa verde.

### Registro da Fase

- Status: concluída (2026-12-30).
- Feito: avaliação de enfermagem corrigida sai em Medições com `*` no valor que mudou e a nota (valor e dia anteriores, quem corrigiu e quando); a marca continua quando a última versão só mexe em texto, e a linha continua quando a correção apaga as medidas. A hora da linha passa a ser a da medição (versão 1), não a da correção.
- Contrato: `check-contract-tests.ps1 -Slug 019-historico-pdf-residente` íntegra; contratos 019 verdes na suíte.
- Testes executados: 2 testes novos (vermelhos antes); pytest com PostgreSQL 1130/1130; ruff; E2E `reports.spec.ts` 4/4.
- Pendências: commit e publicação; novo `sdd-converge`.


## Phase 11: Convergence

Achados do `sdd-converge` de 2026-12-30 (quarta passada do dia). Os contratos travados seguem intocados.

- [X] T047 (HIGH, FR-008, FR-013, FR-014, US3/AC8) `builder.kind_of`: a administração avulsa é classificada pelo tipo **atual** do medicamento. A edição permite trocar "Se necessário" por "Horários fixos" (`MedicationEditorPage.tsx`, `medication/rules.py:parse_medication`), e então as doses já dadas saem da contagem, dos destaques e do detalhamento (com observação, motivo e marca de correção) e vão para "Registrados fora da Rotina". Classificar pelo que o registro era: hoje todo registro avulso nasce "se necessário" (`medication/service.py:prn` recusa os demais), então o critério não pode ser o cadastro atual. Registrar em `## Riscos e Decisões` que a tabela do FR-014a fica sem origem no sistema.
- [X] T048 (LOW, FR-010, Edge "SR, em aberto e RNG") `builder.care_units` e `builder.medication`: num trecho sem nenhuma tarefa porque a Rotina não foi gerada (um dia só, plantão ou quinzena de um dia), a grade some e o bloco diz "Nenhum cuidado previsto" e "Nenhuma dose prevista". Dizer que a Rotina não foi gerada (RNG) nesses dias, sem mudar o período sem registro nenhum (US1/AC8).

Descobertas na revisão a fundo pedida pelo usuário junto da T047 (mesma fase):

- [X] T049 (HIGH, FR-023, FR-025) `pdf.py`: emoji e símbolos sem desenho na fonte somem do PDF sem aviso (a tela os mostra). Trocar por "[símbolo]"; tabulação e controle viram espaço.
- [X] T050 (MEDIUM, FR-010, SC-004) `builder.care_grid`: duas atividades pontuais iguais no mesmo dia e horário (o banco permite) viram uma linha só; a contagem diz duas.
- [X] T051 (MEDIUM, FR-017, SC-005) `builder.care_correction` e `assessment_correction`: com mais de uma correção, só a última é marcada; um valor corrigido antes perde a marca. Cada campo leva o valor anterior dele. Nota de dose: mostrar o que mudou (motivo, observação e quantidade), não só a quantidade.
- [X] T052 (MEDIUM, FR-011, FR-025) `builder.care_records`: número nos registros descritivos sai sem unidade e sem ▲/▼; nota de correção de cuidado também sem unidade; duas observações do mesmo atendimento saem em Medições sem rótulo.
- [X] T053 (LOW, FR-008, FR-014) "Se necessário" de dose variável sem a quantidade nos destaques; dose registrada no dia seguinte mostra em "Dada às" só a hora, como se fosse do dia previsto.
- [X] T054 (LOW, FR-023) `service.document`: leituras em sequência; um registro salvo no meio podia deixar a célula e a nota em desacordo. Reler quando a versão das tarefas mudar.
- [X] T055 (LOW, FR-006) `period.py`: data do ano 1 derruba a rota (500); recusar como data inválida.
- [X] T056 (MEDIUM, US1/AC5, FR-006) `ReportPanel.tsx`: no plantão, dia vazio ou futuro é ignorado sem aviso e o PDF sai do dia anterior escolhido; avisar e travar o botão, como nas datas.
- [X] T057 (LOW, FR-027) `ReportPanel.tsx`: o endereço temporário do PDF é apagado logo após o clique, o que pode cancelar o download em celular; apagar depois.
- [X] T058 (LOW, FR-020) `reports.css`: as quebras de linha das observações saem no PDF e somem na prévia.

### Critério de Conclusão

Testes novos para T047 a T057 verdes, contratos 019 5/5 com a trava íntegra e suíte completa verde.

### Registro da Fase

- Status: concluída (2026-12-30).
- Feito: T047 a T058. "Se necessário" decidido pelo próprio registro; trecho sem Rotina gerada diz RNG; símbolo sem desenho na fonte vira "[símbolo]"; pontuais iguais em linhas próprias; cada campo corrigido guarda a sua marca; unidade e ▲/▼ nos registros descritivos; dia em "Dada às"; releitura se algo mudar no meio; data absurda e plantão inválido recusados; download do PDF mais seguro; quebras de linha na prévia.
- Contrato: `check-contract-tests.ps1 -Slug 019-historico-pdf-residente` íntegra; contratos 019 5/5 verdes.
- Testes executados: `test_reports_review.py` novo (11 dos 14 casos iniciais vermelhos antes) e 2 testes novos de tela; pytest com PostgreSQL 1145/1145; Vitest 815/815; typecheck, lint, build e ruff limpos; E2E `reports.spec.ts` 4/4. A T058 (CSS) não tem teste automático próprio.
- Pendências: commit e publicação (sem migração); novo `sdd-converge`. Fora do código: tempo no celular real (SC-001) e aprovação do modelo pelo cliente.

## Phase 12: Convergence

Achado do `sdd-converge` de 2026-12-30 (quinta passada do dia). Os contratos travados seguem intocados.

- [X] T059 (HIGH, FR-007, FR-008, US4) `builder.highlights`: "Fora da faixa" depende só do bloco Medições. Sem ele, os números vão para os registros descritivos de Cuidados, e o documento com Destaques e Cuidados diz "Nenhuma exceção registrada no período" acima de "Temperatura: ▲ 38,4 °C" (reproduzido pela API). No caso inverso, com Medições e sem Cuidados, o destaque lista o valor de um campo livre, que não aparece em bloco nenhum. O destaque deve listar o valor que o documento mostra: com variável, se Medições ou Cuidados estiver incluído; de campo livre, só com Cuidados. Atualizar a regra em `logic/report.md` §5 ("Itens de medição exigem o bloco `measures`").

### Critério de Conclusão

Testes novos para T059 (só Cuidados, só Medições com campo livre, e os dois blocos sem repetir o item) verdes, contratos 019 5/5 com a trava íntegra e suíte completa verde.

### Registro da Fase

- Status: concluída (2026-12-30).
- Feito: "Fora da faixa" nos destaques segue o que o documento mostra: com Cuidados, todos os números; só com Medições, os que têm variável. Regra atualizada em `logic/report.md` §5.
- Contrato: `check-contract-tests.ps1 -Slug 019-historico-pdf-residente` íntegra; contratos 019 5/5 verdes na suíte.
- Testes executados: teste novo com 4 combinações de blocos (2 vermelhas antes); pytest com PostgreSQL 1149/1149, sem pulados; ruff limpo; E2E `reports.spec.ts` 4/4. Frontend sem mudança nesta fase.
- Pendências: commit e publicação (sem migração); novo `sdd-converge`.
