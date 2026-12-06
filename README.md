# Casa de Repouso Belotti · NeoNurHome

Landing institucional em React/TypeScript/Vite, com configuração pública servida por FastAPI. Frontend compilado e API compartilham uma imagem; o runtime não usa Node. Não há banco, login ou storage remoto nesta feature.

A versão local é uma **prévia de validação**: textos, fotos, vídeo e contatos reais aguardam conferência. Publicação e aceite ainda não ocorreram. “Acesso da equipe” mostra um aviso de preparação.

Conteúdo atualizado em 06/12/2026: textos curtos baseados no material da Belotti, três fotos dos ambientes e responsáveis identificados (Douglas Alexandre e Daiane Belotti). A foto coletiva foi dispensada pelo cliente; falta a foto de Daiane. A prévia local desta revisão está em `http://127.0.0.1:18881` enquanto o contêiner `belotti-001-content-20261206` estiver ativo. Conferência institucional e publicação continuam separadas.

## Executar localmente

Pré-requisitos: Node 22.12+ na linha 22 (ver `frontend/package.json`), Python 3.14 e uv 0.11.29. Docker somente para testar a imagem.

Na raiz, PowerShell:

```powershell
npm.cmd --prefix frontend ci
uv venv --python 3.14 .venv
uv pip sync --require-hashes --python .venv/Scripts/python.exe backend/requirements-dev.lock
npm.cmd --prefix frontend run build
$env:APP_STAGE='preview'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Abrir `http://127.0.0.1:8000`. Para hot reload, usar `--reload` no backend e `npm.cmd --prefix frontend run dev` em outro terminal; abrir `http://127.0.0.1:5173`. O proxy `/api` usa a porta 8000. Em Linux, usar `npm` e `.venv/bin/python`.

Para carregar o `.env` local, use `uv run --env-file .env .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000`. O arquivo não é carregado automaticamente pelo comando Python acima. Consulte o [guia de ambiente e credenciais](.docs/onboarding/ambiente-desenvolvimento.md) e o [modelo sem segredos](.env.example). A landing funciona sem Firebase, banco ou R2; os campos dessas integrações ficam reservados às próximas features.

## Verificações

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional
New-Item -ItemType Directory -Path .test-tmp -Force | Out-Null
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/readme-run
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run build
Set-Location frontend
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Use nome novo em `--basetemp` em execuções repetidas no Windows. Não editar contratos/fixtures travados. E2E usa Chromium local em 390/768/1440 px, inclusive zoom de texto de 200%, teclado e vídeo sintético. A navegação de teste para WhatsApp é interceptada; isso não comprova titularidade ou envio real.

## SEO e conversão (feature 003)

- **Preparado, não ativado.** O conteúdo tem `measurement: null`, sem IDs de GA4/Google Ads, e o domínio continua na prévia (`noindex`).
- **CTAs:** botão de WhatsApp no cabeçalho, no topo e flutuante (mensagem pronta em `contact.whatsappMessage`); telefone clicável. O botão "Conversar pelo WhatsApp" da seção de contato e o H1 seguem os contratos da 001.
- **Medição ([ADR-008](.sdd/adr/ADR-008-medicao-conversao-consentimento-landing.md)):** só em produção com `site.measurement` e só após o "Aceitar" do visitante; um clique no WhatsApp gera um `whatsapp_click` (GA4) e uma conversão (Ads). A CSP só ganha domínios do Google nesse caso (`backend/app/csp.py`). A página `/privacidade` exige texto aprovado pela casa.
- **SEO no servidor:** `backend/app/seo.py` injeta no HTML o conteúdo principal, canônico, Open Graph, favicon e JSON-LD `LocalBusiness` (só produção). `robots.txt` e `sitemap.xml` são servidos pelo app; a prévia bloqueia tudo.
- **Verificação:** `cd frontend; npm.cmd run test:e2e:production` roda a produção **sintética** (porta 8766, IDs fictícios). Validação no Google real (Rich Results, Search Console, GA4) é pós-publicação: [quickstart](.sdd/specs/003-landing-seo-conversao/quickstart.md).
## Imagem única

```powershell
docker build -t neonurhome:001-landing .
docker run --rm -p 127.0.0.1:18880:8080 -e APP_STAGE=preview neonurhome:001-landing
```

Em outro terminal: `python scripts/smoke-image.py http://127.0.0.1:18880`. A imagem usa UID 10001, respeita `PORT` e instala apenas dependências de runtime com `uv pip sync --require-hashes`. O binário uv é montado somente durante o build. Imagens base e uv são fixados por digest. Não há deploy automático ou recursos de nuvem provisionados.

## Deploy no Cloud Run (feature 002)

- **Prévia:** cada push em `main` que passa no CI publica **a mesma imagem testada** no serviço `neonurhome-preview` (projeto `app-casa-repouso`, São Paulo), identificada por digest, e a verifica com `scripts/deploy/verify_release.py`. O link não é divulgado, não exige login e responde com `X-Robots-Tag: noindex` ([ADR-007](.sdd/adr/ADR-007-publicacao-landing-previa-por-link.md)). A versão servida aparece em `/api/public/version`.
- **Produção:** o workflow manual **Release** (`action=promote`, `target=production`) promove o digest servido pela prévia. Ele roda o gate dentro da imagem (`python -m app.release_gate`), implanta sem tráfego, verifica e só então troca o tráfego. Sem perfil de produção com aceite vinculado (`site-sha256`), a promoção é recusada antes de qualquer implantação. `action=rollback` volta à revisão anterior. `target=rehearsal` ensaia em um serviço temporário.
- **Provisionamento:** `scripts/deploy/provision.ps1 -Step <apis|registry|identities|federation|preview-service|budget> [-DryRun]`, idempotente, com projeto e região explícitos. Cada etapa só roda com autorização. O GitHub autentica por federação de identidade, sem chaves.
- **Domínio:** `casaderepousobelotti.com.br` (o www redireciona) entra pelo Firebase Hosting, que encaminha tudo ao serviço de produção `neonurhome`; o mapeamento direto do Cloud Run não existe em São Paulo. `provision.ps1 -Step domain` mostra os registros DNS e o estado do certificado. `-Step hosting` aponta o domínio para a produção depois da primeira promoção. **Hoje, temporariamente, o domínio mostra a prévia** (`-HostingService neonurhome-preview`, R-015), com aviso e noindex.
- **Limites:** no Cloud Run, `/healthz` é reservado pelo frontend do Google; a verificação remota usa `/api/public/version`. Mínimo zero de instâncias na fase de landing (a primeira visita após inatividade pode demorar alguns segundos). A produção oficial ainda **não** foi publicada. Detalhes em [.sdd/specs/002-deploy-landing](.sdd/specs/002-deploy-landing/quickstart.md).

## Configuração e publicação

`APP_STAGE` aceita `preview` (padrão) ou `production`. `PUBLIC_SITE_CONFIG` seleciona o JSON; `STATIC_DIR` seleciona o build. A API expõe somente campos públicos em `/api/public/site`; arquivos internos e aprovação ficam fora dos mounts públicos. O conteúdo é lido uma vez no startup; alterações exigem reinício/nova versão candidata.

Produção incompleta recusa o startup. O perfil de exemplo é reprovado por padrão. Siga [a conferência de conteúdo](content/approvals/README.md) e execute `npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.json` somente após preparar os materiais reais. Aprovação automática de estrutura não comprova aceite humano. Operação remota depende de contas do cliente, orçamento e autorização separados.

## Referências

- [Feature, plano e tarefas](.sdd/specs/001-landing-institucional/spec.md), [quickstart](.sdd/specs/001-landing-institucional/quickstart.md) e [evidências](.sdd/specs/001-landing-institucional/evidence.md).
- [ADRs](.sdd/adr/), [arquitetura](.docs/arquitetura/arquitetura-referencia.md), [design system](.docs/design-system/design-system-belotti-responsivo.html) e [guia do repositório](AGENTS.md).
- `scripts/prepare-brand-assets.py` reproduz fontes/logos otimizados a partir do kit local; veja `assets-provenance.json` na pasta da feature e licenças em `frontend/public/fonts/OFL.txt`.
