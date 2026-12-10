# Bug Test: Rotina — reserva, registro e leitura

- **Result**: verified
- **Data**: 2026-12-10

## Reprodução (antes) e verificação (depois)

| # | Teste | Antes | Depois |
| --- | --- | --- | --- |
| 1 | `test_fechar_o_popup_so_libera_a_propria_reserva` (pytest) e caso 1 (Vitest) | falhou | passou |
| 2 | caso 2 (Vitest) e "Incluir e registrar" fechado antes da resposta | caso 2 falhou | passaram |
| 2 | reaberto antes da resposta, o popup novo não perde a reserva (Vitest) | já passava: guarda contra efeito da correção | passou |
| 3 | caso 3 (Vitest) | falhou | passou |
| 4 | três casos (Vitest) e E2E a 390 px | Vitest falhou | passaram |
| 6 | caso 6, no PC e no celular (Vitest) | falhou | passou |
| 7 | caso 7 (Vitest) | falhou | passou |
| 8 | caso 8 (Vitest) | falhou | passou |
| 9 | cor calculada no navegador (E2E a 390 px) | `rgb(163, 90, 12)`, com o CSS antigo refeito | `rgb(255, 255, 255)` |
| 10 | caso 10, com a linha na tela e fora do filtro (Vitest) | falhou | passou |

## Regressão

- `pytest backend/tests` com PostgreSQL (`TEST_DATABASE_URL`): 794 passaram, nenhum ignorado.
- Vitest: 596 passaram (46 arquivos).
- E2E `care-routine` + `shell` (porta 8867, porque a 8767 estava em uso por outro projeto): 21 passaram.
- `typecheck`, `biome lint`, `ruff check`, `ruff format --check` e build limpos.
- Travas 004, 009, 011, 012 e 013 íntegras.

## Não verificado

- Leitor de tela real (TalkBack/VoiceOver) e celular físico: o 8 e o 10 foram conferidos pelo nome acessível e pelo foco no DOM.
- Conexão lenta real: o 2 foi reproduzido atrasando a resposta no teste.
