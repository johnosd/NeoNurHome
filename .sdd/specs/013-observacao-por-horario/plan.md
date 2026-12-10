# Implementation Plan: Observação por horário na Rotina

## Summary

Gestor e enfermeiro passam a criar, mudar ou remover, no popup de um atendimento da Rotina (012), uma **observação só deste horário**. Ela substitui a observação da associação (011) apenas naquele atendimento.

**Abordagem:**

- **Colunas novas em `care_tasks`** (`note`, autor, momento e `note_version`), uma tabela só de anexar `care_task_notes` para o rastro e um evento `task_note_changed` em `care_events` (Logs).
- **Nova ação** `POST /api/care/tasks/{id}/note`, com permissão por perfil antes de ler o corpo, `requestId` idempotente e versão otimista própria.
- **`notes` na linha e no detalhe** passa a ser a observação **que vale** (a deste horário ou a da associação), e entra o campo `taskNote`.
- **Fotografia da orientação (FR-012):** ao concluir ou marcar não realizado, `guidance_text`/`guidance_source` ficam gravados, dentro da mesma transação do store.
- **Tela:** o quadro do popup ganha "Editar" e "Adicionar observação para este horário", conforme o protótipo aprovado `.docs/prototipos/rotina-compacta/` (capturas 05 a 09).

## Technical Context

- **Linguagem:** Python 3.14 (sintaxe nova, ex.: `except A, B:`) e TypeScript estrito; React 19, Vite e Biome (o CI roda só `biome lint`).
- **Dependências:** as atuais, nenhuma nova.
- **Storage:** PostgreSQL, com pool psycopg 3 do acesso. Migração `0006_care_task_notes.sql` (data-model.md).
- **Testes:**
  - pytest: contratos travados com fakes; conformidade fake × PostgreSQL com `TEST_DATABASE_URL`;
  - Vitest (jsdom) nas telas;
  - Playwright `test:e2e:access`, com larguras por `at(...)`.
- **Plataforma:** contêiner único no Cloud Run; a prévia escala a zero e não tem agendador.
- **Fuso:** `America/Sao_Paulo`. "Agora" vem sempre do relógio injetado (`FakeClock`: 2026-12-07 12:00 UTC = segunda 09:00 local).
- **Performance:** a linha da Rotina passa a ler `note` da própria tarefa, na mesma consulta. As observações das associações já são lidas uma vez por associação (`_names`, 012). Sem consulta nova por linha. Meta SC-004 da 012 (até 2 s com 300 tarefas) mantida.
- **Restrições:**
  - CSP estrita, sem origem nova;
  - o módulo depende de `CARE_ENABLED` e de residentes ligados;
  - os contratos travados de 004, 009, 010, 011 e 012 não mudam;
  - só dados fictícios na prévia;
  - dados pensados para reuso (`.planning/memory/dados-reuso.md`).
- **Escala:** uma instituição, poucas edições por plantão.

## Decisões Invariantes

- **D-001 Onde vive a observação.** Ela é uma coluna da própria tarefa (`care_tasks.note`), e não uma entidade à parte. Uma tarefa tem no máximo uma observação deste horário. O histórico fica em `care_task_notes`, só de anexar.
- **D-002 Precedência.** Vale a observação deste horário, senão a da associação viva, senão nenhuma (logic/note.md). Um texto igual ao da associação não é guardado como substituição.
- **D-003 Quando pode editar.** Só com a situação gravada `pending` (Pendente, Atrasado e Em atendimento de qualquer pessoa), a janela da 012 aberta e o dia não posterior a hoje. A edição não mexe na reserva nem na situação.
- **D-004 Permissão.** Só gestor e enfermeiro (`actor.can_edit`), checado **antes** de ler o corpo (padrão D-006 da 012, sem Pydantic nas escritas).
- **D-005 Versão própria.** `note_version` separada de `version`. A renovação da reserva (que grava `version`) não pode gerar conflito para quem edita a observação, nem o contrário. `set_note` incrementa as duas.
- **D-006 Protocol travado.** O `TaskStore` (fake travado da 012) não muda de assinatura. `set_note`/`note_changes` entram no Protocol depois da trava, como `add_adhoc` (R-012 da 012). A fotografia acontece dentro do `complete`/`skip`/`undo_skip` do `PostgresTaskStore`. O fake travado da 013 (`task_note_fakes_013.py`) define o comportamento esperado.
- **D-007 Evento e rastro juntos.** `care_task_notes` e `care_events` são gravados na mesma transação, com o mesmo `request_id`. Os Logs fazem o `JOIN` pelo `request_id` para mostrar o antes e o depois. `care_events.detail` não é usado: ele tem limite de 200 caracteres e é nulo em `task_*`.
- **D-008 Reuso de dados.** A fotografia (`guidance_*`) guarda texto **e** origem, para relatórios e IA saberem qual orientação valia (FR-012). O rastro guarda autor, momento, antes e depois.
- **D-009 Tela.** O protótipo aprovado `.docs/prototipos/rotina-compacta/` (capturas 05 a 09) manda. O editor fica dentro do quadro do popup, numa versão do DOM por largura. Qualquer diferença do protótipo exige aprovação antes.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Perfil checado antes do corpo (D-004); `/api/care` já em `INTERNAL_API`; texto nunca ecoado em erro; contrato `us1_us2_..._constitution_i` (403 do cuidador com corpo quebrado) |
| II. Modularidade e fronteiras | OK | OK | Regra de precedência no serviço; store com Protocol + PostgreSQL; nenhum fornecedor novo; tela reaproveita o quadro do ajuste da 012 |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Fora: dias futuros, edição depois de concluir, lote, notificações. Estrutura de tela já aprovada (protótipo) |
| IV. Qualidade verificável | OK | OK | 5 contratos travados; conformidade fake × PostgreSQL; Vitest; E2E em 390 e 1440 |
| V. Integridade, autoria e recuperação | OK | OK | Rastro só de anexar com autor e antes/depois; `requestId` idempotente; versão otimista; fotografia no registro (D-008) |

Sem violação. Uma complexidade justificada (abaixo).

## Project Structure

```text
backend/
  app/
    care/
      models.py              # CareEventType + "task_note_changed"           [stub feito no planejamento]
      task_models.py         # TaskRecord.note*/guidance_*, NoteChange         [stub feito no planejamento]
      task_store.py          # Protocol: set_note, note_changes (depois da trava)
      task_postgres.py       # set_note; fotografia em complete/skip/undo_skip; colunas novas na leitura
      task_service.py        # set_note (caso de uso), notes efetiva, taskNote, noteVersion, canEditNote, guidance
      task_routes.py         # POST /api/care/tasks/{id}/note
      routes.py              # código 409 task-changed com noteVersion (se o mapeamento exigir)
    db/migrations/0006_care_task_notes.sql   # NOVO
    logs/postgres.py         # detail {before, after} em task_note_changed
  tests/
    contracts/test_013_observacao_por_horario.py, task_note_fakes_013.py   # TRAVADOS
    care_task_fakes.py       # sem mudança (base do fake da 013)
    test_care_task_notes.py  # NOVO: rotas e conformidade fake × PostgreSQL
    test_db_migrate.py       # versão esperada 6
frontend/
  src/features/
    care/routine/            # types.ts, api.ts, messages.ts, TaskDialog.tsx (quadro + editor), RoutinePage.tsx
    access/logText.ts        # frase de task_note_changed
  src/styles/care.css        # bloco rt- (editor da observação)
  tests/unit/ care-routine.test.tsx, access-log-text (se existir)
  tests/e2e/access/ care-routine.spec.ts (jornada estendida)
scripts/dev/seed-access-e2e.py   # esvazia care_task_notes
.docs/prototipos/rotina-compacta/   # protótipo aprovado (capturas 05 a 09)
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Fotografia da orientação dentro do `complete`/`skip` do store (lendo a associação no mesmo SQL) | FR-012: saber, para sempre, qual orientação valia. A observação da associação é sobrescrita na 011, sem histórico | Gravar a fotografia depois, numa segunda chamada: deixaria atendimento concluído sem fotografia se a segunda falhar. Mudar a assinatura de `complete`: quebra o fake travado da 012. Guardar histórico das observações da associação: muda a 011 inteira, fora do escopo |

## Estratégia de Testes

Prioridade: contrato e serviço (regras de permissão, situação, janela, versão, precedência e rastro) → conformidade fake × PostgreSQL → Vitest (quadro, editor e foco) → E2E (uma jornada) → manual (celular real, recomendado).

### Contratos travados

Arquivos: `backend/tests/contracts/test_013_observacao_por_horario.py` (5 casos), mais o fake `task_note_fakes_013.py`.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_013_observacao_por_horario.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 013-observacao-por-horario
```

Saída vermelha confirmada no planejamento (2026-12-10):

- `test_us1_fr001_fr003_fr004_fr005_observacao_so_neste_horario` → `KeyError: 'taskNote'` (a linha ainda não tem o campo).
- `test_us1_us2_fr002_fr011_constitution_i_quem_e_quando_pode_editar` → `KeyError: 'canEditNote'`.
- `test_us2_fr006_fr007_fr008_fr009_rastro_conflito_e_reenvio` → `404 {"error":"not-found"}` (a rota `/note` não existe).
- `test_fr010_fr012_orientacao_valendo_fica_no_registro` → `KeyError: 'guidance'`.
- `test_us3_observacao_na_atividade_pontual` → `KeyError: 'taskNote'`.

| Teste | Cobre |
| --- | --- |
| us1 | US1/AC1–AC4; FR-001, FR-003, FR-004, FR-005; SC-002 |
| us1_us2 | US1/AC5, US2/AC1–AC3; FR-002, FR-011; SC-003; Constitution I |
| us2 | US2/AC4–AC5; FR-006 a FR-009; SC-004 |
| fr010_fr012 | FR-010, FR-012 (regra de reuso de dados) |
| us3 | US3/AC1–AC2 |

**Travas de outras features que esta pode quebrar:**

- **012:** `notes` muda de sentido (passa a ser a efetiva). O contrato 012 não confere `notes`. `test_care_task_routes.py` (ajuste da 012) confere a da associação, e continua valendo sem observação deste horário. `complete`/`skip` ganham a fotografia, sem mudar a resposta já conferida.
- **009:** forma dos Logs: `detail` só nos eventos novos.
- **004/010/011:** nada muda.

### Comandos-base

Rodar a partir de `J:\NeoNurHome`, com o drive em maiúscula:

```powershell
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend scripts/dev; .\.venv\Scripts\python.exe -m ruff format --check backend scripts/dev
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; $env:E2E_ACCESS_PORT='8777'; npm.cmd run test:e2e:access -- care-routine.spec.ts
```

### E2E (recomendação de custo)

- **Uma jornada**, estendendo `care-routine.spec.ts`:
  - a enfermeira edita a observação de um horário;
  - o cuidador vê o texto sem "Editar";
  - o evento aparece nos Logs.
- **Larguras:** `at(390, 1440)`, porque o popup vira tela cheia no celular (outro DOM). Permissões, janela e precedência ficam nos contratos e no Vitest, não no E2E.
- **Foco e teclado:** no Vitest (Editar → foco no campo; Cancelar e Salvar → foco de volta).

## Estado Atual

| Área | Estado |
| --- | --- |
| Servidor | Pronto: `0006`, store, caso de uso `set_note`, rota `/note`, visões (`notes` efetiva, `taskNote`, `noteVersion`, `canEditNote`, `guidance`) e Logs com antes, depois e o dia e horário do atendimento (T025) |
| Telas | `TaskNoteBox` no popup, conferido com o protótipo nas capturas do E2E; popup corrigido a 320 px com texto a 200% (R-007) |
| Testes | Contratos 013 5/5; servidor 795; Vitest 598; E2E de acesso inteiro 87/87 em 4,4 min |
| Banco | `0006` nos bancos locais e na prévia (`neonurhome_preview`, 2026-12-10, autorizada); produção sem `0002` a `0006` |

## Riscos e Decisões

- **R-001** A partida recusa esquema desatualizado. Com a `0006` no código, a imagem da prévia só sobe depois de aplicá-la no banco da prévia (`infra/db.ps1 -Environment preview -Migrate`, **com autorização**). Na produção, `0002` a `0006` antes de qualquer promoção.
- **R-002** Resolvido: (confirmado na convergência de 2026-12-10) O fake travado da 013 herda de `tests/care_task_fakes.py` (extensão **não travada** da 012). Mudar essa extensão pode mudar o comportamento do fake travado sem a trava acusar. Mitigação: não mexer na extensão nesta feature. Qualquer mudança nela roda também os contratos da 013.
- **R-003** Resolvido: (confirmado na convergência de 2026-12-10) `notes` passa a ser a observação efetiva. A tela do ajuste da 012 já mostra `notes`; o título do quadro depende de `taskNote`. Esquecer o `taskNote` na previsão (`id: null`) quebra a tela no dia seguinte. Cobrir na previsão.
- **R-004** Resolvido: (confirmado na convergência de 2026-12-10) A fotografia lê a associação **não excluída**. Concluir uma tarefa cuja associação foi excluída (em atendimento no momento da exclusão) fotografa só a observação deste horário, se houver. O fake faz o mesmo.
- **R-005** Resolvido: (confirmado na convergência de 2026-12-10) O ajuste "Rotina compacta" e o das observações da associação (2026-12-10, sem commit) são a base desta tela. Executar a 013 por cima deles, sem reverter.
- **R-006** Resolvido: (2026-12-10, emenda aprovada pelo usuário; trava regravada) O contrato `us2` filtra os Logs por residente, mas o fake de Logs da 010 (travado) descarta os eventos de cuidados com esse filtro: erro do planejamento. O `InMemoryLogsStore013` passou a aplicar o filtro também aos eventos de cuidados, como o PostgreSQL já faz. O teste não mudou.
- **R-007** Resolvido: (2026-12-10, T024) O corpo do popup da Rotina (`.rt-dbody`, 012) era uma grade com coluna `auto`. A 320 px com texto a 200%, a largura mínima do campo de texto alargava a coluna além da tela, e o X ficava parcialmente fora. A coluna passou a `minmax(0, 1fr)`, no popup e no editor da observação. O E2E da 013 confere o editor a 320 px e 200%, só por teclado.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-10 | Phase 1 | `0006`, Protocol, `PostgresTaskStore` (`set_note`, `note_changes`, fotografia), conformidade 10/10 | Phase 2 (rota e visões) |
| 2026-12-10 | Phases 2 e 3 | Caso de uso, rota, visões, Logs, `guidance`; emenda R-006 no fake de Logs (aprovada); contratos 5/5; servidor 792 | Phase 4 (telas) |

| 2026-12-10 | Phase 4 | `TaskNoteBox`, tipos/API, CSS, frase de Logs; Vitest 582 | Phase 5 (seed, E2E, docs, CI, `0006` na prévia com autorização) |

| 2026-12-10 | Phase 5 | Seed, E2E da 013 (390/1440, 320 px e 200%), T024 (coluna do popup), CI e docs; E2E de acesso inteiro 84/84 | T022: `0006` na prévia (autorização) |

| 2026-12-10 | Phase 5 (T022) | `0006` aplicada em `neonurhome_preview` com autorização; feature Implementada | Push para `main` e `sdd-converge` |

| 2026-12-10 | Publicação na prévia (T026) | Commit `4edacf0`, run `48602959214`, revisão `neonurhome-preview-00024-2cc`, com a `0006` aplicada antes; correção do CI em `frontend/tests/setup.ts` | Phase 6 |

| 2026-12-10 | Phase 6 (T025 a T027) | Logs com o dia e o horário do atendimento, em campo opcional fora de `detail`; servidor 795, Vitest 598, E2E 87/87 | Nova passada do `sdd-converge` |

| 2026-12-10 | Phase 7 e convergência | Observação visível na cancelada (decisão do usuário), contrato da API corrigido; terceira passada sem achados | Commit e push para a prévia (autorização) |

PRÓXIMO: nenhum na feature. Commit e push com autorização.

## Arquivos Principais

- `backend/app/db/migrations/0006_care_task_notes.sql`
- `backend/app/care/task_store.py`, `task_postgres.py`, `task_models.py`
- `backend/app/care/task_service.py` (`set_note`, visões), `task_routes.py`, `backend/app/logs/postgres.py`, `store.py` e `service.py` (campo `task`)
- `frontend/src/features/care/routine/TaskNoteBox.tsx`, `TaskDialog.tsx`, `types.ts`, `api.ts`; `frontend/src/features/access/logText.ts`; `frontend/tests/unit/care-routine.test.tsx`
- `backend/tests/test_care_task_notes.py`; contratos `backend/tests/contracts/test_013_observacao_por_horario.py`, `task_note_fakes_013.py`

## Cuidados para Retomada

## Resultado Final

Convergida em 2026-12-10, na terceira passada do `sdd-converge`.

**Construído:** gestor e enfermeiro criam, mudam ou removem no popup da Rotina uma observação que vale só naquele atendimento, antes de concluir, hoje e ontem. O rastro é só de anexar e aparece nos Logs com o dia e o horário do atendimento, o texto anterior e o novo. O registro guarda a orientação que valia ao concluir ou marcar não realizado.

**Diferenças do plano original:**

- O quadro virou o componente `TaskNoteBox.tsx`, em vez de ficar dentro de `TaskDialog.tsx`.
- Os Logs ganharam o campo opcional `task {date, time}`, fora de `detail` (T025).
- A cancelada mostra a observação só para leitura (T028), como a spec pede. Isso substitui a regra do protótipo `rotina-observacao`.
- No celular, o popup deixou de ser tela cheia e virou uma folha que sobe de baixo, por um ajuste posterior da 012 aprovado pelo usuário (`rotina-celular`).
- O fake de Logs foi emendado (R-006), com aprovação e trava regravada.

**Limite conhecido, dentro do que a spec pede:** a tela de um registro concluído mostra a observação atual da associação, e não a fotografia (`guidance`). Se a associação mudar depois, o texto exibido muda, embora o guardado continue certo. Mostrar a fotografia é uma melhoria possível (FR-012 só exige guardar).

**Em aberto:** R-001 (produção sem `0002` a `0006`). SC-001 e celular real são recomendação, não gate.
