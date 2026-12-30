# Lógica: regra da senha

## 1. `weakness(password, username, min_length)`

Comparações sobre `NFKC` + `casefold`. Ordem fixa, primeiro motivo encontrado:

| Ordem | Código | Condição |
| --- | --- | --- |
| 1 | `password-too-short` | menos de `min_length` caracteres (`len` do texto digitado, como na 004) |
| 2 | `password-username` | igual ao nome de usuário, ignorando `.`, `-` e `_` nos dois lados |
| 3 | `password-sequence` | a senha **inteira** é um caractere repetido, uma sequência crescente ou decrescente (`12345678`, `hgfedcba`), um trecho de linha do teclado (`qwertyui`) ou um bloco de até 4 caracteres repetido (`abcabcabc`, `12121212`) |
| 4 | `password-common` | está em `common_passwords.txt` |

- Só a senha inteira conta. `bolo 12345678 de fubá` é aceita.
- Máximo de 128: continua em `_check_password` (`password-too-long`).
- Nenhuma exigência de maiúscula, número ou símbolo (FR-011).

## 2. Onde se aplica

`create_account`, `change_password` (depois da senha atual, antes de `password-unchanged`), `reset_password` e os dois comandos de `bootstrap.py`. Todos recebem o nome de usuário da **conta afetada**, não o de quem faz a ação.

## 3. O interruptor (R-002)

O contrato travado da 004 cria uma conta com `temp123` (7 caracteres) usando `AccessSettings(...)` direto. Por isso:

- padrão da classe: `min_password_length=6`, `strong_passwords=False` (a 004 como sempre);
- `from_env`: `strong_passwords=True` sempre, e `ACCESS_MIN_PASSWORD_LENGTH` com padrão **8** e mínimo aceito **8**.

Não há variável para desligar: um ambiente real nunca roda com a regra antiga.

## 4. Senha antiga fora da regra (FR-013)

Só dá para avaliar uma senha antiga quando ela é digitada, então a checagem é na entrada:

```text
senha conferida e conta liberada
se strong_passwords e weakness(...):
    marcou = store.require_password_change(id, seen_hash=<hash usado na conferência>)
record_login_success(..., detail={"reason": "weak-password"} se marcou)
```

- **Nunca** usar `set_password` com o hash antigo: se a pessoa trocar a senha em outro aparelho no mesmo instante, a senha velha voltaria.
- SQL: `UPDATE access_accounts SET must_change_password = true WHERE id = %s AND password_hash = %s`.
- Nada muda na resposta de senha errada, conta bloqueada ou desativada (FR-014).
- O CHECK de `access_audit.type` não aceita tipo novo sem migração. O motivo vai no `detail` do `login_success`, e `logText.ts` ganha o texto "senha fora da regra: troca exigida".

## 5. Textos

| Código | Troca pela pessoa | Conta criada pelo gestor |
| --- | --- | --- |
| `password-too-short` | A nova senha precisa ter ao menos 8 caracteres. | A senha temporária precisa ter ao menos 8 caracteres. |
| `password-username` | A senha não pode ser igual ao seu usuário. | A senha temporária não pode ser igual ao usuário. |
| `password-sequence` | Evite sequências e repetições, como 12345678. | Evite sequências e repetições, como 12345678. |
| `password-common` | Essa senha é muito comum. Tente uma frase curta. | Essa senha é muito comum. Tente uma frase curta. |

- "Defina sua senha": "Sua senha atual é temporária." deixa de ser sempre verdade. Passa a **"Escolha uma nova senha para continuar."**
- A tela confere só o tamanho; o resto vem do servidor. Nada é apagado dos campos na recusa.
