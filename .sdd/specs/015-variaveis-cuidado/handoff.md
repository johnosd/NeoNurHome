# Handoff — 015-variaveis-cuidado

## Contexto

- **Onde:** repositório NeoNurHome, branch `feature/cuidados`.
- **Stack:** FastAPI + PostgreSQL (psycopg 3); React 19 + Vite; um contêiner no Cloud Run.
- **Próximo comando:** `/sdd-execute 015-variaveis-cuidado`.
- **Backlog:** "Planejada", 0/41.
- **Sem commit na mesma árvore:** a 014 inteira (painel de rotinas), que mexe em `task_service.py`, `task_routes.py` e `AccessApp.tsx`. Executar por cima, sem reverter; o ideal é fechá-la num commit antes.

## O que a feature entrega

- **US1 (P1):** formulários escolhem variáveis do catálogo ou campo livre. O campo herda nome, unidade, faixa e alternativas; ordem, grupo e obrigatoriedade são do formulário.
- **US2 (P1):** cada valor concluído vira uma observação, com a fotografia do momento. A correção substitui só o que mudou.
- **US3 (P2):** só o **gestor** cria e edita variáveis. O enfermeiro consulta e usa; o cuidador não vê. A faixa nova vale já, sem versão do modelo.
- **US4 (P2):** o gestor liga um campo livre a uma variável, e o histórico entra na série.
- **Fora:** relatórios, gráficos e painel (etapa 2), sem nenhuma rota de leitura de observações nesta etapa.

## Leitura obrigatória, em ordem

1. `spec.md`: decisões do usuário em Clarifications.
2. `plan.md`: D-001 a D-012 e R-001 a R-007.
3. `tasks.md`: 7 fases, T001 a T041.
4. `data-model.md`: as 31 variáveis e o SQL completo da `0007`, já validado.
5. `logic/variables.md`: resolver, salvar modelo, travar depois do uso e ordem das recusas do vínculo.
6. `logic/observations.md`: conversão dos valores, concluir, corrigir e ler.
7. `contracts/variables-api.md`: rotas, erros e o que muda nas existentes.
8. `quickstart.md`, `.planning/memory/constitution.md` e `.planning/memory/dados-reuso.md`.

## Testes de contrato

- **Travados:** `backend/tests/contracts/test_015_variaveis_cuidado.py` (5 casos: `us1` na Phase 2, `us2` e `fr026` na 3, `us3` na 4, `us4` na 5) e `variable_fakes_015.py`.
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_015_variaveis_cuidado.py --basetemp=.test-tmp/<novo>`
- **Integridade:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 015-variaveis-cuidado`
- **Já provados satisfatíveis** com uma referência descartável: 5/5, junto com os contratos das outras features. Se um parecer impossível, desconfie primeiro da implementação.
- **Travas vizinhas em risco:** 010 (fixture e faixa), 012 e 013 (assinatura de `complete`/`correct`), 014 (mesmo serviço).

## Stubs criados

- `backend/app/care/variable_models.py` e `variable_store.py`: completos; os Protocols estão congelados pelos fakes.
- `models.py`: `FieldDef.variable`, `CareEvent.variable_code` e os tipos `variable_*`. Prontos.
- `task_store.py`: `observations` e `replaced` no Protocol. O `PostgresTaskStore` ainda não os aceita (T006).
- `care/__init__.py`: `CareSettings.variables` e `observations`. Prontos.
- `runtime.py`: `CareRuntime.observations` só repassa o que foi injetado. Provisório até a T013.

## Armadilhas já mapeadas

- **`0007` só entra em `migrations/` junto com a aplicação nos bancos locais:** o app recusa subir com esquema atrasado, mesmo com Cuidados desligado.
- **Não passar `observations` com as variáveis desligadas:** o fake travado da 012 não aceita o parâmetro.
- **`variable` no campo só aparece quando existe:** `"variable": null` quebra a igualdade da fixture da 010 nos dois lados.
- **Comparar o modelo resolvido com o novo**, nunca a definição gravada: senão toda mudança de faixa faz o próximo salvar criar uma versão.
- **Não gravar na definição a variável que veio do vínculo** (D-005): refazer o vínculo deixaria de funcionar.
- **"Usada" inclui versões antigas** de modelos e vínculos substituídos, não só o uso atual.
- **O vínculo confere todas as versões do campo:** na 010 o tipo pode ter mudado com a mesma chave.
- **`incidents` e `stoolAspect` têm dois tipos** nos modelos prontos: casar por chave **e** tipo.
- **`False` é valor; vazio não é.** `if not value` apaga o "Não".
- **Na correção, o alerta dos campos que não mudaram fica como estava**, mesmo com a faixa nova.
- **`measured_at` não muda na correção.**
- **Trocar a variável de um campo salvo exige chave nova na tela** (D-004).
- **`TRUNCATE … CASCADE` a partir dos modelos não limpa `care_variables` nem `care_variables_seed`** (T007).
- **O contrato `us1` usa a rota de desativar:** ela está na Phase 2 (T012), não na 4.
- **Telas só depois do protótipo aprovado** (T001). Nunca maquete em texto.
- Vitest só a partir de `J:\` maiúsculo; nunca `biome format` nem `biome check --write` na árvore toda.

## Pendências do Analyze

- **A-001 (HIGH):** o FR-015 diz "criando a versão seguinte de cada um"; o plano usa vínculos, sem versão nova (D-006, R-001). Confirmar com o usuário e emendar a spec.
- **A-002 (MEDIUM):** a etapa 2 pode estar fora do contrato v2.2 (backlog, entrega 4). Não bloqueia esta etapa; bloqueia a próxima.
- **A-003 (LOW):** o FR-007 fala em "alternativa já usada"; o plano prende todas as alternativas de uma variável já usada (D-011), mais restrito e mais simples.
- **A-004 (LOW):** o FR-028 pede tipo e unidade compatíveis; o plano também exige que as alternativas existam na variável.

## Gate de pronto

- Contratos 5/5 e travas 004 a 015 íntegras.
- Servidor com `TEST_DATABASE_URL` (pulado não é aprovado), com a atomicidade provada no PostgreSQL; ruff, typecheck, `biome lint`, Vitest, build e E2E de acesso.
- `quickstart.md` percorrido e `evidence.md` escrito.
- Documentação: `CLAUDE.md`, `AGENTS.md`, `ci.yml` (trava 015) e `dados-reuso.md`.
- `0007` na prévia com autorização, antes do push para `main`. Celular real: recomendação.
