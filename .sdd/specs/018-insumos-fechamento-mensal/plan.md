# Implementation Plan: 018 Materiais: registro de uso por residente e fechamento mensal com quantidade e valor

## Summary

Módulo novo `backend/app/supplies/` com o front em `frontend/src/features/supplies/`. Entrega:

- **Materiais** (menu lateral, hoje acinzentado), só para gestor e enfermeiro, com duas abas: **Fechamento do mês** e **Materiais** (cadastro com preço e histórico);
- **registro de uso** por residente, pela ação rápida "Registrar material" no cartão do perfil (a tela que o QR abre) e pelo atalho "Registrar material" na Rotina;
- aba **Materiais** no perfil do residente, com os usos do mês, correção e anulação;
- Logs com a origem nova "supplies".

O uso é uma linha só de anexar em `supply_uses`, com a cópia do material e o **preço do momento**. Correção e anulação gravam uma linha nova que substitui a vigente. O fechamento é uma consulta calculada na leitura (período e dia derivados de `used_at` no fuso da casa). Não há tarefa na Rotina nem acoplamento com o módulo de cuidados: o atalho só abre a mesma janela de registro.

Protótipo: `.docs/prototipos/insumos/` (prints 01 a 10), **a aprovar pelo usuário antes de qualquer JSX/CSS** (Fase 0).

## Technical Context

- **Linguagem e stack:** Python 3.14 (FastAPI, psycopg 3 assíncrono) e React 19/TypeScript/Vite, num container só. Sem dependência nova.
- **Armazenamento:** PostgreSQL no mesmo pool do acesso, migração `0009_supplies.sql` (data-model.md). Sem arquivos.
- **Partes reusadas:**
  - `app.care.service.Actor`/`CareError`, `app.care.routes.ActorDep`, `app.care.assignment_routes.read_body` (só dependem do acesso; como a 017);
  - `app.care.schedule.local_now`/`HOUSE_TZ` e `app.care.routine.house_instant` (fuso e limites do dia);
  - `access.routes.NO_STORE`, `ApiError`, `INTERNAL_API`;
  - residentes da 006 (`residents.service.store.get_resident`, `archived`), padrão de runtime ligável da 017;
  - Logs (009): `logs/postgres.py` ganha um ramo `UNION ALL` de `supply_events`;
  - front: `AppLink`, `ActionDialog` (011), `SheetShell`/`BottomSheet` do padrão da 017/012, `useMobile`, `leaveGuard`, `ConfigTabs`-like para as abas de Materiais.
- **Testes:** pytest (contrato sobre fakes + conformidade PostgreSQL com `TEST_DATABASE_URL`), Vitest (jsdom, `isolate: false`), Playwright `test:e2e:access` com `at(390, 1440)`, Biome lint, tsc, ruff.
- **Plataforma:** Cloud Run (prévia). Produção sem a feature e sem as migrações `0002` a `0009`.
- **Performance:** ~60 residentes, ~5 usos/dia → ~9.300 usos/mês. Fechamento em até 2 s (SC-006) com uma consulta por `used_at` indexada e agregação em Python.
- **Restrições:** constitution 1.3.0 e ADR-012 (sem `institution_id`, sem marca nem fuso fixo novo); contratos travados de 001 a 017 intocados; contrato Belotti (sem estoque, compras, cobrança, bloqueio do mês, Excel/PDF).

## Decisões Invariantes

- **D-001: módulo próprio, sem acoplamento com Cuidados.** `app/supplies/` (models, rules, store, postgres, service, routes, runtime). Não cria tarefa, não importa `TaskService`, não muda a Rotina além do botão do atalho no front.
- **D-002: dinheiro em centavos inteiros.** `price_cents`, `unit_price_cents`; valor = `quantity * unit_price_cents`. Nada de `float`.
- **D-003: o uso é só de anexar.** Correção e anulação = linha nova com `replaces_id`; vigente = sem substituta. Anulada = vigente com `voided`. Nenhum UPDATE ou DELETE em `supply_uses`.
- **D-004: preço do momento da gravação** copiado no uso; reajuste nunca reescreve usos. Correção mantém o preço, salvo troca de material (logic §4).
- **D-005: período e dia derivados de `used_at`** no fuso da casa (logic §3), nunca gravados nem digitados. A noite das 00h às 07h conta no próprio dia (contrato §3).
- **D-006: visibilidade de dinheiro no servidor.** As vistas recebem `senior` (gestor/enfermeiro) e omitem `priceCents`/`unitPriceCents`/`valueCents` para o cuidador (FR-022). Esconder só na tela não vale.
- **D-007: eventos em tabela própria (`supply_events`)** e Logs com a origem nova `"supplies"` (rank 3). Não estende `care_events` (evita acoplar ao módulo de cuidados e ao CHECK de lá).
- **D-008: o fechamento é calculado na leitura**, sem tabela de totais nem "mês fechado" (FR-021).
- **D-009: habilitação.** Liga com store (injeção ou PostgreSQL do acesso), Residentes ligados e `SUPPLIES_ENABLED` permitindo (prévia ligada, produção desligada). Sem banco e sem injeção, desligado. `modules.supplies` só aparece em `/api/access/me` quando ligado.
- **D-010: nomes.** Código e API em inglês (`supplies`, `/api/supplies`, `SUPPLIES_ENABLED`, `modules.supplies`); na tela, "Materiais" (menu, chave `materials` já existente em `menu.ts`) e "material" (item). Rota de tela `/app/materiais` e `/app/materiais/cadastro`; aba do perfil `?aba=materiais`.
- **D-012: bolinha e ícones (pedido do usuário, 2026-12-21, padrão do projeto).** No celular, "Cadastrar material" é uma bolinha flutuante "+" acima da barra inferior (no PC, o botão com texto). Na lista de materiais, cada linha tem só o ícone de editar (`aria-label` "Editar <nome>", 44 px); "Disponível para uso" e a exclusão (só sem uso) ficam dentro da janela de edição, sem menu ⋯. Prints 08 a 10.
- **D-013: código do material para um ERP futuro (2026-12-21).** `code` opcional no `ItemState` (padrão `None`, para o fake travado continuar valendo), único quando informado, copiado no uso (`ItemSnapshot.code`). A unicidade do código é checada no serviço (lista dos materiais) e garantida no PostgreSQL por índice parcial; o fake travado não a conhece. Nada de exportação, API ou outbox (ADR-005).
- **D-011: o servidor calcula período, dia, totais, `canCorrect` e a sugestão.** O front não espelha regras: só formata (centavos → R$) e traduz os códigos de período.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Papel conferido no servidor antes de ler o corpo (contrato `test_us1`); dinheiro omitido para o cuidador pelo servidor (D-006, contrato `test_fr022`); nenhum dado pessoal em URL além dos ids; logs técnicos sem preço (FR-024); fixtures fictícias. |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Módulo próprio, sem SDK nem fornecedor novo; reaproveita só helpers do acesso e do fuso (D-001, D-007). |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Spec com fora de escopo explícito (estoque, cobrança, bloqueio, PDF); o valor como custo interno é decisão registrada e pendente de confirmação contratual (Assumptions da spec, R-001). Protótipo antes do JSX (Fase 0). |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos travados vermelhos pelo motivo certo (404 de rota ausente); unitários das regras puras, conformidade PostgreSQL, Vitest e E2E em 390 e 1440. Medição de SC-001 com pessoa fica no quickstart. |
| V. Integridade, autoria e recuperação | OK | OK | `supply_uses`, `supply_item_changes` e `supply_events` só de anexar (trigger); `requestId` em toda escrita; correção preserva o anterior (contrato `test_us4`); transação única uso + evento. |
| Restrição ADR-012 / white-label | OK | OK | Sem `institution_id`; fuso só por `HOUSE_TZ`; moeda real (R$) como premissa de produto, sem texto institucional novo. |
| Restrição: não antecipar ERP/estoque/financeiro | OK | OK | Sem estoque, compras, cobrança nem fechamento definitivo (FR-021). |

Sem violação. Complexity Tracking vazio.

## Project Structure

```text
backend/
  app/
    main.py                       # create_app(supplies=…) [stub já criado: só guarda a config]
    access/routes.py              # /me modules.supplies; INTERNAL_API += /api/supplies
    logs/store.py, postgres.py, runtime.py, service.py   # origem "supplies", include_supplies
    db/migrations/0009_supplies.sql
    supplies/                     # NOVO
      __init__.py                 # SuppliesSettings [stub]
      models.py                   # dados puros [stub completo]
      store.py                    # Protocol + exceções [stub completo, congelado pelo fake]
      rules.py                    # validação, name_key, período/dia, vistas (puro)
      postgres.py                 # PostgresSupplyStore
      service.py                  # casos de uso
      routes.py                   # /api/supplies/*
      runtime.py                  # habilitação e montagem
  tests/
    contracts/test_018_insumos_fechamento_mensal.py   # TRAVADO (5)
    contracts/supplies_fakes_018.py                   # TRAVADO
    test_supplies_rules.py, test_supplies_routes.py, test_supplies_store_conformance.py,
    test_supplies_runtime.py
frontend/
  src/features/supplies/          # NOVO
    api.ts, types.ts, format.ts   # centavos → "R$ 2,40", rótulos de período
    UseDialog.tsx                 # registrar (perfil e Rotina) e corrigir/anular
    ResidentSuppliesTab.tsx       # aba "Materiais" do perfil
    MaterialsPage.tsx             # /app/materiais(/materiais), abas
    ClosingView.tsx, DayDialog.tsx
    ItemsView.tsx, ItemDialog.tsx, ItemHistoryDialog.tsx
  src/features/residents/ResidentProfilePage.tsx  # 4ª aba "Materiais" e ação rápida no cartão
  src/features/care/routine/RoutinePage.tsx, RoutineMobile.tsx  # botão do atalho
  src/features/access/AccessApp.tsx, menu.ts, types.ts, logText.ts, labels.ts
  src/styles/supplies.css         # bloco sp-
  tests/unit/supplies-*.test.tsx
  tests/e2e/access/supplies.spec.ts
scripts/dev/seed-access-e2e.py    # truncar supply_*
.github/workflows/ci.yml          # + check-contract-tests --slug 018-insumos-fechamento-mensal
```

## Complexity Tracking

Nenhuma violação a justificar.

## Estratégia de Testes

Prioridade: unitário (regras puras) → contrato e integração HTTP com fakes → conformidade PostgreSQL → E2E → manual.

### Testes de contrato (travados)

- **Arquivos:** `backend/tests/contracts/test_018_insumos_fechamento_mensal.py` (5 casos) e o fake `backend/tests/contracts/supplies_fakes_018.py` (`InMemorySupplyStore`), também travado.
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py --basetemp=.test-tmp/<novo>`
- **Integridade:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 018-insumos-fechamento-mensal` (CI: `node scripts/check-contract-tests.cjs --slug 018-insumos-fechamento-mensal`).
- **Saída vermelha confirmada em 2026-12-21** (as rotas não existem):
  - `test_us1…`: `assert 404 == 403` (POST `/api/supplies/items` do cuidador);
  - `test_us2…`, `test_us3…`, `test_us4…`, `test_fr022…`: `{"error":"not-found"}` `assert 404 == 201` ao criar o material.
  Nenhum falha por importação ou tipo. A suíte existente segue verde (977 com PostgreSQL).

| Teste | Origem | Cobre |
| --- | --- | --- |
| `test_us1_fr001_fr002_fr004_fr005_cadastro_reajuste_e_cuidador` | US1/AC1-5; FR-001 a FR-005, FR-008 | 403 antes do corpo, reenvio, nome único sem acento, preço inválido, reajuste no histórico, uso antigo com o preço antigo, material usado só se desativa e sai das escolhas |
| `test_us2_fr006_fr007_fr008_fr010_fr012_acao_rapida_sugestao_e_reenvio` | US2/AC1-6; FR-006 a FR-010, FR-012 | padrão 1 e agora, cópia do material, autor, período, reenvio, sugestão pela última troca, limites de quantidade e de data por perfil, residente arquivado |
| `test_us3_fr017_fr018_fr020_fechamento_periodos_virada_e_preco_do_dia` | US3/AC1-3; FR-017, FR-018, FR-020; SC-002/SC-003 | bordas 06:59/07:00/11:59/12:00/18:59/19:00, 02h do dia 1º no mês novo, valor pelo preço de cada uso, detalhe do dia |
| `test_us4_fr013_fr014_correcao_janela_anulacao_e_registro_anterior` | US4/AC1-4; FR-013, FR-014; Constitution V | autor até o fim do dia seguinte, depois só sênior, outro cuidador 403, só a vigente muda, anulação fora dos totais |
| `test_fr022_fr023_fr025_sc005_cuidador_sem_preco_e_modulo_desligado` | FR-022, FR-023, FR-025; SC-005; Constitution I | cuidador sem chave de dinheiro em nenhuma resposta e sem Materiais; enfermagem com valores; módulo desligado = 404 e `/me` sem a chave |

**Travas de outras features que esta pode quebrar:** 010 (`modules` por igualdade: a chave `supplies` só com o módulo ligado), 009 (Logs: fake travado sem a origem nova; `LogEntry.source` ganha um literal), 004 (login sem `modules`), 012 a 014 (a Rotina não muda além do botão; o painel não conta usos). Todas rodam sem o módulo injetado (desligado, D-009).

### Unitários e integração (escritos pelo executor)

- `test_supplies_rules.py`: `name_key`, validação de cada campo e `reason`, período nas bordas, dia da noite, limites de `usedAt` por perfil, janela de correção, valor.
- `test_supplies_routes.py`: histórico do material, exclusão de material sem uso, filtros do fechamento (material, categoria, residente), `byDay`, correção que troca o material (preço novo), correção sem diferença, anulação dupla (`use-changed`), arquivado corrige, Logs com filtro por residente e oculto com o módulo desligado.
- `test_supplies_runtime.py`: `SUPPLIES_ENABLED` inválido recusa a partida citando só o nome; produção desligada por padrão; sem banco desligado.
- `test_supplies_store_conformance.py`: os mesmos casos no fake travado e no `PostgresSupplyStore`; triggers só de anexar; unicidade de `name_key` e `request_id`.
- `test_db_migrate.py`: `0009` aplica sobre `0008`.

### Vitest

- `supplies-tab.test.tsx`: aba com usos por dia e totais; cuidador sem valores; corrigir pelo ícone; sem a feature, três abas.
- `supplies-use.test.tsx`: sugestão escolhida, quantidade, hora; erros por campo; reenvio reusa o `requestId`; variante da Rotina com residente.
- `supplies-materials.test.tsx`: fechamento (tabela no PC, cartões no celular via `matchMedia`), filtros, dia; materiais: cadastrar, editar preço, desativar, excluir recusado.
- Menu: "Materiais" ligado só com `modules.supplies` e para gestor/enfermeiro; o cuidador continua vendo-o acinzentado.

### E2E

`frontend/tests/e2e/access/supplies.spec.ts`, 2 jornadas com `at(390, 1440)` (o perfil, a janela de registro e o fechamento têm outro DOM abaixo de 768 px):

1. Enfermeira cadastra 2 materiais; cuidadora registra pela ação rápida do perfil e pelo atalho da Rotina, sem ver preço; texto a 200% na janela.
2. Enfermeira confere o fechamento (filtro e dia), corrige e anula pela aba do residente; Logs mostram os eventos.

Capturas em `.sdd/specs/018-insumos-fechamento-mensal/screenshots/e2e/`. A semente E2E trunca `supply_*`. Referência: `test:e2e:access` local com 96 testes leva ~4,5 min (2026-12-21); medir o acréscimo no Polish.

### Comandos-base

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
Set-Location J:\NeoNurHome\frontend; npx.cmd vitest run   # J maiúsculo
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 018-insumos-fechamento-mensal
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access
```

Com PostgreSQL: `docker compose -f docker-compose.dev.yml up -d db` e `$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'` (sem isso a conformidade é **pulada**, e pulado não é aprovado).

## Estado Atual

Status: Implementada. Fases 0 a 8 concluídas; a `0009` está na prévia desde 2026-12-22.

| Área | Estado |
| --- | --- |
| Protótipo | Aprovado em 2026-12-21 (prints 01 a 10), com "material", código e bolinha |
| Migração `0009` | Aplicada em `neonur_test`, `neonur_dev`, `neonur_e2e` e `neonurhome_preview` (2026-12-22, com autorização); produção não |
| Backend | Materiais, uso, aba, fechamento, correção, anulação e Logs (origem `supplies`) prontos |
| Frontend | Menu "Materiais" e Materiais › Cadastro; ação rápida "Registrar material" e aba "Materiais" no perfil; fechamento do mês com dia a dia; corrigir e anular pelo lápis da aba; atalho na Rotina |
| Testes | 1028 pytest com PostgreSQL (3 do `release.sh` falham só no Windows); contratos 018 5/5; todas as travas íntegras; Vitest 745 (52 novos) |
| Commit | Nada commitado (branch local `fix/017-convergencia`) |

## Riscos e Decisões

- **R-001 (escopo contratual):** o contrato descreve só "somas" de fraldas; o **valor** (custo interno) é decisão do usuário de 2026-12-21. Confirmar com o cliente pela cláusula 6 antes da produção; nada muda no código.
- **R-002 (conflito de numeração):** a 016 (adiada, só no branch local `feature/medicacao`) planeja `0008_access_schedules.sql`, e a `0008` já é a medicação. Esta feature usa `0009`; quando a 016 voltar, ela precisa virar `0010` (ou a próxima livre) e regravar a trava dela.
- **R-003 (decisão):** Resolvido: só `record_use` exige residente ativo (`_resident(writable=True)`); correção e anulação seguem valendo para arquivado. residente arquivado não recebe uso novo, mas correção e anulação continuam (mesma linha da medicação R-019): um erro achado no fechamento precisa poder ser corrigido.
- **R-004 (risco de tela):** Resolvido: o E2E confere as 4 abas a 200% em 390 px. o perfil passa a ter 4 abas (Cadastro, Cuidados, Medicamentos, Materiais). No celular e a 200% a fileira pode quebrar; conferir no protótipo e no E2E, e ajustar só o CSS do `tablist`.
- **R-005 (decisão):** Resolvido: origem `supplies` com teste no PostgreSQL (`test_supplies_logs.py`). a origem de Logs é nova (`supplies`), em vez de `care_events` como na 017 (D-007). O fake travado de Logs (009) não a conhece; os testes novos de Logs usam o PostgreSQL ou um fake destravado.
- **R-006 (risco):** Resolvido: `last_use` ignora anulados e substituídos, e a sugestão só vale se o material está disponível. a sugestão da ação rápida é o "último uso"; se o último foi um engano anulado, a sugestão volta ao anterior (anuladas não contam).
- **R-008 (decisão, 2026-12-21):** Resolvido: assim implementado. a `ItemView` não diz se o material já foi usado, então a janela de edição mostra "Excluir material" sempre, com o aviso fixo "Só se exclui um material que nunca foi usado"; o servidor responde `item-in-use` e a tela mostra a mensagem do protótipo. Evita mexer no contrato da API por uma dica. O "Preço anterior" vem do histórico do material (um GET ao abrir a edição; sem ele a janela continua).
- **R-009 (Resolvido: implementado e aprovado; desvio do protótipo, aprovado pelo usuário em 2026-12-21):** o print 03 só tem a hora. Para cumprir o FR-009 (cuidador até ontem; gestor e enfermeiro, qualquer dia passado), a janela ganhou o campo "Dia": Hoje/Ontem para o cuidador e uma data para gestor e enfermeiro.
- **R-010 (Resolvido: implementado e aprovado; desvio do protótipo, aprovado pelo usuário em 2026-12-21, a aba fica como está):** os prints 01 e 02 mostram usos anulados riscados e o texto "antes: 2 unidades, corrigido por…". O contrato da API devolve na aba só os usos vigentes e não anulados, então a aba mostra "· corrigido" no uso que substituiu outro e não lista os anulados (o rastro completo fica em Logs, Fase 7). Mostrar o anulado e o "antes" exigiria mudar a resposta da aba.
- **R-007 (terminologia, 2026-12-21):** Resolvido: telas e documentos dizem "material". "insumo" virou "material" na tela e nos documentos. Ficam com o nome antigo, de propósito: a pasta `018-insumos-fechamento-mensal`, os arquivos de contrato travados (renomear exigiria nova trava) e o protótipo em `.docs/prototipos/insumos/`.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-21 | Fases 0 e 1 | Protótipo aprovado com ajustes; migração 0009, regras, store PostgreSQL, serviço, rotas e runtime; contratos 5/5 e 1018 pytest | Logs e frontend |
| 2026-12-22 | Fase 8 (parcial) | E2E `supplies.spec.ts` 4/4 (390 e 1440, capturas em `screenshots/e2e/`); semente trunca `supply_*`; 0009 aplicada em `neonur_dev` e `neonur_e2e`; CI e CLAUDE.md com a trava 018; README e dados-reuso. SC-006: fechamento com 60 residentes e 9.300 usos em 0,34 s (mediana de 5, `SuppliesService.closing` no PostgreSQL local; meta 2 s). Correções achadas no E2E: botões − e + com 35 px (agora 46 px) e títulos/números da tabela com CSS que não se aplicava | 0009 na prévia (autorização) e SC-001 com uma pessoa |
| 2026-12-22 | Fase 7 | Logs com a origem `supplies` (servidor e tela, filtro "Materiais", 8 frases); teste no PostgreSQL e 3 Vitest; todas as travas íntegras | Fase 8: E2E, CI, docs e 0009 na prévia (com autorização) |
| 2026-12-21 | Fase 6 (US5) | Atalho "Registrar material" acima do título da Rotina (print 04); `UseDialog` escolhe o residente; Rotina não relê; 2 Vitest | Logs (Fase 7) |
| 2026-12-21 | Fase 5 (US4) | `UseDialog` em modo correção com "Anular este uso" e o lápis na aba (só com `canCorrect`); 3 testes de rota e 5 Vitest | Logs e Rotina |
| 2026-12-21 | Fase 4 (US3) | `ClosingView` (filtros, números, tabela no PC, cartões no celular, dia a dia) e `DayDialog`; 2 testes de rota e 4 Vitest; R-009 e R-010 aprovados | Conferir no navegador (E2E) |
| 2026-12-21 | Fase 3 (US2) | `UseDialog`, botão "Registrar material" no cartão, `ResidentSuppliesTab` e a aba no perfil (`?aba=materiais`; abas com Cuidados OU materiais); 14 Vitest | Confirmar R-009 e R-010 com o usuário |
| 2026-12-21 | Fase 2 (US1) | Menu "Materiais" com `modules.supplies` (cuidador acinzentado); rotas `/app/materiais` e `/cadastro`; `MaterialsPage`, `ItemsView` (só lápis, bolinha no celular), `ItemDialog` (código, disponível, preço anterior, excluir), `ItemHistoryDialog`; 6 testes de rota e 24 Vitest | Conferir a tela no navegador no E2E (Fase 8); aplicar a 0009 nos bancos locais |
| 2026-12-22 | Fase 8 | T034: `0009` aplicada em `neonurhome_preview` com autorização do usuário; tasks 36/36 | Push para `main` (com pedido) e `sdd-converge` |

PRÓXIMO: push para `main` (quando o usuário pedir), conferir no CI os 3 testes do `release.sh` e rodar `sdd-converge 018`.

## Arquivos Principais

- `backend/app/supplies/` (rules, service, postgres, routes, runtime) e `backend/app/db/migrations/0009_supplies.sql`
- `frontend/src/features/supplies/` (`MaterialsPage`, `ItemsView`, `ItemDialog`, `ItemHistoryDialog`, `api`, `format`, `messages`, `types`) e `frontend/src/styles/supplies.css` (bloco `sp-`)
- `frontend/src/features/supplies/ClosingView.tsx` e `DayDialog.tsx` (fechamento)
- `frontend/src/features/supplies/UseDialog.tsx`, `ResidentSuppliesTab.tsx` e `frontend/src/features/residents/ResidentProfilePage.tsx` (aba e ação rápida)
- `frontend/src/features/access/menu.ts` (`materialsOpen`, `MATERIALS_PATH`), `AccessApp.tsx`, `AppShell.tsx`, `MobileNav.tsx`
- `backend/tests/contracts/test_018_insumos_fechamento_mensal.py` (travado) e `backend/tests/test_supplies_*.py`
- Protótipo `.docs/prototipos/insumos/`

## Cuidados para Retomada

- A app recusa subir com esquema desatualizado: antes de rodar o servidor local ou o E2E, aplicar a `0009` (`python -m app.db.migrate` com `DATABASE_URL`; a semente E2E precisa truncar `supply_items` além do CASCADE de residentes).
- O `item` do uso e o `Choice` só levam `code` quando o material tem código: o contrato us2 compara o objeto do uso.
- No perfil, as abas existem quando há Cuidados OU materiais (`tabbed`); a aba "Medicamentos" só com Cuidados. Sem nenhum módulo, o perfil é o da 008 (o percentual fica no topo).
- `test_release_script.py` falha no Windows (3 casos: o `release.sh` não chama o `gcloud` falso); não é da 018 e passa no CI em Linux.
- `mainMenu(role, residentsOn, careOn, suppliesOn)`: o quarto parâmetro é opcional; sem ele o menu é exatamente o de antes (o contrato 009 roda assim). "Materiais" só ganha destino com `materialsOpen(role, suppliesOn)`.

## Resultado Final

Convergida em 2026-12-22 (commit de código `4f816b8` mais a T037; CI `51064374707` verde e publicado na prévia; `0009` em `neonurhome_preview` com autorização; produção sem a feature e sem `0002` a `0009`).

**Construído:** módulo `backend/app/supplies/` (regras puras, serviço, PostgreSQL, rotas `/api/supplies/*`, runtime com `SUPPLIES_ENABLED`) e migração `0009_supplies.sql` com a visão `supply_use_series`; cadastro de materiais com código opcional, preço em centavos e histórico; uso só de anexar com cópia do material e preço do momento; correção e anulação por linha nova (`replaces_id`); fechamento do mês calculado na leitura (manhã/tarde/noite, filtros, dia a dia); dinheiro omitido no servidor para o cuidador; origem `supplies` nos Logs; telas `MaterialsPage` (Fechamento do mês e Cadastro), `UseDialog` (ação rápida no perfil, atalho na Rotina e correção), aba "Materiais" no perfil; E2E `supplies.spec.ts` em 390 e 1440 px.

**Desvios aprovados:** campo "Dia" na janela de uso (R-009); a aba mostra "· corrigido" e não lista anulados, o rastro fica nos Logs (R-010); "Excluir material" sempre visível com recusa `item-in-use` do servidor (R-008); campo "Residente" do atalho da Rotina começa vazio (Fase 6).

**Diferente do plano original:** a convergência achou só a frase do mês vazio sem filtro (T037, corrigida). O fechamento de 60 residentes e 9.300 usos abriu em 0,34 s (meta 2 s). Ficam abertos R-001 (confirmar com o cliente o valor como custo interno, antes da produção) e R-002 (a 016 precisará da migração seguinte), além da cronometragem do SC-001 com uma pessoa num celular real (recomendação, não gate).
