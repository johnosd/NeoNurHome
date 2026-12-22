# Lógica — 018 Materiais

"Agora" e "hoje" vêm sempre do relógio injetado, convertido por `app.care.schedule.local_now` (fuso pela constante única `HOUSE_TZ`, constitution 1.3.0). Nunca `date.today()` nem `datetime.now()`.

## 1. Ordem das checagens numa escrita

1. Módulo ligado; senão 404.
2. **Papel antes de ler o corpo**: cadastro e fechamento só gestor/enfermeiro (403).
3. `requestId` (uuid) e reenvio: achado → devolve a vista atual com `200` (também na criação).
4. Alvo existe (404); residente não arquivado para **novo uso** (`409 resident-archived`).
5. `version` (material) → `409 item-changed`.
6. Validação → `400 invalid-field {field, reason}`, sem eco.
7. Escrita condicional no store (transação com o evento).

## 2. Validação

- Texto: `" ".join(raw.split())`; vazio = `required`; acima do limite = `too-long`.
- `name_key`: NFKD sem marcas combinantes, `casefold()`, espaços normalizados.
- `priceCents`: `int` (não `bool`), 0 a 999999; senão `invalid`.
- `quantity`: `int` (não `bool`), 1 a 99; padrão 1; senão `invalid`.
- `usedAt`: `YYYY-MM-DDTHH:MM` local; padrão agora; `> agora` = `future`; para o **cuidador**, `< 00:00 de ontem` = `too-old` (FR-009). Gestor e enfermeiro: qualquer passado.
- `month`: `YYYY-MM` (`bad-month`); `date`: `YYYY-MM-DD` (`bad-date`).

## 3. Período e dia (FR-017, FR-018)

```text
local = local_now(used_at)            # fuso da casa
day = local.date()
t = local.time()
period = "morning"   if 07:00 <= t < 12:00
         "afternoon" if 12:00 <= t < 19:00
         "night"     senão            # 19:00–23:59 e 00:00–06:59 do MESMO dia
```

A noite **não** é empurrada para o dia anterior: uma troca às 02h do dia 4 conta no dia 4 (contrato §3). O mês do uso é o de `day`. A consulta do mês busca `used_at` em `[00:00 do dia 1, 00:00 do dia 1 do mês seguinte)` no fuso da casa (`routine.house_instant`).

## 4. Preço e valor (FR-004, FR-007, FR-015, FR-020)

- Novo uso: `unit_price_cents` = preço **atual** do material no instante da gravação.
- Correção sem trocar o material: mantém o `unit_price_cents` e a cópia do material da linha corrigida.
- Correção que troca o material: preço atual e cópia do novo material.
- Valor = `quantity * unit_price_cents`, sempre inteiro. O fechamento nunca usa o preço atual.

## 5. Correção e anulação (FR-013, FR-014)

- Só a linha **vigente** muda: se já foi substituída, `409 use-changed`.
- Pode: o **autor** da linha vigente enquanto `hoje <= dia(used_at da linha vigente) + 1`; gestor e enfermeiro sempre. Outro cuidador: 403. Autor fora da janela: `409 window-closed`.
- A correção grava uma linha nova com `replaces_id`, `recorded_at = agora`, autor = quem corrigiu; campos não enviados vêm da vigente. Um `usedAt` novo segue as regras de §2 para quem corrige.
- Correção sem nenhuma diferença: `200` com a vista atual, sem gravar.
- Anular grava uma linha nova igual à vigente com `voided = true` e `void_reason`. Uma linha anulada não é corrigida nem anulada de novo (`409 use-changed`).
- Residente arquivado: correção e anulação continuam permitidas (decisão R-003, como a medicação R-019).

## 6. Aba do residente e sugestão (FR-010, FR-016)

- `uses`: vigentes não anulados do mês pedido, `used_at` decrescente.
- `totals`: por material (`item_id`), soma de `quantity` (e de valor para gestor/enfermeiro), ordenado por nome.
- `suggested`: `store.last_use(resident)`; vale só se o material existe e está ativo.

## 7. Fechamento (FR-017, FR-019)

```text
rows = agrupar usos vigentes não anulados do mês por (resident_id, item_id)
para cada uso: row[period].quantity += q; row[period].value += q*price; row.total idem
filtros: item_id, categoria (pela cópia `item_category`), resident_id
byDay: por `day`, quantidade e valor
residentName: nome atual do residente (006)
```

Com ~9.000 usos/mês, o cálculo em Python sobre uma consulta indexada por `used_at` cabe na meta de 2 s (SC-006); medir no quickstart.

## 8. Eventos (FR-024)

| Ação | Evento | `detail` |
| --- | --- | --- |
| criar material | `supply_item_created` | — |
| editar (inclui preço) | `supply_item_updated` | — (antes/depois em `supply_item_changes`) |
| desativar / reativar | `supply_item_deactivated` / `supply_item_activated` | — |
| excluir | `supply_item_deleted` | — |
| uso | `supply_used` | — |
| correção | `supply_use_corrected` | — |
| anulação | `supply_use_voided` | motivo |

Nunca preço em `detail` nem em log técnico.
