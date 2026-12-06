# Quickstart — 003-landing-seo-conversao

Comandos em PowerShell, a partir de `J:\NeoNurHome` (drive em **maiúscula**, por causa do Vitest).

## 1. Checagens automatizadas (local)

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test                                   # inclui contratos 001 e 003
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 002-deploy-landing
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 003-landing-seo-conversao
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<nome-novo>
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run publication:check
```

E2E (a partir de `frontend/`, depois do build):

```powershell
npm.cmd run test:e2e                                              # prévia (porta 8765); grava em 001/e2e-results.json
npm.cmd run test:e2e:production                                   # produção sintética (porta 8766); grava em 003/e2e-results.json
```

## 2. Cenário ponta a ponta local — prévia

1. Build, depois `$env:APP_STAGE='preview'` e uvicorn na porta 8000 (CLAUDE.md).
2. `curl.exe -s http://127.0.0.1:8000/ | Select-String 'Casa de Repouso Belotti|Encontre a casa'`: o conteúdo aparece **sem JS**.
3. `curl.exe -si http://127.0.0.1:8000/robots.txt`: `Disallow: /` e `X-Robots-Tag: noindex, nofollow`.
4. `curl.exe -si http://127.0.0.1:8000/sitemap.xml`: 404 com noindex.
5. No navegador, em 390, 768 e 1440 px: CTA no topo, "WhatsApp" no cabeçalho, botão flutuante sem cobrir o rodapé, telefone clicável e "Acesso da equipe" só no rodapé. **Não** aparece aviso de cookies.

## 3. Cenário ponta a ponta local — produção sintética

O `test:e2e:production` gera, em `.test-tmp/e2e-production/`, um `site.json` sintético com `measurement` fictício e um `approval.md` com o `site-sha256` correto, e sobe o app com `APP_STAGE=production`. Manualmente:

1. Rode o setup do E2E para gerar a config e suba o uvicorn com `PUBLIC_SITE_CONFIG` apontando para ela e `APP_STAGE=production`.
2. DevTools → Network com filtro `google`: **nenhuma** requisição antes de escolher. "Recusar" → nenhuma; recarregue → sem aviso, nenhuma.
3. Rodapé → "Preferências de cookies" → "Aceitar": carrega `gtag/js?id=G-…`. Clique no WhatsApp: `dataLayer` recebe `whatsapp_click` e `conversion`. A requisição real falha offline/ID fictício, o que é esperado. O WhatsApp abre normalmente.
4. Console: **nenhuma** violação de CSP com a tag carregada (sinal da R-002).
5. `curl.exe -s http://127.0.0.1:<porta>/`: canônico, `og:*`, JSON-LD presentes. `/robots.txt` com `Sitemap:`; `/sitemap.xml` com `/` e `/privacidade`.

## 4. Imagem

```powershell
docker build --build-arg APP_COMMIT=$(git rev-parse HEAD) -t neonurhome:local .
docker run --rm -p 127.0.0.1:18881:8080 neonurhome:local
python scripts/smoke-image.py http://127.0.0.1:18881
docker run --rm neonurhome:local python -m app.release_gate --config /app/content/<perfil-produção>.json --static /app/frontend/dist
```

O gate deve imprimir `release-gate: warning: measurement-disabled` (sem IDs) e `release-gate: ok`, ou os bloqueios esperados.

## 5. Pós-publicação em produção (manual; depende de aceite, IDs reais e da promoção da 002)

Evidência **separada** da conclusão técnica (constitution, Definição de pronto):

- [ ] Ferramenta de teste de resultados avançados do Google em `https://casaderepousobelotti.com.br/`: `LocalBusiness` sem erros (SC-007).
- [ ] Lighthouse SEO ≥ 95, com a instância já iniciada (SC-007).
- [ ] GA4 Tempo real / Google Ads diagnóstico de tag: um clique no WhatsApp após o aceite aparece como `whatsapp_click` e conversão (SC-004).
- [ ] Console sem violação de CSP; ajustar `MEASUREMENT_CSP` se o Google exigir domínio novo (R-002).
- [ ] Search Console: propriedade do domínio, envio do `sitemap.xml`, acompanhamento de "casa de repouso Contagem".
- [ ] Prévia do link colado no WhatsApp com título, descrição e imagem (US3/AC6).

## Verificações antes da publicação (constitution)

- Conteúdo real aprovado: `tagline`, `whatsappMessage`, `seo.*`, `privacy.*` dentro de `site` (o hash do aceite muda; é preciso novo aceite).
- Configuração sem segredos: os IDs GA4/Ads são públicos por natureza, mas **não** usar IDs reais em testes ou fixtures.
- Custo: GA4/Ads tag sem custo de infraestrutura. Nenhum recurso de nuvem novo.
- Observabilidade: violações de CSP visíveis no console. `report-to` fica fora de escopo (R-002).
