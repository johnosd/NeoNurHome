# Lógica: percentual de preenchimento e "Cadastro incompleto" (008)

Fonte: spec FR-025 a FR-030, Clarifications de 2026-12-08. Código: `backend/app/residents/completion.py` (oficial) e `frontend/src/features/residents/completion.ts` (espelho só para a contagem ao vivo na edição).

## Por que no servidor

O percentual conta **todos** os itens para **todos** os perfis (decisão do usuário), mas a tela de um perfil não recebe os valores ocultos (006: "um valor oculto nunca sai do servidor"). Só o servidor tem o cadastro inteiro, então só ele calcula. A tela recebe números e nomes de item, nunca valores.

## Quando um item conta como preenchido (`is_filled`)

| Item | Preenchido quando |
| --- | --- |
| `photo` | existe arquivo da categoria `photo` (não está em `data`) |
| `name`, `birthDate`, `cpf`, `room`, `admissionDate`, `healthStatus`, `sleep`, `eatingHabits`, `admissionReason`, `monthlyFee`, `paymentDay` | valor presente e, se texto, não vazio depois de `strip()` |
| `sex`, `maritalStatus`, `dependency`, `swallowingDifficulty`, `origin`, `arrival`, `informant` | valor presente e diferente de `"Não informado"` |
| `allergies` | `allergyStatus` ∈ {`"Nenhuma alergia relatada"`, `"Alergias informadas"`} (o texto `allergies` não decide) |
| `clinicalHistory` | lista `clinicalHistory` com ao menos 1 marcação **ou** `clinicalHistoryNotes` não vazio |
| `address` | `address` tem `street`, `number`, `city` e `state` não vazios |
| `contactName` / `contactRelationship` / `contactPhone` | algum responsável tem `name` / `relationship` / `phone` não vazio |

`"Não informado"` em qualquer campo conta como vazio. Itens fora dos 25 (`COUNTED`) nunca entram na conta.

## Essencial

`ESSENTIALS = photo, name, birthDate, cpf, address, room, admissionDate, dependency, allergies, contact`, nessa ordem. `contact` = **um mesmo** responsável com `name` **e** `phone`. `incomplete = algum essencial não preenchido`. `name` nunca falta (é obrigatório), mas fica na lista pela regra.

## Saída

```python
def completion(data, *, has_photo, hidden) -> dict:
    filled = {item: is_filled(item, data, has_photo=has_photo) for sec in COUNTED for item in COUNTED[sec]}
    total = 25
    percent = round_half_up(100 * sum(filled.values()) / total)   # inteiro; 1/25 = 4, 11/25 = 44
    missing_all = [e for e in ESSENTIALS if not essential_ok(e, data, has_photo)]
    visible = lambda e: not covered_items(e) & hidden            # contact -> {contactName, contactPhone}
    return {
        "percent": percent,
        "incomplete": bool(missing_all),
        "missing": [e for e in missing_all if visible(e)],
        "missingHidden": sum(1 for e in missing_all if not visible(e)),
        "sections": {
            sec: {
                "filled": sum(filled[i] for i in items),
                "total": len(items),
                "hiddenFilled": sum(filled[i] for i in items if visibility_item(i) in hidden),
            }
            for sec, items in COUNTED.items()
        },
    }
```

- `visibility_item(i)` é o próprio item (os 25 são itens do catálogo); `photo` e `name` nunca se ocultam.
- Arredondamento: metade para cima (`int(x + 0.5)` sobre o valor exato ou `Decimal`), nunca o `round` bancário do Python.
- `summary(data, has_photo)` = `{"percent", "incomplete"}`; igual para todos os perfis.
- Chamado em `ResidentsService.view` (com `hidden` do ator) e em `list_residents` (sem `hidden`). A foto já é buscada nos dois lugares.

## Espelho na tela (só edição em sanfona)

Na edição, o título de cada seção mostra `x de y` ao vivo: `x = visibleFilled(dados do formulário)[sec] + completion.sections[sec].hiddenFilled`, `y = sections[sec].total`. `visibleFilled` aplica a mesma tabela acima, ignorando itens em `hidden`. Como a tela não tem os valores ocultos, a parte oculta vem do servidor e não muda enquanto se edita. Seção com `total = 0` (Pertences e anexos) mostra o que tem ("3 itens no inventário · 2 documentos").

Os casos de `backend/tests/fixtures/completion_cases_008.json` (formato: `[{ "name", "data", "hasPhoto", "hidden", "expected": {percent, incomplete, missing, missingHidden, sections} }]`) são rodados pelo pytest contra `completion()` e pelo Vitest contra o espelho (`visibleFilled` + um `completion` local de teste). Divergência = os dois testes falham.

## Armadilhas

- Não usar o `counts` atual do formulário (006): ele soma informações de outro jeito e continua só nas abas do PC.
- `allergies` oculto cobre `allergyStatus` também (`visibility.item_of`).
- `clinicalHistory` oculto cobre `clinicalHistoryNotes`.
- Responsável com nome oculto para o perfil: `contactName` conta (está em `data`), mas é `hiddenFilled`.
