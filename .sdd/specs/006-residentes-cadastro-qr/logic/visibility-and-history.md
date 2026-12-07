# Lógica — visibilidade por perfil, edição e histórico (006)

Regra central (FR-025 a FR-029): **um valor oculto para o perfil não sai do servidor por nenhum caminho**. A máscara `***********` é só da tela; a API nem envia o valor. Toda a regra mora em um módulo puro, `backend/app/residents/visibility.py` (sem FastAPI, sem banco), usado pelo serviço em **todas** as saídas: visão do residente, lista, histórico, erros, arquivos e QR.

## Quem vê o quê

```python
def hidden_for(role: Role, rules: dict[Role, frozenset[str]]) -> frozenset[str]:
    return frozenset() if role == "gestor" else rules.get(role, frozenset())
```

As regras vêm de `store.get_hidden()` **a cada requisição** (tabela pequena), então mudar a configuração vale na próxima ação, sem novo login (FR-030). `name` e `photo` nunca entram (`catalog.ALWAYS_VISIBLE`).

## Saída: `project(data, hidden) -> dict`

```python
ITEM_KEYS = {"allergies": ("allergyStatus", "allergies")}  # demais: item == chave
CONTACT_ITEMS = {"contactName": "name", "contactRelationship": "relationship",
                 "contactPhone": "phone", "contactEmail": "email",
                 "contactAddress": "address", "cpf": "cpf"}

def project(data, hidden):
    out = {}
    for key, value in data.items():
        if key == "contacts":
            out["contacts"] = [
                {k: v for k, v in c.items()
                 if not any(item in hidden and sub == k for item, sub in CONTACT_ITEMS.items())}
                for c in value
            ]
        elif item_of(key) not in hidden:
            out[key] = value
    return out
```

- `item_of(key)`: `allergyStatus`/`allergies` → `allergies`; demais → a própria chave.
- `contacts[].id` e `contacts[].primary` sempre saem (identificam o bloco); o nome oculto aparece como `***********` na tela.
- Arquivos: categoria em `hidden` → ausente de `files`, `GET`/`DELETE`/envio respondem `403 field-hidden` com `field` = categoria.

## Entrada: `PATCH` com campos ocultos (FR-029)

1. Para cada chave de `payload.data`: se `item_of(chave) ∈ hidden` → `403 field-hidden`, `field` = item. Vale também se o valor for vazio (o perfil não pode apagar o que não vê).
2. Em `contacts`: se algum responsável traz a subchave de um item oculto → `403 field-hidden` (ex.: `cpf`).
3. Validação dos valores (data-model.md); erro → `400 invalid-field` com `field` = chave (para `contacts`, `field` = `contacts.<índice>.<subchave>`). **Nunca** ecoar o valor.
4. Mescla: `novo = atual` e, para cada chave presente no payload, `novo[chave] = valor` (chave com `""`/`null` remove). Chaves ausentes ficam como estão.
5. `contacts` presente substitui a lista, **mesclando por `id`**: para cada responsável do payload com `id` de um responsável atual, os subcampos ocultos para o perfil são copiados do atual; responsável sem `id` (ou com `id` desconhecido) é novo e recebe `id` gerado; os ocultos nascem vazios. Responsável que sumiu do payload é removido (inclusive o que o perfil não via; fica no histórico).
6. `allergyStatus` diferente de "Alergias informadas" descarta `allergies`.
7. CPF: normalizar para 11 dígitos antes de comparar e gravar; unicidade é do store (`CpfTaken`).

## Histórico (FR-033, FR-034)

- Evento por operação, gravado na mesma transação da mudança. `changes` guarda **só os itens que mudaram**, com `before` e `after` completos (sem máscara; a máscara é na leitura).
  - `resident_created`: todos os itens preenchidos, `before = null`.
  - `resident_updated`: itens alterados; `contacts` e `inventory` guardam a lista inteira antes e depois.
  - `resident_archived` / `resident_reactivated`: `{"archived": {"before", "after"}}`.
  - `file_added` / `file_removed`: `{"<categoria>": {"before": null|{id,name}, "after": {id,name}|null}}`; troca de foto gera `file_added` com `before` = foto antiga.
  - `visibility_changed`: `{"<role>.<item>": {"before": visível?, "after": visível?}}`, `resident_id = null`.
- Leitura para um perfil: para cada item de `changes`, se `item ∈ hidden` → a string `"hidden"`; se o item é `contacts`, aplicar `project` em cada lista de `before`/`after` (remove subcampos ocultos). Só gestor e enfermeiro leem (`403` para o cuidador).
- Diferença "mudou": comparar valores normalizados (JSON canônico); salvar sem mudança real gera versão nova? **Não**: se nada mudou, responder `200` com a visão atual, sem evento e sem versão nova.

## Concorrência e idempotência (FR-036, FR-037)

- Todo `PATCH`/arquivar/reativar traz `version`; o store recusa versão diferente (`VersionConflict`) → `409 resident-changed` com a **visão atual projetada para o perfil**. A tela mostra o aviso, o que mudou (comparando a visão que tinha com a nova) e oferece "Recarregar" ou "Reaplicar minhas alterações" (refaz o `PATCH` com a versão nova).
- Todo pedido que muda estado traz `requestId` (UUID gerado pela tela uma vez por ação do usuário). Antes de qualquer efeito, o serviço consulta `store.find_request`; se existe, responde como se tivesse acabado de aplicar (`200` com o estado atual / o mesmo arquivo), sem gravar de novo. Corrida entre dois envios iguais: a unicidade de `request_id` no store levanta `RequestReplayed`, tratado igual.
- Arquivo: com `requestId` já aplicado, **não** grava objeto novo (o teste travado conta os objetos).
