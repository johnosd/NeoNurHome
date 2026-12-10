# Handoff — 013-observacao-por-horario

## Contexto

- **Onde:** repositório NeoNurHome, branch `feature/cuidados`.
- **Stack:** FastAPI + PostgreSQL (psycopg 3) no servidor; React 19 + Vite no cliente; um contêiner no Cloud Run.
- **Próximo comando:** `/sdd-execute 013-observacao-por-horario`.
- **Backlog:** "Planejada", 0/23.
- **Mudanças em disco sem commit, que são a base desta tela** (R-005; executar por cima, sem reverter):
  - ajuste da 012 "observações da associação na Rotina": `notes` na linha e no detalhe, e o quadro `rt-obs`;
  - ajuste da 012 "Rotina compacta": situação em bolinhas, sem a coluna Período.

  Ambos estão no backlog, em Melhorias Ad-hoc, de 2026-12-10.

## O que a feature entrega

- **US1 (P1):** gestor e enfermeiro editam ou adicionam, no popup, uma observação **só deste horário**, que **substitui** a da associação ali. Salvar vazio ou o mesmo texto da associação volta à da associação. O cuidador só lê.
- **US2 (P1):**
  - só antes de concluir (Pendente, Atrasado, Em atendimento, inclusive com a reserva de outra pessoa, que não muda);
  - só hoje e ontem, dentro da janela da 012; dias futuros nunca, nem a pontual de amanhã;
  - rastro com antes e depois nos Logs; versão própria; reenvio idempotente.
- **FR-012 (regra de reuso de dados do usuário):** ao concluir ou marcar não realizado, fica gravada a orientação que valia (texto e origem `task` ou `assignment`).
- **US3 (P2):** a atividade pontual aceita a observação deste horário, sem "substitui".

## Leitura obrigatória, em ordem

1. `spec.md`: decisões do usuário em Clarifications.
2. `plan.md`: D-001 a D-009, Complexity Tracking (fotografia dentro do store) e R-001 a R-005.
3. `tasks.md`: 5 fases, T001 a T023.
4. `data-model.md`: migração `0006`, colunas, CHECKs e `care_task_notes`.
5. `contracts/note-api.md`: campos novos, a ordem das checagens da rota `/note` e os Logs.
6. `logic/note.md`: precedência, ordem do caso de uso e fotografia.
7. `quickstart.md`: cenário manual.
8. `.planning/memory/constitution.md` e `.planning/memory/dados-reuso.md`.
9. Protótipo aprovado: `.docs/prototipos/rotina-compacta/`, capturas 05 a 09 em `prints/`.

## Testes de contrato

- **Arquivos travados:**
  - `backend/tests/contracts/test_013_observacao_por_horario.py` (5 casos: 3 na Phase 2, 2 na Phase 3);
  - `backend/tests/contracts/task_note_fakes_013.py` (o fake que define o comportamento do store e dos Logs).
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_013_observacao_por_horario.py --basetemp=.test-tmp/<novo>`.
- **Integridade:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 013-observacao-por-horario`.
- **Travas de outras features que esta pode quebrar:** 012 (`complete`/`skip` ganham a fotografia; `notes` vira a efetiva), 009 (forma dos Logs), 010 e 011. Confira todas: `node scripts/check-contract-tests.cjs --slug <slug>`.

## Stubs criados

- `backend/app/care/task_models.py`:
  - `TaskRecord` ganhou `note`, `note_by_id`, `note_by_name`, `note_at`, `note_version=0`, `guidance_text` e `guidance_source`, todos com padrão no fim;
  - novos `NoteChange` e `GuidanceSource`.

  São definitivos: o fake travado os usa.
- `backend/app/care/models.py`: `"task_note_changed"` em `CareEventType`.
- Nada mais: a rota, o serviço, o PostgreSQL e a tela começam do zero.

## Armadilhas já mapeadas

- **O fake travado herda de um arquivo não travado.** Ele herda de `tests/care_task_fakes.py` (extensão da 012). Não mexa nessa extensão; se precisar, rode os contratos da 013 (R-002).
- **O Protocol travado da 012 não muda de assinatura.** `set_note`/`note_changes` entram depois da trava (D-006). A fotografia vai **dentro** de `complete`/`skip`/`undo_skip` do PostgreSQL, lendo `care_assignments.notes` (só a associação não excluída, R-004) no mesmo SQL.
- **`note_version` é separada de `version`** (D-005). A renovação da reserva grava `version`; usar `version` para a observação gera conflitos falsos.
- **Ordem da rota `/note`.** Perfil (antes do corpo) → corpo → reenvio → tarefa → `task-closed` → `window-closed` (inclui dia futuro) → versão → "nada muda" → grava. A versão vem antes do "nada muda".
- **`409 task-changed` traz `noteVersion`.** Não traz `version`; confira como `routes.py` monta a resposta do `CareError`.
- **Logs.** O antes e o depois vêm do `JOIN` com `care_task_notes` pelo `request_id`, e não de `care_events.detail`, que tem limite de 200 caracteres e é nulo em `task_*`.
- **Normalização.** É a mesma das observações da associação (`schedule._notes`): `" ".join(text.split())`, até 500.
- **A sessão da 004 expira com 30 minutos sem uso.** Depois de `clock.advance(days=…)`, faça um novo `login` (o contrato já faz).
- **Tarefas com o mesmo horário desempatam pelo `id` aleatório.** Compare sem ordem.
- **Tela.**
  - Uma versão do DOM por largura (`useMobile`), CSS no bloco `rt-` com classes próprias e `:where()`.
  - Nunca rode `biome check --write`/`biome format` na árvore toda.
  - O rascunho da observação fica só em memória.
- **E2E.** Use `at(390, 1440)` de `support.ts`, nunca `test.skip` por largura. O E2E de acesso regrava a evidência de outras features: restaure com `git checkout`.
- **Vitest.** Roda a partir de `J:\NeoNurHome` (drive maiúsculo), com `isolate: false`: cada arquivo limpa os stubs que criar.
- **`test_release_script.py`.** Precisa de `Git\usr\bin` no PATH; sem ele, falha por ambiente.

## Pendências do Analyze

- **A1 MEDIUM:** o SC-005 (320 px com texto a 200%, só por teclado) não está explícito na T020. Incluir no E2E da Phase 5 o editor a 320 px e 200% (ou estender o teste de acessibilidade da 012).
- **A2 LOW:** o SC-001 (até 30 s) só se mede manualmente. Registrar no `evidence.md` como recomendação, não gate.
- **A3 LOW:** R-002 (herança do fake não travado). Ficou registrado; não mexer em `care_task_fakes.py`.

## Gate de pronto

- 5/5 contratos da 013 e as travas 004, 009, 010, 011, 012 e 013 íntegras.
- `ruff check`/`format --check`, `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`.
- pytest inteiro com `TEST_DATABASE_URL`, com a conformidade sem pular.
- E2E de acesso inteiro.
- O quickstart.
- Docs no Polish: CLAUDE.md, README, `evidence.md` e a trava no `ci.yml`.
- A `0006` na prévia **só com autorização**, antes do push.
- O celular real é recomendação, não gate.
