# Feature Specification: Landing com SEO técnico, CTA de WhatsApp e medição de conversão com consentimento

**Feature Branch:** `003-landing-seo-conversao`  
**Created:** 2026-12-06  
**Status:** Convergida

## Context

A landing da 001 foi construída como apresentação institucional. Ela não mede conversões, tem SEO técnico mínimo e oferece o único botão de contato no fim da página. A Casa Belotti vai anunciar no Google Ads em breve. A avaliação [`landing-preparada-google-ads-seo-conversao`](../../assessments/landing-preparada-google-ads-seo-conversao/decision.md) deu veredito `go` com duas features: esta (003, técnica) e a futura 004 (conteúdo de conversão: serviços, depoimentos, FAQ, preço).

Esta feature **revoga, para a produção, o non-goal da 001** sobre "rastreamento de visitantes, pixels de marketing ou campanha de aquisição" (`001/spec.md`). A revogação vale só para a medição descrita aqui, com consentimento. Os demais requisitos e os testes de contrato da 001 continuam válidos e não podem ser alterados.

## Scope

### Included

- CTA de WhatsApp direto no topo da página e botão flutuante de WhatsApp em todas as larguras, com mensagem pré-preenchida configurável.
- Telefone exibido como link de ligação clicável.
- Proposta de valor local ("casa de repouso em Contagem", com menção à região de BH) no subtítulo do topo, no título da aba e na descrição para buscadores.
- "Acesso da equipe" removido do cabeçalho, mantido só no rodapé. O cabeçalho passa a ter o CTA de WhatsApp.
- SEO técnico: conteúdo principal legível sem executar JavaScript, título e descrição com palavra-chave local, dados estruturados de negócio local, metadados de compartilhamento, endereço canônico, `robots.txt`, `sitemap.xml` e favicon.
- Medição em produção: GA4 e conversão do Google Ads no clique de WhatsApp, condicionadas ao consentimento do visitante.
- Aviso de cookies (aceitar/recusar), link permanente para rever a escolha e página `/privacidade`.
- Regras de publicação para os novos campos e para a ativação da medição.

### Out of Scope

- Seções de serviços, depoimentos, FAQ, faixa de preço e nova ordem das seções (feature 004).
- Páginas separadas por serviço ou palavra-chave.
- Formulário de contato ou armazenamento de leads (001 FR-009 continua válido).
- Medição de outros cliques (ligação, mapa, Instagram) ou de rolagem/tempo na página.
- Carregar tags do Google antes do consentimento (Consent Mode avançado).
- Medição na prévia de validação.
- Criação e gestão das contas e campanhas de GA4/Google Ads, verba e palavras-chave.
- Criação ou verificação do Perfil da Empresa no Google.
- Espera de inicialização na primeira visita (mínimo 0 instâncias, ADR-007): aceita até a feature de login.
- Meta Pixel ou outras redes de anúncio, blog, chat, CRM.
- Alterar o H1 ou o destino do botão "Conversar pelo WhatsApp" da seção de contato (contrato C01 da 001).

## Clarifications

### Sessão 2026-12-06

Origem: avaliação `landing-preparada-google-ads-seo-conversao` (Google Ads em breve; conversão = clique no WhatsApp; GA4/Ads com consentimento; one-page reforçada; em paralelo ao login).

- Q: Como as tags se comportam antes da resposta ao aviso de cookies? → A: Nenhum script do Google carrega antes do "Aceitar" (modo básico).
- Q: Quais cliques são medidos? → A: Só o clique no WhatsApp (de qualquer botão), como evento GA4 e conversão do Ads.
- Q: Onde fica o aviso de privacidade? → A: Página `/privacidade`, com link no aviso e no rodapé, mais o link "Preferências de cookies" para rever a escolha.
- Q: A medição funciona na prévia? → A: Não. Só em produção; a prévia não carrega tags nem mostra o aviso.
- Q: Como aparece o botão fixo de WhatsApp? → A: Botão flutuante em todas as larguras.
- Q: Qual região mirar? → A: Contagem como foco, citando a região de BH. O texto final depende da aprovação da casa.
- Q: O que muda no H1? → A: Inicialmente, H1 com a proposta. Revisto na pergunta sobre o contrato: ver abaixo.
- Q: Qual mensagem pré-preenchida? → A: Texto único configurável no conteúdo, aprovado pela casa.
- Q: E se a produção for publicada sem os IDs de GA4/Ads? → A: Publica sem medir (sem aviso de cookies e sem tags); o gate de promoção emite alerta, não bloqueia.
- Q: O que fazer com "Acesso da equipe"? → A: Só no rodapé; revisto na feature de login.
- Q: Tratar a espera na primeira visita (mínimo 0)? → A: Não; fora de escopo até o login.
- Q: Por quanto tempo vale a escolha de cookies? → A: 6 meses; depois disso, o aviso volta.
- Q: (Após o plano) O que esta entrega ativa? → A: **Nada é ativado agora; tudo fica preparado.** Sem IDs de GA4/Ads no conteúdo (medição desligada), sem envio ao Search Console, sem cadastro em ferramentas do Google, e o domínio continua na prévia (`noindex`). A ativação de SEO e medição é um passo operacional posterior, que exige autorização expressa do usuário.
- Q: O contrato C01 da 001 exige H1 = nome da instituição e o botão "Conversar pelo WhatsApp" apontando para `wa.me/<número>` sem mensagem. Como conciliar? → A: Preservar o contrato. O H1 continua sendo o nome (que já contém "casa de repouso"); a proposta local vai no subtítulo e no título da aba. A mensagem pré-preenchida vale para o CTA do topo, do cabeçalho e o botão flutuante; o botão da seção de contato mantém o destino atual.

## User Scenarios & Testing

### User Story 1 - Família fala com a casa pelo WhatsApp de qualquer ponto da página (Priority: P1)

Como familiar que procura uma casa de repouso em Contagem, quero entender logo no topo o que a casa oferece e onde fica, e abrir o WhatsApp em qualquer momento da leitura com uma mensagem já escrita, para pedir informações sem procurar o contato.

**Independent Test:** Com um número válido configurado, abrir a página em 390, 768 e 1440 px e verificar: subtítulo com a proposta local; CTA do topo e botão flutuante abrem o WhatsApp do número oficial com a mensagem configurada; telefone abre ligação; "Acesso da equipe" ausente do cabeçalho e presente no rodapé. Entrega valor sem contas de marketing nem SEO.

**Acceptance Scenarios:**

1. **Given** número válido e mensagem configurada, **When** a família ativa o CTA do topo, o CTA do cabeçalho ou o botão flutuante, **Then** abre a conversa com o número oficial e o texto configurado pré-preenchido.
2. **Given** número válido e nenhuma mensagem configurada, **When** ativa qualquer CTA de WhatsApp, **Then** abre a conversa com o número oficial, sem texto.
3. **Given** a página em qualquer largura e posição de rolagem, **When** a família a percorre até o rodapé, **Then** o botão flutuante permanece visível, não cobre texto, links ou outros controles, e o fim da página continua acessível.
4. **Given** um telefone oficial configurado, **When** a família ativa o telefone na seção de contato, **Then** o aparelho inicia uma ligação para esse número.
5. **Given** número ausente ou inválido (prévia), **When** a página é exibida, **Then** nenhum link de WhatsApp existe (nem flutuante, nem no topo); o CTA do topo leva à seção de contato, que informa a pendência (001 C02).
6. **Given** o cabeçalho em qualquer largura, **When** exibido, **Then** contém o CTA de WhatsApp e não contém "Acesso da equipe", que continua no rodapé.
7. **Given** o topo da página, **When** exibido, **Then** o H1 é o nome da instituição e o subtítulo traz a proposta local aprovada (ex.: casa de repouso em Contagem e região de BH).

### User Story 2 - Casa mede quantas conversas o site e os anúncios geram, com consentimento (Priority: P2)

Como gestão da Casa Belotti, quero saber quantos visitantes abrem o WhatsApp e de qual origem (orgânica ou anúncio), para avaliar o retorno do Google Ads. Como visitante, quero decidir se aceito cookies de medição e poder mudar de ideia.

**Independent Test:** Em produção com IDs de teste configurados, verificar: antes da escolha, nenhuma requisição a domínios do Google de medição; após "Recusar", nenhuma; após "Aceitar", as tags carregam e um clique no WhatsApp gera exatamente um evento de conversão. Na prévia e em produção sem IDs, não há aviso nem tags.

**Acceptance Scenarios:**

1. **Given** produção com IDs configurados e visitante sem escolha registrada, **When** a página abre, **Then** o aviso de cookies aparece com "Aceitar" e "Recusar" de mesmo destaque e link para `/privacidade`, sem bloquear a leitura nem os CTAs, e nenhum script de medição é carregado.
2. **Given** o aviso exibido, **When** o visitante escolhe "Recusar", **Then** o aviso some, nenhum script de medição é carregado nesta nem nas próximas visitas durante 6 meses.
3. **Given** o aviso exibido, **When** o visitante escolhe "Aceitar", **Then** o aviso some e as tags de GA4 e Google Ads passam a carregar nesta e nas próximas visitas durante 6 meses.
4. **Given** consentimento aceito, **When** o visitante ativa qualquer CTA de WhatsApp (topo, cabeçalho, flutuante ou contato), **Then** é registrado um evento de conversão por ativação, e a abertura do WhatsApp não é atrasada nem impedida por falha da medição.
5. **Given** consentimento recusado ou não dado, **When** ativa um CTA de WhatsApp, **Then** o WhatsApp abre normalmente e nada é enviado ao Google.
6. **Given** uma escolha registrada, **When** o visitante ativa "Preferências de cookies" no rodapé, **Then** o aviso reabre; mudar de "Aceitar" para "Recusar" interrompe a medição a partir dali e remove os cookies de medição do domínio.
7. **Given** a prévia de validação ou produção sem IDs, **When** a página abre, **Then** não há aviso de cookies, link de preferências nem script de medição.
8. **Given** o visitante acessa `/privacidade`, **When** a página abre, **Then** apresenta o aviso aprovado: quem é o controlador, quais dados a medição coleta, finalidade, terceiros (Google), prazo da escolha, como mudar de ideia e contato.

### User Story 3 - Família encontra a casa no Google com informações corretas (Priority: P3)

Como familiar que busca "casa de repouso em Contagem", quero ver no resultado do Google e nos links compartilhados por WhatsApp um título, uma descrição e uma imagem corretos da Casa Belotti, para reconhecer a casa e clicar.

**Independent Test:** Em produção, solicitar `/` sem executar JavaScript e conferir que o texto principal, os metadados, o canônico e os dados estruturados estão no HTML; `robots.txt` e `sitemap.xml` válidos; ferramenta de teste de resultados avançados sem erros; na prévia, `noindex` mantido.

**Acceptance Scenarios:**

1. **Given** produção, **When** um buscador solicita `/` sem executar JavaScript, **Then** o HTML contém o nome, o subtítulo com a proposta local, a apresentação, os títulos das seções, endereço, horário e telefone.
2. **Given** produção, **When** `/` é solicitado, **Then** o HTML traz título da aba e descrição com a proposta local, endereço canônico `https://casaderepousobelotti.com.br/`, metadados de compartilhamento (título, descrição, imagem) e favicon.
3. **Given** produção, **When** a ferramenta de resultados avançados do Google analisa `/`, **Then** reconhece um negócio local com nome, endereço, telefone, horário, URL e imagem, sem erros.
4. **Given** produção, **When** `/robots.txt` e `/sitemap.xml` são solicitados, **Then** `robots.txt` permite a indexação e aponta o sitemap; o sitemap lista `/` e `/privacidade` no domínio canônico.
5. **Given** a prévia de validação, **When** qualquer caminho é solicitado, **Then** continua `noindex, nofollow`; `robots.txt` bloqueia tudo e não há canônico apontando para produção a partir de outro host.
6. **Given** o link do site colado numa conversa de WhatsApp, **When** a prévia do link é gerada, **Then** mostra título, descrição e imagem aprovados.

### Edge Cases

- **Número ausente/inválido:** nenhum link de WhatsApp em qualquer lugar (001 C02); o botão flutuante não aparece; o CTA do topo vira link para `#contato` sem a palavra "WhatsApp".
- **Mensagem com caracteres especiais/acentos ou muito longa:** codificada corretamente no link; limite de tamanho validado na publicação.
- **Telefone ausente:** o texto "Número oficial a confirmar" continua sem link de ligação.
- **Bloqueador de anúncios ou falha ao carregar a tag:** CTAs e WhatsApp funcionam normalmente; nenhum erro visível.
- **Armazenamento do navegador indisponível (modo privado restrito):** sem escolha persistida, o aviso reaparece a cada visita e nada é medido sem aceite.
- **Escolha com mais de 6 meses:** tratada como ausente; o aviso volta.
- **Aviso de cookies e botão flutuante ao mesmo tempo:** não se sobrepõem; ambos acionáveis em 390 px e com zoom de 200%.
- **Navegação por teclado/leitor de tela:** aviso de cookies anunciado e operável sem armadilha de foco; botão flutuante com nome acessível distinto de "Conversar pelo WhatsApp" (o contrato C01 exige um único link com esse nome).
- **IDs configurados mas aviso de privacidade não aprovado:** produção não ativa a medição (ver FR-017).
- **Acesso por `www` ou `http`:** redirecionado ao canônico (já garantido pela 002); o canônico no HTML é sempre o domínio sem `www`.
- **Prévia servida pelo domínio de produção (R-015 temporário):** permanece `noindex`; nada desta feature torna a prévia indexável.

## Requirements

### Functional Requirements

**CTA e conteúdo do topo (P1)**

- **FR-001:** Quando houver número válido, o topo da página DEVE ter um CTA que abre o WhatsApp do número oficial diretamente, e o cabeçalho DEVE ter um CTA de WhatsApp equivalente.
- **FR-002:** Quando houver número válido, DEVE existir um botão flutuante de WhatsApp visível em todas as larguras e posições de rolagem, com nome acessível próprio, que não cubra conteúdo nem controles e não oculte o fim da página.
- **FR-003:** Os CTAs de FR-001 e FR-002 DEVEM incluir a mensagem pré-preenchida configurada, corretamente codificada; sem mensagem configurada, abrem a conversa sem texto.
- **FR-004:** O botão "Conversar pelo WhatsApp" da seção de contato, o H1 e o link de navegação "Contato" DEVEM manter o comportamento do contrato C01 da 001.
- **FR-005:** Sem número válido, NÃO DEVE existir nenhum link de WhatsApp; o CTA do topo DEVE levar à seção de contato sem mencionar WhatsApp.
- **FR-006:** Com telefone oficial configurado, o telefone na seção de contato DEVE ser um link de ligação para esse número.
- **FR-007:** O subtítulo do topo DEVE apresentar a proposta local configurada e aprovada (casa de repouso em Contagem, citando a região de BH).
- **FR-008:** "Acesso da equipe" NÃO DEVE aparecer no cabeçalho; DEVE continuar no rodapé com o comportamento atual.

**Medição com consentimento (P2)**

- **FR-009:** A medição DEVE existir apenas em produção com identificadores de GA4 e de conversão do Google Ads configurados. Na prévia, ou sem identificadores, NÃO DEVE haver aviso de cookies, link de preferências nem script de medição.
- **FR-010:** Com a medição ativa e sem escolha válida registrada, a página DEVE exibir um aviso de cookies não bloqueante, com "Aceitar" e "Recusar" de mesmo destaque e link para `/privacidade`.
- **FR-011:** Nenhum script, cookie ou requisição de medição de terceiros DEVE ocorrer antes do "Aceitar" ou após "Recusar".
- **FR-012:** A escolha DEVE valer por 6 meses no mesmo navegador; depois disso, ou se não puder ser lida, DEVE ser tratada como ausente.
- **FR-013:** O rodapé DEVE ter "Preferências de cookies" (com a medição ativa), que reabre o aviso. Revogar o aceite DEVE interromper a medição imediatamente e remover os cookies de medição do domínio.
- **FR-014:** Com aceite, cada ativação de qualquer CTA de WhatsApp DEVE registrar exatamente um evento de conversão (GA4 e Google Ads). Nenhum outro clique é medido.
- **FR-015:** A medição NÃO DEVE atrasar, bloquear ou alterar a abertura do WhatsApp, nem gerar erro visível quando falhar ou for bloqueada.
- **FR-016:** DEVE existir a página `/privacidade` com o aviso aprovado (controlador, dados coletados, finalidade, terceiros, prazo, como mudar a escolha, contato), com link no rodapé e no aviso de cookies.
- **FR-017:** O gate de produção DEVE ativar a medição somente com identificadores em formato válido e aviso de privacidade aprovado. Faltando identificadores, a publicação segue sem medição e o gate emite alerta. Com identificadores presentes e aviso de privacidade incompleto ou não aprovado, a promoção DEVE ser bloqueada.

**SEO técnico (P3)**

- **FR-018:** Em produção, o HTML de `/` entregue pelo servidor DEVE conter, sem executar JavaScript, o nome, o subtítulo, a apresentação, os títulos das seções e endereço, horário e telefone. A versão interativa DEVE exibir o mesmo conteúdo.
- **FR-019:** O título da aba e a descrição DEVEM ser configuráveis, conter a proposta local aprovada e, na prévia, manter o sufixo "Prévia de validação".
- **FR-020:** Em produção, o HTML DEVE trazer o canônico `https://casaderepousobelotti.com.br/`, metadados de compartilhamento (título, descrição, imagem aprovada) e favicon da marca.
- **FR-021:** Em produção, o HTML DEVE trazer dados estruturados de negócio local com nome, endereço, telefone, horário, URL e imagem, derivados do mesmo conteúdo aprovado exibido na página.
- **FR-022:** `/robots.txt` DEVE permitir indexação e apontar o sitemap em produção, e bloquear tudo na prévia. `/sitemap.xml` DEVE listar `/` e `/privacidade` no domínio canônico.
- **FR-023:** A prévia DEVE manter `noindex, nofollow` em todas as respostas, incluindo `/privacidade`, `robots.txt` e `sitemap.xml`.

**Publicação e segurança (transversal)**

- **FR-024:** Os novos campos (proposta local, título, descrição, mensagem de WhatsApp, imagem de compartilhamento, aviso de privacidade) DEVEM integrar o conteúdo aprovado e coberto pelo hash de aprovação. Mensagem e textos DEVEM ter limite de tamanho validado.
- **FR-025:** A política de segurança de conteúdo DEVE liberar origens do Google de medição somente em produção com medição ativa, e só as estritamente necessárias. A prévia mantém a política atual.
- **FR-026:** Identificadores de medição NÃO DEVEM ser tratados como segredo, mas DEVEM vir da configuração de publicação, sem ficar fixos no código.

### Key Entities

- **Conteúdo público do site (extensão):** proposta local do topo; título e descrição para buscadores; mensagem pré-preenchida de WhatsApp; imagem de compartilhamento; aviso de privacidade (controlador, contato, texto). Tudo faz parte do conteúdo aprovado.
- **Configuração de medição:** identificador GA4 e identificador/rótulo de conversão do Google Ads. Opcional; valem só em produção.
- **Escolha de consentimento:** aceito/recusado + data, guardada no navegador do visitante, válida por 6 meses. Nunca enviada ao servidor da casa.
- **Evento de conversão:** ativação de CTA de WhatsApp com consentimento; enviado apenas ao Google.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Em 390, 768 e 1440 px, um CTA de WhatsApp fica visível sem rolagem e permanece alcançável em qualquer posição de rolagem.
- **SC-002:** 100% dos CTAs de WhatsApp com número válido abrem o número oficial; os do topo, do cabeçalho e o flutuante incluem a mensagem configurada.
- **SC-003:** Sem consentimento aceito, zero requisições a domínios de medição do Google em toda a navegação, comprovado por teste automatizado.
- **SC-004:** Com consentimento aceito, cada ativação de CTA de WhatsApp gera exatamente um evento de conversão.
- **SC-005:** Na prévia e em produção sem identificadores, zero avisos de cookies e zero scripts de medição.
- **SC-006:** O HTML de `/` em produção, sem executar JavaScript, contém os textos de FR-018, título, descrição, canônico e dados estruturados.
- **SC-007:** A ferramenta de resultados avançados do Google valida o negócio local de produção sem erros. Lighthouse SEO ≥ 95 em produção, com instância já iniciada.
- **SC-008:** Os testes de contrato da 001 continuam passando sem alteração e com a trava íntegra.
- **SC-009:** O aviso de cookies e o botão flutuante cumprem WCAG 2.1 AA (contraste, foco, nome acessível, alvo ≥ 44 px) em 390, 768 e 1440 px e com zoom de 200%.

## Assumptions

- "Casa de repouso em Contagem" é a palavra-chave principal, com menção à região de BH. Textos finais aprovados pela casa.
- O canônico é `https://casaderepousobelotti.com.br/`, já ativo no Firebase Hosting com redirecionamento de `www`/`http` (002 evidence).
- A medição só gera dados depois da promoção para produção. Hoje o domínio aponta para a prévia (R-015 temporário).
- A casa ou quem administra o marketing cria as contas de GA4/Google Ads e fornece os identificadores. O desenvolvimento usa identificadores fictícios em testes.
- O texto do aviso de privacidade é fornecido ou aprovado pela casa. Esta spec não constitui parecer jurídico sobre a LGPD.
- A linha de base de conversão é medida nos 30 dias após a ativação; a meta numérica fica para depois (avaliação).
- O mapa incorporado e o link do Instagram permanecem como na 001. Sua relação com cookies de terceiros é descrita no aviso de privacidade, sem alteração de comportamento nesta feature.

## Dependencies

- 001-landing-institucional (implementada): contratos C01–C03 travados e preservados.
- 002-deploy-landing (em execução): promoção para produção e gate `release_gate.py`, que recebem as regras de FR-017.
- Aprovação da casa: proposta local, título/descrição, mensagem de WhatsApp, imagem de compartilhamento e aviso de privacidade.
- Contas de GA4 e Google Ads (externas), só para ativar a medição.
- Possível ADR, decidida no `sdd-plan`, sobre a entrada de scripts de terceiros e cookies na postura de segurança (CSP e constitution I).

## References

- [Avaliação — problem.md](../../assessments/landing-preparada-google-ads-seo-conversao/problem.md)
- [Avaliação — decision.md](../../assessments/landing-preparada-google-ads-seo-conversao/decision.md)
- [001 spec](../001-landing-institucional/spec.md) e contrato `frontend/tests/contracts/001-landing-institucional.test.tsx`
- [ADR-007](../../adr/ADR-007-publicacao-landing-previa-por-link.md)
- [002 evidence — domínio](../002-deploy-landing/evidence.md)


## Nota posterior (feature 004, 2026-12-06)

O FR-008 (acesso da equipe só no rodapé, sem aviso de login) continua valendo quanto à posição e ao papel `button` (contrato C02). O aviso de preparação foi substituído pela entrada por usuário e senha da feature [004-acesso-equipe](../004-acesso-equipe/spec.md); o botão agora leva a `/entrar`.
