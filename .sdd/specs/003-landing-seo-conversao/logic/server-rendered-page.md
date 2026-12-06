# Lógica — head e shell renderizados no servidor (`backend/app/seo.py`)

Módulo novo, **puro** (só recebe `PublicSite`, estágio e caminho; devolve `str`), testável sem `TestClient`. `main.py` chama as funções no `lifespan` e guarda os resultados em `app.state`.

```python
def page_title(site, page: Literal["home", "privacy"]) -> str
def head_html(site, stage, page) -> str        # canônico, OG, ícone, JSON-LD (vazio na prévia, exceto o ícone)
def shell_html(site, page) -> str              # conteúdo semântico para #root
def local_business(site) -> dict | None        # JSON-LD, None se seo/localBusiness nulos
def robots_txt(site, stage) -> str
def sitemap_xml(site) -> str | None            # None → 404
def render_index(template, site, stage, page) -> str
```

## `render_index`

1. `template.replace("__SITE_TITLE__", escape(title)).replace("__SITE_DESCRIPTION__", escape(description))`. O título usa `seo.title` ou `institution.name`; a prévia acrescenta " — Prévia de validação". A descrição usa `seo.description` ou `institution.summary`.
2. `<!--app-head-->` → `head_html(...)`; `<!--app-shell-->` → `shell_html(...)`. Marcador ausente: não faz nada (o `index.html` sintético do contrato da 002 não tem marcadores e precisa continuar respondendo 200).
3. Feito **uma vez por página** no `lifespan`: `app.state.html = {"home": ..., "privacy": ... | None}`.

## Shell da home (FR-018)

Texto, em HTML escapado e com as mesmas classes de container/seção do React:

```html
<header class="site-header"><div class="container header-inner"><img … logoLight alt="<name>"></div></header>
<main id="conteudo">
  <section id="inicio" class="hero"><div class="container"><h1><name></h1><p class="hero-tagline"><tagline></p><p class="hero-intro"><summary></p></div></section>
  <section id="a-casa" class="section"><div class="container"><h2>Desde 2016, cuidado com carinho.</h2><p><about></p></div></section>
  <section id="estrutura" class="section"><div class="container"><h2>Por dentro da casa.</h2> <h3>/<p> por espaço </div></section>
  <section id="responsaveis">…h2 + h3/p dos responsáveis…</section>
  <section id="equipe" class="section">…<h2>Cuidado que respeita cada pessoa.</h2><p><teamDescription></p></section>
  <section id="contato" class="section"><div class="container"><h2>Encontre a casa.</h2><dl> endereço, horário, telefone (link tel: quando válido) </dl></div></section>
</main>
```

- Os títulos fixos das seções e os responsáveis estão hoje no React (`LandingPage.tsx`, `ResponsiblesSection.tsx`). **Fonte única:** mover os dois responsáveis para o conteúdo seria mudança de escopo. Em vez disso, o shell usa os mesmos literais, e um teste pytest compara os títulos `h2` do shell com os do `LandingPage.tsx` (lidos como texto do arquivo-fonte) para detectar divergência (R-003).
- Sem vídeo, iframe, script ou estilos inline. Imagens só o logo, com `width`/`height`.
- Sem número válido, o shell **não** cria link `wa.me` (coerente com 001 C02).
- Na prévia, o shell inclui um parágrafo "Prévia de validação" no topo.

## Shell de `/privacidade`

`<main><h1>Privacidade</h1><p>Controlador: …</p><p>Contato: …</p><p>Atualizado em …</p> + <p> por parágrafo</main>`

## Troca pelo React

- `main.tsx`: `createRoot(root)` continua. O React substitui o shell no primeiro `render`, sem `hydrateRoot`.
- Em falha do `fetch('/api/public/site')`: **se `#root` já tiver shell do servidor** (`root.querySelector('main')`), manter o shell e não renderizar a tela de erro; caso contrário, manter o comportamento atual.
- Rota: `location.pathname === '/privacidade'` → `PrivacyPage` (`frontend/src/features/privacy/PrivacyPage.tsx`), com o mesmo cabeçalho/rodapé simplificados, link de volta à página inicial e, quando a medição estiver ativa, o botão "Preferências de cookies". Qualquer outro caminho → `LandingPage`.
- `document.title` no cliente usa a mesma regra de `page_title`, para não desfazer o título do servidor.

## `head_html` — produção

```html
<link rel="canonical" href="{siteUrl}{/ ou /privacidade}">
<meta property="og:type" content="website"> <meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="{name}"> <meta property="og:title" content="{title}">
<meta property="og:description" content="{description}"> <meta property="og:url" content="{canonical}">
<meta property="og:image" content="{siteUrl}{shareImage.src ou hero.poster.src}"> <meta property="og:image:alt" content="…">
<link rel="icon" type="image/png" href="/brand/belotti-simbolo.png">
<script type="application/ld+json">{json escapado}</script>   ← só na home e só com localBusiness
```

Prévia: só o `<link rel="icon">`. Sem canônico, OG ou JSON-LD (spec US3/AC5).

## `local_business(site)`

```json
{"@context":"https://schema.org","@type":"LocalBusiness","name":…,"url":"{siteUrl}/",
 "image":"{siteUrl}{poster}","telephone":"+55…" (de telHref, omitido se inválido),
 "address":{"@type":"PostalAddress","streetAddress":…,"addressLocality":…,"addressRegion":…,
            "postalCode":… (omitido se null),"addressCountry":"BR"},
 "openingHoursSpecification":[{"@type":"OpeningHoursSpecification","dayOfWeek":[…],"opens":…,"closes":…}]}
```

`json.dumps(..., ensure_ascii=False)` e depois `.replace("<","\\u003c").replace(">","\\u003e").replace("&","\\u0026")`.

A regra de `telHref` existe em TS (`links.ts`) e é **reimplementada** em Python neste módulo (a mesma tabela de [links.md](links.md)), com teste nos dois lados usando o exemplo `(11) 99999-9999`.
