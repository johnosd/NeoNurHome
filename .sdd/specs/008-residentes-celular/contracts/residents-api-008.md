# Contrato: acréscimos da 008 à API de residentes

Base: [contrato da 006](../../006-residentes-cadastro-qr/contracts/residents-api.md). A 008 **só acrescenta campos de resposta**; nenhuma rota, parâmetro, código de erro ou corpo de pedido muda. Clientes antigos ignoram os campos novos.

## `ResidentView` (GET/POST/PATCH `/api/residents…`, arquivar/reativar, conflito `resident-changed`)

Campo novo `completion` (sempre presente):

```json
"completion": {
  "percent": 44,
  "incomplete": false,
  "missing": [],
  "missingHidden": 0,
  "sections": {
    "personal":  { "filled": 5, "total": 7, "hiddenFilled": 0 },
    "health":    { "filled": 2, "total": 7, "hiddenFilled": 0 },
    "contacts":  { "filled": 2, "total": 3, "hiddenFilled": 0 },
    "admission": { "filled": 2, "total": 8, "hiddenFilled": 0 },
    "files":     { "filled": 0, "total": 0, "hiddenFilled": 0 }
  }
}
```

| Campo | Significado |
| --- | --- |
| `percent` | inteiro 0–100: itens que contam preenchidos ÷ 25 (logic/completion.md); **igual para todos os perfis** |
| `incomplete` | `true` enquanto faltar algum essencial (inclusive oculto ao perfil) |
| `missing` | chaves dos essenciais que faltam **e o perfil vê**, na ordem `photo, name, birthDate, cpf, address, room, admissionDate, dependency, allergies, contact` |
| `missingHidden` | quantos essenciais faltam entre os que o perfil **não** vê (nunca quais) |
| `sections[s].filled` / `total` | itens que contam, preenchidos / total, por seção (inclui ocultos) |
| `sections[s].hiddenFilled` | quantos dos preenchidos da seção o perfil não vê (para a contagem ao vivo na edição) |

Rótulos na tela: chave do catálogo (`ITEMS[key][1]`), exceto `contact` → "Responsável com telefone" e `address` → "Endereço".

## `ResidentSummary` (GET `/api/residents`)

Campos novos:

| Campo | Quando vem |
| --- | --- |
| `completion: {percent, incomplete}` | sempre |
| `room` | quando há valor e o perfil vê `room` |
| `birthDate` | quando há valor e o perfil vê `birthDate` (a tela calcula a idade) |

## Garantias (contratos travados `test_008_residentes_celular.py`)

- Nenhum valor de item oculto aparece em `completion`, `ResidentSummary` ou em qualquer outro campo.
- `percent` e `incomplete` são os mesmos para gestor, enfermeiro e cuidador.
- O passo a passo usa só `POST /api/residents` (nome) e `PATCH /api/residents/{id}` com **uma** chave de `data` por passo, sempre com `version` e `requestId` (contrato Vitest).
