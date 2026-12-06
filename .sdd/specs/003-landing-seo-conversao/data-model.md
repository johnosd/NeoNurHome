# Data Model — 003-landing-seo-conversao

Todos os campos novos ficam dentro de `site` (cobertos pelo `site-sha256` do aceite) e são **opcionais com padrão `null`**. O conteúdo atual, as fixtures travadas da 001 (`approvedSiteFixture`) e o workspace travado da 002 (`content/belotti.preview.json`) continuam válidos. `schemaVersion` continua `1`.

Espelhos obrigatórios: `backend/app/public_site.py` (Pydantic, `strict=True`, `extra="ignore"`) ⇄ `frontend/src/features/landing/types.ts` (já atualizado como stub) ⇄ `frontend/src/features/landing/publication.ts` (`isPublicationCandidate`, `getPublicationIssues`).

## Campos novos

| Caminho | Tipo | Regra |
| --- | --- | --- |
| `site.contact.whatsappMessage` | `str \| null` | Opcional, 1–300 caracteres após `strip` quando presente. Usada só nos CTAs do topo, do cabeçalho e no flutuante. |
| `site.hero.tagline` | `str \| null` | Subtítulo com a proposta local (FR-007), 1–120 caracteres. |
| `site.seo` | `Seo \| null` | Ver abaixo. |
| `site.seo.title` | `str` | 1–70 caracteres. Título da aba e `og:title`. |
| `site.seo.description` | `str` | 1–170 caracteres. `meta description` e `og:description`. |
| `site.seo.siteUrl` | `str` | `^https://[a-z0-9.-]+$` (sem barra final). Base do canônico, do sitemap e do JSON-LD. |
| `site.seo.shareImage` | `PublicImage \| null` | `null` → usa `hero.poster`. Quando presente, entra em `media_paths` (o arquivo precisa existir). **O conteúdo da Belotti usa `null`** (ver handoff, armadilha do workspace da 002). |
| `site.seo.localBusiness` | `LocalBusiness \| null` | `streetAddress`, `addressLocality`, `addressRegion` (`str`), `postalCode` (`str \| null`), `openingHours`: lista de `{dayOfWeek: [Monday…Sunday], opens: "HH:MM", closes: "HH:MM"}`. |
| `site.measurement` | `Measurement \| null` | `ga4Id` `^G-[A-Z0-9]{4,20}$`; `adsId` `^AW-[0-9]{6,15}$`; `adsConversionLabel` `^[A-Za-z0-9_-]{4,64}$`. Não é segredo. |
| `site.privacy` | `Privacy \| null` | `controller`, `contact` (`str`, não vazios), `updatedOn` (`YYYY-MM-DD`), `paragraphs` (1–30 itens, cada um com 1–1500 caracteres). |

## Regras de publicação (gate e espelho TS)

Códigos novos, no mesmo formato `[a-z-]+`:

| Código | Quando | Efeito |
| --- | --- | --- |
| `invalid-conversion-content` | limites de tamanho/formato de `whatsappMessage`, `tagline`, `seo.*`, `privacy.*` | **bloqueia** |
| `seo-address-mismatch` | `localBusiness.streetAddress` ou `addressLocality` ausentes do texto de `contact.address` | **alerta**, não bloqueia. Não pode bloquear: o workspace travado da 002 troca `contact.address` por "Synthetic address" e mantém o resto do conteúdo da Belotti, e espera `production_issues == []` |
| `invalid-measurement` | `measurement` presente com ID fora do formato | **bloqueia** |
| `missing-privacy-notice` | `measurement` presente e `privacy` nulo ou incompleto | **bloqueia** (FR-017) |
| `measurement-disabled` | `measurement` nulo | **alerta**, não bloqueia |
| `seo-incomplete` | `seo` nulo, ou `localBusiness` nulo | **alerta**, não bloqueia |

Alertas vêm de uma função nova, `production_warnings(config) -> list[str]` em `release_gate.py`. Eles **não** entram em `production_issues`, cuja assinatura e semântica são fixadas pelos contratos da 002. O CLI imprime `release-gate: warning: <códigos>` antes de `release-gate: ok` e sai com 0.

## Visão pública (`/api/public/site`)

- Prévia: `preview: true` e **`measurement: null` forçado** pelo backend, além da regra do frontend (FR-009, defesa em profundidade).
- Produção: `measurement` como configurado. `approval` nunca é serializado (inalterado).

## Estado no navegador

`localStorage["belotti-consent-v1"] = {"choice":"granted"|"denied","at":"ISO"}`, conforme R4. Nunca é enviado ao servidor.
