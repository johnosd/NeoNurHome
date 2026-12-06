# Tasks: Deploy da landing institucional

## Path Conventions

- Backend: `backend/app/` (código), `backend/tests/` (testes) e `backend/tests/contracts/` (contratos **travados**, não editar).
- Frontend: `frontend/scripts/` (checagem de publicação, Node) e `frontend/tests/unit/` (Vitest).
- Entrega: `.github/workflows/` (Actions), `scripts/deploy/` (provisionamento, política de retenção e verificação remota), `Dockerfile` e `.dockerignore`.
- Conteúdo: `content/` (perfis e `approvals/`, copiados para a imagem e fora dos mounts públicos).
- Documentação: `.sdd/specs/002-deploy-landing/` (evidências em `evidence.md`), `.sdd/adr/`, `README.md`, `CLAUDE.md` e `.docs/onboarding/ambiente-desenvolvimento.md`.
- Constantes: projeto `app-casa-repouso`, região `southamerica-east1`, registro `neonurhome`, imagem `southamerica-east1-docker.pkg.dev/app-casa-repouso/neonurhome/app` e serviços `neonurhome-preview`, `neonurhome` e `neonurhome-rehearsal`.

## Phase 1 - Fundação e gates de decisão

### Goal

Remover os bloqueios de decisão e preparar a imagem para carregar a identidade do commit e os perfis de conteúdo.

### Contrato da fase

Nenhum.

### Implementation

- [X] T001 Rodar `/sdd-adr` para emendar `.sdd/adr/ADR-001-aplicacao-unificada-no-cloud-run.md` (mínimo zero em produção enquanto a aplicação for só a landing pública; mínimo 1 volta com login/uso interno) e `.sdd/adr/ADR-002-testes-locais-implantacao-verificavel.md` (prévia por link não divulgado com `X-Robots-Tag` em vez de acesso restrito, justificada pela ausência de dados privados). **Bloqueia T009 em diante** até o aceite do usuário (R-001).
- [X] T002 `Dockerfile`: `ARG APP_COMMIT=` e `ENV APP_COMMIT=$APP_COMMIT` no estágio runtime; trocar `COPY content/belotti.preview.json` por `COPY --chown=10001:10001 content/ content/`; conferir que `.dockerignore` não exclui `content/` e continua excluindo `.env*`. Decisão Invariante 2.

### Tests

- [X] Build local com `--build-arg APP_COMMIT=$(git rev-parse HEAD)`; `docker run … env` mostra `APP_COMMIT`; `/app/content/approvals/README.md` presente na imagem; `.env` ausente.

### Critério de Conclusão

As emendas foram aceitas pelo usuário, com texto preservado e registrado nas ADRs. A imagem local constrói com o commit e com `content/`, e o smoke existente continua verde.

### Registro da Fase

Status: Concluída (2026-12-05).
Feito:
- T001: [ADR-007](../../adr/ADR-007-publicacao-landing-previa-por-link.md) criada e aceita pelo usuário em perguntas estruturadas (mínimo zero em produção na fase de landing, prévia por link com noindex, primeira criação da produção com tráfego após gate na imagem, perfil de produção e aceite sem dados pessoais versionados na imagem). Notas inline na ADR-001 (estado vigente e §5) e na ADR-002 (status, §2 e §3.4), sem reescrever o original. A pendência A1 do Analyze foi resolvida: Clarification e Assumption da spec atualizadas.
- T002: `Dockerfile` com `ARG/ENV APP_COMMIT` e `COPY content/`. `.dockerignore` conferido (`.env*` excluído, `content/` incluído).
Contrato: sem contrato nesta fase. Trava 002 íntegra (`check-contract-tests.ps1 -Slug 002-deploy-landing` → 4/5 casos íntegros).
Testes executados: `docker build --build-arg APP_COMMIT=$(git rev-parse HEAD) -t neonurhome:002 .` OK; na imagem, `APP_COMMIT=9d6077b…`, `/app/content/{approvals/README.md, belotti.preview.json, belotti.production.example.json}` e nenhum `.env`; `python scripts/smoke-image.py http://127.0.0.1:18881` → passou. Evidência: imagem local.
Pendências: a porta 18880 está ocupada pelo contêiner `belotti-001-validation`, que não foi alterado; usar 18881.

## Phase 2 - US1/US2 na aplicação: indexação, versão e gate (P1)

### Goal

A aplicação expõe a versão servida, bloqueia a indexação na prévia e tem um gate único de produção vinculado ao aceite por hash.

### Contrato da fase

`backend/tests/contracts/test_002_deploy_landing.py`, 4 casos:

- `test_us1_ac3_ac4_fr003_preview_noindex_and_production_indexable`
- `test_us1_ac1_fr004_version_exposes_only_valid_identity`
- `test_fr006_release_gate_requires_approval_bound_to_site_content`
- `test_constitution_i_release_gate_cli_reports_codes_without_private_content`

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_002_deploy_landing.py --basetemp=.test-tmp/<nome-novo>
```

### Implementation

- [X] T003 [US1] `backend/app/main.py`: o middleware acrescenta `X-Robots-Tag: noindex, nofollow` quando o estágio é `preview` (todas as respostas); `GET /api/public/version` com validação de `APP_COMMIT` e `APP_IMAGE_DIGEST` e `Cache-Control: no-store` ([logic §4-5](logic/release-flow.md), [contracts/public-version.md](contracts/public-version.md)) → contratos: `test_us1_ac3_ac4_fr003_…` e `test_us1_ac1_fr004_…`.
- [X] T004 [US2] `backend/app/release_gate.py`: implementar `site_digest` e `production_issues` ([logic §1-2](logic/release-flow.md)) substituindo o stub; o ramo de produção de `main.py` passa a usar `production_issues` → contrato: `test_fr006_…`.
- [X] T005 [US2] `backend/app/release_gate.py`: CLI `main()` com argparse, saída `release-gate: ok` ou `release-gate: blocked: <códigos>`, sem caminho, conteúdo ou traceback ([logic §3](logic/release-flow.md)) → contrato: `test_constitution_i_…`.
- [X] T006 [US2] `backend/tests/test_public_site.py`: o fixture `approve()` grava a linha `site-sha256: <digest>` usando `release_gate.site_digest` sobre o `site` gravado (R-005). Registrar em Execution Notes.
- [X] T007 [P] [US2] `frontend/scripts/check-publication.mjs`: espelho do vínculo (serialização canônica com chaves ordenadas e `node:crypto`), emitindo `content-not-approved` quando a linha faltar ou divergir ([logic §1](logic/release-flow.md)).
- [X] T008 [P] [US1] `scripts/deploy/verify_release.py` (stdlib, retentativas, só códigos) conforme [logic §9](logic/release-flow.md); estender `scripts/smoke-image.py` para exigir `x-robots-tag` com `noindex` e a forma de `/api/public/version`, mantendo o `healthz` exato.

### Tests

- [X] `frontend/tests/unit/publication-binding.test.ts`: o vetor `{"b":[1,null,true],"a":"ção"}` gera `201c5be5e50f8900e2786ff1f429199fb83f1a4ed06052729874bf089c11d51f` pelo helper exportado do espelho TS. Se o helper ficar no `.mjs`, exportá-lo de forma testável sem importar `node:crypto` em `src/`.
- [X] Teste backend extra (não travado): `production_issues` com perfil ausente → `["invalid-configuration"]`; aceite sem a linha `site-sha256` → `content-not-approved`.
- [X] Imagem local: `smoke-image.py` e `verify_release.py --stage preview` verdes; o gate na imagem sem perfil de produção → `blocked`, exit 1 (quickstart §3).

### Critério de Conclusão

`pytest backend/tests/contracts/test_002_deploy_landing.py` → 4/4 verdes e `check-contract-tests.ps1 -Slug 002-deploy-landing` íntegro. Todos os testes backend e frontend verdes, Ruff limpo, typecheck/lint/build verdes, trava da 001 íntegra e E2E da landing sem regressão.

### Registro da Fase

Status: Concluída (2026-12-05).
Feito:
- T003: `main.py` com `X-Robots-Tag: noindex, nofollow` no estágio preview (middleware, todas as respostas) e `GET /api/public/version` com `APP_COMMIT` e `APP_IMAGE_DIGEST` validados (inválido → `null`), `no-store`.
- T004: `release_gate.site_digest` e `production_issues` como fonte única; o ramo de produção de `main.py` usa a função. O regex do vínculo usa espaço ou tab (sem atravessar linha).
- T005: CLI `python -m app.release_gate` imprime só `release-gate: ok` ou `release-gate: blocked: <códigos>`.
- T006: fixture `approve()` grava `site-sha256` (R-005). Ajuste equivalente em `frontend/tests/unit/publication.test.ts`, que passou a exigir a recusa sem vínculo e o aceite com vínculo (descoberto em T007, mesmo motivo).
- T007: espelho em `frontend/scripts/approval-binding.ts` (fora de `src/`), usado por `check-publication.mjs`; tolera CRLF.
- T008: `scripts/deploy/verify_release.py` e `smoke-image.py` (noindex e forma da versão). Descoberto: `Dockerfile` precisa de `PYTHONPATH=/app/backend` para o gate rodar na imagem (`python -m app.release_gate`).
Contrato: `pytest backend/tests/contracts/test_002_deploy_landing.py` → 4/4 verdes; trava íntegra (002: 4/5; 001: 3/5).
Testes executados (local e imagem local):
- `pytest backend/tests` → 26 passed (inclui o novo `test_release_gate.py`);
- `ruff check` e `ruff format --check backend scripts/deploy` → limpos (`verify_release.py` formatado);
- `npm.cmd test` → 18/18 (6 arquivos); typecheck e lint limpos; build OK;
- `npm.cmd run test:e2e` → 18 passed;
- `docker build --build-arg APP_COMMIT=…` → smoke OK, `verify_release --stage preview` OK; digest e estágio errados → `blocked: digest-mismatch, stage-mismatch, indexing-mismatch` (exit 1);
- gate na imagem: perfil de produção ausente → `blocked: invalid-configuration`; exemplo → `blocked: content-not-approved, missing-institution-content, invalid-contact, missing-public-media`.

Iterações: o Vitest falhou em todas as suítes ao rodar de `j:\` minúsculo (ambiente, não código); o gate na imagem falhou por conversão de caminho do Git Bash.
Pendências: nenhuma de código. Avisos de depreciação do httpx no TestClient seguem pré-existentes.

## Phase 3 - US1 na nuvem: prévia automática (P1)

### Goal

Cada push verde em `main` publica a imagem testada no serviço de prévia, acessível por link e com noindex.

### Contrato da fase

Nenhum (remoto). Verificação por `verify_release.py` e quickstart §4-5.

### Implementation

- [X] T009 [US1] `scripts/deploy/provision.ps1` com `-Step apis|registry|identities|federation|preview-service|budget` e `-DryRun`, projeto e região explícitos, idempotente (descrever antes de criar). Etapas:
  - **apis:** habilitar `run`, `artifactregistry`, `iam`, `iamcredentials`, `sts` e `billingbudgets`.
  - **registry:** repositório Docker `neonurhome` e política `scripts/deploy/registry-cleanup-policy.json` (research R6).
  - **identities:**
    - contas de execução `run-preview` e `run-prod`, sem papéis;
    - conta de deploy da prévia `gh-preview-deployer`: `artifactregistry.writer` no repositório, `iam.serviceAccountUser` em `run-preview` e `run.developer` **só no serviço** da prévia, concedido na etapa preview-service;
    - conta de deploy da produção `gh-prod-deployer`: `run.developer` no projeto, `iam.serviceAccountUser` em `run-prod` e `artifactregistry.writer` no repositório.
  - **federation:** pool `github`, provider OIDC com o issuer do GitHub, mapeamento `google.subject=assertion.sub` mais `repository` e `repository_owner_id`, e condição do R-002; `workloadIdentityUser` por sujeito exato (Invariante 6).
  - **preview-service:** serviço `neonurhome-preview` criado com a imagem pública de exemplo do Cloud Run, conta `run-preview`, `APP_STAGE=preview`, mínimo 0, máximo 2, 512Mi, `allUsers` invoker, e o `run.developer` do serviço para `gh-preview-deployer`.
  - **budget:** ver T017.

  **Executar cada etapa somente após autorização explícita do usuário** (FR-015) e reexecutar para provar a idempotência.
- [X] T010 [US1] Repositório GitHub (ação externa, autorizar antes): variáveis não secretas `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER` (`gh variable set`) e ambiente `production` restrito à branch `main`. Nenhum secret de chave.
- [X] T011 [US1] `.github/workflows/ci.yml`:
  - build com `--build-arg APP_COMMIT=${{ github.sha }}`;
  - `node scripts/check-contract-tests.cjs --slug 002-deploy-landing`;
  - Ruff também em `scripts/deploy`;
  - no job `checks`, se `push` em `main`, com `id-token: write` só nesse job: auth com o deployer da prévia, push de `:c-<sha>` e saída do digest;
  - novo job `deploy-preview` (`needs: checks`, `concurrency: preview`, `cancel-in-progress: false`) que faz deploy por digest com `APP_IMAGE_DIGEST`, roda `verify_release.py --stage preview` e marca a tag `preview` ([logic §8](logic/release-flow.md));
  - actions fixadas por SHA.
- [ ] T012 [US1] Executar o fluxo real: push verde, prévia servindo o digest e o tempo medido (SC-001); commit com falha não publica (US1/AC2); link aberto em celular e computador (SC-007); visita após inatividade (US1/AC5); logs sem segredos (SC-005). Registrar em `evidence.md` como CI remoto e prévia.

### Tests

- [X] Reexecutar cada etapa de `provision.ps1` sem duplicar recursos (saída "já existe").
- [ ] `curl -sI <URL da prévia>` mostra `x-robots-tag: noindex, nofollow`.

### Critério de Conclusão

A prévia na nuvem serve a imagem do último commit verde de `main`, identificada por digest via `/api/public/version`. `verify_release.py --stage preview` está verde no run, e um responsável consegue abrir o link sem login. Nenhuma chave de conta de serviço existe.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 4 - US2/US3: promoção controlada e retorno (P2)

### Goal

Promover manualmente a mesma imagem por digest com gate e verificação antes do tráfego, e retornar à revisão anterior por procedimento ensaiado.

### Contrato da fase

O gate da aplicação já está coberto na fase 2. Aqui a verificação é remota (quickstart §6-7).

### Implementation

- [X] T013 [US2] `.github/workflows/release.yml`: `workflow_dispatch` com `action` (promote/rollback), `target` (production/rehearsal) e `digest` opcional; `environment: production`; `id-token: write`; `concurrency: release-<target>`. A promoção segue [logic §6](logic/release-flow.md): digest da prévia, gate na imagem só para produção e antes de qualquer `gcloud run`, criação ou `--no-traffic --tag candidate`, `verify_release.py`, troca de tráfego, tag `previous` e tags do registro.
- [X] T014 [US3] Ação `rollback` em `release.yml` conforme [logic §7](logic/release-flow.md), com medição de duração no resumo do run.
- [X] T015 [US2] [US3] Ensaio no alvo `rehearsal`: promover A, promover B, retornar para A, conferir os digests e o tempo do retorno, depois apagar `neonurhome-rehearsal` (quickstart §7; SC-003, SC-004, US3/AC2).
- [X] T016 [US2] Ensaio de recusa no alvo `production` sem perfil válido: falha no gate e serviço `neonurhome` inexistente ou inalterado (quickstart §6; SC-002, US2/AC1-2).

### Tests

- [X] Executar a promoção com um digest diferente do servido na prévia no alvo `production` → recusa `not-validated-in-preview`.

### Critério de Conclusão

Os ensaios de recusa, promoção e retorno estão registrados em `evidence.md` como **ensaio**, com digests, revisões e durações (retorno ≤ 5 min). Nenhum conteúdo provisório foi servido pelo serviço de produção.

### Registro da Fase

Status: Concluída (2026-12-05).
Feito:
- T013 e T014: `.github/workflows/release.yml` (dispatch manual, ambiente `production`, concorrência por alvo) chama `scripts/deploy/release.sh` (promote/rollback × production/rehearsal) conforme logic §6-7.
- Descoberto no ensaio (R-012): o Cloud Run reescreve `status.imageDigest` e `spec.containers[].image` com o manifesto resolvido, diferente do digest publicado (índice). O script passou a ler `APP_IMAGE_DIGEST` da revisão (commit d85540c).
- T015 (ensaio, `neonurhome-rehearsal`, estágio preview):
  - run 47573274144: criou o serviço com A (`be26b0…`);
  - run 47573352158: promoveu B (`c6cf41…`) sem tráfego, com tag `candidate`, verificação e troca; a antiga ficou com a tag `previous`;
  - run 47573630020: retorno para A em 27 s no script e 49 s do disparo ao fim (SC-004 ≤ 5 min); `/api/public/version` voltou a A;
  - run 47573751150: repromoveu B com o script corrigido, e o log registra corretamente A → B;
  - as imagens A e B continuam no registro (US3/AC2); serviço apagado ao final.
- T016: run 47573019944 → `release-gate: blocked: invalid-configuration` e `release: blocked: production-gate`; o serviço `neonurhome` continua inexistente (SC-002, US2/AC1-2).
Contrato: sem contrato nesta fase (verificação remota). Trava 002 íntegra.
Testes executados (ensaio e CI remoto): run 47573114742, promoção para produção com digest A, diferente do servido na prévia → `release: blocked: not-validated-in-preview`.
Pendências: nenhuma desta fase. A primeira publicação oficial continua fora do escopo.

## Phase 5 - US4: proteção de custo (P3)

### Goal

Aviso de gasto por e-mail em R$ 15, R$ 75 e R$ 150 e retenção automática de imagens.

### Contrato da fase

Nenhum.

### Implementation

- [ ] T017 [US4] Etapa `budget` de `provision.ps1`: confirmar a moeda da conta (se não for BRL, perguntar ao usuário a conversão) e criar o orçamento de 150 filtrado a `projects/app-casa-repouso` com `threshold-rule` 0.1, 0.5 e 1.0. Sem permissão de faturamento, gerar as instruções exatas e o usuário cria pelo console (R-003). Registrar a configuração final.
- [X] T018 [US4] Validar `scripts/deploy/registry-cleanup-policy.json` com `--dry-run` após pelo menos duas publicações: imagens com as tags `preview`, `prod*` ou `previous*` e as 10 mais recentes preservadas. Medir o tamanho do repositório (R-006).

### Tests

- [ ] `gcloud billing budgets list` (ou captura do console) mostra os 3 limiares e o filtro do projeto.

### Critério de Conclusão

O orçamento existe com os três avisos e a política de retenção está ativa e validada. SC-006 fica como evidência posterior, com a conferência após o primeiro mês registrada como pendência datada.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 6 - Polish e documentação

### Goal

Documentar a operação e fechar as evidências com as classes separadas.

### Contrato da fase

Todos os contratos (001 e 002) verdes e íntegros.

### Implementation

- [X] T019 [P] `content/approvals/README.md`: formato do registro de aceite (data, papel do conferente, `site-sha256: <hash>`, referência ao comprovante privado), **sem dados pessoais** (repositório público), e o comando para calcular o hash (`python -m app.release_gate` imprime o código; documentar `python -c` com `site_digest`).
- [X] T020 [P] `README.md`, `CLAUDE.md` e `.docs/onboarding/ambiente-desenvolvimento.md`: seção de deploy (prévia automática, `release.yml` promote/rollback, gate, provisionamento por etapas e limites de evidência).
- [X] T023 (ad-hoc, pedido do usuário em 05/12; R-014) `scripts/deploy/provision.ps1`: etapas `domain` (registra `casaderepousobelotti.com.br` e o www com redirecionamento no Firebase Hosting e mostra os registros DNS) e `hosting` (encaminha tudo ao serviço `neonurhome`). `domain` executada; `hosting` só roda após a primeira promoção, porque o Hosting recusa um serviço inexistente.
- [ ] T024 (ad-hoc, R-014) Usuário cria os registros DNS no registro.br; conferir `ownershipState`/`hostState` e o certificado pela etapa `domain`. Após a primeira promoção: `provision.ps1 -Step hosting` e verificar `https://casaderepousobelotti.com.br/api/public/version`.
  - Feito em 06/12: DNS publicado (`d.sec.dns.br`/`e.sec.dns.br`), `HOST_ACTIVE`, `OWNERSHIP_ACTIVE` e `CERT_ACTIVE` nos dois domínios; www e http redirecionam (301) para `https://casaderepousobelotti.com.br`. Desvio temporário R-015: domínio encaminhado à prévia; `verify_release --stage preview` pelo domínio: `ok`. Pendente: trocar para a produção na primeira promoção.
- [ ] T021 `.sdd/specs/002-deploy-landing/evidence.md`: consolidar evidências local, imagem local, CI remoto, prévia e ensaio; produção marcada como **não publicada** (FR-017).
- [ ] T022 Regressão completa: typecheck, lint, test, build, pytest, Ruff, E2E (`npm.cmd run test:e2e`), imagem e smoke, e as travas 001 e 002.

### Tests

- [ ] E2E da landing verde em 390/768/1440 px.

### Critério de Conclusão

Documentação coerente com o fluxo real, evidências separadas por classe e checklist de release completo.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Checklist de Release

- [X] Fase 1: emendas das ADR-001 e ADR-002 aceitas; imagem com `APP_COMMIT` e `content/`.
- [X] Fase 2: aplicação com noindex, versão e gate; espelho TS com vetor de paridade.
- [ ] Fase 3: prévia automática no ar, verificada remotamente e aberta em celular e computador.
- [X] Fase 4: recusa, promoção e retorno ensaiados com digests e tempos registrados.
- [ ] Fase 5: orçamento 15/75/150 e retenção validada.
- [ ] Fase 6: documentação e evidências.
- [ ] Todos os testes de contrato verdes e `check-contract-tests.ps1` íntegro para `001-landing-institucional` e `002-deploy-landing`.
- [ ] Sem chave de conta de serviço no repositório ou nos secrets; logs dos runs sem segredos ou conteúdo de aceite.
- [ ] Federação restrita a repositório, owner e sujeitos exatos; identidades de execução sem papéis.
- [ ] Mínimo 0 e máximo 2 instâncias em todos os serviços, região `southamerica-east1`.
- [X] Serviço `neonurhome-rehearsal` removido após o ensaio.
- [ ] Primeira publicação oficial **não** executada nem relatada como feita; depende da U001 e do aceite da casa.
