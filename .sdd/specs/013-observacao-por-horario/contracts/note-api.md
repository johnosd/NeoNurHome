# API: observação por horário (013)

Acrescenta ao formato de `.sdd/specs/012-rotina-cuidados/contracts/routine-api.md`. Nada do que existe muda de nome nem de tipo, exceto o sentido de `notes` (abaixo).

## Linha e detalhe da tarefa

- **`notes`**: passa a ser a observação **que vale** para o atendimento: a deste horário, quando existe, senão a da associação viva. Continua `null` sem nenhuma (FR-004).
- **`taskNote`**: `{"by": {"name": "…"}, "at": "2026-12-07T09:00", "replaces": true}` ou `null`. Existe só quando há observação deste horário. `replaces` é verdadeiro quando a associação também tem observação (a tela mostra "substitui a observação do cuidado"). `at` está no horário da casa, no formato de `holder.since`.
- Também na previsão (`id: null`): `notes` vem da associação e `taskNote` é `null`.

Só no detalhe (`GET /api/care/tasks/{id}` e respostas das ações):

- **`noteVersion`**: inteiro ≥ 0, a versão para editar a observação.
- **`permissions.canEditNote`**: gestor ou enfermeiro, situação gravada `pending` (Pendente, Atrasado ou Em atendimento, inclusive com reserva de outra pessoa), a janela da 012 aberta e o dia não posterior a hoje.
- **`guidance`**: `{"text": "…", "source": "task" | "assignment"}` ou `null`. É a orientação que valia ao concluir ou ao marcar não realizado (FR-012); `null` antes disso, ou se não havia orientação.

## `POST /api/care/tasks/{id}/note`

O corpo só é lido **depois** da permissão por perfil: o cuidador recebe `403` mesmo com corpo quebrado.

```json
{"requestId": "uuid", "version": 0, "text": "Hoje aferir deitado." }
```

- **`text`**: string ou `null`. As pontas são cortadas e os espaços internos repetidos viram um, como nas observações da associação (`schedule._notes`). Vazio ou `null` remove. Um texto igual ao da associação viva também remove (não fica guardado como substituição).
- **`version`**: o `noteVersion` que a tela tinha.

Ordem das checagens:

1. Sessão e origem (401, 403). Perfil cuidador: `403 {"error":"forbidden"}`.
2. Módulos desligados: `503` (residentes ou cuidados).
3. Corpo: JSON inválido `400 {"error":"invalid-field","field":"body","reason":"invalid"}`. `requestId` não UUID, `version` não inteiro ≥ 0 ou `text` que não é string nem `null`: `400 {"error":"invalid-field","field":"requestId"|"version"|"text","reason":"invalid"}`. Mais de 500 caracteres depois de normalizar: `reason: "too-long"`.
4. Reenvio do mesmo `requestId` já gravado: `200` com o estado atual, sem gravar.
5. Tarefa inexistente: `404 {"error":"not-found"}`.
6. Situação gravada diferente de `pending`: `409 {"error":"task-closed"}`.
7. Dia posterior a hoje ou janela da 012 fechada: `409 {"error":"window-closed"}`.
8. `version` diferente: `409 {"error":"task-changed","noteVersion": <atual>}`.
9. Texto normalizado igual ao que já vale como observação deste horário (ou nenhuma mudança efetiva): `200` sem gravar.
10. Grava: `200 {"task": <detalhe>}`.

## Logs

Os eventos `task_note_changed` (origem `care`) vêm com `resident`, `template` (nome do cuidado ou título da Atividade livre) e `detail: {"before": str | null, "after": str | null}`.

O atendimento do evento vem à parte, em `task: {"date": "2026-12-07", "time": "20:00"}` (dia e horário da casa, FR-007). O campo existe em todos os eventos de `GET /api/logs`: preenchido nos da Rotina ligados a um atendimento, `null` nos demais. `detail` não muda.
