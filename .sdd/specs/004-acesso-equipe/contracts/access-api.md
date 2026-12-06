# Contrato de API: `/api/access/*` e páginas internas

Exercitado pelos contratos travados `backend/tests/contracts/test_004_acesso_equipe.py`. Mudar um código ou campo aqui exige reabrir o plano.

## Convenções

- **Erros:** sempre `{"error": "<codigo>"}` com o status abaixo, devolvidos por `JSONResponse` direto. **Não levantar `HTTPException`**: o handler global de `main.py` troca qualquer código diferente de 404 por `request-failed`.
- **Cabeçalhos de toda resposta de `/api/access/*` e das páginas `/entrar` e `/app/**`:** `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`.
- **Cookie `__session`:** valor opaco (`secrets.token_urlsafe(32)`), `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` conforme `ACCESS_COOKIE_SECURE` (padrão verdadeiro), **sem `Max-Age` nem `Expires`**. O nome é obrigatório: o Firebase Hosting descarta qualquer outro cookie (ADR-009). Encerrar = `Set-Cookie` de expiração.
- **Origem (CSRF):** `POST` exige `Origin` pertencente a `ACCESS_ALLOWED_ORIGINS`; senão `403 origin-not-allowed`, antes de qualquer outra regra e sem criar sessão. `Sec-Fetch-Site: same-origin` NÃO substitui a lista (o Hosting reescreve `Host`).
- **Ordem de recusa nas rotas protegidas:** sem sessão válida `401 unauthenticated` → senha temporária pendente `403 password-change-required` → perfil insuficiente `403 forbidden`. Exceções: `me`, `password` e `logout` aceitam quem tem troca pendente.
- **Indisponível:** sem banco configurado ou alcançável, toda rota de `/api/access/*` responde `503 access-unavailable`.
- **Perfis:** `gestor`, `enfermeiro`, `cuidador`.
- **Corpo inválido (campos ausentes ou tipos errados):** `422 {"error": "invalid-request"}` (o 422 padrão do FastAPI devolveria a entrada, inclusive senhas, no campo `input`; por isso `/api/access/*` usa corpo próprio, sem informação de conta).
- **Códigos acrescentados na execução (T012):** `400 invalid-name` (nome completo fora de 2 a 120 caracteres) em criação de conta e `400 password-too-long` (acima de 128 caracteres) onde há `password-too-short`.

## Sessão

| Rota | Corpo | Sucesso | Erros |
| --- | --- | --- | --- |
| `POST /api/access/login` | `{username, password}` | `200 {username, name, role, mustChangePassword}` + cookie | `401 invalid-credentials` (único para usuário inexistente, formato inválido, senha errada, desativada, bloqueada), `403 origin-not-allowed`, `503` |
| `POST /api/access/logout` | vazio | `204` sempre (idempotente) e cookie expirado | `403 origin-not-allowed` |
| `GET /api/access/me` | — | `200 {username, name, role, mustChangePassword}` | `401 unauthenticated` (e cookie expirado) |
| `POST /api/access/password` | `{currentPassword, newPassword}` | `204`; limpa a troca pendente; encerra as OUTRAS sessões da conta | `401 invalid-credentials` (senha atual errada), `400 password-too-short`, `400 password-unchanged` |

Verificação em `password`: sessão → senha atual → tamanho → igualdade com a atual.

## Gestão (somente `gestor`)

| Rota | Corpo | Sucesso | Erros |
| --- | --- | --- | --- |
| `GET /api/access/accounts` | — | `200 {accounts: [Conta]}` | — |
| `POST /api/access/accounts` | `{username, name, role, temporaryPassword}` | `201 {account: Conta}` | `400 invalid-username`, `400 invalid-role`, `400 password-too-short`, `409 username-taken` |
| `POST /api/access/accounts/{id}/password` | `{temporaryPassword}` | `204`; troca pendente; encerra todas as sessões da conta | `400 password-too-short`, `404 not-found` |
| `POST /api/access/accounts/{id}/deactivate` | vazio | `204`; encerra as sessões | `409 last-manager`, `404 not-found` |
| `POST /api/access/accounts/{id}/activate` | vazio | `204`; troca de senha pendente | `404 not-found` |
| `POST /api/access/accounts/{id}/unlock` | vazio | `204` | `404 not-found` |
| `POST /api/access/accounts/{id}/role` | `{role}` | `204`; vale na próxima ação da conta | `403 cannot-change-own-role` (verificado antes de tudo), `400 invalid-role`, `409 last-manager`, `404 not-found` |
| `GET /api/access/audit` | query `username`, `since`, `until` (ISO 8601), `before` (id), `limit` (1–200, padrão 50) | `200 {events: [Evento], next: id|null}` | — |

`next` é o `id` do último evento devolvido quando a página veio cheia, senão `null`; a página seguinte usa `before=<next>`. Ordem: do mais recente ao mais antigo. `username` filtra por ator OU conta afetada.

### Conta

```json
{"id": "uuid", "username": "eva.lima", "name": "Eva Lima", "role": "enfermeiro",
 "active": true, "locked": false, "lockedUntil": null, "mustChangePassword": true,
 "createdAt": "ISO", "lastLoginAt": null}
```

Nunca inclui hash, tentativas, nem qualquer segredo.

### Evento

```json
{"id": 12, "at": "ISO", "type": "password_reset",
 "actor": {"username": "dr.gestor"} , "target": {"username": "eva.lima"}, "detail": {}}
```

`actor`/`target` são `null` quando ausentes. Tipos: `login_success`, `login_failed`, `logout`, `session_expired`, `account_locked`, `account_unlocked`, `account_created`, `account_deactivated`, `account_reactivated`, `password_reset`, `password_changed`, `role_changed`. Autor por tipo: `login_success`, `logout` e `session_expired` têm ator = alvo = a conta; `login_failed` e `account_locked` têm ator `null` e alvo = a conta; ações de gestão têm ator = gestor e alvo = conta afetada (criação: alvo é a conta nova).

## Páginas (HTML, servidas pelo FastAPI)

| Rota | Sem sessão | Com sessão |
| --- | --- | --- |
| `GET /entrar?retorno=<caminho>` | `200` shell de entrada | `302 /app` (ou ao `retorno` seguro) |
| `GET /app` e `GET /app/**` | `302 /entrar?retorno=<caminho original, codificado>` | `200` shell interno |

Todas com `noindex`, sem canônico/OG/JSON-LD, fora do `sitemap.xml`. `retorno` seguro: começa com `/app`, um único `/` inicial, sem `//`, `\`, `:`, caracteres de controle ou `..`; qualquer outro valor é ignorado e leva a `/app`. A mesma regra existe no frontend (`returnPath.ts`) e DEVE ficar em sincronia (R-007).
