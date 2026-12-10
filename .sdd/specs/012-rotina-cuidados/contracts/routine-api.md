# API da Rotina (012)

## Regras gerais

- Todas as rotas ficam sob `/api/care`, que já está em `INTERNAL_API`: Origin checado, `no-store` e 422 sem eco.
- Erros saem sempre por `JSONResponse`.
- Escritas sem corpo Pydantic: o JSON é lido só depois da checagem de permissão (padrão da 011, D-007).
- Datas e horas na resposta são locais da casa:
  - data `YYYY-MM-DD`;
  - horário `HH:MM`;
  - momento `YYYY-MM-DDTHH:MM`.
- Erros comuns:

  | Status | Corpo | Quando |
  | --- | --- | --- |
  | 401 | | sem sessão |
  | 403 | `{"error":"origin-not-allowed"}` | origem não permitida |
  | 403 | `{"error":"forbidden"}` | perfil sem permissão |
  | 404 | `{"error":"not-found"}` | tarefa ou residente inexistente |
  | 503 | `{"error":"care-unavailable"}` | módulo de cuidados desligado |
  | 503 | `{"error":"residents-unavailable"}` | módulo de residentes desligado |
  | 400 | `{"error":"invalid-field","field":…,"reason":…}` | corpo ou campo inválido |

## `GET /api/care/routine?date=YYYY-MM-DD`

- Todos os perfis.
- Sem `date`, a data é hoje.
- Data inválida devolve `400 invalid-field date invalid`.
- Antes de ler, o servidor gera os dias pendentes até hoje (`ensure`, logic/tasks.md).

```json
{
  "date": "2026-12-07", "today": "2026-12-07", "forecast": false,
  "tasks": [TaskRow],
  "counts": {"pending": 0, "late": 0, "inProgress": 0, "done": 0, "skipped": 0, "cancelled": 0},
  "permissions": {"canRelease": false, "canAssign": false}
}
```

Notas:

- **`forecast`**: `true` só para datas depois de hoje. Nesse caso as linhas são calculadas a partir das associações vigentes de residentes ativos, sem gravar nada.
- **Datas de hoje e passadas**: trazem as tarefas gravadas, de residentes ativos e arquivados.
- **Ordem**: `scheduled_at`, depois `id`. Na previsão, `time` e depois o nome do residente.
- **`permissions`**:
  - `canRelease` vale para enfermeiro e gestor;
  - `canAssign` vale para quem edita residentes (gestor e enfermeiro).

`TaskRow`:

```json
{
  "id": "uuid | null (previsão)", "date": "2026-12-07", "time": "14:00",
  "resident": {"id": "…", "name": "Maria Fictícia"},
  "assignmentId": "…",
  "template": {"id": "…", "name": "Sinais vitais", "version": 1},
  "period": "Todos os dias às 07:00 e 14:00",
  "notes": "Aferir sentado." | null,
  "status": "pending | late | in_progress | done | skipped | cancelled",
  "alert": false, "lateRecord": false,
  "holder": {"name": "Ana", "since": "2026-12-07T09:00"} | null,
  "mine": false,
  "canStart": true
}
```

Campos da linha:

- **`period`**: o resumo atual dos agendamentos da associação (`schedule.summary`). É a coluna "Período" do wireframe V9, que mostra a recorrência.
- **`notes`** (ad-hoc 2026-12-10): as observações atuais da associação (011), também na previsão e no detalhe. Vazias ou só espaços, e sempre na atividade pontual, vêm `null`. A tela mostra o quadro "Observações do cuidado" no popup (nunca na cancelada) e a marca "Observações" na linha (protótipo `.docs/prototipos/rotina-observacao/`).
- **`holder`**: só aparece com reserva ativa.
- **`canStart`**: verdadeiro quando:
  - a situação é `pending` ou `late`;
  - a janela está aberta;
  - não há reserva ativa de outra pessoa.

  Com a reserva do próprio, `canStart` também é verdadeiro e a tela mostra "Continuar".

## `GET /api/care/tasks/{id}`

Detalhe da tarefa. Todos os perfis.

```json
{"task": TaskRow + {
  "version": 3,
  "fields": [field_view da versão da tarefa (010)],
  "record": {"values": {…}, "alerts": {"temperature": "high"}, "by": {"name": "…"},
             "at": "2026-12-07T09:03", "lateRecord": false} | null,
  "skip": {"reason": "refused", "note": "…" | null, "by": {"name": "…"}, "at": "…"} | null,
  "corrections": [{"at": "…", "by": {"name": "…"},
                   "changes": [{"key": "temperature", "label": "Temperatura", "before": "38.2", "after": "36.2"}]}],
  "permissions": {"canStart": true, "canComplete": true, "canSkip": true, "canRelease": false,
                  "canCorrect": false, "canUndoSkip": false}
}}
```

- **`changes`**: só as chaves que mudaram, na ordem dos campos. `label` vem da versão da tarefa.
- **Formato dos valores**:
  - `integer`: número JSON;
  - `decimal`: texto canônico (`"38.2"`, `"120"`);
  - `yesno`: booleano;
  - `multiple`: lista;
  - os demais: texto;
  - campo vazio: `null`.

## Ações: `POST /api/care/tasks/{id}/{ação}`

Toda ação de escrita responde `200 {"task": detalhe}` em caso de sucesso.

| Ação | Corpo | Quem | Recusas |
| --- | --- | --- | --- |
| `start` | `{}` | todos | 409 `task-taken` `{holder:{name}, since}`; 409 `task-closed`; 409 `window-closed` |
| `release` | `{}` | o dono da reserva, enfermeiro, gestor | 403 `forbidden` (cuidador e reserva alheia ativa) |
| `complete` | `{requestId, values}` | todos | 400 `invalid-field` `values.<key>` (`required`, `invalid`); 409 `task-taken`, `task-closed`, `window-closed` |
| `skip` | `{requestId, reason, note?}` | todos | 400 `invalid-field` `reason invalid` / `note required` / `note too-long`; 409 `task-taken`, `task-closed` |
| `undo-skip` | `{requestId, version}` | o autor, enfermeiro, gestor | 403; 409 `task-changed {version}`; 409 `task-closed`; 409 `window-closed` |
| `correct` | `{requestId, version, values}` | o autor, enfermeiro, gestor | 403; 400 `invalid-field`; 409 `task-changed {version}`; 409 `task-closed` |

- **Ordem das checagens** (a mesma de todas as escritas):
  1. sessão e Origin;
  2. módulos ligados;
  3. tarefa existe (404);
  4. permissão de papel (403), antes de ler o corpo;
  5. `requestId` com replay (200 com o estado atual);
  6. janela (`window-closed`);
  7. validação do corpo (400);
  8. escrita condicional no store (`task-taken`, `task-closed`, `task-changed`).
- **`release`** sem reserva ativa: `200` sem mudança.
- **`leave`** (2026-12-10, correção): mesmo corpo e resposta do `release`, para todos os perfis, mas libera só a **própria** reserva. Sem reserva própria ativa (vencida, ou já de outra pessoa): `200` com o estado atual, sem mudança e sem evento. A tela usa `leave` ao fechar o popup e em "Liberar"; `release` fica só em "Liberar a reserva".
- **`start`** com a própria reserva ativa: renova a reserva, sem evento.
- **`skip`** não tem limite de data.
- **`undo-skip`** só com a janela aberta. A tarefa volta a `pending`.
- **Permissões que dependem de autor ou dono**: checadas no servidor depois de ler a tarefa, antes do corpo.

## `GET /api/care/residents/{id}/records?before=<cursor>&limit=20`

Todos os perfis. Concluídos e não realizados do residente, do mais recente para o mais antigo (`done_at`, `id`).

```json
{"records": [{"taskId": "…", "date": "2026-12-07", "time": "22:00",
              "template": {"id": "…", "name": "…", "version": 1},
              "status": "done | skipped", "alert": true, "alerts": {"temperature": "high"},
              "by": {"name": "…"}, "at": "2026-12-08T06:00", "lateRecord": true,
              "skip": null}],
 "next": "cursor opaco | null"}
```

- `limit` vai de 1 a 50.
- O cursor é opaco, com `(done_at, id)` codificado.
- Residente inexistente devolve 404.

## Logs (`GET /api/logs`, 009)

Os eventos `task_*` entram como `kind: "care"`, com `resident {id, name}` e `template {id, name, version}`. O filtro por residente os inclui.

## Pausa geral (US8)

- O `GET /api/care/routine` passa a trazer também:
  - `"pause": {"active": true, "since": "YYYY-MM-DDTHH:MM", "by": {"name"}, "reason": "…", "resumeOn": "YYYY-MM-DD" | null} | null`; `active` diz se a pausa vale agora (a faixa de um dia passado ou de uma pausa já retomada vem com `false`), para a tela escolher entre "Pausar" e "Retomar" (Phase 9);
  - `"notGenerated": false`;
  - `canPause` (no nível de cima da resposta, não dentro de `permissions`), verdadeiro só para o gestor. O contrato us1, travado antes da US8, compara `permissions` por igualdade (R-015).
- `POST /api/care/routine/pause {requestId, reason, resumeOn?}`:
  - só o gestor; os outros perfis recebem 403;
  - `400 invalid-field reason required|too-long`;
  - `400 invalid-field resumeOn invalid|past-date`;
  - com uma pausa já ativa: 200 sem efeito.
- `POST /api/care/routine/resume {requestId}`:
  - só o gestor;
  - sem pausa ativa: 200 sem efeito.
- As duas ações respondem `200` com o corpo do `GET /api/care/routine` de hoje.
- Em Logs, os dois eventos aparecem como `kind: "care"`, com `template: null`, `resident: null` e o motivo no `detail`.

## Atividade pontual (US9)

O `TaskRow` ganha estes campos:

- `"kind": "scheduled" | "adhoc"`;
- `"title": "…" | null`;
- `"addedBy": {"name"} | null`;
- `"cancelReason": "…" | null`.

Na Atividade livre, `template` vem nulo e `title` vem preenchido. As permissões ganham `canCancel`.

- `GET /api/care/routine/options` (todos os perfis): `{"residents": [{id, name}], "templates": [{id, name, version}]}`, com residentes ativos e modelos disponíveis, para o formulário "Incluir atividade".
- `POST /api/care/tasks {requestId, residentId, templateId? | title?, when: "now" | {date, time}}` (todos os perfis) → `201 {"task": detalhe}`; um reenvio devolve `200`. Recusas:
  - `400 invalid-field` em `template` (`required`), `title` (`too-long`), `when` (`invalid`), `when.date` (`past-date`, `too-far`) ou `when.time` (`invalid-time`);
  - `404` para residente inexistente;
  - `409 resident-archived`;
  - `409 template-unavailable`.
- `POST /api/care/tasks/{id}/cancel {requestId, reason}` (quem incluiu, enfermeiro ou gestor) → `200 {"task"}`. Recusas:
  - `403`;
  - `400 invalid-field reason required|too-long`;
  - `409 task-taken`;
  - `409 task-closed`, quando a tarefa é agendada ou não está pendente.
- A conclusão de uma Atividade livre usa `values: {"note": "…" | null}`.
