# Handoff — 003-landing-seo-conversao

## Contexto

- Repositório `J:\NeoNurHome` (use o drive **J maiúsculo** no Vitest), branch `main`, com várias mudanças da 001/002 ainda não commitadas (ver `git status`). Não reverter nada que não seja desta feature.
- Stack: FastAPI (Python 3.14) servindo o build Vite/React 19 numa imagem única, atrás do Firebase Hosting.
- Próximo comando: `/sdd-execute 003-landing-seo-conversao`. Backlog: **Planejada** (0/37 tasks).
- Arquivos alterados ou criados pelo plano: `frontend/src/features/landing/types.ts` (campos opcionais novos) e os stubs listados abaixo.

- **Preparar, não ativar (decisão do usuário):** a entrega não liga SEO nem medição. Conteúdo com `measurement: null`, sem IDs reais, sem Search Console, sem mexer no Hosting, sem promover. Ativar é passo posterior e exige autorização expressa (plan, Invariante 12).

- **Mostrar antes de aplicar (regra do usuário):** nenhuma mudança de estrutura visual é aplicada sem antes mostrar a maquete antes/depois (390 e 1440 px) e receber aprovação. Gates T038 (Phase 2) e T039 (Phase 3). Ver `.planning/memory/estrutura-visual-aprovacao.md`.

## O que a feature entrega

- **P1 (US1):** CTAs de WhatsApp com mensagem no topo ("Falar no WhatsApp"), no cabeçalho ("WhatsApp") e flutuante (`aria-label` "Abrir conversa no WhatsApp"); telefone `tel:`; `hero.tagline`; "Acesso da equipe" **só no rodapé**. O H1 **continua** sendo o nome, e o botão "Conversar pelo WhatsApp" da seção de contato **continua sem mensagem** (decisão do usuário para preservar o contrato C01 da 001).
- **P2 (US2):** GA4 + conversão do Ads por gtag.js direto, só em produção com `site.measurement`, só após "Aceitar" (modo básico). Escolha em `localStorage` por 183 dias, "Preferências de cookies" e `/privacidade`. Mede **só** o clique no WhatsApp. Sem medição na prévia.
- **P3 (US3):** shell e head (canônico, OG, ícone, JSON-LD `LocalBusiness`) renderizados em Python no lifespan; `robots.txt` e `sitemap.xml`. A prévia continua `noindex` e sem canônico, OG ou JSON-LD.

## Leitura obrigatória, em ordem

1. `spec.md`: requisitos FR-001–026, decisões da entrevista e o que ficou fora (004, cold start, GTM).
2. `plan.md`: invariantes 1–11, Constitution Check (I e III condicionados à ADR-008), riscos R-001–R-007.
3. `tasks.md`: fases 0–5. **T001 (ADR-008) é gate da Phase 3.**
4. `data-model.md`: campos, limites, códigos de bloqueio e de alerta.
5. `contracts/http-surface.md`: rotas, cabeçalhos, CSP e marcadores do `index.html`.
6. `logic/links.md`: URLs, nomes acessíveis e `telHref`.
7. `logic/consent-measurement.md`: hook, ordem do gtag, idempotência, listener e revogação.
8. `logic/server-rendered-page.md`: `seo.py`, shell, head, JSON-LD e troca pelo React.
9. `research.md`: o porquê de SSR em Python, de gtag sem GTM e da lista da CSP.
10. `quickstart.md`: comandos, cenários e itens pós-publicação.
11. `.planning/memory/constitution.md`.

## Testes de contrato

- `frontend/tests/contracts/003-landing-seo-conversao.test.tsx` (5 casos: C01/C02 na Phase 2, C03/C04/C05 na Phase 3) e `frontend/tests/contracts/fixtures/003-conversao.ts`. **Travados, não editar.**
- Rodar: `npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx`.
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 003-landing-seo-conversao`.
- Esta feature pode quebrar outras travas: **001** (`frontend/tests/contracts/001-landing-institucional.test.tsx`, C01/C02) e **002** (`backend/tests/contracts/test_002_deploy_landing.py`). Verificar as três travas em toda fase.

## Stubs criados (ponto de partida, não travados)

- `frontend/src/features/landing/links.ts`: `whatsappUrl`, `telHref` lançam `not implemented`.
- `frontend/src/features/consent/consent.ts`: `readConsent`, `writeConsent`, `CONSENT_MAX_AGE_DAYS = 183`.
- `frontend/src/features/consent/measurement.ts`: `startMeasurement`, `stopMeasurement`.
- `frontend/src/features/consent/CookieConsent.tsx`: props `onAccept`/`onReject`; retorno `never` provisório, que deve virar JSX.
- `frontend/src/features/landing/types.ts`: forma final. Os campos novos ficam **opcionais**, porque a fixture travada da 001 não os tem.

## Armadilhas já mapeadas

- **001 C01:** só um link pode ter o nome exato "Conversar pelo WhatsApp" (`getByRole`); o H1 tem de ser exatamente `institution.name`; o link de navegação "Contato" continua `#contato`.
- **001 C02:** sem número, **nenhum** link com "whatsapp" no nome. O CTA do topo vira "Falar com a casa" → `#contato`, e o flutuante não renderiza.
- **002 `test_fr006`:** o workspace lê `content/belotti.preview.json`, substitui contact/imagens/textos e espera `production_issues == []` com mídia só em `media/test.*`. Logo: `seo.shareImage` da Belotti = `null`; a coerência de endereço é **alerta** (`seo-address-mismatch`); `privacy`/`seo` da Belotti precisam ser válidos. Rode `pytest backend/tests/contracts` após mexer no conteúdo.
- **002:** o `index.html` sintético não tem `<!--app-head-->` nem `<!--app-shell-->`; `/` precisa responder 200 assim mesmo. `production_issues` não muda de assinatura; alertas vão em `production_warnings`.
- **`publication_issues` faz `.strip()` em todos os valores de `Institution`:** não adicione campo opcional ali (a tagline fica em `hero`).
- **gtag precisa empurrar `arguments`**, não array. O C04 conta via `Array.from`.
- **Sem estado de módulo em `measurement.ts`:** os testes limpam `window.dataLayer` e os `<script>` entre casos. A idempotência é pelo seletor `script[data-measurement="gtag"]`.
- **O listener é removido no unmount:** o C04 remonta e espera exatamente 1 conversão por clique. **Nunca** usar `preventDefault`: o C04 exige `fireEvent.click(...) === true`.
- **Ignorar o consentimento salvo na prévia e com `measurement` nulo** (C05).
- **CSP sem `'unsafe-inline'`:** nada de script inline, nem para o gtag. O JSON-LD (`application/ld+json`) não é executável e fica de fora.
- **Playwright padrão grava em `.sdd/specs/001-landing-institucional/e2e-results.json`:** rodar o E2E de prévia altera a evidência da 001. O config de produção novo deve gravar na pasta da 003.
- **pytest no Windows:** use um `--basetemp` novo a cada execução.
- **Conteúdo provisório:** tagline, mensagem, seo e privacy são textos provisórios até o aceite da casa. Não usar IDs reais de GA4/Ads em conteúdo ou testes. Mudanças em `site` mudam o hash do aceite.

## Pendências do Analyze

- A1 (MEDIUM): FR-002 "não cobrir conteúdo" é inevitável em parte para um botão fixo. A interpretação adotada é não cobrir o fim da página nem controles do rodapé, além de ter alvo pequeno no canto (T015). Confirmar visualmente na revisão de 390 px.
- A2 (LOW): o Edge Case da spec diz "produção não ativa a medição" e o FR-017 diz "promoção bloqueada" para IDs sem aviso de privacidade. O plano segue o FR-017 (bloqueia). Ajustar o texto do edge case no converge, se o usuário preferir.
- A3 (LOW): `*.analytics.google.com` na CSP é `ASSUMPTION` (research R3); confirmar no console de produção.
- A4 (MEDIUM): textos de SEO, mensagem e privacidade dependem da aprovação da casa, e o CEP é desconhecido (`postalCode: null`). Não bloqueia a execução; bloqueia a publicação.

## Gate de pronto

- Contratos 003 5/5 verdes; travas 001, 002 e 003 íntegras.
- `npm.cmd --prefix frontend run typecheck`, `lint`, `test`, `build`, `publication:check`; pytest (basetemp novo); `ruff check` e `ruff format --check`.
- E2E: `npm.cmd run test:e2e` e `npm.cmd run test:e2e:production` (a partir de `frontend/`).
- Imagem: build, `smoke-image.py` em 18881 e gate na imagem.
- Revisão visual em 390/768/1440 e zoom 200%.
- Docs no Polish (T034): CLAUDE.md, README, `content/approvals/README.md`, backlog, nota de memória.
- Validação no Google real (Rich Results, GA4 Tempo real, Lighthouse, Search Console) é **pós-publicação**, registrada à parte. Não é gate da conclusão técnica.
