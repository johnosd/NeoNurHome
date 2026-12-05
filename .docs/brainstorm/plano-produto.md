# NeoNurHome — plano do produto

Atualização: 03/12/2026 · America/Sao_Paulo.  
Status: **em entrevista**. Visão funcional desejada; este documento não comprova implementação, implantação ou validação com a equipe.

## 1. Propósito e fontes

Organizar os cuidados dos residentes de uma casa de repouso em fichas por plantão, com acesso individual, autoria de cada lançamento, consulta remota pela gestão e exportação do histórico. A primeira instituição é a Casa Belotti. A intenção do desenvolvedor é reutilizar e comercializar o software para outras instituições sem compartilhar seus dados.

**Prioridade transversal confirmada:** uso rápido e eficaz durante o cuidado. Reduzir navegação, digitação repetida e procura pelo residente, incluindo leitura de QR code para abrir diretamente sua tela. Rapidez precisa ser avaliada no trabalho completo — localizar, preencher, salvar e conferir — preservando a identificação do residente e a confiabilidade dos registros.

Este é o plano funcional compartilhado. Preserva os documentos de origem e explicita o que precisa ser conciliado neles; não substitui a proposta comercial nem cria especificações técnicas.

| Fonte analisada | O que informa | Como interpretar |
|---|---|---|
| [ideias.md](ideias.md) | Intenção de white label já alinhada; evitar complexidade excessiva | Intenção confirmada; forma de operação para outras casas ainda aberta |
| [PedidoInicial.md](PedidoInicial.md) | Relato de Alexandre: login, lista de idosos, foto desejável, checagens, anotações, avanço ao próximo, consulta remota, fraldas e exportação | Necessidade de origem; exclusão de medicação foi alterada nesta entrevista |
| [Proposta aprovada](proposta-mvp-alexandre-2026-12-03.md) | Funcionalidades, limites, condições comerciais e critérios de entrega | Usuário confirmou aprovação integral em 03/12/2026 |
| [Análise das propostas](report-analise-propostas-2026-12-03.md) | Comparação documental e recomendações comerciais e operacionais | Referência histórica; recomendações de preço e mensalidade não são decisões do produto |
| [Adicional de cuidados](design-system/documentos/adicional-cuidados-diarios.md) | Uso diurno e noturno; inclusão de pressão, saturação e frequência cardíaca | Pedido complementar; detalhamento de uso pendente |
| [Ficha fotografada](design-system/documentos/formuladio-cuidados-diarios.jpeg) | Conteúdo e organização do formulário em papel | Referência de campos, inspecionada visualmente; não define sozinha regras digitais |
| [Design system](design-system/design-system-belotti-responsivo.html) | Identidade, componentes e adaptação de telas | Referência visual; exemplos de agenda, avisos e contatos não ampliam escopo |
| Respostas do usuário em 03/12/2026 | Proposta aprovada integralmente; incluir medicação; ficha por residente e plantão, com autoria de cada lançamento | Decisões vigentes desta entrevista |
| Síntese e transcrição fornecidas pelo usuário em 03/12/2026 | Horários dos turnos, campos por período, insulina quando aplicável e existência de checklist de administração | Relato do funcionamento desejado e da prática atual; arquivo XLSX, imagens e vídeo do checklist não foram disponibilizados nesta conversa nem encontrados no diretório de documentos consultado |
| Transcrição e resumo do controle de fraldas fornecidos pelo usuário em 03/12/2026 | Planilha Controle de Fraldas Novembro 2026: quantidades por residente e período, total diário e consolidado mensal | Relato do uso atual; a planilha original não foi inspecionada |

Segundo o relato encaminhado, a ficha de cuidados ainda não foi colocada em uso; a intenção anterior era adotá-la em papel. O cliente relata que a Vigilância Sanitária gostou do modelo e pediu sua adoção. Trata-se de informação relatada sobre o modelo, sem evidência anexada de aprovação formal, exigência documental completa ou aceite de um sistema digital. O checklist de medicamentos, por sua vez, já é utilizado pela casa, conforme o mesmo relato.

## 2. Atores e termos

| Ator | Responsabilidade conhecida | O que falta esclarecer |
|---|---|---|
| Gestor | Acompanhar residentes, registros e históricos; administrar conforme permissões | Quem cria contas, cadastra residentes, exporta, corrige e encerra fichas |
| Enfermeiro | Consultar e registrar cuidados conforme permissões | Diferenças de acesso e responsabilidade em relação ao cuidador |
| Cuidador | Registrar os cuidados dos plantões diurno e noturno | Alcance do preenchimento de medicação e sinais vitais |
| Residente | Pessoa a quem pertencem os registros de cuidado | Dados básicos e identificação necessários ao cadastro |
| Instituição | Fornecer dados e fotos e indicar pessoas autorizadas | Quantidade de residentes, profissionais e acessos simultâneos |
| Desenvolvedor/operador | Implantação inicial, orientação e suporte corretivo contratados | Responsabilidade posterior pela operação e acompanhamento dos backups |

**Residente** é o termo de interface proposto para o idoso/paciente/hóspede citado nas fontes. **Instituição** é a casa atendida. **Plantão** é o período diurno, das 07:00 às 19:00, ou noturno, das 19:00 às 07:00 do dia seguinte; a data de referência do noturno continua aberta. **Ficha de cuidados** reúne os cuidados de um residente em um plantão; dia e noite têm fichas separadas, com a mesma base de campos. **Lançamento** é uma contribuição identificada dentro da ficha; uma ficha pode conter contribuições de pessoas diferentes. **Resumo de medicação** é a marcação por período na ficha de cuidados. **Checklist de administração** é a ficha própria já usada para confirmar cada medicamento no momento da administração; sua inclusão digital na primeira entrega foi confirmada pelo usuário em 03/12/2026. **Intercorrência** é uma ocorrência anotada durante o cuidado. **Correção** deve preservar o conteúdo anterior e identificar quem alterou.

Usa-se “Belotti”, conforme o material visual, como referência provisória. A grafia institucional para página e PDF precisa ser confirmada: pedido e proposta também usam “Belloti”.

**Período do consumo de fraldas** significa manhã, tarde ou noite. Não é um terceiro plantão: a equipe trabalha em dois plantões, e a planilha distribui o consumo em três períodos. **Consolidado mensal** é a soma das quantidades por residente e período no mês. “Fechamento”, no relato atual, não comprova cobrança financeira, aprovação formal ou bloqueio de alterações.

## 3. Decisões vigentes e mudança de escopo

| Decisão | Origem/data | Consequência |
|---|---|---|
| Proposta aprovada integralmente | Resposta do usuário, 03/12/2026 | Foto, três perfis, fraldas, PDF, backup e demais entregas descritas são compromissos da primeira versão |
| Incluir também os campos de medicação da ficha | Resposta do usuário, 03/12/2026 | Substitui a exclusão funcional de medicação no pedido e na proposta; exige delimitar o comportamento antes de especificar |
| Ficha por residente e plantão, com autoria de cada lançamento | Resposta do usuário, 03/12/2026 | A ficha não é um registro único sem histórico de contribuições; preenchimento ocorre ao longo do turno |
| Diurno 07:00–19:00 e noturno 19:00–07:00, com fichas separadas | Síntese do cliente encaminhada pelo usuário, 03/12/2026 | Cada plantão registra somente seu período; a virada de dia não foi definida como divisão de ficha |
| Diurno registra medicação de manhã e tarde; noturno registra a noite | Síntese do cliente encaminhada pelo usuário, 03/12/2026 | Períodos de outro turno ficam sem preenchimento nessa ficha, sem significar dose não administrada |
| Insulina somente quando o residente é diabético e o preenchimento é necessário | Resposta e síntese encaminhadas pelo usuário, 03/12/2026 | Campos regular/NPH são condicionais; seguir orientações individuais informadas pela casa |
| Fraldas registradas por residente, dia e período: manhã, tarde e noite | Transcrição e resumo do cliente encaminhados pelo usuário, 03/12/2026 | Somar quantidades informadas para formar o total diário e o consolidado mensal; não limitar o controle a um subtotal único por plantão |
| Cada fralda usada gera um registro individual para o residente; contar na data da troca | Decisão do usuário, 03/12/2026 | Substitui o preenchimento digital de quantidades em espaços da planilha; uma troca às 02:00 do dia 4 conta no dia 4, inclusive na virada do mês |
| Priorizar uso rápido, com QR code para abrir diretamente o residente | Decisão do usuário, 03/12/2026 | Incluir esse ponto de entrada na experiência e reduzir passos nos lançamentos frequentes; outras melhorias de rapidez abaixo permanecem propostas até detalhamento |
| Incluir a checagem individual nesta entrega e manter R$ 1.300 para o escopo atual com QR code | Respostas do usuário na preparação do termo, 03/12/2026 | Preparar o escopo ampliado para aceite do cliente, naquele momento preservando R$ 300 de adiantamento e R$ 1.000 de saldo, condição histórica substituída nesta rodada por 50%/50%; não comprova aceite do cliente quanto ao novo termo |

A inclusão de medicação é uma decisão funcional atual. Não significa que prescrição, estoque, cálculo de dose, alertas ou um módulo completo de administração de medicamentos tenham sido aprovados. A proposta original excluía medicação. Nesta rodada, o usuário confirmou manter R$ 1.300 incluindo o escopo atual com QR code e incluir a checagem individual. A minuta de reconciliação foi preparada para aprovação do cliente; não representa aceite já recebido.

Foi preparada a [minuta de termo de escopo e aceite](termo-escopo-aceite-belotti-2026-12-03.md), versão 1.1, para aprovação do cliente. As delimitações propostas no termo, como ausência de sincronização automática entre resumo e checklist e conteúdo do PDF único, ainda dependem desse aceite; não são decisões do cliente por constarem na minuta.

Decisão posterior do usuário em 03/12/2026: página inicial como landing page institucional de uma página e pagamento em duas parcelas iguais de R$ 650 (50%/50%). A minuta v1.1 incorpora essas alterações para aceite do cliente; a proposta original foi preservada como histórico.

## 4. Primeira entrega e limites

Compromissos da proposta aprovada: sistema web para uma instituição, com identidade visual, landing page institucional de uma página e acesso ao sistema; contas individuais para três perfis fixos; cadastro de residentes com foto; ficha padrão; autoria e data/hora automáticas; correções rastreáveis; quantidade de fraldas por residente/dia com total por período; histórico individual filtrado por período; um modelo de PDF; painel de acompanhamento; uso em celular, tablet e computador; proteção de registros e fotos; backup automático diário dos dados e fotos, com teste de restauração antes da entrega; publicação na infraestrutura combinada e orientação inicial.

A ficha será organizada por residente e plantão, com o resumo de medicação de manhã/tarde no diurno e da noite no noturno e campos de insulina quando aplicáveis. O pedido complementar acrescenta pressão, saturação e frequência cardíaca. A inclusão de uma checagem individual simples de cada medicamento na primeira entrega foi confirmada pelo usuário em 03/12/2026. A validação do conjunto exato de campos continua necessária, como previsto na proposta.

O usuário acrescentou como requisito atual a entrada rápida por QR code e a prioridade de agilidade no preenchimento. Esse acréscimo integra a visão funcional vigente; formato de leitura e disponibilização dos códigos precisam ser detalhados. O usuário confirmou que esse acréscimo integra o preço total de R$ 1.300; datas de início e entrega continuam sujeitas às condições acordadas.

Condições comerciais vigentes para envio ao cliente: R$ 1.300 no total, 50% de adiantamento (R$ 650) e 50% na entrega aprovada (R$ 650), conforme alteração solicitada pelo usuário nesta rodada; estimativa de três semanas contada das condições descritas na proposta; 30 dias de suporte corretivo. A aprovação não comprova pagamento, recebimento dos materiais, início do prazo ou publicação. Hospedagem, domínio, serviços pagos e manutenção recorrente têm contratação separada. As simulações de mensalidade do relatório não foram contratadas por constarem nele.

Continuam fora do compromisso original: aplicativo nativo, operação sem internet, estoque e compras de fraldas, alertas, gráficos adicionais e administração de várias instituições em uma plataforma. Portal de familiares, agenda, avisos, contatos, cobrança automática e abertura automática de novas casas não têm aprovação funcional nas fontes.

O direito de reutilizar o software foi aprovado; dados, fotos e registros permanecem restritos à instituição. A escolha entre implantações separadas e plataforma compartilhada permanece aberta. Recomenda-se, como proposta a confirmar, começar com marca própria e implantação individual, sem adicionar um painel de várias casas ao MVP.

## 5. Reconciliação da ficha de cuidados

A fotografia identifica paciente, data e início de plantão diurno. O adicional informa uso diurno e noturno. Portanto, o rótulo diurno da imagem não deve limitar o produto ao turno do dia. A reprodução literal do papel também não resolve cardinalidade, campos obrigatórios ou relação entre opções.

| Grupo observado | Conteúdo da referência | Definição ainda necessária |
|---|---|---|
| Identificação e plantão | Residente; diurno 07:00–19:00 ou noturno 19:00–07:00; ficha separada por turno | Data de referência do noturno, participantes e possibilidade de lançamento posterior |
| Mobilidade e auxílio | Deambula, cadeirante, andador, com auxílio, sozinho, acamado | Separar condições que podem coexistir; distinguir condição do residente de observação no turno |
| Higiene corporal e bucal | Tipos de banho, auxílio, frequência de higiene bucal, cabelo, barba e depilação íntima | Seleções combináveis, contagens e situações em que não se aplica |
| Pele e unhas | Pele íntegra ou lesão/local/material; corte/esmalte e feridas entre dedos dos pés | Campos condicionais e significado dos termos a validar com a equipe |
| Eliminações urinárias | Forma de eliminação, dispositivos, alterações, odor e características da diurese | Validar siglas e redação do papel; necessidade de vários horários e volumes no turno |
| Drenagem urinária | Orientação para anotar esvaziamentos, características e volume em ml, referindo outra planilha | Confirmar se essa planilha será incorporada ou se haverá apenas anotação nesta entrega |
| Eliminações fecais | Local, odor, características, ausência, constipação e ocorrências por dia | Definir contagens, períodos e opções compatíveis sem misturar dado diário e por plantão |
| Resumo de medicação | Diurno: manhã e tarde; noturno: noite; confirmação de hóspede medicado | Confirmação separada por período ou única no plantão; como registrar recusa, ausência ou administração parcial |
| Insulina | Regular/NPH em UI quando necessário para residente diabético, conforme orientações individuais | Origem das orientações, responsável por mantê-las e como registrar quantidade efetivamente administrada; faixas sugeridas não aprovadas |
| Sono e repouso | Horário em que dormiu; insônia, agitação, agressividade, sono tranquilo ou outra opção | Mais de um intervalo, combinações de opções e observações necessárias |
| Nutrição | Síntese atual informa via oral; imagem também traz via enteral e refeições sim/não | Confirmar se via enteral continua necessária; registrar por refeição ou resumo do plantão |
| Intercorrências | Texto livre | Possibilidade de várias ocorrências, horários e autoria |
| Sinais vitais, no adicional | Pressão, saturação e frequência cardíaca | Formato, unidades, horário de aferição e múltiplas medições |
| Fraldas | Um registro por fralda usada, vinculado ao residente e à data da troca; totais calculados por dia e mês, com manhã/tarde/noite | Limites horários dos três períodos, tipo de fralda por registro e possibilidade de lançamento atrasado |

Não preencher automaticamente ausência de informação como “normal”, “não”, zero, cuidado realizado ou medicação administrada é uma regra proposta para preservar o significado do registro. Estados como não observado, não realizado e não se aplica precisam de validação com a casa. Unidades e siglas serão confirmadas com a equipe; esta análise não estabelece protocolos assistenciais.

### Medicação: duas fichas com finalidades diferentes

Na ficha de cuidados, o cliente descreveu um resumo por período, acompanhado da confirmação de que o residente foi medicado. O diurno preenche manhã e tarde; o noturno preenche apenas noite. O relato ainda não define se a confirmação sim/não é feita uma vez por turno ou para cada período. Não se deve inferir que uma confirmação única comprova todos os medicamentos de manhã e tarde, nem preencher o resumo automaticamente a partir do checklist sem decisão explícita.

O checklist já usado pela casa apresenta uma grade mensal por residente e medicamento. Conforme a transcrição fornecida, há blocos de manhã, com janela de 07:00–08:00, e tarde, às 12:00; linhas de medicamentos contêm nome, apresentação/concentração e quantidade informada. As colunas representam os dias do mês, com dias 1 a 20 visíveis na fonte descrita. Existe outro bloco cujo título e itens estavam encobertos; seu conteúdo não foi inferido. Essa estrutura não comprova como são tratados meses completos, noite, alterações de orientação ou faltas de administração.

O resultado pretendido para o checklist é permitir ao cuidador confirmar, no momento da administração, o medicamento correspondente. Com sua inclusão confirmada, definir quem cadastra e atualiza os medicamentos/horários, o significado da marcação, tratamento de recusa ou dose não dada e correção de marcação equivocada. A integração com o resumo de cuidados e o formato de exportação continuam pendentes. A transcrição orienta a entrevista; não equivale à inspeção do arquivo XLSX, das imagens ou do vídeo mencionados. Dados identificadores e lista individual de medicamentos não precisam ser reproduzidos neste plano geral.

Para insulina, a síntese sugere opções de 1 a 10 para regular e de 1 a 30 para NPH, e descreve NPH como dose diária fixa do residente. Esses números são sugestões do relato, sem aprovação como limites de formulário ou regra assistencial. Não foi acordado cálculo, recomendação ou escolha automática de dose pelo sistema. Também falta esclarecer o registro de glicemia, caso a casa queira relacionar a anotação às orientações individuais; esse campo não está aprovado por inferência.

### Data e identificação automáticas

A autoria automática de cada lançamento já faz parte da proposta aprovada: usar a conta individual de quem salva. Entrar no sistema identifica o usuário, mas não representa assinatura de um cuidado ainda não registrado nem transfere a ele a autoria de toda a ficha.

O cliente solicitou avaliar atualização automática da data. Proposta de funcionamento a confirmar: ao abrir uma nova ficha, sugerir o plantão e sua data pelo horário da instituição; ao salvar, registrar o instante real da gravação. Uma ficha já iniciada precisa conservar sua identificação quando o relógio passar da meia-noite ou mudar de turno. Data do plantão, horário da ocorrência e instante de gravação são informações distintas. A regra da data do noturno e eventuais ajustes manuais precisam ser respondidos antes de fechar a automação.

### Controle de fraldas e consolidado mensal

A casa já usa uma planilha que identifica os residentes e o tipo de fralda, com exemplos “comum” e “calcinha”. O histórico em papel distribui quantidades por manhã, tarde e noite em espaços 1/2/3. Na entrevista de 03/12/2026, o usuário decidiu que esses espaços não serão reproduzidos no sistema: **a cada fralda usada, o profissional insere um registro para o residente**. Cada registro representa uma unidade; totais não serão digitados como lançamentos adicionais.

O resultado funcional confirmado é:

- Registro individual: uma fralda usada, residente, data e horário da troca, com autoria e instante de gravação identificados. O formato de captura e eventual lançamento posterior ainda serão detalhados.
- Quantidade do período: contagem dos registros válidos daquele residente na manhã, tarde ou noite da data efetiva da troca. Limites horários dos três períodos ainda precisam de definição; propõe-se classificar pelo horário, sem nova digitação do período pelo profissional.
- Total diário: contagem dos registros válidos do residente naquela data, equivalente a manhã + tarde + noite.
- Consolidado mensal por residente: contagem dos registros válidos por manhã, tarde e noite no mês, com total geral. Diário e mensal são calculados automaticamente a partir dos mesmos registros.

Exemplo reconstruído para conferir a soma: duas fraldas pela manhã, uma à tarde e uma à noite resultam em quatro no dia. Se houver mais duas pela manhã no outro dia, o consolidado desses dois dias será manhã 4, tarde 1, noite 1 e geral 6. É uma ilustração, sem reproduzir dados reais da planilha.

A planilha relatada cobre novembro, do dia 1 ao dia 30. Isso não limita o produto a 30 dias: a proposta de calendário digital deve respeitar os dias do mês selecionado, incluindo meses de 28, 29 e 31 dias. Como a planilha identifica o tipo por residente, registrar esse dado está indicado pela fonte; falta confirmar se um residente pode usar tipos diferentes no mesmo dia e se o consolidado precisa distingui-los. Estoque, compras, preço e cobrança não foram acrescentados ao controle de consumo.

Registrar uma vez cada fralda usada e calcular o diário e o mensal é o comportamento digital escolhido, sem implementação comprovada. Se o consumo aparecer na ficha de cuidados e na visão de fraldas, ambas consultam os mesmos registros, sem dupla contagem. O local de preenchimento na interface ainda será definido.

O consumo pertence à data efetiva da troca, conforme decisão do usuário em 03/12/2026. Uma troca às 02:00 do dia 4 conta no dia 4, embora a ficha do plantão tenha começado às 19:00 do dia 3. Uma troca às 02:00 de 1º de janeiro conta em janeiro; uma às 23:00 de 31 de dezembro conta em dezembro. A escolha da data que identifica a ficha noturna continua pendente e não altera essa regra do consumo.

“Fechamento mensal” foi descrito como consolidação de somas. Não há decisão de travar o mês, exigir aprovação ou gerar outro modelo de PDF. Consulta, eventual exportação do consolidado e correções após o fechamento precisam ser delimitadas antes de acrescentar esses comportamentos ao escopo. Correções devem manter autoria e rastro conforme o compromisso transversal; como os totais serão apresentados após a correção ainda será validado.

## 6. Jornadas reconstruídas

### Preparar o uso

Pessoa autorizada da instituição fornece marca, profissionais e dados básicos dos residentes. Um responsável ainda a definir cria os acessos individuais e cadastros com foto. O profissional entra com sua própria conta e encontra os residentes que pode consultar. O ponto de sucesso é conseguir identificar corretamente o residente e iniciar o registro com seu próprio usuário; a matriz de permissões ainda condiciona essa jornada.

### Registrar um plantão

**Entrada rápida por QR code:** o profissional lê o código vinculado ao residente e chega à sua tela, sem percorrer a lista geral. Se precisar entrar com usuário e senha, o destino deve ser retomado após a autenticação; o acesso continua sujeito às permissões existentes. A tela exibe nome e foto para conferência antes de registrar qualquer cuidado. A leitura apenas abre o residente: cada lançamento continua dependendo de ação do profissional.

Da tela do residente, o profissional acessa a ficha correspondente e as ações frequentes, como registrar uma fralda. Se o código não puder ser lido ou não corresponder a um residente disponível para aquele usuário, deve haver caminho de recuperação pela busca/lista, com explicação compreensível. Formato do leitor, geração e disponibilização física dos códigos ainda serão detalhados. Não se pressupõe compra de leitor ou uso obrigatório de um aplicativo externo.

Uma cuidadora inicia o turno noturno às 19:00 e acessa o sistema pelo navegador com sua conta. Seleciona o residente pela identificação e foto, informa ou confirma o plantão e encontra a ficha noturna correspondente, separada da ficha diurna de 07:00–19:00. Ao prestar os cuidados, acrescenta checagens, quantidades, medições e intercorrências do seu turno. No resumo de medicação, preenche somente a noite; manhã e tarde pertencem à ficha diurna. Preenche insulina se aplicável ao residente diabético e necessária conforme orientação individual. Cada lançamento identifica o usuário e o instante em que foi gravado. Se outra pessoa contribuir no mesmo plantão, a ficha precisa manter distinguíveis as contribuições.

À meia-noite, o plantão continua até as 07:00; não foi solicitada uma segunda ficha apenas pela mudança de dia. A qual data essa ficha pertence e como suas ocorrências entram em consultas e totais diários ainda precisam ser definidos. No turno seguinte, o profissional trabalha na ficha diurna correspondente, sem reaproveitar confirmações de cuidado do plantão anterior.

Depois de salvar, a cuidadora recebe confirmação compreensível e segue para o próximo residente. Pode voltar à ficha ao longo do turno. O ponto de sucesso de um lançamento é a confirmação de gravação e sua presença no histórico; isso não equivale a declarar o plantão completo. Criação da ficha, coexistência de autores e encerramento ainda exigem regras para evitar sobrescrita e conclusão indevida.

É preciso distinguir o horário da ocorrência/medição do horário automático de gravação quando houver preenchimento posterior. Essa distinção é proposta a confirmar, incluindo quem pode informar atraso ou corrigir a data de referência.

### Consultar e exportar

O gestor autorizado acessa remotamente, seleciona o residente e o período e consulta o histórico dos plantões. Solicita o PDF no modelo único acordado, contendo identificação da instituição e do residente, período, registros, responsáveis e datas/horários. O resultado esperado é um arquivo legível e coerente com o histórico consultado. A casa valida conteúdo e apresentação; não há comprovação documental de aceitação por fiscalização.

O relato de que a Vigilância Sanitária gostou do modelo em papel é contexto para essa validação e não resolve o conteúdo final do PDF ou a apresentação do checklist de medicamentos incluído.

O tratamento de correções, lacunas, fichas incompletas e data de referência do noturno precisa ficar explícito no histórico e no PDF. Sem registros no período, o produto deve distinguir ausência de dados de ausência de intercorrências; a forma de apresentação ainda será validada.

### Acompanhar fraldas e conferir o mês

Ao usar uma fralda, o profissional seleciona ou confirma o residente e registra esse uso. A gravação representa uma unidade e identifica sua autoria; data e horário da troca determinam a atribuição ao dia e ao mês. O produto confirma o registro e calcula os totais a partir dos usos válidos. Não há campos Manhã 1/2/3 nem preenchimento manual de subtotais para replicar a planilha. A classificação por manhã/tarde/noite depende dos limites horários ainda a definir.

O sistema oferece o total diário e, para o mês escolhido, a visão consolidada por residente e por manhã/tarde/noite. Ao fim do mês, a pessoa responsável pelo controle, ainda a identificar, confere os totais sem somá-los novamente à mão. A conclusão dessa jornada é ter o consumo mensal conferível; não equivale a um fechamento financeiro ou a bloqueio do histórico.

Sem registros, a contagem é zero usos registrados, sem comprovar que nenhuma troca deixou de ser anotada. Em caso de registro duplicado, residente errado ou horário incorreto, o tratamento precisa preservar o rastro e atualizar o diário e o mensal sem dupla contagem; permissões e mecanismo de correção/anulação ainda serão definidos. Se uma noite atravessar o fim do mês, cada uso entra no mês da data efetiva da troca, independentemente da data que identifica a ficha do plantão.

### Corrigir e recuperar

Quando alguém identifica informação errada, uma pessoa com permissão solicita a correção. A versão anterior é preservada e a alteração identifica o responsável, conforme compromisso aprovado. Quem pode corrigir, se exige justificativa e como o histórico/PDF mostram as versões permanecem abertos. Corrigir uma quantidade não deve somar a versão anterior e a corrigida no total vigente; esta é uma regra proposta para validação.

Se o salvamento falhar ou a conexão cair, o profissional precisa perceber que a gravação não foi confirmada. Preservar o preenchimento para nova tentativa e impedir duplicações são comportamentos propostos, sujeitos à especificação. A primeira versão depende de internet; isso não autoriza prometer operação offline ou recuperação de texto após fechar o navegador.

Se dois profissionais alterarem a mesma informação, o resultado não pode ser definido por sobrescrita silenciosa sem regra acordada. Se um residente sair da casa ou uma conta for desativada, o destino do histórico, da autoria e dos acessos precisa ser decidido. Exclusão real, arquivamento e retenção não são tratados como equivalentes nem foram escolhidos nesta entrevista.

## 7. Interface e identidade

O design system fornece paleta marfim/marrom/bronze, Fraunces e Inter, componentes e padrões responsivos. O próprio arquivo distingue identidade aprovada de extensões propostas. A referência funcional será o fluxo de residentes e cuidados; agenda, visitas, avisos e contatos são exemplos demonstrativos.

Aplicação proposta: identidade e foto do residente visíveis durante o preenchimento; indicação clara do plantão; agrupamento dos campos para uso por toque; ação de salvar e seguir; feedback de erro e de gravação; histórico legível como cartões ou tabela conforme o espaço. Preservar foco, teclado, rótulos e mensagens dos componentes durante a adaptação. A experiência extensa de cuidados precisa ser validada com conteúdo realista; o catálogo visual não comprova usabilidade da ficha nem acessibilidade do aplicativo final.

### Preenchimento rápido

QR code e prioridade de agilidade são requisitos confirmados. As seguintes soluções são propostas para o detalhamento da experiência, sem ampliar automaticamente o produto para novas tecnologias ou automações:

- Ações frequentes próximas à identificação do residente. Proposta para fraldas: botão “Registrar fralda”, uma unidade por ação, com confirmação clara de gravação e sem exigir preencher toda a ficha.
- Aproveitar o contexto já conhecido: residente selecionado e usuário autenticado; sugerir data/hora e plantão quando a regra estiver definida, evitando redigitação.
- Usar seleções e campos numéricos adequados ao dado, mostrando complementos somente quando necessários, como local de lesão e insulina quando aplicável.
- Permitir continuar na ficha do mesmo residente ou seguir ao próximo, conforme a tarefa, sem repetir login ou seleção de informações já conhecidas enquanto a sessão for válida.
- Exibir o que foi salvo e o que ainda aguarda gravação; evitar perda de preenchimento e duplicação quando houver nova tentativa ou toques repetidos.
- Reaproveitar dados estáveis do cadastro; respostas assistenciais e confirmações de execução exigem registro do turno correspondente. Não usar o preenchimento do plantão anterior para declarar um cuidado realizado agora.

Na validação com a equipe, observar tempo e número de passos para abrir um residente por QR, registrar uma fralda e preencher cuidados frequentes, além de erros de seleção, duplicações e retrabalho. Ainda não foram definidos limites numéricos de tempo ou toques. Reconhecimento de voz, NFC, inteligência artificial e funcionamento offline não foram adicionados por interpretação do pedido de rapidez.

## 8. Critérios observáveis de sucesso

- Um profissional registra cuidados de um residente, confirma a gravação e segue ao próximo sem perder a identificação de quem está atendendo.
- A leitura do QR code abre diretamente o residente correto para um usuário autorizado, retomando esse destino após login quando necessário; falha de leitura permite usar busca/lista.
- A equipe consegue executar lançamentos frequentes com poucos passos e feedback compreensível. A avaliação inclui tempo, digitação e erros no fluxo completo, sem meta numérica inventada ou afirmação de desempenho já comprovado.
- A ficha distingue residentes, plantões e autores, inclusive quando várias pessoas contribuem no mesmo turno.
- Gestão encontra o histórico de um residente/período; o PDF reproduz o conteúdo segundo o modelo aprovado.
- Cada fralda usada gera um registro individual por residente. Diário e mensal contam os registros pela data efetiva da troca, inclusive na virada do dia e mês, sem dupla contagem entre ficha e visão de consumo. Limites de manhã/tarde/noite ainda precisam ser definidos.
- Correções preservam o anterior e identificam o responsável; informações ausentes não aparecem como cuidado comprovado.
- Contas sem permissão não acessam registros ou fotos; dados de uma casa não acompanham a reutilização do software.
- Backup diário e restauração são demonstrados antes da entrega; retenção e responsabilidade operacional precisam ser acordadas.

Esses critérios são metas de aceite, sem evidência de execução nesta análise. A proposta prevê validação inicial com dados fictícios, dispositivos e perfis, PDF e recuperação de backup. Adoção pela equipe, redução de tempo e adequação ao uso real ainda não foram demonstradas.

## 9. Perguntas abertas e próximo passo

| Prioridade | Decisão pendente | Por que muda o produto |
|---|---|---|
| Essencial — próxima rodada | Data de referência que identifica a ficha noturna | A data de cada uso de fralda já está definida como a data efetiva da troca; falta apenas identificar a ficha que atravessa dois dias |
| Detalhamento de fraldas | Limites horários de manhã/tarde/noite, tipos diferentes e lançamento atrasado | Um registro por unidade e contagem pela data da troca já estão decididos; espaços 1/2/3 deixam de ser uma dúvida do produto digital |
| Detalhamento da entrada rápida | Onde o QR ficará disponível, quem gera/distribui os códigos e como a equipe fará a leitura | QR para abrir o residente já está decidido; a forma de uso deve ser compatível com a rotina e os dispositivos disponíveis |
| Essencial para checklist | Quem mantém os medicamentos/horários; confirmação e exceções; relação com resumo e PDF | Define o trabalho do cuidador e do responsável pelas orientações, sem inferir integração automática |
| Essencial para medicação da ficha | Confirmação por período, situações de administração parcial e origem das orientações de insulina | Evita que o resumo declare mais cuidados do que foram efetivamente registrados |
| Essencial — próxima rodada | Quem pode consultar, cadastrar, lançar, corrigir, exportar, administrar e encerrar; existe encerramento formal? | Define colaboração, edição posterior e significado de ficha concluída |
| Essencial para fechar a ficha | Campos obrigatórios/opcionais, estados de ausência, medições repetidas, detalhes de diurese e refeições | Evita reproduzir ambiguidades do papel no registro digital |
| Essencial para histórico | Correções e versões no PDF; saída de residente, desativação de conta e exclusão | Determina preservação de autoria e informação dependente |
| Essencial para entrega | Cadastro mínimo, volumes, modelo de PDF, responsáveis por validação e grafia da instituição | Delimita o aceite e o dimensionamento |
| Operacional antes da publicação | Infraestrutura, retenção de backup, acesso à restauração e responsável pela rotina | Completa compromissos já assumidos sem escolher fornecedor aqui |
| Evolução comercial | Primeiras revendas por implantação individual ou plataforma compartilhada | Define esforço de revenda; a proposta atual cobre uma casa |

Próximo passo: revisar com o cliente o termo de escopo e esclarecer a identificação da ficha noturna. Checklist individual e manutenção de R$ 1.300 para o escopo atual com QR code foram confirmados pelo usuário; o aceite do novo termo pelo cliente ainda está pendente. Fraldas já têm dinâmica digital definida: um registro por unidade usada, atribuição à data efetiva da troca e totais diários/mensais automáticos. Depois detalhar limites dos períodos, permissões, encerramento e exceções de preenchimento. Incorporar respostas neste plano antes de fechar a ficha e as jornadas. Reconciliar a proposta aprovada quanto à medicação, ao escopo e aos impactos comerciais e encaminhar uma entrega delimitada para `sdd-specify`. Não iniciar automaticamente especificação, arquitetura ou implementação.

Não foram encontrados plano mestre anterior, constitution, ADRs, specs ou backlog na busca dirigida deste projeto. Nenhum desses artefatos foi criado ou alterado. Os sete documentos de origem foram preservados.
