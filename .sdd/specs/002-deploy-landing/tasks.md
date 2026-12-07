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
- [X] T012 [US1] (fechada em 06/12 após validação do usuário no celular; US1/AC2 evidenciado só pela falha de autenticação em `checks`, run 47571997103, sem provocar teste falhando) Executar o fluxo real: push verde, prévia servindo o digest e o tempo medido (SC-001); commit com falha não publica (US1/AC2); link aberto em celular e computador (SC-007); visita após inatividade (US1/AC5); logs sem segredos (SC-005). Registrar em `evidence.md` como CI remoto e prévia.

### Tests

- [X] Reexecutar cada etapa de `provision.ps1` sem duplicar recursos (saída "já existe").
- [X] `curl -sI <URL da prévia>` mostra `x-robots-tag: noindex, nofollow` (06/12: 200, `noindex, nofollow`, `no-store`).

### Critério de Conclusão

A prévia na nuvem serve a imagem do último commit verde de `main`, identificada por digest via `/api/public/version`. `verify_release.py --stage preview` está verde no run, e um responsável consegue abrir o link sem login. Nenhuma chave de conta de serviço existe.

### Registro da Fase

Status: Concluída (06/12/2026). SC-007 validado pelo usuário no celular; computador não informado.
Feito:
- T009: `provision.ps1` com as etapas `apis`, `registry`, `identities`, `federation`, `preview-service` e `budget`, executadas por etapa com autorização e reexecutadas sem duplicar ("já existe"). Corrigido em execução: sujeito OIDC imutável (R-009) e `run.admin` na conta de produção (R-008).
- T010: variáveis `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER` e ambiente `production` restrito à `main`. Nenhuma chave de conta de serviço (0 chaves, conferido em 06/12).
- T011: `ci.yml` com `APP_COMMIT`, trava da 002, Ruff em `scripts/deploy`, push da imagem e `deploy-preview` por digest com `verify_release.py` e tag `preview` (R-011, R-013).
- T012 (parcial): SC-001 em cerca de 2,5 min (run 47572713230); SC-005 com 14 runs varridos e 0 ocorrências; noindex confirmado na prévia; US1/AC5 com indício de partida a frio (3,04 s contra 0,20 s). Faltam SC-007 (celular e computador, usuário) e um caso de commit com teste falhando.
Contrato: sem contrato nesta fase (remoto). Trava 002 íntegra (4/5).
Testes executados: reexecução de cada etapa de `provision.ps1` sem duplicar recursos; `curl.exe -s -D - https://neonurhome-preview-hubke2heua-rj.a.run.app/` → `x-robots-tag: noindex, nofollow`; `/api/public/version` com digest; runs 47572713230 e 47573624435 verdes. Detalhes em `evidence.md`.
Pendências: nenhuma bloqueante. Ressalvas: US1/AC2 não foi provado com um commit de teste falhando (só pela falha de autenticação em `checks`, que pulou `deploy-preview`); SC-007 confirmado pelo usuário só no celular; a prévia já serve `e04c17a` (push de 06/12).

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

- [X] T017 [US4] Etapa `budget` de `provision.ps1`: confirmar a moeda da conta (se não for BRL, perguntar ao usuário a conversão) e criar o orçamento de 150 filtrado a `projects/app-casa-repouso` com `threshold-rule` 0.1, 0.5 e 1.0. Sem permissão de faturamento, gerar as instruções exatas e o usuário cria pelo console (R-003). Registrar a configuração final. (Atualização de 07/12/2026: orçamento `NeoNurHome landing 15-75-150`, R$ 150/mês, limiares de 10%, 50% e 100%, criado em 06/12/2026 com a conta do cliente, conforme o registro de `infra/README.md`. A criação foi lida desse registro; **não foi reconferida** por `budgets list` nesta atualização.)
- [X] T018 [US4] Validar `scripts/deploy/registry-cleanup-policy.json` com `--dry-run` após pelo menos duas publicações: imagens com as tags `preview`, `prod*` ou `previous*` e as 10 mais recentes preservadas. Medir o tamanho do repositório (R-006).

### Tests

- [ ] `gcloud billing budgets list` (ou captura do console) mostra os 3 limiares e o filtro do projeto. (Aberto em 07/12/2026: a criação consta em `infra/README.md`, mas a listagem ainda não foi anexada como evidência.)

### Critério de Conclusão

O orçamento existe com os três avisos e a política de retenção está ativa e validada. SC-006 fica como evidência posterior, com a conferência após o primeiro mês registrada como pendência datada.

### Registro da Fase

Status: Parcial (06/12/2026). Retenção concluída; **orçamento (T017) adiado por decisão do usuário em 06/12**, sem prazo definido.
Feito:
- T018: política de retenção validada em dry-run e ativada (`--no-dry-run`) após a tag `preview` passar a ser movida pelo CI (R-013); 3 imagens, 87,5 MB, todas preservadas (R-006 sem risco no curto prazo).
- T017 (não concluída): esta conta gcloud não acessa o faturamento (`billing projects describe` e `budgets list` negados, R-003). A etapa `budget` de `provision.ps1` existe, mas a moeda da conta não foi lida e o orçamento 15/75/150 não foi criado.
Contrato: sem contrato nesta fase.
Testes executados: dry-run e ativação da retenção (evidence.md, "Retenção"); `gcloud billing budgets list` não executável sem acesso ao faturamento.
Pendências: T017 (usuário: criar o orçamento de R$ 150 filtrado a `app-casa-repouso` com avisos em 10%, 50% e 100% pelo console, confirmando a moeda; ou conceder acesso de faturamento para a etapa `budget`) e SC-006 após o primeiro mês.
Atualização de 07/12/2026: T017 foi resolvida em 06/12/2026 (orçamento criado, ver o registro em `infra/README.md`); o texto acima fica como histórico do momento da fase. Falta anexar a listagem de orçamentos (teste acima) e conferir SC-006 depois do primeiro mês de cobrança.

## Phase 6 - Polish e documentação

### Goal

Documentar a operação e fechar as evidências com as classes separadas.

### Contrato da fase

Todos os contratos (001 e 002) verdes e íntegros.

### Implementation

- [X] T019 [P] `content/approvals/README.md`: formato do registro de aceite (data, papel do conferente, `site-sha256: <hash>`, referência ao comprovante privado), **sem dados pessoais** (repositório público), e o comando para calcular o hash (`python -m app.release_gate` imprime o código; documentar `python -c` com `site_digest`).
- [X] T020 [P] `README.md`, `CLAUDE.md` e `.docs/onboarding/ambiente-desenvolvimento.md`: seção de deploy (prévia automática, `release.yml` promote/rollback, gate, provisionamento por etapas e limites de evidência).
- [X] T023 (ad-hoc, pedido do usuário em 05/12; R-014) `scripts/deploy/provision.ps1`: etapas `domain` (registra `casaderepousobelotti.com.br` e o www com redirecionamento no Firebase Hosting e mostra os registros DNS) e `hosting` (encaminha tudo ao serviço `neonurhome`). `domain` executada; `hosting` só roda após a primeira promoção, porque o Hosting recusa um serviço inexistente.
- [X] T024 (ad-hoc, R-014; concluída em 06/12/2026, após a primeira promoção, e reconferida em 07/12/2026: `https://casaderepousobelotti.com.br/api/public/version` responde o commit `51fe00d` da produção) Usuário cria os registros DNS no registro.br; conferir `ownershipState`/`hostState` e o certificado pela etapa `domain`. Após a primeira promoção: `provision.ps1 -Step hosting` e verificar `https://casaderepousobelotti.com.br/api/public/version`.
  - Feito em 06/12: DNS publicado (`d.sec.dns.br`/`e.sec.dns.br`), `HOST_ACTIVE`, `OWNERSHIP_ACTIVE` e `CERT_ACTIVE` nos dois domínios; www e http redirecionam (301) para `https://casaderepousobelotti.com.br`. Desvio temporário R-015: domínio encaminhado à prévia; `verify_release --stage preview` pelo domínio: `ok`. Pendente: trocar para a produção na primeira promoção.
- [X] T021 `.sdd/specs/002-deploy-landing/evidence.md`: consolidar evidências local, imagem local, CI remoto, prévia e ensaio; produção marcada como **não publicada** (FR-017). Pendências de evidência listadas ao final do arquivo.
- [X] T022 Regressão completa: typecheck, lint, test, build, pytest, Ruff, E2E (`npm.cmd run test:e2e`), imagem e smoke, e as travas 001 e 002 (06/12/2026, HEAD `e04c17a`).

- [X] T025 (ad-hoc, pedido do usuário em 06/12; R-016) Incorporar à documentação da 002 as mudanças já feitas fora dela: conteúdo real da 001, 003 (novos códigos e avisos do gate, hash do aceite, `/privacidade`, `/robots.txt`, `/sitemap.xml`, CSP) e o desvio R-015. Feito em `logic/release-flow.md` §10, `quickstart.md` (§3 e §5.7-8), `evidence.md` e `plan.md` (R-016).
- [X] T026 (ad-hoc, R-016) Enviar à `main` os 3 commits locais (`d5a4836`, `5fddf84`, `e04c17a`). **Ação externa: só com autorização do usuário.** Autorizado e feito em 06/12 (`cd851f7..e04c17a`); run 47663054460 verde, `deploy-preview` em 31 s.
- [X] T027 (ad-hoc, R-016) Após o push, conferir pelo quickstart §5.7-8: versão igual ao HEAD, `robots.txt` com `Disallow: /`, sitemap 404, `/privacidade` 200 com `noindex`, `measurement: null`, CTA de WhatsApp e `verify_release.py` também pelo domínio. Registrar em `evidence.md` (classe prévia).

### Tests

- [X] E2E da landing verde em 390/768/1440 px (51 passed).

### Critério de Conclusão

Documentação coerente com o fluxo real, evidências separadas por classe e checklist de release completo.

### Registro da Fase

Status: Parcial (06/12/2026). T019 a T023 e T025 a T027 concluídas; só T024 aguarda a primeira promoção.
Feito:
- T025: gate e docs da 002 alinhados às mudanças da 001, da 003 e do R-015 (logic §10, quickstart, evidence, R-016).
- T021: `evidence.md` consolidado por classe (local, imagem local, CI remoto, prévia, ensaio, retenção, domínio, regressão final, segurança e custo), com a produção marcada como **não publicada**.
- T022: regressão completa; o E2E regravou evidências das features 001 e 003, restauradas com `git restore`.
Contrato: `node scripts/check-contract-tests.cjs` → 001: trava íntegra 3/5; 002: trava íntegra 4/5. Contratos 002 no pytest: 55 passed no backend completo (inclui os 4).
Testes executados (de `J:\NeoNurHome`, drive maiúsculo):
- `npm.cmd --prefix frontend run typecheck` e `lint` → limpos; `npm.cmd --prefix frontend test` → 35/35 (9 arquivos);
- `.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/t022-<hhmmss>` → 55 passed;
- `ruff check` e `ruff format --check backend scripts/deploy` → limpos;
- `npm.cmd --prefix frontend run build` OK; `npm.cmd run test:e2e` (em `frontend/`) → 51 passed;
- `docker build --build-arg APP_COMMIT=<sha> -t neonurhome:002 .`, `python scripts/smoke-image.py http://127.0.0.1:18881` → passou; `verify_release.py` com digest errado → `blocked: digest-mismatch`; gate na imagem com `belotti.preview.json` → `blocked: content-not-approved`.
Iterações: o daemon do Docker estava parado; o Docker Desktop foi iniciado para o smoke. O `gcloud` precisou de `--billing-project=app-casa-repouso` nas consultas IAM.
Pendências: T024 (reverter o desvio R-015 com `provision.ps1 -Step hosting` na primeira promoção); checklist de release com itens abertos listados abaixo.
Atualização de 07/12/2026: a primeira promoção ocorreu em 06/12/2026 (Release `47707054259`) e o Hosting passou a apontar para a produção; T024 está concluída (desvio R-015 encerrado).

## Checklist de Release

- [X] Fase 1: emendas das ADR-001 e ADR-002 aceitas; imagem com `APP_COMMIT` e `content/`.
- [X] Fase 2: aplicação com noindex, versão e gate; espelho TS com vetor de paridade.
- [X] Fase 3: prévia automática no ar, verificada remotamente e aberta em celular e computador (SC-007, declaração do usuário).
- [X] Fase 4: recusa, promoção e retorno ensaiados com digests e tempos registrados.
- [X] Fase 5: orçamento 15/75/150 e retenção validada. (07/12/2026: orçamento criado em 06/12 conforme `infra/README.md`; a listagem de orçamentos como evidência segue aberta no teste da fase.)
- [X] Fase 6: documentação e evidências. (T019 a T027 concluídas; T024 fechada em 06/12/2026.)
- [X] Todos os testes de contrato verdes e `check-contract-tests.ps1` íntegro para `001-landing-institucional` e `002-deploy-landing`.
- [X] Sem chave de conta de serviço no repositório ou nos secrets; logs dos runs sem segredos ou conteúdo de aceite (0 chaves; 14 runs varridos, 0 ocorrências).
- [X] Federação restrita a repositório, owner e sujeitos exatos; identidades de execução sem papéis.
- [X] Mínimo 0 e máximo 2 instâncias em todos os serviços, região `southamerica-east1` (só `neonurhome-preview` existe hoje).
- [X] Serviço `neonurhome-rehearsal` removido após o ensaio.
- [X] Primeira publicação oficial **não** executada nem relatada como feita; depende da U001 e do aceite da casa. (Condição da época da feature, mantida como histórico. A produção foi publicada depois, em 06/12/2026 e de novo em 07/12/2026, por ação autorizada do solicitante e fora do escopo desta feature; ver ADR-007 e `infra/README.md`. O aceite comercial do cliente segue separado.)

## Phase 7: Convergence

Achados do `sdd-converge` de 06/12/2026. T017 (orçamento, achado C1) e T024 (domínio, C8) continuam abertas nas fases 5 e 6 e **não** foram duplicadas aqui.

- [X] T028 [HIGH] (06/12: [ADR-009](../../adr/ADR-009-dominio-proprio-via-firebase-hosting.md) criada e aceita pelo usuário; notas inline na ADR-001 §4, nas consequências negativas e no cabeçalho; sem promoção à constitution) Rodar `/sdd-adr` para emendar a ADR-001 (nota inline, sem reescrever o original): o domínio `casaderepousobelotti.com.br` é servido pelo Firebase Hosting como proxy (rewrite `**` → Cloud Run), o que contraria o §4 "não adotar Firebase Hosting… como publicação separada". Registrar o motivo (mapeamento de domínio indisponível em `southamerica-east1`, load balancer acima do custo), a reversão do desvio R-015 e que a spec lista "domínio próprio" como fora de escopo. Origem: Constitution III, ADR-001 §4, R-014. Achado C2.
- [X] T029 [LOW] (06/12: `bash -n` ok; `docker pull` de um digest inexistente com as mesmas funções do script → `release: blocked: image-unavailable`, exit 1) `scripts/deploy/release.sh`: no alvo `production`, trocar o `docker pull` solto por `docker pull … || fail image-unavailable`, para que a falta da imagem na retenção devolva um código claro, como os demais recusos. Validar com `bash -n` e, se possível, um digest inexistente no ensaio. Origem: spec, edge case "Imagem da prévia removida pela retenção antes da promoção". Achado C3.
- [X] T030 [LOW] (06/12: o usuário confirmou a validação da prévia no celular e no computador) Registrar em `evidence.md` a validação da prévia no computador (ou a ressalva aceita pelo usuário de que só o celular foi conferido). Origem: SC-007, US1. Achado C4.

### Critério de Conclusão

T028 a T030 concluídas, mais T017 e T024 (ou decisão registrada do usuário sobre elas), e novo `sdd-converge` sem achados.

### Registro da Fase

Status: Concluída (06/12/2026). T028, T029 e T030 feitas.
Feito:
- T028: ADR-009 (domínio via Firebase Hosting como proxy, desvio R-015 e condições de reversão) e emenda inline da ADR-001. Fato do Hosting conferido na documentação oficial: só o cookie `__session` passa ao Cloud Run e o conteúdo dinâmico não vai ao CDN sem `Cache-Control: public`.
- T029: `release.sh` recusa com `release: blocked: image-unavailable` quando o `docker pull` da imagem candidata falha.
Contrato: sem contrato nesta fase. `check-contract-tests.ps1 -Slug 002-deploy-landing` → trava íntegra (4/5).
Testes executados: `bash -n scripts/deploy/release.sh` ok; `docker pull` de um digest inexistente com as mesmas funções do script (`set -euo pipefail`, `fail`) → `release: blocked: image-unavailable`, exit 1. O trecho de promoção em si só roda no CI (alvo `production`), então não foi reexecutado nesta fase.
- T030: SC-007 confirmado pelo usuário no celular e no computador.
Pendências: nenhuma na fase; C5 (US1/AC2 sem commit com teste falhando), C6 (revisão anterior da prévia sem tag) e C7 (R-013, `repoAdmin`) ficam como ressalvas conhecidas, sem tarefa.
