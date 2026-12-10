# Lógica: valores do registro e alertas (012)

O servidor usa `backend/app/care/record.py` e a tela usa o espelho `frontend/src/features/care/routine/record.ts`. Os dois lados rodam `backend/tests/fixtures/record_cases_012.json`, no padrão de `schedule_cases_011.json`: o teste da tela lê a fixture com `readFileSync` em tempo de execução, porque o build da imagem só copia `frontend/`.

## `parse_values(definition, raw)`

- `raw` precisa ser um objeto. Se não for, o erro é `values invalid`.
- Chaves desconhecidas são ignoradas.
- Os campos são percorridos na ordem do modelo. O primeiro erro é o que se reporta.
- **Vazio**: ausente, `null`, `""`, texto só de espaços ou lista vazia valem `None`.
  - Se o campo for `required`, o erro é `values.<key> required`.
- **Por tipo**:

| Tipo | Aceita | Normaliza para | Recusa (`invalid`) |
| --- | --- | --- | --- |
| `integer` | número inteiro JSON, ou texto `^-?\d{1,8}$` | `int` | fração, texto, booleano, magnitude > 99 999 999 |
| `decimal` | número JSON, ou texto `^-?\d{1,8}([.,]\d{1,2})?$` | texto canônico: ponto decimal, sem zeros à direita na fração, sem expoente (`"36.90"` → `"36.9"`, `"120.0"` → `"120"`) | mais de 2 casas, booleano |
| `text` | texto | espaços internos reduzidos a um, até 200 caracteres | não texto, mais de 200 caracteres |
| `textarea` | texto | bordas aparadas, quebras de linha preservadas, até 2000 caracteres | não texto, mais de 2000 caracteres |
| `yesno` | `true` ou `false` | booleano | qualquer outro valor |
| `single` | uma das opções (igualdade exata) | o texto | fora das opções |
| `multiple` | lista de opções sem repetição | lista na ordem das opções do modelo | item fora das opções, item repetido |
| `time` | `HH:MM` de 00:00 a 23:59 | `HH:MM` | qualquer outro formato |

- O resultado é `{key: valor | None}` para **todos** os campos da versão, na ordem do modelo. O que se grava é esse objeto completo.

## `alerts(definition, values)`

- Só os campos `integer` e `decimal` com valor e com faixa geram alerta.
  - valor < `min` dá `"low"`;
  - valor > `max` dá `"high"`.
- Os limites são inclusivos: 35 e 36,9 não alertam (SC-005).
- A comparação é feita em `Decimal`, nunca em float.

## `parse_skip(raw)`

- **`reason`**: um valor de `SKIP_REASONS`. Fora da lista, o erro é `reason invalid`.
- **`note`**: tem os espaços internos reduzidos e as bordas aparadas; vazia vale `None`.
  - Acima de 500 caracteres, o erro é `note too-long`.
  - Com `reason == "other"` e sem nota, o erro é `note required`.
- **Rótulos na tela**: Recusou, Ausente/fora da casa, Hospitalizado, Dormindo, Outro.

## Correção

- `correct` valida os valores como `complete` e recalcula os alertas.
- Grava uma `Correction` com o `before` e o `after` completos.
- As `changes` da visão comparam `before[key]` com `after[key]` na ordem dos campos e listam só as diferenças.
- Correção sem nenhuma diferença:
  - devolve `200` com o estado atual;
  - não grava nada nem gera evento (padrão "ação sem efeito" da 011).
