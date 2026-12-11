# Lógica — observações

## 1. De valores para observações

`observations_of(resolvida, gravada, values, alerts, only=None)`, na ordem dos campos:

| Tipo do campo | `kind` | Valor |
| --- | --- | --- |
| `integer`, `decimal` | `number` | `Decimal(str(v))`, nunca `float` |
| `yesno` | `yesno` | `flag`; **`False` é um valor e gera linha** |
| `time` | `time` | `moment` |
| `single`, `multiple` | `option` | uma linha por alternativa marcada, em `text` |
| `text`, `textarea` | `text` | `text` |

- `None` (vazio) não gera linha. Não realizado e cancelado não passam por aqui.
- `variable` = código em vigor. `via_link` = a chave é livre na versão **gravada** do modelo.
- `field_label`, `unit`, `range_*` e `alert` saem da definição resolvida: é a fotografia.
- Atividade livre: `template_id` nulo, campo `note`, sempre livre.

## 2. Concluir

O serviço resolve a definição **uma vez** e usa a mesma para validar, calcular alertas e montar as observações. Na transação do store: travar a tarefa → `UPDATE` → `INSERT` das observações (`measured_at = recorded_at = now`) → evento. Qualquer falha desfaz tudo.

## 3. Corrigir

```text
mudou  = chaves em que o valor novo difere do gravado
alerts = alerts(novos)[k] para k em mudou  +  task.alerts[k] para k fora de mudou
store.correct(values, alerts, observations=observations_of(…, only=mudou), replaced=mudou)
```

Na transação: travar → situação e versão → `care_task_corrections` → substituir as **vigentes** da tarefa com `field_key` em `replaced` → `INSERT` das novas com `measured_at = done_at` **original** e `recorded_at = now` → evento.

- Esvaziar um campo substitui a linha e não insere nenhuma.
- Múltipla escolha alterada substitui todas as linhas do campo.
- Reenvio: `RequestReplayed` antes de tudo, como hoje.

## 4. Ler

Sempre pela visão `care_observation_series`.

- Variável em vigor da linha: se é livre ou veio de vínculo, o vínculo mais recente de `(template_id, field_key)`, e na falta dele o código gravado; senão, o código gravado.
- `series`: `measured_at >= since AND measured_at < until`, por `measured_at, id`.
- `out_of_range`: `count(DISTINCT resident_id) FILTER (WHERE alert = 'high')` e o mesmo para `low`. Um residente pode contar nos dois.
- `for_task` lê a tabela com as substituições (auditoria e testes), não a visão.

## 5. Exemplo da visão em colunas (etapa 2 e consulta direta)

```sql
SELECT measured_at,
       max(value_number) FILTER (WHERE variable_code = 'temperatura') AS temperatura,
       max(value_number) FILTER (WHERE variable_code = 'frequencia_cardiaca') AS fc
  FROM care_observation_series
 WHERE resident_id = :residente AND measured_at >= now() - interval '30 days'
 GROUP BY task_id, measured_at ORDER BY measured_at;
```

Com a FC removida do formulário, a coluna `fc` vem preenchida até a última vez e vazia depois.
