# Termo de escopo e aceite do sistema Casa Belotti

Versão 1.1 | 03/12/2026 | Para aprovação das partes

Este termo define o que será entregue na primeira versão do sistema, o investimento e a forma de tratar alterações. O objetivo é permitir que a instituição confira as entregas e que ambas as partes tenham uma referência clara durante o desenvolvimento.

**Contratante:** [nome ou razão social], CPF/CNPJ [preencher], representado por [nome e função].

**Contratado:** [nome ou razão social do desenvolvedor], CPF/CNPJ [preencher].

**Instituição atendida:** Casa de Repouso Belotti, uma unidade.

**Responsável pelo alinhamento e aceite da contratante:** Alexandre [nome completo e contato].

## 1 Objeto e referência do escopo

Desenvolvimento e implantação inicial de um sistema acessado pelo navegador, com internet, para organizar residentes, cuidados por plantão, checagem de medicamentos e consumo de fraldas. As telas serão adaptadas a celular, tablet e computador.

Após aprovação pelas partes, este termo e seu quadro de definições finais delimitam as entregas contratadas. Nas divergências de escopo com a proposta de 03/12/2026, prevalece este termo, incluindo os acréscimos aqui descritos. Novas mensagens, exemplos, imagens, planilhas ou demonstrações enviados posteriormente serão avaliados; seu recebimento não inclui automaticamente novas funções no preço ou no prazo.

## 2 Acesso cadastro e cuidados

Estão incluídos:

- Uma landing page institucional de uma única página, com logotipo, cores, apresentação da instituição, informações de contato e acesso ao sistema, usando textos e imagens fornecidos pela contratante. Não inclui páginas adicionais ou um gerenciador de conteúdo.
- Login individual por usuário e senha, com três perfis fixos: gestor, enfermeiro e cuidador. As permissões serão registradas no quadro de definições finais.
- Cadastro básico de residentes, foto de identificação, listagem, busca e acesso ao histórico individual.
- Uma ficha padrão de cuidados, com registros separados para o plantão diurno, das 07h às 19h, e o noturno, das 19h às 07h. Cada plantão registra seus próprios cuidados.
- Campos de mobilidade e auxílio; higiene corporal e bucal; pele, lesões e unhas; eliminações urinárias e fecais; anotações de drenagem urinária; sono e repouso; nutrição; observações e intercorrências.
- Campos para pressão arterial, saturação e frequência cardíaca; resumo de medicação por período; insulina regular e NPH, quando aplicáveis ao residente diabético.
- Identificação automática de quem salva, data e horário da gravação. Correções preservarão o conteúdo anterior e identificarão o responsável.
- Fluxo para salvar e continuar no residente ou seguir para outro. A ficha terá campos de seleção e organização adequada ao uso por toque.

Os campos e opções serão conferidos em uma única ficha padrão antes de sua implementação. As referências em papel orientam o conteúdo; o sistema não precisa reproduzir a disposição gráfica das folhas ou das planilhas. Uma planilha própria adicional para diurese, novos formulários ou novos módulos não estão incluídos pela menção ao tema na ficha.

---

## 3 Medicação fraldas e acesso rápido

### Medicação

Na ficha de cuidados, o plantão diurno registra manhã e tarde; o noturno registra noite. Os campos de insulina permitem anotar a quantidade informada pela equipe, conforme a orientação individual fornecida pela instituição. O sistema não calcula, recomenda ou prescreve doses.

Também está incluída uma checagem simples de administração por residente: cadastro de medicamentos, dose/quantidade informada e horários pelo responsável autorizado; visualização das administrações previstas; marcação de administrado ou não administrado, com observação; identificação de quem marcou e quando; consulta das marcações por período e correção com histórico.

A instituição fornece e valida medicamentos, doses e horários. O resumo da ficha e a checagem individual não terão sincronização automática de confirmações nesta versão. Não estão incluídos prescrição eletrônica, receitas, cálculo de insulina, protocolos clínicos, alertas automáticos, estoque ou integração com farmácias, equipamentos e outros sistemas.

### Fraldas

Cada fralda usada gera um registro individual para o residente, com autoria e data/hora da troca. O sistema calcula o total diário e o consolidado mensal por residente, incluindo manhã, tarde, noite e total geral. O tipo de fralda será registrado conforme a definição final acordada.

O consumo pertence à data efetiva da troca: uma troca às 02h do dia 4 conta no dia 4. Na virada do mês, aplica-se a mesma regra. O fechamento mensal é a consulta das somas; não inclui faturamento, cobrança, bloqueio do mês ou estoque. Os espaços numerados das planilhas não serão reproduzidos.

### QR code e rapidez de uso

Está incluída a disponibilização de um QR code por residente, para abrir sua tela por leitura em dispositivo compatível. O acesso continuará exigindo usuário autorizado. Quando houver necessidade de login, o sistema retomará o destino do residente após a entrada. Busca e lista permanecerão disponíveis como alternativa.

A tela identificará o residente por nome e foto e terá uma ação rápida para registrar uma fralda. A solução de leitura será validada nos dispositivos acordados. Impressão, etiquetas, pulseiras, leitores e demais materiais físicos não estão incluídos.

A prioridade de rapidez será atendida por esse acesso direto, ações frequentes, reaproveitamento do contexto do residente e usuário e organização dos campos. Ela não constitui contratação aberta de qualquer automação futura. Voz, inteligência artificial, NFC e operação sem internet dependem de outro escopo.

## 4 Histórico relatório e proteção

Incluem-se painel simples de acompanhamento dos residentes e registros, histórico por residente/período e um único modelo de PDF individual, com identificação da instituição e do residente, período, cuidados, checagens de medicação, consumo de fraldas e autoria/data/hora dos lançamentos. O conteúdo e a apresentação desse modelo serão aprovados antes da implementação.

O consolidado mensal de fraldas ficará disponível para consulta no sistema. PDF coletivo mensal, planilha Excel, exportações adicionais e modelos diferentes do relatório individual não estão incluídos.

Incluem-se acesso autenticado, permissões por perfil, HTTPS, proteção das fotos, backup automático diário de dados e fotos e um teste de restauração antes da entrega. Retenção e infraestrutura serão acordadas no quadro final. O PDF será validado pela instituição; não há garantia de aprovação por órgão fiscalizador apenas pela adoção do modelo.

---

## 5 Limites da primeira entrega

O preço cobre uma instituição, uma identidade visual, três perfis fixos, uma ficha padrão, uma checagem simples de medicamentos e um modelo de PDF individual, conforme este termo.

Não estão incluídos, além das exclusões já descritas: administração de várias instituições em uma plataforma; portal de familiares; aplicativo de loja; funcionamento offline; financeiro; estoque e compras; agendamento de visitas; comunicados; integrações externas; dashboards e gráficos adicionais; migração ou digitação de históricos de papel/planilhas; treinamento recorrente; manutenção contínua; criação de novos formulários ou relatórios.

O cadastro inicial dos dados reais será feito pela instituição, com orientação de uso. Exemplos de agenda, contatos e avisos em materiais visuais ilustram componentes e não representam entregas contratadas. Imagens e planilhas fornecidas como referência não obrigam a reproduzir todas as suas abas, fórmulas e funções.

## 6 Solicitações de alteração

Qualquer das partes poderá propor melhorias. Antes de executar uma mudança de escopo, o contratado apresentará por escrito: a alteração solicitada, o que muda na entrega, eventual valor adicional e impacto no prazo. A execução dependerá de aprovação expressa de ambas as partes, por documento ou mensagem que identifique a alteração.

**Pedir, conversar ou enviar uma referência não significa contratar a mudança.** O contratado não cobrará adicionais nem ficará obrigado a executar pedidos novos sem esse acordo prévio. Se as partes não aprovarem a alteração, permanece a entrega já combinada. O trabalho independente da mudança poderá continuar; etapas que dependam dela terão o cronograma ajustado por escrito.

São exemplos de mudança de escopo: incluir outro formulário, transformar um campo em módulo próprio, acrescentar uma integração, criar outro relatório, mudar uma regra aprovada, adicionar perfil ou instituição e alterar a ficha após sua aprovação. Uma troca de funcionalidade por outra também precisa de acordo; não se presume esforço equivalente.

**Correção de defeito** é fazer uma função entregue operar conforme o comportamento aprovado. Por exemplo, um total de fraldas calculado incorretamente é um defeito; acrescentar controle de estoque é uma nova função. Chamar uma solicitação de “ajuste” não altera sua natureza.

Antes da aprovação da ficha, permissões e PDF, estão incluídos os esclarecimentos e ajustes necessários para representar as funções descritas neste termo. Essa etapa não autoriza módulos novos. Depois da aprovação, alterações de conteúdo, comportamento ou apresentação serão avaliadas conforme esta cláusula; divergências da versão aprovada serão corrigidas como defeitos.

Alexandre consolidará os retornos da equipe e encaminhará a aprovação em nome da contratante. Sugestões de outros profissionais serão consideradas, mas mudanças de escopo dependerão desse responsável e do contratado.

---

## 7 Investimento prazo e responsabilidades

O investimento total é de **R$ 1.300,00**, incluindo as funções expressamente descritas neste termo, inclusive QR code e checagem individual simples de medicamentos.

- Adiantamento de 50% do valor total, correspondente a R$ 650,00, para início do projeto.
- Saldo de 50% do valor total, correspondente a R$ 650,00, na entrega e aprovação das funções contratadas.
- Pagamentos já realizados serão abatidos dos valores devidos; a alteração do percentual não implica cobrança em duplicidade.

O prazo estimado permanece em três semanas, contado do atendimento das condições de início: aprovação do escopo, pagamento do adiantamento e recebimento de materiais, acessos e definições necessários. A data de início e a previsão de entrega serão confirmadas por escrito, considerando o que já tiver sido realizado. Atrasos em materiais ou retornos e mudanças aprovadas terão seus efeitos no cronograma informados e acordados.

Hospedagem, domínio, serviços pagos e manutenção recorrente têm custos separados, apresentados antes da contratação. A configuração inicial e a publicação estão incluídas; pagamento e renovação da infraestrutura são de responsabilidade da contratante, salvo contratação posterior de operação. Acesso remoto depende de internet e infraestrutura disponível.

A contratante fornecerá marca, fotos e informações autorizadas, dados e orientações assistenciais, responsáveis pelas validações e dispositivos para conferir o uso. Caberá à equipe verificar o residente e o conteúdo de cada lançamento. O contratado desenvolverá, demonstrará e corrigirá as funções acordadas e orientará o uso inicial.

## 8 Entrega aceite e suporte

A entrega inclui publicação na infraestrutura acordada e orientação inicial a Alexandre e à equipe indicada. A conferência começará com dados fictícios e abrangerá acesso e permissões, cadastro com foto, QR code, fichas dos dois plantões, medicação, fraldas e totais, histórico, PDF, correções rastreáveis, telas nos dispositivos combinados, proteção de registros/fotos e backup/restauração.

O contratado apresentará os resultados para conferência. O cliente apontará de forma consolidada divergências em relação ao escopo aprovado; o contratado corrigirá e reapresentará os itens afetados. O aceite será expresso. Pedidos adicionais serão tratados pela cláusula 6 e não serão condição para aprovar funções que estejam de acordo com este termo.

Incluem-se 30 dias de suporte corretivo, contados da publicação e entrega, para defeitos das funções contratadas. Novas funções, mudanças de regras, manutenção e acompanhamento contínuo dependem de contratação separada. Esse período não reduz direitos legalmente aplicáveis.

## 9 Dados e reutilização

Os dados, fotos e registros pertencem à instituição e terão acesso restrito às pessoas autorizadas. O contratado os utilizará somente para prestar os serviços acordados, sem reutilizá-los em outras instituições.

As partes convencionam que os direitos patrimoniais sobre o software desenvolvido permanecem com o contratado, que concede à contratante licença de uso não exclusiva para a instituição atendida. O contratado poderá reutilizar, adaptar e comercializar o software para outras casas, preservando o sigilo dos dados e da identidade visual da contratante. Não há cessão exclusiva do software ou obrigação de desenvolver futuras versões gratuitamente.

---

## 10 Definições finais e aprovação

As definições abaixo devem ser preenchidas e aprovadas antes da implementação correspondente. Elas completam os detalhes das funções contratadas e não autorizam ampliar o escopo sem o procedimento da cláusula 6.

1. **Identificação:** nome oficial da instituição, dados das partes e responsável pelo aceite: [preencher].
2. **Dimensionamento inicial:** residentes, profissionais, unidade e dispositivos/navegadores usados pela equipe: [preencher].
3. **Cadastro e permissões:** dados básicos dos residentes; ações de gestor, enfermeiro e cuidador; responsável por criar contas e cadastrar medicamentos: [preencher e aprovar].
4. **Ficha de cuidados:** versão final dos campos/opções, itens obrigatórios e forma de indicar ausência de informação: [identificar arquivo ou versão aprovada].
5. **Plantões:** identificação da data da ficha noturna; forma de encerrar/complementar a ficha e corrigir registros: [preencher].
6. **Medicação:** campos e horários da checagem, confirmação por período no resumo, forma de registrar não administração e origem das orientações de insulina: [preencher].
7. **Fraldas:** limites horários de manhã/tarde/noite; registro do tipo; tratamento de lançamento atrasado e correção de uso duplicado: [preencher]. A data de consumo será sempre a data efetiva da troca.
8. **QR code:** forma de disponibilização do código e dispositivo de leitura a validar: [preencher].
9. **PDF individual:** conteúdo e modelo final, incluindo apresentação de correções: [identificar versão aprovada].
10. **Operação:** hospedagem, custos separados, retenção de backup e responsável pela operação após a entrega: [preencher].

As definições poderão constar de um anexo identificado e aprovado por escrito por ambas as partes. Permanecem necessários o preenchimento dos dados das partes e a validação dos pontos acima; itens ainda não definidos não serão tratados como autorização para funcionalidades adicionais.

### Aprovação do escopo

Declaro que li e aprovo este Termo de escopo e aceite, versão 1.1 de 03/12/2026, incluindo suas entregas, limites, investimento e procedimento para alterações. As definições finais serão registradas e aprovadas nos termos acima. Pedidos fora do escopo dependerão de acordo escrito sobre entrega, valor e prazo antes da execução.

**Contratante ou representante autorizado:**

Nome: ____________________________________________________

Assinatura: ________________________________________________

Data: ______ / ______ / __________

**Contratado:**

Nome: ____________________________________________________

Assinatura: ________________________________________________

Data: ______ / ______ / __________

A aprovação também poderá ser registrada por mensagem que identifique o nome do responsável, este documento, sua versão e data, com concordância expressa de ambas as partes. A mensagem e o arquivo aprovado deverão ser preservados juntos.
