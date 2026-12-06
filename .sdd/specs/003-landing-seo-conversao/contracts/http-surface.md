# Superfície HTTP — 003-landing-seo-conversao

Rotas existentes inalteradas: `/healthz` (exatamente `{"status":"ok"}`), `/api/public/site`, `/api/public/version`, mounts `/assets`, `/brand`, `/media`, `/fonts`, 404 JSON `{"error":"not-found"}`.

| Rota | Prévia | Produção |
| --- | --- | --- |
| `GET /` | HTML com `<title>` "<seo.title ou nome> — Prévia de validação", **sem canônico, sem OG de produção, sem JSON-LD**, shell de conteúdo presente | HTML com título/descrição de `seo` (ou nome/`summary` quando `seo` nulo), canônico `<siteUrl>/`, OG (`og:type=website`, `og:locale=pt_BR`, `og:title`, `og:description`, `og:image` absoluta, `og:url`), `<link rel="icon">`, JSON-LD `LocalBusiness` (quando `seo.localBusiness`), shell de conteúdo |
| `GET /privacidade` | 404 se `privacy` nulo; senão HTML com o título "Privacidade — <nome>" e o shell do aviso | idem, com canônico `<siteUrl>/privacidade` |
| `GET /robots.txt` | `text/plain`: `User-agent: *` + `Disallow: /` | `User-agent: *` + `Allow: /` + `Sitemap: <siteUrl>/sitemap.xml` (sem a linha `Sitemap` quando `seo` nulo) |
| `GET /sitemap.xml` | 404 | `application/xml` com `<siteUrl>/` e, quando `privacy` presente, `<siteUrl>/privacidade`. 404 quando `seo` nulo |
| `GET /favicon.ico` | 404 (o favicon é declarado por `<link rel="icon" href="/brand/…">`) | idem |

Cabeçalhos:

- Todas as respostas: os atuais (`nosniff`, `Referrer-Policy`, CSP). Na prévia, `X-Robots-Tag: noindex, nofollow` em **todas**, inclusive 404, `robots.txt` e `/privacidade` (FR-023; o contrato da 002 já cobre `/` e uma rota inexistente).
- HTML, `robots.txt` e `sitemap.xml`: `Cache-Control: no-store`, como `/` hoje. O Firebase Hosting fica na frente; evita servir a versão antiga após a promoção.
- CSP: a política atual **inalterada** na prévia e em produção sem `measurement`. Em produção com `measurement`, soma às diretivas atuais exatamente os domínios de [research R3](../research.md#r3-domínios-da-csp-para-ga4--conversão-do-google-ads). `default-src 'self'`, `base-uri 'none'`, `frame-ancestors 'none'` e `form-action 'none'` continuam iguais. Nenhum `'unsafe-inline'` e nenhum `'unsafe-eval'`.

Marcadores no `frontend/index.html` (substituídos uma vez no `lifespan`; ausentes = nada a injetar, como no `index.html` sintético do contrato da 002):

- `<!--app-head-->` antes de `</head>`: canônico, OG, ícone e JSON-LD.
- `<div id="root"><!--app-shell--></div>`: o shell. Sem conteúdo, o servidor usa o texto atual "Carregando a apresentação da instituição…".
- `__SITE_TITLE__` e `__SITE_DESCRIPTION__` continuam com a mesma semântica de escape.

Todo texto vindo do conteúdo é escapado com `html.escape(..., quote=True)`. No JSON-LD, `<`, `>` e `&` viram `<`, `>` e `&`.
