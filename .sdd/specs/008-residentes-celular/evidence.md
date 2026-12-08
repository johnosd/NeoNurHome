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
