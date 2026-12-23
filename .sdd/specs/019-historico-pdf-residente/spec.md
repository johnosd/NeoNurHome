# Feature Specification: Histórico por período e PDF individual do residente

**Feature Branch:** `019-historico-pdf-residente`  
**Created:** 2026-12-23  
**Status:** Draft

## Context

O termo de escopo (v1.1, §4) e o contrato v2.2 incluem "histórico por residente e período e **um único modelo de PDF individual**, com identificação da instituição e do residente, período, cuidados, checagens de medicação, consumo de fraldas e autoria, data e hora dos lançamentos". O termo também diz que "o conteúdo e a apresentação desse modelo serão aprovados antes da implementação" e, no §8 item 9, pede a apresentação das **correções** no modelo final. PDF coletivo mensal, planilha Excel, exportações adicionais e modelos diferentes não estão incluídos.

Hoje as três fontes do documento já existem e estão convergidas, cada uma só de anexar e com autor e instante reais:

- **Cuidados** (010 a 015): cada atendimento da Rotina é uma linha de tarefa com os valores do formulário, os alertas de faixa, o "não realizado" com motivo e as correções (antes e depois); as variáveis (015) têm leitura própria por uma visão de observações vigentes.
- **Medicação** (017): cada dose registrada leva a cópia do medicamento do momento (nome, concentração, forma, via e dose), "Administrou" ou "Não administrou" com observação, e a correção substitui o registro anterior sem apagá-lo.
- **Materiais** (018): cada uso leva a cópia do material e o instante em que foi usado; a visão de leitura traz só os usos vigentes e não anulados. O preço é custo interno da casa e não vai a quem não é gestor ou enfermeiro.

O que falta é **consultar tudo isso por residente e por período** e **gerar o documento**. A tela do residente tem hoje as abas Cadastro, Cuidados, Medicamentos e Materiais, e o cadastro tem o "Histórico de alterações" da ficha (feature 006), que **não** é este histórico. A Visão geral (014) já mostra o painel de rotinas do dia, e o termo exclui "dashboards e gráficos adicionais".

Decisões do usuário nesta especificação (2026-12-23): o histórico e o PDF são de **gestor e enfermeiro**; o período é um **intervalo livre** com limite; o PDF mostra o **valor vigente com marca e nota** nas correções; **não mostra reais**; a tela é uma **prévia do mesmo conteúdo do PDF**; o painel simples **já é coberto pela 014**; a identificação do residente é **mínima e fixa**; o PDF é **gerado na hora e não guardado**; é organizado **por seção e, dentro dela, por dia**; mostra **não realizados com motivo e alertas de faixa**; e o **residente arquivado** também gera.

Vale a regra de reuso de dados (`.planning/memory/dados-reuso.md`): esta feature **só lê** os registros existentes e não grava dado clínico novo; a leitura passa pelos mesmos pontos que já aplicam "vigente" (nunca por soma digitada) e carrega a data, o autor e a cópia do momento. Os registros são dados de saúde (LGPD): o PDF é um arquivo que sai do sistema, então o escopo é o mínimo necessário e o aviso de confidencialidade vai no próprio documento. A topologia é a da [ADR-012](../../adr/ADR-012-implantacao-isolada-por-instituicao.md): nada fixa o nome, a marca ou o fuso de uma casa, e o cabeçalho do PDF vem da configuração institucional.

**Portão antes do código:** o primeiro artefato é um **protótipo do PDF** (e da aba) com dados fictícios, aprovado pelo usuário antes de qualquer implementação (termo §4 e §8 item 9; memória `mostrar-estrutura-antes`). A aprovação da versão final pelo cliente (§8 item 9) é registrada fora do código, antes da produção.

## Scope

### Included

- **Aba de histórico no perfil do residente**, só para gestor e enfermeiro: escolhe o período, vê a **prévia** do conteúdo do PDF e baixa o PDF. O nome da aba é definido no protótipo (candidatos: "Histórico" e "Relatório"), sem confundir com o "Histórico de alterações" da ficha.
- **Período por intervalo livre:** data inicial e final (inclusive), de até 93 dias, nunca no futuro, com atalhos "Últimos 7 dias" (padrão), "Este mês" e "Mês passado".
- **Prévia na tela**, paginada por dias: resumo do período no topo e as seções **Cuidados**, **Medicação** e **Materiais**, cada uma por dia em ordem cronológica, só com as seções dos módulos ligados.
- **Conteúdo de cada seção:**
  - **Cuidados:** horário previsto, cuidado, situação (realizado ou não realizado), instante do registro, autor, cada campo do formulário com rótulo, valor e unidade, observação, marca de valor fora da faixa (com a faixa vigente na época) e, no não realizado, o motivo.
  - **Medicação:** horário previsto (ou o informado, no "se necessário"), medicamento com nome, concentração, forma, via e dose do momento, "Administrado" ou "Não administrado", motivo ou observação, autor e instante.
  - **Materiais:** hora, material, quantidade e autor de cada uso, com o **total do período por material em quantidade**. Nenhum valor em reais.
- **Correções:** a linha mostra o valor vigente, com a marca "corrigido" e uma nota curta (valor anterior, quem corrigiu e quando), na prévia e no PDF.
- **PDF individual, um único modelo, A4:** instituição, nome do residente, período, instante da geração e quem gerou, resumo, as seções, numeração de páginas e aviso de confidencialidade. O mesmo conteúdo, a mesma ordem e os mesmos totais da prévia.
- **Geração na hora:** o PDF sai dos registros no momento do clique e **não é guardado** no sistema.
- **Residente arquivado:** também tem histórico e PDF, com a indicação "arquivado".
- **Rastro:** cada PDF gerado aparece em Configurações › Logs para o gestor (quem, quando, residente e período).
- **Módulo ligável por configuração**, ligado na prévia e desligado em produção.

### Out of Scope

- PDF coletivo (todos os residentes, mensal ou diário), planilha Excel, CSV e qualquer outra exportação, ou um segundo modelo de PDF (o termo exclui).
- **Painel novo ou gráficos novos.** O painel simples do termo é a Visão geral da 014; esta feature não a altera.
- Guardar os PDFs gerados, enviá-los por e-mail ou WhatsApp, assinatura digital ou carimbo de tempo.
- Dados da ficha no documento além da identificação mínima: CPF, endereço, contatos, quarto, nascimento, diagnósticos, alergias e anexos.
- Valores em reais, preço e qualquer total financeiro de materiais (o fechamento do mês da 018 continua sendo o lugar do valor).
- Linha do tempo com filtros por tipo, autor ou horário, busca textual e comparação entre períodos.
- Atendimentos **sem registro** (pendentes, atrasados), atividades pontuais canceladas e o histórico de alterações cadastrais da ficha.
- Usos de material **anulados** (continuam em Logs) e as versões intermediárias de uma correção (só a vigente e a nota do anterior imediato).
- Gráficos de evolução das variáveis (temperatura, pressão), tendências, resumos por IA e qualquer uso dos dados como contexto de IA (exige ADR de LGPD antes).
- Períodos acima de 93 dias, ou em datas futuras.
- Alterar, corrigir ou apagar qualquer registro a partir desta tela: é só leitura.
- Notificação, lembrete ou geração agendada de relatórios.

## Clarifications

### Sessão 2026-12-23

- Q: Quem consulta o histórico e gera o PDF? → A: Gestor e enfermeiro. O cuidador não tem a aba nem a rota.
- Q: Como o período é escolhido? → A: Intervalo livre (inicial e final, inclusive), até 93 dias, com atalhos "Últimos 7 dias", "Este mês" e "Mês passado".
- Q: Como as correções aparecem? → A: Valor vigente com a marca "corrigido" e uma nota curta com o valor anterior, o autor da correção e o instante. O detalhe completo segue em Logs.
- Q: O PDF mostra valores em reais dos materiais? → A: Não, só quantidades. O valor é custo interno da casa (018) e o documento pode sair dela.
- Q: O que entra no histórico da tela? → A: Uma prévia do mesmo conteúdo do PDF: o que se vê na tela é o que sai no papel.
- Q: O "painel simples" do termo é coberto pela Visão geral da 014? → A: Sim. Nenhum painel novo nesta entrega.
- Q: O PDF respeita a visibilidade de campos por perfil (006)? → A: A identificação é mínima e fixa (só o que a 006 sempre mostra). Nenhum outro campo da ficha entra, para o documento ser igual para quem gera.
- Q: O PDF é guardado? → A: Não. É gerado na hora a partir dos registros, que são só de anexar. A geração fica em Logs.
- Q: Como o PDF organiza o período? → A: Por seção (Cuidados, Medicação, Materiais) e, dentro dela, por dia.
- Q: O que mostrar dos atendimentos que não saíram normalmente? → A: Os "não realizado" e "não administrado" com motivo e autoria, e as marcas de valor fora da faixa. Pendentes, atrasados e cancelados não entram.
- Q: E o residente arquivado? → A: Gera histórico e PDF normalmente, com a indicação "arquivado".

## User Scenarios & Testing

### User Story 1 - Consultar o histórico do período na tela (Priority: P1)

A enfermeira abre o perfil da Dona Cida, toca na aba de histórico, escolhe "Últimos 7 dias" e vê o resumo do período e, abaixo, os cuidados, as doses e os materiais de cada dia, em ordem. Troca para "Mês passado" e a página se atualiza.

**Independent Test:** Com só esta história, gestor e enfermeiro escolhem um período e veem a prévia paginada por dias, com as seções dos módulos ligados e os totais do período. O cuidador não vê a aba.

**Acceptance Scenarios:**

1. **Given** um residente com cuidados, doses e usos de material nos últimos 7 dias, **When** a enfermeira abre a aba, **Then** o período padrão é "Últimos 7 dias" e a prévia mostra as seções Cuidados, Medicação e Materiais, cada uma com os dias em ordem cronológica.
2. **Given** a prévia aberta, **When** a enfermeira escolhe "Mês passado", **Then** a prévia mostra só registros daquele mês, e o resumo do topo conta o período inteiro, não só a página mostrada.
3. **Given** um período maior que a página, **When** a prévia carrega, **Then** só a primeira página de dias é lida, e o avanço para a próxima página lê só a seguinte.
4. **Given** uma data inicial depois da final, um intervalo de 94 dias ou uma data futura, **When** se tenta aplicar, **Then** o sistema recusa com mensagem clara e mantém o período anterior.
5. **Given** o módulo de materiais desligado, **When** a prévia abre, **Then** não há seção Materiais nem menção a ela, e as outras seções seguem iguais.
6. **Given** o perfil cuidador, **When** abre o perfil do residente ou chama a rota do histórico, **Then** não vê a aba e o servidor recusa.
7. **Given** um período sem nenhum registro, **When** a prévia carrega, **Then** mostra "Nenhum registro neste período" sem erro.

### User Story 2 - Baixar o PDF individual (Priority: P1)

Para uma consulta médica, a enfermeira gera o PDF da última semana do residente e entrega impresso ou por celular. O documento tem o nome da casa, o residente, o período e tudo o que foi registrado.

**Independent Test:** Com as histórias 1 e 2, "Baixar PDF" gera, para o residente e o período escolhidos, um arquivo A4 no modelo aprovado, com o mesmo conteúdo e os mesmos totais da prévia, sem guardar o arquivo no sistema.

**Acceptance Scenarios:**

1. **Given** a prévia de um período, **When** a enfermeira toca em "Baixar PDF", **Then** o navegador baixa um arquivo com instituição, nome do residente, período, instante da geração, autor da geração, resumo, as seções, numeração de páginas e aviso de confidencialidade.
2. **Given** o mesmo período, **When** se compara o PDF à prévia, **Then** as linhas, a ordem e os totais são idênticos.
3. **Given** a geração em andamento, **When** ela demora, **Then** a tela mostra o progresso e o botão fica indisponível, sem gerar duas vezes.
4. **Given** um erro na geração, **When** o servidor falha, **Then** a tela informa o erro com a opção de tentar de novo, sem baixar arquivo quebrado.
5. **Given** o PDF gerado, **When** o servidor responde, **Then** a resposta não é guardada em cache e nenhum arquivo novo fica gravado no armazenamento.
6. **Given** um período de 93 dias com muitos registros, **When** o PDF é gerado, **Then** o documento sai completo, em várias páginas, sem texto cortado.
7. **Given** o PDF impresso em preto e branco, **When** é lido, **Then** as marcas de "corrigido", "não realizado" e "fora da faixa" continuam distinguíveis (por texto ou símbolo, não só por cor).

### User Story 3 - Correções, não realizados e alertas fiéis ao registro (Priority: P1)

A enfermeira corrigiu uma temperatura lançada errada. No histórico, a linha mostra o valor certo, com a marca "corrigido" e uma nota: "antes 38,2 °C, corrigido por Ana em 12/12 às 15:40". Uma dose que não foi dada aparece como "Não administrado" com o motivo.

**Independent Test:** Com um conjunto fictício de registros corrigidos, não realizados e fora da faixa, a prévia e o PDF mostram cada situação exatamente como foi gravada, com autor e instante.

**Acceptance Scenarios:**

1. **Given** um cuidado corrigido, **When** o histórico é aberto, **Then** a linha mostra o valor vigente, a marca "corrigido" e a nota com valor anterior, autor da correção e instante.
2. **Given** uma dose corrigida de "Administrado" para "Não administrado", **When** o histórico é aberto, **Then** mostra "Não administrado", o motivo, a marca e a nota do anterior.
3. **Given** um uso de material corrigido de 1 para 2 unidades, **When** o histórico é aberto, **Then** a linha mostra 2, a marca e a nota, e o total por material soma 2.
4. **Given** um atendimento "não realizado" com motivo, **When** o histórico é aberto, **Then** aparece como "Não realizado" com o motivo e o autor.
5. **Given** um valor fora da faixa da variável na época, **When** o histórico é aberto, **Then** a linha traz a marca de fora da faixa com a faixa que valia, mesmo que a faixa tenha mudado depois.
6. **Given** um medicamento cuja dose foi trocada depois, **When** o histórico de antes da troca é aberto, **Then** as linhas antigas mostram o nome, a concentração e a dose da época, não os atuais.
7. **Given** um uso de material anulado, **When** o histórico é aberto, **Then** ele não aparece nem entra nos totais.

### User Story 4 - Acesso restrito, sem dinheiro e com rastro da geração (Priority: P2)

O gestor confere em Logs quem gerou o PDF de qual residente e de qual período. Nenhum documento carrega preço, valor nem dados da ficha.

**Independent Test:** O servidor recusa o cuidador na consulta e no PDF, nenhuma resposta traz reais nem campos da ficha, e cada PDF gerado deixa um evento em Logs.

**Acceptance Scenarios:**

1. **Given** o perfil cuidador, **When** chama a consulta ou o PDF, **Then** o servidor recusa antes de ler o corpo, e nada é gerado.
2. **Given** materiais com preço, **When** a prévia e o PDF são gerados, **Then** nenhum deles contém preço unitário, valor ou total em reais.
3. **Given** um residente com CPF, endereço, quarto, nascimento e diagnósticos preenchidos, **When** o PDF é gerado, **Then** só o nome (e o que o protótipo aprovar como identificação) aparece.
4. **Given** um PDF gerado, **When** o gestor abre Logs, **Then** vê o evento "Gerou o histórico em PDF" com autor, instante, residente e período.
5. **Given** o módulo desligado, **When** o perfil abre, **Then** a aba não aparece, a rota recusa e Logs não mostra eventos novos de geração.

### Edge Cases

- **Dia de cada registro:** o atendimento e a dose pertencem ao dia **previsto** na Rotina; o uso de material, ao dia em que **foi usado**; a dose "se necessário", ao dia em que foi dada. Tudo no fuso da casa. Um atendimento previsto às 23:30 e registrado às 00:10 do dia seguinte fica no dia previsto.
- **Limites do período:** a data inicial e a final entram inteiras (00:00 a 23:59:59 no fuso da casa). Os registros feitos depois do fim do período, mas de dia que está dentro dele, entram.
- **Correção que muda o dia:** o registro conta no dia vigente, com a nota do anterior.
- **Módulo desligado depois de gravar:** os registros continuam gravados, mas a seção some da prévia e do PDF enquanto o módulo estiver desligado.
- **Modelo de cuidado versionado:** as linhas mostram os rótulos e as unidades da versão do modelo que valia no atendimento. Mudar a faixa de uma variável não reescreve alertas antigos.
- **Dia sem registro numa seção:** o dia não aparece. Seção sem nenhum registro no período mostra "Nenhum registro no período".
- **Atendimentos sem registro:** não aparecem. Um dia sem linha **não** prova que o cuidado foi feito ou deixado de fazer; o PDF avisa isso numa linha do rodapé (a redação sai no protótipo).
- **Residente arquivado:** gera normalmente e o cabeçalho indica "arquivado". Período anterior ao cadastro mostra "Nenhum registro neste período".
- **Nome muito longo, texto de observação longo e muitos campos num atendimento:** o texto quebra de linha, nunca é cortado nem sai da página.
- **Nome do arquivo:** sem acentos, espaços nem caracteres inválidos (por exemplo `historico-maria-da-silva-2026-12-01-2026-12-07.pdf`).
- **Registros entrando durante a geração:** o documento reflete um instante único (o da geração, impresso no cabeçalho); nada muda no meio.
- **Sessão expirada durante a geração:** a tela leva ao login e não baixa arquivo parcial.
- **Texto a 200% e celular de 390 px:** a aba funciona sem perda de conteúdo; o PDF é baixado e aberto pelo leitor do aparelho.
- **Dois cliques em "Baixar PDF":** gera uma vez.
- **Módulo único ligado:** com só Materiais, ou só Cuidados, a aba existe e mostra só essa seção.

## Requirements

### Functional Requirements

**Acesso e módulo**

- **FR-001:** O sistema DEVE permitir que **gestor e enfermeiro** consultem o histórico por período e gerem o PDF de um residente. O servidor DEVE recusar o cuidador na consulta e no PDF, antes de ler o corpo da requisição.
- **FR-002:** O perfil do residente DEVE ter a aba de histórico (nome definido no protótipo) **só** para gestor e enfermeiro e **só** quando ao menos um dos módulos de cuidados, medicação ou materiais estiver ligado. Com a feature desligada, a aba, a rota e os eventos de Logs NÃO DEVEM existir, e as telas existentes DEVEM ficar como estão.
- **FR-003:** O módulo DEVE ser ligável por configuração, ligado na prévia e desligado em produção; sem banco e sem injeção fica desligado (assim os contratos antigos rodam).

**Período**

- **FR-004:** O período DEVE ser definido por data inicial e final, inclusive, em dias do fuso da casa, de no máximo **93 dias**, sem data final no futuro, com os atalhos "Últimos 7 dias" (padrão), "Este mês" e "Mês passado".
- **FR-005:** O servidor DEVE recusar período invertido, acima de 93 dias, com data final no futuro ou com data inválida, com mensagem clara, sem expor detalhe técnico.

**Prévia na tela**

- **FR-006:** A prévia DEVE mostrar o resumo do período e, em seguida, as seções Cuidados, Medicação e Materiais (só as dos módulos ligados), cada uma com os dias em ordem cronológica crescente e, dentro do dia, em ordem de horário.
- **FR-007:** A prévia DEVE ser paginada por dias: o servidor lê e devolve só os dias da página mostrada, com o tamanho escolhido entre as opções do padrão do projeto (10, 30 e 50), e o resumo DEVE contar o período inteiro, não só a página.
- **FR-008:** O resumo DEVE trazer, para o período: atendimentos realizados e não realizados, doses administradas e não administradas, e a quantidade usada por material, todos calculados dos mesmos registros que as linhas mostram.

**Conteúdo**

- **FR-009:** Cada atendimento de cuidado registrado DEVE mostrar: horário previsto, nome do cuidado, situação (realizado ou não realizado), instante do registro, autor, cada campo do formulário com **rótulo, valor e unidade** da versão que valia no atendimento, a observação e, quando houver, a marca de valor fora da faixa com a faixa vigente na época.
- **FR-010:** Um atendimento ou dose **não realizado** DEVE mostrar o motivo e o autor da marcação.
- **FR-011:** Cada dose registrada DEVE mostrar: horário previsto (ou o informado, no "se necessário"), medicamento com nome, concentração, forma, via e dose **da época do registro**, situação ("Administrado" ou "Não administrado"), motivo ou observação, autor e instante.
- **FR-012:** Cada uso de material vigente (não anulado) DEVE mostrar hora, material, quantidade com unidade e autor, e a seção DEVE fechar com o **total do período por material em quantidade**. Nenhum preço, valor ou total em reais DEVE aparecer na prévia nem no PDF, para nenhum perfil.
- **FR-013:** Toda linha que foi **corrigida** DEVE mostrar o valor vigente, a marca "corrigido" e uma nota com o valor anterior, o autor da correção e o instante, na prévia e no PDF. A apresentação final é a do protótipo aprovado (termo §8 item 9).
- **FR-014:** Atendimentos sem registro (pendentes e atrasados), atividades pontuais canceladas, usos de material anulados e o histórico de alterações cadastrais da ficha NÃO DEVEM aparecer.
- **FR-015:** Cada registro DEVE pertencer ao dia definido nos Edge Cases (dia previsto para atendimento e dose, dia de uso para material), no fuso da casa, inclusive nas viradas de dia e de mês.

**PDF**

- **FR-016:** O sistema DEVE gerar **um único modelo** de PDF em A4, com: nome da instituição (da configuração institucional), nome do residente, período, instante da geração, autor da geração, resumo, seções, numeração "Página x de y" e aviso de confidencialidade ("contém dados de saúde"). Se o residente estiver arquivado, o cabeçalho DEVE indicar.
- **FR-017:** O PDF DEVE ter exatamente as mesmas linhas, ordem, marcas e totais da prévia para o mesmo residente e período, lidos de um único instante.
- **FR-018:** A identificação do residente no PDF DEVE se limitar ao que a feature 006 sempre mostra a todos os perfis (o nome; a foto só se o protótipo aprovar). CPF, endereço, contatos, quarto, nascimento, diagnósticos, alergias e anexos NÃO DEVEM entrar, por nenhum perfil de quem gera.
- **FR-019:** O PDF DEVE ser legível impresso em preto e branco: as marcas ("corrigido", "não realizado", "fora da faixa") DEVEM ser distinguíveis por texto ou símbolo, não só por cor; os acentos DEVEM sair corretos; o texto DEVE ser selecionável; nenhum texto pode ser cortado nem sair da página.
- **FR-020:** O PDF DEVE ser gerado **na hora** a partir dos registros e NÃO DEVE ser guardado no sistema. A resposta DEVE ser sem cache e o nome do arquivo DEVE ser seguro (sem acento, espaço ou caractere inválido).
- **FR-021:** A tela DEVE mostrar o progresso enquanto o PDF é gerado, impedir a geração dupla e informar o erro com opção de tentar de novo, sem baixar arquivo parcial.

**Rastro, leitura e consistência**

- **FR-022:** Cada PDF gerado DEVE aparecer em Configurações › Logs para o gestor, com autor, instante, residente e período, e ficar oculto com o módulo desligado.
- **FR-023:** A feature DEVE ser **somente leitura**: não altera, corrige nem apaga registro nenhum, e não grava dado clínico novo. O histórico DEVE ser lido pelos mesmos pontos que já aplicam "registro vigente" (nunca por soma digitada).
- **FR-024:** A leitura DEVE respeitar a visibilidade de residente e de módulo: um residente inexistente responde como não encontrado; um módulo desligado omite a seção.
- **FR-025:** Nenhuma tela, rótulo ou conteúdo do PDF DEVE fixar nome, marca ou fuso de uma casa (constitution 1.3.0, ADR-012).

### Key Entities

- **Histórico do período:** a consulta que reúne, para um residente e um intervalo de dias, os registros de cuidados, de medicação e de materiais, com as correções marcadas. Não é uma entidade gravada: é leitura dos registros existentes.
- **Registro de cuidado:** o atendimento da Rotina com os valores do formulário, os alertas da época, o motivo do "não realizado" e as correções (010 a 015).
- **Registro de dose:** a administração registrada, com a cópia do medicamento da época e as correções (017).
- **Uso de material:** o uso vigente e não anulado, com a cópia do material da época; no histórico, só a quantidade (018).
- **Correção:** a marca e a nota (valor anterior, autor e instante) que acompanham uma linha corrigida.
- **Documento PDF:** o arquivo gerado na hora, com o mesmo conteúdo da prévia. Não é guardado.
- **Evento de geração:** o rastro em Logs de quem gerou o PDF, quando, de qual residente e de qual período. É o único dado que esta feature grava, e não é clínico.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Da aba aberta até o PDF baixado, para "Últimos 7 dias" ou "Este mês", o gestor ou a enfermeira precisa de até 3 toques e 15 segundos num celular de 390 px, num residente de carga típica.
- **SC-002:** A primeira página da prévia de 31 dias de um residente de carga típica abre em até 2 segundos (a medir no plano).
- **SC-003:** O PDF de 31 dias sai em até 10 segundos, e o de 93 dias em até 30 segundos (a medir no plano).
- **SC-004:** Num conjunto de teste com registros nas bordas (início e fim do período, virada de dia e de mês, dose "se necessário", correções, dose trocada depois, faixa mudada depois), 100% das linhas da prévia e do PDF batem com os registros gravados e entre si.
- **SC-005:** 100% das linhas corrigidas mostram a marca e a nota completa (anterior, autor, instante), e nenhuma linha anulada ou sem registro aparece.
- **SC-006:** Nenhuma resposta da consulta nem o PDF contém preço, valor em reais ou campo da ficha além da identificação aprovada; o cuidador é recusado pelo servidor na consulta e no PDF, verificado em teste.
- **SC-007:** Cada PDF gerado deixa exatamente um evento em Logs, e nenhum arquivo novo fica gravado no armazenamento.
- **SC-008:** O PDF impresso em A4, em preto e branco, mantém legíveis e distinguíveis todas as marcas, sem texto cortado, inclusive com nome de 80 caracteres e observações longas.
- **SC-009:** Com o módulo desligado, as telas existentes e os contratos travados das features 001 a 018 continuam iguais e passando.
- **SC-010:** A aba é verificada em 390 e 1440 px, com texto a 200% sem perda de conteúdo e alvos de toque de pelo menos 44 px.
- **SC-011:** O protótipo do PDF é aprovado pelo usuário antes de qualquer código, e a versão final é registrada como aprovada pelo cliente (termo §8 item 9) antes da produção.

## Assumptions

- O termo v1.1 e o contrato v2.2 continuam minutas sem aceite registrado. A spec segue o texto atual. O contrato fala em "consumo de fraldas"; o PDF traz **todos os materiais**, por quantidade, como a 018 generalizou.
- Os três perfis da 004 continuam fixos. "Quem gera" é o mesmo conjunto que cadastra medicamentos e materiais (gestor e enfermeiro).
- **A consulta na tela não é registrada em Logs; só a geração do PDF é.** Registrar também cada consulta de dado de saúde é uma decisão de LGPD maior, que fica para a prontidão para dados reais. Se o cliente quiser, entra como ajuste.
- **O PDF não mostra "atendimentos sem registro"** (decisão do usuário); por isso o rodapé avisa que um dia sem linha não prova nada. Se a casa quiser auditar omissões, é uma entrega à parte.
- **A foto do residente fica de fora por padrão**: o protótipo mostra o cabeçalho sem foto, e a foto entra só se o usuário e o cliente aprovarem ali (ela é um dado sempre visível pela 006, mas pesa o arquivo e é um dado a mais que sai da casa).
- **Quarto e data de nascimento ficam fora** porque a 006 pode escondê-los por perfil, e o documento é um só. Se o cliente quiser idade ou quarto, é decisão do protótipo e exige reabrir a regra de identificação.
- **Usos anulados não aparecem** (a visão de leitura da 018 já os exclui); o histórico completo da anulação fica em Logs.
- O limite de **93 dias** (três meses) protege a leitura e o tamanho do arquivo; é um valor inicial, ajustável no plano, e não uma regra do contrato.
- O dia de um atendimento é o **dia previsto** na Rotina, não o do registro: mantém o histórico igual ao que a equipe via na Rotina (a janela de registro vai até o fim do dia seguinte).
- Os campos de cada cuidado saem com o rótulo e a unidade **da versão do modelo da época**, pela leitura que a 015 já fornece; a feature não reinterpreta nem recalcula alertas.
- A nota de correção traz **só o valor imediatamente anterior** à vigente, quando houver mais de uma correção em cadeia; o encadeamento completo fica em Logs.
- O PDF é gerado por quem pede, na hora, e o instante de leitura é único; não há fila nem trabalho em segundo plano nesta entrega.
- A tela e o PDF usam os mesmos dados e a mesma regra de leitura, para nunca divergirem.
- Usar esses dados como contexto de IA continua exigindo ADR de LGPD antes.

## Dependencies

- 004 (perfis e sessão), 006 (residentes, arquivamento, perfil, regra de visibilidade e a identificação sempre visível), 008 (perfil no celular), 009 (moldura, Logs), 010 a 015 (cuidados, Rotina, variáveis e correções), 014 (a Visão geral cobre o painel), 017 (medicação e correção de dose) e 018 (materiais e a visão de usos vigentes).
- ADR-001 (aplicação unificada), ADR-003 e ADR-012 (configuração institucional: cabeçalho do PDF e fuso), ADR-010 (perfis).
- **Escolha da forma de gerar o PDF** (biblioteca no servidor ou renderização para impressão) é decisão do `sdd-plan`, com a política de dependências do projeto (lock com hash, uv, sem Node em runtime).
- **Protótipo aprovado do PDF e da aba** antes de código (memória `mostrar-estrutura-antes`) e aprovação do cliente (termo §8 item 9) antes da produção.
- Se o evento de geração exigir migração, ela precisa de autorização do usuário no banco da prévia antes do push para `main`; a produção continua sem as migrações `0002` a `0009` e sem esta feature.

## References

- `.docs/brainstorm/termo-escopo-aceite-belotti-2026-12-03.md` §4 (histórico, painel, PDF), §3 (medicação, fraldas), §8 item 9 (modelo final e correções) e §5 (limites); `.docs/onboarding/Contrato_Casa_Belotti_Fase_1.html`.
- `.docs/roadmap-2026-12-22.md` §1 e `.planning/backlog.md`: entrega 4.
- `.planning/memory/dados-reuso.md` (visões de leitura de cuidados, medicação e materiais) e `.planning/memory/estrutura-visual-aprovacao.md`.
- Specs 014 (painel), 015 (variáveis), 017 (medicação) e 018 (materiais).
- Protótipo de referência do PDF: a criar em `.docs/prototipos/historico-pdf/`.
