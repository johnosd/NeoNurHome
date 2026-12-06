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

## Pendências de evidência

- SC-007: abrir a prévia no celular e no computador (ação do usuário).
- US1/AC5: visita após inatividade (sem instância ativa).
- US4: orçamento pelo console (ação do usuário) e conferência do SC-006 após o primeiro mês.
