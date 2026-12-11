# Lógica — variáveis, formulários e vínculos

Regras puras em `backend/app/care/variables.py`. Espelho da validação em `frontend/src/features/care/variables/variable.ts`, com a fixture comum `variable_cases_015.json`.

## 1. Validar e nomear

- `parse_variable(raw)`: as regras de campo da 010 (`definitions.py`), reaproveitadas, sem copiar limites. Caminho do erro com prefixo `variable.`.
- `code_of(name)`: `name_key(name)`, o que não for `[a-z0-9]` vira `_`, sem `_` nas pontas, até 60 caracteres; vazio vira `variavel`. O **store** resolve a repetição com `_2`, `_3`.
- Variável de escolha precisa de ao menos 2 alternativas **ativas**.

## 2. Resolver (leitura)

```text
effective(field, template_id) = field.variable or links.get((template_id, field.key))

resolve(definition, variables, links, template_id, values=None):
  para cada campo com variável em vigor:
    label, unit, min, max ← variável atual; variable ← código
    options ← rótulos ativos + os já presentes em values[key], na ordem da variável
    type NÃO muda (campo inteiro ligado a variável decimal continua inteiro)
```

- Vale para listar e ver modelo, prévia, detalhe da tarefa, concluir e corrigir. `values` só na tarefa concluída.
- O histórico de versões do modelo **não** resolve.

## 3. Salvar modelo

Ordem: permissão → `requestId`/reenvio → modelo → `bind` → `parse_definition` → versão → mesmo conteúdo → gravar.

```text
bind(raw, atual_resolvido):        # atual_resolvido = None ao criar
  para cada campo i:
    antigo = campo de mesma chave no atual_resolvido
    antigo existe e raw.variable != antigo.variable      → variable-changed
    sem variable                                         → campo livre, como na 010
    código desconhecido                                  → unknown-variable
    código já visto neste modelo                         → duplicate-variable
    variável desativada e o campo é novo                 → inactive-variable
    troca label/type/unit/min/max/options pelos da variável (type: o do antigo, se houver)
```

- `same_content` e `summarize` comparam o **atual resolvido** com o novo. Assim, mudar a variável não aparece como mudança do modelo.
- Ao gravar, tirar `variable` dos campos cuja chave é livre na versão atual **gravada**: a variável deles vem do vínculo (D-005).
- Duplicar um modelo na tela cria chaves novas. Se um campo usa variável desativada, o servidor recusa, e a tela explica.

## 4. Editar variável

Ordem: perfil → corpo → `requestId`/reenvio → variável → validação → versão → mesmo conteúdo (`changed: false`) → store.

No store, com a linha travada (`FOR UPDATE`) e nesta ordem: reenvio → existe → versão → uso → nome único.

- **Usada** = aparece em **qualquer versão** de qualquer modelo, ou em qualquer vínculo, inclusive substituído. No PostgreSQL: `definition @> '{"fields":[{"variable":"<code>"}]}'`.
- Usada: `type` e `unit` iguais, e todo rótulo existente continua presente (ativo ou não). Acrescentar e reordenar pode.
- Desativar e reativar criam versão. Já na situação pedida: devolve o atual, sem evento.
- `summary`: `{"created": true}`, `{"active": bool}` ou as chaves alteradas: `{"changed": ["name", "range", "options", "type", "unit"]}`.

## 5. Ligar campo livre

Procurar a chave em **todas** as versões do modelo: a 010 deixa trocar o tipo mantendo a chave, e o histórico inteiro vai para a série. Nenhuma versão com a chave, ou variável inexistente → 404.

Recusas (`link-refused`), nesta ordem; a primeira que valer responde:

1. `not-free`: alguma versão já grava `variable` nessa chave. (Ter vínculo não impede: refazer é permitido.)
2. `inactive`: variável desativada.
3. `type`: tipos diferentes, salvo campo inteiro em variável decimal.
4. `duplicate`: em alguma versão com a chave, outro campo já tem essa variável em vigor.
5. `unit`: o campo tem unidade e ela não é a da variável.
6. `unit-unconfirmed`: alguma versão do campo não tem unidade, a variável tem, e `unitConfirmed` não é `true`.
7. `options`: alternativa do campo que não existe na variável.

Grava `FieldLink` e o evento `variable_linked` (modelo e nome da variável) na mesma transação. Não cria versão do modelo.

## 6. Catálogo inicial

Dentro de `CareService._ready`, depois dos modelos prontos, uma vez por processo; o store garante uma vez por banco (`care_variables_seed`).

1. Monta as 31 variáveis da tabela de `data-model.md`, com tipo, unidade, faixa e alternativas lidos de `seed_definitions()`. Não redigitar.
2. Para cada modelo `built_in` não excluído, em **todas** as versões, liga `(modelo, chave)` quando chave **e tipo** casam com a tabela e as regras de unidade e alternativas do §5 passam. `stoolAspect` e `incidents` existem com dois tipos: só o de escolha vira variável.
3. `store.seed(variables, links)`, sem eventos.

A faixa que alguém tenha mudado num modelo pronto da prévia dá lugar à da variável (dados fictícios).
