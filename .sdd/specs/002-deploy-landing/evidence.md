# Evidências: 002-deploy-landing

As classes são **local**, **imagem local**, **CI remoto**, **prévia**, **ensaio** e **produção**. Uma classe não comprova outra. A produção oficial **não foi publicada** nesta feature (FR-017).

## Local e imagem local (05/12/2026)

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Contratos 002 | `pytest backend/tests/contracts/test_002_deploy_landing.py` | 4/4 verdes; trava íntegra (4/5) |
| Trava 001 | `check-contract-tests.ps1 -Slug 001-landing-institucional` | íntegra (3/5) com o adaptador estendido |
| Backend | `pytest backend/tests` | 26 passed |
| Frontend | `npm.cmd test`, typecheck, lint e build | 18/18; limpos; build OK |
| E2E | `npm.cmd run test:e2e` | 18 passed (390/768/1440 px) |
| Ruff | `ruff check` e `format --check backend scripts/deploy` | limpos |
| Smoke da imagem | `smoke-image.py http://127.0.0.1:18881` | passou (noindex e forma da versão) |
| Verificação local | `verify_release.py … --stage preview` | `ok`; digest e estágio errados → `blocked: digest-mismatch, stage-mismatch, indexing-mismatch` |
| Gate na imagem | `docker run … python -m app.release_gate` | perfil de produção ausente → `blocked: invalid-configuration`; exemplo → `blocked: content-not-approved, missing-institution-content, invalid-contact, missing-public-media` |

## Provisionamento (05/12/2026, autorizado pelo usuário por etapa)

- `provision.ps1` executado nas etapas `apis`, `registry`, `identities`, `federation` e `preview-service`. A reexecução de cada etapa respondeu "já existe", sem duplicatas (FR-015).
- Contas: `run-preview`, `run-prod` (sem papéis), `gh-preview-deployer` e `gh-prod-deployer`. `keys list --managed-by=user` → 0 chaves nas duas contas de deploy (FR-010, SC-005).
- Provider OIDC `neonurhome-repo`: condição gravada `assertion.repository_owner_id=='22200130' && assertion.repository=='johnosd/NeoNurHome'`, `ACTIVE`.
- Vínculos `workloadIdentityUser` com o sujeito imutável (`…@1484821588:ref:refs/heads/main` para a prévia e `…:environment:production` para a produção), conforme R-009.
- Registro `neonurhome` (Docker) com a política de retenção em **dry-run** (`cleanupPolicyDryRun=True`).
- Serviço `neonurhome-preview`: mínimo 0, máximo 2, 512Mi, `--no-invoker-iam-check`, conta `run-preview`.
- GitHub: variáveis `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER` (não secretas) e ambiente `production` restrito à branch `main`.

## CI remoto e prévia

| Run | Commit | Resultado | Leitura |
| --- | --- | --- | --- |
| 47571997103 | 27f9620 | `checks` falhou no push da imagem (403 `getAccessToken`); `deploy-preview` **skipped** | Federação com sujeito no formato errado (R-009). A falha em `checks` impediu qualquer publicação (US1/AC2, falha de autenticação e não de teste) |
| 47572266296 | 86c47c3 | `checks` ok (incluindo push); `deploy-preview` publicou e falhou na verificação (`unhealthy`) | `/healthz` é reservado pelo Cloud Run (R-011). A prévia passou a servir a imagem, confirmada manualmente: versão `86c47c3`, `preview: true`, `x-robots-tag: noindex, nofollow` |
| 47572713230 | aeba363 | `checks` e `deploy-preview` **success** | SC-001: push 21:42:29Z → prévia verificada 21:44:53Z (cerca de 2,5 min ≤ 15). `verify_release --stage preview` ok; tag `preview` aplicada |
| d85540c (CI) | d85540c | `checks` ok; `deploy-preview` publicou e verificou, mas falhou ao **mover** a tag `preview` (403 `tags.delete`) | R-013: após a autorização, `repoAdmin` só no repositório `neonurhome` (writer removido); rerun 47573624435 **success**, tag `preview` no digest servido `749026c6…` |

Logs dos runs 47572713230 e 47572266296 (3.325 linhas) varridos por `ya29.`, JWT, chave privada, `gmail.com`, `site-sha256` e `approval.md`: 0 ocorrências (SC-005).

## Ensaio (05/12/2026)

| Run | Ação | Resultado |
| --- | --- | --- |
| 47573019944 | promote → production (padrão) | `release-gate: blocked: invalid-configuration` → `release: blocked: production-gate`; `neonurhome` inexistente (SC-002) |
| 47573114742 | promote → production, digest A | `release: blocked: not-validated-in-preview` |
| 47573274144 | promote → rehearsal, A | serviço criado servindo A, `verify-release: ok` |
| 47573352158 | promote → rehearsal, B | sem tráfego, `candidate` verificado, troca; antiga com a tag `previous` (SC-003: a versão exposta é igual ao digest promovido) |
| 47573630020 | rollback → rehearsal | 27 s no script, 49 s do disparo ao fim; versão volta a A (SC-004) |
| 47573751150 | promote → rehearsal, B (script corrigido, R-012) | log correto A → B |

Imagens A e B presentes no registro após o retorno (US3/AC2). Serviço `neonurhome-rehearsal` apagado. Registro com 87,5 MB para 3 imagens (R-006 sem risco no curto prazo).

## Retenção (T018, 05/12/2026)

- Política (`keep` das tags `preview`, `prod` e `previous`; `keep` das 10 mais recentes; `delete` após 1 dia) ativada com `--no-dry-run` depois que a tag `preview` passou a ser movida pelo CI (US4/AC2). `cleanupPolicyDryRun` falso.
- No momento da ativação: 3 imagens, 87,5 MB, todas preservadas (abaixo de 10). R-006 sem risco no curto prazo.

## Domínio (06/12/2026)

- `casaderepousobelotti.com.br` e `www` no Firebase Hosting: `HOST_ACTIVE`, `OWNERSHIP_ACTIVE`, `CERT_ACTIVE`. DNS nos servidores do modo avançado do registro.br, com `v=spf1 -all` mantido.
- `https://www…` e `http://…` → 301 para `https://casaderepousobelotti.com.br/`.
- R-015 (temporário): Hosting → `neonurhome-preview`. Pelo domínio: `/` 200 com `X-Robots-Tag: noindex, nofollow`, CSP e `no-store`; título "Prévia de validação"; `/api/public/version` com o commit `cd851f7`; assets e mídia 200; `verify_release.py --stage preview https://casaderepousobelotti.com.br` → `ok (preview)`.
- A produção oficial continua **não publicada** (FR-017).

## Regressão final: local e imagem local (06/12/2026, HEAD `e04c17a`)

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Typecheck e lint | `npm.cmd --prefix frontend run typecheck` / `lint` | limpos |
| Vitest (unit + contratos) | `npm.cmd --prefix frontend test` (de `J:\NeoNurHome`) | 35/35, 9 arquivos |
| Backend | `pytest backend/tests` | 55 passed |
| Ruff | `ruff check` e `format --check backend scripts/deploy` | limpos |
| Travas | `node scripts/check-contract-tests.cjs --slug 001-…` / `002-…` | íntegras (3/5 e 4/5) |
| Build | `npm.cmd --prefix frontend run build` | OK |
| E2E | `npm.cmd run test:e2e` (390/768/1440 px) | 51 passed |
| Imagem local | `docker build --build-arg APP_COMMIT=<sha> -t neonurhome:002 .` e `smoke-image.py http://127.0.0.1:18881` | smoke passou; `/api/public/version` com `e04c17a` |
| Verificação local | `verify_release.py --stage preview` com digest errado | `blocked: digest-mismatch` (exit 1) |
| Gate na imagem | `python -m app.release_gate --config /app/content/<perfil> --static /app/frontend/dist` | `belotti.preview.json` → `blocked: content-not-approved`; exemplo de produção → `blocked: content-not-approved, missing-institution-content, invalid-contact, missing-public-media, invalid-measurement, missing-privacy-notice` |

O E2E regravou as evidências das features 001 e 003 (`e2e-results.json` e capturas); foram restauradas com `git restore` e não fazem parte desta evidência.

## Prévia (06/12/2026)

- `https://neonurhome-preview-hubke2heua-rj.a.run.app/`: 200, `x-robots-tag: noindex, nofollow`, `cache-control: no-store`.
- `/api/public/version`: commit `cd851f7…`, imagem `sha256:57500f53…`. Nesse momento o HEAD local (`e04c17a`) tinha 3 commits ainda **sem push**, e a prévia não refletia a 001 nem a 003; resolvido logo depois (seção "Prévia após o push").
- US1/AC5 (visita após inatividade): primeira requisição 3,04 s (provável partida a frio, sem instância mínima) contra 0,20 s na seguinte; a página abriu sem erro. Não há como provar pelo cliente que a instância estava zerada, então é indício, não prova.

## Segurança e custo (06/12/2026, somente leitura)

- `keys list --managed-by=user` → 0 chaves em `gh-preview-deployer`, `gh-prod-deployer`, `run-preview` e `run-prod` (FR-010, SC-005). Contas `run-*` sem papéis no projeto.
- Provider OIDC `neonurhome-repo`: `ACTIVE`, condição `assertion.repository_owner_id=='22200130' && assertion.repository=='johnosd/NeoNurHome'`.
- Serviços: só `neonurhome-preview` existe (mínimo padrão 0, máximo 2); `neonurhome` e `neonurhome-rehearsal` inexistentes.
- Logs: 14 runs do GitHub Actions (12.795 linhas) varridos por `ya29.`, JWT, chave privada, `gmail.com`, `site-sha256`, `approval.md` e `private_key` → 0 ocorrências.
- Observação operacional: os comandos IAM do gcloud falham com `USER_PROJECT_DENIED` (projeto de cota local `ccplaytv-511322`); passar `--billing-project=app-casa-repouso`.

## Mudanças já feitas fora da 002 que afetam esta entrega (06/12/2026)

| Commit (local, sem push) | O que mudou | Efeito na 002 |
| --- | --- | --- |
| `d5a4836` | Hosting aponta para a prévia (R-015) | Domínio mostra a prévia com `noindex`; reversão na primeira promoção (T024) |
| `5fddf84` (001) | Conteúdo e mídias reais da Belotti em `content/belotti.preview.json` | Hash do aceite muda; contratos 002 seguem 4/4 (workspace do contrato substitui os campos) |
| `e04c17a` (003) | SEO técnico, CTAs de WhatsApp, `/privacidade`, `/robots.txt`, `/sitemap.xml`, medição com consentimento (ADR-008), CSP por estágio | `release_gate.py` ganhou `production_warnings` e três códigos de bloqueio (logic §10); fixtures e testes ajustados |

- Gate e contratos depois dessas mudanças: pytest 55 passed (inclui os 4 contratos da 002 e `test_release_gate.py`), trava 002 íntegra (4/5), gate na imagem com os resultados da seção "Regressão final".
- A 003 foi aceita pelo usuário como **preparada e não ativada** (`measurement: null`, sem IDs de GA4/Ads, sem Search Console). Perfil `belotti.production.json`, registro de aceite com `site-sha256` novo, IDs reais e validação no Google real ficam para a primeira publicação oficial (fora da 002, FR-017).
- Documentação já atualizada pela 003: `CLAUDE.md`, `README.md` e `content/approvals/README.md` (campos novos entram no hash).

## Prévia após o push dos commits 001/003 (06/12/2026)

- Push `cd851f7..e04c17a` autorizado pelo usuário, depois de ele ver a versão local. Run 47663054460 (`Validate application`): `checks` (backend, navegador, smoke da imagem, push da imagem) e `deploy-preview` (31 s: deploy por digest, `Verify preview`, tag `preview`) verdes.
- Nuvem (`neonurhome-preview-…run.app`) e domínio (`casaderepousobelotti.com.br`), ambos com o mesmo resultado:
  - `/api/public/version` → commit `e04c17a…`, igual ao HEAD;
  - `/` 200 com `x-robots-tag: noindex, nofollow`; `/privacidade` 200, também com `noindex`;
  - `/robots.txt` → `User-agent: * Disallow: /`; `/sitemap.xml` → 404;
  - `/api/public/site` com `measurement` nulo e `preview: true`;
  - `verify_release.py --stage preview` → `ok (preview)` pelos dois endereços.
- CTA de WhatsApp: o texto "Conversar pelo WhatsApp" está no bundle servido e o conteúdo público traz `whatsappDigits` e `whatsappMessage`. A renderização visual no navegador do usuário continua pendente (SC-007); o CTA só foi exercitado pelo E2E local.

## Pendências de evidência

- SC-007: **validado pelo usuário no celular e no computador em 06/12/2026**, depois do push (a prévia já servia `e04c17a`). É declaração do usuário, sem captura.
- US1/AC2 com falha de teste: só há o caso de falha de autenticação em `checks` (run 47571997103, `deploy-preview` skipped). Um commit com teste falhando em `main` não foi provocado de propósito; a garantia estrutural é `needs: checks`.
- US4/T017: **adiado por decisão do usuário em 06/12/2026**. O orçamento (R$ 15/75/150) depende do console de faturamento e esta conta não o acessa (R-003). Sem o orçamento, US4/AC1 e SC-006 não têm evidência; só a retenção (US4/AC2) está comprovada. Enquanto isso, o controle de custo é o mínimo 0 e máximo 2 instâncias.
- T024: com a primeira promoção, `provision.ps1 -Step hosting` (padrão `neonurhome`) reverte o desvio R-015.
- (Resolvida em 06/12) Push dos 3 commits: prévia e domínio servem `e04c17a`.
