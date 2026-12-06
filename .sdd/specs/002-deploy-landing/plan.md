# Implementation Plan: Deploy da landing institucional

## Summary

Levar a imagem única da landing, já validada localmente, a um serviço de prévia no Cloud Run, publicado automaticamente a cada push verde em `main`. Também deixar pronta a promoção manual da mesma imagem, por digest, a um serviço de produção, bloqueada por um gate que roda dentro da própria imagem e exige aceite de conteúdo vinculado por hash ao perfil publicado.

Na aplicação, as mudanças são mínimas: `X-Robots-Tag` na prévia, `GET /api/public/version` e o módulo `app.release_gate`, que passa a ser a fonte única das regras de produção. O restante é entrega:

- workflows do GitHub Actions com federação de identidade;
- scripts idempotentes de provisionamento com `-DryRun`;
- verificação remota, retenção de imagens e orçamento;
- ensaio de promoção e retorno em um serviço temporário.

A primeira publicação oficial fica fora desta feature.

## Technical Context

- **Linguagens/versões:** Python 3.14 (FastAPI 0.165.1, uvicorn 0.55.0, OpenTelemetry API 1.45.3 fixado), TypeScript 7.0.2 com React 19.3.1 e Vite 8.4.1, Node 22, PowerShell 7 para os scripts locais e Bash nos runners Linux do Actions.
- **Dependências novas:** nenhuma no runtime ou nos locks. O deploy usa gcloud no runner, `google-github-actions/auth` e `setup-gcloud`, fixadas por SHA como as demais actions de `ci.yml`. Conferir a versão atual na execução.
- **Storage:** nenhum. Conteúdo e mídia vão na imagem; não há dados persistentes (princípio V não aplicável).
- **Testes:** pytest 9.2.0 (contratos e backend), Vitest 5.1.2 (frontend), Playwright 1.65.2 (E2E local), `scripts/smoke-image.py` (imagem) e o novo `scripts/deploy/verify_release.py` (remoto).
- **Plataforma:** projeto `app-casa-repouso` (número 762771043920), região `southamerica-east1`, Artifact Registry `neonurhome` (Docker), serviços Cloud Run `neonurhome-preview`, `neonurhome` (produção) e `neonurhome-rehearsal` (temporário). O repositório GitHub `johnosd/NeoNurHome` é **público** (owner id 22200130).
- **Performance:** SC-001, da alteração à prévia em até 15 min. A espera inicial com mínimo zero é aceita. CPU 1, 512Mi, cobrança por requisição, máximo de 2 instâncias por serviço.
- **Constraints:** teto de R$ 150/mês perseguindo zero; nenhuma chave de service account; repositório público, então a condição da federação de identidade restringe repositório e owner, e os logs não podem ter segredos; o gcloud local aponta para outro projeto, então `--project` e `--region` vão sempre explícitos.
- **Escala:** tráfego institucional baixo.
- **NEEDS CLARIFICATION:** moeda da conta de faturamento e quem tem permissão para criar o orçamento (research R7); e-mail destinatário (padrão: destinatários IAM do faturamento).

## Decisões Invariantes

1. **Construir uma vez:** a imagem enviada ao registro é a mesma construída e testada pelo smoke no job `checks`, identificada por `c-<sha>` e digest. Promoção e retorno referenciam sempre `@sha256:`, nunca uma tag mutável.
2. A configuração de produção e o registro de aceite são **versionados e copiados para a imagem** (`COPY content/ content/`). O estágio e o perfil são escolhidos por variável de ambiente no serviço (research R1).
3. O **gate roda na imagem candidata** (`python -m app.release_gate`) antes de qualquer comando `gcloud run` em produção. `main.py` usa a mesma função `production_issues` na inicialização em produção.
4. O aceite precisa conter `site-sha256:` igual a `site_digest` do objeto `site` cru, em JSON canônico ([logic/release-flow.md](logic/release-flow.md)). O registro de aceite não contém dados pessoais.
5. O CLI do gate, `verify_release.py` e os workflows imprimem **apenas códigos `[a-z-]+`**, sem caminhos, conteúdo ou traceback.
6. Há duas identidades de deploy: a da prévia (sujeito `repo:johnosd/NeoNurHome:ref:refs/heads/main`, `run.developer` só no serviço da prévia) e a de produção (sujeito `repo:johnosd/NeoNurHome:environment:production`). Há duas identidades de execução **sem papéis**. Não se usa a conta de serviço padrão do Compute.
7. `GET /healthz` continua exatamente `{"status":"ok"}`. A versão vai em `GET /api/public/version`.
8. Mínimo zero e máximo de 2 instâncias em todos os serviços. A produção com mínimo zero depende da emenda à ADR-001.
9. Pull requests nunca autenticam no Google Cloud. A publicação na prévia só ocorre em `push` para `main` com todos os checks verdes.
10. O provisionamento é feito somente por `scripts/deploy/provision.ps1 -Step <etapa>`, idempotente, com `-DryRun`, e cada etapa é executada após autorização explícita do usuário.
11. Não há IaC, domínio próprio, alertas de disponibilidade nem retorno automático (fora de escopo).

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Federação sem chaves (FR-010); identidades separadas e mínimas (Invariante 6); gate e logs só com códigos (contrato `test_constitution_i_...`); prévia pública sem dados privados; aceite sem dados pessoais no repositório público |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Nenhum SDK ou identificador de fornecedor no app; versão por env genérica; gcloud concentrado em `scripts/deploy/` e nos workflows |
| III. Escopo explícito e decisões rastreáveis | **Condicional** | OK, condicionado a T001 | Mínimo zero em produção contraria ADR-001 §5; prévia por link contraria "acesso restrito" da ADR-002 §2. Ambos decididos pelo usuário na spec e com emenda obrigatória via `sdd-adr` antes de provisionar serviços (T001, gate de T009) |
| IV. Qualidade verificável e evidência honesta | OK | OK | 4 contratos vermelhos travados; smoke e `verify_release.py` remotos; quickstart separa as classes de evidência; primeira publicação registrada à parte (FR-017) |
| V. Integridade, autoria e recuperação | N/A justificado | N/A justificado | Sem dados persistentes; o retorno é só de revisão (sem schema); imagens imutáveis por digest e retidas pela política de retenção |
| Restrições: custo e titularidade | OK | OK | Mínimo zero, máximo 2, retenção de 10 imagens, orçamento 15/75/150; recursos no projeto da instituição; nenhuma contratação sem autorização por etapa |

## Project Structure

Estrutura real, com os arquivos tocados por esta feature (`+` novo, `~` alterado):

```text
NeoNurHome/
├── .github/workflows/
│   ├── ci.yml                         ~ build-arg APP_COMMIT, trava da 002, push e job deploy-preview
│   └── release.yml                    + promote/rollback × production/rehearsal (environment: production)
├── backend/
│   ├── app/
│   │   ├── main.py                    ~ noindex por estágio, /api/public/version, produção via release_gate
│   │   ├── public_site.py             (reusado: publication_issues, validate_files, is_inside)
│   │   └── release_gate.py            + STUB criado no plano → site_digest, production_issues, main
│   └── tests/
│       ├── contracts/test_002_deploy_landing.py   + TRAVADO (4 casos)
│       └── test_public_site.py        ~ fixture approve() grava site-sha256
├── content/
│   ├── belotti.preview.json           (inalterado)
│   └── approvals/README.md            ~ formato do registro de aceite com site-sha256
├── frontend/scripts/check-publication.mjs   ~ espelho do vínculo site-sha256
├── frontend/tests/unit/publication-binding.test.ts   + vetor de paridade
├── scripts/
│   ├── check-contract-tests.cjs       ~ (feito no plano) adaptador pytest
│   ├── smoke-image.py                 ~ noindex e versão na imagem preview
│   └── deploy/
│       ├── provision.ps1              + etapas apis|registry|identities|federation|preview-service|budget
│       ├── registry-cleanup-policy.json  +
│       └── verify_release.py          + verificação remota (stdlib)
├── Dockerfile                         ~ ARG/ENV APP_COMMIT; COPY content/
├── .dockerignore                      (conferir: content/ entra; nada de .env)
├── README.md, CLAUDE.md, .docs/onboarding/ambiente-desenvolvimento.md   ~ seção de deploy
└── .sdd/
    ├── adr/ADR-001…, ADR-002…         ~ emendas (via sdd-adr, T001)
    └── specs/002-deploy-landing/      spec, plan, tasks, research, quickstart, logic/, contracts/, handoff, lock
```

## Complexity Tracking

| Violação ou complexidade | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Extensão do adaptador de contratos para pytest (`runner: "pytest"`) | O comportamento definidor de pronto está no backend Python | Contratos em Vitest exigiriam reimplementar as regras em TS ou testar o Python por subprocesso a partir do Node |
| Vínculo do aceite por hash (`site-sha256`) | Edge case da spec: aceite de outra versão do conteúdo | Só a presença do arquivo (regra atual) não detecta conteúdo alterado após a conferência |
| Duas identidades de deploy e duas de execução | FR-011: a prévia não pode alterar a produção | Uma conta única deixaria um push em `main` capaz de mudar a produção |
| Serviço temporário de ensaio | Provar promoção e retorno sem publicar conteúdo provisório como oficial | Ensaiar na produção exigiria conteúdo aprovado, que ainda não existe |
| Emendas às ADR-001 e ADR-002 | Decisões do usuário na spec divergem do texto aceito | Ignorar a divergência violaria o princípio III |

## Estratégia de Testes

Prioridade: unitário/contrato → integração (TestClient) → imagem local → remoto (prévia e ensaio) → manual (celular, faturamento).

**Contratos travados (4 de 5):** `backend/tests/contracts/test_002_deploy_landing.py`, `runner: pytest`, trava em `.sdd/specs/002-deploy-landing/contract-tests.lock`.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_002_deploy_landing.py --basetemp=.test-tmp/<nome-novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 002-deploy-landing
```

Saída vermelha confirmada no planejamento (05/12/2026):

| Teste | Origem | Falha esperada antes da implementação |
| --- | --- | --- |
| `test_us1_ac3_ac4_fr003_preview_noindex_and_production_indexable` | US1/AC3-4, FR-003 | `assert 'noindex' in ''`: sem `X-Robots-Tag` |
| `test_us1_ac1_fr004_version_exposes_only_valid_identity` | US1/AC1, FR-004 | `assert 404 == 200`: rota de versão ausente |
| `test_fr006_release_gate_requires_approval_bound_to_site_content` | FR-006, edge case "aceite de outra versão" | `NotImplementedError: site_digest (T004)` |
| `test_constitution_i_release_gate_cli_reports_codes_without_private_content` | Constitution I, FR-012 | `'content-not-approved' in 'Traceback…NotImplementedError…'` |

Os 18 testes backend existentes continuaram verdes com o stub. A trava da 001 continua íntegra com o adaptador estendido.

**Fora do contrato:**

- Workflows, gcloud e a interação com o Cloud Run não são verificáveis por teste unitário confiável; vão para `verify_release.py`, para a execução remota e para o [quickstart](quickstart.md).
- O espelho TS do hash ganha um teste unitário com o vetor `201c5be5…d51f`.
- `verify_release.py` ganha um teste local contra a imagem (quickstart §3).

**Comandos-base:**

```powershell
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test; npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<nome-novo>
.\.venv\Scripts\python.exe -m ruff check backend scripts/deploy; .\.venv\Scripts\python.exe -m ruff format --check backend scripts/deploy
node scripts/check-contract-tests.cjs --slug 001-landing-institucional; node scripts/check-contract-tests.cjs --slug 002-deploy-landing
Set-Location frontend; npm.cmd run test:e2e   # regressão da landing
docker build --build-arg APP_COMMIT=<sha> -t neonurhome:002 . ; python scripts/smoke-image.py http://127.0.0.1:18880
```

## Estado Atual

Status: Em Execução. Fases 1 a 4 concluídas; Fase 5 parcial (retenção ativa; orçamento T017 adiado pelo usuário); Fase 6 com tudo pronto exceto T024, que depende da primeira promoção (06/12/2026).

| Área | Estado |
| --- | --- |
| Decisões (ADR) | ADR-007 aceita; R-001 resolvido |
| Aplicação e imagem | Contratos 4/4; 55 pytest, 35 Vitest, 51 E2E; imagem com smoke e gate (regressão de 06/12, HEAD `e04c17a`) |
| Nuvem | APIs, registro, 4 contas (0 chaves), federação (sujeito imutável, condição conferida) e `neonurhome-preview` no ar; produção inexistente (correto) |
| CI e prévia | Publicação automática verificada (cerca de 2,5 min); prévia e domínio servem `e04c17a` (HEAD), conferido após o push |
| Release | Recusa (gate e digest), promoção, retorno (27 s) e repromoção ensaiados; serviço de ensaio apagado |
| Domínio | `casaderepousobelotti.com.br` ativo no Firebase Hosting, encaminhado à prévia (desvio R-015) |
| Orçamento e retenção | Retenção ativa; orçamento pendente (console, usuário; sem acesso ao faturamento, R-003) |
| Docs | README, CLAUDE.md, onboarding, `content/approvals/README.md` e `evidence.md` consolidados |

## Riscos e Decisões

- **R-001:** mínimo zero em produção e prévia por link divergem das ADR-001 e ADR-002. Mitigação: Resolvido em 05/12/2026 pela ADR-007, aceita pelo usuário, com notas inline nas ADR-001 e ADR-002. A reversão é obrigatória com o login.
- **R-002:** Resolvido (convergência de 06/12/2026: provider `ACTIVE` com a condição gravada e 0 chaves de conta de serviço, conferidos em somente leitura). Repositório público. Um provider de federação sem condição aceitaria tokens de qualquer repositório. Condição obrigatória `assertion.repository_owner_id=='22200130' && assertion.repository=='johnosd/NeoNurHome'` e vínculos por sujeito exato.
- **R-003:** a conta gcloud ativa não acessa a conta de faturamento. O orçamento pode exigir o console e outra pessoa. A moeda pode não ser BRL; nesse caso, a decisão volta ao usuário.
- **R-004:** a primeira criação do serviço de produção não aceita `--no-traffic` (research R4). O gate na imagem roda antes; em caso de falha pós-criação, o acesso público é retirado.
- **R-005:** (Resolvido: os fixtures `approve()` em pytest e `publication.test.ts` em Vitest gravam `site-sha256`; o teste TS também prova a recusa sem vínculo.) Mudar o fixture `approve()` dos testes da 001 é necessário pelo novo vínculo. Não é teste travado, mas o ajuste deve ser registrado.
- **R-006:** o espaço do Artifact Registry pode passar da franquia (cerca de 0,5 GB) com 10 imagens de cerca de 200 MB e camadas compartilhadas. Medir após as primeiras publicações e ajustar `keepCount` com o usuário, se necessário.
- **R-007:** o acesso público depende de não haver org policy que exija o Invoker IAM check; hoje não há organização-pai. Se isso mudar, a prévia por link deixa de funcionar. A execução usa `--no-invoker-iam-check` em vez de `allUsers`, que resiste à restrição de domínio, mas não à `run.requireInvokerIam`.
- **R-008 (execução, 05/12):** tornar um serviço público na criação exige `run.services.setIamPolicy`, que só o `roles/run.admin` inclui (Context7, docs do Cloud Run). Decisão: `gh-prod-deployer` recebe `run.admin` no projeto, usável apenas pelo ambiente GitHub `production` (sujeito exato, branch `main`, disparo manual). `gh-preview-deployer` segue com `run.developer` só no serviço da prévia (FR-011). Alternativas rejeitadas: condição IAM por nome de recurso (formato incerto na criação) e casca privada da produção (exigiria token de identidade na verificação e contraria o ADR-007 §3).
- **R-009 (execução, 05/12):** o repositório emite o `sub` OIDC no formato **imutável** (`repo:johnosd@22200130/NeoNurHome@1484821588:…`). Os vínculos com o formato padrão causaram 403 `getAccessToken` no primeiro run (27f9620). Mitigação: Resolvido. Vínculos trocados para o prefixo imutável em `provision.ps1` e os antigos removidos.
- **R-011 (execução, 05/12):** Resolvido (convergência de 06/12/2026: a verificação remota passa pelo `verify_release.py` em `/api/public/version`, ok na prévia e no domínio). No Cloud Run, `/healthz` (caminhos terminados em `z`) é interceptado pelo frontend do Google e devolve 404 HTML. `verify_release.py` passou a sondar a prontidão por `/api/public/version`. `/healthz` continua inalterado no app e no smoke local (Invariante 7 preservada).
- **R-010 (execução, 05/12):** `core.autocrlf` no Windows pode reescrever o arquivo de contrato travado como CRLF num checkout futuro, quebrando o SHA local da trava (o CI em Linux usa LF, igual à trava). Mitigação sugerida: `.gitattributes` com `eol=lf` para `backend/tests/contracts/**` e `frontend/tests/contracts/**`. Não aplicado sem decisão do usuário.
- **R-012 (execução, 05/12):** o Cloud Run grava em `status.imageDigest` e `spec.containers[].image` o manifesto resolvido, diferente do digest publicado (índice). Mitigação: Resolvido. `release.sh` identifica a revisão pelo `APP_IMAGE_DIGEST` que a própria revisão recebe na implantação.
- **R-013 (execução, 05/12):** mover uma tag existente no Artifact Registry (`preview`, `prod`, `previous`) exige `artifactregistry.tags.delete`, ausente em `roles/artifactregistry.writer`; o run do d85540c falhou com 403 nesse passo. Mitigação: Resolvido em 05/12 com autorização do usuário. As duas contas de deploy receberam `roles/artifactregistry.repoAdmin` **só no repositório `neonurhome`**, e o `writer` foi removido. Trade-off aceito: essas contas também podem apagar imagens do repositório. Rerun 47573624435 verde, com a tag `preview` no digest servido.
- **R-014 (execução, 05/12):** domínio próprio `casaderepousobelotti.com.br`, pedido pelo usuário para a **produção**. O mapeamento de domínio do Cloud Run não existe em `southamerica-east1` (e é Preview); o load balancer global custa cerca de US$ 18/mês, acima do necessário. Decisão: Firebase Hosting (site padrão `app-casa-repouso`, sem custo nesta escala) com rewrite `**` → `neonurhome`. O app já manda `no-store` no HTML e na API, e os estáticos vão sem `Cache-Control`, então o CDN não guarda versão antiga após promoção ou retorno. Até a primeira promoção, o domínio mostra apenas o "Site Not Found" do Firebase. Cuidados: o Hosting descarta cookies diferentes de `__session` (relevante para o login futuro); o `app-casa-repouso.web.app` também servirá a produção; o domínio deve entrar nos domínios autorizados do Firebase Auth na feature de login.
- **R-014 (nota de 06/12):** decisão formalizada na [ADR-009](../../adr/ADR-009-dominio-proprio-via-firebase-hosting.md), com nota inline na ADR-001 §4 (T028 da convergência).
- **R-015 (execução, 06/12):** desvio **temporário** da ADR-007 e do R-014, pedido pelo usuário para testar o fluxo completo antes de o conteúdo estar aprovado. O gate de produção recusa o conteúdo atual (`content-not-approved, missing-institution-content, missing-public-media`), e não se escreve aceite fictício. Decisão: o Hosting encaminha `casaderepousobelotti.com.br` à `neonurhome-preview` (`provision.ps1 -Step hosting -HostingService neonurhome-preview`). O domínio mostra a prévia com aviso e `noindex`, e cada push na `main` aparece nele. Reversão obrigatória na primeira promoção: `provision.ps1 -Step hosting` (padrão `neonurhome`). Não divulgar o domínio enquanto durar o desvio.

- **R-016 (execução, 06/12):** entregas posteriores à implementação da 002 mudaram o que o gate e a prévia veem: conteúdo real da 001 (`5fddf84`), 003 com SEO, WhatsApp e medição (`e04c17a`, ADR-008) e o desvio R-015 (`d5a4836`). Efeitos: (a) `production_issues` ganhou `invalid-conversion-content`, `invalid-measurement` e `missing-privacy-notice`, e o CLI imprime `release-gate: warning:` para `measurement-disabled`, `seo-incomplete` e `seo-address-mismatch` ([logic §10](logic/release-flow.md)); (b) o hash do aceite cobre os campos novos, então o `site-sha256` precisa ser recalculado sobre o conteúdo final; (c) os 3 commits foram enviados em 06/12 com autorização, e a prévia e o domínio passaram a servir `e04c17a`. Mitigação: Resolvido. logic §10, quickstart §5.7-8 e evidence.md atualizados; T025, T026 e T027 concluídas. Os contratos da 002 continuam 4/4 e a trava íntegra.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-05 | Fase 1 | ADR-007 aceita (mínimo 0 na fase de landing, prévia por link, primeira criação, perfil versionado); Dockerfile com `APP_COMMIT` e `content/`; smoke da imagem verde | Fase 2: aplicação até os 4 contratos verdes |
| 2026-12-05 | Fase 2 | noindex, versão e gate implementados; contratos 4/4; 26 backend, 18 Vitest e 18 E2E verdes; gate executável na imagem (`PYTHONPATH`); fixtures de aceite da 001 ajustados (R-005) | Fase 3: provisionamento com autorização |
| 2026-12-05 | Fase 3 | Provisionamento autorizado por etapa; federação corrigida para o sujeito imutável (R-009); `/healthz` trocado por `/api/public/version` na verificação remota (R-011); prévia publicada pelo CI em cerca de 2,5 min | SC-007 e US1/AC5 (usuário) |
| 2026-12-05 | Fase 4 | Release ensaiado: recusas pelo gate e pelo digest, promoção sem tráfego até a verificação, retorno em 27 s, repromoção; `release.sh` lê `APP_IMAGE_DIGEST` (R-012); serviço de ensaio apagado | Nenhuma |
| 2026-12-05 | Fase 5 | `repoAdmin` no repositório (R-013) e CI verde com a tag `preview` móvel; retenção ativada (`--no-dry-run`) com 3 imagens e 87,5 MB | Orçamento pelo console (usuário) |
| 2026-12-06 | Fase 6 | T021 e T022: regressão completa verde (55 pytest, 35 Vitest, 51 E2E, travas íntegras, imagem com smoke); segurança e custo reverificados (0 chaves, 14 runs sem segredos); US1/AC5 com indício de partida a frio; E2E regravou evidências da 001/003, restauradas | SC-007, orçamento (T017) e T024 dependem do usuário; push dos 3 commits locais |
| 2026-12-06 | Fase 6 | T025: mudanças da 001 (conteúdo real), 003 (gate com avisos e novos bloqueios, SEO, medição) e R-015 incorporadas a logic §10, quickstart, evidence e R-016 | Nenhuma; T026 e T027 concluídas em seguida (push autorizado, run 47663054460 verde, prévia e domínio em `e04c17a`) |
| 2026-12-06 | Fase 3 e 5 | SC-007 validado pelo usuário no celular (prévia em `e04c17a`); T012 fechada; orçamento (T017) adiado por decisão do usuário | T017 e T024 abertas de propósito; `sdd-converge` |
| 2026-12-06 | Fase 7 (convergência) | T028: ADR-009 aceita e ADR-001 emendada (domínio via Hosting); T029: `release.sh` recusa com `image-unavailable` quando a imagem falta; T030: SC-007 confirmado no celular e no computador | T017 e T024 |

PRÓXIMO: novo `sdd-converge` (T030 fechada: SC-007 validado no celular e no computador). Abertas de propósito: T017 (orçamento, adiado pelo usuário em 06/12, sem prazo) e T024 (reverter o desvio do domínio na primeira promoção). O status Implementada só depois delas ou de decisão explícita do usuário.

## Arquivos Principais

- `scripts/deploy/release.sh` e `.github/workflows/release.yml`: promoção e retorno.
- `.github/workflows/ci.yml`: publicação da prévia.
- `scripts/deploy/provision.ps1`: provisionamento (R-013 aplicado; retenção ativa).
- `.sdd/specs/002-deploy-landing/evidence.md`: evidências por classe.

## Cuidados para Retomada

- A porta 18880 está ocupada pelo contêiner `belotti-001-validation` (prévia da 001). Não remover; usar 18881 para a imagem da 002.
- Vitest no Windows: rodar a partir de `J:\NeoNurHome` com drive **maiúsculo**. Partindo de `j:\`, todas as suítes falham com "failed to find the current suite".
- O Git Bash converte argumentos `/app/...` passados ao `docker`. Usar `MSYS_NO_PATHCONV=1` ou PowerShell ao rodar o gate na imagem.
- Cloud Run: nunca usar `/healthz` como sonda remota (R-011). Para identificar o digest de uma revisão, ler `APP_IMAGE_DIGEST`, não `imageDigest` nem `spec.image` (R-012).
- Consultas IAM do gcloud falham com `USER_PROJECT_DENIED` (projeto de cota local `ccplaytv-511322`): acrescentar `--billing-project=app-casa-repouso`. O E2E local regrava `e2e-results.json` e capturas das features 001 e 003: restaurar com `git restore` antes de commitar.
- O sujeito OIDC deste repositório é imutável (`repo:johnosd@22200130/NeoNurHome@1484821588:…`); conferir com `gh api repos/johnosd/NeoNurHome/actions/oidc/customization/sub` antes de mudar vínculos.

## Resultado Final

Convergida em 06/12/2026, **com exceção expressa do usuário** para o orçamento (ver abaixo). A primeira publicação oficial da produção continua fora desta feature (FR-017).

**O que foi construído**
- Aplicação: `X-Robots-Tag: noindex, nofollow` na prévia, `GET /api/public/version` (commit e digest validados, `no-store`) e o módulo `app.release_gate` como fonte única das regras de produção, com vínculo do aceite por `site-sha256`. Espelho TS em `frontend/scripts/approval-binding.ts` e vetor de paridade nos dois lados. Contratos 4/4 e trava íntegra (4/5).
- Entrega: `ci.yml` publica a imagem testada na prévia por digest e a verifica; `release.yml` e `scripts/deploy/release.sh` fazem promoção e retorno (alvos `production` e `rehearsal`); `scripts/deploy/provision.ps1` provisiona por etapas, idempotente, com `-DryRun`; `verify_release.py` verifica só códigos; retenção de imagens ativa.
- Nuvem: APIs, registro, quatro contas (zero chaves), federação OIDC restrita a repositório e owner, serviço `neonurhome-preview`. A produção `neonurhome` não existe, como previsto.
- Evidências por classe em `evidence.md`: local, imagem local, CI remoto, prévia, ensaio (recusa pelo gate, recusa por digest, promoção, retorno em 27 s), retenção e domínio. SC-007 validado pelo usuário no celular e no computador.

**Desvios em relação ao plano original**
- R-008: `gh-prod-deployer` com `run.admin` no projeto (tornar o serviço público exige `setIamPolicy`); só o ambiente `production` o usa.
- R-009: sujeito OIDC no formato imutável do repositório.
- R-011 e R-012: sonda remota em `/api/public/version` (não `/healthz`) e leitura do digest por `APP_IMAGE_DIGEST`, porque o Cloud Run reescreve o digest.
- R-013: `repoAdmin` no repositório para as duas contas de deploy, para mover tags; trade-off aceito pelo usuário.
- R-014, R-015 e ADR-009: domínio `casaderepousobelotti.com.br` via Firebase Hosting (fora do escopo original), hoje apontando para a prévia como desvio temporário. A reversão (`provision.ps1 -Step hosting`) fica para a primeira promoção.
- R-016: mudanças da 001 (conteúdo real) e da 003 (SEO, WhatsApp, medição) alteraram o gate (`production_warnings` e três códigos de bloqueio). Documentadas em `logic/release-flow.md` §10.
- Convergência: T028 (ADR-009 e emenda da ADR-001), T029 (`release.sh` recusa com `image-unavailable`) e T030 (SC-007 nos dois dispositivos).

**Exceção aceita pelo usuário (06/12/2026)**
- **FR-013, US4/AC1 e SC-006 sem evidência.** O orçamento de R$ 15/75/150 (T017) não foi criado: a conta gcloud do agente não acessa o faturamento (R-003) e o usuário adiou o passo, sem prazo. Sem ele, o controle de custo é o mínimo 0 e máximo 2 instâncias, mais a retenção de imagens. T017 continua aberta como pendência operacional.

**Ressalvas conhecidas, sem tarefa**
- US1/AC2: só provado pela falha de autenticação em `checks` (run 47571997103), não por um commit com teste falhando; a garantia estrutural é `needs: checks`.
- FR-014: a revisão anterior da **prévia** não tem tag de proteção; só as 10 mais recentes a protegem. Não é alvo de retorno.
- R-013: a conta de deploy da prévia pode apagar tags e imagens da produção no registro.
- R-010: `.gitattributes` com `eol=lf` para os contratos travados não foi aplicado (a cópia de trabalho no Windows usa `autocrlf`).

**Em aberto depois desta feature:** T017 (orçamento) e T024 (reverter o domínio na primeira promoção), a primeira publicação oficial com conteúdo aprovado e o `site-sha256` novo, e o login Google, que DEVE restabelecer o mínimo de uma instância e a prévia restrita (ADR-007) e tratar o cookie `__session` do Hosting (ADR-009).
