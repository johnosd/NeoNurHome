# Contrato — consulta de CEP (007)

Acréscimo à API de residentes (`/api/residents/*`): mesmas regras de sessão, `Origin`, `no-store` e erros em JSON (`access_guard`, ver o contrato da 006).

## `POST /api/residents/cep-lookup`

Corpo:

```json
{ "cep": "32040-000", "target": "resident" }
```

- `cep`: texto até 16; aceita máscara; depois de tirar `. - / ( )` e espaços sobram **8 dígitos**.
- `target`: `"resident"` (endereço do residente, item `address`) ou `"contact"` (endereço de responsável, item `contactAddress`). Serve só para a permissão; não vai ao fornecedor. Declarar como texto no modelo (valor errado é `400`, não `422`).

Ordem das conferências: sessão → módulo ligado → perfil que edita → `target` → item visível para o perfil → `cep`. Nada é consultado antes de todas passarem.

| Situação | Status | Corpo |
| --- | --- | --- |
| Encontrado | 200 | `{"address": {"street"?, "neighborhood"?, "city"?, "state"?}}` — só as chaves com valor |
| CEP inexistente | 404 | `{"error": "cep-not-found"}` |
| Nenhum provedor respondeu | 503 | `{"error": "cep-unavailable"}` |
| `cep` ou `target` inválido | 400 | `{"error": "invalid-field", "field": "cep" \| "target"}` |
| Cuidador | 403 | `{"error": "forbidden"}` |
| Item oculto para o perfil | 403 | `{"error": "field-hidden", "field": "address" \| "contactAddress"}` |
| Sem sessão | 401 | como na 004 |
| `Origin` fora da lista | 403 | `{"error": "origin-not-allowed"}` |
| Módulo de residentes desligado | 503 | `{"error": "residents-unavailable"}` |
| Corpo sem os campos | 422 | `{"error": "invalid-request"}` (sem ecoar a entrada) |

Valores do fornecedor são saneados antes de sair: texto sem espaços nas pontas, no máximo 120 caracteres; `state` só se for uma das 27 UFs. O CEP e o endereço **nunca** vão para log.

## Provedor (fronteira interna)

`app/residents/cep.py`: `CepProvider.lookup(cep) -> CepAddress | None` (`None` = inexistente; `CepProviderError` = falha). `CepLookup` tenta em ordem: passa ao próximo só em falha ou prazo estourado; `None` encerra. Injeção para testes: `ResidentsSettings(cep_providers=(...), cep_timeout=...)`.

## Configuração

| Variável | Padrão | Observação |
| --- | --- | --- |
| `CEP_BASE_URL` | `https://viacep.com.br/ws` | `http://` só para `127.0.0.1`/`localhost`; outro valor inválido impede a partida (`invalid-residents-configuration`) |
