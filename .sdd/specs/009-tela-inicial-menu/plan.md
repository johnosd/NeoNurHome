# Implementation Plan: Tela inicial com menu lateral, barra inferior no celular e Configurações (Contas, Perfis de acesso, Logs)

## Summary

A área da equipe (`/app/**`) ganha a moldura do wireframe `#admin`, aprovada em protótipo em 2026-12-08 (`.docs/prototipos/tela-inicial/`):

- **PC/tablet:** barra lateral (trilho de ícones de 768 a 1199 px; completa a partir de 1200 px) e topo com o contexto da tela e o chip do perfil.
- **Celular:** topo compacto, barra inferior Painel · Residentes · Mais e folha "Mais".
- **Tela inicial:** "Olá, {nome}" vira "Visão geral" (ações e total de ativos, sem dado de residente).
- **Configurações (só gestor):** reúne Contas (a tela de equipe atual), Perfis de acesso (a visibilidade atual) e **Logs**. Logs é tela e rota novas e junta, só para leitura, o registro de acessos (004) e o histórico de todos os residentes (006).

Sem migração, sem recurso de nuvem e sem dependência nova.

## Technical Context

- **Linguagem:** Python 3.14 (FastAPI, psycopg 3) e TypeScript (React 19, Vite). Sem dependência nova.
- **Armazenamento:** nenhum novo. Logs lê `access_audit`/`access_accounts` (0001) e `resident_history`/`residents` (0002) numa consulta `UNION ALL`. Os Protocols travados `AccessStore` (004) e `ResidentsStore` (006) **não mudam**; Logs tem Protocol próprio (`backend/app/logs/store.py`).
- **API:** `GET /api/logs` (novo, `contracts/logs-api.md`). A Visão geral usa `GET /api/residents` (existente) para o total e a permissão de cadastrar.
- **Largura:** `useMobile()`/`MOBILE_QUERY` da 008 (< 768 px); trilho × barra completa é só CSS (1200 px). jsdom sem `matchMedia` = PC.
- **Ícones:** traços do wireframe (casa, pessoas, prancheta, pílula, gota, relógio, engrenagem, sair, menu, ⌄, lupa, ＋) num módulo de ícones da área (`LineIcon` da 006 reaproveitado).
- **Marca:** `/brand/belotti-simbolo.png` (branco) colorido por `mask-image` com `--bl-bronze` + `site.institution.name`. Nenhum asset novo; nenhuma origem nova na CSP.
- **Testes:** Vitest + Testing Library (unit e contratos), pytest com fakes em memória (004/006/009) e PostgreSQL opcional (`TEST_DATABASE_URL`), Playwright do acesso (`test:e2e:access`, 390/768/1440).
- **Plataforma:** mesma imagem no Cloud Run. Na prévia, os residentes estão ligados; na produção, desligados (o menu e a Visão geral se adaptam).
- **Desempenho:** Logs pagina por cursor (50 por página). O volume esperado é de dezenas de eventos por dia. A consulta ordena por `at` sem índice próprio (R-003).
- **Constraints:**
  - Protótipo aprovado (FR-021, `evidence.md`). Qualquer outra mudança visual exige permissão (memória `estrutura-visual-aprovacao.md`).
  - O contrato 003-C02 da landing não é afetado.
  - Só dados fictícios.

## Decisões Invariantes

1. **Uma versão da moldura por largura, escolhida em JS** (`useMobile`). Nada é duplicado no DOM e escondido por CSS. No celular, a barra lateral não existe; no PC, a barra inferior e a folha não existem (logic/navigation.md).
2. **As regras do menu ficam numa função pura** (`features/access/menu.ts`): ordem, desabilitados, Configurações só para gestor, Residentes some quando desligado, item atual e quando mostrar a barra inferior. As telas só renderizam.
3. **Os itens desabilitados** (Cuidados, Medicação, Materiais, Histórico) **não têm `href`**, ficam fora do Tab, recebem `aria-disabled="true"` e são só acinzentados (sem "Em breve").
4. **Configurações = Contas (`/app/equipe`), Perfis de acesso (`/app/equipe/visibilidade`) e Logs (`/app/logs`).** As rotas existentes ficam onde estão. `/app/acessos` redireciona (replace) para `/app/logs?tipo=acessos`. O servidor continua decidindo quem acessa.
5. **A Visão geral nunca mostra dado individual de residente**, só a contagem dos ativos (mantém a 004 FR-021, decisão do usuário).
6. **Logs é só leitura.** Junta as duas tabelas por `(at, origem, id)` decrescente, com cursor opaco estritamente menor (logic/logs.md). Não cria registro novo nem migração.
7. **Os Protocols travados da 004 e da 006 não são tocados.** Logs tem `LogsStore` próprio, com o fake travado `logs_fakes_009.py`.
8. **No celular, "Sair" fica a um toque** (folha "Mais" e chip). No PC fica sempre visível no rodapé da barra lateral (emenda da 004 FR-018, só para o celular).
9. **O conteúdo das telas existentes não muda** (lista, cadastro, perfil, QR, contas, visibilidade, senha), além do que a spec pede:
   - título de Contas e de Perfis de acesso;
   - `ConfigTabs` no topo das três telas de Configurações;
   - Contas sem o atalho para a visibilidade;
   - Perfis de acesso sem o link "← Gestão da equipe".

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | `/api/logs` só para gestor, com 403/401 no servidor (contrato pytest 2). `detail` passa pelo filtro de `event_view` e `changes` por `mask_changes`. A Visão geral não exibe dado de residente (contrato Vitest 2). Os itens de Configurações escondidos na tela não substituem a recusa no servidor |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Módulo `app/logs` pequeno (store/postgres/service/routes/runtime), sem fornecedor novo. Regras de menu puras (`menu.ts`). Reaproveita `useMobile`, `LineIcon`, `Pager`, `AppLink` |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Divergências D1–D9 aprovadas (spec + `evidence.md`). Emendas da 004 (FR-018, FR-021) e da 008 (cabeçalho) registradas no fim (FR-022). Wireframe atualizado no fim. Perfis personalizados em Ideias Futuras |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos vermelhos e travados (3 Vitest + 2 pytest, mais o fake). E2E em 390/768/1440 e 200%. Celular real é recomendação no quickstart, não gate |
| V. Integridade, autoria e recuperação | OK | OK | Logs só lê tabelas que só aceitam inserção (gatilhos da 0001/0002). Nada é gravado; não há efeito a duplicar |

## Project Structure

```
backend/app/
  logs/__init__.py          # LogsSettings                                         [stub criado]
  logs/store.py             # LogQuery, LogCursor, LogEntry, LogsStore (Protocol)  [stub criado]
  logs/service.py           # LogsService.list, encode/decode_cursor               [stub criado]
  logs/postgres.py          # PostgresLogsStore (UNION ALL)                        [novo]
  logs/routes.py            # GET /api/logs                                        [novo]
  logs/runtime.py           # build_logs_runtime                                   [novo]
  access/routes.py          # /api/logs em invalid_request e access_guard; filtro de detail reutilizável [alterar]
  main.py                   # logs=LogsSettings; runtime e rotas                   [stub de assinatura criado]
backend/tests/
  contracts/test_009_tela_inicial_menu.py   # 2 casos                           [travado]
  contracts/logs_fakes_009.py               # fake do LogsStore                 [travado]
  test_logs.py                              # filtros, cursor, 422, desligado    [novo]
  test_logs_postgres.py                     # PostgresLogsStore (TEST_DATABASE_URL) [novo]
frontend/src/features/access/
  menu.ts                   # mainMenu, currentKey, currentSub, showBottomBar      [novo]
  icons.tsx                 # traços da moldura (reusa LineIcon)                   [novo]
  AppShell.tsx              # barra lateral, topo, chip, barra inferior, folha Mais [reescrever]
  HomePage.tsx              # Visão geral                                          [reescrever]
  ConfigTabs.tsx            # Contas · Perfis de acesso · Logs                     [novo]
  LogsPage.tsx              # Logs (substitui AuditPage)                           [novo]
  AuditPage.tsx             # removido (formatWhen/who migram para LogsPage)       [remover]
  AccountsPage.tsx          # h1 "Contas", ConfigTabs, sem atalho de visibilidade   [alterar]
  AccessApp.tsx             # /app/logs, /app/acessos → logs, props da moldura      [alterar]
  routes.ts                 # títulos novos; menu antigo sai                        [alterar]
  api.ts, types.ts          # logs(), LogEventView                                  [alterar]
frontend/src/features/residents/VisibilityPage.tsx  # h1 "Perfis de acesso", ConfigTabs [alterar]
frontend/src/styles/access.css      # moldura, barra, folha, chip, Logs           [alterar]
frontend/src/styles/residents.css   # .rs-fab acima da barra (--app-bottom-bar)   [alterar]
frontend/tests/
  contracts/009-tela-inicial-menu.test.tsx  # 3 casos                           [travado]
  unit/access-menu.test.ts                  # regras puras do menu              [novo]
  unit/access-shell.test.tsx                # chip, folha (Tab preso), leave guard, limited [novo]
  unit/access-home.test.tsx                 # falha da contagem, 503, notice    [novo]
  unit/access-logs-page.test.tsx            # filtros, ?tipo=, paginação, link  [novo; substitui access-audit-page]
  unit/access-app.test.tsx, residents-visibility.test.tsx  # textos novos       [alterar]
  e2e/access/shell.spec.ts                  # moldura em 390/768/1440 + capturas [novo]
  e2e/access/{session,manage,audit,residents,residents-mobile}.spec.ts, support.ts [alterar]
.github/workflows/ci.yml            # trava 009                                   [alterar]
.docs/design-system/wireframes/wireframes-casa-belotti.html  # V8 (FR-022)        [alterar]
.sdd/specs/004-acesso-equipe/spec.md, 008-residentes-celular/spec.md  # notas de emenda [alterar]
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Módulo `app/logs` com Protocol e fake próprios, ao lado dos stores da 004 e da 006 | Logs junta duas tabelas de dois módulos. Os Protocols da 004 e da 006 estão travados por fakes de contrato | Pôr o método no `ResidentsStore`/`AccessStore` exigiria editar fakes travados. Juntar na tela com duas chamadas paginadas quebraria a ordem e o cursor entre páginas |

## Estratégia de Testes

Prioridade: unitário → contrato → E2E → manual.

**Contratos travados** (5 casos; a trava conta os 3 Vitest e confere o SHA256 dos 3 arquivos, como na 008):

| Arquivo | Caso | Origem | Saída vermelha hoje |
| --- | --- | --- | --- |
| `frontend/tests/contracts/009-tela-inicial-menu.test.tsx` | `US1/AC1 AC2 AC3 AC4 AC5 FR-001 FR-002 FR-003 FR-004 FR-011: barra lateral na ordem do wireframe…` | US1, FR-001–004, FR-011 | `Unable to find role="navigation" and name "Navegação principal"` |
| idem | `US2/AC1 AC2 AC4 AC5 FR-012 FR-013 FR-014 FR-015: Visão geral com ações e total de ativos…` | US2, FR-012–015 | `Unable to find role="heading" and name "Visão geral"` |
| idem | `US3/AC1 AC2 AC3 AC4 FR-007 FR-008 FR-009 FR-011: no celular, barra inferior…` | US3, FR-007–009, FR-011 | `Unable to find role="navigation" and name "Navegação no celular"` |
| `backend/tests/contracts/test_009_tela_inicial_menu.py` | `test_fr004b_fr004c_us4_logs_reunem_acessos_e_residentes_em_ordem_com_filtros_e_paginas` | US4/AC1–3, FR-004b/c, SC-007; caso do mesmo instante nas duas tabelas | `assert 404 == 200` (rota inexistente) |
| idem | `test_fr004_fr004e_fr004f_constitution_i_so_gestor_e_residentes_desligados` | FR-004, FR-004e/f, Constitution I | `assert 404 == 403` |

Os dois casos pytest foram conferidos como **cumpríveis** com uma implementação descartável fora do repositório, em 2026-12-08: passaram. O fake travado `logs_fakes_009.py` é a referência de filtros e ordem.

Comandos:

```powershell
Set-Location J:\NeoNurHome
npm.cmd --prefix frontend test -- tests/contracts/009-tela-inicial-menu.test.tsx
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_009_tela_inicial_menu.py --basetemp=.test-tmp/<nome-novo>
node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu
```

Fora dos contratos, o executor escreve:
- **Menu (`menu.ts`):** sub-rotas marcando Residentes, Configurações e o subitem, barra inferior por rota e `limited`.
- **Moldura:** chip (abre, Esc, foco), folha (Tab preso, clique no fundo, link fecha), confirmação de saída nos links da moldura, troca de senha obrigatória sem menu, iniciais.
- **Visão geral:** falha da contagem com "Tentar novamente", aviso de senha alterada.
- **`LogsPage`:** `?tipo=`, filtros combinados, paginação, link do residente, sem residentes, 403/503.
- **Servidor:** `kind` inválido, datas, `limit`, `visibility_changed`, `detail` filtrado, cursor nas bordas e `PostgresLogsStore` com banco real.
- **E2E:** moldura em 390/768/1440, folha "Mais" pelo teclado, Logs ponta a ponta, 200%.

Manual: celular real (área segura) é recomendação.

Comandos-base:
- **Frontend:** `npm.cmd --prefix frontend test`, rodado de `J:\NeoNurHome` com letra maiúscula; `run typecheck`, `run lint`, `run build`.
- **Backend:** `.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>` (com `TEST_DATABASE_URL` para os testes de PostgreSQL); `ruff check backend`; `ruff format --check backend`.
- **E2E:** `cd frontend; npm.cmd run test:e2e:access` (porta 8767 ocupada → `E2E_ACCESS_PORT`).
- **Travas:** `node scripts/check-contract-tests.cjs --slug <001…009>`, todas.

Linha de base em 2026-12-08, antes de qualquer implementação: pytest com 384 passando e 43 pulados. Além dos 2 contratos 009, falham 3 testes de `test_release_script.py` (R-007 da 008, só no Windows). Typecheck e lint limpos.

## Estado Atual

| Área | Estado |
| --- | --- |
| Moldura PC/tablet (US1) | Pronta |
| Visão geral (US2) | Pronta |
| Celular (US3) | Pronto; falta conferir em aparelho real (recomendação) |
| Logs (US4) | Pronto (`GET /api/logs` e a tela) |
| Qualidade | 5 contratos verdes; travas 001–009 íntegras; E2E, pytest, Vitest e imagem verdes |
| Convergência | Fases 6 e 7 concluídas; commit `4582ff1` sem as correções delas |
| Publicação | Não publicado |

## Riscos e Decisões

- **R-001 (médio, testes):** testes não travados da 004/006/008 procuram textos e lugares que mudam:
  - "Olá, {nome}" e "Perfil: …" (`access-app.test.tsx`, `session.spec.ts`, `manage.spec.ts`, `audit.spec.ts`);
  - "Sair" dentro do `banner` (`support.ts` `logout`, `session.spec.ts`, `access-app.test.tsx`);
  - os links "Gestão da equipe", "Registro de acessos" e "Visibilidade dos campos";
  - `access-audit-page.test.tsx`.

  Mitigação: Resolvido: atualizados na fase de cada mudança. Nenhum era contrato travado.
- **R-002 (baixo):** o contrato do celular simula a largura com `matchMedia`, que responde verdadeiro a consultas `max-width`. Por isso `useMobile` precisa continuar usando `max-width` (regra já fixada pela 008). Resolvido: `MOBILE_QUERY` não mudou.
- **R-003 (baixo, desempenho):** Logs ordena por `at` nas duas tabelas sem índice de tempo, e criar um exigiria migração (mudança na nuvem). Volume atual: dezenas por dia. Mitigação: `LIMIT` com cursor. Rever se passar de dezenas de milhares de linhas.
- **R-004 (baixo):** `visibility_changed` fica no tipo "Residentes" de Logs, porque vem de `resident_history`. A descrição na tela é "Perfis de acesso: {perfil} passou a ver/deixou de ver {item}", como no protótipo aprovado. Resolvido: implementado em `logText.ts`.
- **R-005 (baixo, visual):** o protótipo aprovado mostra "Casa Belotti" na marca. O conteúdo publicado tem `institution.name = "Casa de Repouso Belotti"`, e um campo novo de nome curto mudaria o hash de aprovação da produção. Resolvido: o usuário escolheu `institution.name` ("Casa de Repouso Belotti") em 2026-12-08, no início da execução; pode quebrar em duas linhas na barra de 232 px.
- **R-006 (baixo):** a 008 mantém o topo próprio da tela do residente ("‹ Residentes", "Editar", ⋯) abaixo do topo da moldura. No celular o topo da moldura mostra só a marca, então o título não se repete. Resolvido: confirmado na convergência.
- **R-007 (baixo, ambiente):** no Windows, 3 testes de `test_release_script.py` falham antes de qualquer código (herdado da 008). Conferir no CI (Linux).
- **R-008 (baixo):** a trava conta só os casos Vitest; os casos pytest e o fake entram por SHA256 (igual à 008).
- **R-010 (baixo, testes):** o contrato US2 guarda o primeiro `main` que aparece; a espera "Verificando o acesso…" era um `main` próprio, descartado em seguida. Resolvido: a espera passou a ser um `div` (sem mudança visual); o contrato não foi tocado.
- **R-011 (médio, visual):** com a barra lateral, a tabela de Contas passou a rolar a página em 1024 px com texto a 200 %. Resolvido: a tabela rola no próprio quadro (`.table-scroll`). Perfis de acesso (320/390 px) e o filtro de Contas (320 px a 200 %) já rolavam antes; corrigidos a pedido do usuário.
- **R-012 (médio, visual):** em telas baixas (notebook, tablet deitado) o "Sair" do rodapé saía da tela (FR-011). Resolvido: menu compacto abaixo de 760 px de altura e rodapé fixo, coberto pelo E2E `FR-011`.
- **R-013 (médio, acessibilidade):** com o texto ampliado, campos de Logs, rodapé da barra, barra do celular e abas cortavam texto; o teste de SC-002 só mede rolagem. Resolvido: CSS em unidades que acompanham o texto e verificação de corte no E2E.
- **R-014 (médio, trava):** o CI de `4ff72e0` falhou com `SHA256 divergente` em `test_009_tela_inicial_menu.py`: o hash foi gravado sobre o arquivo com CRLF no disco (Windows) e o Git o guarda com LF. Resolvido: com aprovação do usuário (2026-12-08), só esse SHA-256 foi regravado; o conteúdo do teste não mudou (igual byte a byte ao do commit).
- **R-009 (baixo, escopo):** a spec dizia que Contas já tinha "editar" e "bloquear"; não há essas ações no código. Resolvido: o usuário decidiu manter as ações atuais ("editar" = Alterar perfil, "bloquear" = Desativar); texto da spec corrigido e edição de nome/usuário em Ideias Futuras.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-08 | Phase 0 | Linha de base, trava no CI; decisões de Contas e do nome da marca | Nenhuma |
| 2026-12-08 | Phase 1 (US1) | Barra lateral, topo, chip e abas de Configurações; contrato US1 verde | Celular na Phase 3 |
| 2026-12-08 | Phase 2 (US2) | Visão geral; contrato US2 verde | Desenho do celular na Phase 3 |
| 2026-12-08 | Phase 3 (US3) | Barra inferior, folha "Mais" e ＋ acima da barra | 200 % e celular real na Phase 5 |
| 2026-12-08 | Phase 4 (US4) | `/api/logs`, `LogsPage`; 5 contratos verdes | Sem seletor "Por página" em Logs |
| 2026-12-08 | Phase 5 (Polish) | E2E, gate completo, emendas, wireframe V8 | Celular real; CI no Linux |
| 2026-12-08 | Phase 6 (Convergência) | "Sair" em telas baixas, Perfis sem residentes, filtros de Logs, SC-001 | Evidências 001–008 por restaurar |
| 2026-12-08 | Phase 7 (Convergência) | Texto cortado com letra ampliada; data em 1200 px e abas em 320 px | Evidências 004–008 por restaurar |

PRÓXIMO: `/sdd-converge 009-tela-inicial-menu`; commit e publicação só com autorização.

## Arquivos Principais

- `frontend/src/features/access/{menu.ts,AppShell,Sidebar,ProfileChip,ConfigTabs,AppLink,icons}.tsx`
- `frontend/src/features/access/HomePage.tsx` e `AccessApp.tsx`
- `frontend/src/features/access/MobileNav.tsx`
- `frontend/src/styles/access.css`
- Phase 4: `backend/app/logs/` e `LogsPage.tsx`

## Cuidados para Retomada

- E2E local sobrescreve as evidências de 001–008. Se já houver mudanças não commitadas nelas, faça cópia antes e restaure depois; `git checkout` apagaria o que havia.
- A porta 8767 estava ocupada por outro servidor; use `E2E_ACCESS_PORT`.

- No Git Bash, não redirecione `< /dev/null` num comando que usa heredoc como entrada (o `python -` vira interativo e trava).

- `AppLink` mora em `AppLink.tsx`; `AppShell` só o reexporta para as telas antigas.
- No lint do CSS (Biome), seletores `.x a:hover` geram `noDescendingSpecificity`; use classes próprias.

## Resultado Final

Convergida em 2026-12-08, depois de duas rodadas de lacunas (Phases 6 e 7).

**Construído:** a moldura da área da equipe (barra lateral, topo com o perfil; no celular, barra Painel · Residentes · Mais e folha "Mais"), a Visão geral só com a contagem de ativos, Configurações (Contas, Perfis de acesso, Logs) e `GET /api/logs`, só leitura e só para o gestor. Sem migração, dependência ou recurso de nuvem novo. Wireframe de referência na V8; emendas na 004 e na 008.

**Diferente do plano original:**
- A moldura ficou dividida em `AppShell`, `Sidebar`, `ProfileChip`, `MobileNav` e `AppLink`; textos de valores do histórico em `residents/values.ts`; o filtro de `detail` em `access/models.public_detail`.
- A espera "Verificando o acesso…" deixou de ter `main` próprio (R-010).
- Contas mantém as ações atuais (sem editar nome nem bloqueio manual).
- A marca usa "Casa de Repouso Belotti".
- Sem residentes, "Perfis de acesso" some e o endereço dele leva a Contas; a Visão geral diz "Boas-vindas à área da equipe.".
- Logs mostra 50 eventos por página, sem seletor de tamanho, e filtra pessoa por lista; "— → usuário" na entrada recusada.
- SC-001 ajustado: 2 cliques no PC para Perfis de acesso, Logs e Alterar senha.
- Telas baixas: menu compacto abaixo de 760 px de altura. Texto ampliado: campos, rodapé, barra e abas sem corte. Rolagens laterais anteriores à 009 em Contas e Perfis de acesso, corrigidas a pedido do usuário.

**Última evidência:** contratos 3/3 Vitest e 2/2 pytest; travas 001–009 íntegras; Vitest 304/304; E2E da área 78 passam e 21 pulados por largura. Feitos na Phase 5, antes das Phases 6 e 7 (que só mudaram o frontend): pytest com PostgreSQL (447 passam, 3 falhas só no Windows), E2E da landing 54/54 e smoke da imagem.

**Em aberto:** correções das Phases 6 e 7 sem commit; celular real; CI no Linux (R-007); prévia não publicada; desempenho de Logs sem índice (R-003); a trava só conta os casos Vitest (R-008). Cosmético: a 200 % as iniciais passam 3 px do círculo.

Publicação (2026-12-08): prévia com o commit `496bb4d` (CI 48177651490). Passam a resolvidos o commit das Phases 6 e 7 e o CI no Linux (R-007); seguem em aberto o celular real, a produção, R-003 e R-008.
