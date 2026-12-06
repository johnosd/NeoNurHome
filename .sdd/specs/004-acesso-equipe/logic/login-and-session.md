# Lógica: entrada, sessão e administração de contas

Define o "como" das regras onde um executor erraria. Os valores numéricos vêm de `AccessSettings` (padrões: 30 min de inatividade, 12 h de duração, 5 falhas, 15 min de bloqueio, senha ≥ 6, custo scrypt 2^15). Validado por uma implementação de referência descartável contra os 5 contratos.

## 1. Entrada (`AccessService.login`)

O objetivo é que usuário inexistente, senha errada, conta desativada e conta bloqueada sejam **indistinguíveis** (FR-004), em corpo, status, cabeçalhos e tempo.

```text
login(username_raw, password):
    now = clock()
    name = normalize_username(username_raw)            # None se fora do padrão
    account = store.get_account_by_username(name) if name else None
    hash = account.password_hash if account else DUMMY_HASH
    ok = await to_thread(verify_password, password, hash)   # SEMPRE roda um scrypt
    if account is None:                    return FAIL     # nada é registrado (FR-022)
    locked = account.locked_until is not None and account.locked_until > now
    if not account.active or locked:
        store.append_audit(login_failed, target=account, detail={reason: inactive|locked})
        return FAIL                        # não conta falha, não prorroga o bloqueio
    if not ok:
        store.record_login_failure(...)    # incrementa; na 5ª zera e bloqueia por 15 min
        return FAIL
    token = secrets.token_urlsafe(32)
    store.record_login_success(account, session=NewSession(sha256(token), now, now+12h), ...)
    return LoggedIn(token, account)
```

- `DUMMY_HASH` é gerado uma vez por processo com o mesmo `password_log_n`, para igualar o tempo do caso "sem conta".
- `FAIL` é uma única resposta: `401 {"error":"invalid-credentials"}` sem `Set-Cookie`.
- Um nome de usuário fora do padrão (ex.: texto longo digitado no campo errado) também cai em `FAIL` e **nunca** é gravado.
- Depois de passar o bloqueio, a conta recomeça com 0 falhas: o bloqueio zera o contador ao ser definido (store).
- Não existe limite por IP nesta feature (R-005). Contas inexistentes não bloqueiam nada.

## 2. Autenticação de cada requisição (`AccessService.authenticate`)

```text
authenticate(token):
    if not token: Unauthenticated
    view = store.get_session(sha256(token)); if None: Unauthenticated
    if view.revoked_at: Unauthenticated
    now = clock()
    if now >= view.expires_at or now - view.last_seen_at > idle:
        store.end_session(view.id, now, audit=session_expired(actor=target=conta))
        Unauthenticated
    if not view.account.active: Unauthenticated          # efeito imediato (FR-012)
    if now - view.last_seen_at >= 60 s: store.touch_session(view.id, now)
    return Principal(view.id, view.account)              # perfil e must_change são os ATUAIS
```

- **Inatividade** conta a partir de `last_seen_at`; **duração** a partir de `created_at` (via `expires_at`). Uma sessão com atividade contínua morre em 12 h.
- O `touch` só grava se passou ≥ 60 s, para não escrever em todo clique. O limite de 30 min não é afetado.
- A conta é lida junto com a sessão, então desativação, mudança de perfil e redefinição valem na próxima requisição sem invalidar nada à parte (o store ainda revoga sessões ao desativar/redefinir).
- Toda resposta 401 de uma rota protegida expira o cookie `__session`.
- `session_expired` só é registrado quando alguém apresenta o cookie vencido (detecção preguiçosa); isso é aceito.

## 3. Ordem de verificação nas rotas

`authenticate` → se `must_change_password` e a rota não é `me`/`password`/`logout`: `403 password-change-required` → se a rota é de gestão e o perfil ≠ `gestor`: `403 forbidden`. Dependências do FastAPI fazem isso em um só lugar; a verificação de origem roda antes de tudo, num middleware de `/api/access/*`.

## 4. Troca de senha própria

`verify(current)` (offload) → `401 invalid-credentials` se errada → `len(new) < min` → `400 password-too-short` → `new == current` → `400 password-unchanged` → hash da nova (offload) → `store.set_password(must_change=False, keep_session_id=sessão atual)`. As **outras** sessões da conta são revogadas. Não conta para o bloqueio (já exige sessão).

## 5. Gestão de contas

- `create_account`: normaliza o usuário (`None` → `400 invalid-username`), valida perfil e senha mínima, gera hash em thread, `store.create_account` (`UsernameTaken` → `409`). Evento `account_created` com `detail={"role": ...}`.
- `reset_password`: `set_password(must_change=True, keep_session_id=None)`; encerra todas as sessões, inclusive as do próprio gestor se for ele mesmo.
- `set_active(False)`: `LastManager` → `409 last-manager`; revoga sessões. `set_active(True)`: troca de senha volta a ser obrigatória (a senha antiga continua válida até a troca).
- `set_role`: **primeiro** `403 cannot-change-own-role` se alvo = ator; depois valida o perfil; `LastManager` → `409`. Efeito na próxima ação do alvo.
- `unlock`: zera falhas e `locked_until`.
- Alvo inexistente: `404 not-found` (depois de autenticar e autorizar).
- Temporária de gestor: o gestor digita a senha temporária; o sistema nunca a exibe de volta nem a registra.

## 6. Páginas e retorno

- `/app/**` sem sessão válida: `302 /entrar?retorno=<caminho original>` e nenhum HTML interno.
- `retorno` seguro (regra no contrato): só caminho `/app...`. Qualquer outro valor vira `/app`. Aplicar no servidor ao redirecionar após a entrada e espelhar no cliente.
- Com sessão e `must_change_password`, o React leva a `/app/senha`; o servidor continua servindo o shell (as chamadas já são bloqueadas pela API).

## 7. Cliente (aparelho compartilhado, FR-018/FR-020)

- Após Sair: limpar todo estado React/memória, chamar `logout` e navegar com `location.replace('/entrar')`.
- Em `pageshow` com `event.persisted` (bfcache) e a cada foco da aba nas telas internas: reconsultar `GET /api/access/me`; `401` → `location.replace('/entrar?retorno=…')`.
- Nenhum dado interno em `localStorage`/`sessionStorage`. O formulário de entrada usa `autocomplete="username"` e `current-password`.
- Qualquer `401` de `fetch` interno leva à entrada com o `retorno` da tela atual.
