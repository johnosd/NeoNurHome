# Define — Landing preparada para Google Ads, SEO e conversão

Data: 2026-12-06 · Fase: Define · Slug: `landing-preparada-google-ads-seo-conversao`

## Perguntas de origem

1. A landing está preparada para Google Ads e SEO de forma fácil?
2. A landing está pronta para converter visitantes em clientes?
3. A estrutura do site está focada em conversão? O que mudaria?

## Diagnóstico do estado atual (evidência no código)

| Área | Estado | Evidência |
|---|---|---|
| Escopo aprovado | Rastreamento, pixels e campanhas de aquisição são **non-goal** explícito; não há meta de conversão | `.sdd/specs/001-landing-institucional/spec.md:37`, `:146` |
| Renderização | SPA: o HTML servido tem só `<title>`, `description` e "Carregando…". Todo o texto chega via `fetch('/api/public/site')` + React | `frontend/index.html`, `frontend/src/main.tsx` |
| Title/description | Title = só o nome ("Casa de Repouso Belotti"); description = `institution.summary` | `backend/app/main.py:66-75` |
| Dados estruturados | Nenhum JSON-LD (`LocalBusiness`/`NursingHome`), Open Graph, canonical, favicon | `frontend/index.html`; `frontend/public/` sem arquivos na raiz |
| robots/sitemap | `/robots.txt` e `/sitemap.xml` inexistentes; só `/assets`, `/brand`, `/media`, `/fonts` são montados | `backend/app/main.py:132-134` |
| Medição | Nenhuma tag. CSP `script-src 'self'; connect-src 'self'; img-src 'self'` bloquearia GA4/Google Ads | `backend/app/main.py:98-103` |
| CTA | Hero leva a `#contato` (âncora no fim da página); único botão de WhatsApp está no rodapé da página; sem CTA fixo no celular; telefone sem `tel:`; link `wa.me` sem mensagem pré-preenchida | `LandingPage.tsx:97-100`, `ContactSection.tsx:78-86` |
| Proposta de valor | H1 = nome da casa (sem "casa de repouso em Contagem"); serviços (moradia permanente, temporária, diária) só citados dentro do parágrafo "about" | `LandingPage.tsx:95`, `content/belotti.preview.json:9` |
| Prova social / objeções | Sem depoimentos, avaliações, FAQ, preço de referência, diferenciais (enfermagem, rotina, visitas) | `LandingPage.tsx` |
| Ruído | Botão "Acesso da equipe" no cabeçalho (só abre aviso "em preparação") concorre com o CTA | `TeamAccessNotice.tsx` |
| Performance | Produção com mínimo 0 instâncias (cold start na 1ª visita) e vídeo no hero — afeta experiência da página de destino do Ads (ASSUMPTION sobre impacto no Índice de Qualidade) | `ADR-007` §1, `HeroMedia.tsx` |

Pontos fortes a preservar: HTML semântico e acessível, mobile testado em 390/768/1440, mapa incorporado, WhatsApp como canal único (baixo atrito para o público), conteúdo real da casa, domínio próprio (`cd851f7`).

**Resposta curta às perguntas:** (1) Não — SEO técnico mínimo e zero preparação para Ads, por decisão de escopo da 001. (2) Parcialmente — o canal é certo (WhatsApp), mas o caminho até ele é longo e falta convencimento. (3) A estrutura é institucional ("apresentação"), não de conversão.

## Problem Statement

A landing foi construída como apresentação institucional, sem medição e com o único contato no fim da página. Se a casa começar a pagar por cliques no Google Ads, não saberá quais anúncios geram conversas no WhatsApp, e parte dos visitantes pagos sairá antes de chegar ao contato.

## Usuários / partes afetadas

- **Famílias que procuram casa de repouso em Contagem/BH** (decisores, em geral filhos/as adultos/as no celular, com urgência e dúvidas de custo e confiança): precisam achar a casa na busca, confiar e falar rápido.
- **Gestão da Casa Belotti (Douglas/Daiane)**: vai pagar o Ads e precisa saber o retorno.
- **Equipe de desenvolvimento**: precisa abrir a CSP e o escopo da 001 sem quebrar contratos, gate de publicação e LGPD.

## Decisões do usuário nesta fase (06/12/2026)

- Google Ads **em breve**.
- Conversão principal: **clique no WhatsApp**.
- Rastreamento: **GA4/Google Ads com consentimento** (banner de cookies + Consent Mode).
- Estrutura: **one-page reforçada** (sem páginas de serviço separadas por ora).
- Conteúdo que a casa consegue fornecer: **depoimentos de familiares, detalhes dos serviços, FAQ, faixa de preço**.
- Perfil da Empresa no Google: **desconhecido / possivelmente inexistente**.
- Meta numérica: **definir após 30 dias de linha de base**.
- Prioridade: **em paralelo** ao login Google.

## Goals

1. Medir a conversão "clique no WhatsApp" (GA4 + conversão do Google Ads), respeitando o consentimento do visitante.
2. SEO técnico básico: conteúdo indexável sem depender de JS, title/description com palavra-chave local, JSON-LD de negócio local, Open Graph, canonical, `robots.txt`, `sitemap.xml`, favicon.
3. Reestruturar a one-page para conversão: CTA de WhatsApp visível desde o primeiro scroll e fixo no celular, mensagem pré-preenchida, `tel:` clicável, H1/subtítulo com a proposta de valor.
4. Novas seções com conteúdo aprovado: serviços, diferenciais, depoimentos, FAQ, faixa de preço.
5. Página de destino rápida para o tráfego pago.

## Non-Goals

- Páginas separadas por serviço/palavra-chave (decisão: one-page reforçada).
- Formulário de contato ou armazenamento de leads (spec 001 FR-009 continua válida).
- Criação/gestão das campanhas no Google Ads, verba e palavras-chave (operação de marketing, fora do código).
- Blog/marketing de conteúdo, Meta Pixel ou outras redes de anúncio.
- Chat, agendamento online ou CRM.

## Success Metrics

- Taxa de conversão (cliques no WhatsApp ÷ sessões) medida por origem (orgânico/pago); **linha de base em 30 dias** após a publicação, meta definida depois.
- Conversão do Google Ads registrada e atribuída a campanha/palavra-chave.
- Página indexada no Google com título e snippet corretos; resultado aparece para "casa de repouso Contagem" (posição a acompanhar no Search Console).
- Rich Results Test sem erros no JSON-LD; Lighthouse SEO ≥ 95 e LCP móvel ≤ 2,5 s no domínio de produção (ASSUMPTION de meta, a confirmar no plano).
- Nenhuma tag de medição dispara antes do consentimento (verificável em E2E).

## Cost of Inaction

Com o Ads ligado nesse estado, a verba é gasta sem saber o que converte e sem como otimizar os lances. Na busca orgânica, a casa fica com um snippet pobre e sem presença rica no resultado local. Visitantes que chegam com dúvidas de preço, rotina e confiança e não encontram respostas tendem a voltar ao Google e procurar outra casa (ASSUMPTION, comportamento comum no segmento, sem dado próprio).
