# Feature Specification: Landing institucional da Casa Belotti

**Feature ID:** `001-landing-institucional`  
**Created:** 2026-12-04 · America/Sao_Paulo  
**Status:** Especificada — implementação não iniciada  
**Input:** `$sdd-specify .planning\backlog.md landing-institucional`  
**Git Branch:** não disponível; não existe repositório Git inicializado na raiz inspecionada.

## Context

A Casa Belotti precisa de uma página pública que apresente a instituição, seus espaços e sua equipe e permita iniciar contato. Essa é a primeira feature priorizada no backlog, anterior ao login Google e às funcionalidades assistenciais.

O visitante deve compreender a apresentação institucional e encontrar contato sem autenticação, em celular, tablet ou computador. A equipe também poderá localizar o ponto de entrada do futuro sistema, recebendo nesta etapa uma indicação verdadeira de que o acesso está em preparação.

O wireframe v2 orienta a estrutura e o design system orienta a identidade e os componentes. Ambos contêm demonstrações; a presença de dados ou interações no protótipo não comprova conteúdo oficial, integração ou função contratada.

## Scope

### Included

- Landing pública de uma única página, com marca, apresentação, espaços, equipe, contato e rodapé, seguindo a estrutura do wireframe v2.
- Navegação para as seções da própria página e ação de apresentação que encaminha à seção de contato.
- Apresentação visual com fotos institucionais e visita virtual em vídeo curto, sem som e em repetição, conforme o material de onboarding. Imagem de capa como alternativa ao vídeo.
- Contato principal por abertura de conversa no WhatsApp, sem formulário; telefone, endereço e horários conforme informações oficiais fornecidas.
- Ponto de entrada “Acesso da equipe”, com mensagem de acesso em preparação, sem autenticação ou simulação de sessão.
- Experiência responsiva e acessível, com leitura, navegação e estados compreensíveis quando faltar conteúdo ou uma mídia não carregar.
- Prévia de validação com conteúdo provisório claramente identificado; publicação pública condicionada à validação dos materiais reais.

### Out of Scope

- Login Google, contas, permissões e sessões reais, tratados na próxima feature `login-google`.
- Telas assistenciais, cadastro/histórico de residentes, QR de residentes, medicação, consumo e PDF.
- Formulário de contato, gravação de mensagens no sistema, atendimento automatizado ou integração com API de mensagens.
- Agendamento de visitas, CRM, pagamentos, portal de familiares, páginas adicionais ou gerenciador de conteúdo.
- Editor de vídeos, seleção interativa de cenas, transmissão ao vivo ou contratação de plataforma de streaming.
- Publicação de dados assistenciais, fotos privadas ou alegações institucionais não confirmadas.
- Rastreamento de visitantes, pixels de marketing ou campanha de aquisição de tráfego.
- Operação multi-instituição ou painel de personalização. A preparação mínima de marca segue as ADRs, sem novo produto administrativo.

## Clarifications

### Session 2026-12-04

**Atualização autorizada em 06/12/2026:** o usuário solicitou textos curtos baseados em `.docs/brainstorm/casa-repouso-belotti/sobre.md`, integração das fotos recebidas em `frontend/public/media/` e remoção da foto coletiva da equipe, por rotatividade. A apresentação textual da equipe permanece; a foto coletiva deixa de ser requisito de conteúdo/publicação. A foto individual de um dos responsáveis ainda será fornecida. Conteúdo permanece em prévia, sem aprovação ou publicação presumidas.

- Q: Não foram encontrados textos finais, fotos dos ambientes ou vídeo real no repositório. Como tratar os materiais? → A: Preparar uma prévia com conteúdo provisório identificado e publicar somente após validar os materiais reais.
- Q: Qual deve ser a principal ação de contato? → A: Abrir conversa no WhatsApp, sem formulário de contato. Número e demais dados podem ser fornecidos antes da publicação.
- Q: Como deve funcionar “Acesso da equipe” antes do login real? → A: Mostrar uma mensagem clara de que o acesso está em preparação, sem simular login.
- Solicitação posterior do usuário em 04/12/2026: seção “Encontre a casa”, inspirada na captura de oftalmoklinikscs.com.br, com mapa e acesso ao Google Maps. Dados fornecidos: Rua São Geraldo, 150, bairro Nossa Senhora do Carmo, Contagem/MG; segunda a sexta, 8:00 às 18:00; WhatsApp (31) 98461-6431. A seção mantém o contato por WhatsApp, sem formulário; os materiais institucionais restantes e a aprovação final continuam pendentes.

As oito categorias de clarificação foram revisadas. Escopo, dados, interação, integração e conclusão foram conciliados com as respostas. Responsividade, identidade e limites de privacidade já têm referência no repositório; não houve nova pergunta de stack, armazenamento ou arquitetura. Dados institucionais reais são dependências de conteúdo explicitadas abaixo, não decisões funcionais presumidas.

## User Scenarios & Testing

### User Story 1 - Conhecer a instituição e iniciar contato (Priority: P1)

Como pessoa interessada em conhecer a Casa Belotti, quero acessar uma página pública, entender sua apresentação, conhecer os espaços e a equipe e encontrar o canal de contato, para conversar com a instituição sem precisar criar conta.

**Why this priority:** entrega o objetivo principal da landing e oferece valor público mesmo antes de existir acesso ao sistema da equipe.

**Independent Test:** abrir a landing sem autenticação, percorrer as seções e acionar o contato em um conjunto de conteúdo válido. Em prévia, validar também a identificação dos materiais provisórios. Essa história pode ser validada e implantada sem qualquer tela assistencial ou autenticação; a publicação segue as condições de conteúdo desta spec.

**Acceptance Scenarios:**

1. **Given** um visitante sem sessão, **When** abrir a página, **Then** verá a marca, a apresentação institucional e a navegação pública, sem exigência de login.
2. **Given** a página aberta, **When** usar “A casa”, “Estrutura” ou “Contato”, **Then** chegará à seção correspondente sem perder o contexto da landing ou ocultar o título sob elementos fixos.
3. **Given** textos e mídias institucionais aprovados, **When** percorrer a página, **Then** encontrará apresentação, espaços, equipe e contato coerentes com esse conteúdo, sem dados ou alegações do protótipo apresentados como fatos.
4. **Given** vídeo e capa válidos, **When** a abertura visual for exibida, **Then** a visita virtual poderá ser apresentada sem áudio e sem impedir a leitura ou navegação; se a reprodução não acontecer, a capa manterá a apresentação utilizável.
5. **Given** um número oficial de WhatsApp configurado, **When** ativar o botão de contato, **Then** será encaminhado à conversa com esse número, sem preencher formulário ou criar conta no sistema.
6. **Given** acesso pelo celular, tablet ou computador, **When** ler ou navegar, **Then** encontrará o mesmo conteúdo e as mesmas ações, reorganizados para a largura disponível, sem rolagem horizontal da página.
7. **Given** uma prévia com conteúdo ainda provisório, **When** o responsável a consultar, **Then** perceberá essa condição e as áreas pendentes; isso não constituirá publicação oficial ou comprovação de conteúdo final.

### User Story 2 - Entender a disponibilidade do acesso da equipe (Priority: P2)

Como profissional da Casa Belotti, quero localizar o acesso da equipe e ser informado de sua disponibilidade, para não confundir a landing com um sistema de login já operacional.

**Why this priority:** preserva o ponto de entrada previsto no wireframe sem antecipar a feature de autenticação ou induzir o uso de credenciais numa simulação.

**Independent Test:** ativar “Acesso da equipe” a partir dos pontos previstos na landing e verificar a mensagem. A história pode ser entregue como incremento sobre a página pública, sem cadastro, autenticação, banco assistencial ou conta de teste de funcionário.

**Acceptance Scenarios:**

1. **Given** a landing nesta versão, **When** ativar “Acesso da equipe”, **Then** receberá uma mensagem compreensível de que o acesso está em preparação e continuará podendo usar a página pública.
2. **Given** a mensagem exibida, **When** tentar prosseguir, **Then** não haverá formulário de credenciais, seleção de perfil, sessão simulada ou dados de residentes.
3. **Given** navegação por teclado ou tecnologia assistiva, **When** ativar a ação, **Then** conseguirá perceber a mensagem e continuar a navegação sem bloqueio de foco.

### Edge Cases

- **Número ausente ou inválido na prévia:** informar que o contato ainda aguarda configuração; não abrir conversa com número fictício, vazio ou incorreto. Esse estado impede a publicação oficial.
- **Texto ou foto ainda não fornecidos:** identificar a área provisória na prévia, sem inventar serviços, qualificações, horários ou localização. O responsável precisa validar o conteúdo final antes de publicar.
- **Vídeo indisponível, reprodução automática bloqueada ou rede lenta:** manter a capa e a leitura da página; a ação de contato e a navegação não dependem da conclusão do vídeo.
- **Preferência por movimento reduzido:** não iniciar reprodução contínua automaticamente; manter uma apresentação estática compreensível. Se houver reprodução, deve ser possível interrompê-la.
- **Foto institucional não carrega:** preservar estrutura e uma descrição/alternativa adequada, sem afetar as demais seções ou expor nome técnico do arquivo.
- **WhatsApp não instalado:** usar o encaminhamento oficial disponível para navegador/aplicativo; não prometer mensagem enviada ou atendimento realizado. O número oficial também permanece consultável na página.
- **Visitante retorna após abrir o contato:** a landing continua navegável, sem cadastro ou estado de envio fictício.
- **Textos longos, zoom ou tela estreita:** conteúdo e controles continuam legíveis e alcançáveis, sem sobreposição de marca, menu, títulos ou ações.
- **Ação de acesso acionada repetidamente:** manter uma informação consistente de preparação, sem criar sessões ou múltiplas etapas de login.

## Requirements

### Functional Requirements

- **FR-001:** A página DEVE estar disponível a visitantes sem autenticação e apresentar uma única landing institucional da Casa Belotti.
- **FR-002:** A página DEVE seguir a identidade do design system e a estrutura do wireframe v2, com marca, apresentação, espaços, equipe, contato e rodapé. O conteúdo demonstrativo não constitui fonte de dados oficiais.
- **FR-003:** A navegação DEVE permitir alcançar as seções da própria landing, com identificação compreensível do destino e títulos visíveis após a navegação.
- **FR-004:** A ação de apresentação “Falar com a Casa Belotti”, ou rótulo equivalente, DEVE encaminhar à seção de contato da mesma página.
- **FR-005:** As seções institucionais DEVEM apresentar somente informações fornecidas ou validadas pelo responsável da casa; dados, nomes, qualificações e serviços não podem ser inventados para preencher o layout final.
- **FR-006:** A abertura visual DEVE prever vídeo institucional curto sem som e em repetição, com imagem de capa alternativa, sem tornar o vídeo requisito para ler a página ou iniciar contato.
- **FR-007:** A apresentação DEVE permanecer utilizável quando uma mídia faltar, falhar ou não puder ser reproduzida; a prévia DEVE identificar material pendente, e a versão oficial DEVE usar alternativas visuais aprovadas.
- **FR-008:** Movimento contínuo DEVE poder ser interrompido e a preferência por movimento reduzido DEVE resultar em apresentação inicial estática.
- **FR-009:** A ação principal da seção de contato DEVE abrir o destino oficial de conversa no WhatsApp para o número validado pela casa, sem formulário de contato ou coleta de mensagem pela landing.
- **FR-010:** A seção de contato DEVE apresentar telefone, endereço e horários oficiais validados, permitindo consultar o número mesmo sem abrir o aplicativo externo.
- **FR-011:** Número ausente ou inválido NÃO DEVE produzir link ativo para um contato fictício. Na prévia, a indisponibilidade DEVE ser informada; esse conteúdo precisa ser resolvido antes da publicação oficial.
- **FR-012:** O cabeçalho e o rodapé DEVEM oferecer “Acesso da equipe”, conforme a referência, e sua ativação DEVE informar que o acesso está em preparação, sem solicitar credenciais ou simular autenticação.
- **FR-013:** A mensagem de acesso em preparação DEVE ser perceptível de forma acessível e permitir continuar usando a página pública, sem navegação para página inexistente.
- **FR-014:** A interface DEVE reorganizar conteúdo e navegação para celular, tablet e computador, preservando leitura, ações e ausência de rolagem horizontal da página nas larguras de referência da validação.
- **FR-015:** Links, controles, imagens informativas e navegação DEVEM ter identificação acessível, foco visível, operação por teclado quando pertinente e legibilidade segundo os padrões do design system. Elementos decorativos não devem gerar conteúdo redundante para tecnologias assistivas.
- **FR-016:** A prévia DEVE identificar seu caráter provisório de maneira visível e distinguir os materiais pendentes, sem ser apresentada como página oficial concluída da instituição.
- **FR-017:** A publicação pública DEVE depender da conferência dos textos, contatos e mídias reais autorizados e da remoção de placeholders, números fictícios e avisos de demonstração. A mensagem verdadeira de acesso em preparação permanece enquanto o login não for entregue.
- **FR-018:** A landing NÃO DEVE expor registros assistenciais, credenciais, fotos privadas ou conteúdo de residentes oriundo do sistema interno. A divulgação de pessoas em mídia institucional exige material autorizado para essa finalidade.
- **FR-019:** O título da página e sua identificação nos contextos de navegação/compartilhamento DEVEM representar a instituição, sem textos de wireframe ou dados de exemplo na versão oficial.
- **FR-020:** Abrir o contato externo NÃO DEVE ser apresentado como mensagem enviada, agendamento confirmado ou atendimento concluído pela instituição.

### Key Entities

Conceitos de conteúdo, sem presumir banco de dados, editor ou forma de armazenamento:

- **Conteúdo institucional:** nome oficial, apresentação, descrição de espaços e equipe, com estado de validação pelo responsável.
- **Mídia pública autorizada:** logo, fotos, vídeo, capa e descrições, com finalidade institucional e identificação do que ainda está pendente na prévia.
- **Contato público:** número oficial para conversa/telefone, endereço e horários confirmados.
- **Estado de apresentação:** prévia de validação com pendências ou conteúdo apto à publicação; não é cadastro de usuário nem estado de autenticação.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Um visitante sem sessão consegue abrir a landing e consultar todas as seções públicas sem ser redirecionado para autenticação.
- **SC-002:** Todos os destinos da navegação interna levam às seções correspondentes; nenhuma ação da landing encaminha para página inexistente ou login demonstrativo.
- **SC-003:** Com contato válido, uma ativação da ação principal abre o destino de conversa para o número oficial, sem etapa de formulário na landing.
- **SC-004:** Nas validações em celular, tablet e computador, os mesmos conteúdos e ações permanecem disponíveis, sem rolagem horizontal da página ou sobreposição que impeça seu uso.
- **SC-005:** A navegação, o contato e a mensagem de acesso em preparação são utilizáveis por teclado, com foco perceptível e identificação compreensível.
- **SC-006:** Nos cenários de vídeo indisponível e movimento reduzido, a apresentação alternativa preserva a leitura e o caminho de contato; não há bloqueio da jornada pela mídia.
- **SC-007:** A versão destinada à publicação contém somente textos, contatos e mídias conferidos pelo responsável, sem placeholders ou números fictícios. A validação fica registrada, distinguindo aceite de conteúdo de publicação efetiva.
- **SC-008:** A ativação de todos os pontos “Acesso da equipe” mostra o aviso acordado, sem solicitar senha, selecionar perfil ou disponibilizar informações assistenciais.

Metas numéricas de tempo de carregamento, tamanho de mídia e condições de medição serão propostas no planejamento, sem prometer nesta spec desempenho ainda não dimensionado. Não há meta de conversão comercial ou garantia de atendimento pelo WhatsApp.

## Assumptions

- O nome “Casa Belotti” e a identidade existente são a referência de trabalho; a instituição confere grafia e dados oficiais antes da publicação.
- A instituição fornecerá e validará os materiais reais. A ausência deles não bloqueia o desenvolvimento e a demonstração de uma prévia identificada, mas impede seu lançamento como página oficial concluída.
- A visita virtual usa o material previsto no checklist: sequência curta de fachada, entrada e recepção, com versões adequadas à apresentação em telas diferentes. Não inclui editor ou seletor de cenas funcional.
- A forma visual de mostrar o aviso de acesso em preparação será definida no design/planejamento, preservando o comportamento acordado.
- A próxima feature substituirá o aviso por acesso real, sem antecipar sua implementação nesta entrega.
- Não há formulário ou armazenamento de solicitações de contato; a conversa ocorre no serviço externo escolhido pelo visitante.
- Uma pessoa autorizada pela casa consolida a aprovação do conteúdo; não se presume aprovação do cliente apenas pela criação desta especificação.

## Dependencies

| Dependência | Estado atual | Momento de resolução |
|---|---|---|
| Textos institucionais e dados da equipe/espaços | Conteúdo final não encontrado no repositório | Antes de publicar a página oficial |
| Número WhatsApp/telefone, endereço e horários | Fornecidos pelo usuário em 04/12/2026 e configurados na prévia; bairro grafado Nossa Senhora do Carmo | Conferência final pela casa antes da publicação; não comprova atendimento ou envio real |
| Fotos, vídeo e capa reais autorizados | Não encontrados; há checklist de produção | Antes da publicação final; prévia usa identificação explícita de pendência |
| Logo e identidade | Referências e arquivos locais disponíveis | Reutilizar e conferir sua aplicação na implementação |
| Login Google | Próximo item do backlog; fora desta feature | Não bloqueia a landing com aviso de preparação |
| Constitution | Ratificada em 04/12/2026 no bootstrap de sdd-plan | Gate de planejamento passou; princípios e pronto técnico confirmados pelo usuário |
| Ambiente de prévia/publicação | Processo definido em ADR; não provisionado nesta tarefa | Planejamento e execução, preservando orçamento, permissões e validações |

## References

- [Entrada no backlog](../../../.planning/backlog.md).
- [Wireframe v2](../../../.docs/design-system/wireframes/wireframes-casa-belotti-v2.html).
- [Design system responsivo](../../../.docs/design-system/design-system-belotti-responsivo.html).
- [Checklist de fotos e vídeos](../../../.docs/onboarding/checklist-midias-casa-belotti.pdf).
- [Contrato da Fase 1, minuta v2.2](../../../.docs/onboarding/Contrato_Casa_Belotti_Fase_1.html).
- [Plano do produto](../../../.docs/brainstorm/plano-produto.md).
- [Arquitetura de referência](../../../.docs/arquitetura/arquitetura-referencia.md).
- [ADR-001: infraestrutura e prioridade landing/login](../../adr/ADR-001-aplicacao-unificada-no-cloud-run.md).
- [ADR-002: testes locais e implantação verificável](../../adr/ADR-002-testes-locais-implantacao-verificavel.md).
- [ADR-003: preparação mínima white-label](../../adr/ADR-003-preparacao-minima-white-label.md).


## Nota posterior (feature 004, 2026-12-06)

O comportamento do "Acesso da equipe" descrito em FR-012, FR-013, FR-017 e SC-008 (aviso de preparação, sem formulário) foi **substituído** pela feature [004-acesso-equipe](../004-acesso-equipe/spec.md): o botão do rodapé continua sendo um `button` com o mesmo nome e agora leva a `/entrar`. O contrato C01 e os demais contratos desta feature não mudaram.
