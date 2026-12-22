# Contrato HTTP — 018 Materiais (`/api/supplies/*`)

Convenções das features 010 a 017: sessão pela 004 (401 antes de tudo); `Origin`; `Cache-Control: no-store`; erros sempre por `JSONResponse` `{error, ...}`; corpo JSON lido **só depois** da checagem de papel (o cuidador recebe 403 mesmo com corpo inválido); 422 sem eco (`/api/supplies` entra em `INTERNAL_API`). Com o módulo desligado, toda rota responde `404 {"error":"not-found"}`. Instantes: `YYYY-MM-DDTHH:MM` no fuso da casa. Dinheiro: centavos inteiros (`priceCents`, `unitPriceCents`, `valueCents`).

**Regra de visibilidade (FR-022):** para o perfil cuidador, o servidor **omite** as chaves `priceCents`, `unitPriceCents` e `valueCents` de qualquer resposta.

## Erros

| `error` | Status |
| --- | --- |
| `forbidden` | 403 |
| `not-found` | 404 |
| `invalid-field` (`field`, `reason`) | 400 |
| `item-name-taken` | 409 |
| `item-code-taken` | 409 |
| `item-changed` (`version`) | 409 |
| `item-in-use` | 409 |
| `item-inactive` | 409 |
| `resident-archived` | 409 |
| `window-closed` | 409 |
| `use-changed` | 409 |
| `residents-unavailable` | 503 |

`reason` de `invalid-field`: `required`, `too-long`, `invalid`, `future`, `too-old`, `bad-month`, `bad-date`.

## Vistas

`ItemView` (só gestor e enfermeiro):

```json
{"id":"uuid","version":1,"name":"Fralda geriátrica M","code":"FRD-M-01","category":"Fraldas","unit":"unidade",
 "priceCents":240,"active":true,"createdBy":{"name":"…"},"createdAt":"2026-12-07T09:00",
 "updatedBy":{"name":"…"},"updatedAt":"2026-12-07T09:00"}
```

`Choice` (todos): `{"id","name","category","unit","priceCents"?}` — só os ativos.

`UseView`:

```json
{"id":"uuid","residentId":"uuid","itemId":"uuid",
 "item":{"name":"Fralda geriátrica G","category":"Fraldas","unit":"unidade"},
 "quantity":1,"usedAt":"2026-12-07T09:00","recordedAt":"2026-12-07T09:00",
 "day":"2026-12-07","period":"morning|afternoon|night","by":{"name":"Cuidador"},
 "corrected":false,"voided":false,"canCorrect":true,
 "unitPriceCents":260,"valueCents":260}
```

`item` é a cópia da época (com `code` só quando o material tem código; o mesmo no `Choice`); `corrected` = a linha substitui outra; `canCorrect` aplica a janela de FR-013 para quem pediu; `unitPriceCents`/`valueCents` só para gestor e enfermeiro.

## Rotas

| Método e caminho | Quem | Corpo / query | Resposta |
| --- | --- | --- | --- |
| `GET /api/supplies/items` | gestor, enfermeiro | — | `200 {items:[ItemView]}` (ativos e inativos, por nome) |
| `POST /api/supplies/items` | gestor, enfermeiro | `{requestId, name, code?, category, unit, priceCents}` | `201 {item}`; reenvio `200` |
| `POST /api/supplies/items/{id}` | gestor, enfermeiro | `{requestId, version, name, code?, category, unit, priceCents}` | `200 {item}`; sem diferença, não grava |
| `POST /api/supplies/items/{id}/active` | gestor, enfermeiro | `{requestId, version, active}` | `200 {item}` |
| `POST /api/supplies/items/{id}/delete` | gestor, enfermeiro | `{requestId, version}` | `200 {item}`; `409 item-in-use` |
| `GET /api/supplies/items/{id}/history` | gestor, enfermeiro | — | `200 {events:[{type, at, by:{name}, changes:{campo:{before,after}}|null}]}`, mais recente primeiro |
| `GET /api/supplies/residents/{rid}?month=YYYY-MM` | todos | `month` padrão: o atual | `200 {resident:{id,name,archived}, month, choices:[Choice], suggested: itemId|null, totals:[{itemId,name,unit,quantity,valueCents?}], uses:[UseView], permissions:{canRecord, canSeeValues, canBackdate}}` |
| `POST /api/supplies/residents/{rid}/uses` | todos | `{requestId, itemId, quantity?=1, usedAt?=agora}` | `201 {use}`; reenvio `200` |
| `POST /api/supplies/uses/{id}/correct` | autor (janela) ou gestor/enfermeiro | `{requestId, itemId?, quantity?, usedAt?}` | `200 {use}` (a linha nova) |
| `POST /api/supplies/uses/{id}/void` | autor (janela) ou gestor/enfermeiro | `{requestId, reason?}` | `200 {use}` com `voided: true` |
| `GET /api/supplies/closing?month=YYYY-MM&item=&category=&resident=` | gestor, enfermeiro | filtros opcionais | `200 {month, days, rows:[Row], totals:{morning,afternoon,night,total}, byDay:[{date, quantity, valueCents}], categories:[…]}` |
| `GET /api/supplies/closing/day?date=YYYY-MM-DD&item=&category=&resident=` | gestor, enfermeiro | | `200 {date, uses:[UseView + residentName]}` em ordem de `usedAt` |

`Row`: `{residentId, residentName, itemId, itemName, category, unit, morning:{quantity,valueCents}, afternoon:{…}, night:{…}, total:{…}}`, ordenadas por nome do residente e do material. Só linhas com quantidade > 0. `totals` soma as linhas filtradas.

- `uses` da aba e do dia: só vigentes e **não anulados**, mais recentes primeiro (aba) ou por `usedAt` (dia).
- `suggested`: material do último uso vigente e não anulado do residente, se ainda ativo; senão `null`.
- `permissions.canRecord`: residente não arquivado. `canBackdate`: gestor ou enfermeiro.

## Mudanças em rotas existentes

- `GET /api/access/me`: `modules` ganha `"supplies": true` **só quando ligado** (o contrato 010 compara `modules` por igualdade).
- `GET /api/logs`: nova origem `"supplies"` (rank 3 na ordem `(at, rank, id)`), com `supply {itemId, name}` e o residente; filtro por residente vale; oculta com o módulo desligado (`LogQuery.include_supplies`). `kind=supplies` filtra só essa origem.
