# Evidências: 008-residentes-celular

## Aprovações do usuário

| Data | O quê | Origem |
| --- | --- | --- |
| 2026-12-08 | Protótipo 1 (lista no celular) aprovado como está | `.docs/prototipos/residentes-celular/1-lista.html`; resposta "1 aprovado" |
| 2026-12-08 | Protótipo 2: proposta A (passo a passo) para criar e C (sanfona) para editar; "cadastro mínimo e completar depois" e "quanto falta" da B | `2-cadastro-novo.html`; resposta "gostei do A e do C… pode aplicar" |
| 2026-12-08 | Protótipo 3 (tela do residente) aprovado como está | `3-perfil.html`; Clarifications da spec |
| 2026-12-08 | Lista dos 25 itens que contam, 10 essenciais, "Não informado" não conta, percentual igual para todos, "o que falta" só com itens visíveis | spec, Clarifications |
| 2026-12-08 | D5: desenho do percentual (protótipo 4) aprovado como está | `4-percentual.html`, `prints/4-percentual.png` |
| 2026-12-08 | Girar o celular no passo a passo: continua no passo a passo (A1 do Analyze, R-006) | resposta "Continua no passo a passo" |

## Linha de base (T003, 2026-12-08)

- Contratos 008: 3 Vitest vermelhos (`Error: not implemented` ×2; `Unable to find … "Cadastrar residente"`) e 2 pytest vermelhos (`KeyError: 'completion'`).
- `npm.cmd --prefix frontend test`: 217 verdes + 3 contratos 008 vermelhos (29 arquivos).
- `npm.cmd --prefix frontend run typecheck` e `run lint`: limpos.
- `pytest backend/tests` (sem `TEST_DATABASE_URL`): 369 verdes, 43 ignorados (PostgreSQL), 2 contratos 008 vermelhos e 3 falhas de `test_release_script.py` (gcloud falso pela Bash no Windows; R-007, anteriores à 008).
- `ruff check backend` e `ruff format --check backend`: limpos.
- Travas: ver registro da Phase 0 em `tasks.md`.

## Publicação na prévia (2026-12-08)

- Autorizada pelo usuário ("Sim, publicar"). Push de `main` com avanço rápido (`7aa7fc1..abcb39c`) e do branch `feature/landing-login`.
- CI `48099763595`: `checks` e `deploy-preview` verdes. `GET /api/public/version` da prévia: commit `abcb39c9cb1dc917daf72b36c4c892de010e3514`.
- Sem migração e sem recurso de nuvem novo. A produção não mudou.
- Antes do push, rodado localmente:
  - `test:e2e:access`: 64 verdes e 17 pulados por largura (R-011).
  - `test:e2e`: 54 verdes.
  - `pytest backend/tests` com `TEST_DATABASE_URL`: 427 verdes mais as 3 falhas de R-007.
  - Vitest: 266 verdes, 12 rodadas seguidas sem falha depois da correção do "‹".

## E2E no celular (T035)

`residents-mobile.spec.ts` em 390 px, 4 casos verdes. Capturas em `screenshots/e2e/`:
- passo a passo: nome, foto, CEP, vínculo e fim;
- lista e cards;
- edição em sanfona;
- tela do residente e menu;
- texto a 200%.

O E2E a 200% achou rolagem horizontal na lista e na tela do residente (abas, etiqueta, topo e cabeçalhos das seções sem quebra de linha). Foi corrigido no CSS.

## Wireframe de referência (T036, FR-034)

`.docs/design-system/wireframes/wireframes-casa-belotti.html` passou para a V7: um bloco novo no fim, no mesmo formato dos blocos V2–V6. Ele traz:
- **Lista:** no celular, busca de uma linha, abas, lista/cards e ＋; no PC, ganha a etiqueta.
- **Passo a passo:** as 14 perguntas, com CEP fictício.
- **Sanfona:** a edição no celular.
- **Tela do residente:** em todas as larguras.
- **Percentual:** calculado pela mesma regra do servidor.
- **Mapa das telas:** atualizado.

O rótulo da prévia virou "V7 · residentes no celular". Capturas em `.docs/design-system/wireframes/capturas-v7/` (celular 390 px e PC 1440 px), sem erro de JavaScript na página.

## Revisão de segurança (T038)

Escopo: o diff da 008, com foco em valores ocultos e no que fica guardado no aparelho. Nenhum achado.

- **Lista** (`list_residents`): `room` e `birthDate` só saem quando há valor e o perfil vê o item. `completion` na lista traz só `percent` e `incomplete`.
- **Tela do residente** (`view` → `completion`):
  - `missing` lista só os essenciais visíveis; o essencial "contact" é coberto por `contactName` e `contactPhone`.
  - Os ocultos aparecem só como quantidade (`missingHidden` e `sections[s].hiddenFilled`). Isso é o R-001, aceito pelo usuário na especificação.
  - Os contratos pytest conferem que o CPF oculto não aparece em nenhuma resposta.
- **Telas:**
  - `CompletionSummary` nomeia só as chaves de `missing`.
  - O cartão do residente omite os itens em `hidden`.
  - O passo a passo não mostra a pergunta de item oculto.
  - Não há `dangerouslySetInnerHTML` nem `innerHTML` nas telas novas.
- **No aparelho:** fica só a preferência "lista"/"cards" (`localStorage`, chave `neonur.residentes.exibicao`), sem nenhum dado de residente.
- **Endereço da página:** `?secao=` é conferido contra a lista de seções; `AccessApp.go` só troca de tela pelo caminho interno.
