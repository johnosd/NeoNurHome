# Quickstart: verificação da 002-deploy-landing

Registre cada evidência em `evidence.md` com a classe correspondente: **local**, **imagem local**, **CI remoto**, **prévia**, **ensaio** ou **produção**. Não promova uma classe a outra.

## 1. Pré-requisitos

- Emendas da ADR-001 (mínimo zero na fase de landing) e da ADR-002 (prévia por link não divulgado com noindex) **aceitas pelo usuário** (T001).
- Ferramentas locais: uv 0.11.29, Node da linha 22, gcloud autenticado com permissão de owner em `app-casa-repouso` e `gh` autenticado no repositório.
- Autorização do usuário registrada antes de cada etapa de `scripts/deploy/provision.ps1` que crie recurso cobrável ou conceda permissão.

## 2. Checagens automatizadas locais

```powershell
New-Item -ItemType Directory -Path .test-tmp -Force | Out-Null
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_002_deploy_landing.py --basetemp=.test-tmp/qs002-contract   # 4/4
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 002-deploy-landing
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/qs002-all
.\.venv\Scripts\python.exe -m ruff check backend scripts/deploy
.\.venv\Scripts\python.exe -m ruff format --check backend scripts/deploy
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test; npm.cmd --prefix frontend run build
```

## 3. Imagem local

```powershell
docker build --build-arg APP_COMMIT=$(git rev-parse HEAD) -t neonurhome:002 .
docker run --rm -d --name n002 -p 127.0.0.1:18880:8080 -e APP_IMAGE_DIGEST=sha256:$('a'*64) neonurhome:002
python scripts/smoke-image.py http://127.0.0.1:18880
python scripts/deploy/verify_release.py http://127.0.0.1:18880 --digest sha256:$('a'*64) --stage preview
docker run --rm neonurhome:002 python -m app.release_gate --config /app/content/belotti.production.json --static /app/frontend/dist   # esperado: blocked, exit 1
# Com o conteúdo real e a 003: --config /app/content/belotti.preview.json → "blocked: content-not-approved"; belotti.production.example.json → 6 códigos (logic §10)
docker rm -f n002
```

Conferir a porta 18880 antes de usar (a 8080 do host já estava ocupada).

## 4. Provisionamento (cada etapa com autorização; primeiro `-DryRun`)

```powershell
.\scripts\deploy\provision.ps1 -Step apis -DryRun
.\scripts\deploy\provision.ps1 -Step apis            # depois registry, identities, federation, preview-service, budget
```

Reexecutar cada etapa precisa terminar sem criar duplicatas (FR-015). `budget` pode exigir o console do faturamento (research R7).

## 5. Prévia (CI remoto e prévia)

1. Fazer push de um commit verificado em `main`. Medir o tempo do push até a prévia servir o digest (SC-001 ≤ 15 min).
2. `python scripts/deploy/verify_release.py <URL da prévia> --digest <digest do run> --stage preview`.
3. `curl -sI <URL>/` mostra `x-robots-tag: noindex, nofollow`.
4. Um commit com teste falhando não altera o digest da prévia (US1/AC2).
5. Abrir a URL em um celular fora da rede do desenvolvedor e em um computador: aviso de prévia visível, sem login (SC-007). Uma visita após inatividade carrega sem erro (US1/AC5).
6. Os logs do run não contêm tokens, conteúdo de `content/approvals` nem e-mails (SC-005).
7. Depois do push dos commits da 001 (conteúdo real) e da 003: `/api/public/version` mostra o HEAD; `/robots.txt` traz `Disallow: /`; `/sitemap.xml` responde 404; `/privacidade` responde 200 com `X-Robots-Tag: noindex`; `/api/public/site` traz `measurement: null`; a landing abre com o CTA "Conversar pelo WhatsApp" e o aviso de cookies, sem carregar nada do Google antes do aceite.
8. O domínio `casaderepousobelotti.com.br` (R-015) mostra a mesma versão da prévia: `verify_release.py https://casaderepousobelotti.com.br --digest <digest> --stage preview`.

## 6. Recusa do gate em produção (ensaio)

`gh workflow run release.yml -f action=promote -f target=production` sem perfil de produção válido → falha no passo do gate e `gcloud run services describe neonurhome` continua inexistente ou inalterado (SC-002).

## 7. Promoção e retorno (ensaio em `rehearsal`)

1. Ter dois digests distintos já servidos na prévia (A, o anterior, e B, o atual).
2. `release.yml` com `promote`, `rehearsal` e digest A, depois com digest B: verificar que a segunda revisão ficou sem tráfego até a verificação e que `/api/public/version` mostra B (SC-003).
3. `release.yml` com `rollback` e `rehearsal`: `/api/public/version` volta para A em até 5 min (SC-004).
4. Conferir que as imagens A e B continuam no registro (US3/AC2) e apagar o serviço `neonurhome-rehearsal`.

## 8. Custo e retenção

- O orçamento aparece no Faturamento com 150, filtro do projeto e limiares de 10%, 50% e 100% (US4/AC1).
- `gcloud artifacts repositories set-cleanup-policies neonurhome --location=southamerica-east1 --project=app-casa-repouso --policy=scripts/deploy/registry-cleanup-policy.json --no-dry-run` (ativa desde a T018) sem remoção de imagens com as tags `preview`, `prod*` ou `previous*` (US4/AC2).
- Após o primeiro mês: conferir no faturamento que o gasto atribuível à landing ficou abaixo de R$ 15 (SC-006, evidência posterior).

## 9. Checklist pré-aceite (constitution, "Verificações antes da publicação")

Sem segredos públicos; identidades com permissões mínimas, com as policies anexadas como evidência; região `southamerica-east1`; custo dentro do teto; ausência de dados persistentes (V não aplicável, justificado); conteúdo real e aceite **somente** na primeira publicação oficial, registrada à parte (FR-017).
