# Lógica — preenchimento pelo CEP na tela

É a parte em que um atalho quebra silenciosamente: respostas fora de ordem, blocos que mudam de posição e dados digitados durante a espera.

## Onde mora o estado

No nível do formulário (`ResidentFormPage`, por um hook próprio, `useCepLookup.ts`), **não** dentro de `AddressFields`: trocar de aba desmonta os campos, e a resposta precisa valer mesmo assim.

Blocos: `"resident"` e um por responsável, identificado por um **`uid` estável do cliente**.

```
estado[bloco] = { applied: string | null,   // CEP dono do endereço que está nos campos
                  seq: number,              // número da última busca pedida
                  status: 'searching' | 'not-found' | 'unavailable' | null }
```

### `uid` do responsável — armadilhas

Hoje a chave React é `contact.id ?? "novo-<índice>"`: ao remover um responsável novo, o bloco seguinte herda a chave. Acrescentar `uid` (ex.: `contact.id ?? crypto.randomUUID()`) em `fill()` e em "Adicionar responsável", e usá-lo como chave e identidade do bloco. Atenção:

- `hasData(contact)` olha todas as chaves menos `id`: **precisa ignorar `uid`**, senão um bloco vazio passa a "ter dados" (validação de nome, contagem da aba e envio).
- `payload()` monta o responsável só pelas chaves de `CONTACT_ITEMS`: o `uid` não é enviado. Manter assim.

## Quando buscar

Só pelo que a pessoa digita no campo CEP (o `onChange` do bloco). "Copiar endereço do residente" e o carregamento do cadastro **não** buscam.

```
cep = dígitos(novo.postalCode)
se cep não tem 8 dígitos:  status = null            (applied não muda)
senão se cep == applied e há logradouro, cidade e UF: status = null  (nada a fazer; R-010)
senão se cep == CEP já em busca neste bloco: nada
senão: seq += 1; status = 'searching'; inicio = cópia do endereço já com o CEP novo
       pedir POST /api/residents/cep-lookup {cep, target}   (prazo 8 s)
```

`applied` começa, em `fill()`, com o CEP salvo (se tiver 8 dígitos); no cadastro novo é `null`. Falha ou "não encontrado" **não** mudam `applied` (redigitar tenta de novo).

## Quando a resposta chega

Descartar se: o formulário saiu da tela; `seq` mudou; o bloco não existe mais; o CEP atual do bloco ≠ `cep`.

- `404 cep-not-found` → `status = 'not-found'`, nada muda.
- Qualquer outro erro, prazo, rede, **ou corpo sem `address`** → `status = 'unavailable'`, nada muda.

Sucesso — `atual` é o endereço no momento da resposta; um campo só muda se `atual[c] === inicio[c]` (ninguém digitou nele depois do início):

```
para c em [street, neighborhood, city, state]:
    se resultado[c] e intocado(c): atual[c] = resultado[c]       # o que não veio fica como está
se inicio.country vazio e intocado(country): atual.country = 'Brasil'
se applied e applied != cep e resultado.street:                  # CEP trocado, com rua
    para c em [number, complement]: se intocado(c): atual[c] = ''
applied = cep; status = null; marcar o formulário como alterado
```

Limpar os erros dos campos preenchidos.

**Cursor:** só se `document.activeElement` ainda for o campo CEP daquele bloco: ir para o logradouro se estiver vazio, senão para o número. Fazer depois do React desenhar (como `showErrors` já faz com `setTimeout`). Os ids são `address-postalCode` / `address-street` / `address-number` e `contacts.<i>.address-<campo>`.

## Copiar endereço do residente

Copia como está, avança `seq` do bloco (descarta busca pendente), `status = null` e `applied` = CEP copiado (se tiver 8 dígitos).

## Recarregar

Todo `fill()` (abrir, "Recarregar" no conflito, salvar com anexo falho) zera o estado e recalcula `applied`.

## Bloqueio do que veio do CEP (FR-019)

`CepLock = { cep, values }` por bloco. Um campo está bloqueado só quando o CEP no campo é `lock.cep` **e** o valor continua igual a `values[campo]` (o digitado à mão nunca trava). O bloqueio nasce da resposta (campos que ficaram com o valor do CEP e país "Brasil"), do cadastro salvo com CEP completo (os preenchidos) e da cópia (leva o do residente). "Corrigir endereço" apaga o bloqueio do bloco e leva ao logradouro. Campo com erro de validação não trava.

## Função pura recomendada

`cep.ts`: `mergeCep({ current, atStart, result, appliedCep, cep }) => Address`, sem React, para teste unitário. Atualizadores de estado do React devem continuar puros (o foco fica fora deles).

## Avisos (D3, desenho a aprovar em T001)

Linha curta logo abaixo do campo CEP, numa região `role="status"` que **já existe vazia** no DOM (para o leitor de tela anunciar). Textos de partida: "Buscando o endereço…", "CEP não encontrado. Preencha o endereço à mão.", "Não foi possível buscar o CEP agora. Preencha o endereço à mão.". A busca não desabilita campos nem o "Salvar cadastro".
