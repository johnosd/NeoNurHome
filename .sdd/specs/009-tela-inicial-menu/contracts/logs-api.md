# Contrato HTTP — Logs (009)

## `GET /api/logs`

Só gestor com sessão pronta. Cabeçalhos como as demais rotas internas (`Cache-Control: no-store`).

Parâmetros de consulta (todos opcionais): `kind=all|access|residents`, `account=<uuid>`,
`resident=<uuid>`, `since=<ISO>`, `until=<ISO>`, `before=<cursor>`, `limit=1..200` (50).

### 200

```json
{
  "events": [
    {
      "id": "r-40",
      "at": "2026-12-08T14:32:00+00:00",
      "kind": "residents",
      "type": "resident_updated",
      "actor": { "name": "Bruna Lima", "username": null },
      "target": null,
      "resident": { "id": "6f1c…", "name": "Maria José da Silva" },
      "detail": {},
      "changes": { "room": { "before": null, "after": "Quarto 3" } }
    },
    {
      "id": "a-12",
      "at": "2026-12-08T09:12:00+00:00",
      "kind": "access",
      "type": "password_reset",
      "actor": { "name": "Ana Souza", "username": "ana.souza" },
      "target": { "username": "caio.r" },
      "resident": null,
      "detail": {},
      "changes": {}
    }
  ],
  "next": "MjAyNi0xMi0wOFQwOToxMjowMCswMDowMHwwfDEy"
}
```

- `id`: texto único entre as origens (`a-<id>` acesso, `r-<id>` residentes); serve de `key` na tela.
- `kind`: `access` | `residents`. `type`: os tipos já existentes de `access_audit` e
  `resident_history` (`visibility_changed` vem com `resident: null` e `changes` do item/perfil).
- `actor`: `name` pode ser `null` em acesso técnico (ex.: `login_failed` de conta inexistente não
  é registrado; `bootstrap` sem ator). `username` só em acesso.
- `detail`: só chaves `reason`, `from`, `to`, `role` (regra de `event_view`). `changes`: formato do
  histórico da 006 (`before`/`after`, `"hidden"` quando mascarado).
- `next`: cursor opaco ou `null`.

### Erros

| Status | Corpo | Quando |
| --- | --- | --- |
| 401 | `{"error": "unauthenticated"}` (o mesmo da 004) | sem sessão |
| 403 | `{"error": "forbidden"}` | perfil não gestor |
| 403 | `{"error": "password-change-required"}` | senha temporária |
| 422 | `{"error": "invalid-request"}` | `kind`, `limit`, datas ou cursor inválidos |
| 503 | `{"error": "access-unavailable"}` | sem banco |

## Telas que consomem

- `LogsPage` (`/app/logs`): `?tipo=acessos|residentes` na URL inicial pré-seleciona o tipo;
  `/app/acessos` faz `replaceState` para `/app/logs?tipo=acessos` (FR-004g).
- Pessoa da equipe: opções de `GET /api/access/accounts` (`id`, `name`).
- Residente: opções de `GET /api/residents` e `GET /api/residents?status=archived` (`id`, `name`);
  sem residentes (503) o filtro some.
- Evento com `resident` → link "Abrir residente"/nome para `/app/residentes/<id>` (FR-004d).
