# Feature Specification: Observação por horário na Rotina

**Feature Branch:** `013-observacao-por-horario`  
**Created:** 2026-12-10  
**Status:** Especificada

## Context

Na 011, cada associação de cuidado pode ter **observações** (até 500 caracteres). Desde 2026-12-10 (ajuste da 012), elas aparecem na Rotina:

- no popup do atendimento, no quadro "Observações do cuidado";
- na linha, como a marca "Observações".

Essa observação vale para **todos** os horários da associação. Às vezes a equipe precisa de uma orientação que só vale num horário específico, por exemplo "hoje aferir deitado: pressão baixa de manhã". Mudar a associação para isso mudaria todos os outros horários.

Esta feature permite ao gestor ou ao enfermeiro criar ou editar, direto no popup da Rotina, uma **observação só deste horário**. Ela vale para um residente, um cuidado, um dia e um horário, e substitui a observação da associação só ali.

O desenho foi aprovado pelo usuário em 2026-12-10 no protótipo `.docs/prototipos/rotina-compacta/` (capturas 05 a 09).

Regra do usuário, também de 2026-12-10: todo dado novo deve ser pensado para reuso em relatórios, acompanhamento e IA (`.planning/memory/dados-reuso.md`).

## Scope

### Included

- No popup do atendimento da Rotina, para **gestor e enfermeiro**:
  - **Editar** a observação que aparece (da associação ou já deste horário);
  - **Adicionar observação para este horário** quando não há nenhuma.
- A observação deste horário substitui a da associação **só naquele atendimento**. Os outros horários continuam com a da associação.
- Salvar o texto vazio apaga a observação deste horário. Volta a valer a da associação, se houver.
- O quadro identifica a observação deste horário com:
  - o título "Observação deste horário";
  - a linha "Só neste horário · <autor> às <hora>";
  - "· substitui a observação do cuidado", quando a associação tem uma.
- A marca "Observações" da linha da Rotina aparece também quando só existe a observação deste horário.
- Atividades pontuais (012, US9) também podem ter observação deste horário. Para elas é a única observação.
- Cada criação, mudança ou remoção fica guardada com o texto anterior, o novo, o autor e o horário, e aparece em Configurações › Logs.
- O cuidador vê a observação deste horário, mas não a edita.

### Out of Scope

- Observação para dias futuros (a previsão continua só para leitura).
- Editar depois de concluído, não realizado ou cancelado.
- Mudar a observação da associação (continua no perfil do residente, 011).
- Histórico das versões da observação dentro do popup. O histórico fica nos Logs.
- Aviso ativo (notificação) de que a observação mudou.
- Observação por horário em lote (vários horários ou residentes de uma vez).

## Clarifications

### Sessão 2026-12-10

- Q: Como a observação deste horário convive com a da associação? → A: Substitui a da associação só nesse horário. Apagar o texto volta à da associação.
- Q: Em que situações pode ser editada? → A: Antes de concluir: Pendente, Atrasado e Em atendimento, inclusive com a reserva de outra pessoa. Depois de concluído, não realizado ou cancelado, fica só para leitura.
- Q: Quem edita? → A: Gestor e enfermeiro. O cuidador só lê.
- Q: Vale para dias futuros? → A: Não. Só para os atendimentos de hoje e de ontem (dentro da janela de registro da 012). A previsão continua só para leitura.
- Q: E nas atividades pontuais? → A: Sim, com a mesma regra. Como a pontual não tem associação, essa observação é a única que aparece.
- Q: Onde fica o desenho? → A: No protótipo aprovado `.docs/prototipos/rotina-compacta/` (capturas 05 a 09).

## User Scenarios & Testing

### User Story 1 - Ajustar a orientação de um horário específico (Priority: P1)

A enfermeira sabe que, hoje às 20:00, a pressão de Rui deve ser aferida deitado. Ela abre o atendimento na Rotina, edita a observação e salva. Quem atender às 20:00 vê a orientação nova. Os outros horários de Rui continuam com a observação de sempre.

**Independent Test:** Com uma associação de "Sinais vitais" às 08:30 e às 20:00 com a observação "Aferir sentado", a enfermeira edita a das 20:00 para "Aferir deitado" e confere:

- o popup das 20:00 mostra "Observação deste horário: Aferir deitado";
- o das 08:30 continua com "Aferir sentado".

**Acceptance Scenarios:**

1. **Given** um atendimento Pendente com a observação da associação, **When** o enfermeiro toca em Editar, muda o texto e salva, **Then** o popup mostra "Observação deste horário" com o texto novo, o autor e a hora, e "substitui a observação do cuidado".
2. **Given** a observação deste horário salva às 20:00, **When** alguém abre o atendimento das 08:30 do mesmo residente e cuidado, **Then** vê a observação da associação, sem mudança.
3. **Given** um atendimento sem nenhuma observação, **When** o gestor toca em "Adicionar observação para este horário" e salva um texto, **Then** o quadro aparece com esse texto, e a linha da Rotina ganha a marca "Observações".
4. **Given** uma observação deste horário, **When** o enfermeiro apaga todo o texto e salva, **Then** volta a aparecer a observação da associação. Se a associação não tiver observação, o quadro some.
5. **Given** um cuidador, **When** ele abre um atendimento com a observação deste horário, **Then** lê o texto, o autor e a hora, sem o botão Editar. O servidor recusa a mudança se ele tentar.

### User Story 2 - Só antes de concluir, e com rastro (Priority: P1)

A observação deste horário orienta o atendimento. Depois que ele acontece, ela passa a fazer parte do registro e não muda mais. Toda mudança fica guardada.

**Independent Test:**

1. Editar a observação de um atendimento Em atendimento por outra pessoa.
2. Concluir o atendimento.
3. Conferir que o Editar some e que os Logs mostram a mudança com o texto anterior e o novo.

**Acceptance Scenarios:**

1. **Given** um atendimento Em atendimento com a reserva de outra pessoa, **When** o enfermeiro edita a observação, **Then** a mudança é aceita e a reserva continua de quem a tinha.
2. **Given** um atendimento Concluído, Não realizado ou Cancelado, **When** alguém o abre, **Then** a observação (deste horário ou da associação) aparece só para leitura. O servidor recusa a mudança.
3. **Given** um atendimento de anteontem ou um horário da previsão, **When** o gestor tenta editar a observação, **Then** não há o botão, e o servidor recusa.
4. **Given** uma criação, mudança ou remoção, **When** o gestor abre Configurações › Logs, **Then** vê o evento com:
   - o residente, o cuidado e o horário do atendimento;
   - o autor e o momento;
   - o texto anterior e o novo.
5. **Given** que duas pessoas editam a observação do mesmo atendimento ao mesmo tempo, **When** a segunda salva, **Then** recebe o aviso padrão de que o registro mudou, sem perder o que digitou.

### User Story 3 - Observação na atividade pontual (Priority: P2)

A enfermeira inclui uma atividade pontual para mais tarde e quer deixar uma orientação para quem for fazer.

**Independent Test:** Incluir "Atividade livre: Acompanhar ao médico" às 16:00, adicionar a observação "Levar os exames de sangue" e conferir o quadro no popup e a marca na linha.

**Acceptance Scenarios:**

1. **Given** uma atividade pontual Pendente, **When** o enfermeiro adiciona uma observação para este horário, **Then** ela aparece no popup e na linha, sem a menção a "substitui a observação do cuidado".
2. **Given** uma atividade pontual Cancelada, **When** alguém a abre, **Then** não pode editar a observação.

### Edge Cases

- **A observação da associação muda depois.** A observação deste horário continua valendo no seu atendimento. Os outros horários passam a mostrar o texto novo da associação.
- **O horário do agendamento muda (011).** O atendimento cancelado leva a sua observação, que continua visível nele. O atendimento novo começa só com a observação da associação.
- **A associação é pausada e retomada no mesmo dia.** O atendimento reaproveitado volta com a observação deste horário que já tinha, como volta com o resto (D-003 da 012).
- **Texto igual ao da associação.** Salvar o mesmo texto da associação não cria uma observação deste horário: nada é gravado e nada muda.
- **Só espaços.** Vale como texto vazio.
- **Salvar o mesmo texto duas vezes, ou repetir o envio.** Não grava de novo nem cria um segundo evento.
- **Atividade pontual de amanhã.** Também é previsão para esta feature: não pode ser editada antes do dia (regra "só hoje e ontem").
- **A reserva expira enquanto o enfermeiro edita.** A observação não depende de reserva, então a mudança vale se o atendimento ainda não foi concluído.
- **Visibilidade por perfil (006).** A observação é do atendimento, não um campo do cadastro do residente. Todos os perfis a veem, como os registros da 012.
- **Tela estreita.** O quadro e o editor funcionam a 320 px com texto a 200% e só por teclado, com foco no campo ao abrir o editor e de volta ao botão ao salvar ou cancelar.

## Requirements

### Functional Requirements

- **FR-001**: Gestor e enfermeiro DEVEM poder criar, mudar ou remover a observação deste horário de um atendimento Pendente, Atrasado ou Em atendimento, inclusive com a reserva de outra pessoa, de hoje ou de ontem dentro da janela de registro da 012.
- **FR-002**: O servidor DEVE recusar a mudança:
  - para o cuidador;
  - para um atendimento Concluído, Não realizado ou Cancelado;
  - fora de hoje e de ontem;
  - para um horário da previsão.
- **FR-003**: A observação deste horário DEVE ter de 1 a 500 caracteres, sem espaços nas pontas. Texto vazio ou só com espaços remove a observação deste horário. Um texto igual ao da associação vigente também remove (nada fica guardado como substituição).
- **FR-004**: Onde a Rotina mostra observações, a observação que vale para o atendimento DEVE ser a deste horário, quando existe, e a da associação, quando não existe. Isso vale para:
  - o quadro do popup;
  - a marca "Observações" da linha.
- **FR-005**: O quadro DEVE identificar a observação deste horário com o título "Observação deste horário", o autor e a hora da última mudança. Quando a associação também tem observação, DEVE dizer que a substitui.
- **FR-006**: Toda criação, mudança ou remoção DEVE ficar guardada para sempre com:
  - o atendimento;
  - o texto anterior e o novo;
  - o autor e o momento.

  O que já foi guardado nunca é alterado nem apagado.
- **FR-007**: Configurações › Logs DEVE mostrar esses eventos com o residente, o cuidado, a data e o horário do atendimento, o autor e o texto anterior e o novo. O filtro por residente DEVE incluí-los.
- **FR-008**: Mudanças simultâneas na observação do mesmo atendimento DEVEM ser detectadas com o aviso padrão de que o registro mudou. O que foi digitado não pode se perder.
- **FR-009**: O mesmo envio repetido não DEVE gravar duas vezes nem criar dois eventos.
- **FR-010**: A observação deste horário DEVE continuar ligada ao seu atendimento quando a associação muda. Um atendimento novo, criado por mudança de agendamento, NÃO herda a observação de outro horário.
- **FR-011**: Editar a observação NÃO DEVE mudar a reserva, a situação nem os valores do atendimento.
- **FR-012**: Os registros guardados DEVEM permitir, no futuro, saber qual orientação estava valendo quando o atendimento foi feito: o texto e se era deste horário ou da associação (regra de reuso de dados).
- **FR-013**: O quadro e o editor DEVEM seguir o protótipo aprovado:
  - no PC, dentro do popup;
  - no celular, em tela cheia.

  DEVEM ser utilizáveis só por teclado, a 320 px com texto a 200%, com o texto de ajuda dizendo para qual dia e horário a observação vale.

### Key Entities

- **Observação deste horário**: o texto que vale só para um atendimento da Rotina. Guarda o atendimento, o texto, o autor e o momento da última mudança.
- **Mudança da observação**: o rastro de cada criação, mudança ou remoção, só de anexar. Guarda o atendimento, o texto anterior, o novo, o autor e o momento. É a base dos Logs e dos relatórios futuros.

## Success Criteria

### Measurable Outcomes

- **SC-001**: O enfermeiro troca a observação de um horário em até 30 segundos, contados de abrir a Rotina até ver o texto salvo no popup.
- **SC-002**: Em 100% dos casos, os outros horários do mesmo residente e cuidado continuam mostrando a observação da associação.
- **SC-003**: Nenhum atendimento concluído, não realizado ou cancelado tem a observação alterada depois do fim. Conferido no servidor, para todos os perfis.
- **SC-004**: Toda mudança aparece em Logs com o texto anterior e o novo. Em nenhum caso a mudança fica sem rastro.
- **SC-005**: Todas as telas novas passam na checagem de acessibilidade do projeto a 320 px com texto a 200%, só por teclado.

## Assumptions

- O limite de 500 caracteres é o mesmo da observação da associação (011). A 011 junta as quebras de linha num texto só, e a observação deste horário segue a mesma regra.
- "Ontem dentro da janela" é a mesma janela de registro da 012: até o fim do dia seguinte ao do horário.
- O rastro fica junto dos outros eventos da Rotina e aparece nos Logs da 009, como os da 012.
- O uso desses textos por IA ou em relatórios fica para depois. Depende da ADR de dados de saúde registrada em Ideias Futuras.
- Só dados fictícios até a produção estar pronta para dados reais (ADR-007/ADR-010).

## Dependencies

- **012** (Rotina): atendimentos gravados, popup, janela de registro, quadro "Observações do cuidado" e marca na linha (ajuste de 2026-12-10).
- **011** (associação): observação da associação (`notes`).
- **009** (Logs): fonte de eventos da Rotina.
- **004** (acesso): perfis.
- Precisa de uma migração nova. A produção ainda não tem a `0002` a `0005`, e a prévia precisa recebê-la (com autorização) antes do próximo push para `main`.

## References

- Protótipo aprovado: `.docs/prototipos/rotina-compacta/` (capturas 05 a 09; `index.html`, perfis enfermeiro e cuidador).
- `.sdd/specs/012-rotina-cuidados/` (spec, plano e `contracts/routine-api.md`, campo `notes`).
- Regra de reuso de dados: `.planning/memory/dados-reuso.md`.
