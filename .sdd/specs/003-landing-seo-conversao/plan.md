# Implementation Plan: Landing com SEO técnico, CTA de WhatsApp e medição de conversão com consentimento

## Summary

A one-page ganha três camadas sobre a 001, sem alterar contratos travados nem a topologia:

1. **P1 CTA:** CTA de WhatsApp com mensagem pré-preenchida no topo, no cabeçalho e flutuante; telefone clicável; proposta local no subtítulo; "Acesso da equipe" só no rodapé.
2. **P2 Medição:** GA4 + conversão do Google Ads por gtag.js direto, carregado **só** em produção, **só** com IDs configurados e **só** após "Aceitar". Inclui aviso de cookies, "Preferências de cookies", página `/privacidade` e regras novas no gate.
3. **P3 SEO:** o FastAPI injeta no `index.html` um shell semântico e um `<head>` com canônico, OG, ícone e JSON-LD `LocalBusiness`, calculados no `lifespan` a partir do conteúdo validado. Entram `robots.txt` e `sitemap.xml`.

Todo conteúdo novo é opcional dentro de `site` e coberto pelo hash do aceite.

## Technical Context

- **Linguagens/versões:** Python 3.14 (FastAPI 0.165.1, Pydantic strict), TypeScript 7.0.2, React 19.3.1, Vite 8.4.1, Node 22.
- **Dependências novas:** **nenhuma** em runtime ou dev. gtag.js é carregado do Google no navegador do visitante, não é pacote.
- **Storage:** nenhum no servidor. Só `localStorage` do visitante para a escolha de cookies (R4). Princípio V não se aplica.
- **Testes:** Vitest 5.1.2 + Testing Library (unit e contratos), pytest 9.2.0 (backend), Playwright 1.65.2 (E2E 390/768/1440). Novo config E2E de produção sintética.
- **Plataforma:** imagem única no Cloud Run atrás do Firebase Hosting (rewrite `**` → serviço). O domínio `casaderepousobelotti.com.br` hoje aponta para a prévia (R-015 da 002).
- **Performance:** shell e head calculados uma vez no `lifespan` (custo zero por requisição). O gtag.js só carrega após o aceite. Cold start fora de escopo (spec).
- **Constraints:** contratos travados da 001 (C01–C03) e da 002 (4 casos pytest) intocáveis. A CSP sem `'unsafe-inline'`. `/healthz` intocado. Teto R$ 150/mês sem recurso novo. Python ⇄ TS em sincronia.
- **Escala:** tráfego institucional baixo.
- **NEEDS CLARIFICATION (não bloqueiam a execução; bloqueiam a publicação):** textos aprovados (tagline, mensagem, título/descrição, aviso de privacidade com controlador/CNPJ/contato), CEP e endereço estruturado, IDs reais GA4/Ads. A execução usa textos provisórios identificados na prévia, como a 001.

## Decisões Invariantes

1. **Contratos de outras features são lei:** H1 = `institution.name`; "Conversar pelo WhatsApp" → `https://wa.me/<digits>` sem mensagem e único com esse nome; nenhum link com "whatsapp" no nome sem número válido (001 C01/C02). `production_issues` mantém assinatura e semântica; o `index.html` sem marcadores continua servindo 200 (002).
2. **Campos novos opcionais, padrão `null`, `schemaVersion` 1**, dentro de `site` ([data-model.md](data-model.md)). Conteúdo sem eles continua apto.
3. **Medição só quando `!preview && measurement`.** O backend força `measurement: null` no JSON público da prévia, e o frontend ignora `measurement` na prévia. Nenhum script, cookie ou requisição do Google antes do "Aceitar" ou depois do "Recusar" (modo básico).
4. **gtag.js direto, sem GTM e sem script inline** (research R2). `measurement.ts` é o único módulo que conhece Google/gtag/IDs. A instrumentação é um listener delegado em `a[href^="https://wa.me/"]`, e os componentes da landing não importam nada do Google.
5. **Conversão = clique em qualquer link `wa.me`**, exatamente um `whatsapp_click` (GA4) + um `conversion` (Ads) por ativação, sem `preventDefault` nem atraso. Nenhum outro clique é medido.
6. **CSP:** política atual inalterada na prévia e em produção sem medição. Em produção com medição, soma a constante `MEASUREMENT_CSP` (research R3) e nada mais.
7. **IDs de medição vêm do conteúdo versionado** (`site.measurement`), passam pelo gate e pelo hash do aceite; não são variáveis de ambiente nem constantes no código (FR-026).
8. **Gate:** bloqueia em `invalid-conversion-content`, `invalid-measurement` e `missing-privacy-notice`. Alerta (exit 0) em `measurement-disabled`, `seo-incomplete` e `seo-address-mismatch`, por meio da função nova `production_warnings`. Nenhuma regra nova pode bloquear o conteúdo da Belotti com os campos que o workspace da 002 substitui (R-004).
9. **SEO renderizado no servidor em Python (`backend/app/seo.py`), puro e calculado no `lifespan`.** O React substitui o shell com `createRoot` (sem hidratação). A prévia nunca emite canônico, OG ou JSON-LD e mantém `noindex` em toda resposta. `robots.txt` bloqueia tudo na prévia.
10. **Escolha de cookies em `localStorage` `belotti-consent-v1` por 183 dias**, nunca enviada ao servidor.
11. **Medição em produção depende da ADR-008** (scripts e cookies de terceiros), aceita antes da fase US2 (T001). Sem ela, a fase US2 não começa.
12. **Preparar, não ativar (decisão do usuário, 2026-12-06).** A entrega termina com `measurement: null` em todo conteúdo versionado, sem IDs reais, sem Search Console, sem mudança do Hosting e sem promoção. A medição e a indexação só ficam ativas por um passo operacional posterior, autorizado pelo usuário (quickstart §5). Os testes usam apenas IDs e perfis sintéticos.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | **Condicional** | OK, condicionado a T001 | Terceiros (Google) e cookies passam a existir em produção: só após aceite (contratos C03/C05), CSP restrita a domínios listados, `/privacidade` obrigatória quando há IDs (FR-017 no gate), escolha nunca enviada ao servidor. Conteúdo público continua passando pelo aceite. A prévia não mede. |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Google isolado em `measurement.ts` (frontend) e `MEASUREMENT_CSP` (backend). IDs são configuração, não identidade de negócio. Componentes só emitem links `wa.me`. Sem SDK, sem GTM. |
| III. Escopo explícito e decisões rastreáveis | **Condicional** | OK, condicionado a T001 | A spec revoga o non-goal de rastreamento da 001 de forma explícita. A entrada de scripts e cookies de terceiros é mudança de postura de segurança e vai para ADR-008 (T001). Conteúdo de conversão (004) e cold start ficaram de fora. |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos Vitest vermelhos e travados. pytest para gate, CSP, SEO e rotas. E2E de prévia e de produção sintética. A validação no Google real (Rich Results, GA4 Tempo real, Lighthouse) fica registrada à parte, no quickstart §5. |
| V. Integridade, autoria e recuperação | N/A justificado | N/A justificado | Nenhum dado persistente no servidor. A escolha de cookies fica no navegador do visitante. |
| Restrições: custo, stack, titularidade | OK | OK | Nenhuma dependência ou recurso de nuvem novo. A stack é a aceita. As contas GA4/Ads ficam sob titularidade da instituição (dependência externa, quickstart). |

## Project Structure

Estrutura real (`+` novo, `~` alterado, `=` travado/inalterado):

```text
NeoNurHome/
├── backend/
│   ├── app/
│   │   ├── main.py                 ~ render por página no lifespan; rotas /privacidade, /robots.txt, /sitemap.xml; CSP por estágio/medição; measurement=null na prévia
│   │   ├── public_site.py          ~ modelos opcionais (Seo, LocalBusiness, Measurement, Privacy; Contact.whatsappMessage; Hero.tagline); publication_issues + códigos novos; media_paths + seo.shareImage
│   │   ├── release_gate.py         ~ production_warnings(); CLI imprime "release-gate: warning: …"
│   │   └── seo.py                  + head/shell/JSON-LD/robots/sitemap/tel (puro)
│   └── tests/
│       ├── contracts/test_002_deploy_landing.py   = travado (002)
│       ├── test_public_site.py     ~ casos novos de modelos/rotas/CSP
│       ├── test_release_gate.py    ~ códigos novos e alertas
│       └── test_seo.py             + head, shell, JSON-LD, robots, sitemap, escape
├── content/
│   ├── belotti.preview.json        ~ tagline, whatsappMessage, seo (shareImage null), privacy provisórios; measurement null
│   └── belotti.production.example.json ~ exemplo com os blocos novos
├── frontend/
│   ├── index.html                  ~ marcadores <!--app-head--> e <!--app-shell-->
│   ├── package.json                ~ script test:e2e:production
│   ├── playwright.production.config.ts  + produção sintética, porta 8766, resultados em .sdd/specs/003-…/e2e-results.json
│   ├── scripts/check-publication.mjs    ~ (se necessário) mensagens dos códigos novos
│   ├── src/
│   │   ├── main.tsx                ~ rota /privacidade, título, manter shell em falha
│   │   ├── styles/landing.css      ~ CTA cabeçalho, tagline, flutuante, aviso de cookies
│   │   └── features/
│   │       ├── landing/
│   │       │   ├── LandingPage.tsx     ~ CTAs, tagline, flutuante, TeamAccessNotice só no rodapé, aviso/preferências
│   │       │   ├── ContactSection.tsx  ~ telefone com tel:, data-cta="contact" (href/nome inalterados)
│   │       │   ├── WhatsAppFloat.tsx   + botão flutuante
│   │       │   ├── links.ts            + stub (whatsappUrl, telHref)
│   │       │   ├── publication.ts      ~ espelho dos campos/códigos novos
│   │       │   └── types.ts            ~ (feito no plano) campos opcionais novos
│   │       ├── consent/
│   │       │   ├── consent.ts          + stub
│   │       │   ├── measurement.ts      + stub
│   │       │   ├── CookieConsent.tsx   + stub
│   │       │   └── useMeasurement.ts   + hook
│   │       └── privacy/PrivacyPage.tsx + página
│   └── tests/
│       ├── contracts/001-landing-institucional.test.tsx, fixtures/001-landing.ts   = travados (001)
│       ├── contracts/003-landing-seo-conversao.test.tsx, fixtures/003-conversao.ts = travados (003)
│       ├── unit/links.test.ts, consent.test.ts, publication.test.ts(~), team-access-notice.test.tsx(~)
│       └── e2e/landing.spec.ts(~), conversion.spec.ts(+), production/measurement.spec.ts(+), production/global-setup.ts(+)
└── .sdd/
    ├── adr/ADR-008-…md             + (T001, via sdd-adr)
    └── specs/003-landing-seo-conversao/  plan, tasks, research, data-model, contracts/, logic/, quickstart, handoff, contract-tests.lock
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Marcação do shell duplicada em Python e React | FR-018 exige conteúdo sem JS, com conteúdo escolhido em runtime e sem Node no runtime | O prerender no build não conhece o perfil de runtime; o SSR com Node viola a stack aceita (research R1) |
| Scripts e cookies de terceiros em produção | Requisito explícito do usuário (Ads em breve) | "Medição sem cookies" própria não alimenta os lances do Ads (avaliação); exige ADR-008 |

## Estratégia de Testes

Prioridade: unitário → contrato/integração (pytest, TestClient) → E2E (Playwright) → manual (quickstart §5, só o que depende do Google real).

### Testes de contrato (travados)

- Arquivos: `frontend/tests/contracts/003-landing-seo-conversao.test.tsx` + `frontend/tests/contracts/fixtures/003-conversao.ts`. Trava em `.sdd/specs/003-landing-seo-conversao/contract-tests.lock` (5/5, runner `vitest`).
- Rodar: `npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx`
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 003-landing-seo-conversao` (e `-Slug 001-landing-institucional`, `-Slug 002-deploy-landing`).
- Saída vermelha confirmada em 2026-12-06 (stubs + LandingPage atual):

| Caso | Origem | Vermelho esperado |
| --- | --- | --- |
| C01 | US1/AC1+AC6, FR-001/002/003/004 | `AssertionError: expected 0 to be greater than 0` (sem CTA no cabeçalho) |
| C02 | US1/AC4+AC5+AC6+AC7, FR-005/006/007/008 | `Unable to find … role "link" and name /\(11\) 99999-9999/` (telefone sem tel:) |
| C03 | US2/AC1+AC2+AC5+AC6, FR-010/011/013, Constitution I | `expected null to be truthy` (sem aviso de cookies) |
| C04 | US2/AC3+AC4, FR-014/015 | `Expected container to be an Element … got null` (sem aviso para aceitar) |
| C05 | US2/AC7, FR-009, Constitution I | `Expected container to be an Element … got null` (sem aviso para aceitar) |

- Fora do contrato por orçamento: P3 (SEO) e gate/CSP no backend ficam no pytest obrigatório das fases (não travado), porque o adaptador aceita um runner por trava e o P1/P2 é o risco maior.

### Demais testes (escritos pelo executor)

- **Vitest unit:** `links.test.ts` (encode, sem mensagem, telHref 10/11/12/13 dígitos e inválido), `consent.test.ts` (expiração 183 dias, JSON inválido, futuro, storage indisponível), `publication.test.ts` (códigos novos espelhando Python).
- **pytest:** `test_seo.py` (shell contém os textos de FR-018, títulos h2 iguais aos literais de `LandingPage.tsx`, escape de `<script>` no conteúdo, JSON-LD válido e escapado, prévia sem canônico/OG/JSON-LD, robots/sitemap por estágio, telHref espelhado); `test_public_site.py` (rotas, `noindex` na prévia em `/privacidade`/`robots.txt`/`sitemap.xml`/404, CSP por estágio×medição, `measurement` nulo no JSON da prévia, index sem marcadores ainda 200); `test_release_gate.py` (códigos novos, alertas, CLI exit 0 com warning).
- **E2E prévia** (`conversion.spec.ts`, 3 larguras): CTAs, flutuante visível e sem cobrir o último conteúdo do rodapé (bounding boxes), zoom 200%, teclado, conteúdo com `javaScriptEnabled: false`.
- **E2E produção sintética** (`production/measurement.spec.ts`): registra requisições a domínios do Google (fulfill vazio para `googletagmanager.com`), zero antes do aceite e após recusa (SC-003), carga após aceite, cookies `_ga*`/`_gcl_*` removidos na revogação, aviso e flutuante sem sobreposição em 390 px.

### Comandos-base

```powershell
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<nome-novo>
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run build
# frontend/: npm.cmd run test:e2e ; npm.cmd run test:e2e:production
```

## Estado Atual

Status: implementada (39/39 tarefas; ativação e publicação fora desta entrega).

| Área | Estado |
| --- | --- |
| Modelo de dados (Python e TS) | Pronto: campos opcionais, códigos de bloqueio e alertas, gate com `warning:` |
| `links.ts` | Pronto (`whatsappUrl`, `telHref`) |
| Contratos 003 | 5/5 vermelhos pelo motivo esperado; trava íntegra |
| UI (CTAs, flutuante, rodapé) | Pronta e aprovada (Phase 2) |
| Medição: lógica (`consent`, `measurement`, `useMeasurement`), CSP, JSON da prévia, rota `/privacidade` | Pronto; sem ligação à página |
| Medição: aviso de cookies, rodapé, `PrivacyPage` | Pronto e aprovado (T039) |
| SEO no servidor (`seo.py`, `/robots.txt`, `/sitemap.xml`, `/privacidade`) | Pronto (Phase 4) |
| Ativação (IDs, Search Console, promoção) | Fora desta entrega (Invariante 12) |

## Riscos e Decisões

- Resolvido: **R-001 — Conflito com o contrato C01 da 001.** Decidido na spec: preservar. O H1 continua sendo o nome, e o botão de contato fica sem mensagem. A proposta local vai em `hero.tagline` e `seo.title`.
- **R-002 — Lista de domínios da CSP pode mudar no Google.** Constante única `MEASUREMENT_CSP` (research R3). Verificar o console em produção (quickstart §5). `report-to` fica fora de escopo; reavaliar se surgirem violações.
- Resolvido: **R-003 — Divergência entre shell Python e React.** O teste pytest compara os `h2` do shell com os literais de `LandingPage.tsx`; o E2E sem JS confere o conteúdo. Mover os textos fixos para o conteúdo é escopo da 004.
- Resolvido: **R-004 — Workspace travado da 002 usa `content/belotti.preview.json`.** Ele substitui `about`, `teamDescription`, `contact`, `teamImage`, `hero` e as imagens dos espaços, e exige `production_issues == []`, com mídia só em `media/test.*`. Por isso: (a) o conteúdo usa `seo.shareImage: null` (o OG usa `hero.poster`); (b) a coerência entre o endereço estruturado e `contact.address` é **alerta**; (c) o `privacy` e o `seo` da Belotti precisam ser válidos por si. Após cada mudança no conteúdo, rodar `pytest backend/tests/contracts`.
- **R-005 — Troca do shell pelo React.** Pequeno salto visual na primeira pintura. Mitigado com as mesmas classes de layout; em falha da API o shell é mantido.
- **R-006 — Medição só gera dados após promoção.** O domínio está na prévia (R-015 da 002), então a linha de base de 30 dias começa na primeira promoção com IDs.
- **R-007 — Aviso de privacidade não é parecer jurídico.** O texto vem da casa. O gate só exige campos preenchidos.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-06 | Phase 0 | Linha de base registrada; ADR-008 redigida como Proposta | Aceite expresso da ADR-008 (T001) |
| 2026-12-06 | Phases 4 e 5 | `seo.py`, rotas, marcadores no `index.html`, `seo` no conteúdo; imagem validada; docs e evidência; 55 pytest, 35 Vitest, E2E 21+48 | Nenhuma técnica |
| 2026-12-06 | Phase 3 (parcial) | ADR-008 aceita; `csp.py`, JSON da prévia sem IDs, `/privacidade`, hook e módulos de consentimento/medição, testes (43 pytest, 6 unit) | UI da medição (T019, T020, T023, T025) e contratos C03–C05 aguardam o gate T039 |
| 2026-12-06 | Phase 2 | CTAs de WhatsApp, flutuante, telefone, rodapé; correção de sobreposição com o controle do vídeo; 39+18 E2E, contratos C01/C02 verdes | Nenhuma |
| 2026-12-06 | Phase 1 | Modelos opcionais, regras e alertas em Python e TS; `links.ts`; 39 pytest e 24 Vitest verdes; travas íntegras | Nenhuma |

PRÓXIMO: `sdd-converge` na 003; depois, com autorização, aprovar o conteúdo com a casa e só então ativar (IDs, texto de privacidade, promoção).
## Arquivos Principais

- `backend/app/public_site.py`, `backend/app/release_gate.py` (regras e alertas)
- `frontend/src/features/landing/{publication.ts,links.ts,types.ts}`
- `frontend/tests/contracts/003-landing-seo-conversao.test.tsx` (travado)
- `.sdd/adr/ADR-008-medicao-conversao-consentimento-landing.md` (Proposta)
## Cuidados para Retomada

- O uff format pode reformatar arquivos de teste; rode uff format backend antes do uff check.
- Edição em lote por script PowerShell com aspas aninhadas falha; use a ferramenta Edit.

## Resultado Final

Convergida em 2026-12-06, após aceite formal do usuário ("Aceitamos formalmente tudo que foi feito, só vamos promover isso em uma outra feature [...] a feature de deploy"). **Preparada e não ativada**: medição desligada (`measurement: null`, IDs de GA4/Google Ads não informados), domínio ainda na prévia e nenhuma promoção.

**O que foi construído**
- **CTAs (US1):** botão de WhatsApp no cabeçalho, no topo e flutuante, com `contact.whatsappMessage`; telefone `tel:`; `hero.tagline`; "Acesso da equipe" só no rodapé. H1 e botão do contato preservados (contrato 001).
- **Medição com consentimento (US2, ADR-008, aceita):** `consent.ts`, `measurement.ts` (único módulo que conhece gtag), `useMeasurement.ts`, `CookieConsent`, `PrivacyPage`, `csp.py`, JSON da prévia sem `measurement`, rota `/privacidade`. Só produção com IDs e só após o aceite.
- **SEO (US3):** `seo.py` (head, shell, JSON-LD `LocalBusiness`, robots, sitemap) renderizado no lifespan, marcadores no `index.html`, rotas `/robots.txt` e `/sitemap.xml`. A prévia segue `noindex` e sem canônico, OG ou JSON-LD.
- **Gate e conteúdo:** campos opcionais em `site` (cobertos pelo hash do aceite), códigos que bloqueiam (`invalid-conversion-content`, `invalid-measurement`, `missing-privacy-notice`) e alertas (`measurement-disabled`, `seo-incomplete`, `seo-address-mismatch`). Conteúdo com `tagline`, `whatsappMessage`, `seo.*` (CEP 32015-610) e texto de privacidade padrão, aprovados pelo usuário em 2026-12-06. Exemplo de produção com `measurement` em `PREENCHER-DEPOIS` (o gate recusa de propósito); ativação documentada em `content/approvals/README.md`.

**Desvios em relação ao plano**
- `playwright.production.config.ts` gera a produção sintética no próprio arquivo; não há `global-setup.ts` (a configuração precisa existir antes do `webServer`).
- Legenda do vídeo com `padding-right: 80px` até 1320 px para o flutuante não cobrir "Pausar vídeo" (achado na revisão visual).
- Texto de privacidade padrão incluído no conteúdo a pedido do usuário (o plano o deixava `null`); provisório, sem CNPJ, não é parecer jurídico.
- O caso-limite "IDs sem privacidade não ativa a medição" da spec foi implementado como bloqueio da promoção (FR-017).
- Testes não travados ajustados (`team-access-notice`, `landing.spec`, `test_public_site`, `test_release_gate`, `test_seo`); nenhum arquivo travado foi alterado.

**Fica para a feature de deploy e para a casa:** perfil `content/belotti.production.json`, registro de aceite com `site-sha256` novo (o conteúdo mudou), IDs reais de GA4/Ads, promoção, e validação no Google real (quickstart §5). Riscos R-002, R-005, R-006 e R-007 permanecem abertos de propósito.