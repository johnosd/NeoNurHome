# Bug Fix: avaliação de enfermagem usa a data do aparelho

- **Status**: applied
- **Data**: 2026-12-30

## Mudanças

- `AssessmentEditorPage.tsx`: `todayLocal` removida; data inicial, `max` e limite dos campos de data
  usam `todayIso()` de `residents/format.ts` (fuso da casa).
- `assessment-020.test.tsx`: caso novo com relógio em `2026-12-30T01:00Z` e `TZ=UTC`; falhava com
  `2026-12-30` e agora dá `2026-12-29`.

## Testes

typecheck, lint, Vitest 813/813 e build.

## Deviations from Assessment

Nenhuma. Sem commit nem publicação, como pedido.
