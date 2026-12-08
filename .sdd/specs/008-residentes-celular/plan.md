# Implementation Plan: Residentes no celular

## Summary

O módulo de residentes ganha um jeito de usar no celular (< 768 px) sem mudar o do PC: lista com busca compacta, abas, lista/cards e ＋ flutuante; cadastro novo em passo a passo de 14 perguntas que salva a cada avanço a partir do nome; edição em seções sanfona com um "Salvar". A tela do residente muda em todas as larguras (cartão com foto, nome e QR; topo com "‹ Residentes", "Editar" e menu ⋯; "Editar" por seção). O servidor passa a devolver o percentual de preenchimento e o que falta do essencial, calculados sobre o cadastro inteiro sem revelar valores ocultos. Sem migração, sem rota nova, sem recurso de nuvem.

## Technical Context

- **Linguagem:** Python 3.14 (FastAPI) e TypeScript (React 19, Vite). Sem dependência nova.
- **Armazenamento:** nenhum novo. Percentual e essencial são derivados de `residents.data` + existência da foto; nada é gravado. Preferência lista/cards no `localStorage` do aparelho (não é dado pessoal).
- **API:** só campos acrescentados às respostas (contracts/residents-api-008.md). O passo a passo usa `POST`/`PATCH` existentes, uma chave por passo.
- **Largura:** `MOBILE_QUERY = '(max-width: 767.98px)'` com o `useMediaQuery` que já existe (`features/access/useMediaQuery.ts`); jsdom sem `matchMedia` = PC, o que mantém válidos os testes atuais e os contratos travados da 007 (que renderizam `ResidentFormPage`).
- **Testes:** pytest (fakes em memória da 004/006), Vitest + Testing Library, Playwright do acesso (390/768/1440, `test:e2e:access`).
- **Plataforma:** a mesma imagem no Cloud Run; prévia com o módulo ligado; produção continua sem residentes.
- **Desempenho:** a lista já busca os arquivos de cada residente (foto); o cálculo é O(itens) por residente. Escala: dezenas de residentes.
- **Constraints:** protótipos aprovados (D1–D4); D5 (desenho do percentual) exige protótipo aprovado antes da UI; PC/tablet da lista e do cadastro iguais (SC-007); só dados fictícios.

## Decisões Invariantes

1. **O percentual e o essencial são calculados só no servidor** (`completion.py`); a tela nunca recalcula o número oficial. O espelho TS serve apenas à contagem ao vivo das seções na edição.
2. **Nenhum valor oculto sai do servidor**: `completion` traz números e chaves de item; `missing` só nomeia itens visíveis; ocultos viram `missingHidden`.
3. **Passo a passo grava uma chave por passo**, sempre com `version` atual e `requestId` estável por ação (repetir após falha usa o mesmo). Nada é gravado ao pular sem valor salvo.
4. **O residente nasce no passo do nome**; a foto vem depois (o envio exige residente).
5. **Nenhuma regra de validação nova**: o passo a passo e a sanfona usam `format.ts`/`validation.py` como estão.
6. **PC e tablet (≥ 768 px) não mudam** na lista, no cadastro novo e na edição, salvo a etiqueta "Cadastro incompleto · n%" na lista e a abertura da aba por `?secao=`.
7. **Sem rota nova**: `/app/residentes/novo` escolhe passo a passo ou formulário pela largura ao abrir; `/app/residentes/{id}/editar?secao=<chave>` abre a seção.
8. **A tela do QR (e o `ResidentHeader` que ela usa) não muda.**
9. **Desenho do percentual (D5) só depois de aprovado em protótipo** (gate T001).

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK com ressalva | OK com ressalva | Cálculo no servidor; `missing` filtrado; contrato `test_fr030_constitution_i…` confere que o CPF não sai. Ressalva: o percentual igual para todos permite deduzir **quantos** itens ocultos estão preenchidos (nunca quais nem o valor); decisão expressa do usuário em 2026-12-08 (R-001) |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Módulo puro `completion.py`; sem fornecedor novo; passo a passo reusa API, CEP (007) e validações |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Divergências D1–D5 na spec com aprovação; wireframe atualizado no fim (FR-034); PC preservado |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos vermelhos e travados; E2E em 390/768/1440; teclado no celular real é manual (quickstart) |
| V. Integridade, autoria e recuperação | OK | OK | Cada passo é uma gravação com histórico (FR-031), versão e idempotência da 006; contrato `…Constitution V` |

## Project Structure

```
backend/app/residents/
  completion.py               # COUNTED, ESSENTIALS, is_filled, completion, summary      [stub criado]
  service.py                  # view(): completion; list_residents(): completion, room, birthDate [alterar]
backend/tests/
  contracts/test_008_residentes_celular.py                                          [travado]
  fixtures/completion_cases_008.json   # casos compartilhados com o espelho TS          [novo]
  test_residents_completion.py         # casos da fixture + bordas                       [novo]
frontend/src/features/residents/
  completion.ts               # espelho para a contagem ao vivo                         [stub criado]
  types.ts                    # Completion, SectionCompletion, ResidentSummary.room…    [feito]
  mobile.ts                   # MOBILE_QUERY e useMobile()                              [novo]
  wizard.ts                   # passos, filtro por ocultos, rótulo do botão (puro)      [novo]
  ResidentWizardPage.tsx      # passo a passo (US1)                                     [stub criado]
  CompletionSummary.tsx       # percentual + "o que falta" (perfil e fim do passo a passo) [novo]
  ResidentsListPage.tsx       # celular: busca, abas, lista/cards, ＋; etiqueta em todas [alterar]
  ResidentFormPage.tsx        # celular: sanfona + "Salvar"; ?secao= nas duas larguras  [alterar]
  ResidentProfilePage.tsx     # cartão com QR, topo, menu ⋯, Editar por seção (todas)    [alterar]
frontend/src/features/access/AccessApp.tsx  # /novo: passo a passo no celular           [alterar]
frontend/src/styles/residents.css                                                     [alterar]
frontend/tests/
  contracts/008-residentes-celular.test.tsx                                         [travado]
  unit/residents-completion.test.ts    # espelho contra a fixture                        [novo]
  unit/residents-wizard.test.tsx       # ocultos, CEP, foto, alergias, conflito, fim     [novo]
  unit/residents-mobile.test.tsx       # sanfona, ?secao=, perfil, etiqueta              [novo]
  unit/residents-pages.test.tsx, residents-files.test.tsx  # textos do perfil novo       [alterar]
  e2e/access/residents-mobile.spec.ts  # fluxos no celular + capturas                    [novo]
  e2e/access/residents.spec.ts         # perfil novo (títulos e botões)                  [alterar]
.github/workflows/ci.yml               # trava da 008                                    [alterar]
.docs/prototipos/residentes-celular/   # D5 (percentual)                                 [alterar]
.docs/design-system/wireframes/wireframes-casa-belotti.html  # telas aprovadas (FR-034)   [alterar]
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Regra do percentual em dois lugares (Python oficial + espelho TS) | Contagem ao vivo das seções na edição em sanfona, como no protótipo C aprovado, sem receber valores ocultos | Contar só ao salvar deixaria "3 de 7" parado enquanto a pessoa preenche; o projeto já mantém espelhos com conferência (catálogo, validação). A fixture compartilhada impede divergência |

## Estratégia de Testes

Prioridade: unitário → contrato → E2E → manual.

**Contratos travados (5 casos; a trava conta os 3 Vitest e confere o SHA256 dos dois arquivos, como na 007):**

| Arquivo | Caso | Origem | Saída vermelha hoje |
| --- | --- | --- | --- |
| `frontend/tests/contracts/008-residentes-celular.test.tsx` | `US1/AC1 AC2 AC3 AC4 FR-006 FR-007 FR-008: cria pelo nome e salva cada resposta…` | US1, FR-006/007/008 | `Error: not implemented` |
| idem | `US1/AC8 SC-002 FR-008 Constitution V: falha ao salvar não avança…` | US1/AC8, SC-002, Constitution V | `Error: not implemented` |
| idem | `US2/AC4 AC5 FR-003 FR-005: no celular, ＋ flutuante…` | US2, FR-003/005 | `Unable to find … role "link" and name "Cadastrar residente"` |
| `backend/tests/contracts/test_008_residentes_celular.py` | `test_fr025_fr026_fr027_fr028_percentual_conta_25_itens…` | FR-025 a FR-028 | `KeyError: 'completion'` |
| idem | `test_fr030_constitution_i_percentual_igual_para_todos…` | FR-030, Constitution I | `KeyError: 'completion'` |

Comandos:

```powershell
npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_008_residentes_celular.py --basetemp=.test-tmp/<nome-novo>
node scripts/check-contract-tests.cjs --slug 008-residentes-celular
```

Fora dos contratos (o executor escreve): fixture compartilhada do percentual (Python e TS); passo a passo com itens ocultos, CEP (encontrado, não encontrado, fora), foto (envio, falha, pular), alergias, "Outro" no vínculo, `cpf-taken`, `resident-changed`, voltar e alterar, apagar valor salvo, fim; lista (busca, abas, modos, etiqueta no PC); sanfona (uma aberta, próxima seção, contagem ao vivo, erro abre a seção, `?secao=`); perfil (cartão, ocultos fora do cartão, menu ⋯ com confirmação, faixa de arquivado, "o que falta" com `missingHidden`); E2E em 390 (fluxos) e 768/1440 (PC igual + perfil novo), teclado e 200%. Manual: celular real com teclado (rodapé visível), SC-001 (≤ 4 min).

Comandos-base: `npm.cmd --prefix frontend test` (de `J:\NeoNurHome`, letra maiúscula), `run typecheck`, `run lint`, `run build`; `pytest backend/tests --basetemp=.test-tmp/<novo>` (com `TEST_DATABASE_URL` para os de PostgreSQL); `ruff check backend` e `ruff format --check backend`; `cd frontend; npm.cmd run test:e2e:access` (porta 8767 ocupada → `E2E_ACCESS_PORT=8777`); travas `node scripts/check-contract-tests.cjs --slug <001…008>`.

## Estado Atual

Status: Em Execução — Phases 0 a 5 concluídas; Phase 6 quase toda feita (falta o celular real, T039)

| Área | Estado |
| --- | --- |
| Protótipos | 1–4 aprovados (D1–D5); A1 resolvida |
| Servidor | `completion` no residente e na lista; `room`/`birthDate` visíveis na lista |
| Telas | Passo a passo, lista e sanfona no celular; tela do residente nova em todas as larguras (cartão, menu ⋯, percentual, seções com "Editar"); falta a prova no navegador (Phase 6) |
| Contratos | 5/5 verdes (2 pytest + 3 Vitest); trava íntegra; CI confere a trava 008 |
| Publicação | Prévia: commit `abcb39c`, CI `48099763595` (2026-12-08); produção não |

## Riscos e Decisões

- **R-001 (médio, privacidade):** percentual igual para todos os perfis permite deduzir quantos itens ocultos estão preenchidos. Mitigação: só números e chaves visíveis; decisão expressa do usuário (spec, Clarifications 2026-12-08); contrato FR-030.
- **R-002 (médio):** espelho TS diverge da regra Python. Mitigação: `backend/tests/fixtures/completion_cases_008.json` rodada pelos dois lados (T010, T011).
- **R-003 (médio):** testes não travados da 006 (unit e E2E) procuram "Perfil do residente", "Editar cadastro", "Arquivar residente" no topo e "Trocar residente". Mitigação: atualizar junto com a US4 (T031, T032); não são contratos.
- **R-004 (baixo):** o contrato de lista simula o celular com `matchMedia` que responde a consultas `max-width`; `MOBILE_QUERY` precisa usar `max-width`. Mitigação: Decisão Invariante + `mobile.ts`.
- **R-005 (baixo):** o passo a passo gera até 14 registros de histórico por cadastro. Mitigação: decisão do usuário (FR-031).
- **R-006 (baixo):** a spec pede que o formato acompanhe a largura ao girar o aparelho; no passo a passo a troca para o formulário criaria um segundo caminho de gravação. Decisão: o passo a passo continua aberto (nada se perde); lista, perfil e edição acompanham ao vivo. Resolvido: confirmado pelo usuário em 2026-12-08; spec ajustada (Edge Cases).
- **R-007 (baixo, ambiente):** no Windows local, 3 testes de `backend/tests/test_release_script.py` falham (gcloud falso pela Bash) antes de qualquer código da 008; não tocam residentes. Mitigação: conferir no baseline (T003) e no CI (Linux).
- **R-008 (baixo):** a trava conta só os casos Vitest; os 2 casos pytest não passam pela checagem automática de `skip`. Mitigação: o arquivo está no SHA256 da trava; revisão no converge.
- **R-009 (médio, Constitution V):** o servidor devolve a resposta guardada de um `requestId` repetido mesmo que os dados sejam outros. Decisão (Phase 2): no PATCH, a nova tentativa só reaproveita o `requestId` se a resposta for a mesma (mudou a resposta → id novo; se a primeira tinha chegado, a versão antiga dá `resident-changed` e a tela recarrega). No POST do nome, o id é mantido até dar certo e, se o nome devolvido for outro (repetição de um POST que tinha chegado), grava o nome digitado em seguida. Nunca há dois residentes por uma falha de rede.
- **R-012 (baixo):** as perguntas de data do passo a passo usam `type="date"` (seletor do aparelho), e não o teclado numérico da FR-010. Resolvido: o usuário decidiu manter o seletor (2026-12-08, converge). Ele pediu um ajuste posterior: o seletor da data de nascimento deve abrir uns 50 anos antes de hoje. Com o campo vazio, o seletor nativo abre em hoje e não há forma padrão de escolher onde abre: limitar o máximo bloquearia residentes mais novos, e preencher ao tocar gravaria uma data não escolhida. O ajuste ficou para estudo, em `.planning/backlog.md` → Ideias Futuras.
- **R-013 (médio):** achados do converge adiados por decisão do usuário (2026-12-08: "pode convergir o resto; se tiver ajustes faremos posteriormente"), todos em `.planning/backlog.md` → Ideias Futuras e na Phase 7 de `tasks.md`:
  - C1: alvos de 40 px nas abas, em Lista/Cards e em "Corrigir endereço" (FR-032).
  - C2: medir SC-001/SC-003/SC-004 e o rodapé com o teclado no celular real (T039/T042).
  - C4: restaurar as capturas de evidência de 001/003/004/006/007.
- **R-011 (médio, testes):** os E2E da 006 (`residents.spec.ts`) e da 007 (`cep.spec.ts`) rodam em 390, 768 e 1440 px; em 390 px a lista, o cadastro novo (agora passo a passo) e a edição (sanfona) mudaram de desenho, e esses testes procuram os controles do PC ("Abrir perfil", abas, "Salvar cadastro", rádio "Ativos"). Resolvido (2026-12-08, antes da publicação na prévia): os 6 testes de `residents.spec.ts` e os 3 de `cep.spec.ts` que usam o desenho do PC pulam 390 px com o motivo escrito (`pcOnly()` / `test.skip` por largura); `residents-mobile.spec.ts` cobre 390 px (passo a passo com foto e CEP, cadastro interrompido, lista/cards/＋, sanfona por `?secao=`, tela do residente, menu ⋯ pelo teclado e texto a 200%). E2E da área da equipe: 64 passam, 17 pulados por largura.
- **R-010 (baixo):** `AccessApp.go` passou a escolher a tela só pelo caminho (`?secao=` e `#` ficam no endereço), para os links da tela final abrirem a edição. A leitura do `?secao=` é da Phase 4 (T025).

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-08 | Phase 0 | Protótipo D5 aprovado, evidence.md, linha de base, trava 008 no CI; A1 resolvida | R-007 (ambiente Windows) |
| 2026-12-08 | Phase 1 | `completion.py` + serviço; espelho TS; fixture compartilhada (11 casos); 2 contratos pytest verdes | Testes de PostgreSQL no gate final |
| 2026-12-08 | Phase 2 | Passo a passo (`wizard.ts`, `ResidentWizardPage.tsx`), `CompletionSummary`, `mobile.ts`, rota no `AccessApp`, CSS; 2 contratos US1 verdes; 16 testes novos | Conferir o rodapé com o teclado aberto num celular real (quickstart) |
| 2026-12-08 | Phase 3 | Lista no celular (busca de uma linha, abas com contagem, lista/cards lembrados, ＋ flutuante) e etiqueta de incompleto; contrato US2 verde (5/5 no total) | Posição do ＋ no celular real |
| 2026-12-08 | Phase 4 | Sanfona no celular com "x de y" ao vivo e um "Salvar"; `?secao=` (celular e PC); `editPath()` no "Editar" do perfil; 6 testes novos | — |
| 2026-12-08 | Phase 5 | Tela do residente nova (cartão com QR, topo enxuto, menu ⋯, percentual, seções recolhíveis com "Editar"); testes da 006 atualizados; 7 testes novos | E2E em 390 px da 006/007 (R-011) |
| 2026-12-08 | Phase 6 (parte de T035) | Para publicar na prévia: `residents-mobile.spec.ts` (4 casos em 390 px), testes antigos de PC fora de 390 px (R-011), correções de CSS achadas pelo E2E a 200% (abas, etiqueta, topo e cabeçalho das seções quebram linha; colunas `minmax(0, 1fr)`); E2E da área 64 verdes, landing 54, pytest com PostgreSQL 427 + R-007 | Restaurar as evidências 001/003/004/006/007 sobrescritas pelo E2E; resto da Phase 6 |
| 2026-12-08 | Phase 6 | Prévia publicada (`abcb39c`); wireframe V7; README e CLAUDE.md; revisão de segurança sem achados; gate verde (CI) | T039 no celular real; aprovação do wireframe; restaurar evidências |

PRÓXIMO: T039 com o resultado do teste do usuário na prévia; aprovar o wireframe V7; depois `/sdd-converge 008-residentes-celular`.

## Arquivos Principais

- `frontend/src/features/residents/wizard.ts` — regras puras do passo a passo
- `frontend/src/features/residents/ResidentWizardPage.tsx` — tela do passo a passo
- `frontend/src/features/residents/CompletionSummary.tsx` — bloco do percentual (D5) e `sectionProgress`, reusados nas Phases 4–5
- `frontend/src/features/residents/mobile.ts` — `MOBILE_QUERY`/`useMobile`
- `frontend/src/features/residents/ResidentsListPage.tsx` — lista do celular e `IncompleteBadge`
- `frontend/src/features/residents/ResidentFormPage.tsx` — abas no PC, sanfona no celular, `?secao=`
- `frontend/src/features/residents/ResidentProfilePage.tsx` — cartão, menu ⋯, percentual, seções
- `frontend/tests/e2e/access/residents.spec.ts` — atualizado para o perfil novo; próxima fase roda e trata 390 px (R-011)

## Cuidados para Retomada

- `cleanAddress` e `dateLimits` saíram do `ResidentFormPage` para `format.ts` (Phase 2): o formulário e o passo a passo usam a mesma regra; a sanfona (Phase 4) também deve usar.
- Testes de tela do passo a passo: a gravação é assíncrona; espere a próxima pergunta aparecer antes de clicar de novo (senão o botão ainda está ocupado e o teste procura "Pular esta pergunta" cedo demais).
- O CEP preenchido grava `country: 'Brasil'` (regra da 007, `mergeCep`), mesmo sem campo de país no passo a passo.

## Resultado Final

Convergida em 2026-12-08 com pendências aceitas pelo usuário (R-013).

**Construído:**
- **Servidor:**
  - `completion.py` com 25 itens que contam e 10 essenciais; "Não informado" conta como vazio.
  - `completion` no residente; na lista, `completion` resumido mais `room`/`birthDate` quando o perfil vê o item.
  - Os ocultos aparecem só como quantidade.
  - Espelho TS e fixture compartilhada com 11 casos.
- **Celular (< 768 px):**
  - Lista com busca de uma linha, abas com contagem, lista/cards lembrados no aparelho e ＋ flutuante.
  - Passo a passo de 14 perguntas: cria no nome e depois um PATCH de uma chave por passo, com CEP da 007, foto, escolhas que avançam sozinhas e tela final com o percentual.
  - Edição em sanfona com "x de y" ao vivo e um "Salvar".
- **Todas as larguras:**
  - Tela do residente com cartão (foto, nome, QR), "Editar" na primeira seção com essencial faltando, menu ⋯ (histórico; arquivar com confirmação), bloco do percentual e seções recolhíveis com "Editar".
  - Etiqueta "Cadastro incompleto · n%" na lista; `?secao=` abre a seção ou a aba.
- **Testes:**
  - 5 contratos travados verdes; Vitest 266.
  - E2E da área: 64 verdes, com `residents-mobile.spec.ts` em 390 px e os testes de desenho do PC só a partir de 768 px (R-011). Landing 54.
  - pytest com PostgreSQL: 427 mais R-007.
- **Wireframe:** de referência na V7.
- **Publicação:** na prévia, `abcb39c`, CI `48099763595`; a produção não mudou.

**Desvios em relação ao plano:**
- **Nova tentativa de gravação** (R-009): repete o `requestId` só para a mesma resposta; o POST do nome confere o nome devolvido.
- **Roteamento** (R-010): `AccessApp.go` escolhe a tela só pelo caminho.
- **`{nome}` no passo a passo:** usa o nome de preferência inteiro (como no protótipo).
- **Vínculo e telefone do responsável:** são pulados sem o nome do responsável.
- **`cleanAddress`/`dateLimits`:** foram para `format.ts`.
- **"Editar" do topo** (`editPath()`): vale também no PC (FR-017).
- **Seções da tela do residente:** os contratos de admissão foram para a seção Admissão.
- **Texto a 200%:** o E2E achou rolagem lateral, e o CSS foi corrigido (quebra de linha nas abas, na etiqueta, no topo e nos cabeçalhos).
- **"‹" do passo a passo:** decide pela alteração da própria tela, em vez do aviso de saída (a falha intermitente vinha daí).
