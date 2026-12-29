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
