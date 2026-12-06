# Research — 003-landing-seo-conversao

## R1. Conteúdo legível sem JavaScript (FR-018)

- **Decisão:** o FastAPI injeta no `index.html`, na inicialização, um **shell HTML semântico** gerado em Python a partir do mesmo `PublicSite` validado: H1, subtítulo, apresentação, títulos e textos das seções, contato. O React continua usando `createRoot` e **substitui** o shell ao montar (sem hidratação). Também injeta o `<head>`: canônico, Open Graph, favicon e JSON-LD.
- **Justificativa:** o conteúdo é escolhido em tempo de execução (`PUBLIC_SITE_CONFIG`) e não há Node no runtime (CLAUDE.md, Dockerfile). Hoje o backend já substitui `__SITE_TITLE__` na inicialização; o shell segue o mesmo padrão, calculado uma vez no `lifespan`.
- **Alternativas rejeitadas:** prerender com React no build (o conteúdo de prévia e produção só é conhecido em runtime e o build seria duplicado por perfil); SSR com Node no runtime (contraria a stack da constitution e acrescenta custo); confiar no render JS do Googlebot (não cumpre FR-018 nem a prévia de link no WhatsApp, que não executa JS).
- **Custo aceito:** marcação do shell duplicada em Python, mais simples que o React. Mitigação: mesmas classes CSS nas estruturas principais e teste pytest que compara os textos do shell com o conteúdo (R-003).

## R2. Tag direta (gtag.js) ou Google Tag Manager

- **Decisão:** **gtag.js direto**, carregado por código próprio do bundle (sem script inline). Sem GTM.
- **Justificativa:** só há dois destinos (GA4 + uma conversão do Ads) e um evento. O GTM exigiria script inline, que fura a CSP `script-src 'self'` (a documentação recomenda nonce), ampliaria a CSP e daria ao marketing poder de injetar scripts sem revisão. Isso contraria a constitution I/II.
- **Alternativa rejeitada:** GTM com nonce: mais flexível para o marketing, mas tira a medição do controle de versão e do gate.

## R3. Domínios da CSP para GA4 + conversão do Google Ads

Fonte: <https://developers.google.com/tag-platform/security/guides/csp> (lido em 2026-12-06; a página trata de GTM, mas lista os endpoints das tags Google Analytics e Google Ads). `<TLD>` foi resolvido para `.com.br` (visitantes no Brasil).

| Diretiva | Acrescentar só em produção com medição ativa |
| --- | --- |
| `script-src` | `https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com` |
| `img-src` | `https://www.googletagmanager.com https://*.google-analytics.com https://*.g.doubleclick.net https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://*.google.com https://*.google.com.br` |
| `connect-src` | `https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://ad.doubleclick.net https://*.google.com https://*.google.com.br` |
| `frame-src` | `https://www.googletagmanager.com` (somado ao `https://www.google.com` atual do mapa) |

- `*.analytics.google.com` não está na página. Foi incluído porque o GA4 usa `region1.analytics.google.com` em coletas regionais (`ASSUMPTION`, confirmar no T026 pelo console de produção). Se nenhuma violação aparecer sem ele, remover.
- A lista é uma constante única no backend (`MEASUREMENT_CSP`). Qualquer mudança passa por revisão (R-002).

## R4. Persistência da escolha de consentimento

- **Decisão:** `localStorage`, chave `belotti-consent-v1`, valor JSON `{"choice":"granted"|"denied","at":"<ISO-8601>"}`, válido por 183 dias. Valor ilegível, expirado, futuro ou sem armazenamento vale como **ausente**.
- **Justificativa:** a escolha nunca vai ao servidor (spec, Key Entities) e o Firebase Hosting só repassa o cookie `__session` ao Cloud Run, então um cookie não traria vantagem. `localStorage` não trafega em requisições.
- **Alternativa rejeitada:** cookie próprio: viaja em toda requisição sem necessidade.

## R5. Tipo de dados estruturados

- **Decisão:** `@type: "LocalBusiness"` com `name`, `url`, `image`, `telephone`, `address` (`PostalAddress`), `openingHoursSpecification` quando configurado.
- **Justificativa:** é o tipo documentado pelo Google para negócio local. Subtipos específicos não são necessários para o resultado local (`ASSUMPTION`, validado no T030 com a ferramenta de resultados avançados).
- O endereço estruturado fica em `seo.localBusiness` porque `contact.address` é texto livre. O gate confere que rua e cidade estruturadas aparecem no endereço exibido (FR-021: dados iguais ao conteúdo visível).

## R6. Consent Mode e parâmetros do gtag

- Ordem obrigatória (documentação do Consent Mode): definir `dataLayer`/`gtag` → `gtag('consent','default', …)` → carregar `gtag/js?id=<GA4>` → `gtag('js', new Date())` → `gtag('config', GA4)` e `gtag('config', ADS)`.
- Como o script só carrega após o aceite (modo básico), o `default` já é `granted` para `analytics_storage`, `ad_storage` e `ad_user_data`, e **`denied` para `ad_personalization`** (remarketing fora de escopo).
- O `gtag` precisa empurrar o objeto `arguments`, não um array: o gtag.js ignora arrays. Essa armadilha é verificada pelo contrato C04, que lê `dataLayer` com `Array.from`.
