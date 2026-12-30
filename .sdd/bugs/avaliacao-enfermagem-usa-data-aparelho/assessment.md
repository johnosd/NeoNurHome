# Bug Assessment: avaliação de enfermagem usa a data do aparelho

- **Veredito**: valid
- **Severidade**: medium
- **Origem**: CI `52660287347` (2026-12-30), `complementos.spec.ts` US3 falhando nos dois blocos E2E.
  Feature 020. Correção autorizada pelo usuário: só código local, sem commit nem publicação.

## Sintoma

Com o aparelho num fuso em que já é o dia seguinte, a nova avaliação vem com a data de amanhã e o
servidor recusa salvar (`future`). O esperado é "hoje" no fuso da casa.

## Causa

`AssessmentEditorPage.tsx` (`todayLocal`) monta a data com `getFullYear/getMonth/getDate` (fuso do
aparelho) e a usa como data inicial, como `max` do campo e como limite dos campos de data das
seções. O servidor compara com a data da casa (`assessment_service.py`, `HOUSE_TZ`).

## Reprodução

E2E `complementos.spec.ts -g US3` com `timezoneId: 'UTC'` às 23:14 de São Paulo (02:14 UTC):
2/2 falham, como no CI. Sem o `timezoneId`, no mesmo horário: passa.

## Proposed Remediation

Usar `todayIso()` de `residents/format.ts` (já existe, fuso `America/Sao_Paulo`) e remover
`todayLocal`.

## Files likely to change

- `frontend/src/features/residents/assessment/AssessmentEditorPage.tsx`
- `frontend/tests/unit/assessment-020.test.tsx`

## Tests to add or update

Vitest com o relógio e o `TZ` fixados num instante em que as datas diferem: valor e `max` do campo
de data são o dia da casa.

## Risks & Considerations

- Na correção de avaliação a data vem do registro (`current.assessedOn`): não muda.
- `access/logText.ts` formata horários no fuso do aparelho (só exibição): fora deste bug.
