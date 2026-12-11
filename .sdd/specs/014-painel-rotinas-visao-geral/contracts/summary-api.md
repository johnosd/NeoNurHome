# Contrato: resumo de rotinas do dia (014)

Somente leitura, sem corpo, sem escrita e sem dado novo. Mesmas convenções de `/api/care`
(sessão pelas dependências do acesso, `Cache-Control: no-store`, erros por `JSONResponse`).

## `GET /api/care/routine/summary?day=today|yesterday`

- `day` ausente = `today`. Qualquer outro valor: `400 {"error":"invalid-field","field":"day","reason":"invalid"}`.
- Qualquer perfil logado lê (gestor, enfermeiro, cuidador). Sem sessão: `401`. Cuidados desligado ou
  residentes desligado: a mesma resposta das demais rotas do módulo (`503 {"error":"care-unavailable"}`
  / `residents-unavailable`), sem contagem.
- "Hoje" e "Ontem" são os dias da casa (`America/Sao_Paulo`) pelo relógio do servidor.
- O servidor gera os dias que faltam antes de contar (`TaskSync.ensure`), como `GET /api/care/routine`.

### 200

```json
{
  "day": "today",
  "date": "2026-12-08",
  "today": "2026-12-08",
  "nowAt": "12:00",
  "total": 6,
  "counts": { "done": 1, "open": 3, "late": 1, "skipped": 1, "cancelled": 1 },
  "hours": [
    { "hour": 5, "done": 1, "open": 0, "late": 0, "skipped": 0 },
    { "hour": 6, "done": 0, "open": 0, "late": 0, "skipped": 0 }
  ],
  "pause": null,
  "previousLate": 5
}
```

| Campo | Regra |
| --- | --- |
| `day` | eco do pedido (`today` ou `yesterday`). |
| `date`, `today` | datas locais `AAAA-MM-DD` do dia mostrado e de hoje. |
| `nowAt` | `HH:MM` local agora quando `day = today`; `null` em `yesterday`. |
| `counts.done` | tarefas concluídas. |
| `counts.open` | `pending` + `in_progress` da Rotina (012). |
| `counts.late` | `late` da Rotina (30 min depois do horário, sem registro). |
| `counts.skipped` | não realizadas. |
| `counts.cancelled` | canceladas. Fora de `total` e de `hours`. |
| `total` | `done + open + late + skipped`. |
| `hours` | lista contínua, uma entrada por hora local de `from` a `to`, `from = min(6, primeira hora com tarefa)` e `to = max(22, última hora com tarefa)`. Cada entrada tem só `hour` (0–23) e as quatro contagens. A soma de cada contagem em `hours` = `counts` correspondente. |
| `pause` | `{ "since": "<ISO>" }` só quando `day = today` e a pausa geral da Rotina está ativa agora; senão `null`. |
| `previousLate` | com `day = today`: nº de tarefas de ontem ainda em `late`; com `day = yesterday`: `null`. |

### Privacidade (FR-019)

O JSON NÃO contém nome, foto, identificador de residente, nome de cuidado, observação nem
identificador de tarefa. O conjunto de chaves do topo é exatamente o da tabela acima.
