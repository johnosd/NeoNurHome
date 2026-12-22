# Handoff — 018-insumos-fechamento-mensal (sdd-plan → sdd-execute)

## Contexto

- **Repositório e branch:** `J:\NeoNurHome`, branch local `fix/017-convergencia` (igual a `origin/main` = `aff3a91` mais esta spec e este plano, **sem commit**). A 016 (adiada) está só no branch local `feature/medicacao`.
- **Stack:** FastAPI (Python 3.14) + React 19/TS/Vite num container, PostgreSQL 17.
- **Próximo comando:** `/sdd-execute 018-insumos-fechamento-mensal`, **depois** que o usuário aprovar o protótipo (Fase 0, T001).
- **Backlog:** "Planejada", 0/36.
- **Arquivos de código mudados no plano:** `backend/app/main.py` (parâmetro `supplies=` e stub `application.state.supplies_settings`), novo `backend/app/supplies/{__init__,models,store}.py`.

## O que a feature entrega

- **US1 (P1):** Materiais › Cadastro — gestor e enfermeiro cadastram materiais (nome, categoria, unidade, preço em centavos), reajustam com histórico, desativam; excluir só sem uso.
- **US2 (P1):** "Registrar material" no cartão do perfil (tela do QR) para **todos os perfis**, com o material da última troca já escolhido, quantidade 1, hora agora; aba "Materiais" no perfil.
- **US3 (P1):** Materiais › Fechamento do mês — por residente e material, manhã/tarde/noite/total, quantidade e **valor (custo da casa)**, filtros, dia a dia. É só consulta.
- **US4 (P2):** correção e anulação: autor até o fim do dia seguinte; gestor e enfermeiro sempre; anterior preservado.
- **US5 (P2):** atalho "Registrar material" na Rotina — **não** é tarefa nem muda a Rotina.
- Decisões do usuário que contrariam o óbvio: o **cuidador não vê preço nem valor** (o servidor omite); o menu continua "**Materiais**"; não há material agendado.

## Leitura obrigatória, em ordem

1. `spec.md` — 27 FRs, clarificações de 2026-12-21, fora de escopo.
2. `plan.md` — D-001 a D-011, riscos R-001 a R-006, estratégia de testes.
3. `tasks.md` — Fases 0 a 8, T001 a T036 (Fase 0 é gate).
4. `data-model.md` — `0009_supplies.sql`, tabelas, visão `supply_use_series`.
5. `contracts/supplies-api.md` — rotas, vistas, erros, regra de omitir dinheiro.
6. `logic/supplies.md` — ordem das checagens, período/dia, preço, correção, fechamento, eventos.
7. `quickstart.md` — cenário, desempenho, itens de publicação.
8. `.planning/memory/constitution.md` (1.3.0) e ADR-012.
9. Protótipo `.docs/prototipos/insumos/` (prints 01 a 10). No celular, criar = bolinha "+" e a linha só tem o ícone de editar (D-012, padrão do projeto).

## Testes de contrato

- **Travados:** `backend/tests/contracts/test_018_insumos_fechamento_mensal.py` (5 casos: us1 Fase 2, us2 Fase 3, us3 Fase 4, us4 Fase 5, fr022 Fase 7) e `backend/tests/contracts/supplies_fakes_018.py` (`InMemorySupplyStore`, a especificação do store).
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py --basetemp=.test-tmp/<novo>`
- **Trava:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 018-insumos-fechamento-mensal` (íntegra, 5/5). **Nunca edite** esses arquivos.
- **Vermelho hoje:** 404 das rotas ausentes (`assert 404 == 403` no us1; `404 == 201` ao criar material nos demais).
- **Travas de outras features em risco:** 010 (`modules` por igualdade → `supplies` só com o módulo ligado), 009 (Logs: o fake travado não conhece a origem nova), 004 (login sem `modules`).

## Stubs criados

| Arquivo | O que existe | Provisório |
| --- | --- | --- |
| `backend/app/supplies/__init__.py` | `SuppliesSettings(store, enabled)` | — |
| `backend/app/supplies/models.py` | dados puros completos (`ItemState`, `ItemRecord`, `NewUse`, `UseRecord`, `SupplyEvent`, limites, `Period`) | ajustar só sem quebrar o fake travado |
| `backend/app/supplies/store.py` | Protocol `SupplyStore` + exceções | congelado pelo fake travado |
| `backend/app/main.py` | `create_app(supplies=…)` guarda `application.state.supplies_settings` | **trocar** pelo runtime em `application.state.supplies` (T006) |

## Armadilhas já mapeadas

- **Dinheiro:** sempre centavos `int`; para o cuidador, **omitir** as chaves `priceCents`, `unitPriceCents` e `valueCents` (o contrato procura qualquer chave com "price" ou "valuecents" em qualquer profundidade). `permissions.canSeeValues` pode existir.
- **Período:** a noite de 00h–07h conta no **próprio dia** (contrato §3); nada de "plantão noturno pela data de início" aqui.
- **Preço:** é o do instante da **gravação**, mesmo num uso retroativo; o fechamento nunca usa o preço atual.
- **Correção:** a janela do autor é `hoje <= dia(used_at) + 1`, sobre a linha vigente; outro cuidador = 403; linha já substituída = `409 use-changed`; anulada não se corrige.
- **Sessão da 004:** expira com 30 min sem uso — depois de avançar o `FakeClock`, novo login (o contrato us4 já faz).
- **Logs:** origem nova `supplies` (rank 3) num `UNION ALL` em `logs/postgres.py`; não mexer no Protocol travado pela 009.
- **Ordem na partida:** montar depois de Residentes; a app recusa esquema desatualizado mesmo com o módulo desligado → a `0009` precisa estar na prévia antes do push (com autorização).
- **Numeração:** a 016 planeja `0008_access_schedules.sql`; esta é `0009`. Quando a 016 voltar, renumerar (R-002).
- **Front:** um DOM por largura (`useMobile`), nunca dois escondidos por CSS; Vitest só de `J:\NeoNurHome` com J maiúsculo; nunca `biome format` no projeto todo; o E2E de acesso sobrescreve capturas de 004 a 015 (restaurar com `git checkout`).
- **Perfil com 4 abas** no celular e a 200% (R-004).

## Pendências do Analyze

- A-01 (MEDIUM): o contrato us1 registra um uso, então só fica verde junto da Fase 3 (T014). Registrado na T011; não há o que corrigir.
- A-02 (LOW): SC-001 (2 toques e 10 s) e SC-006 (2 s) dependem de medição manual/local (T032).
- A-03 (LOW): R-001 — o valor no fechamento precisa de confirmação do cliente (cláusula 6) antes da produção; não bloqueia a execução.

## Gate de pronto

Contratos 018 verdes e trava íntegra; travas 001 a 017 íntegras; `pytest backend/tests` com PostgreSQL, `ruff check`/`format --check`, `typecheck`, `lint`, Vitest, `build` e `test:e2e:access` verdes; quickstart §3 nas duas larguras e a 200%; prints 01 a 10 conferidos; documentação (CLAUDE.md, README, dados-reuso, backlog) atualizada; `0009` na prévia só com autorização. A medição com pessoa em celular real é recomendação, não gate.
