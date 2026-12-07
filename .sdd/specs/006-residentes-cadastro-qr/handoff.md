# Handoff — 006-residentes-cadastro-qr

## Contexto

- Repositório `J:\NeoNurHome` (Vitest só com **J maiúsculo**), branch `feature/landing-login` (1 commit local não enviado, `5724a6c`, e muitas mudanças não commitadas desta sessão: documentação, spec/plano da 006, stubs e contratos). Stack: FastAPI (Python 3.14) servindo o build Vite/React 19 numa imagem única no Cloud Run; PostgreSQL (psycopg 3) da 004.
- Próximo comando: `/sdd-execute 006-residentes-cadastro-qr`. Backlog: **Planejada** (0/28).
- Releia antes de editar: `.planning/backlog.md`, `CLAUDE.md`, `README.md`, `infra/README.md` (todos alterados nesta sessão).

## O que a feature entrega

- **US1 (P1):** cadastro completo do wireframe (5 seções, só o nome obrigatório), lista com busca, perfil. Gestor e enfermeiro editam; **cuidador só lê**.
- **US2 (P1):** QR por residente (PNG no servidor), etiqueta impressa (QR + nome + nome da casa) e download; QR sem sessão → login → volta ao residente.
- **US3 (P2):** o gestor oculta campos por perfil (enfermeiro e cuidador). **Os dois nascem iguais**, sem CPF, RG, mensalidade, vigência, dia de pagamento, contratos e documentos. O valor oculto **nunca sai do servidor**; campo oculto também é bloqueado na edição.
- **US4 (P2):** anexos (fotos da entrada, documentos, contratos; 20 por categoria), remoção **definitiva** com alerta, inventário, arquivar/reativar (sem excluir), histórico com valor anterior.
- Decisões que contrariam o óbvio: seguir **fielmente** o wireframe V6 e pedir permissão para qualquer mudança; CPF só confere 11 dígitos (sem dígito verificador, como o wireframe); só dados fictícios; **produção fica desligada** (`RESIDENTS_ENABLED` ausente).

## Leitura obrigatória, em ordem

1. `spec.md`: FR-001–042, divergências D1–D8 (D1, D2, D3 e D7 autorizadas), clarificações de 07/12.
2. `plan.md`: invariantes 1–14, riscos R-001–R-008, decisão D-001, estratégia de testes.
3. `tasks.md`: Phase 0 (T001 maquete = gate) → US1 → US2 → US3 → US4 → Polish.
4. `logic/visibility-and-history.md`: projeção, escrita bloqueada, mescla de responsáveis por `id`, histórico mascarado, versão e `requestId`.
5. `logic/store-semantics.md`: transação, CPF único, ordem objeto × metadado, tipos pelos bytes.
6. `logic/runtime.md`: partida, habilitação, `access_guard`, CSP interna, frontend.
7. `data-model.md`: SQL da `0002_residents` e forma de `data`.
8. `contracts/residents-api.md`: rotas, códigos de erro, visões.
9. `research.md` (R1–R8), `quickstart.md`, `.planning/memory/constitution.md`, `.planning/memory/estrutura-visual-aprovacao.md`.

## Testes de contrato

- `backend/tests/contracts/test_006_residentes.py` (5 casos, pytest) + helper `backend/tests/contracts/residents_fakes_006.py` (fakes do store e do armazenamento). **Travados, não editar.** Lock: `.sdd/specs/006-residentes-cadastro-qr/contract-tests.lock`.
- Por fase: US1 → `test_us1_…` e `test_fr035_fr036_us1_…`; US2 → `test_us2_…`; US3 → `test_us3_…`; US4 → `test_fr012_…_us4_…`.
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_006_residentes.py --basetemp=.test-tmp/<novo> -q`. Hoje: 5 vermelhos por rota inexistente (404).
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 006-residentes-cadastro-qr` ("Trava íntegra: 5/5").
- **Não provados por implementação de referência** (diferente da 004): se um caso parecer impossível, releia `contracts/residents-api.md` antes de concluir que o teste está errado e, se ainda assim estiver, pare e pergunte ao usuário (nunca editar).
- Travas que esta feature pode quebrar: 004 (`create_app` com `access=` e o guarda de origem), 002 (`create_app` sem banco e gate limpo), 001/003/005 (CSP e páginas). Rodar as seis ao final.

## Stubs criados

| Arquivo | Estado |
| --- | --- |
| `backend/app/residents/catalog.py` | **Pronto** (itens, rótulos e opções do wireframe; padrão de visibilidade). Espelhar em `frontend/src/features/residents/catalog.ts`. |
| `backend/app/residents/models.py` | **Pronto.** |
| `backend/app/residents/store.py` | **Protocol congelado** pelo fake travado. Não mudar assinaturas. |
| `backend/app/residents/files.py` | `FileStorage` pronto; `LocalFileStorage` e `GcsFileStorage` com `NotImplementedError` (T006). |
| `backend/app/residents/__init__.py` | `ResidentsSettings` pronto. |
| `backend/app/main.py` | `create_app(residents=…)` aceita e **descarta** (`del residents`) até a T009. |

Ainda não existem: `visibility.py`, `validation.py`, `service.py`, `postgres.py`, `qr.py`, `runtime.py`, `routes.py`, a migração `0002` e todo o frontend da feature.

## Armadilhas já mapeadas

- **R-001:** a partida exige a migração mais recente. Sem `0002_residents` no banco da prévia, o deploy da prévia **falha**. Aplicar antes de qualquer push para `main` (com autorização); idem produção antes de promover.
- **`access_guard` só cobre `/api/access/`** hoje: estenda a `/api/residents/` (Origin + `no-store`), e o tratador de `422` também, senão o `422` padrão **ecoa o CPF** no campo `input`.
- **Erros sempre por `JSONResponse`**: o tratador global de `HTTPException` em `main.py` apaga os códigos.
- **CSP:** `img-src 'self'` bloqueia a prévia `blob:` da foto. Acrescente `blob:` só em `/app/**`; `test_public_site.py` fixa a CSP da landing.
- **QR usa a primeira origem de `ACCESS_ALLOWED_ORIGINS`**, nunca `Host` (o Firebase Hosting reescreve).
- **Upload sem `python-multipart`**: corpo bruto, `category`/`name`/`requestId` na query; tipo pelos bytes; ler até `limite + 1`.
- **Replay de upload não pode gravar objeto novo** (o contrato conta `env.files.objects`): consultar `find_request` antes do `put`.
- **Mescla de responsáveis por `id`** preserva o CPF que o enfermeiro não vê (contrato C3).
- **Salvar sem mudança** não gera versão nova nem evento.
- **Wireframe é renderizado por JavaScript**: para conferir telas, abrir no navegador (Playwright em `C:\Users\johns\AppData\Local\Temp\claude\s\105406730051\scratchpad\wf\shot.cjs` mostra como: entrar em "Entrar na demonstração", trocar `location.hash`). O perfil de demonstração se escolhe num `<select>`.
- **Testes não travados** que mencionam "módulos de cuidado… ainda não estão disponíveis": `frontend/tests/unit/access-app.test.tsx:41` e `frontend/tests/e2e/access/session.spec.ts:70` (atualizar na T015).
- **Pytest** com `--basetemp` novo; 3 testes de `test_release_script.py` falham pela ferramenta PowerShell e passam pela Bash (pré-existente).
- **E2E** sobrescreve evidências de 001/003 (e 004 no de acesso): restaurar com `git checkout --` se não for intencional.
- **Python 3.14:** `except A, B:` é válido (PEP 758).
- Nunca dados reais; nunca nuvem/GitHub/commit sem autorização.

## Pendências do Analyze

- **A-1 (MEDIUM):** `name` e `photo` sempre visíveis (D-001) não está na spec, que fala em "cada campo". Confirmar com o usuário na T001.
- **A-2 (MEDIUM):** contratos não provados por implementação de referência. Recomendação: se algum parecer impossível, parar e perguntar.
- **A-3 (MEDIUM):** D9 (shell da 004 com cabeçalho, não a barra lateral do wireframe) precisa de permissão na T001.
- **A-4 (LOW):** produção desligada por `RESIDENTS_ENABLED` é acréscimo do plano ao FR-041 (que só pedia documentar o gate). Informar o usuário na T001.
- **A-5 (LOW):** SC-001 (2 min) é medição manual; registrar no `evidence.md` ou declarar "não executado".
- **A-6 (LOW):** `google-cloud-storage` aumenta a imagem (R-008): medir no smoke.

Nenhum CRITICAL ou HIGH.

## Gate de pronto

- Contratos 006 5/5 verdes e travas 001–006 íntegras.
- `npm.cmd --prefix frontend run typecheck`, `run lint`, `test`, `run build`; `pytest backend/tests` **com** `TEST_DATABASE_URL` (conformidade não pode ficar ignorada); `ruff check` e `ruff format --check` em `backend scripts/deploy scripts/dev`.
- E2E `npm.cmd run test:e2e` e `npm.cmd run test:e2e:access` em 390/768/1440; imagem Docker + `smoke-image.py`.
- Quickstart §3 manual; celular real para o QR é **recomendação** (declarar se não houver); maquete aprovada (T001) é **gate**.
- Polish: `/security-review`, `README.md`, `CLAUDE.md`, `infra/README.md`, `.env.example`, `evidence.md`, backlog.
- Nada de publicar, migrar banco de nuvem ou configurar a prévia sem autorização explícita.
