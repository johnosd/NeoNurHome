---
name: sdd-roadmap
description: "Analisa o estado de um projeto e recomenda o próximo passo cruzando conversa, plano mestre, ADRs, features, código e evidências; apresenta roadmap e arquitetura macro atual e futura e salva um relatório datado em .docs/. Use para perguntas como qual o próximo passo, o que falta entregar, onde estamos ou revise o roadmap. Não substitui execução ou convergência de uma feature específica."
---

# SDD Roadmap

Produza um diagnóstico verificável do projeto e uma recomendação de continuidade.
Responda em português, ajustando o detalhe à pergunta. A saída deve conectar o
objetivo do produto, as decisões discutidas, a arquitetura e as entregas que faltam.
Funciona também em repositórios sem SDD; descubra as convenções locais.

## Localizar a intenção e o estado real

1. Identifique o repositório, branch, SHA e alterações locais. Leia as instruções
   aplicáveis e as regras de planejamento. Use a conversa disponível e consulte
   a memória relevante do projeto. Não presuma acesso a conversas ausentes nem
   faça varredura geral de sessões pessoais para tentar reconstruí-las.
2. Procure o **plano mestre antes de entrevistar**. Parta dos links do README e
   dos documentos que definem objetivo, MVP, arquitetura, fases e aceitação.
   Em projetos SDD, procure em `.docs/`, `.planning/`, `.sdd/` e equivalentes
   efetivamente existentes. Pesquise nomes e conteúdo como plano, roadmap,
   arquitetura, produto, entregáveis e critérios de sucesso. Não dependa de um
   nome de arquivo fixo. Se houver vários candidatos, compare escopo, autoridade,
   referências e emendas; explique a escolha ou mantenha o conflito explícito.
3. Leia a constitution/regras vigentes, ADRs aceitos e suas emendas, backlog e
   inventário das features. Para o objetivo atual, aprofunde as specs, planos,
   tasks, resultados de convergência, evidências e runbooks relevantes. Consultar
   só um checkbox ou o título de uma feature não comprova sua entrega.
4. Faça inspeção **direcionada do código**: siga os componentes, comandos,
   entradas, saídas e integrações nomeados nesses documentos. Confira módulos,
   configuração, testes e workflows que sustentam as afirmações sobre o estado
   atual. Amplie quando uma divergência mudar a recomendação; não transforme a
   consulta em auditoria indiscriminada. Informe quais áreas foram inspecionadas
   e quais foram apenas inventariadas.
5. Verifique evidências operacionais quando forem relevantes para decidir o
   próximo passo. Use integrações disponíveis para consultas remotas somente
   de leitura. Separe branch local, branch enviada, PR, integração na principal,
   CI do SHA e implantação. Se não puder consultar o remoto, declare a lacuna;
   referências Git locais e execuções antigas podem estar desatualizadas.

## Reconciliar sem fabricar certeza

Monte uma visão de rastreabilidade: **entrega/decisão → documento → código →
evidência → pendência**. Use arquivos/linhas ou links diretos para as afirmações
que determinam a recomendação; identifique data e SHA quando importarem.

- Distinga intenção aprovada, implementação observada e comprovação de uso.
  Conversa com decisão explícita pode atualizar uma escolha anterior; uma
  sugestão do assistente continua sendo proposta até ser aceita. Data mais nova
  ou código divergente não emendam automaticamente constitution ou ADR.
- Recupere o que foi discutido como decisões confirmadas, decisões superadas e
  questões abertas, com origem quando disponível. Não reabra uma decisão
  confirmada só porque um documento histórico ainda contém a regra antiga.
- Diferencie implementação local, teste sintético, prova com dados reais, CI,
  staging e produção. Uma feature convergida não significa implantação; um job
  ignorado não passou; um workflow de qualidade não demonstra operação agendada.
- Registre contradições e documentos desatualizados. Não eleja silenciosamente
  a versão mais conveniente. Se a divergência não puder ser resolvida pelas
  fontes, explique seu efeito e faça uma pergunta pontual.
- Ausência de arquivos de infraestrutura é ausência de evidência no repositório,
  não prova de inexistência de recursos externos. Ausência legítima nos dados não
  é falha técnica nem autoriza nova coleta, imputação ou ampliação de escopo.

## Recomendar o próximo passo

Escolha uma ação concreta pelo objetivo de entrega, dependências e gates reais,
não pelo próximo número de feature. Priorize um bloqueio de aceitação ou uma
entrega incompleta antes de abrir trabalho que depende dela. Explique o resultado
esperado, por que vem agora, do que depende e como será aceito.

Mostre as próximas entregas em ordem e o que pode avançar em paralelo. Para cada
uma, indique estado, dependências e critério de conclusão. Preserve o MVP e
separe evoluções futuras. Numere novas features apenas como **proposta**, após
conferir IDs existentes; não apresente uma ideia como spec já aprovada.

Quando o projeto usa SDD, indique o handoff adequado: avaliar ideia incerta,
especificar, planejar, executar ou convergir. Retome a fase pendente de uma
feature existente quando esse for o caminho. Use nomes de skills apenas se
estiverem disponíveis; esta análise não exige que outras skills existam.

Não invente prazo, percentual de produto concluído, orçamento vigente ou
capacidade da equipe. Estimativas históricas são premissas a revalidar. Se faltar
informação para escolher entre caminhos com impacto real, faça a pergunta e
continue a investigação independente que não dependa da resposta.

## Mostrar o diagnóstico

Comece pelo **próximo passo recomendado e o motivo**. Em seguida, apresente as
visões abaixo com detalhe proporcional. Em uma pergunta curta, use resumos e uma
tabela compacta; em um roadmap completo, amplie dependências e critérios.

- **O que discutimos:** decisões vigentes, propostas ainda não aceitas e pontos
  abertos. Informe se a conversa anterior não está disponível.
- **Plano mestre:** caminho/link, versão ou data, objetivo/MVP e condição de
  atualização. Diga explicitamente se não foi encontrado e onde procurou.
- **ADRs e regras:** decisões que condicionam a sequência e eventuais conflitos.
- **Features e roadmap:** entregues com nível de comprovação, em andamento e
  próximas entregas; mostre o que falta até a aceitação do produto.
- **Arquitetura macro atual (AS-IS):** componentes e fluxos observados, limites
  de execução local/remota e integrações efetivamente demonstradas.
- **Arquitetura macro futura (TO-BE):** componentes e fluxos previstos nas
  decisões aprovadas, identificando separadamente qualquer proposta nova.

Use diagramas Mermaid curtos para AS-IS e TO-BE quando ajudarem a entender o
fluxo. Marque componentes planejados ou sem comprovação e mostre as lacunas
entre os dois estados. Não copie um diagrama planejado como se fosse atual, nem
complete o desenho com uma stack presumida. Se a arquitetura futura ainda não
estiver decidida, diga isso e apresente só a direção conhecida.

Feche com a ação/comando sugerido, decisões necessárias e os limites da análise.
Um documento antigo pode continuar sendo o plano mestre, com acompanhamento
desatualizado; não crie outro plano concorrente por causa disso.

## Salvar e datar a análise

Por padrão, salve o diagnóstico completo em Markdown dentro de `.docs/` na raiz
do projeto, além de responder no chat. Respeite outro destino ou uma instrução
explícita de não gravar. Se necessário, crie a pasta de relatórios permitida pelas
instruções do projeto. O relatório é um retrato da análise, não um novo plano
mestre nem uma alteração das decisões aprovadas.

- Obtenha a data e a hora atuais do ambiente ou relógio disponível, com fuso
  explícito; não reutilize a data de uma análise anterior nem presuma o fuso.
- Use `roadmap-YYYY-MM-DD.md`. Se o nome já existir, preserve o histórico e crie
  `roadmap-YYYY-MM-DD-HHmmss.md`; em nova colisão, acrescente um sufixo numérico.
  Só atualize um relatório existente quando o usuário solicitar essa atualização.
- Registre no início: instante da análise em ISO 8601, fuso, projeto, branch,
  SHA completo e resumo das alterações locais relevantes. Se Git ou fuso não
  estiverem disponíveis, declare isso em vez de inventar valores.
- Inclua o próximo passo, decisões discutidas, plano mestre, ADRs, entregas,
  roadmap, AS-IS/TO-BE, fontes e limites da inspeção. Use links relativos para
  arquivos do projeto e links diretos para evidências remotas.
- Mantenha o relatório restrito ao diagnóstico do projeto. Não inclua seções
  de evolução, sugestões de melhoria ou manutenção da própria skill. Mesmo
  quando o usuário pedir essas sugestões junto do salvamento da análise,
  apresente-as exclusivamente no chat. Antes de salvar, confira essa separação.
- Diferencie a data da análise das datas das provas e dos testes citados. Um
  relatório salvo hoje não significa que todos os testes foram executados hoje;
  identifique o que foi conferido agora e o que é evidência histórica.
- Ao salvar uma análise anterior a pedido do usuário, preserve sua data de
  observação e registre separadamente a data de gravação. Não apresente esse
  salvamento como uma nova verificação do estado do projeto.
- Confira que o arquivo foi gravado, que a data corresponde ao nome e que os
  links locais resolvem. Na resposta final, informe a data, o próximo passo e
  um link para o relatório. Se a gravação falhar ou for vedada, entregue a
  análise no chat e explique que ela não foi persistida.

Relatórios anteriores são históricos: antes de recomendar uma ação em outra
invocação, confira novamente os fatos que podem ter mudado, sobretudo Git, CI,
integração e implantação. Não trate o último relatório como prova do estado atual.

## Entrevista quando faltar plano mestre

Depois de inventariar o que existe, reúna as perguntas que realmente faltam.
Prefira a ferramenta de perguntas estruturadas disponível; na ausência dela,
pergunte no chat. Faça uma rodada curta e preserve o progresso já confirmado.

- Qual problema, público e jornada o produto precisa atender?
- O que define a primeira entrega aceita e o que fica fora dela?
- Quais decisões, componentes existentes e restrições de operação/custo/prazo
  precisam ser preservados?
- Qual é a prioridade atual e quem valida a entrega?

Reaproveite respostas presentes nas fontes, sem obrigar o usuário a repeti-las.
Pergunte sobre arquitetura apenas onde uma escolha ainda aberta alterar o
produto ou sua operação. Com respostas obrigatórias pendentes, mantenha o
roadmap provisório; não presuma aprovação por silêncio. Se existe plano mestre,
use entrevista pontual para lacunas, não uma entrevista completa de reinício.

## Limites da ação

Por padrão, esta skill investiga em leitura, salva o relatório datado em `.docs/`
e apresenta o resultado no chat. Essa gravação não autoriza modificar o código,
o plano mestre ou os status do projeto. Não implementa a próxima feature,
não reescreve planos/ADRs, não marca tasks e
não publica, ativa ou cria recursos apenas por recomendar essas ações. Se o
usuário já autorizou um trabalho adicional, respeite esse escopo e prossiga pelo
fluxo aplicável, sem pedir a mesma autorização novamente.

Ao receber pedido de atualizar o plano mestre, preserve decisões aprovadas e o
texto das entregas futuras; reconcilie o acompanhamento com evidências e
identifique propostas de mudança. Não transforme o relatório em autorização
para alterar arquitetura. Evite reconstruções de dados, suítes extensas, acesso
a segredos ou chamadas pagas só para responder ao status.
