# Feature Specification: Medicação: medicamentos do residente e dose na Rotina

**Feature Branch:** `017-medicacao-residente`  
**Created:** 2026-12-12  
**Status:** Convergida

## Context

O termo de escopo (v1.1, §3) e o contrato v2.2 (§3/§5) incluem uma **checagem simples de medicamentos**. Ela tem quatro partes:

- o responsável autorizado cadastra medicamentos, dose ou quantidade informada e horários;
- a equipe vê as administrações previstas e marca administrado ou não administrado, com observação;
- o sistema grava quem marcou e quando;
- a casa consulta por período e corrige com histórico.

O mesmo termo **exclui** prescrição eletrônica, receitas, cálculo de insulina, protocolos clínicos, alertas automáticos, estoque e integração com farmácias. Hoje a Casa Belotti controla a medicação em planilha e WhatsApp, e o cuidador também administra.

O cliente pediu uma **aba "Medicamentos" na tela do residente** com a foto da prescrição, os medicamentos e os horários. A entrevista de 2026-12-12 decidiu o restante:

- a dose com agendamento ativo entra na **Rotina** do plantão (012), na mesma lista dos cuidados;
- a receita é um documento opcional que agrupa vários medicamentos;
- uma mudança de dose encerra o medicamento e cria outro, ligado ao anterior;
- o registro da dose é "Administrou? Sim / Não" com observação;
- uma configuração da casa define quais vias o cuidador pode registrar.

A pesquisa de mercado, a regulação e as decisões estão em `.docs/brainstorm/medicacao-pesquisa-2026-12-12.md` (a seção 0 lista as decisões). O desenho foi aprovado no protótipo `.docs/prototipos/medicacao/` (prints 01 a 16).

Esta é a primeira feature especificada sob a [ADR-012](../../adr/ADR-012-implantacao-isolada-por-instituicao.md) e a constitution 1.3.0. Os dados pertencem à implantação da casa, sem identificador de instituição nas tabelas. Nome, marca e fuso vêm da configuração institucional. Também vale a regra de reuso de dados (`.planning/memory/dados-reuso.md`): registros estruturados, com autor e instante, append-only e prontos para relatórios e IA.

O sistema **registra o que a casa informa**: não calcula, recomenda, confere nem alerta sobre doses.

## Scope

### Included

- **Aba "Medicamentos" no perfil do residente**, ao lado de Cadastro | Cuidados, visível aos três perfis:
  - linha "Hoje" (doses registradas de N e quantas em atraso);
  - os grupos "Com horário", "Se necessário", "Receitas" e "Encerrados e substituídos";
  - o atalho para a grade do mês.
- **Receitas (opcionais):** foto ou PDF, médico (obrigatório), CRM, data de emissão, "válida até" e observação. Uma receita agrupa vários medicamentos. Um medicamento pode existir sem receita e ser ligado a uma depois.
  - A etiqueta "Válida até", "Vence em N dias" (até 7) ou "Vencida" é calculada ao exibir a tela.
  - A etiqueta "Sem receita anexada" aparece para gestor e enfermeiro.
- **Cadastro de medicamento** por gestor e enfermeiro. Campos:
  - nome, concentração, forma (lista), via (lista) e dose (texto, por exemplo "1 comprimido", "½ comprimido", "10 UI");
  - receita (opcional), início, término (opcional) e orientações (até 500 caracteres);
  - o tipo: **Horários fixos** (todos os dias ou dias da semana, um ou mais horários, mais a chave "Agendamento na Rotina", ligada por padrão) ou **Se necessário** ("quando usar", obrigatório, e "intervalo e limite" em texto).
- **Editar** um medicamento: todos os campos podem mudar no lugar. Cada mudança fica no histórico do medicamento (antes e depois, autor, instante).
- **Trocar dose:** encerra o medicamento atual na véspera da data "a partir de" e cria um novo com os dados herdados (nova concentração e nova dose, horários ajustáveis, motivo opcional). Os dois ficam ligados nos dois sentidos ("Substitui" e "Substituído em … por").
- **Encerrar medicamento:** data escolhida, hoje por padrão, e motivo opcional. Registros já feitos são preservados.
- **Ativar e desativar o agendamento na Rotina** de um medicamento com horários. Com o agendamento desativado, os horários ficam só para consulta (etiqueta "Fora da Rotina"): não geram doses, não contam no "Hoje" e não entram na grade.
- **Doses na Rotina:** cada horário de um medicamento ativo, com agendamento ativo e dentro do período vira uma dose na Rotina do dia, na mesma lista dos cuidados.
  - A dose tem a etiqueta "Medicamento", os ícones de forma e as mesmas regras da 012: atrasada após 30 min, reservada para quem abre, janela de registro até o fim do dia seguinte e previsão de dias futuros só para leitura.
  - O registro é "Administrou? Sim / Não" com observação, que é **obrigatória quando "Não"**.
  - Antes de registrar, a tela mostra a foto e o nome do residente, o medicamento, a dose, a via, a forma e as orientações.
- **Restrição por via:** a configuração institucional diz quais vias o cuidador pode registrar (padrão: oral e tópica). As outras vias são registradas só por enfermeiro e gestor. O cuidador vê essas doses com "Só enfermagem ou gestor registram esta dose" e a etiqueta "Enfermagem".
- **"Se necessário":** não aparece na Rotina. Pela aba, quem pode pela via registra a dose com horário (padrão: agora) e motivo ou observação (obrigatório). A aba mostra a última dose (hora, autor, há quanto tempo) e as doses do dia. O intervalo é só informativo.
- **Correção** de um registro de dose, inclusive de "se necessário", com as regras da Rotina: quem registrou, ou gestor e enfermeiro, até o fim do dia seguinte. A correção guarda o registro anterior.
- **Grade do mês por residente:** cada linha é um medicamento num horário, e cada coluna um dia do mês.
  - Marcas: administrado ✓, não administrado ✗, atrasado !, pendente · e fora do período (hachurado).
  - O "se necessário" aparece como o número de doses no dia.
  - É possível escolher o mês.
  - Tocar numa célula mostra quem registrou, quando e a observação, com "Corrigir" quando permitido.
  - No celular a grade rola até o dia de hoje.
- **Histórico do medicamento:** cadastro, edições, troca, agendamento ligado e desligado, encerramento, registros e correções.
- **Logs (009):** os eventos de medicamentos, receitas, registros e correções aparecem em Configurações › Logs, com filtro por residente.
- **Painel "Rotinas" da Visão geral (014):** os números e o link "em atraso" passam a incluir as doses.
- **Filtro "Tipo: Cuidados | Medicamentos"** na Rotina. O resto da Rotina continua igual ao da 012.
- **Medicações em uso na admissão:** a própria aba é a lista. Na admissão, a enfermagem cadastra os medicamentos ali, com o agendamento desativado se a equipe ainda não vai dar. Não há outra lista.
- **Residente arquivado:** os medicamentos deixam de gerar doses. As doses pendentes a partir do próximo horário saem da Rotina como canceladas.

### Out of Scope

- **Excluídos pelo contrato:**
  - prescrição eletrônica ou emissão de receita;
  - cálculo de dose (incluindo insulina por glicemia);
  - protocolos clínicos;
  - **alertas e notificações** de qualquer tipo: intervalo do "se necessário", receita vencendo, interação, alergia, duplicidade, dose máxima;
  - estoque e reposição;
  - integração com farmácias, equipamentos e outros sistemas.
- Catálogo oficial de medicamentos (CMED/Anvisa) e leitura de código de barras. O nome é texto livre em campos separados, para ligar a um catálogo no futuro.
- Motivos padronizados de não administração, quantidade efetivamente dada e sinal vital junto da dose. A observação livre cobre isso nesta fase.
- Reavaliação de eficácia do "se necessário".
- Livro de controlados (contagem, testemunha, descarte) e dupla checagem.
- Tela para configurar as vias: a configuração é institucional e é mudada a pedido.
- Visão geral da casa no menu "Medicação" (receitas vencendo, atrasos de todos os residentes). O item continua desabilitado.
- PDF individual e seção de checagens no PDF: ficam na entrega 4 do backlog.
- Sincronização com o resumo de medicação da ficha de cuidados (contrato §2; R-001 da 010).
- Funcionamento sem internet.
- Lote (o mesmo medicamento para vários residentes de uma vez).
- Portal da família e envio de dados para fora da implantação (ADR-012 §4).

## Clarifications

### Sessão 2026-12-12

- Q: O cliente pediu o quê? → A: Uma aba "Medicamentos" na tela do residente com foto da prescrição, medicamento e horários.
- Q: Onde o cuidador marca a dose? → A: Na Rotina, quando o medicamento tem horários com agendamento ativo. Sem agendamento, fica só no cadastro do residente.
- Q: Como a foto da prescrição se relaciona com os medicamentos? → A: A receita é um documento com vários medicamentos ligados. É opcional: dá para cadastrar com ou sem receita e ligar depois.
- Q: Quem cadastra e altera? → A: Gestor e enfermeiro. O cuidador vê e registra.
- Q: Mudança de dose? → A: Encerra o antigo ("Substituído em DD/MM") e cria um novo ligado a ele.
- Q: O que se registra na dose? → A: "Administrou? Sim / Não" e campo livre. A observação é obrigatória no "Não", ponto assumido no protótipo e aceito.
- Q: Restrição por via? → A: Configurável por casa. Padrão: o cuidador registra oral e tópica, e as demais vias ficam com enfermagem e gestor.
- Q: Extras? → A: "Se necessário" na forma simples; campo "válida até" com etiqueta na tela, sem aviso. Estoque e catálogo com código de barras ficam fora. Cada registro guarda a dose informada, para um estoque futuro.
- Q: Horários sem aparecer na Rotina? → A: Sim. A chave "Agendamento na Rotina" pode ficar desativada e os horários ficam só para consulta.
- Q: Ao editar um medicamento, o que muda no lugar? → A: Tudo pode mudar, com histórico. "Trocar dose" continua como o caminho recomendado para mudança de dose, porque deixa a ligação explícita.
- Q: "Encerrar" vale a partir de quando? → A: Na data escolhida, hoje por padrão. Com hoje, as doses pendentes a partir do próximo horário saem da Rotina.
- Q: Onde se configuram as vias do cuidador? → A: Na configuração institucional da implantação, sem tela (ADR-012).
- Q: O painel "Rotinas" da Visão geral conta as doses? → A: Sim, junto com os cuidados.
- Q: Correção? → A: Igual à Rotina: quem registrou, ou gestor e enfermeiro, até o fim do dia seguinte, guardando o anterior.
- Q: Atraso e reserva? → A: As mesmas regras da Rotina: 30 min e reserva ao abrir.
- Q: Medicações em uso na admissão? → A: A própria aba é a lista. A ideia sai das Ideias Futuras.
- Q: O cuidador vê as fotos das receitas? → A: Sim, vê tudo da aba.
- Q: Desativar o agendamento no meio do dia? → A: Vale a partir do próximo horário. As doses de hoje que estão pendentes ou atrasadas saem da Rotina como canceladas, como na pausa de cuidado da 012. Ao reativar, as doses voltam a partir do próximo horário, sem recriar as que já passaram.

## User Scenarios & Testing

### User Story 1 - Cadastrar os medicamentos e as receitas do residente (Priority: P1)

A enfermeira abre o residente, vai à aba "Medicamentos", adiciona a foto da receita e cadastra os medicamentos com dose e horários. A equipe passa a consultar a lista ali, e não mais na planilha.

**Independent Test:** Com só esta história, gestor ou enfermeiro cadastra, edita, troca a dose e encerra medicamentos, com e sem receita. Os três perfis veem a lista com o histórico.

**Acceptance Scenarios:**

1. **Given** um residente sem medicamentos, **When** a enfermeira cadastra "Losartana potássica 50 mg, comprimido, oral, 1 comprimido, todos os dias às 08:00 e 20:00, sem receita", **Then** o item aparece em "Com horário" com o resumo "1 comprimido · oral · diário às 08:00 e 20:00" e a etiqueta "Sem receita anexada" (gestor e enfermeiro).
2. **Given** uma receita adicionada com foto, médico e data, **When** a enfermeira liga a ela três medicamentos, **Then** a receita mostra "3 medicamentos em uso" e cada medicamento aponta para a receita.
3. **Given** uma receita "válida até" daqui a 3 dias, **When** a aba é aberta, **Then** a receita mostra "Vence em 3 dias", e nenhum aviso é enviado.
4. **Given** a Losartana 50 mg ativa, **When** a enfermeira usa "Trocar dose" para 100 mg a partir de amanhã, **Then**:
   - a de 50 mg passa a "Substituído" com término hoje;
   - a de 100 mg começa amanhã;
   - cada uma aponta para a outra.
5. **Given** um medicamento ativo, **When** a enfermeira o edita e muda as orientações e um horário, **Then** a mudança vale a partir do próximo horário e o histórico mostra antes e depois, autor e instante.
6. **Given** um medicamento ativo, **When** a enfermeira o encerra hoje com o motivo "suspenso pelo médico", **Then** ele vai para "Encerrados e substituídos" e os registros anteriores continuam visíveis.
7. **Given** o perfil cuidador, **When** abre a aba, **Then** vê medicamentos, receitas (com as fotos), orientações e histórico, mas não tem os botões de cadastrar, editar, trocar ou encerrar.

### User Story 2 - Registrar a dose na Rotina (Priority: P1)

No plantão, a cuidadora vê as doses do dia na Rotina, junto dos cuidados. Toca na dose, confere residente e medicamento e marca "Administrou: Sim" ou "Não", com observação.

**Independent Test:** Com as histórias 1 e 2, um medicamento com horários gera doses na Rotina. Elas atrasam após 30 min, são registradas por quem a via permite, entram no "Hoje" da aba e são corrigidas com histórico.

**Acceptance Scenarios:**

1. **Given** a Losartana às 08:00 com agendamento ativo, **When** a cuidadora abre a Rotina às 07:50, **Then** vê a dose "Losartana potássica 100 mg · Maria Aparecida · 1 comprimido · oral" com a etiqueta "Medicamento".
2. **Given** a dose das 08:00 sem registro, **When** são 08:31, **Then** ela aparece como "Atrasado" na Rotina, no "Hoje" da aba e no painel da Visão geral.
3. **Given** a cuidadora abre a dose, **When** marca "Sim" e salva, **Then** a dose fica "Concluído", com autor e instante, e a aba passa a "X de N doses registradas".
4. **Given** a cuidadora marca "Não", **When** tenta salvar sem observação, **Then** o sistema pede a observação. Com "Recusou, disse que estava enjoada", o registro é salvo como "Não feito" e a observação aparece na linha.
5. **Given** uma dose subcutânea e o padrão de vias, **When** a cuidadora abre a dose, **Then** vê "Só enfermagem ou gestor registram esta dose" e não consegue registrar. A enfermeira consegue.
6. **Given** uma dose registrada por engano como "Sim", **When** quem registrou a corrige para "Não" no dia seguinte, **Then** o registro passa a "Não feito", o anterior fica no histórico e a correção aparece em Logs. No dia depois desse, só gestor ou enfermeiro poderiam corrigir, e só dentro da janela.
7. **Given** duas pessoas, **When** uma abre a dose, **Then** a outra vê a reserva como na Rotina (012).

### User Story 3 - Medicamento "se necessário" (Priority: P2)

A dipirona é dada só se houver febre. A cuidadora registra a dose pela aba, e todos veem quando foi a última.

**Independent Test:** Um medicamento "se necessário" não aparece na Rotina. Registrar uma dose pela aba grava hora, autor e motivo, e mostra a última dose e o total do dia.

**Acceptance Scenarios:**

1. **Given** "Dipirona 500 mg, se necessário, quando: febre acima de 37,8 °C, intervalo: de 6 em 6 horas", **When** a Rotina é aberta, **Then** a dipirona não aparece.
2. **Given** a aba, **When** a cuidadora toca "Registrar dose", informa 09:00 e "temperatura 38,1 °C" e salva, **Then** a aba mostra "Última dose: hoje às 09:00 por Ana Souza" e "Doses de hoje: 1".
3. **Given** uma dose às 06:10, **When** outra é registrada às 09:00, **Then** o sistema aceita sem bloquear nem avisar. O intervalo é só informativo.
4. **Given** o registro sem motivo, **When** se tenta salvar, **Then** o sistema pede o motivo.

### User Story 4 - Horários sem agendamento na Rotina (Priority: P2)

O cálcio do almoço é dado pela família por enquanto. A enfermeira cadastra os horários para referência, sem colocar a dose na Rotina.

**Independent Test:** Com o agendamento desativado, o medicamento mostra os horários na aba e não gera dose na Rotina, no "Hoje", na grade nem no painel. Ao ativar, as doses passam a aparecer a partir do próximo horário.

**Acceptance Scenarios:**

1. **Given** um medicamento às 12:00 com "Agendamento na Rotina" desligado, **When** a Rotina é aberta, **Then** não há dose às 12:00 e a aba mostra a etiqueta "Fora da Rotina".
2. **Given** o agendamento desativado, **When** a enfermeira o ativa às 10:00, **Then** a dose das 12:00 de hoje aparece na Rotina. O histórico registra quem ativou e quando.
3. **Given** o agendamento ativo e uma dose das 14:00 pendente, **When** a enfermeira o desativa às 11:00, **Then** a dose das 14:00 sai da Rotina como cancelada e as doses já registradas continuam.

### User Story 5 - Consultar por período: grade do mês (Priority: P2)

A enfermeira confere o mês de um residente numa grade parecida com a folha de papel.

**Independent Test:** A grade de um mês mostra cada medicamento × horário × dia com as marcas certas. Tocar numa célula mostra os detalhes e permite corrigir.

**Acceptance Scenarios:**

1. **Given** dezembro com doses registradas, **When** a grade é aberta, **Then** cada linha é "medicamento · horário" e cada célula mostra ✓, ✗, ! ou ·, conforme o registro. Dias fora do período ficam hachurados.
2. **Given** a Losartana 50 mg substituída no dia 5 pela de 100 mg, **When** a grade é aberta, **Then** as duas aparecem, cada uma no seu período.
3. **Given** um "se necessário" com duas doses no dia 8, **When** a grade é aberta, **Then** a célula do dia 8 mostra "2".
4. **Given** uma célula ✗, **When** a enfermeira toca nela, **Then** vê autor, instante e observação, e "Corrigir" se estiver na janela.
5. **Given** novembro, **When** o mês é trocado, **Then** a grade mostra novembro com os medicamentos do período.

### User Story 6 - Doses no painel e filtro da Rotina (Priority: P3)

O gestor vê na Visão geral os atrasos, incluindo as doses, e na Rotina pode filtrar só os medicamentos.

**Independent Test:** O painel "Rotinas" conta doses e cuidados juntos. O filtro "Tipo" da Rotina mostra só medicamentos ou só cuidados.

**Acceptance Scenarios:**

1. **Given** um cuidado atrasado e uma dose atrasada, **When** a Visão geral é aberta, **Then** "Em atraso" mostra 2 e o link leva à Rotina com os atrasados.
2. **Given** a Rotina, **When** o filtro "Tipo: Medicamentos" é escolhido, **Then** só as doses aparecem e o resumo reflete o filtro.

### Edge Cases

- **Medicamento com início no futuro:** etiqueta "Começa em DD/MM". Gera doses só a partir do início, e a previsão de amanhã mostra as doses.
- **Término anterior ao início, horário repetido, nenhum horário** em "Horários fixos" ou nenhum dia da semana: o formulário recusa.
- **Edição de horários no meio do dia:**
  - doses pendentes de horários removidos saem da Rotina como canceladas;
  - horários novos ainda por vir hoje geram dose;
  - horários novos que já passaram não geram dose.
- **Edição que muda nome, dose ou via:** os registros já feitos continuam mostrando o que foi registrado na época, porque cada registro guarda nome, concentração, dose, via e forma. A mudança vale a partir do próximo horário.
- **Via mudada de oral para subcutânea:** a partir do próximo horário, só enfermagem e gestor registram. Doses já reservadas por um cuidador seguem a regra nova no momento de salvar.
- **O mesmo medicamento cadastrado duas vezes:** permitido, sem aviso, porque o contrato exclui alertas.
- **Receita com medicamentos ligados:** não pode ser excluída. Os medicamentos só podem ser desligados um a um, com histórico. Receita sem medicamentos pode ser excluída, e o arquivo deixa de ser servido, mas o evento fica no histórico e em Logs.
- **Pausa geral da Rotina (012) ou dia "não gerado":** as doses seguem as mesmas regras dos cuidados.
- **Virada do dia:** a dose das 23:30 pertence ao dia em que estava prevista, no fuso da casa. A janela de registro vai até o fim do dia seguinte.
- **Residente arquivado:** não gera doses. As doses pendentes a partir do próximo horário são canceladas, e a aba fica só para leitura.
- **Sem conexão ao salvar:** a tela informa o erro e mantém o que foi preenchido, sem fila offline. Repetir o salvamento não duplica o registro.
- **Módulo desligado** (configuração, como `CARE_ENABLED`): a aba, as doses e o filtro não aparecem, e as telas existentes ficam exatamente como hoje. Os contratos travados 009 a 016 continuam passando.

## Requirements

### Functional Requirements

**Aba e permissões**

- **FR-001:** O perfil do residente DEVE ter a aba "Medicamentos", com o contador de medicamentos ativos, quando o módulo estiver ligado. É visível a gestor, enfermeiro e cuidador.
- **FR-002:** Só gestor e enfermeiro DEVEM poder criar, editar, trocar a dose, encerrar, ativar e desativar o agendamento de medicamentos, e criar, editar, ligar, desligar e excluir receitas. O servidor DEVE recusar essas ações vindas do cuidador, mesmo que a tela as ofereça por engano.
- **FR-003:** O cuidador DEVE ver todo o conteúdo da aba: medicamentos, receitas com arquivo, orientações e histórico. A etiqueta "Sem receita anexada" DEVE aparecer só para gestor e enfermeiro.

**Receitas**

- **FR-004:** Uma receita DEVE ter arquivo (JPG, PNG ou PDF, até 10 MB, com tipo verificado pelo conteúdo), médico (obrigatório), CRM (opcional), data de emissão (obrigatória), "válida até" (opcional, não anterior à emissão) e observação (opcional). O arquivo DEVE ser privado e servido só pelo servidor a usuários autorizados, como os anexos da 006.
- **FR-005:** A aba DEVE mostrar a etiqueta da receita calculada ao exibir: "Vencida em DD/MM" se a data já passou, "Vence em N dias" com N entre 0 e 7, ou "Válida até DD/MM/AAAA". Nenhum aviso ou notificação DEVE ser gerado.
- **FR-006:** Uma receita com medicamentos ligados NÃO DEVE poder ser excluída. A exclusão de uma receita sem medicamentos DEVE ser lógica e registrada no histórico e em Logs.

**Medicamentos**

- **FR-007:** Um medicamento DEVE ter:
  - nome (obrigatório) e concentração (obrigatória), em texto;
  - forma, de uma lista fechada;
  - via (obrigatória), de uma lista fechada;
  - dose (obrigatória), em texto;
  - tipo: horários fixos ou se necessário;
  - início (obrigatório) e término (opcional, não anterior ao início);
  - orientações (opcional, até 500 caracteres) e receita (opcional).
- **FR-008:** Um medicamento com horários fixos DEVE ter a repetição "todos os dias" ou "dias da semana" (pelo menos um dia), de 1 a 12 horários distintos, e a chave "Agendamento na Rotina", ligada por padrão. O resumo DEVE ser uma frase como "Todos os dias às 08:00 e 20:00" ou "Sábado às 10:00".
- **FR-009:** Um medicamento "se necessário" DEVE ter "quando usar" (obrigatório) e "intervalo e limite" (opcional), ambos em texto, e NÃO DEVE gerar doses na Rotina.
- **FR-010:** Editar um medicamento DEVE permitir mudar qualquer campo. Cada mudança DEVE ser gravada de forma append-only, com antes, depois, autor e instante. As mudanças DEVEM valer a partir do próximo horário, sem alterar registros já feitos.
- **FR-011:** "Trocar dose" DEVE:
  - encerrar o medicamento atual na véspera da data "a partir de" (hoje ou depois);
  - criar um medicamento novo com os campos herdados e a nova concentração e a nova dose;
  - ligar os dois ("substitui" e "substituído por");
  - guardar o motivo opcional.
  O novo DEVE começar na data escolhida.
- **FR-012:** "Encerrar" DEVE aceitar uma data (hoje ou depois; padrão hoje) e um motivo opcional. A partir dessa data, o medicamento NÃO DEVE gerar doses. Com hoje, as doses pendentes ou atrasadas a partir do próximo horário DEVEM ser canceladas na Rotina.
- **FR-013:** Ativar ou desativar o agendamento DEVE valer a partir do próximo horário:
  - ao desativar, as doses de hoje ainda pendentes ou atrasadas DEVEM ser canceladas;
  - ao ativar, DEVEM ser geradas as doses de hoje ainda por vir, sem recriar as que já passaram.
  A ação DEVE ficar no histórico.
- **FR-014:** A aba DEVE agrupar os medicamentos em:
  - "Com horário" (ativos);
  - "Se necessário";
  - "Receitas";
  - "Encerrados e substituídos".
  As etiquetas são "Se necessário", "Fora da Rotina", "Começa em DD/MM", "Só enfermagem" (via restrita), "Sem receita anexada" e "Substituído". O item aberto DEVE mostrar os detalhes, a ligação de substituição, as doses de hoje com a situação de cada uma e o autor e o instante do cadastro.

**Doses na Rotina**

- **FR-015:** Cada horário de um medicamento com horários fixos, agendamento ativo, residente não arquivado e dia dentro do período DEVE gerar uma dose prevista na Rotina daquele dia, no fuso da casa. A dose DEVE seguir as regras da 012:
  - geração sob demanda limitada a ontem e hoje;
  - atraso após 30 min;
  - reserva ao abrir, liberada ao fechar ou sair;
  - janela de registro até o fim do dia seguinte;
  - previsão de dias futuros só para leitura;
  - pausa geral e dias não gerados.
- **FR-016:** A linha da dose na Rotina DEVE mostrar o horário, a situação, o ícone pela forma, "nome concentração", a etiqueta "Medicamento", o residente, a dose e a via. Também DEVE mostrar a etiqueta "Enfermagem" quando a via é restrita, e a observação quando "Não feito".
- **FR-017:** O registro DEVE exigir "Administrou? Sim | Não". A observação (até 500 caracteres) DEVE ser obrigatória em "Não" e opcional em "Sim". Antes de salvar, DEVEM aparecer a foto e o nome do residente, o medicamento, a dose, a via, a forma e as orientações.
- **FR-018:** Cada registro DEVE guardar:
  - a situação codificada (administrado ou não administrado);
  - a observação, o autor e o instante do registro;
  - o horário previsto;
  - uma cópia do nome, da concentração, da dose, da via e da forma vigentes no momento.
  O registro DEVE ser append-only. Repetir o mesmo envio NÃO DEVE duplicar o registro.
- **FR-019:** A configuração institucional DEVE definir as vias que o cuidador pode registrar (padrão: oral e tópica). Doses e registros "se necessário" de outras vias DEVEM ser aceitos só de enfermeiro e gestor. O servidor DEVE aplicar a regra no momento de salvar. Uma configuração inválida DEVE impedir a aplicação de iniciar, nomeando só a variável.
- **FR-020:** A correção de um registro (dose ou "se necessário") DEVE ser permitida a quem registrou, ou a gestor e enfermeiro, até o fim do dia seguinte ao horário previsto (para "se necessário", ao horário informado). DEVE preservar o registro anterior e aparecer no histórico e em Logs.

**"Se necessário"**

- **FR-021:** A aba DEVE permitir registrar uma dose "se necessário" a quem a via permite, com o horário em que foi dada (padrão: agora; até 24 h para trás e nunca no futuro) e motivo ou observação (obrigatório). Não DEVE haver bloqueio nem aviso pelo intervalo.
- **FR-022:** A aba DEVE mostrar, para cada "se necessário", a última dose (horário, autor, tempo decorrido e observação) e o número de doses de hoje.

**Consulta e integração**

- **FR-023:** A grade do mês DEVE listar uma linha por medicamento × horário (e uma por medicamento "se necessário"), incluindo os encerrados e substituídos com período no mês. DEVE mostrar uma coluna por dia e:
  - marcar ✓ (administrado), ✗ (não administrado), ! (atrasado), · (pendente) e "fora do período ou dia não previsto";
  - mostrar o número de doses por dia nos "se necessário";
  - deixar escolher o mês;
  - mostrar os detalhes da célula com "Corrigir" quando permitido;
  - excluir os medicamentos com agendamento desativado.
- **FR-024:** A linha "Hoje" da aba DEVE mostrar "X de N doses registradas" e "N em atraso", contando só as doses com agendamento ativo de hoje.
- **FR-025:** O histórico de um medicamento DEVE listar, do mais recente ao mais antigo, os eventos de cadastro, edição, troca, agendamento, encerramento, registros e correções, com autor e instante.
- **FR-026:** Os eventos de medicamentos, receitas, registros e correções DEVEM aparecer em Configurações › Logs (009) para o gestor, filtráveis por residente e ocultos com o módulo desligado. Os logs técnicos NÃO DEVEM conter nomes de medicamentos nem observações.
- **FR-027:** O painel "Rotinas" da Visão geral (014) DEVE incluir as doses de medicamentos nos números, no gráfico por hora e no link de atrasos.
- **FR-028:** A Rotina DEVE ter o filtro "Tipo: Cuidados | Medicamentos", combinável com os filtros existentes e com o parâmetro de endereço da 014.
- **FR-029:** Arquivar um residente DEVE parar a geração de doses dos seus medicamentos e cancelar as pendentes a partir do próximo horário. A aba DEVE ficar só para leitura.
- **FR-030:** Com o módulo de medicação desligado, a aba, as doses, o filtro e a contagem no painel NÃO DEVEM aparecer, e as telas existentes DEVEM ficar como antes. Produção DEVE manter o módulo desligado, salvo configuração explícita.
- **FR-031:** Nenhuma tela, rótulo ou dado novo DEVE fixar o nome, a marca ou o fuso de uma casa (constitution 1.3.0).

### Key Entities

- **Receita:** documento de uma prescrição externa transcrita pela casa. Tem arquivo, médico, CRM, emissão, validade, observação, autor e instante. Agrupa medicamentos.
- **Medicamento do residente:** o que a casa informa que o residente usa (equivalente a um *MedicationRequest* transcrito). Tem os campos de FR-007/FR-008/FR-009, a situação (futuro, ativo, encerrado ou substituído), o agendamento ativo ou não, a ligação "substitui / substituído por" e o histórico append-only de mudanças.
- **Dose prevista:** uma ocorrência de um horário de um medicamento num dia. Vive na Rotina com as mesmas situações das tarefas: pendente, atrasada, em atendimento, concluída, não feita e cancelada.
- **Registro de dose:** o resultado de uma dose prevista ou de uma dose "se necessário" (equivalente a um *MedicationAdministration*). Tem situação codificada, observação, autor, instante, horário previsto ou informado, cópia dos dados do medicamento e correções que preservam o anterior.
- **Configuração de vias da casa:** a lista de vias que o cuidador pode registrar, parte da configuração institucional (ADR-012).

## Success Criteria

### Measurable Outcomes

- **SC-001:** Uma cuidadora registra uma dose prevista na Rotina, de abrir a dose até salvar "Sim", em até 3 toques e 15 segundos num celular de 390 px.
- **SC-002:** 100% dos registros e correções de dose têm autor, instante, horário previsto ou informado e a cópia dos dados do medicamento. Nenhum registro é apagado ou sobrescrito.
- **SC-003:** Para um mês de teste com trocas de dose, encerramentos e agendamentos desativados, a grade bate célula a célula com os registros gravados.
- **SC-004:** Nenhuma dose de via restrita é aceita de um cuidador, e nenhuma ação de cadastro é aceita de um cuidador, verificado pelo servidor.
- **SC-005:** Com o módulo desligado, as telas existentes e os contratos travados das features 001 a 016 continuam iguais e passando.
- **SC-006:** Uma enfermeira cadastra a receita e os 7 medicamentos de um residente típico em até 10 minutos, medido em ensaio com dados fictícios.
- **SC-007:** Telas verificadas em 390 e 1440 px, com texto a 200% sem perda de conteúdo e alvos de toque de pelo menos 44 px.

## Assumptions

- O contrato de §3 da Belotti ainda é uma minuta sem aceite registrado. Esta spec segue o texto atual (termo v1.1 e contrato v2.2).
- Os perfis continuam os três fixos (004). Não há perfil "técnico de enfermagem": o técnico usa o perfil enfermeiro ou cuidador, conforme a casa decidir.
- As listas de forma e de via são do produto, iguais para todas as casas. Só a regra de vias do cuidador é configurável.
- As doses compartilham a Rotina com os cuidados. O plano decide como representar a dose nas tarefas, considerando que o `TaskStore` está travado pela 012 e que a extensão segue o caminho da 013.
- Os registros ficam estruturados para reuso: situação codificada, cópia dos dados, nomes alinhados a FHIR *MedicationRequest*/*MedicationAdministration*. Usar esses dados como contexto de IA exige ADR de LGPD antes.
- A regulação (RDC 502/2021 art. 40; pareceres COREN sobre cuidadores) não muda o escopo. A responsabilidade pelas informações e pela habilitação de quem administra é da casa (contrato §3).
- O arquivo da receita usa o armazenamento privado da 006 (ADR-011), com o mesmo backup pendente antes de dados reais.

## Dependencies

- 006 (residentes, anexos e arquivamento), 008 (perfil no celular), 009 (moldura e Logs), 011 (abas do perfil e regras de horário), 012 (Rotina), 013 (caminho de extensão do `TaskStore`) e 014 (painel).
- ADR-003 e ADR-012 (configuração institucional), ADR-010 (perfis), ADR-011 (arquivos privados).
- Migrações novas no banco da prévia exigem autorização. Produção continua sem as migrações 0002 a 0007 e sem esta feature.

## References

- `.docs/brainstorm/medicacao-pesquisa-2026-12-12.md`: pesquisa, regulação e decisões.
- `.docs/prototipos/medicacao/`: protótipo aprovado em 2026-12-12 (prints 01 a 16).
- `.docs/brainstorm/termo-escopo-aceite-belotti-2026-12-03.md` §3 e `.docs/onboarding/Contrato_Casa_Belotti_Fase_1.html` §3/§5.
- Wireframe V9: `#medication-plan-form`, `#medication-time-list`, diálogo "Registrar checagem", seção 2 do PDF.
- `.planning/backlog.md`: entrega 3 e Ideias Futuras ("Medicações em uso na admissão").
- HL7 FHIR R5: MedicationRequest e MedicationAdministration (referência de modelo).
