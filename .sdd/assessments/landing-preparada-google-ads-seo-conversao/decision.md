# Decide — Landing preparada para Google Ads, SEO e conversão

Data: 2026-12-06 · Fase: Decide · Slug: `landing-preparada-google-ads-seo-conversao`
Entrada: [problem.md](problem.md) (sem `explora.md`: a evidência veio direto do código).

## Veredito: **go**

Recomendação: dividir em **duas features**. A técnica entra primeiro, para estar pronta antes da primeira campanha. A de conteúdo segue o ritmo de aprovação da casa.

## Scorecard

| Critério | Avaliação | Justificativa |
|---|---|---|
| Validade do problema | **strong** | Lacunas verificadas no código (SPA sem conteúdo no HTML, sem JSON-LD/robots/sitemap, CSP bloqueia medição, CTA só no fim). O usuário confirmou que o Ads começa em breve. |
| Força da evidência | **adequate** | A evidência técnica é forte. Não há dado próprio de comportamento de visitantes (sem linha de base), e o impacto de cold start e conteúdo na conversão é `ASSUMPTION`. |
| Valor vs. custo de inação | **strong** | Pagar Ads sem medir conversão impede otimizar lances e saber o retorno. O custo de inação começa no primeiro clique pago. |
| Viabilidade / apetite | **adequate** | As mudanças técnicas são pequenas e ficam no stack atual (FastAPI injeta HTML, como já faz com title). GA4 é gratuito. As dependências reais são o conteúdo aprovado pela casa (depoimentos com autorização escrita, preço) e o texto de privacidade/LGPD. |
| Fit estratégico | **adequate** | Contraria um non-goal da spec 001 (rastreamento) por decisão nova e explícita do usuário. Roda em paralelo ao login Google. A 002 (deploy) ainda está em execução (19/24) e sem promoção para produção. |

`unknown` reconhecidos (não bloqueiam o go, mas entram como perguntas em aberto): existência do **Perfil da Empresa no Google**, **dados do controlador para o aviso de privacidade** e **prazo de aprovação do conteúdo novo** pela casa.

## Respostas às perguntas de origem

1. **Google Ads e SEO de forma fácil?** Não. Ads: zero preparação (sem tag, sem evento de conversão, CSP bloqueando). SEO: só title e description; o conteúdo depende de JavaScript, não há dados estruturados de negócio local, `robots.txt`, `sitemap.xml`, Open Graph nem favicon, e o title não tem palavra-chave ("casa de repouso em Contagem").
2. **Pronta para converter?** Parcialmente. O canal está certo: WhatsApp, sem formulário. Mas o único botão está no fim da página, não existe CTA fixo no celular, o telefone não é clicável e a mensagem não vem pré-preenchida. Faltam as respostas que a família procura antes de chamar: serviços, preço, rotina, prova social.
3. **Estrutura focada em conversão?** Não. É uma "apresentação institucional": a ordem conta a história da casa, mas não conduz à ação. "Acesso da equipe" no cabeçalho concorre com o CTA.

### O que mudaria (one-page reforçada, por ordem de impacto)

1. **Medição com consentimento:** banner de cookies + Consent Mode, GA4 e evento de conversão do Ads em todo clique `wa.me` e `tel:`, e CSP aberta só para os domínios do Google necessários.
2. **CTA sempre à mão:** o hero passa a abrir o WhatsApp direto (não a âncora); botão fixo de WhatsApp/ligar no celular; mensagem pré-preenchida ("Olá, vim pelo site e gostaria de informações sobre…"); `tel:` clicável; CTA repetido após cada bloco de convencimento.
3. **Hero com proposta de valor:** H1 orientado à busca (ex.: "Casa de repouso em Contagem com cuidado humanizado", com o nome em destaque), subtítulo com os 3 serviços e 3 selos rápidos (desde 2016 · enfermagem · Contagem/N. Sra. do Carmo).
4. **Nova ordem das seções:** Hero → **Serviços** (moradia permanente, temporária, diária, cada um com CTA e mensagem própria) → Como cuidamos (equipe) → Por dentro da casa → **Depoimentos** (+ nota do Google, se houver) → Quem está à frente → **FAQ** (visitas, rotina, saúde, documentos, **faixa de preço**) → Contato/mapa + CTA final.
5. **SEO técnico:** conteúdo principal no HTML servido (injeção server-side no FastAPI ou prerender no build), title/description com palavra-chave local, JSON-LD `LocalBusiness` (endereço, telefone, horário, geo), Open Graph para compartilhamento no WhatsApp, canonical no domínio próprio, `robots.txt`, `sitemap.xml` e favicon.
6. **Remover ruído:** tirar "Acesso da equipe" do cabeçalho até o login existir (fica no rodapé).
7. **Velocidade na página paga:** avaliar o custo do vídeo do hero no LCP móvel e o cold start com mínimo 0 (ADR-007). O login vai restaurar o mínimo 1 de qualquer forma.

Fora do código, mas essencial: criar/verificar o **Perfil da Empresa no Google** e pedir avaliações. Para "casa de repouso + cidade", o pacote local do Maps costuma receber mais cliques que o site (`ASSUMPTION`).

## Abordagens candidatas

| # | Abordagem | Prós | Contras |
|---|---|---|---|
| A | **Duas features: 003 técnica (SEO, CTA, medição e consentimento) → 004 conteúdo de conversão (serviços, depoimentos, FAQ, preço)** | A 003 não depende de aprovação de conteúdo e fica pronta antes do Ads; a 004 anda no ritmo da casa | Duas rodadas de spec/aceite |
| B | Uma feature única com tudo | Uma só aprovação | Fica travada pelo conteúdo (precedente: a foto da Daiane segue pendente) e o Ads começaria sem medição |
| C | Só a tag de conversão, o mínimo antes do Ads | Rápido | Mede uma página que converte mal; SEO intocado |

**Recomendada: A.**

## Se go — Handoff para `sdd-specify`

- **Problema:** a landing é institucional, não mede conversões e tem SEO técnico mínimo, e o Google Ads começa em breve.
- **Feature 003 (proposta: `003-landing-seo-conversao`):** conteúdo indexável sem JS, metadados (title/description com palavra-chave local, OG, canonical), JSON-LD `LocalBusiness`, `robots.txt`/`sitemap.xml`/favicon (produção indexável, prévia mantém `noindex`), CTA de WhatsApp no hero e fixo no celular com mensagem pré-preenchida, `tel:` clicável, "Acesso da equipe" só no rodapé, banner de consentimento + GA4 + conversão do Ads em cliques `wa.me`/`tel:`, CSP atualizada, aviso de privacidade.
- **Feature 004 (proposta: `004-landing-conteudo-conversao`):** seções de serviços, depoimentos (com autorização escrita), FAQ e faixa de preço, nova ordem das seções. Conteúdo entra no `site` JSON (modelos Pydantic + `types.ts` + regras de publicação em sincronia).
- **Escopo fora:** páginas por serviço, formulário/leads, gestão das campanhas, blog, outras redes de anúncio.
- **Métricas:** cliques no WhatsApp ÷ sessões por origem (linha de base de 30 dias, meta depois); conversão atribuída no Ads; indexação e consulta "casa de repouso Contagem" no Search Console; Rich Results sem erro; Lighthouse SEO ≥ 95 e LCP móvel ≤ 2,5 s (a confirmar no plano); E2E prova que nenhuma tag dispara sem consentimento.
- **Restrições do repositório:** os contratos da 001 são hash-locked (criar contratos novos na 003, sem editar os da 001); manter Python e TS em sincronia; o gate de produção (`release_gate.py`) deve validar os novos campos; teto de custo de R$ 150/mês; `/healthz` intocado.
- **Perguntas em aberto:**
  1. A casa tem Perfil da Empresa no Google? Quem cria/verifica?
  2. Quem fornece os IDs de GA4/Google Ads e quem administra as contas?
  3. Texto do aviso de privacidade/cookies: dados do controlador (razão social/CNPJ, contato) e quem aprova.
  4. Tag direta (gtag) ou Google Tag Manager? GTM facilita o marketing, mas exige CSP mais ampla. Decidir no plano, possivelmente com ADR por mudar a postura de segurança (terceiros + cookies).
  5. Precisa revisar a ADR-007 (mínimo 0) antes do login, por causa do Ads? Ou basta medir o cold start?
  6. Faixa de preço exibida como "a partir de" ou só no FAQ? Exige aceite formal da casa.
  7. A palavra-chave principal e as cidades atendidas (só Contagem ou também BH/região) ficam a confirmar com a casa.

## Backlog

A ideia não veio de `## Ideias Futuras` em `.planning/backlog.md`, então não há entrada a remover.
