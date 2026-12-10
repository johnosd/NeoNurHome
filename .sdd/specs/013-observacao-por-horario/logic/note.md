# Lógica: observação deste horário (013)

## Qual observação vale

```text
effective(task, assignment):
  se task.note não é None: devolve (task.note, "task")
  se task.assignment_id e a associação está viva e tem notes: devolve (notes, "assignment")
  devolve (None, None)
```

- A linha, o detalhe e a previsão usam `effective`. Na previsão não há tarefa, então vale só a associação.
- `taskNote.replaces` = `task.note is not None` e a associação viva tem `notes`.

## Gravar (`TaskService.set_note`)

```text
set_note(actor, task_id, read):
  se actor não é gestor nem enfermeiro: forbidden          # antes de ler o corpo
  body = read(); rid = requestId; version = version; text = normalizar(body.text)
  se rid já gravado: devolve o detalhe atual
  task = buscar (404)
  se task.status != pending: task-closed
  se task.day > hoje ou não window_open(task, agora): window-closed
  se task.note_version != version: task-changed {noteVersion}
  assoc = notes da associação viva (ou None)
  novo = None se text is None ou text == assoc, senão text
  se novo == task.note: devolve o detalhe atual            # nada muda
  store.set_note(task, expected_version=version, text=novo, ...)
```

- A checagem de versão vem antes do "nada muda", para que uma tela desatualizada sempre receba o aviso.
- `set_note` não toca na reserva nem na situação (FR-011). Ele incrementa `version` (a tarefa mudou) e `note_version`.
- Não há `ensure`/`reconcile` aqui: a observação não muda a geração das tarefas.

## Fotografia da orientação (FR-012)

- Feita **dentro** do `complete`/`skip` do store, na mesma transação, para não haver atendimento concluído sem fotografia. O Protocol travado da 012 não muda de assinatura: o PostgreSQL lê `care_assignments.notes` no mesmo SQL, e o fake da 013 consulta o store de associações.
- `undo_skip` limpa a fotografia. A tarefa volta a `pending`, e a próxima conclusão fotografa de novo.

## Mudanças da associação (FR-010)

- `reconcile` (012) reaproveita a linha da tarefa, então a observação continua com ela. Ao cancelar, a observação continua visível na cancelada. A tarefa nova de outro horário nasce sem observação.
- A associação mudar de `notes` não mexe em `care_tasks.note`, e a linha passa a mostrar o texto novo da associação só onde não há observação deste horário.
