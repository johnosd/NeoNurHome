# Implementation Plan: Catálogo de cuidados e menu Cuidados

## Summary

Esta feature cria o módulo **Cuidados** da área da equipe com a aba **Cuidados** (catálogo de modelos de formulário). As abas Rotina e Residente aparecem como "Em breve".

- **Servidor:** novo pacote `backend/app/care/`, separado de residentes, com:
  - store PostgreSQL (migração `0003_care`) com versões imutáveis, eventos só de anexar, exclusão lógica e nome único normalizado;
  - os 10 modelos prontos gravados uma única vez por banco;
  - rotas `/api/care/*` com edição só por gestor e enfermeiro;
  - integração aos Logs (009) como terceira origem;
  - `/api/access/me` passa a informar `modules.care`.
- **Tela:**
  - menu "Cuidados" ativo quando o módulo está ligado;
  - lista com busca e Disponíveis/Indisponíveis;
  - editor com 8 tipos, prévia lateral a partir de 1200 px, campo em tela própria no celular, alternativas como etiquetas, grupo escolhido da lista, arrastar e Subir/Descer;
  - histórico de versões e filtro "Cuidados" em Logs.

O módulo fica ligado na prévia e desligado na produção.

## Technical Context

| Item | Valor (verificado no repositório) |
| --- | --- |
| Linguagem | Python 3.14 (backend, sintaxe 3.14, ex. `except A, B:`), TypeScript 7 + React 19.3 (frontend) |
| Backend | FastAPI, psycopg 3 + `psycopg_pool` (pool único do acesso), Pydantic; sem dependência nova |
| Frontend | Vite 8, sem biblioteca de UI; **sem dependência nova** (arrastar com Pointer Events) |
| Storage | PostgreSQL (Cloud SQL `neonurhome-db`); migração SQL `0003_care.sql` só por `python -m app.db.migrate` |
| Testes | pytest (contratos `backend/tests/contracts/`, conformidade com `TEST_DATABASE_URL`), Vitest 5.1.2 + Testing Library + jsdom 28, Playwright 1.65 (`test:e2e:access`, larguras 390/768/1440) |
| Plataforma | Contêiner único no Cloud Run (prévia `neonurhome-preview`), região `southamerica-east1` |
| Desempenho | 10 a algumas dezenas de modelos; a lista vem inteira numa chamada; nenhum requisito especial |
| Restrições | CSP estrita sem origem nova; `no-store`; sem dado de residente; partida não fala com o banco além da checagem de esquema já existente |
| Escala | uma instituição, dezenas de usuários |

## Decisões Invariantes

- **D-001** Módulo próprio `backend/app/care/` com `CareSettings`, `CareRuntime`, `CareService`, `CareStore` (Protocol congelado pelo fake travado), `PostgresCareStore`, `definitions.py` (regras puras), `seed.py` e `routes.py`. Ele não depende de `app.residents`, e o catálogo funciona com residentes desligados.
- **D-002** Habilitação por `CARE_ENABLED`: ligada na prévia e desligada na produção por padrão. Valor inválido recusa a partida.
- **D-003** A tela sabe do módulo **só** por `/api/access/me` → `modules.care`, que vale `false` quando ausente. Nada de sondar com `fetch` extra, porque o contrato travado 009 serve 404 para URLs desconhecidas e espera "Cuidados" desativado (R-003).
- **D-004** Cada versão é uma fotografia completa e imutável (`care_template_versions`, com gatilho só de anexar). Salvar sem mudança não cria versão. Idempotência por `requestId` UUID, único em `care_events`. No `PUT`, o reenvio é checado **antes** do conflito de versão (logic/catalog.md §4).
- **D-005** A identidade do campo é a `key`, gerada pela tela (`f-<8 hex>`), validada e única no modelo. O servidor nunca a recalcula (FR-027).
- **D-006** A exclusão é lógica (`deleted_at`): libera o nome (índice único parcial) e preserva versões e eventos. `used` vem do store e é sempre falso até a feature de associação (R-010).
- **D-007** Os modelos prontos existem só em `app/care/seed.py`, que passa pelo mesmo `parse_definition` da API. Eles são gravados uma vez por banco via `store.seed` (marcador `care_catalog_seed` na mesma transação), chamados pelo serviço antes da primeira operação, **nunca** na partida nem em migração.
- **D-008** A faixa de referência é informativa: é validada na definição e indicada na prévia, sem notificação nem bloqueio (FR-016; termo de escopo exclui alertas automáticos).
- **D-009** Os Logs ganham a origem `care` (rank 2) por `LogEntry.care` e `LogQuery.include_care`. O fake travado da 009 não muda, e a 010 tem o seu (`InMemoryLogsStore010`).
- **D-010** Rotas da tela: `/app/cuidados` → `/app/cuidados/catalogo`; `/catalogo/novo[?de=<id>]`, `/catalogo/<id>/editar`, `/catalogo/<id>/historico`. Rotina e Residente não têm rota.
- **D-011** Uma única versão de tela no DOM por largura (padrão 009): celular `< 768` (`MOBILE_QUERY`); editor estreito `(max-width: 1199.98px)`, com o alternador Campos/Prévia; a partir de 1200 px, prévia lateral. jsdom sem `matchMedia` vale o PC largo.
- **D-012** A barra inferior do celular some no editor, como no cadastro de residente. A barra de salvar do editor usa medidas em `rem`.
- **D-013** As regras de validação ficam espelhadas em `frontend/src/features/care/definition.ts`. Os dois lados rodam a fixture `backend/tests/fixtures/care_definition_cases_010.json` (padrão 008), com os mesmos `reason`.
- **D-014** Gate visual: a estrutura das telas novas (lista, editor em 3 larguras, folha do campo no celular, histórico) é mostrada em **protótipo HTML navegável + PNG em 390/768/1440** e aprovada antes de qualquer task de UI (memórias "mostrar estrutura antes" e "seguir wireframe fielmente"). As divergências autorizadas em relação ao wireframe são as da spec (prévia lateral, folha do campo, etiquetas, grupo da lista, arrastar); qualquer outra exige permissão.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Permissão no servidor (`EDITORS`, checada antes do corpo); `Origin`/`no-store`/422 sem eco via `INTERNAL_API`; nenhum dado de residente; contrato `test_us1_ac5_..._constitution_i_...` |
| II. Modularidade e fronteiras | OK | OK | Pacote `care` com Protocol + Postgres + serviço puro; sem SDK/fornecedor; nenhuma camada extra; Logs estendido pelos tipos já existentes |
| III. Escopo explícito e decisões rastreáveis | OK, com ressalva | OK, com ressalva | Escopo só do catálogo; o termo de escopo fala em "ficha padrão" e foi registrado como interpretação do aprovador (spec, Assumptions; R-001); divergências do wireframe listadas e autorizadas (D-014) |
| IV. Qualidade verificável | OK | OK | 5 contratos pytest travados, conformidade fake × PostgreSQL, fixture espelhada, Vitest, E2E em 3 larguras e com texto a 200%; as 3 falhas antigas de `test_release_script.py` registradas como ambiente (R-008) |
| V. Integridade, autoria e recuperação | OK | OK | Evento na mesma transação, versões e eventos imutáveis (gatilho), idempotência por `requestId`, exclusão lógica, dados no Cloud SQL (backup já existente) |

## Project Structure

Real, com o que a 010 cria (**+**) ou altera (**~**):

```text
backend/
  app/
    main.py                         ~ create_app(care=…), runtime, rotas, logs com care_enabled (stub já ligado)
    access/routes.py                ~ INTERNAL_API += "/api/care"; /me com modules.care
    care/                           + pacote novo
      __init__.py                   + CareSettings (pronto)
      models.py                     + dataclasses (prontas)
      store.py                      + Protocol + exceções (congelado pelo fake)
      definitions.py                + STUB: regras puras
      seed.py                       + STUB: 10 modelos prontos
      service.py                    + STUB: casos de uso
      runtime.py                    + STUB: habilitação e store
      routes.py                     + STUB: /api/care/*
      postgres.py                   + PostgresCareStore
    db/migrations/0003_care.sql     + tabelas, índices, gatilhos
    logs/store.py                   ~ origem "care" (já alterado)
    logs/postgres.py                ~ terceiro ramo do UNION
    logs/service.py, logs/runtime.py ~ care_enabled, campo "template"
  tests/
    contracts/care_fakes_010.py     + TRAVADO
    contracts/test_010_catalogo_cuidados.py + TRAVADO (5 casos)
    fixtures/care_definition_cases_010.json + casos espelhados
    test_care_definitions.py, test_care_seed.py, test_care_store_conformance.py,
    test_care_routes.py, test_care_runtime.py  +
    test_db_migrate.py, test_logs.py, test_logs_postgres.py  ~
frontend/
  src/features/access/              ~ types.ts, menu.ts, AccessApp.tsx, AppShell.tsx, MobileNav.tsx, routes.ts, LogsPage.tsx, logText.ts
  src/features/care/                + types.ts, api.ts, definition.ts, reorder.ts, CareTabs.tsx, CatalogPage.tsx,
                                      TemplateEditorPage.tsx, FieldList.tsx, FieldEditor.tsx, FieldSheet.tsx,
                                      OptionChips.tsx, GroupPicker.tsx, FormPreview.tsx, TemplateHistoryPage.tsx
  src/styles/care.css               +
  tests/unit/                       + care-definition.test.ts, care-catalog.test.tsx, care-editor.test.tsx, care-history.test.tsx
                                    ~ access-menu.test.ts, access-logs-page.test.tsx
  tests/e2e/access/care.spec.ts     +
.docs/prototipos/catalogo-cuidados/ + protótipo HTML + prints (gate D-014)
.sdd/specs/010-catalogo-cuidados/   spec, plan, tasks, data-model, contracts/care-api.md, logic/catalog.md, logic/editor.md, quickstart, handoff, contract-tests.lock
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Tabela marcador `care_catalog_seed` além dos modelos | Garante "uma vez por banco" mesmo depois de excluir todos os modelos prontos e com duas instâncias | Semear na migração duplicaria o conteúdo em SQL e Python; "semear se a tabela estiver vazia" recriaria modelos excluídos |
| Versões em tabela própria + definição atual duplicada em `care_templates` | Leitura da lista sem junção e histórico imutável | Só a tabela de versões obrigaria a buscar a "última versão" em toda leitura |

## Estratégia de Testes

Prioridade: unitário (regras puras) → contrato/integração (HTTP com fakes; conformidade PostgreSQL) → E2E (3 larguras) → manual (telefone real, recomendado).

### Contratos travados (pytest, 5/5)

- Arquivos: `backend/tests/contracts/test_010_catalogo_cuidados.py` e `backend/tests/contracts/care_fakes_010.py` (trava em `.sdd/specs/010-catalogo-cuidados/contract-tests.lock`).
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py --basetemp=.test-tmp/<novo>`
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 010-catalogo-cuidados` (CI: `node scripts/check-contract-tests.cjs --slug 010-catalogo-cuidados`).
- Satisfazibilidade provada no planejamento com uma implementação descartável: 25/25 contratos (002 a 010) verdes. O protótipo foi removido e os stubs restaurados.

| Teste | Origem | Vermelho confirmado (2026-12-08) |
| --- | --- | --- |
| `test_us1_fr002_fr004_fr033_fr034_sc002_catalogo_nasce_com_os_10_modelos_para_todos_os_perfis` | US1, FR-002/004/033/034, SC-002 | `KeyError: 'modules'` (`/me` sem `modules`) |
| `test_us1_ac5_fr004_constitution_i_cuidador_nao_altera_e_a_api_exige_sessao_e_origem` | US1/AC5, FR-004, Constitution I | `assert 404 == 401` (rota inexistente) |
| `test_us2_fr010_fr011_fr012_fr013_fr014_fr015_criar_modelo_com_8_tipos_e_recusar_o_invalido` | US2, FR-010 a FR-015 | `assert 404 == 201` |
| `test_us3_fr026_fr027_fr028_fr031_constitution_v_nova_versao_preserva_a_anterior_sem_duplicar` | US3, FR-026 a 028/031, Constitution V | `assert 404 == 200` (lista) |
| `test_us4_us5_fr029_fr030_fr032_desativar_excluir_so_sem_uso_e_tudo_em_logs` | US4, US5, FR-029/030/032 | `KeyError: 'template'` (criação 404) |

A tela não tem contrato próprio, porque o adaptador aceita um runner por trava e o risco maior está no servidor. O menu já é protegido pelo contrato 009, e a tela fica coberta por Vitest e E2E (abaixo).

### Testes adicionais (não travados, escritos pelo executor)

- pytest:
  - `test_care_definitions.py` roda a fixture `care_definition_cases_010.json` e testa `same_content`/`summarize`;
  - `test_care_seed.py` confere o FR-034 inteiro, campo a campo, e que cada modelo passa em `parse_definition`;
  - `test_care_store_conformance.py` roda os mesmos cenários no fake e no PostgreSQL (`TEST_DATABASE_URL`): semente concorrente, nome único, exclusão lógica, gatilhos imutáveis, reenvio;
  - `test_care_routes.py` cobre 404/422/400 do `requestId` e as versões;
  - `test_care_runtime.py` cobre `CARE_ENABLED` e o 503;
  - `test_logs*.py` cobre a origem `care` e o cursor com rank 2;
  - `test_db_migrate.py` ganha a lista com `0003_care`.
- Vitest:
  - `care-definition.test.ts` roda a mesma fixture;
  - `access-menu.test.ts` cobre `careOn`, `currentKey` e a barra inferior;
  - `care-catalog.test.tsx` cobre abas, busca, papéis e estado vazio;
  - `care-editor.test.tsx` cobre layout por largura, etiquetas, grupo, reordenar com anúncio, foco no erro, conflito e aviso ao sair;
  - `care-history.test.tsx`;
  - `access-logs-page.test.tsx` cobre o filtro Cuidados.
- Playwright: `frontend/tests/e2e/access/care.spec.ts` em 390/768/1440, com texto a 200% e capturas em `.sdd/specs/010-catalogo-cuidados/screenshots/e2e/`.

### Comandos-base

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access
```

## Estado Atual

Status: Publicada só na prévia em 2026-12-09 (commit 9b29d9d); falta a medição do SC-001 (T048) e o aceite do usuário

| Área | Estado |
| --- | --- |
| Gate visual | Protótipo aprovado; selo "Modelo pronto" recusado (evidence.md T003) |
| Migração | `0003_care.sql` aplicada em `neonur_dev`/`neonur_test`; **não** aplicada na prévia (T043) |
| Servidor (`app/care`) | Completo: regras, semente, serviço, rotas, runtime, PostgreSQL; `/me` com `modules.care` |
| Contratos 010 | 5/5 verdes (us1 ×2, us2, us3, us4_us5); trava íntegra |
| Logs | Terceira origem `care` no serviço, no PostgreSQL e na tela (filtro e frases) |
| Tela | Catálogo, editor, histórico e Logs prontos nas 3 larguras |

## Riscos e Decisões

- **R-012** (T003, 2026-12-08) A tela **não** mostra selo de "Modelo pronto". A situação (Disponível/Indisponível) muda só pelo menu ⋯, nunca no editor. Os rótulos da faixa são "Mínimo/Máximo de referência". No celular, "Duplicar" fica dentro do ⋯. **Resolvido:** confirmado na convergência de 2026-12-09 (nenhuma tela mostra o selo; verificado nos E2E.)

- **R-001** O termo de escopo fala em "ficha padrão" e exclui "novos formulários" e "alertas automáticos". O usuário (aprovador) entende o catálogo de cuidados agendados como algo distinto da ficha de admissão. A faixa é só indicação visual (D-008). Antes de ligar na produção, o aprovador confirma com o cliente.
- **R-002** A partida recusa esquema desatualizado: com `0003_care` no código, a imagem da prévia não sobe se o banco não tiver a migração. A migração precisa ser aplicada na prévia **antes** do push para `main`, e na produção antes de qualquer promoção (junto com a `0002` pendente). Isso é mudança na nuvem e exige autorização (T043).
- **R-003** O contrato travado 009 espera "Cuidados" desativado quando a sessão não informa nada e serve 404 para URLs desconhecidas. Daí o D-003: a tela decide só pelo `modules.care` do `/me`. **Resolvido:** confirmado na convergência de 2026-12-09 (contrato 009 verde com a 010 (menu só por `session.modules`).)
- **R-004** Duas instâncias semeando ao mesmo tempo: o marcador com `ON CONFLICT DO NOTHING` na mesma transação garante uma gravação só. Isso é coberto pela conformidade. **Resolvido:** confirmado na convergência de 2026-12-09 (conformidade com semente concorrente passa no PostgreSQL.)
- **R-005** A `key` do campo vem do cliente. Ela é validada por regex e por unicidade no modelo e não tem efeito fora do próprio modelo; nunca é usada como caminho, SQL ou HTML. **Resolvido:** confirmado na convergência de 2026-12-09 (validação por regex e unicidade coberta pela fixture espelhada.)
- **R-006** Números: o JSON da API usa número, e o banco guarda texto decimal para não perder casas (data-model). A tela envia o que a pessoa digitou (vírgula aceita) e exibe com vírgula. **Resolvido:** confirmado na convergência de 2026-12-09 (números como texto decimal no banco; fixture e conformidade passam.)
- **R-007** Arrastar no toque briga com a rolagem. A alça dedicada usa `touch-action: none`, e Subir/Descer ficam sempre disponíveis. Recomenda-se conferir num telefone real.
- **R-008** As 3 falhas de `backend/tests/test_release_script.py` já existiam antes da 010 (ambiente Windows, conferido com `git stash` em 2026-12-08). Não contam como regressão, mas não podem aumentar.
- **R-009** `PostgresLogsStore` muda de forma (coluna nova `care` em todos os ramos). A conformidade `test_logs_postgres.py` com `TEST_DATABASE_URL` é obrigatória. **Resolvido:** confirmado na convergência de 2026-12-09 (`test_logs_postgres.py` com `TEST_DATABASE_URL` passa, inclusive com a origem `care`.)
- **R-010** "Usado" (FR-030) é sempre falso no PostgreSQL nesta feature. A feature de associação precisa passar a calcular `used` (associação ou registro), senão a exclusão de modelo em uso seria permitida.
- **R-011** `test_db_migrate.py` fixa a lista `["0001_access", "0002_residents"]` (linhas 57, 68 e 103). Ela precisa incluir `0003_care`; o arquivo não é travado. **Resolvido:** confirmado na convergência de 2026-12-09 (`test_db_migrate.py` lista `0003_care`.)
- **R-013** (Phase 6) O efeito do `MobileNav` que fecha a folha "Mais" quando a rota muda também rodava na montagem; sob a carga da suíte inteira o clique em "Mais" podia vir antes dele e o contrato 009 falhava uma vez. Resolvido: o efeito só fecha quando o caminho muda de fato, sem tocar no contrato. Vitest completo repetido 8 vezes sem falha.
- **R-014** (Phase 7) A FR-018 exige Subir/Descer acessíveis por teclado e leitor de tela, mas o protótipo aprovado os esconde no celular. Decisão: no celular os botões ficam fora da vista (clip, não `display:none`) e aparecem ao receber foco; o visual aprovado para quem usa o toque não muda.
- **R-015** (Phase 7) T038 (V9 do wireframe): as telas `care-catalog`/`care-template` do wireframe atual diferiam estruturalmente do protótipo aprovado. Resolvido a pedido do usuário: a V9 é um arquivo separado (`wireframes-casa-belotti-v9.html`, gerado por `scripts/dev/build-wireframe-v9.py` a partir do V8 + `scripts/dev/v9-block.js`), e o wireframe atual fica intacto para comparar antes e depois. Conferido por renderização: só as telas de cuidados e a nota do mapa mudam; nas outras 8 telas da moldura V8, só o destino de "Cuidados" no menu.
- **R-016** (2026-12-09, mudança aprovada pelo usuário) O catálogo deixa de ser uma lista de cartões e vira **linhas expansíveis, só com o título quando fechadas, com paginação de 10, 30 ou 50 por página**, para dar mais visibilidade (cabem 10 cuidados numa tela). A situação, o resumo e a descrição passam para dentro da linha aberta. Protótipo e capturas em `.docs/prototipos/catalogo-cuidados-lista/`; a V9 do wireframe foi atualizada. Os E2E agora acham o cuidado pela busca (`care-support.ts`), porque o item pode estar em outra página.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-08 | Phase 1 | Wireframe conferido, protótipo aprovado (3 mudanças aceitas, selo recusado), migração 0003, fixture, teste de migração | Phase 2 (servidor US1) |
| 2026-12-09 | Phase 2 | Servidor completo do catálogo; contratos us1 2/2 (us2/us3 também verdes); conformidade PostgreSQL 21/21 | Phase 3 (tela: menu, abas, lista) |
| 2026-12-09 | Phase 3 | Tela do catálogo: menu com `careOn`, abas, lista com busca, Ver campos, Prévia e menu ⋯; E2E nas 3 larguras; defeito de layout em 768 achado e corrigido | Phase 4 (editor) |
| 2026-12-09 | Phase 4 | Editor completo (criar, editar, duplicar), campo em folha no celular, alternativas e grupo, erros com foco, requestId por intenção; E2E criar/editar nas 3 larguras | Phase 5 (histórico) |
| 2026-12-09 | Phase 5 | Reordenar (alça, setas, Subir/Descer), conflito de versão com Recarregar e tela de Histórico; contrato us3 verde | Phase 6 (duplicar, desativar, excluir e Logs) |
| 2026-12-09 | Phase 6 | Logs com a origem `care` (PostgreSQL e serviço), filtro e frases na tela; contrato 5/5; corrida antiga do MobileNav corrigida | Phase 7 (polimento e gates finais) |
| 2026-12-09 | Phase 7 | Polimento: E2E completo, acessibilidade, CLAUDE.md, CI, quickstart, imagem; 7 E2E antigos (004/009) atualizados | T038 (decisão) e T043 (autorização) |
| 2026-12-09 | Pós-Phase 7 | Lista do catálogo em linhas expansíveis (só o título) com paginação 10/30/50, conforme o protótipo aprovado (R-016); testes, E2E e V9 atualizados | T043 (autorização) |
| 2026-12-09 | Phase 8 | Convergência: alça a 44 px, teste de alvos no editor, E2E do SC-007 e teste de desligar/religar o módulo | T048 (manual), etiquetas, T043 |
| 2026-12-09 | Publicação | `0003_care` aplicada em `neonurhome_preview`; push de `9b29d9d` para `main`; CI `48337143225` (uma instabilidade da 004 reexecutada) e prévia na revisão `00021-vt4` | Teste do usuário e T048 |

PRÓXIMO: o usuário testa na prévia (T048: medir o SC-001 no celular). Depois, `sdd-converge`. Pendências: instabilidade do teste de teclado da entrada a 768 px (004) no CI; produção (T044).

## Arquivos Principais

- `backend/app/care/definitions.py`, `seed.py`, `service.py`, `routes.py`, `runtime.py` e `postgres.py`
- `backend/app/access/routes.py`: `/me` com `modules`, mais `INTERNAL_API`
- `backend/app/logs/service.py` e `runtime.py` (`care_enabled`)
- `backend/tests/test_care_definitions.py`, `test_care_seed.py`, `test_care_store_conformance.py` e `test_care_runtime.py`
- `frontend/src/features/care/`: `CatalogPage`, `CareTabs`, `FormPreview`, `PreviewDialog`, `TemplateEditorPage`, `FieldList`, `FieldEditor`, `FieldSheet`, `OptionChips`, `GroupPicker`, `TemplateHistoryPage`, `FieldSummaryList`, `draft.ts`, `reorder.ts`, `definition.ts`, `api.ts`, `types.ts`, `format.ts`, `messages.ts`, `flash.ts`; estilos em `frontend/src/styles/care.css`
- `frontend/src/features/access/menu.ts`, `AccessApp.tsx`, `AppShell.tsx` e `MobileNav.tsx`
- `frontend/tests/unit/care-*.test.ts(x)`, `backend/tests/test_care_routes.py` e `frontend/tests/e2e/access/care-catalog.spec.ts` e `care-editor.spec.ts`

## Cuidados para Retomada

- A fixture usa geradores (`@repeat:<c>:<n>`, `@fields:<n>`, `@options:<n>`, descritos em `_macros`). Os dois lados (pytest e Vitest) precisam expandi-los igual.
- Capturas do protótipo: script fora do repositório (scratchpad `shots010/proto.cjs`). Em capturas de página inteira, a barra de salvar fixa aparece no meio; é só efeito da captura.
- O login (`POST /api/access/login`) **não** pode ganhar `modules`, porque o contrato 004 compara a resposta por igualdade. Só o `GET /me` informa os módulos.
- `test_residents_store_conformance.py` faz `TRUNCATE access_accounts CASCADE`, o que também limpa `care_events`. Os testes de cuidados semeiam o próprio estado.
- O E2E de acesso regrava `.sdd/specs/004-acesso-equipe/e2e-results.json`: rode só o spec da 010 e restaure o arquivo com `git checkout -- .sdd/specs/004-acesso-equipe/e2e-results.json`. Se a porta 8767 estiver ocupada, use `E2E_ACCESS_PORT`.
- A frase "Use um modelo pronto ou crie um cuidado..." do cabeçalho é texto aprovado do protótipo; só o selo foi recusado (R-012). Testes que procuram o selo devem olhar `.care-pill`, não o texto da página.
- O servidor semeia o catálogo uma vez por processo (`CareService._ready`). Quem esvazia as tabelas de cuidados com o servidor em pé (o seed do E2E) precisa semear de novo por conta própria: `scripts/dev/seed-access-e2e.py` já faz isso. Chaves de campo só aceitam ASCII (`[A-Za-z][A-Za-z0-9_-]{0,47}`): dados de teste com acento na chave são recusados pela validação.
- Os E2E de 004 (`audit.spec.ts`) e 009 (`shell.spec.ts`) foram ajustados na Phase 7: com `CARE_ENABLED` ligado (padrão da prévia) "Cuidados" é link e os Logs trazem os eventos do catálogo. Novos E2E que contem eventos de Logs devem filtrar por tipo.

## Resultado Final

Convergência de 2026-12-09. A 010 entrega o catálogo de cuidados e a moldura do menu **Cuidados**: 10 modelos prontos gravados uma vez por banco, criar, editar, duplicar, desativar, reativar e excluir, versões imutáveis com histórico, idempotência por `requestId`, auditoria em Logs (origem `care`) e módulo ligado por `CARE_ENABLED`. Publicada **só na prévia** (commit `9b29d9d`, CI `48337143225`, revisão `neonurhome-preview-00021-vt4`, migração `0003_care` aplicada em `neonurhome_preview`); a produção segue em `51fe00d`.

**Verificações da convergência:** contratos 5/5 com a trava íntegra; pytest completo 569 passed e 3 failed (as antigas do R-008); Vitest 432 passed; E2E completo do acesso 114 passed, 0 failed (o CI teve uma instabilidade da 004, reexecutada e verde); FR-001 a FR-036 e SC-002 a SC-007 com evidência em código e teste, exceto o SC-001.

**Desvios do plano original, todos registrados:**
- Lista do catálogo em **linhas expansíveis, só o título quando fechadas, com paginação 10/30/50** (R-016), em vez de cartões; aprovada pelo usuário em protótipo.
- **Subir/Descer no celular** ficam fora da vista até receberem foco (R-014), para cumprir a FR-018 sem mudar o desenho aprovado.
- **Corrida antiga do `MobileNav`** corrigida (R-013).
- **V9 do wireframe** como arquivo separado (`wireframes-casa-belotti-v9.html`, gerada por `scripts/dev/build-wireframe-v9.py`), com o V8 intacto (R-015).
- O serviço, o armazenamento PostgreSQL e as rotas de edição, histórico e exclusão foram entregues já na Phase 2; as Phases 4 a 6 só conferiram e testaram. O editor entregou criar, editar e duplicar numa passada.
- O seed do E2E passou a esvaziar e semear o catálogo; E2E antigos da 004 e da 009 foram ajustados porque "Cuidados" deixou de ser desativado e os Logs trazem os eventos do catálogo.
- As etiquetas ‹ › ✕ das alternativas ficam com 32 px (exceção aceita pelo usuário, T049).

**Pendências declaradas (não são lacuna de código):**
- **SC-001** (criar um modelo de 6 campos no celular em até 4 minutos): ainda não medido (T048, manual). O usuário optou por testar na prévia e, se preciso, abrir um ajuste.
- **R-001** (confirmar com o cliente que o "catálogo de cuidados" é o que o termo de escopo chama de "ficha padrão") e validar as faixas dos modelos prontos com a enfermagem, antes de qualquer uso real.
- **Produção:** aplicar `0002` e `0003` antes de qualquer promoção; `CARE_ENABLED` segue ausente (T044).
- Passada com o dedo em telefone real (R-007) e a instabilidade do teste de teclado da entrada (004) a 768 px no CI.
