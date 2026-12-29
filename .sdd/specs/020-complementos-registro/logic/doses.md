# Lógica: dose aplicada e motivo (US1)

## 1. Medicamento de dose variável

- `parse_medication` (`medication/rules.py`) lê `doseVariable` (bool; ausente = `false`). Com `true`: `doseUnit` (obrigatório, 1–20) e `doseRule` (obrigatório, 1–500), e `dose` passa a ser `f"Dose variável ({unidade})"` (D-006), ignorando o que vier. Com `false`: `doseUnit` e `doseRule` viram `None` e `dose` segue obrigatório como na 017.
- `state_json` ganha `doseVariable`, `doseUnit`, `doseRule` (entram no antes/depois de `med_changes` e no histórico: AC7).
- Marcar ou desmarcar "dose variável" num medicamento em uso é uma edição comum (017): vale para as próximas doses; doses já registradas mantêm o que gravaram.

## 2. Registro (dose da Rotina, "se necessário", correção)

```text
validar(body, med, administered, prn, require_reason):
  if administered (ou prn):
      raw = body.appliedDose
      if med.dose_variable:
          if raw ausente/null/"": erro appliedDose required
          amount = decimal(raw)            # aceita "4", 4, "2,5"? NÃO: só ponto; vírgula = invalid
          if não número, <= 0, > 9999.99, mais de 2 casas: erro appliedDose invalid
          applied = (amount normalizado, med.dose_unit)
      elif raw presente e não null: erro appliedDose not-variable
      if body.reason presente e não null: erro reason not-allowed
  else:
      if body.appliedDose presente e não null: erro appliedDose not-allowed
      reason = body.reason
      if reason ausente/null: if require_reason: erro reason required  (senão None)
      elif reason not in REASONS: erro reason invalid
  note = regra da 017 (obrigatória no "não" e no prn)
```

- O valor vai como `Decimal` para `NewAdministration.applied_amount`; a visão usa `format(amount.normalize(), "f")` ("4", "2.5", "10").
- A unidade é sempre a do medicamento **no momento do registro** (`applied_unit`), como a cópia da 017.
- A correção valida de novo com o medicamento atual (se deixou de ser variável, a correção não pede dose aplicada).

## 3. Chave `require_reason` (D-007, R-001)

O contrato travado da 017 (`test_us2_fr010_fr018_fr020…`, linha da correção) aceita "não administrado" com nota e **sem motivo**. Por isso o motivo obrigatório depende de `MedicationSettings.require_reason`:

- `None` (padrão): ligado quando o store é o PostgreSQL montado pela partida (`settings.store is None`), desligado com store injetado (os contratos da 017);
- `True`/`False`: explícito (os contratos da 020 passam `True`).

A tela (020) **sempre** exige o motivo. Dose variável e dose aplicada não dependem da chave (nenhum contrato da 017 cria medicamento variável).

## 4. Onde aparece

- `rules.administration_view`: `applied` e `reason` só quando há valor (a `snapshot` não muda).
- Dose (`_dose_view`): `medication.doseVariable/doseUnit/doseRule`.
- Rotina: `doseRecord` nas linhas de dose, por um método opcional dos ganchos (`DoseHooks.records(task_ids)`, lido com `getattr` como o `many` da 017), uma consulta por lista.
- Tela: rótulos dos motivos em `frontend/src/features/medication/labels.ts` (`REASON_LABEL`): Recusou, Ausente, Em hospital, Dormindo, Retida por orientação, Medicamento em falta, Outro. Registro antigo sem motivo: "motivo não informado (registro anterior)".
- A tarefa da Rotina espelhada continua `skip_reason = "other"` com a nota (contrato 017): o motivo categorizado vive no registro de dose.
