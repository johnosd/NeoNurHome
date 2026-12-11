# Handoff para execução — 014 Painel de rotinas na Visão geral

## Contexto

- Repositório `J:\NeoNurHome`, branch `feature/cuidados`. Stack: Python 3.14/FastAPI + React/TypeScript/Vite, imagem única.
- Próximo comando: `/sdd-execute 014-painel-rotinas-visao-geral`. Status no backlog: **Planejada**.
- Arquivos novos sem commit (nada foi commitado): `.sdd/specs/014-…/`, `backend/tests/contracts/test_014_painel_rotinas_visao_geral.py`, `.docs/prototipos/visao-geral-rotinas*/` e a linha 014 em `.planning/backlog.md`. Nenhuma linha de código da aplicação existe ainda.

## O que a feature entrega

- **US1 (P1):** painel "Rotinas" na Visão geral com quatro números (Feitas, Abertas, Em atraso, Não realizadas), etiqueta de veredito e **um** gráfico de colunas por hora. Cálculo todo no servidor.
- **US2 (P1):** com o painel, **sai o "Localizar residente"**; "Cadastrar residente" e "Residentes ativos" ficam. **Só com Cuidados e residentes ligados**; desligado, a tela é a da 009 (contrato travado intacto).
- **US3 (P2):** atualização a cada 60 s só com a aba visível; falha mantém os números antigos.
- **US4 (P2):** filtro Hoje | Ontem e aviso "N de ontem ainda em atraso" (que troca para Ontem).
- **US5 (P2):** tocar no número destaca a situação; tocar na coluna mostra o detalhe da hora; uma parada de Tab no gráfico.
- **US6 (P2):** "Abrir a Rotina" leva ao dia mostrado, filtrado por Atrasados quando há atraso (a Rotina passa a ler `?data=` e `?mostrar=`).

## Leitura obrigatória, em ordem

1. `spec.md` (FR-001…FR-024, clarificações de 2026-12-11).
2. `plan.md` (Decisões Invariantes D-001…D-010, riscos R-001…R-008, estratégia de testes).
3. `tasks.md` (T001–T031, 7 fases).
4. `contracts/summary-api.md` (formato exato da resposta e do erro).
5. `logic/summary.md` (pseudocódigo do servidor e regras do estado do painel).
6. `quickstart.md`.
7. Protótipo `.docs/prototipos/visao-geral-rotinas-v3/index.html` (desenho aprovado; copie estrutura, classes e cores; **não** copie os números fictícios nem a caixa "Só do protótipo").
8. `.planning/memory/constitution.md`, `dados-reuso.md`, `estrutura-visual-aprovacao.md`.

## Testes de contrato

- Arquivo travado: `backend/tests/contracts/test_014_painel_rotinas_visao_geral.py` — **4 casos**, Phase 1.
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_014_painel_rotinas_visao_geral.py --basetemp=.test-tmp/<novo-nome> -q`.
- Integridade: `node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral` (esperado "Trava íntegra: 4/5 casos; 1 arquivos").
- Estado de hoje: 4 vermelhos, todos `404` na primeira chamada de `/api/care/routine/summary`. Foram provados verdes com uma implementação descartável (já revertida), então o formato do contrato é realizável.
- Travas de outras features que esta pode quebrar: **009** (`frontend/tests/contracts/009-tela-inicial-menu.test.tsx` exige "Localizar residente" e `/2\s*Residentes ativos/` com a sessão **sem** `modules`; por isso tudo é sob `careOn`), 012 e 013 (`/api/care/routine` e tarefas: não mude `routine()`).
- **Não há contrato de frontend** (a trava aceita um runner; justificativa no `plan.md`).

## Stubs criados

Nenhum. A rota ainda não existe de propósito (o vermelho é o 404).

## Armadilhas já mapeadas

- **Contrato 009:** `HomePage` precisa ter `careOn` com padrão `false` e não mudar nada nesse caso; `access-home.test.tsx` e o contrato rodam sem a prop.
- **Fakes:** o contrato usa `InMemoryNoteTaskStore` (013, travado) e `tests/care_task_fakes.py` (NÃO travado, mas usado pelo 013: não altere sem rodar os contratos 013).
- **Sessões:** expiram com 30 min parados; testes com `FakeClock` longo precisam logar de novo.
- **Geração das tarefas:** associação criada às 09:00 só gera tarefas com horário depois dela; o contrato cria na segunda e lê na terça (27 h depois).
- **Ordem das rotas:** declare `/routine/summary` junto de `/routine` e `/routine/options`; confira que nenhuma rota `/{...}` a captura.
- **Erro do `day` inválido:** `CareError("invalid-field", field="day", reason="invalid")` → 400 (como `date` em `routine()`).
- **Fuso:** hora do gráfico = `local_now(task.scheduled_at).hour`; "agora" e os dias sempre pelo relógio injetado (`self.clock()`), nunca `date.today()`.
- **Vitest:** rodar de `J:\NeoNurHome` (J maiúsculo) e com `isolate: false`: limpe timers falsos, `visibilityState` e stubs de `fetch` no `afterEach`.
- **CSS:** use `:where()` no bloco `rp-` (descending specificity); `font-variant-numeric: lining-nums` nos números grandes (D-010).
- **Biome:** nunca `biome check --write`/`format` na árvore; só `lint`.
- **E2E:** `test:e2e:access` sobrescreve `.sdd/specs/004-acesso-equipe/e2e-results.json`: restaurar com `git checkout`. Novo teste com `at(390, 1440)`, no fim de `care-routine.spec.ts`; porta 8767 (`E2E_ACCESS_PORT` se ocupada).
- **Cloud:** nada de nuvem nesta feature (sem migração, sem recurso); qualquer publicação precisa de autorização.

## Pendências do Analyze

- **A-01 (MEDIUM, tratada):** `pause` (FR-018) não está nos contratos; coberta pela T004b e pelo teste do componente (T013).
- **A-02 (LOW):** SC-001 (conferência de 5 segundos com 3 pessoas) é manual e só depois do preview; está em T028.
- **A-03 (LOW):** a duração atual da suíte E2E não foi medida no plano; medir em T027.
- **A-04 (LOW):** pastas `visao-geral-rotinas/` (v1) e `visao-geral-rotinas-v2/` são protótipos descartados e estão fora do commit; o usuário decide apagar ou guardar.

## Gate de pronto

- Contratos 014 (4/4) verdes e travas 014 e 009 íntegras.
- `pytest backend/tests`, `ruff check backend`, `ruff format --check backend`, `npm.cmd --prefix frontend run typecheck`, `lint`, `npm.cmd --prefix frontend test`, `build`, E2E `test:e2e:access`.
- `quickstart.md` cumprido nas três larguras (390, 768, 1440), Cuidados ligado e desligado.
- Docs no Polish: item 14 do `CLAUDE.md`, `.planning/backlog.md`, `evidence.md`.
- A passada em celular real é recomendação (como nas 008/009), não gate; não publicar sem autorização do usuário.
