# Lógica — partida, habilitação, rotas e CSP (006)

## Partida (`create_app(residents=…)`)

`create_app` monta `app.state.residents: ResidentsRuntime` no `lifespan`, depois do acesso:

| Situação | Store | Arquivos | Módulo |
| --- | --- | --- | --- |
| `ResidentsSettings(store=…)` injetado (testes) | o injetado | o injetado (ou indisponível) | `enabled` explícito, senão pela regra abaixo |
| `DATABASE_URL` definida | `PostgresResidentsStore(access_runtime.pool)` | `FILES_STORAGE=gcs` + `FILES_BUCKET` → `GcsFileStorage`; `FILES_STORAGE=local` + `FILES_LOCAL_DIR` → `LocalFileStorage`; nada → indisponível | regra abaixo |
| sem banco | — | — | indisponível (`503 residents-unavailable`) |

- Habilitação: `stage == "preview"` → ligado; `stage == "production"` → **desligado** salvo `RESIDENTS_ENABLED=true` (gate de dados reais, FR-041). Valor diferente de `true`/`false` recusa a partida (`invalid-residents-configuration`), como `AccessConfigError`.
- `FILES_STORAGE` inválido, `gcs` sem `FILES_BUCKET` ou `local` sem `FILES_LOCAL_DIR` (ou dentro de `STATIC_DIR`) recusa a partida com mensagem que cita só o nome da variável.
- `AccessRuntime` ganha a propriedade só de leitura `pool` (o mesmo pool; nenhum segundo pool). A verificação de esquema existente já exige a migração mais recente (`0002_residents`).
- O serviço de residentes depende do `AccessService` para autenticar (mesma sessão e mesmas regras de conta ativa e senha temporária): reutilizar as dependências `ready_principal` de `app/access/routes.py`.

## Rotas e guarda

- Novo `backend/app/residents/routes.py` com `install(application)`, chamado em `create_app` logo depois de `install_access_routes` e **antes** do middleware de cabeçalhos.
- `access_guard` (em `app/access/routes.py`) passa a tratar `/api/residents/` como `/api/access/`: `Origin` obrigatório nos métodos não seguros e `no-store`/`noindex` em todas as respostas. O tratador de `RequestValidationError` também devolve `422 invalid-request` sem eco para `/api/residents/`.
- Erros por `JSONResponse` (o tratador global de `HTTPException` apagaria os códigos).
- Páginas: `/app/residentes/**` e `/app/equipe/visibilidade` já são cobertas por `install_pages` (`/app/{rest:path}`); nada a mudar no servidor.

## CSP

- `csp_header(measurement: bool, *, internal: bool = False)`: com `internal=True` acrescenta `blob:` a `img-src` (prévia da foto antes de salvar, research R6). O middleware de cabeçalhos usa `internal=True` quando o caminho é `/app` ou começa com `/app/`.
- A CSP da landing não muda (testes de `test_public_site.py` fixam a base).

## Frontend

- Novo `frontend/src/features/residents/` (api, tipos, catálogo espelhado, páginas). `AccessApp` roteia `/app/residentes…` e `/app/equipe/visibilidade` (gestor).
- `APP_ROUTES` ganha "Residentes" (todos os perfis) e a tela de visibilidade dentro da gestão da equipe (gestor).
- `HomePage`: a frase "Os módulos de cuidado dos residentes ainda não estão disponíveis." sai e entra o atalho "Residentes" (FR-040). Atualizar `frontend/tests/unit/access-app.test.tsx:41` e `frontend/tests/e2e/access/session.spec.ts:70` (não travados).
- Quando a API responde `503 residents-unavailable`, o menu não mostra "Residentes" e a rota mostra "Cadastro de residentes indisponível" (produção sem habilitação).
