# Análise do pedido inicial, propostas e referência de cobrança — NeoNurHome

Data da análise: 03/12/2026 · Fuso: America/Sao_Paulo  
Fontes: [PedidoInicial.md](PedidoInicial.md), [propostas.md](propostas.md) e [ideias.md](ideias.md).  
Finalidade: comparar as ofertas recebidas e apoiar a definição do preço do aplicativo para a Casa de Repouso Belloti e futuras instituições.

## 1. Síntese para decisão

O pedido descreve um **sistema web de registros diários de residentes**, acessível pelo celular e computador, com login individual, cadastro, anotações, histórico e exportação. Medicação está expressamente fora da primeira fase. O controle de fraldas pode entrar como quantidade diária simples.

Foram identificadas **39 propostas**, considerando separadores de três e quatro traços. Há **37 com preço de desenvolvimento** e duas sem preço. Uma proposta de R$ 2.200 trata de correção de SMTP e foi excluída da referência pertinente ao aplicativo.

Nas **36 ofertas com preço e relacionadas ao aplicativo**, a média é **R$ 1.625,63**, a mediana é **R$ 1.361,43** e os valores vão de **R$ 500 a R$ 5.500**. Essa média mistura ofertas completas, parciais e pouco detalhadas: representa preço anunciado, sem comprovar entrega equivalente.

**Propostas que eu priorizaria para conversar:**

- **Miquéias M. — R$ 1.194:** melhor equilíbrio textual entre preço, fluxo completo e verificações concretas antes de publicar.
- **Tervo — R$ 1.450:** escopo aderente, hospedagem definida e demonstrações de sistemas semelhantes informadas.
- **Eliton — R$ 1.888,89 no cabeçalho / R$ 1.700 no texto:** boa descrição de permissões, rastreabilidade, testes, publicação e suporte; requer esclarecer o preço.
- **Proposta de R$ 4.200, referência Oftalmoklinik:** melhor detalhamento operacional sobre correções, proteção de fotos e restauração de backup.
- **Hallison — R$ 2.588,24:** experiência adjacente declarada em prontuário veterinário, autoria, histórico e backup.
- **Rogoy Systems — R$ 5.500:** proposta mais organizada comercialmente, com etapas de pagamento, treinamento, suporte e entrega do código.

Essa seleção avalia o texto recebido. Portfólios, reputação, demonstrações e qualidade do código **não foram verificados externamente**.

**Para cobrar pelo aplicativo**, eu separaria dois modelos:

1. **Projeto sob encomenda para a primeira casa:** faixa de negociação sugerida de **R$ 5.000 a R$ 7.000 de implantação/desenvolvimento + R$ 250 a R$ 400 mensais**, se você assumir levantamento, acompanhamento, implantação e suporte. Ponto inicial ilustrativo: **R$ 6.500 + R$ 299/mês**.
2. **Produto próprio reutilizável, sem exclusividade:** hipótese inicial de **R$ 1.000 a R$ 2.000 de implantação + R$ 249 a R$ 349/mês por casa**. Ponto inicial ilustrativo: **R$ 1.490 + R$ 299/mês**, desde que você financie o desenvolvimento e retenha os direitos de reutilização.

As faixas de venda acima são **propostas comerciais desta análise**, não preços observados de concorrentes nem disposição a pagar comprovada dos clientes. Precisam ser confrontadas com seus custos e uma conversa comercial com a Belloti.

## 2. O pedido inicial e o escopo que realmente deve ser orçado

| Item | Leitura do pedido | Recorte recomendado para o primeiro contrato |
|---|---|---|
| Apresentação | Página inicial com logotipo | Página institucional simples com acesso ao sistema |
| Acesso | Usuário e senha; identificar quem digitou | Contas individuais e autoria automática de cada lançamento |
| Residentes | Lista de idosos; foto desejável | Cadastro, lista e foto incluídos para evitar aditivo posterior |
| Registro | Checagens e anotações gerais | Campos fixos acordados com a casa + observações/intercorrências |
| Uso contínuo | Registrar todos os dias e passar ao próximo idoso | Salvar, confirmar e avançar com poucos passos |
| Histórico | Informações gravadas ao longo do mês | Consulta por residente e período |
| Exportação | Apresentação organizada para fiscalização | PDF com identificação, período, autoria e horário; validar modelo com o cliente |
| Acesso remoto | Consultar de qualquer lugar | Sistema publicado com acesso autorizado pela internet |
| Fraldas | Desejável, se simples | Quantidade por residente/dia e total do período |
| Medicação | Expressamente excluída | Fora do preço inicial; eventual fase posterior |
| Revenda | Aparece em ideias.md | Direito de reutilização e personalização de marca definidos por escrito |

O relato inicial não pede aplicativo nativo de Android/iPhone, operação sem internet, cobrança automática, portal de familiares ou sistema clínico amplo. Esses itens não devem entrar por interpretação de expressões como “aplicativo” ou “prontuário”.

O número de residentes, profissionais, unidades e acessos simultâneos não foi informado. O preço final deve registrar esses limites e os campos da ficha diária. A exportação precisa seguir um modelo aprovado pela instituição; a frase “pronto para fiscalização” nas propostas não comprova aceitação por fiscalizadores.

## 3. Como os valores foram tratados

Os identificadores P01–P39 deste relatório seguem a ordem em propostas.md, separando blocos delimitados tanto por `---` quanto por `----`. Eles não existem no arquivo original.

Regras para evitar distorções:

1. Cada bloco foi contado uma vez. Mensagens adicionais do mesmo proponente dentro do bloco não viraram nova proposta.
2. Quando existe “Enviei uma proposta de...”, esse preço foi usado na base principal.
3. Sem cabeçalho, foi usado o preço total explícito do texto: P02 = R$ 3.200, P14 = R$ 900 e P16 = R$ 1.400.
4. P05 e P28 não têm preço de desenvolvimento: ficaram fora das médias.
5. P17 é sobre SMTP: aparece no inventário e na média bruta, mas não na média relacionada ao aplicativo.
6. Hospedagem, preço promocional de referência e opções adicionais não foram somados como novas propostas.
7. Não foi presumido que diferenças entre cabeçalho e texto sejam taxas da plataforma. A causa não está documentada.
8. Ofertas parciais e vagas permanecem na média relacionada para tornar o cálculo reproduzível; sua limitação fica explícita.

### 3.1. Estatísticas

| Base | Quantidade | Soma dos preços | Média | Mediana |
|---|---:|---:|---:|---:|
| Todos os preços, incluindo a proposta de SMTP | 37 | R$ 60.722,75 | R$ 1.641,16 | R$ 1.367,30 |
| Propostas com preço relacionadas ao aplicativo | 36 | R$ 58.522,75 | **R$ 1.625,63** | **R$ 1.361,43** |
| Seleção de seis propostas destacadas: P04, P06, P20, P29, P34 e P37 | 6 | R$ 16.821,13 | R$ 2.803,52 | R$ 2.238,57 |
| Três candidatas econômicas da seleção: P06, P20 e P29 | 3 | R$ 4.532,89 | R$ 1.510,96 | R$ 1.450,00 |

A média das seis destacadas é uma seleção qualitativa, não uma amostra independente de mercado. Ela sobe porque inclui propostas com mais compromissos documentados e valores maiores. A soma serve apenas para auditar a conta; não é um orçamento de contratação conjunta.

Distribuição das 36 propostas relacionadas:

| Faixa de preço | Quantidade |
|---|---:|
| Abaixo de R$ 1.000 | 10 |
| R$ 1.000 a menos de R$ 2.000 | 19 |
| R$ 2.000 a menos de R$ 4.000 | 5 |
| R$ 4.000 ou mais | 2 |

Há 29 de 36 ofertas abaixo de R$ 2.000. Isso mostra concentração de preços baixos nesta coleta específica, sem demonstrar sustentabilidade do suporte ou qualidade da entrega.

### 3.2. Divergências e condições que mudam o preço

| ID | Valor principal | Outro valor/condição | Tratamento |
|---|---:|---|---|
| P02 — Hyz.is/Arandu | R$ 3.200 | R$ 4.200 sem marca do fornecedor; preço menor exige identificação por cinco anos | Usado R$ 3.200 na média; avaliar R$ 4.200 para a sua intenção comercial |
| P06 — Eliton | R$ 1.888,89 | R$ 1.700 no texto | Não assumir valor final sem confirmação |
| P08 — Trama | R$ 3.000 | R$ 3.300 com fraldas | Para o escopo com fraldas, considerar R$ 3.300 |
| P09 — Gileade | R$ 1.823,53 | R$ 1.550 no texto | Não assumir desconto ou taxa |
| P24 — Laravel/Atendimento Hospitalar | R$ 888,89 | R$ 1.100 no texto; orçamento condicionado | Precisa de confirmação |
| P33 — React/Supabase | R$ 1.294,12 | R$ 1.100 no texto | Precisa de confirmação |

Na P02, R$ 4.200 é **31,25%** acima de R$ 3.200, embora a proposta diga “30%”. O preço explícito é o que foi considerado no cenário alternativo.

Se substituirmos simultaneamente os preços de P02, P06, P08, P09, P24 e P33 pelos valores alternativos acima — incluindo a opção sem marca e fraldas —, a média das mesmas 36 ofertas fica em **R$ 1.649,37**. É um cenário de sensibilidade, não orçamento normalizado ou negociado.

## 4. Síntese das melhores propostas

Critérios: aderência ao pedido, clareza do fluxo de trabalho, autoria e correções, cuidados operacionais, publicação, suporte e condições comerciais. Preço isolado não define a posição.

| Proposta | Preço e prazo declarados | Por que se destaca | O que confirmar |
|---|---|---|---|
| **P20 — Miquéias M.** | R$ 1.194; 12 dias corridos após insumos | Descreve o fluxo inteiro, exclui medicação e promete verificar celular/tablet, acesso protegido a registros/fotos e PDF com dados fictícios | Direitos de revenda, correções com histórico, restauração de backup e suporte após entrega; hospedagem em dólar |
| **P29 — Tervo** | R$ 1.450; 15 dias úteis; hospedagem R$ 79/mês | Escopo solicitado e fraldas incluídos; informa demos de clínica/gestão, HTTPS e backups | Testar demos; confirmar autoria, trilha de alterações, frequência/restauração de backup, código, revenda e suporte |
| **P06 — Eliton** | R$ 1.888,89 no cabeçalho / R$ 1.700 no texto; 12 dias | Perfis, registros sem edição silenciosa, testes, publicação e 15 dias de suporte | Preço final, evidência de auditoria, backup/restauração e licença de reutilização |
| **P04 — Referência Oftalmoklinik** | R$ 4.200; 25 dias; nuvem R$ 150–300/mês | Preserva original nas correções, identifica alterações, protege fotos, inclui teste de restauração, código e orientação | Identidade do proponente, demonstração funcional, prazo de suporte e direito de revenda; site de saúde citado não comprova sistema semelhante |
| **P34 — Hallison** | R$ 2.588,24; 15 dias; nuvem R$ 60–120/mês | Produto adjacente declarado, autoria sem apagar o rastro, perfis e backup diário; teste intermediário | Demonstração, isolamento entre casas, restauração, entrega do código e suporte |
| **P37 — Rogoy Systems** | R$ 5.500; 20 dias úteis; nuvem R$ 60–150/mês | Escopo detalhado, etapas 40/30/30, treinamento, 30 dias de suporte e código-fonte | Direitos comerciais, demonstração, critérios de aceite e evidências de backup/auditoria |

**Minha prioridade seria Miquéias e Tervo para custo-benefício; Eliton se esclarecer o valor; P04 como referência de qualidade operacional a exigir das demais.** Hallison e Rogoy ajudam a comparar experiência adjacente e entrega comercial mais estruturada.

Outras propostas que merecem atenção:

- **P01 — Kayky:** R$ 1.367,30 e 13 dias; entendimento aderente, incluindo fraldas e autoria. Faltam compromissos explícitos sobre suporte, backup, correções e revenda.
- **P03 — referência fiamoncini.dev:** R$ 1.800 e 12 dias, com primeira etapa em seis dias e fluxo aderente. Confirmar implantação, backup, suporte e código.
- **P11 — Pedro B.:** R$ 882,35; escopo amplo e publicação descrita. O prazo muda de 14 dias no cabeçalho para 14–25 na mensagem; baixo preço exige validar o que está fechado.
- **P14 — Denilson Jr.:** R$ 900 e sete dias; inclui publicação, código, acessos e 15 dias de suporte. Confirmar auditoria, backups e capacidade de cumprir o prazo.
- **P23 — proposta de 57 horas:** R$ 1.688,89 e 15 dias; boa decomposição de esforço. Equivale a aproximadamente R$ 29,63 por hora de preço anunciado, antes dos custos do profissional.
- **P35 — NovaByte:** R$ 700 e dez dias úteis; inclui treinamento e 30 dias de suporte corretivo. Texto completo por preço baixo, mas isso precisa de demonstração e aceite verificável.

### 4.1. Propostas que não usaria como referência de entrega completa sem revisão

- **P17:** trata de SMTP e não deste aplicativo.
- **P13:** deixa PDF, apresentação, fotos e fraldas para etapas combinadas.
- **P25 e P36:** praticamente só convidam para reunião ou apontam portfólio.
- **P39:** sugere começar por uma etapa menor; R$ 700 pode não representar o MVP integral.
- **P07 e P38:** incluem medicação, contrariando o recorte inicial, e não detalham todo o escopo solicitado.
- **P10:** fala em versão preparada para implantação e orientação; não equivale a prometer o sistema efetivamente publicado.
- **P05 e P28:** têm descrição útil, mas falta preço.
- **P02:** precisa de análise comercial específica: marca de terceiro por cinco anos e plataforma própria podem atrapalhar o white label pretendido. Titularidade do código, sozinha, não esclarece dependências e licença de revenda.

## 5. O que as propostas ensinam sobre o produto

O padrão recorrente é um sistema web responsivo, com identidade visual da casa, login, residentes com foto, formulário diário, histórico e PDF. As tecnologias sugeridas variam; o texto das propostas não permite escolher uma como vencedora técnica.

O diferencial que vale cobrar é a operação:

- Registrar a rotina rapidamente, identificando claramente o residente.
- Saber quem registrou e quando.
- Corrigir sem perder o registro anterior.
- Consultar e exportar dados de forma organizada.
- Recuperar informações após falha.
- Treinar a equipe e dar atendimento quando houver problema.

Para fraldas, predomina a inclusão sem adicional. Há uma exceção explícita: a Trama acrescenta R$ 300. Quantidade diária e total mensal cabem no recorte simples; estoque, compras, custo, tamanhos e alertas constituem outro módulo.

As estimativas de nuvem vão de gratuidade inicial até R$ 300/mês, além de valores em dólar. São estimativas dos proponentes, não preços de provedores verificados nesta análise. Para simular a cobrança, use um orçamento provisório de infraestrutura e revise-o após dimensionar usuários, armazenamento, backups e suporte. Não venda gratuidade permanente com base nessas mensagens.

## 6. White label: o objetivo de revenda altera a contratação

ideias.md registra a intenção de desenvolver primeiro para a Belloti e oferecer depois a outras casas. As propostas estão, em geral, precificando uma instituição; nenhuma comprova no texto um produto completo para múltiplas casas.

É preciso definir o que “white label” significa no primeiro contrato:

| Modelo | O que precisa existir | Consequência comercial |
|---|---|---|
| Uma implantação por casa | Código reutilizável, configuração de marca e ambientes/dados separados | Pode iniciar com menos automação, mas cada nova casa exige implantação e manutenção |
| Uma plataforma para várias casas | Separação de dados e permissões por instituição, administração de contas e parametrização de marcas | Exige escopo adicional e prova de que uma casa não acessa dados da outra |

Cobrança automática, planos comerciais e criação automática de novas casas podem ser fases futuras. Não são pré-requisitos para vender manualmente as primeiras implantações.

Na contratação do desenvolvedor, deixar explícitos: entrega de código e banco, acesso às contas, licenças das dependências, direito de modificar e revender, remoção de marcas de terceiros e documentação para outro profissional operar. Na venda à Belloti, definir se ela recebe uma licença de uso ou exclusividade/propriedade do desenvolvimento. Exclusividade muda a viabilidade da revenda.

Não há base nas propostas para calcular uma média de preço de uma plataforma com várias instituições. Esse complemento precisa ser orçado.

## 7. Como transformar custo de freelancer em preço de venda

**R$ 1.625,63 é referência de custo anunciado de desenvolvimento nesta coleta.** Ao vender, você também assume definição da ficha, coordenação, testes de aceite, treinamento, publicação, comunicação e suporte. Seu trabalho deve entrar no custo mesmo se você próprio programar.

### 7.1. Modelo A — Desenvolvimento sob encomenda para uma casa

Faixa sugerida para negociação: **R$ 5.000–7.000 + R$ 250–400/mês**.

Exemplo de composição, com premissas ilustrativas:

| Componente | Premissa |
|---|---:|
| Desenvolvimento contratado | R$ 1.800 |
| Seu trabalho de levantamento, acompanhamento, aceite e implantação | R$ 1.200 |
| Reserva para ajustes e imprevistos | R$ 600 |
| Custo total estimado | **R$ 3.600** |

Fórmula: **preço = custo / (1 − deduções sobre receita − margem desejada)**.

Com deduções hipotéticas de 15% e margem desejada de 30%: R$ 3.600 / 0,55 = **R$ 6.545,45**. Um preço arredondado de R$ 6.500 fica próximo dessa margem. Os 15% são apenas premissa de cálculo: substituir pelos seus tributos, taxas e comissões reais.

**Oferta ilustrativa: R$ 6.500 + R$ 299/mês**, com escopo fechado para uma instituição. A mensalidade pode incluir operação, monitoramento de backup e atendimento limitado. Evoluções funcionais precisam de orçamento separado.

Os custos acima usam um fornecedor na faixa econômica. Se você contratar o desenvolvimento de R$ 4.200 ou R$ 5.500, refaça a composição: vender por R$ 6.500 pode deixar margem insuficiente.

### 7.2. Modelo B — Seu produto, com licença de uso por instituição

Faixa inicial a testar: **R$ 1.000–2.000 de implantação + R$ 249–349/mês por casa**.

**Oferta ilustrativa: R$ 1.490 de implantação + R$ 299/mês**, com marca da instituição, configuração da ficha, treinamento inicial e suporte delimitado.

Esse modelo combina melhor com a intenção de revenda. Você mantém o produto e distribui o investimento entre clientes. Ele depende de contratar os direitos de reutilização e de financiar o que a implantação inicial não cobrir. Não cobre personalizações ilimitadas nem implantação automática de várias instituições.

Exemplo de resultado mensal por casa:

| Componente | Simulação |
|---|---:|
| Mensalidade | R$ 299,00 |
| Deduções hipotéticas de 15% | − R$ 44,85 |
| Infraestrutura atribuída à casa | − R$ 100,00 |
| Trabalho mensal de suporte/operação atribuído | − R$ 60,00 |
| Contribuição para recuperar investimento e remunerar o negócio | **R$ 94,15/mês** |

A contribuição não é lucro líquido: ainda pode haver aquisição de clientes, despesas fixas e outros custos. Com essas premissas, recuperar R$ 6.000 apenas pela contribuição recorrente levaria aproximadamente **64 meses com uma casa** ou **13 meses com cinco casas simultâneas**. O exemplo não considera receitas de implantação, crescimento gradual, cancelamentos ou custo financeiro.

A conta mostra por que mensalidade baixa pode ser inviável com poucos clientes. Compartilhamento de infraestrutura só deve reduzir o custo projetado depois de ser dimensionado e validado.

### 7.3. Comparação do desembolso do cliente

| Modelo ilustrativo | Inicial | Mensal | Total em 12 mensalidades + inicial |
|---|---:|---:|---:|
| Sob encomenda | R$ 6.500 | R$ 299 | R$ 10.088 |
| Licença do seu produto | R$ 1.490 | R$ 299 | R$ 5.078 |

São alternativas de contrato, não valores cobrados simultaneamente. Cada oferta deve declarar se nuvem e domínio estão incluídos ou separados, quando começa a mensalidade, o limite do atendimento e quais alterações são adicionais.

**Para a sua intenção declarada, eu testaria primeiro a oferta de licença de produto por R$ 1.490 + R$ 299/mês.** Se a Belloti quiser desenvolvimento exclusivo ou se você precisar recuperar o investimento com um único contrato, a proposta precisa migrar para o modelo sob encomenda e ter direitos e preço revistos.

## 8. Condições a fechar antes do orçamento definitivo

1. Quantos residentes, profissionais e unidades entram no preço inicial.
2. Quais são os campos da ficha e o modelo de PDF aprovado.
3. Quem consulta, registra, corrige, exporta e administra usuários.
4. Como correções preservam autoria e conteúdo anterior.
5. Frequência de backup, retenção e demonstração de restauração.
6. Quem paga a nuvem e controla contas, domínio, código e banco.
7. Direito de reutilização, personalização e revenda.
8. Prazo de suporte corretivo, horário de atendimento e limite de ajustes.
9. Critérios de aceite: testar login, registro, histórico, PDF, permissões e recuperação com dados fictícios.
10. Escopo de cada nova instituição e custo de implantação adicional.

O relatório não valida promessas de conformidade legal dos proponentes nem requisitos de fiscalização. Esses pontos devem ser definidos e verificados no projeto; a simples menção a “LGPD” ou “PDF para fiscalização” não é evidência de conformidade.

## 9. Inventário das 39 propostas

Valores abaixo seguem a regra da base principal. Prazos são os declarados; dias úteis e corridos não foram convertidos entre si.

| ID | Identificação no texto | Preço principal | Prazo declarado | Observação principal |
|---|---|---:|---|---|
| P01 | Kayky Z. / kayky.dev.br | R$ 1.367,30 | 13 dias | Fluxo aderente; falta detalhar operação e suporte |
| P02 | Hyz.is / Arandu / Paulo R. Lima | R$ 3.200,00 | 15 dias de trabalho | R$ 4.200 sem marca; plataforma própria |
| P03 | Referência fiamoncini.dev | R$ 1.800,00 | 12 dias | Primeira etapa em seis dias; fraldas incluídas |
| P04 | Referência Oftalmoklinik | R$ 4.200,00 | 25 dias | Correções rastreáveis e teste de restauração |
| P05 | Sistema de ministério / ONG | Não informado | 12 dias | Publicação, backup diário e uma rodada de ajustes |
| P06 | Eliton / eliton-dev.vercel.app | R$ 1.888,89 | 12 dias | Texto diz R$ 1.700; testes, publicação e suporte |
| P07 | Adriel R. | R$ 500,00 | 12 dias | Inclui medicação; escopo precisa ser corrigido |
| P08 | Trama Software | R$ 3.000,00 | Cerca de 21 dias | R$ 3.300 com fraldas; 30 dias de suporte |
| P09 | Gileade | R$ 1.823,53 | 14 dias | Texto diz R$ 1.550; backup diário |
| P10 | Fabiano / fabianopolloni.com.br | R$ 1.679,04 | 15 dias | Preparação para implantação; fraldas a confirmar |
| P11 | Pedro B. / MiraiDev | R$ 882,35 | 14 no cabeçalho; 14–25 na mensagem | Escopo amplo; publicação descrita |
| P12 | Referência CRM Digital Vértice | R$ 1.450,00 | 18 dias | Texto breve; fraldas a confirmar |
| P13 | Referência Águas Guariroba | R$ 1.355,56 | 15 dias | PDF, fotos e outros itens ficam para etapas |
| P14 | Denilson Jr. | R$ 900,00 | Até sete dias | Código, publicação e 15 dias de suporte |
| P15 | Next.js/Supabase; PDF/Excel | R$ 1.290,00 | 12 dias | Publicação e 30 dias de suporte; fraldas não explícitas |
| P16 | 404Devs | R$ 1.400,00 | 15 dias úteis | Fraldas incluídas; detalhar entrega e operação |
| P17 | Correção de SMTP/Hostinger | R$ 2.200,00 | 20 dias no cabeçalho; 24h no texto | Outro serviço; excluído da média pertinente |
| P18 | Patrick Gomes Siqueira | R$ 1.400,00 | 14 dias corridos | Proposta genérica; faltam detalhes de fraldas e operação |
| P19 | Marcelo / Fábrica de Softwares | R$ 2.100,00 | 21 dias / três semanas | Protótipo inicial e fraldas; nuvem paga estimada em dólar |
| P20 | Miquéias M. | R$ 1.194,00 | 12 dias corridos | Testes explícitos de acesso, PDF e dispositivos |
| P21 | Augusto M. / gut-o | R$ 700,00 | Sete dias | Publicação e 30 dias de garantia de defeitos |
| P22 | Cristiano Franco | R$ 900,00 | Dez dias corridos | R$ 1.800 citado como referência, não como preço cobrado |
| P23 | Proposta detalhada em 57 horas | R$ 1.688,89 | 15 dias | Esforço discriminado; autoria e auditoria |
| P24 | Laravel / Atendimento Hospitalar | R$ 888,89 | 35 dias | Texto diz R$ 1.100; orçamento condicionado |
| P25 | Diego F. / Nectweb | R$ 1.411,76 | 15 dias | Sem escopo detalhado |
| P26 | React/TypeScript; 67 avaliações declaradas | R$ 1.300,00 | 15 dias | Funcionalidades centrais e fraldas; detalhar aceite |
| P27 | Tremeax | R$ 2.588,24 | 15 dias; primeira entrega até dez | Casos em saúde declarados; 30 dias de suporte |
| P28 | Daniel Silva | Não informado | 12 dias | Texto começa truncado; não presumir preço |
| P29 | Tervo | R$ 1.450,00 | 15 dias úteis | Demos informadas; hospedagem R$ 79/mês |
| P30 | Wagner / port-folio-wagner | R$ 1.315,35 | 13 dias | Fluxo aderente; suporte e código a confirmar |
| P31 | React/Next.js; oferta de R$ 850 | R$ 850,00 | Dez dias no cabeçalho; 7–10 úteis no texto | Gratuidade inicial é estimativa do proponente |
| P32 | Django / referência OpsPilot | R$ 883,26 | 14 dias | Perfis, backups e publicação; demonstração a verificar |
| P33 | React/Supabase; oferta textual R$ 1.100 | R$ 1.294,12 | Dez dias | Divergência de preço; fraldas incluídas |
| P34 | Hallison / Deixa Anotado Vet | R$ 2.588,24 | 15 dias | Experiência adjacente, perfis e backup diário |
| P35 | NovaByte Soluções Tecnológicas | R$ 700,00 | Até dez dias úteis | Treinamento e 30 dias de suporte corretivo |
| P36 | Cortexis Tech | R$ 1.333,33 | 20 dias | Apenas portfólio, sem escopo |
| P37 | Cristiano Rogoy / Rogoy Systems | R$ 5.500,00 | 20 dias úteis | Entrega comercial detalhada, treinamento e código |
| P38 | Referências barbearia / Nail by Ju | R$ 1.000,00 | 20 dias | Medicação incluída e itens centrais pouco detalhados |
| P39 | Henrique J. / vistoria-gmg | R$ 700,00 | Sete dias | Propõe etapa menor; integralidade não confirmada |

## 10. Limites desta análise

Esta é uma análise documental das propostas salvas, datadas de 03/12/2026. Não houve contato com freelancers, teste de demonstrações, pesquisa externa de preços, validação de infraestrutura ou contratação.

A seleção indica com quem aprofundar a conversa e quais compromissos exigir. Os valores de venda sugeridos dependem de custos reais, limites de atendimento, direitos de reutilização e aceitação comercial. O relatório não presume que qualquer oferta de uma casa já inclua um produto pronto para revenda a várias instituições.
