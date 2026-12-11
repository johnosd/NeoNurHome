# API — variáveis de cuidado

Convenções de `/api/care` (010/011): sessão primeiro (401), depois o módulo (503 `care-unavailable`), erros por `JSONResponse`, `no-store`. Nas escritas **não há corpo Pydantic**: o perfil é checado antes de ler o corpo (`read_body` de `assignment_routes.py`).

## Variável

```json
{
  "code": "temperatura", "name": "Temperatura", "type": "decimal", "unit": "°C",
  "min": 35, "max": 36.9, "options": [], "active": true, "version": 1, "builtIn": true,
  "used": true, "usedBy": 2, "updatedAt": "…", "updatedBy": "Sistema"
}
```

- `options`: `[{"label": "Andador", "active": false}]`. `usedBy`: modelos não excluídos que a usam hoje.

| Rota | Quem | Corpo | Resposta |
| --- | --- | --- | --- |
| `GET /api/care/variables` | gestor, enfermeiro | | `{"variables": […], "permissions": {"canEdit": bool}}` |
| `POST /api/care/variables` | gestor | `{requestId, variable}` | 201 `{"variable"}`; reenvio 200 |
| `PUT /api/care/variables/{code}` | gestor | `{requestId, version, variable}` | `{"variable", "changed"}` |
| `POST /api/care/variables/{code}/deactivate` ou `/activate` | gestor | `{requestId, version}` | `{"variable"}` |
| `GET /api/care/variables/{code}/versions` | gestor | | `{"versions": [{number, at, actorName, summary, active, variable}]}`, da mais nova à mais antiga |
| `POST /api/care/templates/{id}/fields/{key}/link` | gestor | `{requestId, variable, unitConfirmed?}` | `{"template"}` |

`variable` no corpo: `{name, type, unit?, min?, max?, options?}`. O `code` nunca vem da tela.

## Erros

| Código | Quando | Extra |
| --- | --- | --- |
| 403 `forbidden` | perfil, antes do corpo | |
| 400 `invalid-field` | validação (mesmos motivos da 010) | `field: "variable.<name\|type\|unit\|min\|max\|options>"` ou `requestId`/`version`, `reason` |
| 404 `not-found` | variável, modelo ou chave inexistente | |
| 409 `name-taken` | nome já usado, inclusive por desativada | |
| 409 `variable-changed` | versão velha | `version` |
| 409 `variable-in-use` | mudança proibida depois do uso | `field: "type"\|"unit"\|"options"` |
| 409 `link-refused` | vínculo incompatível | `reason`, na ordem de `logic/variables.md` §5 |

## O que muda nas rotas existentes

- **Campo de modelo** (`/templates`, detalhe de tarefa): ganha `"variable": "<code>"` **só quando há variável**. Sem a chave = campo livre. Nome, unidade, faixa e alternativas já vêm resolvidos.
- **Salvar modelo** (`POST`/`PUT /templates`): o campo aceita `variable`. Erros novos, `400 invalid-field` em `fields.<i>.variable`: `unknown-variable`, `inactive-variable`, `duplicate-variable`, `variable-changed`.
- **`GET /templates/{id}/versions/{n}`**: definição como foi gravada, sem resolver.
- **Tarefa concluída**: `fields[].options` inclui a alternativa desativada que o registro já usa.
- **Logs**: tipos `variable_created`, `variable_updated`, `variable_deactivated`, `variable_activated`, `variable_linked`; `detail: {"variable": "<nome na época>"}`. `template` só em `variable_linked`.

## Leitura interna (FR-026, sem rota)

`app.state.care.observations`: `series(resident_id, variable, since=, until=)`, `out_of_range(variable, since=, until=)` e `for_task(task_id)`.
