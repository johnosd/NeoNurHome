# Implementation Plan: 019 — Relatório do residente (prévia e PDF individual)

## Summary

Módulo só de leitura `backend/app/reports/` que monta, no servidor, um documento neutro em blocos
a partir dos registros de cuidados, medicação, materiais e avaliação. A tela desenha esse
documento e o `fpdf2` renderiza o mesmo em PDF. Aba "Relatório" no perfil e página "Relatórios"
no menu, para gestor e enfermeiro. Único dado gravado: o evento de geração.

## Technical Context

- Python 3.14 + FastAPI; React/TypeScript/Vite; PostgreSQL (psycopg 3); uma imagem (ADR-001).
- Dependências novas (já travadas no planejamento): `fpdf2==2.9.0` (runtime; traz `pillow`,
  `fonttools`, `defusedxml`; puro Python, sem pacote de sistema na imagem) e `pypdf==7.4.2`
  (só dev, para os testes lerem o PDF).
- Alternativas rejeitadas: WeasyPrint (exige Pango/Cairo na imagem), navegador headless (Node ou
  Chromium em runtime), `window.print()` no cliente (sem rastro em Logs, saída diferente por
  aparelho), ReportLab (equivalente, API de tabela e fonte mais trabalhosa).
- Testes: pytest (contratos), Vitest, Playwright.
- Desempenho: SC-002 (31 dias em 2 s), SC-003 (31 dias em 10 s, 93 em 30 s), a medir com
  PostgreSQL local.
- Sem `NEEDS CLARIFICATION`.

## Decisões Invariantes

- D-001: **um** documento montado no servidor alimenta tela e PDF; o frontend não calcula nada.
- D-002: a única porta de leitura nova é `ReportReader`; os Protocols antigos não mudam.
- D-003: somente leitura. A única escrita própria é `report_events` (e a geração sob demanda da
  Rotina por `sync.ensure`, a mesma que as telas da 012/014 já fazem).
- D-004: o PDF é gerado na hora, em memória, e nunca guardado. O evento só é gravado depois de o
  PDF existir.
- D-005: `modules.reports` só aparece quando ligado; desligado, menu e telas idênticos aos de hoje.
- D-006: nome vem de `site.institution.name`; logo de `report.logo` do conteúdo (topo). Nada de
  marca, variável ou fuso fixo além de `HOUSE_TZ` já existente.
- D-007: nenhum caminho do relatório lê preço de material nem campo da ficha além de nome,
  prontuário e "arquivado".
- D-008: A4 retrato, uma montagem, sem paisagem (protótipo aprovado).
- D-009: ao menos um bloco de **conteúdo** (`measures`, `care`, `medication`, `supplies`); só
  Destaques não gera (FR-007).

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança e privacidade | OK | OK | papel antes do corpo, sem cache, identificação mínima, sem preço, evento em Logs; contratos 1 e 4 |
| II. Modularidade e fronteiras | OK | OK | módulo próprio; fpdf2 só em `pdf.py` |
| III. Escopo e rastreabilidade | OK | OK | um modelo de PDF; protótipo aprovado em 2026-12-27; aprovação do cliente antes da produção |
| IV. Qualidade verificável | OK | OK | 5 contratos travados, Vitest, E2E, medição de desempenho |
| V. Integridade e autoria | OK | OK | só vigentes, correções marcadas, evento só de anexar e idempotente |

## Project Structure

```
backend/app/reports/            __init__.py, store.py (já criados); builder.py, service.py,
                                routes.py, runtime.py, postgres.py, pdf.py, fonts/
backend/app/db/migrations/0011_reports.sql
backend/app/{main.py, access/routes.py, logs/*, public_site.py}
backend/tests/                  test_reports_*.py; contracts/test_019_* e reports_fakes_019.py (travados)
frontend/src/features/reports/  api.ts, types.ts, ReportPanel.tsx, ReportDocument.tsx, ReportsPage.tsx
frontend/src/features/access/   menu.ts, AccessApp.tsx, types.ts, logText.ts, LogsPage.tsx
frontend/src/features/residents/ResidentProfilePage.tsx
frontend/src/styles/reports.css frontend/tests/{unit,e2e/access/reports.spec.ts}
content/belotti.preview.json    scripts/dev/seed-access-e2e.py    .github/workflows/ci.yml
```

## Complexity Tracking

Sem violações.

## Estratégia de Testes

Prioridade: unitário → contrato → E2E → manual.

**Contratos (travados, pytest):** `backend/tests/contracts/test_019_relatorio_residente.py` e
`reports_fakes_019.py`.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_019_relatorio_residente.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 019-historico-pdf-residente
```

Saída vermelha confirmada no planejamento (5/5 falham porque as rotas não existem):

| Teste | Origem | Vermelho |
| --- | --- | --- |
| `test_us1_us5_…acesso_periodo_e_modulo` | US1/AC5,7,8; US5/AC1; FR-001/004/006 | `404 != 403` |
| `test_us3_…grade_correcao_sem_registro_e_destaques` | US3/AC1,4; FR-008/010/017 | `404 != 200` na consulta |
| `test_us3_…doses_e_materiais_vigentes_sem_reais` | US3/AC2,3,9; FR-013/014/015 | `404 != 200` na consulta |
| `test_us2_us4_…pdf_igual_a_previa_e_um_evento` | US2/AC1,2,5; US4; FR-022/023/028; SC-006/007 | `404 != 200` no PDF |
| `test_us3_fr009_resumo_e_tabela_das_medicoes` | US3/AC5,6; FR-009 | `404 != 200` na consulta |

No planejamento, o resto da suíte: 967 passaram, 119 pulados (sem `TEST_DATABASE_URL`).

Sem contrato de tela: o frontend só desenha o documento; é coberto por Vitest e E2E.

**Comandos do projeto:**

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access
```

**E2E:** duas jornadas em `reports.spec.ts`, `at(390, 1440)` (a tela muda de DOM/layout): (1) aba
do perfil → "Este mês" → baixar o PDF; (2) menu → busca → prévia, e o cuidador com o item
indisponível. 390 px com texto a 200% sem corte. Regra (SR, correção, período) não repete em E2E.

## Estado Atual

| Área | Estado |
| --- | --- |
| Feature 019 | Implementada; Phases 8 a 12 não publicadas |
| Prévia | Com a Phase 7 (`4bfbc9c`) |
| Falta | Convergir, publicar, celular real, cliente |

## Riscos e Decisões

| ID | Risco / decisão | Mitigação |
| --- | --- | --- |
| R-001 | Fonte TTF precisa entrar no repositório (DejaVu, licença livre) | Resolvido: T002 baixou a distribuição oficial e guarda a licença |
| R-002 | Leitura de 93 dias com N+1 (contas, versões, correções) | Resolvido: PDF de 93 dias com 43 tarefas por dia em 5,2 s; lote no `ReportReader`, cache por pedido, medir na Phase 6 |
| R-003 | Migração `0011` obrigatória antes do push para `main` (a app recusa esquema antigo) | Resolvido: aplicada na prévia em 2026-12-29, com autorização; produção continua sem |
| R-004 | Prontidão LGPD: o PDF sai do sistema; a consulta em tela não é registrada | aceito pela spec; rever na prontidão para dados reais |
| R-005 | `administrations_for_resident` filtra por `given_at` | Resolvido: janela alargada (logic/report.md §2) |
| R-006 | Protótipo mostra perfil no feminino ("Enfermeira"); o app usa "Enfermeiro" | Resolvido: usar os rótulos do app |
| R-007 | Aprovação do cliente do modelo (termo §8 item 9) | antes da produção; módulo desligado lá |
| R-008 | `PostgresAssessmentStore.list_for_resident` (020) devolve `measures` vazio | Resolvido: o builder lê as medidas dos dados da avaliação |
| R-009 | O `requestId` vem do cliente e é único no banco: reusado, o PDF saía sem rastro | Resolvido: o evento grava uma chave derivada do pedido inteiro, sem migração nem mudar o `ReportStore`; em vez de recusar (texto da T036), grava o evento |
| R-010 | A tabela "Registrados fora da Rotina" (FR-014a) não tem origem hoje: todo registro sem tarefa nasce "se necessário", e o banco exige `scheduled_at` nulo neles | Resolvido: classificar pelo registro, nunca pelo tipo atual do medicamento; a tabela continua pronta e só aparece se um dia existir registro avulso com horário previsto |
| R-011 | Um registro salvo durante a leitura podia misturar dois instantes | Resolvido: relê quando a versão de uma tarefa muda, até 3 vezes; materiais e avaliações são lidos uma vez cada e não se cruzam com as tarefas |

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-29 | Phase 1 - Setup | Fontes DejaVu 2.37 e dependências | Módulo, período e rotas |
| 2026-12-29 | Phases 2 e 3 | Módulo, rotas, período e documento | PDF, migração 0011 e Logs |
| 2026-12-29 | Phase 4 | PDF, logo, Logs, 0011 | Telas |
| 2026-12-29 | Phase 5 | Telas do relatório e Logs | Polish |
| 2026-12-29 | Phase 6 | E2E, desempenho, docs, imagem | 0011 na prévia |
| 2026-12-29 | Phase 7 - Convergência | T035 a T041 | Commit e publicação |
| 2026-12-30 | Phase 8 - Convergência | Correções de dose (T042 a T044) | Commit e publicação |
| 2026-12-30 | Phase 9 - Convergência | Horário anterior na nota de material (T045) | Commit e publicação |
| 2026-12-30 | Phase 10 - Convergência | Correção de avaliação de enfermagem marcada em Medições (T046) | Commit e publicação |
| 2026-12-30 | Phase 11 - Convergência e revisão a fundo | "Se necessário" pelo registro, RNG no trecho vazio, símbolos no PDF, correções em cadeia, unidades, plantão inválido (T047 a T058) | Commit e publicação |
| 2026-12-30 | Phase 12 - Convergência | "Fora da faixa" nos destaques segue os blocos incluídos (T059) | Commit e publicação |

PRÓXIMO: `sdd-converge`; depois commit e publicação (sem migração).

## Arquivos Principais

- `backend/app/reports/`
- `frontend/src/features/reports/`

## Cuidados para Retomada

- `medication.rules.sort_key` só compara dentro do mesmo grupo: ordenar por (`group`, `sort_key`).

- Teste que migra até uma versão antiga em `test_db_migrate.py` precisa retirar da cópia as migrações posteriores.

- O E2E de acesso sobrescreve capturas das outras features: restaurar com `git checkout` depois.

- Uma linha de `pdf.table()` mais alta que a página lança `ValueError`: todo texto de tabela passa por `_Report.fit`.

- A fonte DejaVu não tem todos os emojis e o fpdf2 os omite calado: texto novo no PDF entra pelo documento, que `_drawable` já trata.

## Resultado Final

Convergida em 2026-12-30, na sexta passada do `sdd-converge` do dia.

**Construído:** aba "Relatório" no perfil e página "Relatórios" (gestor e enfermeiro), com período de até 93 dias ou plantão, blocos à escolha, prévia e PDF A4 a partir de um só documento montado no servidor (D-001). Cada PDF deixa um evento em Logs; nada mais é gravado.

**Evidência:** contratos 5/5 com a trava íntegra; pytest com PostgreSQL 1149/1149; Vitest 815/815; E2E `reports.spec.ts` 4/4. Nas 15 combinações de blocos, o que é exceção num bloco incluído está nos destaques, o contrário também, e todo o texto do documento está no PDF. PDF de 31 dias em 1,9 s e de 93 dias em 5,2 s (SC-003).

**Diferenças em relação à spec e ao plano:**

- O detalhamento das exceções mostra nome, concentração, dose e via, sem a forma do medicamento que o FR-014 cita: segue o protótipo aprovado em 2026-12-27. A forma aparece na lista de vigentes.
- A tabela "Registrados fora da Rotina" (FR-014a) está pronta, mas nenhum registro do sistema a alimenta hoje (R-010).
- Emoji ou símbolo que a fonte do PDF não desenha sai como "[símbolo]"; a prévia mostra o original.
- `requestId` reusado para outro pedido grava outro evento, em vez de ser recusado (R-009).
- Intercorrência nos destaques é só a da variável do catálogo. O texto livre "Intercorrências" da "Evolução diária" aparece nos registros descritivos, não nos destaques.

**Continua aberto, fora do código:** tempo num celular real (SC-001); aprovação do modelo pelo cliente antes da produção (R-007, SC-011); rever a LGPD na prontidão para dados reais (R-004); publicar as Phases 8 a 12 na prévia (sem migração); migrações na produção.
