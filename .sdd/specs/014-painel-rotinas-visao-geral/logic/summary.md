# Lógica: resumo de rotinas e painel (014)

## Servidor: uma função pura e uma chamada

`backend/app/care/summary.py` (novo, puro, sem FastAPI nem banco):

```python
FLOOR_HOUR = 6   # eixo mínimo (FR-012)
CEIL_HOUR = 22

def summarize(tasks: Sequence[TaskRecord], now: datetime) -> dict:
    """counts, total e hours de UM dia. `now` é o relógio injetado (com fuso)."""
    counts = {"done": 0, "open": 0, "late": 0, "skipped": 0, "cancelled": 0}
    by_hour: dict[int, dict[str, int]] = {}
    for task in tasks:
        shown = task_status(task, now)                 # a MESMA regra da Rotina (routine.py)
        key = {"done": "done", "pending": "open", "in_progress": "open",
               "late": "late", "skipped": "skipped", "cancelled": "cancelled"}[shown]
        counts[key] += 1
        if key != "cancelled":
            hour = local_now(task.scheduled_at).hour    # hora AGENDADA no fuso da casa, não a do registro
            by_hour.setdefault(hour, {...zeros...})[key] += 1
    low = min([FLOOR_HOUR, *by_hour]); high = max([CEIL_HOUR, *by_hour])
    hours = [{"hour": h, **by_hour.get(h, zeros)} for h in range(low, high + 1)]
    total = counts["done"] + counts["open"] + counts["late"] + counts["skipped"]
    return {"counts": counts, "total": total, "hours": hours}
```

`TaskService.routine_summary(actor, raw_day)` (mesma estrutura de `routine()`):

1. `self.sync.residents_store()` (residentes ligado) e `now = self.clock()`; `today = local_now(now).date()`.
2. `raw_day` `None | "today"` -> hoje; `"yesterday"` -> hoje - 1; outro -> `CareError("invalid-field", field="day", reason="invalid")`.
3. `await self._ready()`; `await self.sync.ensure(now)` (gera ontem e hoje se faltarem).
4. `stored = await self.tasks.list_day(day)`; `body = summarize(stored, now)`.
5. `nowAt`: `local_now(now).strftime("%H:%M")` se hoje; `None` se ontem.
6. `pause`: se hoje, `p = await self._pause_on(today)`; `{"since": p["since"]}` quando `p and p["active"]`; senão `None`.
7. `previousLate`: se hoje, contar em `await self.tasks.list_day(today - 1 dia)` as que têm `task_status(...) == "late"`; se ontem, `None`.
8. Montar `{day, date, today, nowAt, total, counts, hours, pause, previousLate}` (ordem e chaves do contrato).

Nenhuma consulta nova no store: `list_day` já existe nos dois stores (memória e PostgreSQL). Nada é
gravado. Ad hoc entra como qualquer tarefa (tem `scheduled_at`).

## Frontend: estado do painel (`RoutinePanel`)

- Estado: `day: 'today' | 'yesterday'` (padrão `today`), `data: Summary | null`, `stale: {at: string} | null`, `focus: 'done'|'open'|'late'|'skipped'|null`, `selectedHour: number | null`.
- `useSummary(day)` (hook): carrega ao montar e ao trocar `day`; `setInterval(60_000)` só enquanto `document.visibilityState === 'visible'`; ao evento `visibilitychange` para visível, carrega na hora e retoma o ciclo; limpa tudo ao desmontar (Vitest roda com `isolate: false`).
- Uma resposta atrasada (de um pedido anterior) não substitui a de um pedido mais novo (contador de pedido, como `RoutinePage.load`).
- Falha com `data` já carregado: mantém `data`, `stale = {at: hora da última boa}`; falha sem `data`: erro + "Tentar novamente". Sessão expirada: `handleUnauthenticated(failure)` como as demais telas.
- Trocar `day` limpa `focus` e `selectedHour`.
- O frontend NUNCA recalcula situação: só desenha `counts` e `hours`. A altura de uma coluna é `(done+open+late+skipped) / maxColuna`, com `maxColuna` = maior soma de todas as colunas do eixo (mínimo 1).
- A linha "agora" fica em `((hourIndex(nowHour) + minutos/60) / hours.length)` da largura, só com `nowAt` e se a hora de `nowAt` estiver no eixo.
- Veredito: `total === 0` -> sem etiqueta; `counts.late > 0` -> "N em atraso"; senão "Sem atrasos".
- Aviso de ontem (P2): `day === 'today' && previousLate > 0` -> botão "N de ontem ainda em atraso" que faz `setDay('yesterday')`.
- Link "Abrir a Rotina" (P2): `/app/rotina?data=<date>` + `&mostrar=late` quando `counts.late > 0`. A Rotina lê `data` (AAAA-MM-DD) e `mostrar` (uma das chaves de `SHOW`) da URL ao abrir; valor inválido é ignorado.
