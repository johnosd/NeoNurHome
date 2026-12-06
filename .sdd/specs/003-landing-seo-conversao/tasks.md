# Tasks: Landing com SEO técnico, CTA de WhatsApp e medição de conversão com consentimento

## Path Conventions

- Backend: `backend/app/` (código), `backend/tests/` (pytest; `backend/tests/contracts/` é travado pela 002).
- Frontend: `frontend/src/features/landing/`, `frontend/src/features/consent/`, `frontend/src/features/privacy/`, `frontend/src/main.tsx`, `frontend/src/styles/landing.css`, `frontend/index.html`.
- Testes frontend: `frontend/tests/{unit,e2e}/`. `frontend/tests/contracts/` é **travado** (001 e 003).
- Conteúdo: `content/belotti.preview.json`, `content/belotti.production.example.json`.
- Documentação da feature: `.sdd/specs/003-landing-seo-conversao/`. ADR: `.sdd/adr/`.
- `[P]` = paralelizável com outra task `[P]` da mesma fase (arquivos diferentes).

## Phase 0 - Gates e linha de base

### Goal

Registrar a decisão de arquitetura da medição e confirmar o ponto de partida vermelho.

### Implementation

- [x] T001 (ADR-008 **Aceita** pelo usuário em 2026-12-06: `.sdd/adr/ADR-008-medicao-conversao-consentimento-landing.md`) Rodar `sdd-adr` para a **ADR-008 — Medição de conversão com consentimento na landing pública**: gtag.js direto (sem GTM), modo básico, domínios de CSP (research R3), escolha em `localStorage`, só em produção, IDs no conteúdo versionado. Atualizar a constitution só se a ADR exigir. **Gate:** a Phase 2 (US2) não começa sem a ADR aceita pelo usuário.
- [x] T002 Linha de base: rodar `npm.cmd --prefix frontend test` (esperado 5 vermelhos só da 003 e 19 verdes), `check-contract-tests.ps1` para 001, 002 e 003 (íntegras) e o pytest completo (27 verdes). Registrar em `evidence.md`.

### Tests

- (nenhum adicional)

### Critério de Conclusão

ADR-008 aceita e listada em `.sdd/adr/`. Linha de base registrada com as três travas íntegras.

### Registro da Fase

Status: concluída
Feito: linha de base (Vitest 19 verdes + 5 vermelhos da 003; pytest 27; travas 001 3/3, 002 4/5 casos e 003 5/5 íntegras). ADR-008 redigida como Proposta.
Contrato: `check-contract-tests.ps1` 001/002/003 → trava íntegra.
Testes executados: `npm.cmd --prefix frontend test`; `pytest backend/tests`.
Pendências: nenhuma (ADR-008 aceita em 2026-12-06).

## Phase 1 - Fundação: modelo de dados espelhado

### Goal

Campos novos opcionais aceitos e validados igualmente em Python e TS, sem quebrar conteúdo nem contratos existentes.

### Implementation

- [x] T003 [P] `backend/app/public_site.py`: modelos `Seo`, `LocalBusiness`, `OpeningHours`, `Measurement`, `Privacy`; `Contact.whatsappMessage`, `Hero.tagline`; `PublicSite.seo|measurement|privacy`, todos `| None = None` ([data-model.md](data-model.md)). `media_paths` passa a incluir `seo.shareImage`. Em `publication_issues`, acrescentar `invalid-conversion-content`, `invalid-measurement` e `missing-privacy-notice`. **Não** acrescentar campo opcional em `Institution`: `publication_issues` chama `.strip()` em todos os valores dele.
- [x] T004 [P] `frontend/src/features/landing/publication.ts`: espelhar `isPublicationCandidate` (tipos opcionais, quando presentes) e `getPublicationIssues` (mesmos códigos). `types.ts` já foi atualizado no plano; não mudar a forma.
- [x] T005 [P] `frontend/src/features/landing/links.ts`: implementar `whatsappUrl` e `telHref` ([logic/links.md](logic/links.md)).
- [x] T006 `backend/app/release_gate.py`: `production_warnings(config) -> list[str]` (`measurement-disabled`, `seo-incomplete`, `seo-address-mismatch`). O CLI imprime `release-gate: warning: <códigos>` e depois `release-gate: ok` (exit 0). `production_issues` não muda de assinatura.

### Tests

- [x] T007 [P] `backend/tests/test_public_site.py` e `backend/tests/test_release_gate.py`: conteúdo sem campos novos continua apto; limites; formato de IDs; `missing-privacy-notice`; alertas; CLI com warning e exit 0.
- [x] T008 [P] `frontend/tests/unit/publication.test.ts` (códigos novos) e `frontend/tests/unit/links.test.ts` (novo).

### Critério de Conclusão

pytest e Vitest verdes, exceto os 5 contratos da 003. Contratos da 002 verdes sem alteração. Typecheck e lint verdes.

### Registro da Fase

Status: concluída
Feito: modelos opcionais Pydantic (Seo, LocalBusiness, Measurement, Privacy, whatsappMessage, tagline) e códigos novos em `public_site.py`; `publication_warnings`/`production_warnings` e saída `release-gate: warning:` em `release_gate.py`; espelho TS em `publication.ts`; `links.ts` implementado.
Contrato: contratos da 003 seguem 5/5 vermelhos (esperado, UI ainda não implementada); trava 003 íntegra; travas 001 e 002 íntegras e verdes (`pytest` 39 verdes, Vitest 24 verdes).
Testes executados: `.\.venv\Scripts\python.exe -m pytest backend/tests -q --basetemp=.test-tmp/exec003-b` → 39 passed; `ruff check` e `ruff format` limpos; `npm.cmd --prefix frontend run typecheck`/`lint`/`test` → sem erros, só os 5 da 003 vermelhos. Uma tentativa inicial de editar com script PowerShell falhou por aspas e foi refeita com Edit, sem efeito no repositório.
Pendências: nenhuma.

## Phase 2 - US1 (P1): família fala pelo WhatsApp de qualquer ponto

### Goal

CTAs de WhatsApp com mensagem no topo, no cabeçalho e flutuante; telefone clicável; proposta local; "Acesso da equipe" só no rodapé.

### Contrato da fase

- `C01 US1/AC1+AC6 FR-001/002/003/004 …` e `C02 US1/AC4+AC5+AC6+AC7 FR-005/006/007/008 …`
- Comando: `npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx -t "C0[12]"`

### Implementation

- [x] T038 **Gate de aprovação visual (regra do usuário):** antes de editar qualquer JSX/CSS desta fase, mostrar ao usuário a maquete antes/depois em 390 e 1440 px (cabeçalho com CTA, topo com tagline e CTA, botão flutuante, rodapé com "Acesso da equipe") e aguardar aprovação explícita. Registrar a aprovação em `evidence.md`. Ver `.planning/memory/estrutura-visual-aprovacao.md`.
- [x] T009 `frontend/src/features/landing/LandingPage.tsx`: CTA do topo "Falar no WhatsApp" (ou "Falar com a casa" → `#contato` sem número); link "WhatsApp" no cabeçalho; `hero.tagline` em `<p className="hero-tagline">` dentro de `#inicio`; remover `<TeamAccessNotice />` do cabeçalho (fica no rodapé). Todos os CTAs novos com `data-cta`. → contrato: C01, C02
- [x] T010 [P] `frontend/src/features/landing/WhatsAppFloat.tsx` (novo): `aria-label="Abrir conversa no WhatsApp"`, só com número válido, renderizado pelo `LandingPage` fora de `<main>`/`<header>`. → contrato: C01, C02
- [x] T011 [P] `frontend/src/features/landing/ContactSection.tsx`: telefone com `telHref` (texto = `phoneLabel`); `data-cta="contact"` no botão existente **sem** mudar `href` nem nome. → contrato: C02 (e 001 C01 intacto)
- [x] T012 `frontend/src/styles/landing.css`: CTA no cabeçalho em 390/768/1440, tagline, flutuante fixo (≥ 44 px, safe-area, `padding-bottom` no rodapé), seguindo `DESIGN.md` e os tokens.
- [x] T013 `content/belotti.preview.json`: `hero.tagline` e `contact.whatsappMessage` provisórios (ex.: "Casa de repouso em Contagem e região de BH"; "Olá! Vim pelo site e gostaria de informações sobre a Casa de Repouso Belotti."), identificados como aguardando aprovação em `evidence.md`.
- [x] T014 Atualizar testes **não travados** que fixavam o comportamento antigo: `frontend/tests/unit/team-access-notice.test.tsx` (agora 1 botão, no rodapé) e `frontend/tests/e2e/landing.spec.ts` / `content-media.spec.ts` (hrefs `wa.me` com mensagem nos CTAs novos e "Acesso da equipe" no cabeçalho). Registrar cada mudança e o motivo em `evidence.md`.

### Tests

- [x] T015 `frontend/tests/e2e/conversion.spec.ts` (prévia, 3 larguras): CTA visível sem rolagem (SC-001); flutuante visível em toda rolagem e sem interseção com o último link/botão do rodapé; zoom 200% em 390 px; Tab até o flutuante com foco visível.

### Critério de Conclusão

`npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx -t "C0[12]"` → 2/2 verdes, contratos da 001 3/3 verdes, `check-contract-tests.ps1` íntegro para 001 e 003. Unit e E2E de prévia verdes nas 3 larguras. Capturas 390/768/1440 anexadas em `.sdd/specs/003-landing-seo-conversao/screenshots/`.

### Registro da Fase

Status: concluída
Feito: maquete aprovada pelo usuário (T038); CTA "WhatsApp" no cabeçalho, "Falar no WhatsApp" + `hero.tagline` no topo, botão flutuante (`WhatsAppFloat.tsx`), telefone com `tel:`, "Acesso da equipe" só no rodapé; CSS; conteúdo provisório (`tagline`, `whatsappMessage`). Descoberta na revisão visual: o flutuante cobria o "Pausar vídeo" do topo em ≤1320 px; corrigido com `padding-right: 80px` na legenda do vídeo e teste E2E próprio.
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx -t "C0[12]"` → 2/2 verdes; trava íntegra para 001 (3/5), 002 (4/5) e 003 (5/5).
Testes executados: Vitest 26 verdes (só C03–C05 vermelhos, da Phase 3); `playwright test` completo nas 3 larguras → 39 verdes (antes da correção do vídeo) e `conversion.spec.ts` → 18 verdes depois dela; pytest 39 verdes; typecheck e lint limpos. O E2E sobrescreve a evidência da 001 (e2e-results.json e capturas); foi restaurada do backup após cada execução. Testes não travados atualizados (T014): `team-access-notice.test.tsx` e `landing.spec.ts` (link do topo).
Pendências: nenhuma.
## Phase 3 - US2 (P2): medição com consentimento

### Goal

GA4 + conversão do Ads só em produção, com IDs e após aceite. Inclui aviso, preferências, `/privacidade` e CSP por estágio.

### Contrato da fase

- `C03 US2/AC1+AC2+AC5+AC6 …`, `C04 US2/AC3+AC4 FR-014/015 …`, `C05 US2/AC7 FR-009 …`
- Comando: `npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx`

### Implementation

- [x] T039 **Gate de aprovação visual:** antes de T019/T020/T023, mostrar a maquete do aviso de cookies (com e sem o flutuante, em 390 e 1440 px), dos itens novos do rodapé e da página `/privacidade`, e aguardar aprovação. Registrar em `evidence.md`. A lógica pura (T016–T018) pode avançar antes.
- [x] T016 [P] `frontend/src/features/consent/consent.ts`: `readConsent`/`writeConsent` ([logic/consent-measurement.md](logic/consent-measurement.md)).
- [x] T017 [P] `frontend/src/features/consent/measurement.ts`: `startMeasurement`/`stopMeasurement`, idempotente pelo DOM, `gtag` empurrando `arguments`, sem estado de módulo. → contrato: C04
- [x] T018 `frontend/src/features/consent/useMeasurement.ts` (novo): estados, listener delegado instalado no mount e removido no unmount, consentimento lido de `ref`. → contrato: C03, C04, C05
- [x] T019 `frontend/src/features/consent/CookieConsent.tsx` + `LandingPage.tsx`: aviso `region` "Aviso de cookies" (Aceitar/Recusar iguais, link para `/privacidade`); no rodapé, "Preferências de cookies" (só com medição ativa) e link "Privacidade" (quando `site.privacy` existe); foco ao reabrir. → contrato: C03, C05
- [x] T020 [P] `frontend/src/features/privacy/PrivacyPage.tsx` + `frontend/src/main.tsx`: rota `/privacidade`, título por página, mesmo hook/aviso.
- [x] T021 `backend/app/main.py`: `measurement: null` no JSON público da prévia; CSP com `MEASUREMENT_CSP` só em produção com medição (constante única, research R3); rota `GET /privacidade` (404 sem `privacy`). Nesta fase, serve o `index.html` com título "Privacidade — <nome>"; o shell e o head por página entram na T028.
- [x] T022 [P] (`privacy` **não** foi inventado no conteúdo da prévia: o texto precisa vir da casa e a medição não será ativada; fica `null`, `/privacidade` responde 404 até lá) `content/belotti.preview.json` (`measurement: null`) e `content/belotti.production.example.json` (blocos novos com placeholders vazios/`null`, sem IDs reais).
- [x] T023 [P] `frontend/src/styles/landing.css`: aviso de cookies fixo na base, sem cobrir o flutuante (`--consent-height`), contraste AA.

### Tests

- [x] T024 [P] `frontend/tests/unit/consent.test.ts` (validade, expiração, JSON inválido, futuro, storage lançando exceção).
- [x] T025 `frontend/playwright.production.config.ts` + `frontend/tests/e2e/production/global-setup.ts` + `frontend/tests/e2e/production/measurement.spec.ts` + script `test:e2e:production` em `frontend/package.json`. O global-setup gera em `.test-tmp/e2e-production/` um `site.json` sintético (conteúdo da prévia + `measurement` fictício `G-TEST1234`/`AW-123456789`/`TestLabel_1` + `privacy`), com `approval.confirmed=true` e `approval.md` contendo `site-sha256:` (mesma regra de `site_digest`). Uvicorn na porta 8766 com `APP_STAGE=production`; resultados em `.sdd/specs/003-landing-seo-conversao/e2e-results.json`. Cenários: SC-003 (zero requisições Google antes do aceite e após recusa, inclusive após recarregar); aceite carrega `gtag/js?id=G-TEST1234` (responder com corpo vazio via `page.route`); revogação remove `_ga`, `_ga_TEST1234` e `_gcl_au` (cookies semeados pelo teste); aviso e flutuante sem sobreposição em 390 px; `/privacidade` acessível.
- [x] T037 `backend/tests/test_public_site.py`: CSP da prévia idêntica à atual; produção sem medição idêntica à atual; produção com medição = atual + `MEASUREMENT_CSP`, sem `'unsafe-inline'`; `measurement` nulo em `/api/public/site` na prévia; `/privacidade` 404 sem `privacy` e com `noindex` na prévia.

### Critério de Conclusão

`npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx` → 5/5 verdes e `check-contract-tests.ps1 -Slug 003-landing-seo-conversao` íntegro. Travas 001/002 íntegras. pytest, unit e `test:e2e:production` verdes. ADR-008 referenciada no `evidence.md`.

### Registro da Fase

Status: concluída
Feito: maquete T039 aprovada pelo usuário ("validado pode seguir", após ver a prévia local); `CookieConsent`, "Preferências de cookies" e "Privacidade" no rodapé, `PrivacyPage` e rota `/privacidade` no `main.tsx`; CSS (aviso fixo, altura publicada em `--consent-height` para flutuante e rodapé); ADR-008 aceita; `csp.py`; JSON da prévia sem `measurement`; E2E de produção sintética (`playwright.production.config.ts`, `tests/e2e/production/measurement.spec.ts`, script `test:e2e:production`); `playwright.config.ts` ignora `**/production/**`.
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx` → 5/5 verdes; trava íntegra para 001 (3/5), 002 (4/5) e 003 (5/5).
Testes executados: Vitest 35/35; pytest 43; `npm.cmd run test:e2e:production` → 18 verdes (3 larguras: zero requisições ao Google antes do aceite e após recusar, inclusive recarregando; uma conversão por clique; sem violação de CSP; revogação remove `_ga*`/`_gcl_*`; `/privacidade`; sem sobreposição aviso × flutuante); `playwright test` (prévia) 42 verdes; lint e typecheck limpos. Dois avisos de CSS "descending specificity" e avisos de `document.cookie` foram resolvidos no código, não suprimidos globalmente.
Pendências: resolvida depois do fechamento — o usuário pediu um texto de privacidade padrão, incluído no conteúdo como provisório (ver `evidence.md`, "Textos aprovados e privacidade padrão"); `/privacidade` responde 200 e o rodapé mostra "Privacidade".
## Phase 4 - US3 (P3): família encontra a casa no Google

### Goal

Conteúdo e metadados no HTML servido, JSON-LD, robots e sitemap; prévia continua fora dos buscadores.

### Implementation

- [x] T026 `backend/app/seo.py` (novo, puro): `page_title`, `head_html`, `shell_html`, `local_business`, `robots_txt`, `sitemap_xml`, `render_index`, `tel_e164` ([logic/server-rendered-page.md](logic/server-rendered-page.md)).
- [x] T027 `frontend/index.html`: `<!--app-head-->` antes de `</head>` e `<div id="root"><!--app-shell--></div>`. Conferir após `npm run build` que os marcadores sobrevivem em `frontend/dist/index.html`.
- [x] T028 `backend/app/main.py`: `app.state.html` por página via `render_index` no lifespan; rotas `GET /robots.txt` (`text/plain`) e `GET /sitemap.xml` (`application/xml`; 404 na prévia ou sem `seo`), todas com `Cache-Control: no-store`. `index.html` sem marcadores continua servindo 200 (contrato da 002).
- [x] T029 `frontend/src/main.tsx`: `document.title` pela mesma regra de `page_title`; em falha de `/api/public/site`, manter o shell do servidor se existir.
- [x] T030 [P] `content/belotti.preview.json`: bloco `seo` provisório (`title`, `description`, `siteUrl: "https://casaderepousobelotti.com.br"`, `shareImage: null`, `localBusiness` com rua/cidade/UF de `contact.address`, `postalCode: null` até a casa confirmar, horário seg–sex 08:00–18:00).

### Tests

- [x] T031 `backend/tests/test_seo.py` (novo): o shell contém nome, tagline, summary, about, títulos e textos dos espaços, teamDescription, endereço, horário e telefone; os `h2` do shell são iguais aos literais `<h2>` de `frontend/src/features/landing/LandingPage.tsx` e `ResponsiblesSection.tsx` (R-003); conteúdo com `<script>`/`"` escapado no HTML e no JSON-LD; JSON-LD parseável com `@type` `LocalBusiness` e telefone `+55…`; prévia sem `rel="canonical"`, `og:` e `ld+json`; robots por estágio; sitemap com `/privacidade` só quando há `privacy`.
- [x] T032 `frontend/tests/e2e/conversion.spec.ts`: contexto com `javaScriptEnabled: false` na prévia mostra H1, tagline e "Encontre a casa." (FR-018); `/robots.txt` com `Disallow: /` na prévia. Em `production/measurement.spec.ts`: canônico, `og:title` e JSON-LD presentes; `/sitemap.xml` válido.

### Critério de Conclusão

pytest (`test_seo.py` incluso), E2E de prévia e de produção verdes. HTML de `/` em produção sintética sem JS contém os itens de SC-006, conferido por `curl.exe` e registrado em `evidence.md`. Os 5 contratos da 003 seguem verdes.

### Registro da Fase

Status: concluída
Feito: `backend/app/seo.py` (puro: título/descrição por página, head com canônico/OG/ícone/JSON-LD só em produção com `seo`, shell semântico, robots, sitemap, `tel_e164`, `render_index`); `main.py` calcula HTML da home e de `/privacidade` no lifespan e serve `/robots.txt` e `/sitemap.xml` (todas `no-store`; `noindex` da prévia herdado do middleware); `frontend/index.html` com `<!--app-head-->`/`<!--app-shell-->`, conferido no `dist/index.html`; `main.tsx` usa `seo.title` e mantém o shell do servidor se a API falhar; bloco `seo` provisório no conteúdo (título, descrição, `siteUrl`, endereço estruturado, horário; `shareImage: null`, `postalCode: null`).
Contrato: contratos da 003 5/5 verdes (Vitest 35/35); trava íntegra para 001, 002 e 003.
Testes executados: `pytest backend/tests` → 55 passed (inclui `test_seo.py` com 12 casos: textos do shell, `h2` iguais aos do React, escape em HTML e JSON-LD, prévia sem canônico/OG/JSON-LD, robots/sitemap por estágio, template sem marcadores); `test:e2e:production` → 21 verdes (HTML de produção com canônico, OG, JSON-LD, robots e sitemap); `playwright test` (prévia) → 48 verdes (conteúdo sem JavaScript; `robots.txt` com `Disallow: /`; sitemap 404); lint, typecheck, ruff limpos.
Pendências: validação no Google real (Rich Results, Search Console) é pós-publicação (quickstart §5). `shareImage` usa o poster WebP do topo; se algum cliente de compartilhamento não renderizar WebP, definir uma imagem JPEG aprovada.
## Phase 5 - Polish

### Goal

Imagem validada, documentação coerente e evidência separada de publicação.

### Implementation

- [x] T033 Imagem: `docker build`, `smoke-image.py` na porta 18881 e o gate dentro da imagem com o perfil de produção de exemplo (esperado: bloqueios por conteúdo não aprovado; com perfil sintético apto, `warning: measurement-disabled` + `ok`).
- [x] T034 Documentação: `CLAUDE.md` (seção Architecture: rotas `/privacidade`, `/robots.txt`, `/sitemap.xml`, shell/head no lifespan, CSP por estágio×medição, `seo.py`), `README.md`, `content/approvals/README.md` (campos novos entram no hash), `.planning/backlog.md` (status) e nota de memória em `.planning/memory/` sobre as armadilhas (contratos 001/002 × campos novos).
- [x] T035 `evidence.md` da 003: comandos e resultados, textos provisórios pendentes de aprovação, IDs ausentes (medição desativada), lista do quickstart §5 marcada como **pendente de publicação**.

### Tests

- [x] T036 Rodar o conjunto completo do quickstart §1, os dois E2E e a revisão visual em 390/768/1440 (inclusive zoom 200%) contra `DESIGN.md`.

### Critério de Conclusão

Checklist de Release completo.

### Registro da Fase

Status: concluída
Feito: imagem `neonurhome:local` construída (`docker build --build-arg APP_COMMIT=<sha>`); smoke da imagem em `127.0.0.1:18882` (as portas 18880/18881 pertencem a contêineres do usuário e não foram tocadas; um smoke acidental na 18881 rodou contra uma imagem antiga e foi descartado); gate dentro da imagem (`belotti.production.example.json` → `blocked: content-not-approved, missing-institution-content, invalid-contact, missing-public-media`; `belotti.preview.json` → `blocked: content-not-approved`); CLAUDE.md, README.md, `content/approvals/README.md`, backlog e nota de memória (`.planning/memory/seo-conversao-003.md`) atualizados; `evidence.md` completo.
Contrato: 5/5 verdes (Vitest 35/35); trava íntegra para 001 (3/5), 002 (4/5) e 003 (5/5).
Testes executados: rodada final — `npm.cmd --prefix frontend run typecheck`/`lint`/`test`/`build` limpos (35 verdes); `pytest backend/tests --basetemp=.test-tmp/exec003-final` → 55 passed; `ruff check`/`ruff format --check` limpos; `test:e2e:production` 21 verdes; `playwright test` 48 verdes (evidência da 001 restaurada de backup). `publication:check` sobre a prévia bloqueia por falta de aceite, como esperado.
Pendências: nenhuma técnica. Validação no Google real, conteúdo aprovado pela casa, IDs, texto de privacidade e promoção ficam fora desta entrega (quickstart §5).
## Checklist de Release

- [x] Phase 0: ADR-008 aceita; linha de base registrada.
- [x] Phase 1: modelos e espelho TS em sincronia; contratos da 002 verdes.
- [x] Phase 2 (US1): C01 e C02 verdes; E2E de prévia nas 3 larguras.
- [x] Phase 3 (US2): C03, C04 e C05 verdes; E2E de produção sintética (SC-003) verde.
- [x] Phase 4 (US3): `test_seo.py` verde; conteúdo sem JS comprovado.
- [x] Todos os testes de contrato verdes e `check-contract-tests.ps1` íntegro para **001, 002 e 003**.
- [x] typecheck, lint (Biome), Vitest, pytest, ruff check/format, build, `publication:check`.
- [x] Imagem: build, smoke e gate.
- [x] Acessibilidade WCAG 2.1 AA do aviso e do flutuante (SC-009), verificada no navegador.
- [x] Documentação e backlog atualizados.
- [x] Nada ativado: `measurement: null` em `content/*.json`, sem IDs reais, sem Search Console, Hosting e promoção inalterados (Invariante 12).
- [x] Separado e **não** marcado como feito por esta feature: aceite do conteúdo pela casa, IDs reais, promoção para produção e validação no Google real (quickstart §5).
