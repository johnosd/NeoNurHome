# Feature Specification: Rotina — painel por horário e registro dos cuidados do dia

**Feature Branch:** `012-rotina-cuidados`  
**Created:** 2026-12-09  
**Status:** Convergida

## Context

A feature 010 criou o catálogo de modelos de cuidado: formulários com campos, faixas de referência e versões. A 011 ligou esses modelos aos residentes, com agendamentos e horários individuais. Ainda não existe o trabalho do dia: a lista do que precisa ser feito agora e o registro do que foi feito.

A **Rotina** fecha esse ciclo. Cada horário agendado vira uma **tarefa gravada** para aquele residente, naquele dia e horário. A tarefa existe mesmo que ninguém abra o painel. A equipe vê as tarefas do dia em ordem de horário. Para atender uma tarefa, a pessoa a **inicia**, o que a reserva para que duas pessoas não façam o mesmo atendimento. Depois preenche o formulário do cuidado e conclui. Um valor fora da faixa do modelo gera um **alerta**, mas o registro é salvo assim mesmo.

O fluxo vem da jornada descrita pelo usuário (`.docs/brainstorm/jornada-rotinas.md`) e da tela "Rotina" do wireframe V9: lista por horário, filtros, popup com reserva e registro com alertas. A decisão de gravar as tarefas, em vez de calculá-las só na hora de exibir, é do usuário (2026-12-09).

## Scope

### Included

- Novo item de menu **Rotina**:
  - aparece para todos os perfis quando o módulo de cuidados está ligado;
  - entra na barra inferior do celular;
  - é a tela inicial do cuidador.
- Tarefas gravadas:
  - uma por ocorrência de horário das associações vigentes (011), por residente;
  - existem para hoje e para os dias passados, sem depender de alguém abrir o painel.
- Painel do dia:
  - lista em ordem de horário, com seletor de data;
  - filtros por residente e por situação;
  - contadores por situação.
- Datas que o painel mostra:
  - hoje e dias passados com as tarefas reais;
  - dias futuros como previsão, só leitura.
- Situações da tarefa: Pendente, Em atendimento, Concluído, Atrasado, Não realizado e Cancelado, além da marca "Com alerta".
- Reserva ("Iniciar"):
  - trava a tarefa para os outros;
  - expira com 15 minutos sem atividade;
  - pode ser liberada por quem reservou, por enfermeiro ou por gestor.
- Registro do atendimento no formulário da versão do modelo fixada na associação:
  - alertas de faixa ao lado do campo;
  - alertas também na linha da Rotina.
- Não realizado: motivo de uma lista fixa mais observação, com texto obrigatório quando o motivo é "Outro".
- Registro atrasado permitido até o fim do dia seguinte ao horário, com a marca de que foi feito depois.
- Correção de um registro concluído pelo autor, por enfermeiro ou por gestor, com histórico do valor anterior e alertas recalculados.
- Ajuste automático das tarefas pendentes futuras quando a associação muda (pausa, retomada, fim, mudança de agendamento, atualização de versão, exclusão) ou quando o residente é arquivado.
- **Pausa geral da Rotina** pelo gestor, para manutenção ou outro motivo:
  - motivo obrigatório e data de retorno opcional;
  - enquanto vale, nenhuma tarefa nasce para nenhum residente;
  - ao retomar, não há atraso acumulado.
- Dias sem geração (módulo desligado ou sistema sem uso por mais de um dia) não viram tarefas atrasadas em massa quando o sistema volta.
- **Atividade pontual**:
  - qualquer perfil inclui na Rotina uma atividade fora do agendamento, para um residente;
  - pode ser para agora (abre direto o registro) ou para um horário de hoje ou de outra data;
  - usa um cuidado do catálogo ou uma "Atividade livre" (título + observação);
  - pode ser cancelada antes de registrar.
- Na aba **Cuidados** do residente (011), a lista dos últimos registros desse residente, com os alertas.
- Em Configurações › Logs, eventos de início, liberação, conclusão, não realizado e correção, com o residente.
- Telas no PC e no celular, com protótipo HTML aprovado antes da implementação (regra do projeto).

### Out of Scope

- Uso sem internet, com fila de envio posterior.
- Notificação ativa de alertas (push, e-mail, aviso para a enfermagem). O alerta fica só na tela.
- Contador de alertas na "Visão geral".
- Medicação, fraldas e o histórico do residente em PDF (outras features).
- Escala de plantão e atribuição de tarefas a pessoas específicas.
- Mudanças no catálogo (010) e no agendamento (011), exceto o que esta feature passa a ler ou exibir deles.
- Tolerância de atraso configurável por cuidado. O valor é único para a casa.

## Clarifications

### Sessão 2026-12-09

- Q: Quem pode iniciar e registrar um atendimento? → A: Todos os perfis (cuidador, enfermeiro e gestor).
- Q: Como aparece um horário não atendido? → A: Vira **Atrasado** automaticamente depois da tolerância. A equipe pode marcar **Não realizado** com motivo obrigatório.
- Q: Como a reserva é liberada sem conclusão? → A: Expira sozinha. Quem reservou pode liberar. Enfermeiro e gestor podem liberar antes da expiração.
- Q: Onde a Rotina entra no menu? → A: Como item próprio, na barra inferior do celular. É a tela inicial do cuidador; gestor e enfermeiro continuam abrindo em "Visão geral".
- Q: Um registro concluído pode ser corrigido? → A: Sim, pelo autor, por enfermeiro ou por gestor. Fica o histórico do valor anterior, de quem corrigiu e de quando, e os alertas são recalculados.
- Q: Até quando um horário atrasado pode ser registrado? → A: Até o fim do dia seguinte ao do horário, com a marca de "registrado depois". Depois disso só cabe Não realizado.
- Q: O que acontece com as tarefas já geradas quando a associação muda? → A: As tarefas futuras ainda pendentes são canceladas ou recriadas conforme o novo agendamento. As concluídas, em atendimento, atrasadas e não realizadas ficam como estão.
- Q: A Rotina mostra outros dias? → A: Sim, pelo seletor de data:
  - dias passados mostram o que foi feito;
  - dias futuros mostram a previsão, sem poder iniciar;
  - só hoje, e o atraso permitido, aceita registro.
- Q: Depois de quanto tempo uma tarefa pendente vira Atrasado? → A: 30 minutos depois do horário, valor único para a casa.
- Q: Pode iniciar antes do horário? → A: Sim, em qualquer horário de hoje. O registro guarda o horário real em que foi feito.
- Q: Onde os registros aparecem além da Rotina? → A: Em Configurações › Logs e na aba Cuidados do residente.
- Q: Um parâmetro fora da faixa gera algo além do alerta na tela? → A: Não. O alerta aparece ao lado do campo, na linha da Rotina e no filtro "Com alerta", sem notificação.
- Q: Em quanto tempo a reserva expira? → A: 15 minutos.
- Q: Como é o motivo do Não realizado? → A: Uma lista fixa (Recusou, Ausente/fora da casa, Hospitalizado, Dormindo, Outro) mais uma observação. A observação é opcional, exceto em "Outro", que exige texto.
- Q: A tela de registro segue o popup do wireframe V9? → A: Sim, com protótipo HTML para aprovação antes de implementar. No PC é um popup; no celular, tela cheia.
- Q: Precisa funcionar sem internet? → A: Não. Sem conexão, a tela avisa e não perde o que já foi digitado enquanto estiver aberta.
- Q: Como parar a geração de tarefas de todos de uma vez (manutenção ou outro motivo)? → A: Com uma **pausa geral da Rotina**, feita só pelo gestor:
  - motivo obrigatório e data de retorno opcional; sem a data, a pausa vale até alguém retomar;
  - as associações de cada residente não mudam;
  - durante a pausa não nasce tarefa; as pendentes futuras de hoje ficam Canceladas;
  - o que já foi feito não muda;
  - ao retomar não aparece atraso acumulado.
- Q: E uma atividade que não está no agendamento (atividade pontual)? → A: Entra na Rotina como tarefa com a marca "Pontual":
  - pode ser para **agora** (abre o registro direto) ou **mais tarde**, num horário de hoje ou de outra data;
  - usa um cuidado **disponível do catálogo** (com campos e alertas) ou uma **Atividade livre** (título + observação), para o que não tem modelo;
  - **todos os perfis** incluem;
  - quem incluiu, um enfermeiro ou um gestor pode **cancelar** enquanto estiver pendente, com motivo; depois de concluída, só cabe corrigir.
- Q: E se o módulo de cuidados for desligado e religado, ou o sistema ficar dias sem uso? → A: A geração por recuperação cobre só **ontem e hoje**, os dias em que ainda cabe registro. Dias mais antigos sem geração ficam marcados como "Rotina não gerada", sem tarefas, em vez de aparecerem como atrasados.

## User Scenarios & Testing

### User Story 1 - Ver as tarefas do dia em ordem de horário (Priority: P1)

O cuidador entra no sistema e cai na Rotina. Vê todas as tarefas de hoje, de todos os residentes, em ordem de horário. Cada linha mostra o horário, o residente, o cuidado, a situação e a ação possível. No topo ficam os contadores por situação.

**Independent Test:** Com associações da 011 ativas para três residentes, entrar como cuidador sem que ninguém tenha aberto a Rotina antes e conferir que as tarefas de hoje já existem, na ordem certa.

**Acceptance Scenarios:**

1. **Given** um residente com "Sinais vitais" todos os dias às 07:00 e 14:00, **When** o cuidador abre a Rotina hoje, **Then** vê duas linhas desse residente, às 07:00 e às 14:00, ordenadas com as dos outros residentes pelo horário.
2. **Given** que ninguém abriu a Rotina ontem, **When** a enfermeira escolhe a data de ontem, **Then** vê as tarefas de ontem. As que não tiveram registro aparecem como Atrasado.
3. **Given** que agora são 08:31, **When** a Rotina mostra a tarefa das 08:00 ainda sem início, **Then** a situação dela é **Atrasado**. Às 08:29 a mesma tarefa aparecia como Pendente.
4. **Given** o filtro "Residente" em Maria e o filtro "Mostrar" em "Com alerta", **When** a lista é aplicada, **Then** aparecem só as tarefas concluídas de Maria que têm algum valor fora da faixa.
5. **Given** a data de amanhã, **When** o painel é aberto, **Then** mostra a previsão dos horários sem o botão Iniciar.
6. **Given** um cuidador, **When** ele entra no sistema, **Then** a primeira tela é a Rotina. Gestor e enfermeiro continuam entrando em "Visão geral".

### User Story 2 - Iniciar, registrar e concluir um atendimento (Priority: P1)

A pessoa toca em Iniciar e a tarefa fica reservada em seu nome. O formulário do cuidado abre. Ela preenche os campos e conclui. Os valores fora da faixa mostram um alerta ao lado do campo, e o registro é salvo mesmo assim. A linha passa a Concluído, com a marca de alerta quando houver.

**Independent Test:** Iniciar a tarefa de "Sinais vitais" das 07:00, informar a temperatura 38,2 (faixa de 35 a 36,9), concluir e conferir a linha como Concluído com alerta, o autor e o horário real.

**Acceptance Scenarios:**

1. **Given** uma tarefa Pendente, **When** o cuidador toca em Iniciar, **Then** ela passa a Em atendimento em nome dele e o formulário do cuidado abre.
2. **Given** um campo obrigatório vazio, **When** o cuidador tenta concluir, **Then** o registro não é salvo e o campo é indicado.
3. **Given** a temperatura 38,2 com faixa de 35 a 36,9, **When** o cuidador conclui, **Then** o registro é salvo, o alerta aparece ao lado do campo e a linha mostra Concluído com alerta.
4. **Given** um registro concluído, **When** alguém o abre, **Then** vê os valores, o autor, o horário real do registro e os alertas, mas o botão Iniciar não aparece.
5. **Given** que o popup está aberto, **When** o cuidador clica fora dele, **Then** o popup fecha, a reserva é liberada e o rascunho fica guardado no aparelho. **When** ele fecha pelo X ou pelo Esc, **Then** a reserva continua dele (comportamento do wireframe V9).
6. **Given** uma tarefa iniciada às 06:40 para o horário das 07:00, **When** ela é concluída, **Then** o registro guarda o horário real de 06:4x e o horário agendado de 07:00.

### User Story 3 - Duas pessoas não atendem a mesma tarefa (Priority: P1)

A reserva impede que dois profissionais registrem o mesmo horário. Quem chega depois vê que a tarefa está em atendimento e com quem.

**Independent Test:** Duas sessões tocam em Iniciar na mesma tarefa quase ao mesmo tempo. Uma recebe a reserva e a outra vê "Em atendimento por <nome>".

**Acceptance Scenarios:**

1. **Given** Ana iniciou a tarefa, **When** Bruno a abre, **Then** vê "Em atendimento por Ana desde HH:MM" e não consegue preencher.
2. **Given** dois pedidos de Iniciar simultâneos, **When** os dois chegam, **Then** exatamente um ganha a reserva e o outro recebe o aviso, sem erro genérico.
3. **Given** a reserva de Ana sem nenhuma atividade por 15 minutos, **When** Bruno abre a tarefa, **Then** ela está livre para iniciar.
4. **Given** a reserva de Ana ativa, **When** a enfermeira toca em "Liberar", **Then** a tarefa volta a ficar livre e a liberação fica registrada com o nome da enfermeira.
5. **Given** que a reserva de Ana expirou e Bruno iniciou a tarefa, **When** Ana tenta concluir, **Then** o sistema recusa, avisa que a tarefa está com Bruno e mantém no aparelho o que Ana digitou.
6. **Given** que a reserva de Ana expirou e ninguém mais iniciou a tarefa, **When** Ana conclui, **Then** o registro é aceito em nome dela.

### User Story 4 - Não realizado e registro atrasado (Priority: P2)

Quando o atendimento não acontece, a equipe registra o motivo. Quando acontece fora do horário, ainda dá para registrar até o fim do dia seguinte.

**Independent Test:** Marcar uma tarefa como Não realizado com o motivo "Recusou". Depois registrar na manhã seguinte uma tarefa de ontem às 22:00 e conferir a marca "registrado depois".

**Acceptance Scenarios:**

1. **Given** uma tarefa Pendente ou Atrasado, **When** o cuidador escolhe "Não realizado" e o motivo "Recusou", **Then** ela passa a Não realizado com o motivo, o autor e o horário.
2. **Given** o motivo "Outro" sem texto, **When** o cuidador confirma, **Then** o sistema pede o texto.
3. **Given** uma tarefa de ontem às 22:00 sem registro, **When** ela é concluída hoje às 06:00, **Then** fica Concluído com a marca "registrado depois".
4. **Given** uma tarefa de anteontem sem registro, **When** alguém tenta iniciá-la, **Then** não consegue. A única ação possível é Não realizado.
5. **Given** uma tarefa marcada como Não realizado por engano, **When** o autor, um enfermeiro ou um gestor desfaz a marcação dentro da janela permitida, **Then** ela volta à situação devida pelo horário, e o desfazer fica no histórico.

### User Story 5 - Corrigir um registro concluído (Priority: P2)

Um valor foi digitado errado. O autor, um enfermeiro ou um gestor corrige. O valor anterior fica guardado e os alertas são recalculados.

**Independent Test:** Corrigir a temperatura de 38,2 para 36,2 e conferir que o alerta some, que o histórico mostra 38,2 → 36,2 com quem corrigiu e quando, e que os Logs registram a correção.

**Acceptance Scenarios:**

1. **Given** um registro concluído pelo cuidador Ana, **When** Ana corrige um valor, **Then** a correção é salva com o valor anterior, o autor e o horário.
2. **Given** um registro concluído por Ana, **When** o cuidador Bruno o abre, **Then** a ação Corrigir não aparece para ele.
3. **Given** uma correção que traz o valor para dentro da faixa, **When** ela é salva, **Then** o alerta some do registro e da linha da Rotina.
4. **Given** que duas pessoas corrigem o mesmo registro ao mesmo tempo, **When** a segunda tenta salvar, **Then** recebe o aviso de que o registro mudou, como nos outros cadastros.

### User Story 6 - Tarefas acompanham as mudanças da associação (Priority: P2)

Quando a associação muda na 011, as tarefas pendentes futuras acompanham a mudança. O que já aconteceu não é alterado.

**Independent Test:** Pausar a associação de um residente e conferir que as tarefas pendentes futuras do período de pausa ficam Canceladas, enquanto as concluídas de hoje continuam. Retomar e conferir que as tarefas voltam.

**Acceptance Scenarios:**

1. **Given** tarefas Pendentes às 14:00 e 20:00 de hoje, **When** às 10:00 a associação é pausada, **Then** as duas passam a Cancelado e o popup explica que o horário deixou de fazer parte do cronograma.
2. **Given** a mudança de horário de 14:00 para 15:00, **When** é salva às 10:00, **Then** a tarefa das 14:00 é cancelada e surge a das 15:00.
3. **Given** uma tarefa Em atendimento, Concluído, Atrasado ou Não realizado, **When** a associação muda, **Then** a tarefa não é alterada.
4. **Given** a atualização da versão do modelo na associação, **When** ela é salva, **Then** as tarefas pendentes futuras usam o formulário da nova versão e as concluídas mantêm a versão em que foram registradas.
5. **Given** um residente arquivado, **When** a Rotina é aberta, **Then** as tarefas pendentes futuras dele não aparecem mais (ficam Canceladas).

### User Story 7 - Registros no residente e nos Logs (Priority: P3)

A aba Cuidados do residente mostra os últimos registros, e os Logs mostram quem fez o quê.

**Independent Test:** Concluir uma tarefa com alerta e conferir o registro na aba Cuidados do residente e o evento em Configurações › Logs, com o filtro do residente.

**Acceptance Scenarios:**

1. **Given** registros concluídos e não realizados de um residente, **When** a aba Cuidados é aberta, **Then** aparecem os últimos registros, do mais recente para o mais antigo, com a situação, o autor e os alertas.
2. **Given** a conclusão, o não realizado, a correção, o início e a liberação manual, **When** o gestor abre os Logs, **Then** cada evento aparece com o residente, o cuidado, o autor e o horário.

### User Story 8 - Pausar a Rotina de todos (Priority: P2)

O gestor precisa parar a Rotina da casa inteira por um tempo (manutenção ou outro motivo) sem mexer na associação de cada residente. Ele pausa com um motivo e, se quiser, uma data de retorno. Ao retomar, a Rotina volta a partir daquele momento, sem uma pilha de atrasados.

**Independent Test:**

1. Pausar a Rotina às 10:00 com o motivo "Manutenção" e o retorno em dois dias.
2. Conferir que as pendentes de hoje depois das 10:00 ficam Canceladas e que amanhã não tem tarefas.
3. No dia do retorno, conferir que as tarefas voltam a nascer e que nenhum dia pausado aparece com atrasados.

**Acceptance Scenarios:**

1. **Given** tarefas pendentes às 14:00 e 20:00 de vários residentes, **When** às 10:00 o gestor pausa a Rotina com o motivo "Manutenção", **Then** essas tarefas ficam Canceladas e a Rotina mostra a faixa "Rotina pausada desde 10:00 por <gestor>: Manutenção".
2. **Given** uma tarefa Em atendimento ou Concluída, **When** a Rotina é pausada, **Then** ela não muda.
3. **Given** a Rotina pausada sem data de retorno, **When** o gestor retoma às 15:00, **Then** as tarefas de hoje depois das 15:00 voltam a Pendente, e os horários entre 10:00 e 15:00 continuam Cancelados.
4. **Given** a Rotina pausada com retorno em 10/12, **When** chega 10/12, **Then** as tarefas desse dia nascem normalmente, sem ninguém retomar. Os dias 08 e 09 não têm tarefas.
5. **Given** um enfermeiro ou um cuidador, **When** ele abre a Rotina pausada, **Then** vê a faixa, mas não vê as ações Pausar e Retomar. O servidor recusa as duas ações para ele.
6. **Given** a pausa e a retomada, **When** o gestor abre os Logs, **Then** os dois eventos aparecem com o autor, o horário e o motivo.

### User Story 9 - Incluir uma atividade pontual (Priority: P2)

O cuidador ou o enfermeiro precisa registrar algo que não está no agendamento: um curativo extra, uma hidratação a mais, acompanhar ao médico. Ele inclui a atividade na Rotina para o residente, agora ou para mais tarde, e ela segue o mesmo fluxo de registro das outras.

**Independent Test:**

1. Incluir "Glicemia" para Maria, "agora": o registro abre direto. Concluir e conferir a linha "Pontual" como Concluído.
2. Incluir "Atividade livre: Acompanhar ao médico" para João às 16:00 e conferir a linha Pendente com a marca "Pontual".
3. Cancelar essa segunda atividade com motivo e conferir que ela fica Cancelada.

**Acceptance Scenarios:**

1. **Given** um cuidador na Rotina, **When** ele escolhe "Incluir atividade", o residente Maria, o cuidado "Glicemia" e "Agora", **Then** a tarefa nasce no horário atual, reservada para ele, com o formulário aberto.
2. **Given** "Atividade livre" com o título "Acompanhar ao médico", às 16:00 de hoje, **When** é salva, **Then** aparece na Rotina às 16:00, Pendente, com a marca "Pontual" e o autor da inclusão.
3. **Given** uma atividade pontual para amanhã às 09:00, **When** alguém consulta amanhã, **Then** ela aparece junto da previsão, sem poder iniciar antes do dia.
4. **Given** uma atividade pontual Pendente incluída pelo cuidador Ana, **When** Ana, um enfermeiro ou um gestor a cancela com motivo, **Then** ela fica Cancelada, com o motivo. Outro cuidador não consegue cancelar.
5. **Given** uma Atividade livre, **When** ela é concluída, **Then** guarda a observação, o autor e o horário, sem alertas.
6. **Given** um modelo indisponível no catálogo, **When** alguém tenta incluí-lo, **Then** o modelo não aparece na lista, e o servidor recusa a inclusão.

### Edge Cases

- **Sem associações**:
  - a Rotina mostra um estado vazio, com orientação para associar um cuidado no perfil do residente;
  - o atalho de associar só aparece para quem pode associar (gestor e enfermeiro).
- **Associação criada hoje para um horário que já passou**: a tarefa desse horário não é criada. A associação vale a partir do momento em que foi salva.
- **Virada do dia**: as tarefas do dia seguinte existem a partir da meia-noite no horário da casa (America/Sao_Paulo), mesmo sem ninguém conectado.
- **Horário de verão ou mudança de fuso**: segue o horário local da casa, como a 011.
- **Duas ocorrências no mesmo horário**: dois agendamentos da mesma associação no mesmo horário geram uma única tarefa (a 011 já avisa sobre a sobreposição).
- **Reserva expira com o popup aberto**: ao concluir, vale a regra da US3:
  - se ninguém iniciou a tarefa, o registro é aceito;
  - se outra pessoa iniciou, é recusado sem perder o que foi digitado.
- **Sem conexão ao concluir**:
  - a tela avisa e mantém o que foi digitado enquanto estiver aberta;
  - nada é marcado como concluído sem confirmação do servidor.
- **Repetição do envio**: o mesmo envio repetido (toque duplo, reenvio depois de falha de rede) não cria dois registros.
- **Modelo desativado ou excluído no catálogo**: tarefas já existentes continuam com a versão fixada na associação. A 011 já impede excluir um modelo em uso.
- **Módulo de cuidados desligado**: o item Rotina não aparece, e o cuidador volta a entrar em "Visão geral". Ao religar:
  - nascem só as tarefas de ontem e de hoje;
  - os dias anteriores sem geração ficam como "Rotina não gerada" (FR-040).

  Para uma parada planejada, o caminho é a pausa geral (US8), não desligar o módulo.
- **Pausa geral e associação**:
  - a associação pausada (011) e a Rotina pausada são independentes;
  - ao retomar a Rotina, só nascem as tarefas das associações que estão ativas.
- **Pausa geral iniciada com data de retorno já vencida, ou retorno no passado**: recusado, porque a data de retorno precisa ser posterior a hoje.
- **Atividade pontual e pausa geral**: a pausa não cancela atividades pontuais, porque cada uma foi incluída por uma pessoa. Durante a pausa, ainda é possível incluir uma atividade pontual.
- **Atividade pontual e residente arquivado**: as pontuais pendentes futuras dele ficam Canceladas, como as agendadas. Residente arquivado não recebe atividade nova.
- **Atividade pontual em data passada**: não é permitida. Para o que já foi feito hoje, a pessoa inclui "agora" ou um horário de hoje já passado.
- **Pausar a Rotina já pausada, ou retomar a que não está pausada**: nada muda e nenhum evento é gravado.
- **Campo oculto por perfil (006)**: a Rotina mostra o nome do residente, que é sempre visível. Outros dados do cadastro (quarto, por exemplo) só aparecem se forem visíveis para o perfil.
- **Muitas tarefas**: um dia com 30 residentes e 10 horários cada (300 tarefas) precisa continuar legível e rápido, com filtros e contadores.
- **Tela estreita**: a lista segue o wireframe V6/V9, com a linha completa e rolagem horizontal dentro da lista. Precisa funcionar a 320 px com texto a 200% (SC-002 da 009).

## Requirements

### Functional Requirements

**Menu e entrada**

- **FR-001**: O sistema DEVE mostrar o item de menu "Rotina" a todos os perfis quando o módulo de cuidados estiver ligado. O item DEVE estar também na barra inferior do celular, e DEVE sumir com o módulo desligado.
- **FR-002**: Depois do login, o cuidador DEVE cair na Rotina quando o módulo estiver ligado. Gestor e enfermeiro DEVEM continuar caindo em "Visão geral". Um retorno pedido (QR, `retorno`) continua tendo precedência.

**Tarefas**

- **FR-003**: O sistema DEVE gravar uma tarefa para cada ocorrência de horário de cada associação vigente e não pausada, por residente, data e horário local da casa.
- **FR-004**: As tarefas de hoje e dos dias passados DEVEM existir independentemente de alguém abrir o painel.
- **FR-005**: As tarefas DEVEM nascer só a partir do momento em que a associação foi salva, nunca para horários anteriores a esse momento.
- **FR-006**: Ocorrências duplicadas (mesma associação, data e horário) DEVEM resultar em uma única tarefa.
- **FR-007**: Cada tarefa DEVE guardar:
  - o residente, a associação, o cuidado e a versão do modelo que vale para ela;
  - a data e o horário agendados;
  - a situação.
- **FR-008**: A situação exibida DEVE ser uma destas:
  - Pendente;
  - Em atendimento;
  - Concluído;
  - Atrasado: Pendente há mais de 30 minutos depois do horário, calculado pelo relógio do servidor no horário da casa;
  - Não realizado;
  - Cancelado.

  Uma tarefa concluída com algum valor fora da faixa DEVE trazer a marca "Com alerta".

**Painel**

- **FR-009**: A Rotina DEVE listar as tarefas de uma data, de todos os residentes ativos, em ordem de horário. Cada linha DEVE mostrar:
  - o horário;
  - o residente;
  - o cuidado;
  - o período (conforme o wireframe);
  - a situação;
  - a ação possível.
- **FR-010**: A Rotina DEVE abrir em hoje e oferecer um seletor de data.
  - Dias passados mostram as tarefas reais.
  - Dias futuros mostram a previsão calculada das associações, só para leitura e sem Iniciar.
- **FR-011**: A Rotina DEVE oferecer filtro por residente e filtro por situação: Todos, Pendentes, Atrasados, Em atendimento, Concluídos, Com alerta, Não realizados e Cancelados. DEVE mostrar contadores de pendentes, atrasados, em atendimento e concluídos da data.
- **FR-012**: Sem tarefas na data ou no filtro, a Rotina DEVE mostrar um estado vazio com orientação. O atalho para associar um cuidado DEVE aparecer só para quem pode associar.

**Reserva**

- **FR-013**: Qualquer perfil DEVE poder iniciar uma tarefa Pendente ou Atrasado de hoje, ou de ontem dentro da janela da FR-021, a qualquer hora.
  - Iniciar reserva a tarefa em nome da pessoa.
  - A reserva DEVE ser atômica: entre pedidos simultâneos, exatamente um vence.
- **FR-014**: Enquanto a tarefa estiver reservada, os outros DEVEM ver quem a reservou e desde quando, sem poder preencher.
- **FR-015**: A reserva DEVE expirar após 15 minutos sem atividade de quem reservou.
  - Abrir o atendimento, renovar a reserva enquanto o popup está aberto ou salvar contam como atividade.
  - Uma reserva expirada deixa a tarefa livre.
- **FR-016**: Quem reservou DEVE poder liberar a reserva. Enfermeiro e gestor DEVEM poder liberar a reserva de qualquer pessoa, e a liberação manual DEVE ficar registrada.
- **FR-017**: O comportamento do popup DEVE seguir o wireframe V9:
  - clicar fora fecha, libera a reserva e mantém o rascunho no aparelho;
  - X ou Esc fecha e mantém a reserva.
- **FR-018**: A conclusão DEVE ser recusada quando a tarefa estiver reservada por outra pessoa. A recusa não pode apagar o que foi digitado.
  - Se a reserva de quem conclui expirou e ninguém iniciou a tarefa, a conclusão DEVE ser aceita.

**Registro**

- **FR-019**: O registro DEVE usar o formulário (campos, tipos, obrigatoriedade e faixas) da versão do modelo que vale para a tarefa. A conclusão DEVE ser recusada com campo obrigatório vazio ou valor inválido para o tipo.
- **FR-020**: Um valor numérico abaixo do mínimo ou acima do máximo da faixa DEVE gerar alerta.
  - O registro DEVE ser salvo assim mesmo.
  - O alerta DEVE aparecer ao lado do campo, no registro concluído e na linha da Rotina.
- **FR-021**: Uma tarefa DEVE poder ser registrada até o fim do dia seguinte ao do seu horário, no horário da casa.
  - Um registro feito depois da tolerância de atraso DEVE trazer a marca "registrado depois".
  - Depois da janela, a única ação DEVE ser Não realizado.
- **FR-022**: O registro DEVE guardar o autor, o horário real em que foi feito, o horário agendado, os valores e a versão do modelo.
- **FR-023**: O mesmo envio repetido não DEVE criar dois registros nem duas mudanças de situação.

**Não realizado**

- **FR-024**: Qualquer perfil DEVE poder marcar uma tarefa Pendente, Atrasado ou reservada por si como Não realizado.
  - O motivo vem da lista Recusou, Ausente/fora da casa, Hospitalizado, Dormindo ou Outro.
  - A observação é opcional, exceto em "Outro", que exige texto.
  - Não realizado não tem limite de data.
- **FR-025**: O autor, um enfermeiro ou um gestor DEVE poder desfazer um Não realizado.
  - A tarefa volta à situação que o horário determina.
  - O desfazer fica no histórico.

**Correção**

- **FR-026**: O autor do registro, um enfermeiro ou um gestor DEVE poder corrigir um registro concluído.
  - O sistema DEVE guardar os valores anteriores, quem corrigiu e quando.
  - Os alertas DEVEM ser recalculados.
  - Edições simultâneas DEVEM ser detectadas com o aviso padrão de que o registro mudou.

**Mudanças da associação**

- **FR-027**: Quando a associação mudar (pausa, retomada, encerramento, reabertura, mudança de agendamento, atualização de versão ou exclusão), as tarefas futuras ainda Pendentes DEVEM ser canceladas ou criadas conforme o novo estado.
  - "Futuras" são as de horário posterior ao momento da mudança.
  - Tarefas Em atendimento, Concluído, Atrasado e Não realizado NÃO DEVEM ser alteradas.
- **FR-028**: Ao arquivar um residente, as tarefas Pendentes futuras dele DEVEM ser canceladas. Ao reativá-lo, as tarefas DEVEM voltar a nascer a partir desse momento.
- **FR-029**: Uma tarefa Cancelada DEVE explicar no popup que o horário deixou de fazer parte do cronograma, sem ação de registro.

**Residente e Logs**

- **FR-030**: A aba Cuidados do residente (011) DEVE mostrar os últimos registros desse residente (concluídos e não realizados), do mais recente para o mais antigo, com o cuidado, o horário, o autor e os alertas, paginados.
- **FR-031**: Configurações › Logs DEVE mostrar os eventos da Rotina com o residente, o cuidado, o autor e o horário, e o filtro por residente DEVE incluí-los. Os eventos são:
  - início;
  - liberação manual;
  - conclusão;
  - não realizado;
  - desfazer não realizado;
  - correção.

**Pausa geral e dias sem geração**

- **FR-035**: Só o gestor DEVE poder pausar e retomar a Rotina de todos. O servidor DEVE recusar a ação para os outros perfis.
- **FR-036**: A pausa DEVE exigir um motivo (1 a 200 caracteres) e PODE ter uma data de retorno posterior a hoje.
  - Sem data, a pausa vale até a retomada manual.
  - Com data, a Rotina volta sozinha à 00:00 dessa data, no horário da casa.
- **FR-037**: Enquanto a pausa valer, nenhuma tarefa DEVE nascer para nenhum residente.
  - As tarefas Pendentes com horário posterior ao início da pausa DEVEM ficar Canceladas.
  - Em atendimento, Concluídas, Atrasadas e Não realizadas NÃO DEVEM mudar.
  - As associações dos residentes NÃO DEVEM mudar.
- **FR-038**: Na retomada (manual ou pela data), as tarefas de horário posterior ao momento da retomada DEVEM voltar a nascer, conforme as associações vigentes. Os horários do período pausado NÃO DEVEM virar Atrasados.
- **FR-039**: Durante a pausa, a Rotina DEVE mostrar a todos uma faixa com o início, o autor, o motivo e, se houver, a data de retorno. A previsão de dias dentro da pausa DEVE vir vazia, com a mesma faixa. Os eventos de pausa e retomada DEVEM aparecer em Logs com o autor e o motivo.
- **FR-040**: A recuperação de dias não gerados DEVE cobrir só ontem e hoje. Dias anteriores ainda sem geração DEVEM ficar marcados como "Rotina não gerada", sem tarefas, e a Rotina DEVE mostrar esse aviso ao consultar esses dias.

**Atividade pontual**

- **FR-041**: Qualquer perfil DEVE poder incluir na Rotina uma atividade pontual para um residente ativo. A inclusão DEVE escolher:
  - um cuidado disponível do catálogo, que fixa a versão atual do modelo, ou uma Atividade livre com título de 1 a 100 caracteres;
  - "agora", ou uma data de hoje até 60 dias à frente com um horário.
- **FR-042**: Uma atividade pontual "agora" DEVE nascer no minuto atual, já reservada para quem incluiu, e o registro DEVE abrir direto.
- **FR-043**: A atividade pontual DEVE seguir as mesmas regras das tarefas agendadas: situação, Atrasado, reserva, janela de registro, conclusão, Não realizado, correção e Logs. Ela DEVE trazer a marca "Pontual" e o autor da inclusão.
- **FR-044**: A Atividade livre DEVE ter só uma observação opcional (até 2000 caracteres) e nenhum alerta.
- **FR-045**: Quem incluiu, um enfermeiro ou um gestor DEVE poder cancelar uma atividade pontual Pendente (sem reserva ativa de outra pessoa), com motivo de 1 a 200 caracteres. A tarefa cancelada fica visível como Cancelada, com o motivo.
- **FR-046**: Atividades pontuais NÃO DEVEM ser afetadas por mudanças de associação nem pela pausa geral. O arquivamento do residente DEVE cancelar as pontuais pendentes futuras dele. Os eventos de inclusão e cancelamento DEVEM aparecer em Logs.

**Permissões, acessibilidade e telas**

- **FR-032**: Todas as ações DEVEM ser validadas no servidor por perfil, conforme as regras acima. A interface só esconde o que o perfil não pode fazer.
- **FR-033**: A Rotina e o registro DEVEM funcionar no PC (popup) e no celular (tela cheia).
  - DEVEM ser utilizáveis só por teclado, com foco preso no popup.
  - DEVEM funcionar a 320 px com texto a 200%.
  - Os alertas DEVEM ser anunciados por texto, não só por cor.
- **FR-034**: A estrutura das telas DEVE ser mostrada em protótipo HTML e aprovada pelo usuário antes da implementação. Qualquer diferença em relação ao wireframe V9 DEVE ser aprovada antes.

### Key Entities

- **Tarefa de cuidado**: uma ocorrência de um cuidado de um residente em uma data e um horário. Guarda:
  - a associação e a versão do modelo;
  - a situação (Pendente, Em atendimento, Concluído, Não realizado, Cancelado);
  - a reserva atual (pessoa, início, última atividade);
  - a referência ao registro.

  Atrasado é a situação exibida para uma tarefa Pendente fora da tolerância.
- **Registro de atendimento**: os valores preenchidos de uma tarefa. Guarda o autor, o horário real, a marca "registrado depois", os alertas calculados e a versão de controle para edição.
- **Correção**: o histórico de um registro, com os valores anteriores e novos, o autor e o horário.
- **Não realizado**: o motivo da lista, a observação, o autor e o horário, mais o desfazer, quando houver.
- **Evento da Rotina**: a linha de auditoria (início, liberação manual, conclusão, não realizado, desfazer, correção, pausa geral, retomada) que alimenta os Logs.
- **Atividade pontual**: uma tarefa sem associação. Guarda:
  - o residente, a data e o horário;
  - o cuidado e a versão do catálogo, ou o título da Atividade livre;
  - o autor da inclusão;
  - o motivo do cancelamento, quando houver.
- **Pausa da Rotina**: um período em que nenhuma tarefa nasce. Guarda o início, o autor, o motivo, a data de retorno opcional e a retomada manual (autor e horário), quando houver.
- **Dia gerado**: a marca de que as tarefas de um dia já existem, ou de que o dia ficou como "Rotina não gerada".

## Success Criteria

### Measurable Outcomes

- **SC-001**: Um cuidador conclui o registro de "Sinais vitais" (5 campos) em até 60 segundos, contados de abrir a Rotina no celular até ver a linha como Concluído.
- **SC-002**: Em 100% das tentativas simultâneas de iniciar a mesma tarefa, exatamente uma pessoa fica com a reserva.
- **SC-003**: 100% das ocorrências agendadas de um dia existem como tarefas sem que ninguém tenha aberto o painel, conferido para um dia inteiro sem acesso.
- **SC-004**: A Rotina com 300 tarefas no dia mostra a lista e os contadores em até 2 segundos na prévia.
- **SC-005**: Nenhum valor fora da faixa fica sem alerta, e nenhum valor dentro da faixa recebe alerta (casos de borda nos limites mínimo e máximo).
- **SC-006**: Depois de qualquer mudança de associação, nenhuma tarefa já concluída, em atendimento, atrasada ou não realizada muda de situação ou de valores.
- **SC-007**: Todas as telas da Rotina passam na checagem de acessibilidade do projeto a 320 px com texto a 200%, só por teclado.
- **SC-008**: Depois de uma pausa geral de qualquer duração, a Rotina não mostra nenhuma tarefa Atrasada de horários dentro do período pausado.
- **SC-009**: Uma atividade pontual "agora" fica pronta para preencher em até 3 toques a partir da Rotina (Incluir atividade → residente e cuidado → Agora).

## Assumptions

- "Atividade" para renovar a reserva (FR-015) é a pessoa estar com o atendimento aberto e interagindo. O plano define como isso chega ao servidor, mas a expiração de 15 minutos é a regra visível.
- O rascunho guardado ao clicar fora do popup fica só no aparelho, e se perde ao fechar o navegador. Não é um registro.
- A coluna "Período" do wireframe é confirmada no protótipo. A leitura inicial é a vigência ou o turno da associação.
- A "Visão geral" do cuidador continua acessível pelo menu. Muda só a tela de entrada.
- Os valores dos formulários de cuidado não são campos do cadastro do residente, então a visibilidade por perfil da 006 não se aplica a eles. Todos os perfis veem os registros.
- As faixas dos 10 modelos prontos ainda precisam ser validadas pela enfermagem (pendência da 010). Os alertas usam o que estiver no modelo.
- Só dados fictícios até a produção estar pronta para dados reais (ADR-007/ADR-010).

## Dependencies

- **010** (catálogo): campos, tipos, obrigatoriedade, faixas e versões dos modelos.
- **011** (associação e agendamento):
  - associações, agendamentos, pausa e versão fixada;
  - regra única de ocorrências (`schedule.py`/`schedule.ts`);
  - aba Cuidados do residente.
- **009** (moldura e Logs):
  - item de menu e barra inferior: contratos 009 sobre a ordem do menu, sobre `modules` na sessão e sobre o primeiro `main`;
  - fonte nova nos Logs.
- **006** (residentes): arquivamento e visibilidade de campos.
- **004** (acesso): perfis e tela de entrada depois do login.
- A produção não tem as migrações 0002, 0003 e 0004. Esta feature deve acrescentar mais uma.

## References

- Jornada do usuário: `.docs/brainstorm/jornada-rotinas.md`.
- Wireframe V9: `.docs/design-system/wireframes/wireframes-casa-belotti-v9.html`:
  - rotas `#care` e popup V5/V6;
  - lista em linha com rolagem horizontal;
  - reserva e alertas.
- Ideia de origem: `.planning/backlog.md` › Ideias Futuras › "Rotina (painel por horário)", decisão de tarefas gravadas (2026-12-09).
- Features relacionadas: `.sdd/specs/010-catalogo-cuidados/`, `.sdd/specs/011-associacao-cuidados/`.
