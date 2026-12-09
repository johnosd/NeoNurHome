# Feature Specification: Associação e agendamento de cuidados no residente

**Feature Branch:** `011-associacao-cuidados`  
**Created:** 2026-12-09  
**Status:** Draft

## Context

A feature 010 entregou o catálogo de modelos de cuidado (formulários configuráveis, com versões). Falta ligar cada modelo a cada residente e dizer **quando** ele acontece. Essa ligação é o que, mais adiante, vai gerar a lista do dia na Rotina.

Pelo que o usuário descreveu da rotina da casa, os horários são **individuais**: um idoso mede os sinais vitais às 7 h, outro às 8 h, e um terceiro de manhã e à tarde. Por isso a associação é feita **dentro do residente**, um residente por vez, sem lote.

O desenho combinado:

- **Menu Cuidados**: passa a ser só o cadastro de modelos (a feature 010), sem a barra de abas Rotina | Residente | Cuidados.
- **Perfil do residente**: ganha a seção **Cuidados**. Ali a equipe associa modelos ao residente, define os agendamentos de cada um e acompanha a situação.
- **Rotina**: será outro item de menu, em outra feature. Ela vai ler o que for agendado aqui.

Cada residente tem **no máximo uma associação por modelo** de cuidado. Dentro da associação ficam um ou mais **agendamentos**, e cada agendamento tem a sua recorrência e a sua lista de horários. Assim, "Sinais vitais" de um residente pode ter, ao mesmo tempo, "todos os dias às 07:00 e às 14:00" e "segunda às 20:00". A complexidade fica no agendamento, e não na quantidade de associações.

Os dados desta feature dizem **quais cuidados** um residente recebe e **quando**; não guardam nenhum resultado de atendimento.

## Scope

### Included

- Seção "Cuidados" no perfil do residente, em todas as larguras, com a lista de cuidados associados e a situação de cada um.
- Associar a um residente um modelo **disponível** do catálogo, escolhendo vigência (início obrigatório, fim opcional) e observações.
- Agendamentos dentro da associação: recorrência diária, semanal (dias da semana), mensal (dias do mês) ou única (uma data), com um ou mais horários exatos.
- Resumo em frase dos agendamentos e lista dos próximos horários, para conferir antes de salvar.
- Editar, pausar e retomar, encerrar e excluir uma associação.
- A associação guarda a versão do modelo; aviso quando existe versão mais nova e atualização por escolha da equipe.
- No catálogo: "usado por N residentes", a exclusão de modelo em uso recusada e a remoção da barra de abas do módulo.
- Registro das alterações em Configurações › Logs.
- Uso pleno no celular (390 px), tablet (768 px) e computador (1440 px).

### Out of Scope

- Rotina: painel por horário, reserva de atendimento, preenchimento do formulário, status, alertas de faixa no atendimento (feature seguinte).
- Associar um cuidado a vários residentes de uma vez (os horários são individuais).
- Exceções pontuais (pular um dia, remarcar um horário só uma vez) e geração ou guarda das ocorrências do dia: pertencem à Rotina.
- Tolerância ou "atrasado" por horário, período do dia sem hora marcada, notificações e alertas fora do sistema.
- Pedido de ajuste feito pelo cuidador para o enfermeiro aprovar.
- Medicação, insulina, fraldas e PDF.
- Perfis de acesso personalizados e permissão configurável: a regra por perfil é fixa.
- Ligar o módulo na produção.

## Clarifications

### Sessão 2026-12-09

- Q: A associação pode ser feita em lote para vários residentes? → A: Não. Cada idoso tem horários próprios; a associação é individual e sem lote.
- Q: Onde se associa e se agenda? → A: Dentro do residente (seção Cuidados do perfil). O menu Cuidados fica só com o cadastro de modelos, e a Rotina será outro item de menu.
- Q: Um mesmo cuidado pode ter mais de um horário no dia? → A: Sim, com flexibilidade (ex.: sinais vitais de manhã e à tarde).
- Q: O mesmo modelo pode ser associado duas vezes ao mesmo residente? → A: Não: um cuidado por residente. A flexibilidade fica nos **agendamentos** dentro da associação (ex.: todos os dias às 07:00; segunda às 07:00; segunda e terça às 08:00).
- Q: Como é a recorrência? → A: Agendar todos os dias num horário, ou só segunda às 7, ou segunda e terça às 8, combinando agendamentos quando preciso. Mensal por dia(s) do mês (padrão assumido, ver Assumptions).
- Q: O horário é hora exata, hora com tolerância ou período do dia? → A: Hora exata (24 h). Tolerância e "atrasado" ficam para a Rotina.
- Q: A associação tem datas de início e fim? → A: Início obrigatório e fim opcional.
- Q: Pode pausar um cuidado (internação, viagem) sem apagar? → A: Sim: pausar e retomar, com data de retomada opcional; durante a pausa nada vai para a Rotina e o histórico fica guardado.
- Q: Se o modelo é editado depois de associado, o residente muda de versão? → A: Não: continua na versão associada; a tela avisa que há versão mais nova e a equipe escolhe atualizar. Isto **substitui** a resposta de mesmo tema da 010 ("associações passam a usar a nova versão"), que fora registrada antes de a feature existir.
- Q: Quem associa e agenda? → A: Gestor e enfermeiro. O cuidador só vê; o servidor recusa qualquer alteração vinda dele.
- Q: Quem vê os cuidados agendados de um residente? → A: Todos os perfis; é informação operacional e não entra na visibilidade de campos por perfil (feature 006).
- Q: A barra de abas Rotina | Residente | Cuidados continua? → A: Não. Esta feature **substitui a FR-003 da 010**: o menu Cuidados abre direto o cadastro de modelos.
- Q: Qual o nome do item de menu do cadastro? → A: Em aberto; será decidido ao ver o protótipo (ver [NEEDS CLARIFICATION] na FR-004).

## User Scenarios & Testing

### User Story 1 - Associar um cuidado a um residente com horários (Priority: P1)

Gestor ou enfermeiro abre o perfil de um residente, associa um modelo do catálogo (ex.: Sinais vitais), define os dias e horários e salva; o cuidado aparece na seção Cuidados do residente com o resumo dos horários.

**Independent Test:** como enfermeiro, abrir um residente sem cuidados, associar "Sinais vitais" com início hoje e um agendamento "todos os dias às 07:00 e às 14:00", conferir os próximos horários e salvar; a seção Cuidados mostra o cuidado ativo com "Todos os dias às 07:00 e 14:00".

**Acceptance Scenarios:**

1. **Given** o perfil de um residente, o módulo Cuidados e o de residentes ligados, **When** gestor ou enfermeiro abre a seção Cuidados, **Then** vê os cuidados dele (ou o estado vazio) e a ação "Associar cuidado".
2. **Given** "Associar cuidado", **When** escolhe, **Then** a lista traz só modelos **disponíveis** que o residente ainda não tem, com busca, e cada modelo mostra o resumo dos campos.
3. **Given** um modelo escolhido, **When** informa o início (hoje por padrão), o fim (opcional), observações (opcionais) e pelo menos um agendamento, **Then** o resumo em frase e os próximos horários aparecem antes de salvar.
4. **Given** dados válidos, **When** salva, **Then** a associação aparece na seção Cuidados com a versão do modelo, a situação e o resumo, e a confirmação é anunciada.
5. **Given** dados inválidos (sem agendamento, sem horário, sem dias, fim antes do início, data única no passado), **When** tenta salvar, **Then** nada é gravado, a mensagem explica o problema e o foco vai ao campo com erro, mantendo o que foi digitado.
6. **Given** alterações não salvas, **When** tenta sair (menu, voltar do navegador, fechar a aba), **Then** é perguntado antes de perder as alterações.

### User Story 2 - Vários agendamentos e vários horários no mesmo cuidado (Priority: P1)

A equipe combina recorrências diferentes para o mesmo cuidado do mesmo residente: um horário todos os dias, outro só em alguns dias da semana, mais de um horário no mesmo dia.

**Independent Test:** em "Sinais vitais" de um residente, criar três agendamentos: "todos os dias às 07:00"; "segunda e terça às 08:00"; "toda sexta às 20:00 e às 22:00". O resumo diz exatamente isso e os próximos horários batem com a regra.

**Acceptance Scenarios:**

1. **Given** uma associação, **When** adiciona um agendamento, **Then** escolhe a recorrência (todos os dias, dias da semana, dias do mês ou data única) e os horários dele.
2. **Given** a recorrência "dias da semana", **When** seleciona segunda e terça, **Then** o agendamento vale só nesses dias; "todos os dias" vale nos sete.
3. **Given** a recorrência "dias do mês", **When** escolhe 1 e 15, **Then** o agendamento vale nesses dias; o dia 31 (ou 29 e 30) em mês mais curto vale no último dia do mês.
4. **Given** a recorrência "data única", **When** escolhe uma data, **Then** o agendamento vale só nela.
5. **Given** um agendamento, **When** adiciona, remove ou muda horários, **Then** cada horário é uma hora exata de 00:00 a 23:59, sem repetir no mesmo agendamento, e a lista fica em ordem crescente.
6. **Given** dois agendamentos que caem no mesmo horário do mesmo dia, **When** confere, **Then** a tela avisa da sobreposição e o horário conta uma vez só.
7. **Given** os agendamentos, **When** confere, **Then** vê um resumo em frase e os próximos 5 horários (data e hora), respeitando início, fim e pausa.

### User Story 3 - Consultar os cuidados do residente (Priority: P1)

Qualquer profissional abre o residente e vê quais cuidados ele recebe e quando, sem poder alterar se for cuidador.

**Independent Test:** como cuidador, abrir um residente com cuidados e ver cada um com situação, resumo dos horários e o formulário em prévia; nenhuma ação de alteração aparece, e o servidor recusa as tentativas diretas.

**Acceptance Scenarios:**

1. **Given** um residente com cuidados, **When** qualquer perfil abre a seção Cuidados, **Then** vê a lista com nome do cuidado, situação (futura, ativa, pausada ou encerrada), resumo dos horários, vigência e a versão do modelo.
2. **Given** um cuidado, **When** abre os detalhes, **Then** vê os agendamentos, as observações, os próximos horários e a prévia do formulário (somente leitura, sem gravar).
3. **Given** um cuidador, **When** abre a seção, **Then** não vê Associar, Editar, Pausar, Encerrar nem Excluir, e o servidor recusa essas ações se tentadas diretamente.
4. **Given** um residente sem cuidados, **Then** a seção mostra o estado vazio com orientação e, para quem pode, "Associar cuidado".

### User Story 4 - Editar, pausar, encerrar e excluir (Priority: P2)

Gestor ou enfermeiro ajusta horários, pausa um cuidado durante uma internação, encerra um cuidado que acabou ou remove uma associação feita por engano.

**Independent Test:** mudar um horário de 07:00 para 08:00 (vale daqui para frente); pausar o cuidado com retomada daqui a 5 dias e conferir que nada aparece nos próximos horários durante a pausa; retomar; encerrar; excluir uma associação criada por engano.

**Acceptance Scenarios:**

1. **Given** uma associação, **When** edita agendamentos, vigência ou observações e salva, **Then** a mudança vale **a partir de agora**; nada do que já passou é alterado.
2. **Given** uma associação ativa, **When** pausa, **Then** informa opcionalmente a data de retomada; durante a pausa ela não gera horários, continua visível como "Pausada" e o histórico é mantido.
3. **Given** uma associação pausada, **When** retoma (ou chega a data de retomada), **Then** volta a valer, sem perder os agendamentos.
4. **Given** uma associação, **When** encerra, **Then** o fim passa a ser hoje (ou a data informada), ela continua consultável como "Encerrada" e não gera mais horários; reabrir é editar o fim.
5. **Given** uma associação nunca usada em atendimento (nesta feature, qualquer uma), **When** exclui e confirma, **Then** ela some da lista e o Logs registra a exclusão.
6. **Given** duas pessoas editando a mesma associação, **When** a segunda salva depois da primeira, **Then** é avisada de que existe versão mais recente e pode recarregar; nada é sobrescrito. Repetir o mesmo envio não cria duplicata.

### User Story 5 - Versão do modelo associado (Priority: P2)

A equipe é avisada quando um modelo foi editado depois de associado e escolhe quando o residente passa a usar a versão nova.

**Independent Test:** associar "Glicemia" a um residente, editar o modelo (versão 2); o residente continua na versão 1 com o aviso "Há uma versão mais nova (2)"; atualizar com confirmação mostra o que mudou e passa a versão 2.

**Acceptance Scenarios:**

1. **Given** uma associação, **When** o modelo ganha versão nova, **Then** a associação continua na versão em que foi feita e nada muda sozinho.
2. **Given** uma associação desatualizada, **When** gestor ou enfermeiro abre o cuidado, **Then** vê o aviso com o resumo do que mudou (o mesmo resumo do histórico do modelo) e a ação "Atualizar para a versão N".
3. **Given** "Atualizar", **When** confirma, **Then** a associação passa a usar a versão nova, sem mexer nos agendamentos, e o Logs registra a atualização.
4. **Given** um cuidador, **Then** vê o aviso, mas não a ação de atualizar.

### User Story 6 - Catálogo só de cadastro e auditoria (Priority: P3)

O menu Cuidados fica só com o cadastro de modelos; o catálogo mostra onde cada modelo é usado, e o gestor acompanha as associações em Logs.

**Independent Test:** abrir Cuidados no menu e cair direto na lista de modelos, sem abas; ver "usado por 2 residentes" num modelo associado e a exclusão dele recusada; após associar, pausar e encerrar, o gestor filtra Logs por "Cuidados" e vê os eventos com residente e cuidado.

**Acceptance Scenarios:**

1. **Given** o módulo ligado, **When** qualquer perfil abre o item de menu do cadastro, **Then** vê a lista de modelos sem a barra de abas Rotina | Residente | Cuidados.
2. **Given** um modelo com associações, **When** abre a linha dele no catálogo, **Then** vê "usado por N residentes" e, para quem pode excluir, a exclusão é recusada com orientação de desativar.
3. **Given** um modelo desativado, **Then** ele não aparece na escolha de uma nova associação, e as associações que já o usam continuam como estão.
4. **Given** associar, editar agendamentos, pausar, retomar, encerrar, excluir ou atualizar versão, **When** o gestor abre Logs filtrado por "Cuidados", **Then** vê cada evento com ação, residente, cuidado, autor e data/hora, na mesma ordem e paginação dos demais; enfermeiro e cuidador continuam sem acesso a Logs.

### Edge Cases

- Residente sem nenhum modelo disponível para associar (todos já associados ou indisponíveis): mensagem explicando e, para quem pode, atalho ao catálogo.
- Associação sem nenhum agendamento ou agendamento sem horário (ou sem dias, na semanal e na mensal): não pode ser salva.
- Fim anterior ao início, retomada anterior ao início da pausa ou data única no passado ao salvar: recusados com mensagem junto ao campo.
- Início no passado: permitido (o cuidado já começou).
- Dia 31, 30 ou 29 do mês em mês curto: vale o último dia do mês.
- Dois agendamentos que coincidem num horário: a tela avisa e o horário conta uma vez.
- Modelo desativado depois da associação: a associação continua e ainda pode ser atualizada de versão.
- Modelo excluído: não é possível enquanto houver associação (não excluída) a ele.
- Residente arquivado: seus cuidados deixam de aparecer em qualquer lista de trabalho e ficam preservados; ao reativar o residente, voltam como estavam.
- Módulo Cuidados ou módulo de residentes desligado: a seção não aparece e as operações não funcionam; os dados são preservados e voltam quando religado.
- Perfil alterado ou sessão expirada durante a edição: ao salvar, a recusa é explicada e o que foi digitado não é apagado.
- Girar o celular no meio da edição: a edição continua no mesmo ponto.
- Texto ampliado (200%) e telas baixas: a barra de salvar não cobre campos e fica acima da barra inferior do menu.
- Muitos agendamentos e horários (até o limite): a lista continua utilizável no celular.
- Horários em 00:00 e 23:59 e mudança de dia: valem no fuso da casa (São Paulo).

## Requirements

### Functional Requirements

**Entrada e acesso**

- **FR-001**: O perfil do residente DEVE ter a seção "Cuidados", visível só com os módulos Cuidados e Residentes ligados, em todas as larguras, listando os cuidados do residente.
- **FR-002**: Gestor e enfermeiro DEVEM poder associar, editar, pausar, retomar, encerrar, excluir e atualizar a versão. O cuidador DEVE poder apenas consultar. O servidor DEVE recusar qualquer alteração vinda de cuidador.
- **FR-003**: Todos os perfis DEVEM ver os cuidados agendados de um residente; essa informação NÃO entra na visibilidade de campos por perfil.
- **FR-004**: O menu do cadastro de modelos DEVE abrir direto a lista de modelos, sem a barra de abas Rotina | Residente | Cuidados (isto substitui a FR-003 da 010). [NEEDS CLARIFICATION: nome do item de menu do cadastro: "Cuidados", "Modelos de cuidado" ou "Cadastro de cuidados"; decidir ao ver o protótipo.]

**Associação**

- **FR-005**: Só DEVEM poder ser associados modelos **disponíveis** do catálogo; a escolha DEVE ter busca e mostrar o resumo dos campos de cada modelo.
- **FR-006**: Um residente DEVE ter no máximo uma associação (não excluída) por modelo.
- **FR-007**: Uma associação DEVE ter o modelo e a versão associada, o início (obrigatório, hoje por padrão), o fim (opcional, não anterior ao início), observações (opcionais, até 500 caracteres) e de 1 a 10 agendamentos.

**Agendamento**

- **FR-008**: Cada agendamento DEVE ter uma recorrência: todos os dias; dias da semana (de 1 a 7 dias escolhidos); dias do mês (um ou mais, de 1 a 31); ou data única.
- **FR-009**: Em dia do mês inexistente (31, 30 ou 29 em mês curto), o agendamento DEVE valer no último dia do mês.
- **FR-010**: Cada agendamento DEVE ter de 1 a 12 horários; cada horário é uma hora exata de 00:00 a 23:59 (24 h), sem repetir dentro do agendamento e exibido em ordem crescente.
- **FR-011**: Um horário que coincide entre dois agendamentos no mesmo dia DEVE gerar aviso na tela e contar uma vez só.
- **FR-012**: A tela DEVE mostrar, antes de salvar e na consulta, um resumo em frase de todos os agendamentos e os próximos 5 horários (data e hora), respeitando início, fim e pausa, no fuso da casa.
- **FR-013**: A data única NÃO DEVE ser anterior a hoje ao salvar.

**Situação e ciclo de vida**

- **FR-014**: Uma associação DEVE ter a situação **futura** (início depois de hoje), **ativa**, **pausada** ou **encerrada** (fim anterior a hoje), calculada de forma única e igual em todas as telas.
- **FR-015**: Pausar DEVE aceitar uma data de retomada opcional (posterior ao dia da pausa); pausada, a associação NÃO DEVE gerar horários, mas continua visível e guarda o histórico; retomar (ou chegar a data) a reativa sem perder os agendamentos.
- **FR-016**: Encerrar DEVE definir o fim (hoje ou a data informada), manter a associação consultável como encerrada e parar de gerar horários; reabrir é editar o fim.
- **FR-017**: Excluir DEVE ser possível só para associação nunca usada em atendimento (nesta feature, qualquer associação), com confirmação; a exclusão é lógica e preserva o histórico de eventos.
- **FR-018**: Mudanças de agendamentos, vigência ou pausa DEVEM valer a partir do momento em que são salvas; nada do que já passou é alterado.

**Versão do modelo**

- **FR-019**: A associação DEVE guardar a versão do modelo com que foi feita e NÃO DEVE mudar de versão sozinha.
- **FR-020**: Quando existir versão mais nova, gestor e enfermeiro DEVEM ver o aviso com o resumo do que mudou e a ação "Atualizar para a versão N", com confirmação; o cuidador vê o aviso, sem a ação.
- **FR-021**: Atualizar a versão NÃO DEVE alterar agendamentos nem vigência.

**Integração com o catálogo**

- **FR-022**: O catálogo DEVE mostrar em cada modelo "usado por N residentes" (associações não excluídas).
- **FR-023**: Um modelo com associações NÃO DEVE poder ser excluído: o servidor DEVE recusar e orientar a desativar. Isto torna efetiva a regra "usado" da FR-030 da 010.
- **FR-024**: Um modelo desativado NÃO DEVE aparecer na escolha de nova associação; as associações existentes DEVEM continuar válidas. Ao desativar um modelo em uso, a tela DEVE informar quantos residentes o usam e que eles continuam com ele.

**Integridade e segurança**

- **FR-025**: O salvamento DEVE recusar uma edição baseada em dados desatualizados, informando que há versão mais recente e oferecendo recarregar, sem sobrescrever. Repetir o mesmo envio (duplo toque, rede instável) NÃO DEVE duplicar associação nem agendamento.
- **FR-026**: Ao salvar com erro, o sistema DEVE manter tudo o que foi digitado, mostrar a mensagem junto ao campo com problema, abrir esse campo se estiver fechado e mover o foco para ele; sair com alterações não salvas DEVE pedir confirmação, sem guardar rascunho depois de sair.
- **FR-027**: Residente arquivado DEVE ter seus cuidados ocultados de qualquer lista de trabalho e preservados; reativado, volta como estava. Com o módulo de residentes ou o de cuidados desligado, a seção e as operações NÃO DEVEM funcionar, e os dados DEVEM ser preservados.
- **FR-028**: A lista de cuidados de um residente NÃO DEVE ser exposta a quem não tem sessão pronta; o servidor DEVE responder com as mesmas regras de sessão e origem das demais rotas internas.

**Auditoria**

- **FR-029**: Associar, alterar agendamentos ou vigência, pausar, retomar, encerrar, excluir e atualizar a versão DEVEM gerar eventos em Configurações › Logs, com tipo "Cuidados", ação, residente, cuidado, autor e data/hora, filtráveis por tipo, com acesso só do gestor.

**Usabilidade e acessibilidade**

- **FR-030**: Todas as telas DEVEM funcionar sem rolagem horizontal em 390, 768 e 1440 px, com alvos de toque de pelo menos 44 px, rótulos visíveis, navegação completa por teclado e anúncios de resultado (salvar, erro, pausa, atualização) para leitor de tela; a barra de salvar fica alcançável sem cobrir campos, inclusive com texto ampliado a 200%.
- **FR-031**: No celular, adicionar um horário e escolher os dias DEVEM exigir poucos toques, com controles grandes (a equipe usa o aparelho no dia a dia).
- **FR-032**: A estrutura das telas DEVE partir do wireframe (`#care-residents` e `#care-plan`) com as melhorias autorizadas nesta spec, e DEVE ser apresentada em protótipo HTML aprovado pelo usuário antes da implementação.

### Key Entities

- **Associação de cuidado**: residente, modelo, versão do modelo associada, início, fim opcional, observações, situação de pausa (com retomada opcional), agendamentos; não guarda resultado de atendimento nem dado clínico além do vínculo.
- **Agendamento**: recorrência (todos os dias, dias da semana, dias do mês ou data única) e lista de horários exatos; pertence a uma associação.
- **Evento de associação** (Logs): ação, residente, cuidado, autor, data/hora.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Um enfermeiro associa pelo celular (390 px), na primeira tentativa e sem ajuda, "Sinais vitais" com três agendamentos (todos os dias 07:00 e 14:00; segunda e terça 08:00; sexta 20:00) em até 3 minutos.
- **SC-002**: 100% das tentativas de alteração feitas por cuidador, pela tela ou diretamente, são recusadas.
- **SC-003**: Em todos os casos de teste (mês curto, dia 29 a 31, início e fim de vigência, pausa com e sem retomada, data única, mudança de dia), o resumo em frase e os próximos horários batem exatamente com a regra.
- **SC-004**: Após qualquer edição de um modelo, nenhuma associação existente muda de versão sem ação explícita de gestor ou enfermeiro.
- **SC-005**: Nenhuma tela da seção apresenta rolagem horizontal ou controle encoberto em 390, 768 e 1440 px, inclusive com texto ampliado a 200%.
- **SC-006**: A partir do perfil do residente, ver os cuidados dele e os horários de um deles leva no máximo 2 interações.
- **SC-007**: Reenviar a mesma gravação (duplo toque ou rede instável) nunca cria duas associações nem dois agendamentos iguais.

## Assumptions

- A recorrência mensal é por **dia(s) do mês**; "primeira segunda-feira do mês" e semelhantes ficam fora. O usuário descreveu a flexibilidade principalmente em diária e semanal; se a casa precisar de mensal por semana do mês, abre-se um ajuste.
- O fuso é o da casa (São Paulo) e "hoje" é a data local da casa; não há tratamento de horário de verão.
- As mesmas garantias da 010 valem aqui: edição com controle de versão, reenvio idempotente por identificador da tentativa, exclusão lógica e registro só de anexar.
- As observações da associação (até 500 caracteres) vêm do wireframe `#care-plan` e são de texto livre, sem dado clínico estruturado.
- "Usada em atendimento" (para impedir a exclusão da associação) significa ter registro de atendimento; nesta feature nenhum registro existe, então toda associação é excluível até a Rotina chegar.
- A suspensão de todos os cuidados do residente de uma vez (ex.: internado) **não** entra: cada cuidado é pausado por si. Se a pausa geral fizer falta na prática, abre-se um ajuste.
- Os módulos Cuidados e Residentes continuam sendo ligados por chaves próprias (ligados na prévia, desligados na produção por padrão); a seção depende dos dois.
- Os perfis continuam fixos (gestor, enfermeiro, cuidador); a permissão desta feature não passa por Perfis de acesso.
- Os limites (10 agendamentos por associação, 12 horários por agendamento, 500 caracteres de observações) são uma proposta inicial a validar com a equipe.

## Dependencies

- Feature 004 (contas, perfis e sessão).
- Feature 006/008 (perfil do residente, arquivar e reativar, seções do perfil).
- Feature 009 (menu, Logs centralizados).
- Feature 010 (modelos, versões e a regra de "usado"; remove a barra de abas e substitui a FR-003).
- Próxima feature: Rotina, que lê as associações e os agendamentos desta.

## References

- Wireframe: `.docs/design-system/wireframes/wireframes-casa-belotti.html` (`#care-residents`, `#care-plan`) e `wireframes-casa-belotti-v9.html` (catálogo da 010).
- `.docs/brainstorm/jornada-rotinas.md` (seções "Cuidados x Idoso" e "Rotina").
- Spec da 010: `.sdd/specs/010-catalogo-cuidados/spec.md`.
- Memória do projeto: associação de cuidado é individual, sem lote (2026-12-09).
