# Implementation Plan: Variáveis de cuidado

## Summary

A medida deixa de ser redefinida em cada formulário e passa a vir de um **catálogo de variáveis**. Cada valor concluído na Rotina vira uma **observação**: uma linha tipada, consultável por variável, residente e período.

**Abordagem:**

- **Variável** identificada por um código de texto estável (`temperatura`), com versões só de anexar. O campo do formulário guarda só o código; nome, unidade, faixa e alternativas são **resolvidos na leitura** a partir da variável atual.
- **Vínculo** `(modelo, chave do campo) → variável`, só de anexar. É o mesmo mecanismo para o campo livre promovido (US4) e para os modelos prontos que já existem (FR-015), e vale para todas as versões do modelo.
- **Observações** gravadas na mesma transação de concluir e de corrigir. Nada é alterado: a substituída ganha uma linha em `care_observation_supersessions`.
- **Visão SQL `care_observation_series`**: só as vigentes, com a variável em vigor. É a porta da etapa 2 e das consultas SQL diretas.
- **Telas** só depois do protótipo aprovado (FR-032). O servidor não depende dele.

## Technical Context

- **Linguagem:** Python 3.14 (sintaxe nova, ex.: `except A, B:`) e TypeScript estrito; React 19, Vite e Biome (o CI roda só `biome lint`).
- **Dependências:** as atuais, nenhuma nova.
- **Storage:** PostgreSQL (ADR-010), no pool psycopg 3 do acesso. Migração `0007_care_variables.sql`, com o SQL completo em `data-model.md`, já validado num banco local temporário.
- **Testes:** pytest (contratos travados com fakes; conformidade fake × PostgreSQL com `TEST_DATABASE_URL`), Vitest (jsdom) e Playwright `test:e2e:access`, com larguras por `at(...)`.
- **Plataforma:** contêiner único no Cloud Run. O app recusa subir com esquema desatualizado, mesmo com o módulo desligado.
- **Fuso:** "agora" vem sempre do relógio injetado. Os períodos da consulta são instantes com fuso, `since` inclusivo e `until` exclusivo.
- **Performance:** duas consultas pequenas a mais por leitura de formulário (variáveis e vínculos em vigor), nunca por linha da Rotina. Escala: uma casa, dezenas de variáveis, centenas de observações por dia.
- **Restrições:** CSP sem origem nova; `CARE_ENABLED`; contratos travados 004 a 014 intocados; só dados fictícios; observação é dado de saúde (LGPD).

## Decisões Invariantes

- **D-001 Identidade.** A variável é o `code`: gerado do nome na criação (sem acento, `_`), único, nunca muda. Fica no campo (`FieldDef.variable`), no vínculo e na observação. Código repetido ganha `_2`, `_3`.
- **D-002 A variável manda na leitura.** Nome, unidade, faixa e alternativas ativas de um campo vêm sempre da variável atual, em qualquer versão do modelo. Mudar a variável não cria versão do modelo (FR-019). Ao salvar o modelo, o servidor descarta o que a tela mandar nesses atributos. O histórico de versões do modelo mostra a definição como foi gravada.
- **D-003 Variável em vigor de um campo** = `variable` gravada na versão do modelo; se não houver, o vínculo mais recente de `(modelo, chave)`; senão, campo livre.
- **D-004 A chave guarda o sentido.** Um campo já salvo não troca de variável mantendo a chave: o servidor recusa com `variable-changed`. Trocar na tela é remover e criar outro campo, com chave nova. O único caminho que dá variável a uma chave livre é o vínculo.
- **D-005 Vínculo não vira definição.** Quando a variável de um campo vem do vínculo, salvar o modelo **não** grava `variable` na definição nova. Assim, refazer o vínculo continua valendo para todas as versões.
- **D-006 Modelos prontos por vínculo.** O catálogo inicial e os vínculos dos modelos prontos são gravados uma vez por banco, na primeira operação (`_ready`), nunca na partida nem na migração. `seed.py` não muda. Vale igual para banco novo e existente, e alcança as associações presas a versões antigas. Não cria versão dos modelos: ver R-001.
- **D-007 Observação com fotografia.** Guarda nome do campo, unidade, faixa e alerta do momento. `measured_at` é a conclusão e não muda na correção; `recorded_at` é quando a linha foi gravada.
- **D-008 Mesma transação.** As observações entram por parâmetros opcionais de `TaskStore.complete`/`correct`. O serviço só os envia com as variáveis ligadas, porque o fake travado da 012 não os aceita.
- **D-009 Porta opcional.** Sem `variables` (injeção ou banco), o recurso fica desligado e os formulários são exatamente os da 010. Com PostgreSQL, fica sempre ligado.
- **D-010 Correção toca só no que mudou.** Só os campos alterados geram observação nova e têm o alerta recalculado, com a faixa atual. Os demais mantêm observação e alerta (SC-008).
- **D-011 Preso depois do uso.** Com a variável usada em qualquer versão de modelo ou em qualquer vínculo, tipo, unidade e alternativas existentes não mudam. É conferido de novo no store, com a linha travada.
- **D-012 Uma leitura.** A regra "vigente e variável em vigor" mora na visão `care_observation_series`. Nenhuma consulta de relatório lê `care_observations` direto.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Papel checado antes do corpo; cuidador não lê o catálogo; nenhuma rota expõe observação (FR-033); contrato `us3` (403 com corpo quebrado) |
| II. Modularidade e fronteiras | OK | OK | Regras puras em `variables.py`; duas portas pequenas (`VariableStore`, `ObservationStore`); nenhum fornecedor novo |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Etapa 2 fora. FR-015 emendado com aprovação do usuário (R-001) |
| IV. Qualidade verificável | OK | OK | 5 contratos travados e provados satisfatíveis; conformidade nos dois stores; SQL validado em PostgreSQL |
| V. Integridade, autoria e recuperação | OK | OK | Versões, vínculos, observações e substituições só de anexar, por gatilho; mesma transação; `requestId` único; contratos `us2` e `us3` |

Consistente com a ADR-010 (PostgreSQL no backend) e a ADR-004. Nenhuma ADR precisa de emenda.

## Project Structure

```text
backend/
  app/
    care/
      models.py               # FieldDef.variable, CareEvent.variable_code, tipos variable_*   [stub feito]
      __init__.py, runtime.py # CareSettings.variables/observations; ligação                   [stub parcial]
      task_store.py           # complete/correct: observations, replaced                       [stub feito]
      variable_models.py      # NOVO: dados puros                                              [feito]
      variable_store.py       # NOVO: Protocols VariableStore e ObservationStore               [feito]
      variables.py            # NOVO: regras puras (parse, resolve, bind, vínculo, observações)
      variable_seed.py        # NOVO: catálogo inicial (data-model.md, 31 variáveis)
      variable_service.py     # NOVO: casos de uso
      variable_postgres.py    # NOVO: PostgresVariableStore e PostgresObservationStore
      variable_routes.py      # NOVO: /api/care/variables e o vínculo
      definitions.py          # field_view emite `variable` só quando houver
      postgres.py             # definition_json/definition_of com `variable`; evento com variable_code
      service.py              # _ready, listar/ver/criar/salvar com a variável resolvida
      task_service.py         # _definition resolvida; complete/correct com observações
      task_postgres.py        # observações e substituições na transação
      routes.py               # códigos 409 novos
    db/migrations/0007_care_variables.sql   # NOVO
    logs/postgres.py          # nome da variável no detail de variable_*
  tests/
    contracts/test_015_variaveis_cuidado.py, variable_fakes_015.py   # TRAVADOS
    test_care_variables.py                    # NOVO: regras puras
    test_care_variable_store_conformance.py   # NOVO: fake × PostgreSQL
    fixtures/variable_cases_015.json          # NOVO: compartilhada com o Vitest
frontend/src/
  features/care/              # types.ts, definition.ts, draft.ts, FieldEditor.tsx, FieldSheet.tsx, TemplateEditorPage.tsx
  features/care/variables/    # NOVO: api.ts, types.ts, variable.ts (espelho) e telas
  features/access/            # menu.ts, routes.ts, AccessApp.tsx, logText.ts
  styles/care.css             # bloco cv-
frontend/tests/               # unit/care-variables*.test.*, e2e/access/care-variables.spec.ts
scripts/dev/seed-access-e2e.py
.docs/prototipos/variaveis-cuidado/   # NOVO: protótipo a aprovar
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Resolver a variável na leitura, em vez de copiar para a versão do modelo | FR-019: a faixa nova vale já, inclusive em associações presas a versões antigas | Copiar e regravar os modelos a cada mudança criaria versões que ninguém pediu e não alcançaria as associações presas |
| Duas tabelas para observação (linha e substituição) | FR-024: nada é alterado nem apagado, e a vigente precisa ser clara | Uma coluna `superseded_at` exigiria `UPDATE` e furaria o gatilho. "Maior revisão vence" falha quando a correção esvazia o campo |
| Tabela de observações além de `care_tasks.values` | A fotografia de unidade, faixa e variável não existe no JSONB | Uma visão sobre o JSONB recalcularia a faixa com a definição de hoje e misturaria unidades |

## Estratégia de Testes

Prioridade: contratos e regras puras → conformidade fake × PostgreSQL → Vitest → E2E (uma jornada) → manual.

### Contratos travados

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_015_variaveis_cuidado.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 015-variaveis-cuidado
```

| Teste | Vermelho confirmado em 2026-12-11 | Cobre |
| --- | --- | --- |
| `test_us1_…_formularios_usam_variaveis` | `404` em `GET /api/care/variables` | US1; FR-005, FR-008, FR-012, FR-013, FR-015 a FR-018 |
| `test_us2_…_cada_valor_vira_observacao` | `0 == 6` observações | US2; FR-021 a FR-025; SC-001, SC-002, SC-005, SC-006; Constitution V |
| `test_us3_…_gestor_mantem_as_variaveis` | `404 == 403` | US3; FR-005 a FR-007, FR-009 a FR-011, FR-019; SC-008; Constitution I |
| `test_us4_…_ligar_campo_livre_traz_o_historico` | `400 == 201` (campo sem nome) | US4; FR-028 a FR-030 |
| `test_fr026_fr027_…_serie_e_a_contagem` | contagem `0/0` em vez de `2/1` | FR-026, FR-027; SC-003, SC-004 |

**Os contratos são satisfatíveis.** Como cada um para na primeira falha, foram rodados contra uma implementação de referência descartável, fora do repositório: 5/5 verdes, e os 49 contratos do servidor juntos também. Ela não foi entregue e não cobre PostgreSQL, telas nem as mensagens de erro de borda.

**Limite dos contratos:** a atomicidade (FR-021) não se prova com fake em memória. Ela é caso obrigatório da conformidade PostgreSQL (T008).

**Travas de outras features:** 010 e 012 continuam verdes porque montam o app sem variáveis (D-009). Ver R-002.

### Comandos-base

A partir de `J:\NeoNurHome` (drive em maiúscula):

```powershell
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend scripts/dev; .\.venv\Scripts\python.exe -m ruff format --check backend scripts/dev
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; $env:E2E_ACCESS_PORT='8777'; npm.cmd run test:e2e:access -- care-variables.spec.ts
```

Linha de base do servidor antes da feature: 721 passaram, 84 pulados (sem `TEST_DATABASE_URL`).

### E2E (recomendação de custo)

- **Uma jornada** em `care-variables.spec.ts`, `at(390, 1440)`: o gestor cria uma variável a partir do editor, usa num formulário e vê unidade e faixa herdadas (SC-007). Duas larguras porque o campo abre em folha própria no celular, com outro DOM.
- Permissão, trava de uso, vínculo e observações ficam nos contratos e na conformidade.
- Referência de duração: E2E de acesso inteiro, 87 testes em 4,4 min (2026-12-10).

## Estado Atual

| Área | Estado |
| --- | --- |
| Banco | `0007` nos bancos locais e na prévia (`neonurhome_preview`, 2026-12-11, autorizada); produção sem `0002` a `0007` |
| Servidor | Completo (US1 a US4): variáveis, modelos resolvidos, observações, vínculo e Logs |
| Telas | Prontas: página Variáveis, editor com busca de variáveis, criar ali mesmo, vínculo, histórico e Logs |
| Testes | Servidor 895, Vitest 666, E2E de acesso 92, todos verdes; contratos da 015 5/5 |

## Riscos e Decisões

- **R-001** Resolvido: (2026-12-11, emenda do FR-015 aprovada pelo usuário) A spec pedia que os modelos prontos ganhem a "versão seguinte" com as variáveis. O plano usa vínculos (D-006), sem versão nova. Motivo: a associação fica presa a uma versão (011), então uma versão 2 deixaria fora da série todos os residentes já associados, até alguém atualizar um por um. Nenhuma versão é tocada, e a mudança não aparece no histórico do modelo.
- **R-002** Resolvido: (convergência de 2026-12-11; os contratos 010 seguem verdes, sem edição) **Contrato 010 e faixa no formulário.** O contrato `us3` da 010 edita a faixa de "Saturação" no modelo e espera versão nova. Com a variável, essa faixa deixa de ser do formulário (FR-017). Não há conflito na trava porque o contrato roda sem variáveis, mas **ele deixa de descrever o app real para campos com variável**; continua valendo para campos livres. Não editar.
- **R-003 Migração antes da imagem.** Com a `0007` no código, a prévia só sobe depois de aplicá-la no banco (`infra/db.ps1 -Environment preview -Migrate`, **com autorização**). Produção: `0002` a `0007` antes de qualquer promoção.
- **R-004** Resolvido: (a 014 entrou no commit `1adf239`, antes da execução) **A 014 estava sem commit** na mesma árvore e mexe em `task_service.py` e `task_routes.py`. Executar por cima, sem reverter. O ideal é fechar a 014 num commit antes.
- **R-005** Resolvido: (jornadas E2E ajustadas e verdes) **Rótulos mudam nas telas.** "Sistólica" passa a "Pressão sistólica" e "Odor" a "Odor da urina"/"Odor das fezes" nos modelos prontos (FR-017). Conferir nos protótipos e nos testes de tela.
- **R-006** Resolvido: (risco aceito; a conformidade cobre edições simultâneas da variável) **Edição simultânea na primeira vez.** Trocar o tipo de uma variável nunca usada no mesmo instante em que alguém a põe num modelo pode deixar o tipo antigo na definição. A janela é mínima e anterior a qualquer registro; aceito.
- **R-007** Resolvido: (risco aceito; testado em `test_care_observations.py`) **Correção de atendimento anterior à entrega** gera observação só dos campos corrigidos. É um valor verdadeiro, mas parcial; aceito.

- **R-008** Resolvido: (o texto da tela não promete número) (2026-12-11, protótipo) O vínculo não informa quantos registros serão aproveitados: a API não tem essa contagem. O texto do protótipo diz "os registros já feitos", sem número.
- **R-009** Resolvido: (2026-12-11, medido no servidor real) O PostgreSQL superestima o custo de `jsonb_array_elements` e liga o JIT, que custava 200 a 400 ms numa consulta de 0,7 ms. `variable_postgres._select` usa `SET LOCAL jit = off`. A etapa 2 deve medir o mesmo na visão `care_observation_series`.
- **R-010** Resolvido: (risco aceito) (2026-12-11) As recusas do vínculo são conferidas no serviço, antes da transação. Dois vínculos simultâneos para a mesma variável, em dois campos do mesmo modelo, poderiam passar juntos. Só o gestor liga campos, e refazer o vínculo corrige; aceito.
- **R-011** (2026-12-11, proposta) Um vínculo feito na variável errada só se refaz pela API: a tela mostra o campo já como variável e não oferece trocar. O servidor permite (FR-029). Falta decidir a tela.
- **R-012** (2026-12-11, proposta) Um cuidado novo ainda começa com um campo livre em branco, como na 010. Escolher uma variável ocupa esse campo, se ele estiver intocado. Começar já pela busca de variáveis mudaria a tela.
- **R-013** Resolvido: (2026-12-11) A 011 reaproveitou a classe `care-check` para o painel "Confira", e a caixa "Resposta obrigatória" do editor ficou empilhada numa moldura, fora do protótipo. Corrigido só para a caixa de marcação, em `care-variables.css`.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-11 | Phase 1 | `0007`, stores PostgreSQL, observações na transação da Rotina, conformidade 24/24; protótipo das telas | Aprovação do protótipo (T001) |
| 2026-12-11 | Phase 2 (US1) | Catálogo inicial, modelos resolvidos, rotas de leitura e situação; protótipo aprovado; consulta de uso de 270 para 4,5 ms | Phase 3 |
| 2026-12-11 | Phases 3 a 5 | Observações ao concluir e corrigir, criar e editar variável, vínculo retroativo, Logs; contratos 5/5; servidor 895 | Phase 6 (telas) |
| 2026-12-11 | Phases 6 e 7 | Telas, jornada E2E, CI e documentação; quickstart conferido por SQL; servidor 895, Vitest 664, E2E 92 | T040: `0007` na prévia (autorização) |
| 2026-12-11 | T040 | `0007` aplicada na prévia com autorização; commit `d218987` | Push para `main` e `sdd-converge` |
| 2026-12-11 | Phase 8 (convergência) | Aviso de variável desativada no editor (T042, T043); Vitest 666 | Nova passada do `sdd-converge` |

PRÓXIMO: `sdd-converge`.

## Arquivos Principais

- `backend/app/care/variables.py` (regras), `variable_seed.py`, `variable_service.py`, `variable_routes.py`, `variable_postgres.py`; `service.py`, `task_service.py`, `task_postgres.py`
- `backend/app/db/migrations/0007_care_variables.sql`
- `frontend/src/features/care/variables/`, `TemplateEditorPage.tsx`, `FieldEditor.tsx`, `draft.ts`; `frontend/src/styles/care-variables.css`
- `backend/tests/test_care_variables.py`, `test_care_observations.py`, `test_care_variable_store_conformance.py`; `frontend/tests/unit/care-variables*.test.*`; `frontend/tests/e2e/access/care-variables.spec.ts`

## Cuidados para Retomada

- A `0007` já está em `migrations/`: qualquer banco usado pelo app precisa dela, inclusive o da prévia **antes** do próximo push para `main` (com autorização).
- Não editar a `0007` depois de aplicada: o checksum é conferido. Mudança nova vai em outra migração.
- `numeric(10,2)` devolve `Decimal('36.90')`: comparar por valor, nunca pelo texto.

## Resultado Final

Convergida em 2026-12-11, na segunda passada do `sdd-converge`. Publicada na prévia com a 014 (commit `fd8f808`, CI `48849173366`, revisão `neonurhome-preview-00029-5x6`, com a `0007` aplicada antes, com autorização). O aviso da Phase 8 (`076d443`) ainda não foi publicado.

**Construído:**
- Catálogo de variáveis com 31 variáveis iniciais. Gestor cria, edita, desativa e vê o histórico; o enfermeiro consulta e usa; o cuidador não vê.
- Formulários que herdam da variável nome, unidade, faixa e alternativas, resolvidos na leitura: mudar a faixa vale na hora, sem versão do cuidado.
- Vínculo retroativo de campo livre e uma observação por valor concluído ou corrigido, na mesma transação, lida pela visão SQL `care_observation_series`.
- Telas conforme o protótipo aprovado, eventos em Logs e o aviso de variável desativada no editor.

**Diferenças do plano original:**
- FR-015 emendado com aprovação: os modelos prontos são ligados por vínculo, sem versão nova (R-001).
- `link_refusal` foi escrito na Phase 2, e não na 5, porque a semente usa a mesma regra.
- A lista de variáveis desligou o JIT do PostgreSQL (R-009); a consulta caiu de cerca de 270 ms para 4,5 ms.
- O CSS ficou em `care-variables.css`, e o defeito de layout da `care-check`, vindo da 011, foi corrigido só no editor (R-013).
- O seed do E2E passou a recriar as variáveis; duas jornadas da 010 foram ajustadas, sem tocar em contratos.
- Os testes de rota das observações ficaram em `test_care_observations.py`, e não em `test_care_task_routes.py`.

**Decisões do usuário ainda abertas (sem trabalho pendente na feature):**
- R-011: trocar na tela a variável de um campo já ligado; hoje só pela API.
- R-012: cuidado novo começar pela busca de variáveis.
- FR-007: a regra implementada prende todas as alternativas de uma variável já usada, mais restrita que "alternativa já usada". Aceitar e emendar a spec, ou guardar quais alternativas já foram respondidas.

**Em aberto fora da feature:** R-003 (produção sem `0002` a `0007`, com autorização); validar as faixas das 31 variáveis com a enfermagem; a etapa 2 (relatórios) depende de decisão sobre o escopo contratual.

