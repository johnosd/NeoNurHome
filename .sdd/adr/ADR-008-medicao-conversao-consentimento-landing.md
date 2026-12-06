# ADR-008: Medição de conversão com consentimento na landing pública

## Status

**Aceita** em 2026-12-06, por declaração expressa do usuário ("Aceito") na conversa de execução da feature `003-landing-seo-conversao` (gate T001).

Relaciona-se com a [ADR-007](ADR-007-publicacao-landing-previa-por-link.md) (landing pública, prévia por link) e com a spec 001, cujo non-goal de rastreamento é revogado só para a medição descrita aqui.

## Data

2026-12-06

## Contexto

A Casa Belotti vai anunciar no Google Ads. Sem medir o clique no WhatsApp, a casa não sabe o que converte e o Ads não consegue otimizar lances. A landing foi construída sem terceiros: CSP `script-src 'self'`, sem cookies, sem rastreamento (spec 001). Medir exige scripts do Google, cookies de medição e, portanto, uma decisão de privacidade (LGPD) e de segurança (CSP), que altera a postura aprovada para a landing pública.

Restrições: sem dados pessoais no servidor; teto de custo de R$ 150/mês; Constitution I (privacidade) e II (fronteiras com fornecedores); a entrega desta fase **prepara** a medição e não a ativa (plan, Invariante 12).

## Decisão

1. **Tag Google direta (gtag.js), sem Google Tag Manager e sem script inline.** O código fica no bundle e é isolado em `frontend/src/features/consent/measurement.ts`, único módulo que conhece Google, gtag e IDs.
2. **Modo básico de consentimento:** nenhum script, cookie ou requisição ao Google antes do "Aceitar" nem após o "Recusar". Não se usa Consent Mode avançado.
3. **Só em produção e só com IDs configurados.** Na prévia, ou sem `site.measurement`, não há aviso, preferências nem script. Os IDs são conteúdo versionado (`site.measurement`), passam pelo gate e pelo hash do aceite; não são segredo nem variável de ambiente.
4. **Uma conversão:** clique em qualquer link `https://wa.me/…`, enviado como `whatsapp_click` (GA4) e `conversion` (Ads), sem atrasar nem impedir a abertura do WhatsApp. Nenhum outro clique é medido.
5. **Escolha do visitante em `localStorage`** (`belotti-consent-v1`), válida por 183 dias, nunca enviada ao servidor. "Preferências de cookies" no rodapé permite rever; revogar remove os cookies `_ga*` e `_gcl_*`.
6. **CSP:** inalterada na prévia e em produção sem medição. Em produção com medição, soma uma constante única de domínios do Google (research R3 da 003), sem `'unsafe-inline'` e sem `'unsafe-eval'`.
7. **Página `/privacidade`** com o aviso aprovado pela casa; produção com IDs e sem aviso completo é **bloqueada** pelo gate.

## Alternativas Consideradas

- **Google Tag Manager com nonce.** Rejeitada: exige script inline e CSP mais ampla, e permite ao marketing injetar scripts fora do controle de versão e do gate.
- **Consent Mode avançado (tag carrega com tudo negado).** Rejeitada: gera tráfego a terceiros sem aceite e é mais difícil de provar na LGPD; o ganho de modelagem não justifica agora.
- **Medição própria sem cookies (contagem no backend).** Rejeitada: não alimenta o lance automático do Ads nem atribui a campanha.
- **Cookie próprio para a escolha.** Rejeitada: trafega em toda requisição sem necessidade; `localStorage` basta.
- **Não medir.** Rejeitada: contraria a decisão do usuário de anunciar e perde o retorno do investimento.

## Consequências

### Positivas

- Retorno do Ads mensurável com consentimento comprovável por teste automatizado (zero requisições antes do aceite).
- Terceiros isolados em um módulo e em uma constante de CSP; fácil de remover.
- Nenhuma dependência nova nem custo de infraestrutura.

### Negativas

- A landing deixa de ser 100% sem terceiros em produção quando houver medição (apenas após aceite).
- Visitantes que recusam não são medidos (perda de dados aceita no modo básico).
- A lista de domínios da CSP pode mudar no Google e exige acompanhamento (R-002 da 003).
- O texto de privacidade vem da casa e não é parecer jurídico.

### Caminho de Migração / Evolução Futura

- Revisar se a medição passar a incluir outras redes, remarketing ou GTM.
- Revisar quando o login e dados internos existirem: a medição não pode alcançar páginas autenticadas.
- Reavaliar o modo avançado se a perda de conversões de quem recusa for relevante e a casa aceitar o tráfego pré-consentimento.
