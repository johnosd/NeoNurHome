# Contrato de superfície: versão servida e indexação

## `GET /api/public/version`

Público, sem autenticação, no mesmo serviço da landing.

Resposta `200`, `application/json`, `Cache-Control: no-store`:

```json
{ "commit": "0123456789abcdef0123456789abcdef01234567", "image": "sha256:<64 hex>" }
```

| Campo | Origem | Validação | Inválido ou ausente |
| --- | --- | --- | --- |
| `commit` | env `APP_COMMIT` (build-arg da imagem) | `^[0-9a-f]{7,40}$` | `null` |
| `image` | env `APP_IMAGE_DIGEST` (definido no deploy) | `^sha256:[0-9a-f]{64}$` | `null` |

Não expõe estágio, caminhos, configuração, aceite nem variáveis arbitrárias. Herda o CSP e os cabeçalhos de segurança existentes.

## Cabeçalho de indexação

| Estágio | `X-Robots-Tag` |
| --- | --- |
| `preview` | `noindex, nofollow` em todas as respostas (HTML, API, estáticos e 404) |
| `production` | ausente |

## Inalterados

`GET /healthz` continua respondendo exatamente `{"status":"ok"}`, porque `scripts/smoke-image.py` exige igualdade. `GET /api/public/site` e as demais rotas não mudam.

Contratos: `test_us1_ac1_fr004_version_exposes_only_valid_identity` e `test_us1_ac3_ac4_fr003_preview_noindex_and_production_indexable`.
