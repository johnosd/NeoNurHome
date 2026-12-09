# Feature Specification: Catálogo de cuidados e menu Cuidados

**Feature Branch:** `010-catalogo-cuidados`  
**Created:** 2026-12-08  
**Status:** Convergida

## Context

A área da equipe já tem o item "Cuidados" no menu, desativado (feature 009). O módulo Cuidados terá três abas:

1. **Rotina**: o painel onde cuidadores e enfermeiros veem, em ordem de horário, os cuidados do dia, reservam um atendimento e registram as respostas.
2. **Residente**: onde se associam cuidados a cada residente e se agenda a recorrência (diária, semanal, mensal ou única; dias e horários) para que apareçam na Rotina.
3. **Cuidados**: o catálogo de modelos de cuidado. Cada modelo é um formulário configurável (ex.: Sinais vitais com temperatura, FC, FR, saturação e pressão arterial, com faixas de referência).

Esta feature entrega **somente o catálogo (aba Cuidados) e a moldura do menu Cuidados**. Residente/cronograma e Rotina serão as próximas features, cada uma com sua spec. O catálogo é a base delas: sem modelos não há o que associar nem registrar.

O catálogo nasce com 10 modelos prontos: os 9 do wireframe (`#care-catalog`), revisados com as opções da ficha em papel "Cuidados diários", e um modelo "Controle diário" que reproduz as colunas da folha mensal de controle usada hoje pela casa.

Para o usuário, o catálogo de cuidados agendados é diferente do cadastro de admissão do residente (feature 006). Ele não substitui a ficha de admissão: organiza os formulários que a equipe preenche na rotina.

## Scope

### Included

- Ativar o item "Cuidados" do menu quando o módulo estiver ligado, abrindo a aba Cuidados.
- Barra de abas do módulo com Rotina, Residente e Cuidados. Rotina e Residente aparecem desativadas, com a indicação "Em breve".
- Lista do catálogo: busca, separação entre disponíveis e indisponíveis, visualização dos campos de cada modelo.
- Criar, editar (gerando nova versão), duplicar, desativar/reativar e excluir (só se nunca usado) um modelo.
- Editor de modelo com 8 tipos de resposta, unidade, grupo, faixa de referência para números, obrigatoriedade, alternativas e ordem dos campos.
- Prévia interativa do formulário, sem gravar nada.
- Histórico de versões de cada modelo e registro das alterações em Configurações › Logs.
- 10 modelos prontos, criados uma única vez por ambiente.
- Uso pleno no celular (390 px), tablet (768 px) e computador (1440 px).

### Out of Scope

- Associar cuidados a residentes, recorrência, dias e horários (próxima feature: aba Residente).
- Painel/Rotina, reserva de atendimento, preenchimento real, alertas de faixa no atendimento (feature seguinte: aba Rotina).
- Notificações, alertas automáticos para fora do sistema, cálculo ou recomendação clínica.
- Medicação, insulina, fraldas e PDF.
- Permissão configurável em Perfis de acesso: a regra por perfil é fixa nesta feature.
- Campos condicionais (mostrar um campo conforme a resposta de outro), fórmulas e anexos em modelos.
- Ligar o módulo na produção.

## Clarifications

### Sessão 2026-12-08

- Q: O que entra nesta feature, entre Rotina, Residente e Cuidados? → A: Só o catálogo (aba Cuidados) e a moldura do menu. Residente e Rotina viram features próprias.
- Q: Quem cria, edita e desativa modelos? → A: Gestor e enfermeiro. Cuidador só consulta.
- Q: Editar um modelo já em uso? → A: Cria nova versão; registros feitos continuam com a versão usada; associações passam a usar a nova versão a partir de então.
- Q: Tipos de resposta além dos 5 do wireframe? → A: Incluir múltipla escolha, Sim/Não e horário.
- Q: Como aparecem as abas ainda não construídas? → A: Visíveis e desativadas, com "Em breve".
- Q: Quais modelos prontos? → A: Os 9 do wireframe, revisados com os novos tipos e as opções da ficha em papel.
- Q: Faixa de FR no Sinais vitais (o documento diz 60 a 100)? → A: 12 a 20, marcada como exemplo a validar com a equipe.
- Q: Excluir modelo? → A: Só se nunca usado; modelo usado só pode ser desativado.
- Q: Melhorias de usabilidade sobre o wireframe? → A: Autorizadas: prévia ao vivo ao lado no computador; no celular, cada campo abre em tela própria; alternativas como etiquetas; grupo escolhido da lista. Todas passam por protótipo HTML aprovado antes da implementação.
- Q: Reordenar campos? → A: Arrastar (mouse e toque) e também Subir/Descer.
- Q: Rascunho não salvo? → A: Aviso ao sair, como no cadastro de residente; nada fica guardado depois de sair.
- Q: "FV" ou "FC"? → A: Frequência cardíaca (FC).
- Q: O catálogo configurável conflita com a "ficha padrão" do termo de escopo? → A: Para o usuário, não: o cadastro do paciente é feito na admissão, e o catálogo reúne cuidados agendados (diários, semanais, mensais ou únicos), algo diferente. Registrado como interpretação do aprovador (ver Assumptions).
- Q: Onde aparecem as alterações do catálogo? → A: No histórico de versões do modelo e em Configurações › Logs.
- Q: Em quais ambientes o módulo liga? → A: Ligado na prévia, desligado na produção até o fluxo catálogo → associação → rotina estar pronto.
- Q: Nomes de modelo podem se repetir? → A: Não; únicos ignorando maiúsculas e acentos.
- Q: A folha mensal de controle (foto enviada) vira modelo pronto? → A: Sim, 10º modelo "Controle diário".
- Q: Intercorrência no Controle diário? → A: Múltipla escolha (Febre, Vômito, Assadura, Lesão, Queda, Removido para P.S.) mais observação livre.

## User Scenarios & Testing

### User Story 1 - Consultar o catálogo pronto (Priority: P1)

Um profissional da equipe abre "Cuidados" no menu e encontra os 10 modelos prontos, busca um deles e vê quais campos o compõem e como o formulário será preenchido.

**Independent Test:** com o módulo ligado e o catálogo recém-criado, entrar como cuidador, abrir Cuidados, buscar "vitais", abrir os campos de Sinais vitais e a prévia; nenhuma ação de alteração aparece.

**Acceptance Scenarios:**

1. **Given** o módulo ligado, **When** qualquer perfil abre o item "Cuidados" do menu, **Then** vê a barra de abas com Rotina e Residente desativadas ("Em breve") e a aba Cuidados ativa com os 10 modelos prontos.
2. **Given** a lista, **When** digita "sinais" ou "SINAIS" ou "sinaís" na busca, **Then** só Sinais vitais aparece e a contagem de resultados é anunciada.
3. **Given** um modelo, **When** pede para ver os campos, **Then** vê cada campo com nome, unidade, tipo, grupo, faixa de referência e se é obrigatório.
4. **Given** um modelo, **When** abre a prévia, **Then** pode preencher valores de teste, vê a indicação de valor fora da faixa, e nada é gravado.
5. **Given** um cuidador, **When** abre o catálogo, **Then** não vê Criar, Editar, Duplicar, Desativar ou Excluir, e o servidor recusa essas ações se tentadas diretamente.
6. **Given** o módulo desligado, **When** qualquer perfil abre a área, **Then** "Cuidados" continua desativado no menu e o endereço do catálogo não abre o módulo.

### User Story 2 - Criar um modelo de cuidado (Priority: P1)

Gestor ou enfermeiro cria um modelo novo (ex.: "Curativo") com campos de tipos variados, confere na prévia e salva; o modelo fica disponível para associação.

**Independent Test:** como enfermeiro, criar "Curativo" com um campo de múltipla escolha, um decimal com faixa e um texto longo, conferir a prévia, salvar e encontrá-lo na lista como versão 1.

**Acceptance Scenarios:**

1. **Given** gestor ou enfermeiro no catálogo, **When** toca em "Criar cuidado", **Then** abre o editor com nome, descrição e um primeiro campo vazio.
2. **Given** o editor, **When** adiciona campos de qualquer dos 8 tipos, **Then** só aparecem as configurações que valem para o tipo (faixa para números, alternativas para escolhas).
3. **Given** um campo do tipo escolha, **When** adiciona alternativas, **Then** elas aparecem como etiquetas que podem ser adicionadas, removidas e reordenadas.
4. **Given** campos com grupo, **When** escolhe o grupo, **Then** pode reaproveitar um grupo já usado no modelo ou criar um novo, e a prévia mostra os campos do mesmo grupo juntos.
5. **Given** o computador a partir de 1200 px, **When** edita, **Then** a prévia fica ao lado e se atualiza enquanto digita; abaixo de 1200 px alterna entre "Campos" e "Prévia".
6. **Given** o celular, **When** toca num campo da lista compacta, **Then** ele abre em tela própria com "Concluir", e ao concluir volta à lista na mesma posição.
7. **Given** dados inválidos (nome vazio, nome repetido, campo sem nome, mínimo maior que o máximo, escolha com menos de 2 alternativas), **When** tenta salvar, **Then** nada é gravado, a mensagem explica o problema e o foco vai ao campo com erro (abrindo-o se estiver fechado).
8. **Given** dados válidos, **When** salva, **Then** o modelo aparece na lista como versão 1, disponível, e a confirmação é anunciada.
9. **Given** alterações não salvas, **When** tenta sair (menu, voltar do navegador, fechar a aba), **Then** é perguntado antes de perder as alterações.

### User Story 3 - Editar, reordenar e versionar um modelo (Priority: P1)

Gestor ou enfermeiro ajusta um modelo pronto (ex.: muda a faixa de saturação, reordena campos) e salva; o sistema cria uma nova versão e guarda a anterior.

**Independent Test:** editar Sinais vitais, mudar a faixa de Saturação e mover Temperatura para o fim, salvar; a lista mostra versão 2; o histórico mostra versões 1 e 2 com autor, data e o que mudou; a versão 1 continua consultável.

**Acceptance Scenarios:**

1. **Given** um modelo, **When** salva com alguma mudança de conteúdo, **Then** a versão aumenta em 1 e a anterior fica preservada inalterada.
2. **Given** um modelo, **When** salva sem nenhuma mudança, **Then** nenhuma versão nova é criada.
3. **Given** a lista de campos, **When** arrasta um campo (mouse ou toque) ou usa Subir/Descer, **Then** a ordem muda, o foco acompanha o campo movido e a mudança é anunciada.
4. **Given** duas pessoas editando o mesmo modelo, **When** a segunda salva depois da primeira, **Then** é avisada de que existe versão mais recente e pode recarregar; nada da primeira é sobrescrito.
5. **Given** um modelo, **When** abre "Histórico", **Then** vê cada versão com número, autor, data e hora, e um resumo do que mudou (campos adicionados, removidos e alterados; nome, descrição).
6. **Given** um campo renomeado ou movido entre versões, **Then** ele continua sendo o mesmo campo (identidade preservada) para comparação de registros futuros.

### User Story 4 - Duplicar, desativar, reativar e excluir (Priority: P2)

Gestor ou enfermeiro duplica um modelo para criar uma variação, desativa um modelo que não deve mais ser associado e exclui um modelo criado por engano.

**Independent Test:** duplicar Glicemia (abre "Glicemia — cópia" não salva), salvar; desativar a cópia (vai para Indisponíveis); reativar; excluir a cópia (nunca usada) com confirmação.

**Acceptance Scenarios:**

1. **Given** um modelo, **When** duplica, **Then** abre o editor com todos os campos copiados e o nome "<nome> — cópia", ainda não salvo.
2. **Given** um modelo disponível, **When** desativa, **Then** ele passa para "Indisponíveis", continua consultável e não poderá ser escolhido em novas associações.
3. **Given** um modelo indisponível, **When** reativa, **Then** volta para "Disponíveis" sem criar nova versão.
4. **Given** um modelo nunca usado, **When** exclui e confirma, **Then** ele some do catálogo e o Logs registra a exclusão.
5. **Given** um modelo já usado (com associação ou registro, quando essas features existirem), **Then** "Excluir" não é oferecido e o servidor recusa a exclusão, indicando desativar.

### User Story 5 - Auditoria em Logs (Priority: P3)

O gestor acompanha em Configurações › Logs quem criou, alterou, desativou, reativou ou excluiu modelos.

**Independent Test:** após criar, editar e desativar um modelo, o gestor filtra Logs pelo tipo "Cuidados" e vê os três eventos com autor e horário.

**Acceptance Scenarios:**

1. **Given** alterações no catálogo, **When** o gestor abre Logs, **Then** vê eventos do tipo "Cuidados" com ação, nome do modelo, versão, autor e data/hora, na mesma ordem e paginação dos demais eventos.
2. **Given** um enfermeiro ou cuidador, **Then** Logs continua acessível só ao gestor.

### Edge Cases

- Catálogo sem nenhum modelo disponível (todos desativados ou excluídos): estado vazio com orientação e, para quem pode, "Criar cuidado".
- Busca sem resultado: mensagem e "Limpar busca".
- Modelo com muitos campos (até o limite): lista compacta no celular continua utilizável; prévia rola de forma independente no computador.
- Remover o último campo: o modelo não pode ser salvo sem pelo menos 1 campo.
- Trocar o tipo de um campo com faixa ou alternativas preenchidas: as configurações que não valem para o novo tipo deixam de ser salvas (aviso visível antes de salvar).
- Alternativas repetidas no mesmo campo (ignorando maiúsculas/acentos) ou vazias: recusadas.
- Faixa só com mínimo ou só com máximo: permitida. Faixa com casas decimais em campo inteiro: recusada.
- Nome de modelo igual a um excluído: permitido (excluído não conta).
- Nome igual ao de um desativado: recusado (desativado conta).
- Perfil alterado ou sessão expirada durante a edição: ao salvar, a recusa é explicada e as alterações em tela não são apagadas.
- Girar o celular no meio da edição: a edição continua no mesmo ponto.
- Texto ampliado (200%) e telas baixas: barra de salvar não cobre campos e fica acima da barra inferior do menu.
- Módulo desligado depois da criação de modelos: os modelos são preservados e voltam quando religado.

## Requirements

### Functional Requirements

**Menu e acesso**

- **FR-001**: O módulo Cuidados DEVE ter uma chave própria de ligar/desligar; ligado na prévia e desligado na produção por padrão.
- **FR-002**: Com o módulo ligado, o item "Cuidados" do menu (lateral, ícones e barra inferior/"Mais" no celular) DEVE ficar ativo para gestor, enfermeiro e cuidador e abrir a aba Cuidados. Desligado, DEVE permanecer desativado como hoje, e os endereços do módulo e suas operações NÃO DEVEM funcionar.
- **FR-003**: O módulo DEVE exibir a barra de abas Rotina, Residente e Cuidados, nessa ordem; Rotina e Residente DEVEM aparecer desativadas, identificadas como "Em breve", e não navegáveis.
- **FR-004**: Gestor e enfermeiro DEVEM poder criar, editar, duplicar, desativar, reativar e excluir modelos; cuidador DEVE poder apenas consultar a lista, os campos, o histórico e a prévia. O servidor DEVE recusar qualquer alteração vinda de cuidador.

**Lista do catálogo**

- **FR-005**: A lista DEVE separar "Disponíveis" e "Indisponíveis", com a contagem de cada um; o padrão é "Disponíveis".
- **FR-006**: A busca DEVE filtrar por nome e descrição, ignorando maiúsculas e acentos, e anunciar a quantidade de resultados.
- **FR-007**: Cada modelo DEVE mostrar nome, quantidade de campos, versão atual, descrição (se houver), a opção de ver os campos e, para quem pode alterar, Editar, Duplicar e um menu com Histórico, Desativar/Reativar e Excluir (este só quando permitido). Para o cuidador, Histórico e Prévia continuam acessíveis.
- **FR-008**: A lista DEVE exibir o aviso de que as faixas dos modelos prontos são exemplos a validar com a equipe responsável.
- **FR-009**: No celular, "Criar cuidado" DEVE ser um botão flutuante acima da barra inferior, no mesmo padrão do cadastro de residentes; no computador, um botão no cabeçalho da seção.

**Modelo e campos**

- **FR-010**: Um modelo DEVE ter nome (obrigatório, até 100 caracteres, único entre os não excluídos, ignorando maiúsculas e acentos), descrição opcional (até 500 caracteres), situação (disponível ou indisponível) e de 1 a 40 campos ordenados.
- **FR-011**: Cada campo DEVE ter nome (obrigatório, até 100 caracteres), tipo, unidade opcional (até 30), grupo opcional (até 80) e marcação de resposta obrigatória.
- **FR-012**: Os tipos de resposta DEVEM ser: texto curto, texto longo, número inteiro, número decimal com até 2 casas, escolha única, múltipla escolha, Sim/Não e horário (hora e minuto, 24 h).
- **FR-013**: Campos de número inteiro e decimal DEVEM aceitar faixa de referência opcional (mínimo, máximo ou ambos), com mínimo ≤ máximo, inteiros no tipo inteiro e até 2 casas no decimal; vírgula e ponto DEVEM ser aceitos como separador decimal.
- **FR-014**: Campos de escolha única e múltipla escolha DEVEM ter de 2 a 30 alternativas, cada uma com até 80 caracteres, sem vazias e sem repetidas (ignorando maiúsculas e acentos), em ordem definida pelo usuário.
- **FR-015**: Configurações que não valem para o tipo do campo (faixa fora dos números, alternativas fora das escolhas) NÃO DEVEM ser gravadas.
- **FR-016**: A faixa de referência DEVE ser informativa: indicar visualmente que um valor está fora dela, sem impedir o registro e sem disparar notificação.
- **FR-017**: O grupo DEVE ser escolhido entre os grupos já usados no modelo ou criado novo; campos com o mesmo grupo DEVEM ser apresentados juntos na prévia (e, futuramente, no preenchimento).

**Editor**

- **FR-018**: O editor DEVE permitir adicionar, remover e reordenar campos, reordenando por arrastar (mouse e toque) e também por Subir/Descer acessíveis por teclado e leitor de tela.
- **FR-019**: A partir de 1200 px de largura, o editor DEVE mostrar a lista de campos e a prévia lado a lado, com a prévia sempre visível e atualizada durante a edição; abaixo disso, DEVE alternar entre "Campos" e "Prévia".
- **FR-020**: Abaixo de 768 px, a lista de campos DEVE ser compacta (nome, tipo e resumo) e cada campo DEVE abrir em tela própria com "Concluir" e "Remover campo"; o retorno DEVE manter a posição e o foco na lista.
- **FR-021**: A prévia DEVE permitir preencher valores de teste com os mesmos controles e validações do preenchimento real, mostrar a indicação de fora da faixa e nunca gravar nada.
- **FR-022**: Ao salvar com erro, o sistema DEVE manter tudo o que foi digitado, mostrar a mensagem junto ao campo com problema, abrir esse campo se estiver fechado e mover o foco para ele.
- **FR-023**: Sair com alterações não salvas DEVE pedir confirmação, com o mesmo comportamento do cadastro de residentes; nenhum rascunho DEVE ser guardado após sair.
- **FR-024**: A ação de salvar DEVE ficar sempre alcançável (barra fixa) sem cobrir campos, inclusive acima da barra inferior do menu no celular e com texto ampliado.
- **FR-025**: Duplicar DEVE abrir o editor com cópia de nome ("<nome> — cópia"), descrição e campos, ainda não salva.

**Versões, situação e exclusão**

- **FR-026**: Salvar alterações de conteúdo (nome, descrição, campos, ordem, tipos, faixas, alternativas, grupos, obrigatoriedade, unidades) DEVE criar a próxima versão do modelo e preservar cada versão anterior, íntegra e consultável. Salvar sem mudanças NÃO DEVE criar versão.
- **FR-027**: Cada campo DEVE manter identidade estável entre versões, mesmo renomeado ou movido.
- **FR-028**: O salvamento DEVE recusar uma edição baseada em versão desatualizada, informando que há versão mais recente e oferecendo recarregar, sem sobrescrever. Repetir o mesmo envio (ex.: duplo toque, rede instável) NÃO DEVE criar duas versões.
- **FR-029**: Desativar e reativar DEVEM mudar só a situação, sem criar versão; modelo indisponível NÃO DEVE poder ser escolhido em novas associações (regra a ser respeitada pela feature de associação).
- **FR-030**: Excluir DEVE ser possível só para modelo nunca usado (sem associação nem registro), com confirmação; caso contrário, o servidor DEVE recusar e orientar a desativação.
- **FR-031**: O histórico do modelo DEVE listar as versões com número, autor, data e hora e um resumo das mudanças, e permitir consultar os campos de qualquer versão.
- **FR-032**: Criar, salvar nova versão, desativar, reativar e excluir DEVEM gerar eventos em Configurações › Logs, com tipo "Cuidados", ação, nome do modelo, versão, autor e data/hora, filtráveis por tipo, com acesso só do gestor.

**Modelos prontos**

- **FR-033**: Cada ambiente DEVE receber os 10 modelos prontos uma única vez, como versão 1, de autoria "Sistema"; editar, desativar ou excluir um deles NÃO DEVE fazê-lo reaparecer.
- **FR-034**: Os modelos prontos DEVEM ter o conteúdo a seguir (faixas são exemplos a validar; marcados com * os obrigatórios):
  1. **Sinais vitais**: Temperatura* (decimal, °C, 35 a 36,9); Frequência cardíaca (FC)* (inteiro, bpm, 60 a 100); Frequência respiratória (FR)* (inteiro, resp/min, 12 a 20); Saturação* (inteiro, %, 91 a 100); grupo Pressão arterial: Sistólica* (decimal, mmHg, 90 a 140) e Diastólica* (decimal, mmHg, 60 a 90).
  2. **Mobilidade e auxílio**: Mobilidade (escolha única: Deambula, Cadeirante, Andador, Acamado(a)); Auxílio (escolha única: Com auxílio, Sozinho(a)); Observações (texto longo).
  3. **Higiene, pele e unhas**: Higiene corporal (escolha única: Banho de aspersão com auxílio, Banho de aspersão sem auxílio, Banho no leito, Banho na cadeira); Higiene bucal, quantas vezes (inteiro); Outros cuidados (múltipla: Corte de cabelo, Barba, Depilação íntima); Pele (escolha única: Íntegra, Com lesão); Local da lesão (texto curto); Material utilizado (texto curto); Unhas (múltipla: Corte das unhas das mãos, Corte das unhas dos pés, Esmalte nas mãos e pés); Feridas entre os dedos dos pés (Sim/Não).
  4. **Eliminações**: grupo Urinária: Forma (múltipla: Espontânea, Em fralda, Uripen, SVD, SVA, Cistostomia), Alterações (múltipla: Sem alteração, Retenção, Incontinência), Odor (escolha única: Característico, Fétido), Características da diurese (múltipla: Clara, Turva, Concentrada, Com grumos); grupo Fecal: Local (múltipla: Vaso sanitário, Em fralda), Odor (escolha única: Característico, Fétido), Aspecto (múltipla: Ausente, Pastosa, Fecaloma, Constipação, Diarreia, Melena); Observações e drenagem (texto longo).
  5. **Sono e repouso**: Horário em que dormiu (horário); Ocorrências (múltipla: Insônia, Agitação, Agressividade); Observações (texto longo).
  6. **Evolução diária**: Evolução e observações* (texto longo); Intercorrências (texto longo).
  7. **Hidratação assistida**: Situação* (escolha única: Realizada, Não realizada); Volume (inteiro, mL); Observações (texto longo).
  8. **Glicemia**: Glicemia* (decimal, mg/dL, sem faixa predefinida); Observações (texto longo).
  9. **Nutrição**: Via (escolha única: Via oral, Via enteral); Fez todas as refeições (Sim/Não); Observações (texto longo).
  10. **Controle diário** (folha mensal de controle): grupo Pressão arterial: Sistólica e Diastólica (decimal, mmHg, mesmas faixas do item 1); Frequência cardíaca (FC) (inteiro, bpm, 60 a 100); Saturação (inteiro, %, 91 a 100); Temperatura (decimal, °C, 35 a 36,9); Glicemia (decimal, mg/dL, sem faixa); Se alimentou bem (Sim/Não); Evacuou (Sim/Não); Aspecto da evacuação (texto curto); Urina SVD: aspecto, coloração e odor (texto curto); Intercorrências (múltipla: Febre, Vômito, Assadura, Lesão, Queda, Removido para P.S.); Observações da intercorrência (texto longo).

**Usabilidade e acessibilidade**

- **FR-035**: Todas as telas DEVEM funcionar sem rolagem horizontal em 390, 768 e 1440 px, com alvos de toque de pelo menos 44 px, rótulos visíveis, navegação completa por teclado e anúncios de resultado (busca, salvar, mover, erro) para leitor de tela.
- **FR-036**: A estrutura das telas DEVE seguir o wireframe `#care-catalog` com as melhorias autorizadas nesta spec, e DEVE ser apresentada em protótipo HTML aprovado pelo usuário antes da implementação.

### Key Entities

- **Modelo de cuidado**: nome, descrição, situação (disponível/indisponível), versão atual, se é modelo pronto, se já foi usado; não contém dado de residente.
- **Versão do modelo**: número, conteúdo completo e imutável (nome, descrição, campos na ordem), autor, data/hora, resumo das mudanças.
- **Campo**: identidade estável, nome, tipo, unidade, grupo, obrigatório, faixa (números), alternativas ordenadas (escolhas).
- **Evento de catálogo** (Logs): ação, modelo, versão, autor, data/hora.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Um enfermeiro cria pelo celular (390 px) um modelo com 6 campos, incluindo 2 com faixa e 1 de múltipla escolha com 4 alternativas, em até 4 minutos na primeira tentativa, sem ajuda.
- **SC-002**: Em um ambiente novo com o módulo ligado, os 10 modelos prontos aparecem com exatamente os campos descritos em FR-034.
- **SC-003**: 100% das tentativas de alteração feitas por cuidador, pela tela ou diretamente, são recusadas.
- **SC-004**: Após N edições de um modelo, as N+1 versões são consultáveis e cada uma mostra exatamente o conteúdo salvo naquele momento.
- **SC-005**: Nenhuma tela do módulo apresenta rolagem horizontal ou controle encoberto em 390, 768 e 1440 px, inclusive com texto ampliado a 200%.
- **SC-006**: Em todo erro de salvamento, o foco chega ao campo com problema e o conteúdo digitado é preservado.
- **SC-007**: Encontrar um modelo pela busca e abrir seus campos leva no máximo 3 interações a partir do menu.

## Assumptions

- O catálogo de cuidados agendados é, para o usuário (aprovador de conteúdo junto ao cliente), diferente da ficha de admissão e está dentro do que foi combinado. As faixas são indicação visual, não alerta automático nem orientação clínica. Se o cliente entender diferente, o aprovador trata com ele antes de ligar o módulo na produção.
- "Usado" (para impedir exclusão) significa ter associação a residente ou registro de atendimento; nesta feature nenhum dos dois existe ainda, então todo modelo é excluível até a feature de associação chegar.
- A recorrência (diária, semanal, mensal, única) pertence à feature de associação, não ao modelo.
- "Não informado" não é acrescentado automaticamente às alternativas; como registrar ausência de resposta será decidido na feature de Rotina.
- As faixas dos modelos prontos são exemplos e devem ser validadas pela equipe antes de uso real.
- Os nomes e as opções dos modelos prontos vêm da ficha "Cuidados diários" e da folha mensal de controle; a foto da folha contém dados reais de residente e não entra no repositório.
- Os perfis continuam fixos (gestor, enfermeiro, cuidador); a permissão do catálogo não passa por Perfis de acesso.

## Dependencies

- Feature 004 (contas, perfis e sessão).
- Feature 009 (moldura da área, menu com "Cuidados" desativado, Logs centralizados).
- Feature 006/008 como referência de padrões de tela (botão flutuante, aviso ao sair, abas com contagem, telas por largura).
- Próximas features: associação de cuidados ao residente (aba Residente) e Rotina; ambas consomem os modelos e versões desta.

## References

- Wireframe: `.docs/design-system/wireframes/wireframes-casa-belotti.html` (`#care-catalog`, `#care-template`, `#care-residents`, `#care`).
- `.docs/brainstorm/jornada-rotinas.md` (cadastro, associação e rotina).
- `.docs/design-system/documentos/formuladio-cuidados-diarios.jpeg` e `adicional-cuidados-diarios.md`.
- Folha mensal de controle da casa (foto enviada pelo usuário em 2026-12-08, não versionada).
- `.docs/brainstorm/termo-escopo-aceite-belotti-2026-12-03.md` §2, §10.
