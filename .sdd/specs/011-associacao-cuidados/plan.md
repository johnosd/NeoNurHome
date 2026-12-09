# Implementation Plan: Associação e agendamento de cuidados no residente

## Summary

Cada residente passa a ter, no perfil, a seção **Cuidados**. Ali gestor e enfermeiro associam modelos do catálogo (010) ao residente, com vigência, observações e um ou mais **agendamentos** (todos os dias, dias da semana, dias do mês ou data única, cada um com até 12 horários exatos). Há no máximo uma associação por residente × modelo. A associação guarda a versão do modelo e só muda de versão por ação explícita. Pausar, retomar, encerrar, reabrir e excluir completam o ciclo de vida. A tela mostra o resumo em frase e os próximos 5 horários, calculados no fuso da casa. O catálogo passa a mostrar "usado por N residentes" e recusa excluir modelo usado; o menu Cuidados perde a barra de abas. Todas as alterações vão para Configurações › Logs, com o residente.

Abordagem: um store novo (`AssignmentStore`, Protocol congelado por um fake travado) ao lado do `CareStore` da 010, que **não muda de assinatura**. Os eventos vão para o mesmo `care_events` (mesma idempotência e mesma origem `care` em Logs). As regras de recorrência são uma função pura no servidor, espelhada na tela e conferida pela mesma fixture (padrão 008/010).

## Technical Context

- **Linguagem/versão:** Python 3.14 (sintaxe nova, ex.: `except A, B:`), TypeScript estrito; React 19, Vite.
- **Dependências:** as atuais. **Nenhuma nova** (sem biblioteca de recorrência ou datas: `zoneinfo` da stdlib no servidor, `Intl` no navegador).
- **Storage:** PostgreSQL (Cloud SQL), pool assíncrono psycopg 3 do acesso. Migração nova `0004_care_assignments.sql`.
- **Testes:** pytest (contratos travados, conformidade fake × PostgreSQL com `TEST_DATABASE_URL`), Vitest (jsdom), Playwright `test:e2e:access` (390/768/1440).
- **Plataforma:** contêiner único no Cloud Run (prévia e produção), FastAPI servindo o build do Vite.
- **Fuso:** `America/Sao_Paulo` fixo (Brasil sem horário de verão; ainda assim o cálculo usa `zoneinfo`, sem somar horas à mão).
- **Performance:** dezenas de residentes, poucos cuidados cada; listas sem paginação no perfil (limite natural: um por modelo).
- **Restrições:** CSP estrita sem origem nova; módulo ligado por `CARE_ENABLED` e dependente do módulo de residentes; dados só fictícios na prévia.
- **Escala:** uma instituição; sem concorrência alta, mas edição simultânea tratada por versão.

## Decisões Invariantes

- **D-001** Store próprio `AssignmentStore` (`backend/app/care/assignment_store.py`), congelado por `backend/tests/contracts/assignment_fakes_011.py`. O `CareStore` da 010 **não muda de assinatura**; `PostgresCareStore` passa a calcular `used` e a recusar exclusão de modelo com associação não excluída (`TemplateInUse`) por consulta à tabela nova.
- **D-002** Eventos das associações no **mesmo** `care_events` (colunas novas `resident_id`, `assignment_id`; tipos `assignment_*`). Um `request_id` é único entre catálogo e associações. Em Logs continuam `kind: "care"`, com `resident {id, name}` preenchido.
- **D-003** Uma associação não excluída por par residente × modelo (índice único parcial). A flexibilidade fica nos agendamentos (jsonb na própria associação, substituídos a cada gravação). Sem lote.
- **D-004** Estado e cálculo: `AssignmentState` é substituído inteiro a cada gravação, com versão otimista (`AssignmentConflict` → `409 assignment-changed {version}`). Situação, resumo e próximos horários vêm de **uma** função pura (`backend/app/care/schedule.py`), espelhada em `frontend/src/features/care/schedule.ts`; os dois rodam `backend/tests/fixtures/schedule_cases_011.json`.
- **D-005** Fuso da casa `America/Sao_Paulo`; "hoje" e "agora" vêm do relógio do acesso convertido para o fuso. Datas são `YYYY-MM-DD`, horários `HH:MM` (24 h), próximos horários `YYYY-MM-DDTHH:MM` locais, sem fuso no texto.
- **D-006** A versão do modelo fica presa na associação (`template_version`) e só muda por `update-version` (FR-019/FR-021).
- **D-007** Permissão checada **antes** de olhar o corpo: as rotas de escrita leem o JSON só depois de confirmar gestor/enfermeiro (o contrato manda 403 mesmo com corpo inválido). Sem modelos Pydantic de corpo nas escritas.
- **D-008** Residente arquivado: leitura continua (o perfil mostra os cuidados), escrita recusada com `409 resident-archived`; nada é apagado. Módulo de residentes desligado: `503 residents-unavailable`; módulo de cuidados desligado: `503 care-unavailable`.
- **D-009** A seção vive no perfil do residente (`ResidentProfilePage`); o editor é uma subtela `/app/residentes/<id>/cuidados/novo` e `/app/residentes/<id>/cuidados/<aid>`, sem barra inferior no celular. Uma versão no DOM por largura (padrão 008/009/010).
- **D-010** O menu Cuidados abre direto o catálogo; sai `CareTabs` (substitui FR-003 da 010). O nome do item fica em aberto até o protótipo (spec FR-004).
- **D-011** Gate visual: protótipo HTML navegável + PNG em 390/768/1440 da seção no perfil, do editor de associação (com vários agendamentos) e do catálogo sem abas, aprovado antes de qualquer task de UI.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Permissão no servidor antes do corpo (D-007); `/api/care` já em `INTERNAL_API` (Origin, `no-store`); só o vínculo residente × cuidado, sem resultado clínico; contrato `test_us3_..._constitution_i_...` |
| II. Modularidade e fronteiras | OK | OK | Store novo com Protocol + Postgres + serviço puro; regra de recorrência pura e espelhada; nenhum fornecedor novo |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Rotina, lote e exceções fora; mudanças na 010 (abas, regra de versão) registradas na spec; estrutura nova só com protótipo aprovado (D-011) |
| IV. Qualidade verificável | OK | OK | 5 contratos pytest travados, conformidade fake × PostgreSQL, fixture espelhada de recorrência, Vitest, E2E em 3 larguras com texto a 200% |
| V. Integridade, autoria e recuperação | OK | OK | Evento na mesma transação, registro só de anexar, idempotência por `requestId`, exclusão lógica, versão presa do modelo |

## Project Structure

```text
backend/
  app/
    care/
      __init__.py            # CareSettings (+ assignments)
      assignment_models.py   # NOVO: Schedule, AssignmentState, NewAssignment, AssignmentRecord
      assignment_store.py    # NOVO: Protocol congelado + exceções
      assignment_postgres.py # NOVO: PostgresAssignmentStore
      assignment_service.py  # NOVO: casos de uso (validação, situação, eventos)
      assignment_routes.py   # NOVO: /api/care/residents/{id}/assignments, /api/care/assignments/{id}
      schedule.py            # NOVO: parse/validação de agendamentos, situação, resumo, próximos
      models.py              # CareEvent (+ resident_id, assignment_id; tipos assignment_*)
      postgres.py            # used/TemplateInUse por associação
      service.py             # usedBy na visão do modelo
      runtime.py, routes.py
    db/migrations/0004_care_assignments.sql   # NOVO
    logs/postgres.py         # ramo care com residente
    main.py
  tests/
    contracts/test_011_associacao_cuidados.py, assignment_fakes_011.py  # TRAVADOS
    fixtures/schedule_cases_011.json            # NOVO
    test_care_schedule.py, test_care_assignment_store_conformance.py, test_care_assignment_routes.py  # NOVOS
frontend/
  src/features/
    care/   CatalogPage.tsx (sem CareTabs, usado por N), assignments/ (NOVO: ResidentCareSection,
            AssignmentEditorPage, ScheduleEditor, schedule.ts, api.ts, types.ts)
    residents/ResidentProfilePage.tsx (seção Cuidados)
    access/ AccessApp.tsx, menu.ts, routes.ts, logText.ts
  src/styles/care.css
  tests/unit/ care-schedule.test.ts, care-assignments.test.tsx (NOVOS)
  tests/e2e/access/ care-assignments.spec.ts (NOVO)
.docs/prototipos/cuidados-residente/   # NOVO (gate visual)
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Regra de recorrência espelhada no servidor e na tela | A tela mostra resumo e próximos horários enquanto se digita (FR-012), sem ida ao servidor a cada tecla; a Rotina vai usar a versão do servidor | Pedir a prévia ao servidor a cada mudança: rede a cada toque no celular e mais estados de erro; a fixture comum evita divergência |

## Estratégia de Testes

Prioridade: unitário (regra pura e fixture) → contrato/integração (API com fakes; conformidade PostgreSQL) → E2E (3 larguras) → manual (celular real, SC-001).

**Contratos travados** (`backend/tests/contracts/test_011_associacao_cuidados.py`, 5 casos; fake `assignment_fakes_011.py`):

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 011-associacao-cuidados
```

Saída vermelha confirmada no planejamento (2026-12-09):

- `test_us1_...associar_cuidado_com_horarios` → `404` em `GET /api/care/residents/{id}/assignments` (rota inexistente).
- `test_us2_...varios_agendamentos_mes_curto_e_repetidos` → `404 != 201` ao criar.
- `test_us3_...cuidador_so_consulta` → `KeyError: 'assignment'` (criação inexistente).
- `test_us4_...pausar_encerrar_excluir_e_conflito` → `KeyError: 'assignment'`.
- `test_us5_us6_...versao_do_modelo_uso_e_logs` → `KeyError: 'usedBy'` (catálogo sem contagem de uso).

Mapeamento: us1 → US1, FR-005/006/007/012/025; us2 → US2, FR-008/009/010/011/013; us3 → US3, FR-002/003/028, Constitution I; us4 → US4, FR-014 a 018 e 025, FR-027; us5_us6 → US5/US6, FR-019 a 023, FR-029.

Travas de outras features que podem quebrar: **010** (o serviço do catálogo ganha `usedBy`; `by_name(...) == {**vitals, ...}` continua valendo porque os dois lados vêm da API), **009** (Logs; ordem do menu), **006/008** (perfil do residente), **004**.

**Comandos-base** (de `J:\NeoNurHome`, drive em maiúscula):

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
| Servidor | Completo; 5/5 contratos; conformidade fake × PostgreSQL verde |
| Telas | Perfil com abas Cadastro \| Cuidados (ajuste aprovado), editor, ações, catálogo sem abas, Logs |
| Testes | pytest 674 (3 falhas antigas de ambiente em `test_release_script.py`), Vitest 527, E2E de acesso verde (011 com 12 casos) |
| Docs | CLAUDE.md, README, CI com a trava 011 |
| Banco | `0004` aplicada na prévia em 2026-12-09 (autorizada); produção sem `0002`/`0003`/`0004` |

## Riscos e Decisões

- **R-001** A partida recusa esquema desatualizado: com `0004` no código, a imagem da prévia só sobe depois de `infra/db.ps1 -Environment preview -Migrate` (autorização do usuário). Na produção, `0002`, `0003` e `0004` antes de qualquer promoção.
- **R-002** Resolvido: Fuso e "hoje": testes com `FakeClock` (2026-12-07 12:00 UTC = segunda 09:00 local). Um executor que usar `date.today()` ou UTC direto quebra os contratos. Sempre o relógio injetado convertido para `America/Sao_Paulo`.
- **R-003** Resolvido: Dia do mês 29 a 31 em mês curto vale o último dia; dois agendamentos no mesmo horário contam uma vez. É a parte mais fácil de errar: fixture com casos de fevereiro (bissexto e não) e de 30 dias.
- **R-004** Resolvido: As rotas de escrita não podem usar corpo Pydantic (o 422 viria antes do 403 do cuidador; D-007).
- **R-005** Resolvido: `PostgresCareStore.delete_template` e `used` passam a consultar `care_assignments`; os testes de conformidade da 010 continuam valendo (sem associação = não usado).
- **R-006** Resolvido: o nome do item de menu continua "Cuidados" (aprovado com o protótipo em 2026-12-09).
- **R-011** Resolvido: (2026-12-09) Ajuste aprovado pelo usuário: o perfil do residente ganha as abas Cadastro | Cuidados (abre em Cadastro). Substitui a seção "Cuidados" primeira e aberta da T016/D-009; SC-006 continua em 2 interações (aba + linha).
- **R-010** Resolvido: (2026-12-09) Os seletores CSS da 011 usam classes próprias (`care-day`, `care-kind`, `care-tchip-x`…) em vez de elemento, para o `biome lint` não acusar especificidade descendente (padrão da 010).
- **R-009** Resolvido: (2026-12-09) Com `resident_id` no ramo `care` dos Logs, o filtro por residente passa a incluir os eventos de associação (a limitação A4 do Analyze deixa de existir); os eventos do catálogo continuam sem residente.
- **R-007** Resolvido: O E2E do acesso regrava `.sdd/specs/004-acesso-equipe/e2e-results.json` e capturas de outras features: restaurar com `git checkout` depois. O seed do E2E precisa esvaziar `care_assignments` também.
- **R-008** (decisão do usuário, 2026-12-09) A **Rotina** (próxima feature) gera **tarefas gravadas** a partir dos agendamentos desta feature: cada horário vira uma tarefa salva (pendente, em atendimento, feita, não feita), com reserva que trava para outra pessoa e o formulário preenchido na versão presa do modelo. Saber quem está pendente é essencial. Por isso a 011 **não** guarda fotografia do estado nos eventos: o que estava previsto fica nas próprias tarefas. Impacto aqui: nenhum; a função de próximos horários (`schedule.py`) será a base da geração.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-09 | Phase 1 | T001 deltas do wireframe, T002 protótipo e capturas, T004 migração `0004`, T005 fixture | Aprovação do protótipo e do nome do menu (T003) |
| 2026-12-09 | Phase 1 (fim) + Phase 2 | T003 aprovado (menu "Cuidados"); `schedule.py`, serviço, rotas, fiação e store PostgreSQL; contratos us1–us4 verdes | Phase 3: testes de rotas (limites, corpo malformado, residentes desligados) |
| 2026-12-09 | Phases 3, 4 e 5 | Testes de rotas; `usedBy` no catálogo, `TemplateInUse` no PostgreSQL, Logs com residente; 5/5 contratos | Phase 6 (telas) |
| 2026-12-09 | Phases 6 e 7 | Telas, testes de tela, E2E nas 3 larguras com acessibilidade, docs, smoke da imagem; SC-002 da 009 corrigido (botão da seção quebra linha) | T025: migração `0004` na prévia (autorização) |
| 2026-12-09 | Phase 7 (T025) + Phase 8 | `0004` aplicada na prévia; CI corrigida (fixture lida em tempo de execução, run `48399627739` verde); abas Cadastro \| Cuidados no perfil | Teste instável `care.spec.ts:231`; commit e push do ajuste |
| 2026-12-09 | Phase 9 (convergência) | T030 "O que mudou" no aviso; T031 Recarregar no conflito; T032 instabilidade do teclado da 010 corrigida (espera a lista); suíte E2E cheia 132/132 | `sdd-converge` de novo |

PRÓXIMO: `sdd-converge 011-associacao-cuidados` de novo. Publicar na prévia (push para `main`) só com autorização.

## Arquivos Principais

- `frontend/src/features/care/assignments/` (`ResidentCareSection`, `AssignmentEditorPage`, `ScheduleEditor`, `schedule.ts`, `api.ts`, `types.ts`, `messages.ts`), `frontend/src/features/care/ActionDialog.tsx`, `CatalogPage.tsx`
- `frontend/src/styles/care.css` (bloco 011 no fim)
- `frontend/tests/unit/care-assignments.test.tsx`, `care-schedule.test.ts`; `frontend/tests/e2e/access/care-assignments.spec.ts`
- `backend/app/care/` (`schedule.py`, `assignment_*.py`), `backend/app/db/migrations/0004_care_assignments.sql`

## Cuidados para Retomada

- Nunca rodar `biome check --write` ou `biome format` na árvore inteira: o repositório não é formatado pelo Biome (a CI roda só `biome lint`). Em 2026-12-09 isso reformatou dezenas de arquivos e foi desfeito com `git checkout`.

- As ações de US4/US5 (pausar, retomar, encerrar, reabrir, atualizar versão, excluir) já estão no serviço (esqueleto `_change`): as Phases 3 e 4 são sobretudo testes complementares.

- Com a `0004` no código, todo banco local usado por servidor ou testes precisa de `python -m app.db.migrate` (a partida recusa esquema desatualizado); `neonur_test` e `neonur_dev` já migrados em 2026-12-09.
- O protótipo é capturado por um script Playwright com `locale: 'pt-BR'`; os campos de data nativos continuam `mm/dd/yyyy` no Chromium sem interface (nota em `evidence.md`).

## Resultado Final

Convergida em 2026-12-09 (segunda passada do `sdd-converge`, depois da Phase 9).

**O que foi construído**

- **Servidor (`backend/app/care/`):**
  - `schedule.py` é a única regra de validação, resumo, situação, próximos horários e sobreposição, sempre no fuso de São Paulo pelo relógio injetado; é espelhada em `schedule.ts` e os dois lados rodam a fixture `schedule_cases_011.json`.
  - O `AssignmentStore` (Protocol congelado pelo fake travado) tem a implementação `PostgresAssignmentStore`.
  - `AssignmentService` faz o ciclo de vida completo: criar, editar, pausar, retomar, encerrar, reabrir, atualizar versão e excluir. Tem versão otimista, `requestId` idempotente e residente arquivado só para leitura.
  - Em `assignment_routes.py`, a permissão é checada antes de ler o corpo.
  - A migração `0004` cria `care_assignments` e estende `care_events`.
  - O catálogo ganhou `usedBy`, `used` calculado por associação e `TemplateInUse` no PostgreSQL. Os Logs trazem o residente nos eventos `assignment_*`.
- **Telas (`frontend/src/features/care/assignments/`):**
  - Perfil do residente com abas Cadastro | Cuidados (abre em Cadastro). A aba Cuidados lista os cuidados com situação, resumo, aviso de versão nova com "O que mudou", próximos horários e as ações; o editor volta para ela.
  - Editor de associação com vários agendamentos, conferência ao vivo, aviso de sobreposição, erro com foco, aviso ao sair e conflito com "Recarregar".
  - `ActionDialog` é a janela de confirmação compartilhada.
  - Catálogo sem a barra de abas, com "Usado por N residentes" e exclusão de modelo em uso recusada.
- **Testes:**
  - 5 contratos pytest travados;
  - fixture comum ao servidor e à tela;
  - conformidade fake × PostgreSQL;
  - testes de rotas;
  - `care-assignments.test.tsx` (18 casos);
  - E2E `care-assignments.spec.ts` em 390/768/1440, com texto a 200%, teclado e alvos de 44 px.
- **Prévia:** a `0004` foi aplicada com autorização. A CI da branch está verde desde `6f7b34e`.

**Desvios em relação ao plano original**

- **Abas no perfil (R-011):** pedidas e aprovadas depois da Phase 7, substituem a "seção Cuidados primeira e aberta" (D-009/T016).
- **Ações antecipadas:** as ações de US4/US5 entraram já na Phase 2 (esqueleto `_change`); as Phases 3 a 5 viraram testes complementares, `usedBy` e Logs.
- **Filtro dos Logs (R-009):** o filtro por residente passou a incluir os eventos de associação, o que resolve a limitação A4 do Analyze.
- **CSS (R-010):** os seletores usam classes próprias para o `biome lint` ficar sem avisos.
- **Fixture no teste da tela:** passou a ser lida em tempo de execução, porque o build da imagem só copia `frontend/`.
- **Achados da primeira convergência:** o aviso de versão sem "O que mudou", o conflito sem "Recarregar" e o teste de teclado instável da 010 foram corrigidos na Phase 9.

**Continua aberto**

- R-001: a produção não tem `0002`, `0003` nem `0004`. Aplicar antes de qualquer promoção, com autorização.
- SC-001 no celular real: recomendado, manual.
- Publicação na prévia (push para `main`): depende de autorização.

