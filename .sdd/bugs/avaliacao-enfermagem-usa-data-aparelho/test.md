# Bug Test: avaliação de enfermagem usa a data do aparelho

- **Result**: verified
- **Data**: 2026-12-30

| Checagem | Resultado |
| --- | --- |
| Reprodução automatizada (Vitest, relógio em `2026-12-30T01:00Z`, `TZ=UTC`) | vermelho antes (`2026-12-30`), verde depois |
| typecheck, lint, Vitest 813/813, build | passaram |
| E2E `complementos.spec.ts` com `timezoneId: 'UTC'` | 6/6, mas às 00:06 da casa, quando as datas coincidem: não prova a correção |

A reprodução pelo E2E só é possível entre 21:00 e 00:00 da casa; o CI em UTC a repete nessa faixa.
