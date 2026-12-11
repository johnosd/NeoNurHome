# Feature Specification: Variáveis de cuidado

**Feature Branch:** `015-variaveis-cuidado`  
**Created:** 2026-12-11  
**Status:** Convergida

## Context

Hoje, cada campo de um formulário de cuidado (010) é definido dentro do próprio modelo e tem só uma chave interna, sem significado fora dele. O seed mostra o efeito: "Temperatura", "Frequência cardíaca", "Sistólica", "Diastólica", "Saturação" e "Glicemia" existem em dois modelos prontos ("Sinais vitais" e "Controle diário"), mas o sistema não sabe que são a mesma medida. Já "Intercorrências" é texto longo em um modelo e escolha múltipla em outro, com o mesmo nome e outro significado.

A equipe quer, no futuro, consultar a evolução de uma medida de um residente (temperatura dos últimos 30 dias, glicemia ao longo do tempo) e saber quantos residentes tiveram pressão alta na semana ou no mês. Isso exige que a mesma medida tenha o mesmo significado em qualquer formulário e que cada valor medido seja fácil de consultar.

Esta feature é a **etapa 1 de 2**. Ela cria a base de dados; a etapa 2 (relatório de evolução no perfil do residente e painel agregado) será outra spec e só consulta o que esta etapa deixar gravado.

- **Variável**: uma informação definida uma vez, com significado fixo (ex.: "Temperatura", em °C). Os formulários de cuidado **referenciam** variáveis, em vez de redefinir a medida a cada modelo.
- **Observação**: cada valor registrado num atendimento concluído, gravado como uma linha própria e consultável, com a fotografia do que valia naquele momento.
- **Campo livre**: um campo que continua existindo sem variável, para o que a equipe ainda não padronizou. Seus valores também ficam consultáveis, e o gestor pode ligá-lo a uma variável depois.

Decisões do usuário em 2026-12-11 (conversa sobre o modelo de dados): as variáveis formam um catálogo central criado pelo gestor, com catálogo inicial vindo do que existe hoje; a faixa de referência fica na própria variável; a entrega é feita em duas etapas. Regra geral de reuso: `.planning/memory/dados-reuso.md`.

## Scope

### Included

- **Catálogo de variáveis**, com catálogo inicial derivado dos 10 modelos prontos (010, FR-034), gravado uma única vez por ambiente.
- Cada variável tem: nome, código estável, tipo (os mesmos 8 tipos da 010), unidade (opcional), faixa de referência (números), alternativas (escolhas), situação (ativa ou desativada) e histórico de mudanças.
- **Gestor** cria, edita, desativa e reativa variáveis. Enfermeiro e cuidador não alteram o catálogo.
- No **editor de modelos** (010), cada campo passa a ser "Variável do catálogo" ou "Campo livre". O editor oferece a variável e permite o campo livre.
- Campo ligado a variável herda nome, tipo, unidade, faixa e alternativas da variável. O formulário mantém ordem, grupo e obrigatoriedade.
- **Observações**: ao concluir um atendimento (012), cada valor informado é gravado como uma linha, para campos de variável e para campos livres. Correções de registros concluídos atualizam o valor vigente e preservam o anterior.
- **Vínculo retroativo**: o gestor liga um campo livre a uma variável, e os registros anteriores desse campo passam a compor a série da variável, sem alterar os registros originais.
- Eventos do catálogo e dos vínculos em Configurações › Logs.
- Consulta de observações disponível ao backend (por residente, variável e período; por variável e período), sem tela e sem endpoint novo.
- Os 10 modelos prontos passam a usar as variáveis, inclusive nos ambientes que já os têm (prévia).

### Out of Scope

- **Etapa 2**: relatório de evolução no perfil do residente (30 dias, 1 mês, 3 meses), gráficos, painel agregado ("quantos residentes com pressão alta") e qualquer exportação. O backlog (entrega 4) registra "outros modelos de relatório" e "gráficos adicionais" como fora do contrato v2.2; a etapa 2 só será especificada com a decisão do usuário sobre esse escopo.
- Faixa de referência por residente (ex.: hipertenso com meta diferente).
- Notificação, alerta ativo ou bloqueio de registro por valor fora da faixa (a faixa continua só informativa, como na 010, FR-016).
- Conversão automática entre unidades.
- Excluir variável. Só desativa.
- Uso de variáveis nas telas de insumos e medicação (futuras).
- Uso dos dados por IA ou por serviço externo (exige ADR antes: dado de saúde, LGPD).
- Preencher observações dos atendimentos já concluídos antes desta entrega.
- Mudar a Rotina, a associação (011) ou a observação por horário (013), além da gravação das observações na conclusão e na correção.

## Clarifications

### Sessão 2026-12-11

- Q: Quem cria as variáveis, e com que catálogo se começa? → A: Sai com um catálogo inicial baseado no que existe hoje; criar e editar fica com o gestor.
- Q: Onde fica a faixa de referência? → A: Na própria variável, uma só para todos os formulários. Faixa por residente fica para o futuro.
- Q: Como entregar? → A: Em duas etapas: variáveis e formulários primeiro; relatórios e painel depois.
- Q: A variável precisa vir antes do campo? → A: Sim. O formulário reutiliza a variável, e ela sempre se refere à mesma informação (ex.: temperatura).
- Q: Remover um campo de um formulário que já foi preenchido muitas vezes? → A: O histórico fica. Numa consulta em colunas, a medida aparece preenchida até a última vez e vazia depois, sem apagar nem alterar nada.
- Q: Pode haver campo livre? → A: Sim, de qualquer tipo. O editor oferece criar uma variável, mas permite o campo livre. O ideal é que o campo livre também sirva a relatórios no futuro, embora a variável seja muito mais fácil de usar.
- Q: Um campo livre já preenchido pode virar variável? → A: Sim, com vínculo retroativo: o histórico dele passa a valer na série da variável.
- Q: O que o enfermeiro faz quando falta a variável certa? → A: Usa um campo livre e pede ao gestor, que cria a variável e liga o campo.
- Q: Quando a faixa de uma variável muda, vale desde quando? → A: Já para tudo que ainda vai ser preenchido, sem criar versão de formulário. Cada observação já gravada guarda a faixa que valia quando foi registrada.
- Q: O que muda nas alternativas de uma variável de escolha já usada? → A: Acrescentar, reordenar e desativar. Não renomeia nem remove alternativa usada.
- Q: E os atendimentos já concluídos na prévia (dados fictícios)? → A: Ficam como estão. Observações só a partir desta entrega.
- Q: Depois que a variável de escolha é usada, só a alternativa já respondida fica presa? → A: Não. Todas as existentes ficam presas; mudar é desativar e acrescentar outra (emenda do FR-007, depois da convergência).
- Q: Os modelos prontos ganham uma versão nova ao passar a usar as variáveis? → A: Não. Os campos são ligados às variáveis sem criar versão, para valer também para quem já está associado a uma versão antiga (emenda do FR-015, vinda do planejamento).

## User Scenarios & Testing

### User Story 1 - Montar formulários com variáveis do catálogo (Priority: P1)

Ao criar ou editar um modelo de cuidado, gestor ou enfermeiro escolhe, para cada campo, uma variável do catálogo (ex.: "Temperatura") ou um campo livre. Os 10 modelos prontos já usam as variáveis.

**Independent Test:** abrir o editor, adicionar a variável "Temperatura" a um modelo novo, ver unidade, faixa e tipo herdados, salvar e confirmar que o modelo "Sinais vitais" e o novo apontam para a mesma variável.

**Acceptance Scenarios:**

1. **Given** o editor de um modelo, **When** o usuário adiciona um campo, **Then** escolhe entre "Variável do catálogo" (lista de variáveis ativas, com busca) e "Campo livre".
2. **Given** um campo ligado a "Temperatura", **When** o usuário o vê no editor e na prévia, **Then** nome, tipo, unidade e faixa vêm da variável e não são editáveis ali; grupo e obrigatoriedade continuam editáveis.
3. **Given** uma variável já usada num campo do modelo, **When** o usuário tenta adicioná-la de novo ao mesmo modelo, **Then** o editor recusa e indica o campo existente.
4. **Given** o enfermeiro sem a variável que precisa, **When** adiciona um campo, **Then** pode escolher "Campo livre"; a opção de criar variável não aparece para ele.
5. **Given** os modelos prontos após esta entrega, **When** o gestor abre "Sinais vitais" e "Controle diário", **Then** os campos de Temperatura, FC, Saturação, Sistólica, Diastólica e Glicemia são as mesmas variáveis nos dois.
6. **Given** o gestor no editor, **When** adiciona um campo e a variável não existe, **Then** o editor oferece criá-la ali e voltar ao campo.

### User Story 2 - Gravar cada valor como observação consultável (Priority: P1)

Quando um atendimento é concluído na Rotina, cada valor preenchido vira uma observação: residente, instante real, variável (ou campo livre), valor, unidade, faixa e alerta daquele momento, modelo e versão, autor.

**Independent Test:** concluir um atendimento de "Sinais vitais" com temperatura 38,2 °C, consultar as observações do residente pela variável Temperatura e obter exatamente esse valor, com a unidade e a faixa vigentes, sem informar chave de campo nem versão.

**Acceptance Scenarios:**

1. **Given** um atendimento com campos de variável e campos livres preenchidos, **When** é concluído, **Then** cada valor preenchido gera uma observação, e campos vazios não geram nenhuma.
2. **Given** uma escolha múltipla com três alternativas marcadas, **When** o atendimento é concluído, **Then** existem três observações, uma por alternativa, consultáveis separadamente.
3. **Given** um atendimento concluído, **When** o usuário corrige o registro, **Then** o valor vigente da consulta é o corrigido, e o anterior continua preservado, identificado como substituído, com autor e instante da correção.
4. **Given** o envio repetido da mesma conclusão (duplo toque, rede instável), **Then** não surgem observações duplicadas.
5. **Given** um atendimento "Não realizado" ou cancelado, **Then** nenhuma observação é gravada.
6. **Given** um valor acima da faixa da variável, **When** concluído, **Then** a observação guarda o alerta "alto" daquele momento, e mudar a faixa depois não altera esse alerta.
7. **Given** um campo removido de um modelo depois de preenchido, **When** se consulta o período, **Then** os valores antigos continuam, e não há valores depois da última vez preenchida.

### User Story 3 - Gestor mantém o catálogo de variáveis (Priority: P2)

O gestor vê as variáveis, cria uma nova, edita nome, faixa e alternativas, desativa e reativa, e consulta o histórico de cada uma.

**Independent Test:** como gestor, criar "Peso" (decimal, kg), mudar a faixa da Temperatura, desativar e reativar uma variável, e conferir cada ação no histórico da variável e em Logs.

**Acceptance Scenarios:**

1. **Given** o gestor na área de Cuidados, **When** abre as variáveis, **Then** vê a lista com nome, tipo, unidade, faixa, situação e em quantos modelos é usada, com busca.
2. **Given** uma variável nunca usada, **When** o gestor edita tipo ou unidade, **Then** a mudança é aceita.
3. **Given** uma variável já usada em algum modelo ou registro, **When** o gestor tenta mudar tipo ou unidade, **Then** o sistema recusa e orienta a criar outra variável.
4. **Given** a faixa da Temperatura alterada, **When** um atendimento aberto é concluído, **Then** o alerta usa a faixa nova; observações anteriores mantêm a faixa de quando foram gravadas.
5. **Given** uma variável de escolha já usada, **When** o gestor acrescenta, reordena ou desativa alternativas, **Then** é aceito; renomear ou remover alternativa já usada é recusado.
6. **Given** uma variável desativada, **Then** não aparece para novos campos, mas continua funcionando nos modelos que já a usam e nos registros antigos.
7. **Given** o enfermeiro ou o cuidador, **When** tenta criar, editar, desativar ou reativar variável, **Then** o servidor recusa. O enfermeiro consulta o catálogo ao montar formulários.

### User Story 4 - Ligar um campo livre a uma variável (Priority: P2)

O gestor escolhe um campo livre de um modelo e o liga a uma variável compatível. Os registros anteriores do campo passam a fazer parte da série da variável.

**Independent Test:** num modelo com o campo livre "Peso (kg)" já preenchido em dois atendimentos, ligar à variável "Peso" e consultar a série: os dois valores anteriores e os novos aparecem juntos.

**Acceptance Scenarios:**

1. **Given** um campo livre com tipo e unidade compatíveis, **When** o gestor o liga à variável, **Then** observações anteriores e futuras desse campo entram na série da variável.
2. **Given** tipo incompatível, ou unidade diferente da variável, **When** o gestor tenta ligar, **Then** o sistema recusa e explica o motivo.
3. **Given** o campo livre sem unidade, **When** a variável tem unidade, **Then** o gestor precisa confirmar que os valores já gravados estão nessa unidade.
4. **Given** a ligação feita, **Then** os registros originais não mudam; o vínculo guarda autor e instante e aparece em Logs; refazer o vínculo substitui o vigente e preserva o anterior.
5. **Given** que ligar faria a variável aparecer duas vezes no mesmo atendimento, **Then** o sistema recusa.

### Edge Cases

- **Variável repetida no mesmo modelo:** recusada no editor e no servidor.
- **Variável desativada em modelo existente:** o modelo continua funcionando. Quem edita esse modelo vê o aviso e pode mantê-la, mas não a adicionar a outros campos.
- **Renomear variável:** o nome novo vale daí em diante; as observações guardam o nome da época e o código, que não muda.
- **Alternativa desativada já respondida:** a correção de um registro antigo mantém essa resposta visível; não é possível escolhê-la numa resposta nova.
- **Dois gestores editando a mesma variável:** a segunda gravação é recusada, com oferta de recarregar, sem sobrescrever; repetir o mesmo envio não cria duas versões.
- **Campo opcional vazio:** nenhuma observação; nunca zero.
- **Cuidados desligado:** nada desta feature funciona, e a tela e os endereços permanecem como hoje.
- **Faixa de referência ausente:** observação sem alerta.
- **Atendimento concluído antes da entrega:** sem observações, e o vínculo retroativo só alcança observações existentes.
- **Troca da variável de um campo já salvo:** conta como mudança de conteúdo do modelo e gera nova versão (010, FR-026).
- **Mesma variável com valores muito diferentes por engano (ex.: 380 em vez de 38,0):** o registro continua informativo (010, FR-016); correção pelo fluxo normal.

## Requirements

### Functional Requirements

**Catálogo de variáveis**

- **FR-001**: O sistema DEVE manter um catálogo de variáveis, restrito ao módulo Cuidados (mesma chave de ligar/desligar da 010).
- **FR-002**: Cada variável DEVE ter nome (obrigatório, até 100 caracteres, único entre as variáveis, ignorando maiúsculas e acentos), código estável gerado na criação (único, sem acentos, nunca muda, inclusive se o nome mudar), tipo (os 8 tipos da 010, FR-012), unidade opcional (até 30), situação e, conforme o tipo, faixa de referência ou alternativas.
- **FR-003**: Faixa de referência DEVE seguir a 010 (FR-013): só números, mínimo ≤ máximo, inteiros no tipo inteiro, até 2 casas no decimal, vírgula ou ponto aceitos. Alternativas DEVEM ter de 2 a 30 itens, até 80 caracteres, sem vazias nem repetidas (010, FR-014).
- **FR-004**: A faixa DEVE ser informativa: indicar visualmente o valor fora dela, sem impedir o registro e sem notificação (010, FR-016).
- **FR-005**: Gestor DEVE poder criar, editar, desativar e reativar variáveis. O servidor DEVE recusar essas operações vindas de enfermeiro e de cuidador. Enfermeiro DEVE poder consultar o catálogo ao montar formulários.
- **FR-006**: Depois do primeiro uso (variável presente em alguma versão salva de modelo ou em alguma observação), tipo e unidade NÃO DEVEM mudar. A mudança exige uma variável nova.
- **FR-007**: Em variável de escolha já usada, DEVE ser possível acrescentar, reordenar e desativar alternativas; renomear ou remover qualquer alternativa existente NÃO DEVE ser permitido, tenha ela sido respondida ou não. *(Emendado em 2026-12-11, decisão do usuário: a redação anterior travava só a alternativa "já usada"; vale a regra implementada, mais simples.)* Alternativa desativada não aparece em novas respostas e permanece nos registros antigos.
- **FR-008**: Variável NÃO DEVE ser excluída; só desativada e reativada. Variável desativada NÃO DEVE poder ser escolhida em novos campos e DEVE continuar funcionando nos modelos e registros que já a usam.
- **FR-009**: Toda alteração de nome, faixa, alternativas, unidade (antes do primeiro uso) e situação DEVE criar uma versão da variável, só de anexar, com autor, instante e resumo das mudanças. Salvar sem mudanças NÃO DEVE criar versão. O histórico DEVE ser consultável pelo gestor.
- **FR-010**: O salvamento DEVE recusar edição baseada em versão desatualizada, sem sobrescrever, e repetir o mesmo envio NÃO DEVE criar duas versões (como 010, FR-028).
- **FR-011**: Criar, editar, desativar, reativar e ligar campo a variável DEVEM gerar eventos em Configurações › Logs, com autor, data e hora, filtráveis, visíveis só ao gestor.

**Catálogo inicial e modelos prontos**

- **FR-012**: Cada ambiente DEVE receber o catálogo inicial uma única vez, de autoria "Sistema", sem reaparecer depois de editado ou desativado (como 010, FR-033).
- **FR-013**: O catálogo inicial DEVE ser derivado dos 10 modelos prontos: cada campo de número, escolha, Sim/Não ou horário vira uma variável; campos de texto curto e texto longo (ex.: Observações, Evolução e observações) permanecem campos livres. A mesma medida em mais de um modelo DEVE virar uma só variável (Temperatura, FC, FR, Saturação, Pressão sistólica, Pressão diastólica, Glicemia). Campos de mesmo nome e significado diferente (ex.: "Odor" urinário e fecal) DEVEM virar variáveis distintas, com nomes que as distingam.
- **FR-014**: As faixas e os nomes do catálogo inicial DEVEM ser tratados como exemplos a validar com a equipe, com o mesmo aviso da 010 (FR-008).
- **FR-015**: Nos ambientes que já têm os modelos prontos, os campos desses modelos DEVEM passar a referenciar as variáveis por um vínculo de autoria "Sistema", válido para todas as versões do modelo. NÃO DEVE ser criada versão nova, e as versões existentes DEVEM permanecer íntegras. Assim, os residentes já associados a uma versão antiga entram na série sem que ninguém precise atualizar a associação. *(Emendado em 2026-12-11, aprovado pelo usuário; a redação anterior pedia a versão seguinte de cada modelo.)*

**Formulários**

- **FR-016**: O editor de modelos DEVE permitir, para cada campo, escolher "Variável do catálogo" (ativas, com busca) ou "Campo livre". Gestor DEVE poder criar uma variável a partir do editor; enfermeiro NÃO.
- **FR-017**: Campo ligado a variável DEVE usar nome, tipo, unidade, faixa e alternativas da variável, sem edição no formulário. Ordem, grupo e obrigatoriedade DEVEM continuar do formulário. O campo livre DEVE continuar como na 010.
- **FR-018**: Uma variável NÃO DEVE aparecer em mais de um campo do mesmo modelo (editor e servidor).
- **FR-019**: Mudar a variável de um campo DEVE gerar nova versão do modelo (010, FR-026). Mudar a faixa, o nome ou as alternativas da variável NÃO DEVE gerar versão do modelo; vale já para os atendimentos ainda não concluídos, inclusive os de associações que fixaram uma versão do modelo (011).
- **FR-020**: A prévia (010, FR-021) DEVE refletir a variável: unidade, faixa e alternativas atuais, sem gravar nada.

**Observações**

- **FR-021**: Ao concluir um atendimento, o sistema DEVE gravar uma observação para cada valor informado, de campo de variável ou de campo livre, na mesma operação que conclui o atendimento: ou ficam o registro e todas as suas observações, ou nenhum.
- **FR-022**: Cada observação DEVE guardar: residente, atendimento, instante real do registro, autor, modelo e versão, variável e código (ou o campo livre: chave, nome e tipo da época), valor com tipo explícito (número, texto, Sim/Não, horário ou alternativa), unidade e faixa vigentes naquele momento e o alerta (alto, baixo ou nenhum).
- **FR-023**: Escolha múltipla DEVE gerar uma observação por alternativa marcada. Campo vazio NÃO DEVE gerar observação. Atendimento não realizado ou cancelado NÃO DEVE gerar observação.
- **FR-024**: Observações NÃO DEVEM ser alteradas nem apagadas. Uma correção de registro concluído (012) DEVE gravar o valor novo como vigente e manter o anterior, marcado como substituído, com autor e instante.
- **FR-025**: Reenviar a mesma conclusão ou correção NÃO DEVE duplicar observações.
- **FR-026**: O backend DEVE oferecer consulta das observações vigentes: (a) por residente, variável e período, ordenadas por instante; (b) por variável e período, com contagem de residentes distintos com alerta alto ou baixo. As consultas NÃO DEVEM exigir chave interna de campo, versão de modelo ou nome de formulário. Esta etapa NÃO DEVE criar tela nem endpoint novo para elas.
- **FR-027**: Remover um campo de um modelo, ou trocar sua variável, NÃO DEVE alterar nenhuma observação já gravada.

**Vínculo de campo livre a variável**

- **FR-028**: O gestor DEVE poder ligar um campo livre de um modelo a uma variável de tipo compatível (igual, ou inteiro em variável decimal) e de mesma unidade. Se o campo não tem unidade e a variável tem, DEVE confirmar que os valores gravados estão nessa unidade. Caso contrário, o servidor DEVE recusar com o motivo.
- **FR-029**: Ligado o campo, as observações anteriores e futuras dele DEVEM passar a compor a série da variável, sem alterar os registros originais. O vínculo DEVE ser só de anexar, com autor e instante; refazê-lo substitui o vigente e preserva o anterior.
- **FR-030**: O vínculo NÃO DEVE ser aceito se fizer a variável aparecer duas vezes no mesmo atendimento.

**Interface, acessibilidade e privacidade**

- **FR-031**: As telas novas e alteradas (editor de modelos e catálogo de variáveis) DEVEM funcionar sem rolagem horizontal em 390, 768 e 1440 px, com alvos de toque de pelo menos 44 px, rótulos visíveis, navegação por teclado e anúncios de resultado para leitor de tela (010, FR-035).
- **FR-032**: A estrutura das telas DEVE ser apresentada em protótipo HTML aprovado pelo usuário antes da implementação, incluindo onde fica o catálogo de variáveis dentro de Cuidados.
- **FR-033**: Observações são dados de saúde. Nenhuma tela ou endpoint novo DEVE expô-las nesta etapa, e nenhum dado real de residente DEVE entrar em código, fixtures ou logs técnicos.

### Key Entities

- **Variável**: informação padronizada. Código estável, nome, tipo, unidade, faixa ou alternativas, situação, versão atual.
- **Versão da variável**: fotografia só de anexar do conteúdo, com autor, instante e resumo.
- **Campo de formulário**: ponto do modelo que referencia uma variável (ou é livre) e guarda ordem, grupo e obrigatoriedade.
- **Observação**: um valor medido num atendimento concluído; liga residente, atendimento, variável ou campo livre, valor tipado, unidade, faixa, alerta, modelo e versão, autor e instante; só de anexar; com marca de vigente ou substituída.
- **Vínculo**: ligação, só de anexar, entre um campo livre de um modelo e uma variável, com autor e instante.
- **Evento de catálogo**: registro em Logs de criação, edição, desativação, reativação e vínculo.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Para cada medida do catálogo inicial presente em dois ou mais modelos prontos (Temperatura, FC, Saturação, Pressão sistólica e diastólica, Glicemia), um atendimento concluído em cada modelo aparece na mesma série, numa única consulta por variável.
- **SC-002**: Dado um residente, uma variável e um período, a série ordenada por instante é obtida numa consulta, sem conhecer chave interna de campo, versão do modelo ou nome do formulário.
- **SC-003**: A contagem de residentes distintos com valor acima da faixa numa semana ou num mês, para uma variável, é obtida numa consulta e coincide 100% com a contagem manual do conjunto de teste.
- **SC-004**: Depois de remover um campo de variável de um modelo, a consulta do período inteiro devolve todos os valores antigos e nenhum posterior à última vez preenchida; nenhuma observação anterior muda.
- **SC-005**: Depois de uma correção, a consulta devolve só o valor corrigido como vigente, e o anterior continua consultável com autor e instante, em 100% dos casos testados.
- **SC-006**: Reenviar a mesma conclusão ou correção cinco vezes produz o mesmo número de observações que um envio.
- **SC-007**: O gestor cria uma variável e a usa num formulário sem sair da área de Cuidados, em 390 e 1440 px.
- **SC-008**: Uma mudança de faixa numa variável vale para o próximo atendimento concluído sem criar versão de modelo, e nenhuma observação anterior tem seu alerta alterado.
- **SC-009**: Nenhum teste de contrato travado das features 004 a 013 precisa ser editado para passar.

## Assumptions

- O código da variável é gerado do nome na criação (ex.: `temperatura`), não é digitado pelo gestor e é o identificador usado em consultas e, no futuro, em relatórios.
- O campo de variável usa o nome da variável, sem renomear no formulário: um significado, um nome. O contexto vem do grupo (ex.: "Pressão arterial").
- O enfermeiro consulta o catálogo, mas não o altera; para o cuidador, o catálogo não aparece.
- A tela do catálogo de variáveis fica na área de Cuidados, com a posição exata definida no protótipo aprovado (FR-032).
- Os nomes e as faixas do catálogo inicial vêm dos modelos prontos e são exemplos a validar com a enfermagem antes de uso real.
- Esta etapa não gera nenhum dado real: a prévia usa dados fictícios, e a produção continua sem o módulo.
- O catálogo inicial e as observações exigem migração; ela segue a regra do projeto: aplicar à prévia, com autorização, antes do push para `main`, e à produção só com autorização.
- A etapa 2 (relatórios) terá spec própria; sua inclusão no escopo contratual depende de decisão do usuário.

## Dependencies

- 010 (catálogo de modelos, editor, versões, Logs), 011 (associação com versão fixada), 012 (conclusão e correção de atendimentos) e 009 (Logs).
- Contratos travados das features 004 a 013: não podem ser editados. Se algum impedir a mudança, a decisão volta ao usuário.
- `.planning/memory/dados-reuso.md` e a memória do projeto `variaveis-cuidado-catalogo`.
- Protótipo HTML aprovado antes de qualquer tela (`.planning/memory/estrutura-visual-aprovacao.md`).

## References

- `.sdd/specs/010-catalogo-cuidados/spec.md` (FR-010 a FR-017, FR-026 a FR-035)
- `.sdd/specs/012-rotina-cuidados/spec.md` (conclusão e correção)
- `backend/app/care/seed.py`, `backend/app/care/models.py`, `backend/app/care/record.py`
- `.planning/backlog.md`: "Códigos padronizados por campo" e "Visão de leitura uma linha por valor" (absorvidos por esta feature) e entrega 4 (escopo da etapa 2)
- Conversa de 2026-12-11 sobre o modelo de dados dos cuidados
