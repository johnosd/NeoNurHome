# Feature Specification: Relatório do residente (prévia na tela e PDF individual)

**Feature Branch:** `019-historico-pdf-residente`  
**Created:** 2026-12-23 (revisada em 2026-12-23, sessões 2 e 3)  
**Status:** Convergida

## Context

O termo de escopo (v1.1, §4) e o contrato v2.2 incluem "histórico por residente e período e **um único modelo de PDF individual**, com identificação da instituição e do residente, período, cuidados, checagens de medicação, consumo de fraldas e autoria, data e hora dos lançamentos". O termo também diz que "o conteúdo e a apresentação desse modelo serão aprovados antes da implementação" e, no §8 item 9, pede a apresentação das **correções** no modelo final. O §5 limita a entrega a **um** modelo de PDF individual: PDF coletivo, planilha Excel, exportações adicionais e modelos diferentes ficam fora.

**Revisão de 2026-12-23 (sessão 2).** A primeira versão desta spec (mesmo dia) previa uma lista corrida por seção e por dia. Ela foi revista a partir de três fontes:

1. **Os papéis que a casa usa hoje** (`.docs/relatorios/`): folha mensal por residente com colunas de medições e de descrições (PA e FC, saturação, glicemia, "se alimentou bem", evacuação, urina, intercorrência), formulário de cuidados diários, checklist de medicação por horário e ficha de admissão. **Esses anexos têm dados reais de residentes: são só referência de formato, não entram no repositório e nada deles é copiado para a spec, o protótipo ou os testes.**
2. **O protótipo de relatórios para impressão** (`.docs/relatorios/Casa_Belotti_Prototipo_Relatorios (2).html`), com quatro modelos derivados desses papéis: Plantão, Mensal (medições e descrições), Medicamentos (grade por quinzena, detalhamento e rubricas) e Admissão. O protótipo é de **preenchimento**: ele imprime folhas em branco ou digitadas na hora, sem ler o sistema.
3. **Boas práticas de mercado** pesquisadas nesta sessão: relatórios de exceção do registro eletrônico de medicação (doses atrasadas, recusadas e não dadas em destaque), tendências de sinais vitais por residente (AHRQ), resumo para consulta médica e transferência (medicamentos em uso, sinais recentes, mudanças de estado; INTERACT) e autoria eletrônica por login individual (Res. COFEN 754/2024).

Resultado: **um único modelo de PDF**, com a aparência dos papéis da casa e do protótipo, organizado em **blocos** (Destaques, Medições, Cuidados, Medicamentos e Materiais), **preenchido só com os registros do sistema**. Os blocos que o protótipo separa em modelos (plantão, mensal, medicamentos) passam a ser partes do mesmo documento. O período escolhido faz o papel do "plantão" (um dia) ou do "mensal" (um mês). O resumo de admissão não entra.

Hoje as três fontes do documento já existem e estão convergidas, cada uma só de anexar e com autor e instante reais:

- **Cuidados** (010 a 015): cada atendimento da Rotina é uma tarefa com os valores do formulário, os alertas de faixa, o "não realizado" com motivo e as correções (antes e depois). As variáveis (015) têm leitura própria por uma visão de observações vigentes.
- **Medicação** (017): cada dose prevista é uma tarefa da Rotina, e o registro leva a cópia do medicamento do momento (nome, concentração, forma, via e dose), "Administrou" ou "Não administrou" com observação. A correção substitui o registro anterior sem apagá-lo.
- **Materiais** (018): cada uso leva a cópia do material e o instante do uso. A visão de leitura traz só os usos vigentes e não anulados. O preço é custo interno da casa.

O menu da equipe já tem o item **"Histórico"** desabilitado (009). O perfil do residente tem as abas Cadastro, Cuidados, Medicamentos e Materiais, e o cadastro tem o "Histórico de alterações" da ficha (006), que **não** é este relatório. A Visão geral (014) já é o "painel simples" do termo.

Vale a regra de reuso de dados (`.planning/memory/dados-reuso.md`): esta feature **só lê** os registros existentes e não grava dado clínico novo. A leitura passa pelos mesmos pontos que já aplicam "vigente" (nunca por soma digitada) e carrega a data, o autor e a cópia do momento. Os registros são dados de saúde (LGPD): o PDF é um arquivo que sai do sistema, então o escopo é o mínimo necessário e o aviso de confidencialidade vai no documento. A topologia é a da [ADR-012](../../adr/ADR-012-implantacao-isolada-por-instituicao.md): nada fixa o nome, a marca, as variáveis ou o fuso de uma casa, e o cabeçalho vem da configuração institucional.

**Revisão de 2026-12-23 (sessão 3).** A conferência dos dados gravados e da existência dos campos levou a duas frentes: a pré-configuração pelo catálogo (`scripts/dev/preconfigure_care_fields.py`: peso, diurese, SVD, SVA e as contagens de fezes, que entram nas Medições sozinhas porque as colunas vêm do catálogo) e a feature [020](../020-complementos-registro/spec.md) (prontuário, registro profissional, dose aplicada, motivo categorizado, avaliação de enfermagem e plantões). Esta spec passa a usar esses dados e por isso **depende da 020**. A conferência também corrigiu três pontos: dia sem Rotina gerada não é "sem registro", medicamento fora da Rotina não tem grade, e a dose mostra a hora em que foi dada.

**Portão antes do código:** o primeiro artefato é um **protótipo novo do PDF e das telas** (aba do perfil e página "Relatórios"), com dados fictícios e nesta estrutura de blocos, aprovado pelo usuário antes de qualquer implementação (termo §4 e §8 item 9; memória `mostrar-estrutura-antes`). O protótipo recebido serve de referência visual (cabeçalho, grades, legendas), mas não é o modelo aprovado. A aprovação da versão final pelo cliente (§8 item 9) fica registrada fora do código, antes da produção.

## Scope

### Included

- **Aba "Relatório" no perfil do residente**, só para gestor e enfermeiro, com o residente já escolhido.
- **Página "Relatórios" no menu**, que ativa o item hoje desabilitado ("Histórico" passa a "Relatórios"): busca o residente (ativos e arquivados), escolhe o período e os blocos, e mostra a mesma prévia e o mesmo PDF da aba.
- **Período:** data inicial e final, inclusive, de até 93 dias, nunca no futuro, com os atalhos "Hoje", "Ontem", "Últimos 7 dias" (padrão), "Este mês" e "Mês passado".
- **Escolha de blocos:** todos marcados por padrão. Quem gera pode desmarcar blocos (por exemplo, só Medições e Medicamentos para uma consulta). O documento lista no cabeçalho os blocos incluídos.
- **Um único modelo de documento, em blocos, nesta ordem:**
  1. **Destaques do período:** as exceções primeiro. Valores fora da faixa, cuidados não realizados, cuidados e doses sem registro, doses não administradas, doses "se necessário" dadas e intercorrências registradas, cada uma com dia, hora, o que foi e quem registrou. Só dos blocos incluídos.
  2. **Medições:** um resumo por variável numérica (número de medições, mínimo, máximo, média, última e quantas fora da faixa) e a tabela cronológica com uma linha por atendimento e uma coluna por variável numérica medida no período, mais hora e autor. Sem gráfico.
  3. **Cuidados:** uma **grade cuidado × dia** (linha = cuidado e horário previsto; célula = realizado, não realizado ou sem registro, com as iniciais de quem registrou), seguida da tabela de **registros descritivos**: os campos não numéricos e as observações de cada atendimento, como a segunda folha do mensal em papel.
  4. **Medicamentos:** a lista dos **medicamentos vigentes** no último dia do período, a **grade medicamento × horário × dia** com a situação e as iniciais em cada célula e o **detalhamento das exceções**: doses não administradas, sem registro, corrigidas e "se necessário".
  5. **Materiais:** o total do período por material, em quantidade, e os usos por dia (hora, material, quantidade e iniciais). Nenhum valor em reais.
  6. **Legenda de autores:** iniciais, nome completo e perfil de cada pessoa que aparece no documento, seguida de uma linha em branco "Responsável / assinatura".
- **Correções:** a linha ou célula mostra o valor vigente com a marca "corrigido", e uma nota curta traz o valor anterior, quem corrigiu e quando.
- **Prévia na tela igual ao PDF:** mesmo conteúdo, mesma ordem, mesmos totais e mesmas marcas.
- **PDF A4 gerado na hora e não guardado:** cabeçalho com o nome e a logo da instituição (da configuração institucional), o nome do residente, a indicação "arquivado" quando for o caso, o período, os blocos incluídos, o instante e o autor da geração. Rodapé com "Página x de y", aviso de confidencialidade e nota de autoria eletrônica. Páginas em retrato e as grades em paisagem, quando o protótipo assim aprovar, no mesmo arquivo.
- **Rastro:** cada PDF gerado aparece em Configurações › Logs para o gestor (quem, quando, residente, período e blocos).
- **Módulo ligável por configuração**, ligado na prévia e desligado em produção.

### Out of Scope

- **Os outros modelos do protótipo como documentos separados** (Plantão, Mensal, Medicamentos, Admissão), PDF coletivo (vários residentes), planilha Excel, CSV e qualquer outra exportação (termo §5).
- **Folhas em branco** para preenchimento à mão e **campos editáveis** antes de imprimir: o documento sai só dos registros.
- **Resumo da admissão e dados da ficha** além da identificação mínima: CPF, endereço, contatos, quarto, nascimento, idade, diagnósticos, alergias, exame físico, grau de dependência e anexos.
- **Gráficos** de qualquer tipo, inclusive tendência de variáveis no PDF (o termo exclui gráficos adicionais; a evolução das variáveis é a etapa 2 da 015, ainda sem acordo com o cliente).
- **Adesão por medicamento em porcentagem** e indicadores coletivos da RDC 502 (quedas com lesão, lesão por pressão, desidratação, desnutrição): são relatórios institucionais, outra entrega.
- **Categorias novas de omissão de dose** (recusa do residente, dose retida pela equipe, medicamento em falta): o relatório mostra o motivo como a 017 o grava hoje.
- **Upload de logo** ou edição do cabeçalho pelo gestor: a logo e o nome vêm da configuração da implantação.
- Número de prontuário, carimbo ou COREN: não existem no cadastro de contas nem na ficha.
- Guardar os PDFs gerados, enviá-los por e-mail ou WhatsApp, assinatura digital ou carimbo de tempo.
- Valores em reais, preço e qualquer total financeiro de materiais (o fechamento do mês da 018 continua sendo o lugar do valor).
- Atividades pontuais canceladas, usos de material anulados, versões intermediárias de uma correção (só a vigente e a nota do anterior imediato) e o histórico de alterações cadastrais da ficha.
- Busca textual, filtros por autor ou horário e comparação entre períodos.
- Uso dos dados como contexto de IA (exige ADR de LGPD antes).
- Alterar, corrigir ou apagar qualquer registro a partir destas telas: é só leitura.
- Notificação, lembrete ou geração agendada de relatórios.

## Clarifications

### Sessão 2026-12-23 (primeira versão)

- Q: Quem consulta o relatório e gera o PDF? → A: Gestor e enfermeiro. O cuidador não tem a aba nem a rota.
- Q: Como o período é escolhido? → A: Intervalo livre (inicial e final, inclusive), até 93 dias. *(Atalhos ampliados na sessão 2.)*
- Q: Como as correções aparecem? → A: Valor vigente com a marca "corrigido" e uma nota curta com o valor anterior, o autor da correção e o instante. O detalhe completo segue em Logs.
- Q: O PDF mostra valores em reais dos materiais? → A: Não, só quantidades. O valor é custo interno da casa (018) e o documento pode sair dela.
- Q: O que entra na tela? → A: Uma prévia do mesmo conteúdo do PDF: o que se vê na tela é o que sai no papel.
- Q: O "painel simples" do termo é coberto pela Visão geral da 014? → A: Sim. Nenhum painel novo nesta entrega.
- Q: O PDF respeita a visibilidade de campos por perfil (006)? → A: A identificação é mínima e fixa (só o que a 006 sempre mostra). Nenhum outro campo da ficha entra, para o documento ser igual para quem gera.
- Q: O PDF é guardado? → A: Não. É gerado na hora a partir dos registros, que são só de anexar. A geração fica em Logs.
- Q: E o residente arquivado? → A: Gera normalmente, com a indicação "arquivado".
- ~~Q: Como o PDF organiza o período? → A: Por seção e, dentro dela, por dia.~~ *Substituída na sessão 2 pela estrutura em blocos.*
- ~~Q: O que mostrar dos atendimentos sem registro? → A: Não entram.~~ *Substituída na sessão 2: nas grades e nos destaques, "sem registro" aparece.*

### Sessão 2026-12-23 (sessão 2: revisão pelos papéis da casa, protótipo e mercado)

- Q: O protótipo propõe 4 modelos e o termo limita a um. Como estruturar? → A: Um único PDF, com o visual do protótipo organizado em blocos (medições, cuidados, medicamentos, materiais).
- Q: Folhas em branco ou campos editáveis antes de imprimir? → A: Não. Só dados registrados.
- Q: O resumo da admissão entra? → A: Não nesta feature. A identificação continua mínima.
- Q: Como se chega ao relatório pelo menu? → A: Página "Relatórios" com busca do residente, período e blocos, com a mesma prévia e o mesmo PDF da aba do perfil.
- Q: Quais colunas na tabela de medições? → A: As variáveis numéricas (015) com ao menos um valor no período, na ordem do catálogo, com a pressão sistólica e a diastólica juntas numa coluna "PA". Nada fixo no código.
- Q: Grade e/ou detalhamento de medicamentos? → A: Grade por quinzena (medicamento × horário × dia) mais o detalhamento só das exceções (não administradas, sem registro, corrigidas, "se necessário").
- Q: Como tratar rubricas e assinatura? → A: Iniciais nas células e linhas, legenda de autores no fim (iniciais, nome, perfil), sem COREN, e uma linha em branco "Responsável / assinatura".
- Q: De onde vêm o nome e a logo do cabeçalho? → A: Da configuração institucional da implantação (ADR-012), sem upload nesta feature. Sem logo configurada, só o nome.
- Q: Quais práticas de mercado entram? → A: Destaques do período na primeira página, resumo numérico das medições e lista de medicamentos vigentes. Adesão em porcentagem fica fora.
- Q: Gráficos de tendência? → A: Não. Só números.
- Q: Quem gera escolhe os blocos? → A: Sim. Desmarca blocos, todos marcados por padrão, e o cabeçalho lista os incluídos. A escolha vai para Logs.
- Q: Atalhos e limite do período? → A: "Hoje", "Ontem", "Últimos 7 dias" (padrão), "Este mês", "Mês passado"; intervalo livre até 93 dias.
- Q: Dose prevista e vencida sem registro na grade? → A: Célula "SR" (sem registro) quando a janela de registro já fechou. Vazio só quando não havia dose. Os destaques contam as SR.
- Q: Formato do bloco de cuidados? → A: Grade cuidado × dia (R/N/SR com iniciais) mais tabela dos registros descritivos.
- Q: Nome? → A: "Relatórios" no menu e "Relatório" na aba do perfil.
- Q: Nova feature ou revisão da 019? → A: Reescrever a 019, mantendo a pasta e o histórico de decisões.

### Sessão 2026-12-23 (sessão 3: os dados e os campos existem?)

- Q: O sistema grava tudo o que o relatório mostra? → A: Quase tudo. Faltavam: o "SR" em dia sem Rotina gerada (o sistema só gera ontem e hoje sob demanda), a grade de medicamento fora da Rotina, a hora em que a dose foi dada na tabela e o subtítulo inventado no cabeçalho. Corrigido: coluna **RNG**, tabela "Registrados fora da Rotina", coluna "Dada às" e cabeçalho só com nome e logo.
- Q: Existem os campos para preencher tudo? → A: Os que cabem no catálogo foram pré-configurados (`scripts/dev/preconfigure_care_fields.py`). Os que exigem código viraram a feature 020: prontuário, registro profissional, dose aplicada, motivo categorizado, avaliação de enfermagem e plantões.
- Q: Como o relatório usa a 020? → A: Prontuário no cabeçalho, no perfil e na busca; registro profissional em "Gerado por" e na legenda de autores; dose aplicada na célula da grade; motivo categorizado nos destaques e no detalhamento; medições da avaliação de enfermagem na tabela de Medições; e o atalho "Plantão" no período.

### Sessão 2026-12-27 (aprovação do protótipo)

- Q: O protótipo `.docs/prototipos/relatorio-residente/` (sessão 3) está aprovado? → A: Sim, aprovado pelo usuário em 2026-12-27, junto com o da 020. A aprovação do cliente (termo §8 item 9) continua pendente antes da produção.
- Q: A nota da dose não administrada (020) fica opcional fora de "Retida" e "Outro"? → A: Não, continua obrigatória em todos os motivos; o detalhamento das exceções sempre traz a nota.

## User Scenarios & Testing

### User Story 1 - Ver o relatório do período na tela, pelo perfil ou pelo menu (Priority: P1)

A enfermeira prepara a consulta médica da Dona Cida. Abre "Relatórios" no menu, busca "Cida", escolhe "Últimos 7 dias" e vê primeiro os destaques: dois valores de temperatura acima da faixa, uma dose não administrada com o motivo e um banho sem registro. Abaixo vêm as medições, a grade de cuidados, os medicamentos vigentes e a grade de doses, e os materiais. Pelo perfil, a aba "Relatório" mostra o mesmo conteúdo, sem precisar buscar.

**Independent Test:** Com só esta história, gestor e enfermeiro escolhem um residente e um período, pelo menu ou pela aba, e veem a prévia completa em blocos, com destaques e resumos do período inteiro. O cuidador não vê a aba, e o item do menu não lhe dá acesso.

**Acceptance Scenarios:**

1. **Given** um residente com cuidados, doses e usos de material nos últimos 7 dias, **When** a enfermeira abre a aba "Relatório", **Then** o período padrão é "Últimos 7 dias" e a prévia mostra, nesta ordem, Destaques, Medições, Cuidados, Medicamentos e Materiais.
2. **Given** a página "Relatórios" do menu, **When** a enfermeira busca e escolhe um residente, **Then** vê exatamente a mesma prévia que a aba do perfil mostra para o mesmo período e os mesmos blocos.
3. **Given** a busca da página "Relatórios", **When** o residente procurado está arquivado, **Then** ele pode ser encontrado e escolhido, identificado como "arquivado".
4. **Given** a prévia aberta, **When** a enfermeira escolhe "Mês passado", "Hoje" ou "Ontem", **Then** a prévia mostra só aquele período, e destaques e resumos contam o período inteiro.
5. **Given** uma data inicial depois da final, um intervalo de 94 dias ou uma data futura, **When** se tenta aplicar, **Then** o sistema recusa com mensagem clara e mantém o período anterior.
6. **Given** o módulo de materiais desligado, **When** a prévia abre, **Then** não há bloco Materiais nem opção de marcá-lo, e os outros blocos seguem iguais.
7. **Given** o perfil cuidador, **When** abre o perfil do residente, o menu ou chama as rotas do relatório, **Then** não vê a aba, o item do menu não leva à página e o servidor recusa.
8. **Given** um período sem nenhum registro, **When** a prévia carrega, **Then** mostra "Nenhum registro neste período" sem erro.

### User Story 2 - Baixar o PDF individual (Priority: P1)

Para a consulta, a enfermeira baixa o PDF e entrega impresso ou pelo celular. O documento tem a logo e o nome da casa, o residente, o período, os blocos incluídos e tudo o que foi registrado, com as exceções na primeira página.

**Independent Test:** Com as histórias 1 e 2, "Baixar PDF" gera, para o residente, o período e os blocos escolhidos, um arquivo A4 no modelo aprovado, com o mesmo conteúdo, as mesmas marcas e os mesmos totais da prévia, sem guardar o arquivo no sistema.

**Acceptance Scenarios:**

1. **Given** a prévia de um período, **When** a enfermeira toca em "Baixar PDF", **Then** o navegador baixa um arquivo com nome e logo da instituição, nome do residente, período, blocos incluídos, instante e autor da geração, os blocos, a legenda de autores, a linha de assinatura, "Página x de y", aviso de confidencialidade e nota de autoria eletrônica.
2. **Given** o mesmo residente, período e blocos, **When** se compara o PDF à prévia, **Then** as linhas, as células, a ordem, as marcas e os totais são idênticos.
3. **Given** a geração em andamento, **When** ela demora, **Then** a tela mostra o progresso e o botão fica indisponível, sem gerar duas vezes.
4. **Given** um erro na geração, **When** o servidor falha, **Then** a tela informa o erro com a opção de tentar de novo, sem baixar arquivo quebrado.
5. **Given** o PDF gerado, **When** o servidor responde, **Then** a resposta não é guardada em cache e nenhum arquivo novo fica gravado no armazenamento.
6. **Given** um período de 93 dias com muitos registros, **When** o PDF é gerado, **Then** o documento sai completo, com as grades divididas por quinzena e as tabelas em várias páginas, sem texto cortado.
7. **Given** o PDF impresso em preto e branco, **When** é lido, **Then** as marcas "corrigido", "não realizado", "não administrado", "sem registro" e "fora da faixa" continuam distinguíveis por texto ou símbolo, não só por cor.
8. **Given** a instituição sem logo configurada, **When** o PDF é gerado, **Then** o cabeçalho traz só o nome, sem espaço quebrado.

### User Story 3 - Grades, medições e destaques fiéis ao registro (Priority: P1)

A enfermeira corrigiu uma temperatura lançada errada. No relatório, a linha mostra o valor certo com a marca "corrigido" e uma nota: "antes 38,2 °C, corrigido por Ana em 12/12 às 15:40". Na grade de medicamentos, a dose das 20h de terça aparece "SR" porque ninguém registrou e o prazo de registro já fechou, e essa falta também está nos destaques.

**Independent Test:** Com um conjunto fictício de registros corrigidos, não realizados, sem registro, fora da faixa e "se necessário", a prévia e o PDF mostram cada situação exatamente como foi gravada, com autor e instante, nas grades, nas tabelas, nos resumos e nos destaques.

**Acceptance Scenarios:**

1. **Given** um cuidado corrigido, **When** o relatório é aberto, **Then** a linha (ou célula) mostra o valor vigente, a marca "corrigido" e a nota com valor anterior, autor da correção e instante.
2. **Given** uma dose corrigida de "Administrado" para "Não administrado", **When** o relatório é aberto, **Then** a célula da grade mostra "não administrado", e o detalhamento traz o motivo, a marca e a nota do anterior.
3. **Given** um uso de material corrigido de 1 para 2 unidades, **When** o relatório é aberto, **Then** a linha mostra 2 com a marca e a nota, e o total do material soma 2.
4. **Given** um cuidado ou uma dose prevista cuja janela de registro já fechou sem registro, **When** o relatório é aberto, **Then** a célula da grade mostra "SR" e o item aparece nos destaques. Se a janela ainda está aberta (hoje ou ontem), a célula mostra "em aberto", que não entra nos destaques.
5. **Given** um valor fora da faixa da variável na época, **When** o relatório é aberto, **Then** a tabela de medições marca o valor, o resumo conta "fora da faixa" com a faixa que valia, e os destaques o listam, mesmo que a faixa tenha mudado depois.
6. **Given** temperaturas de 36,1, 36,8 e 38,0 no período, **When** o resumo das medições é aberto, **Then** mostra 3 medições, mínimo 36,1, máximo 38,0, a média, a última (pela data e hora da medição) e a quantidade fora da faixa.
7. **Given** um medicamento cuja dose foi trocada no meio do período, **When** o relatório é aberto, **Then** a grade e o detalhamento mostram o nome, a concentração e a dose da época de cada registro, e a lista de vigentes mostra os do último dia do período.
8. **Given** uma dose "se necessário" dada, **When** o relatório é aberto, **Then** ela aparece no detalhamento com o horário informado e nos destaques, sem criar célula "SR" nos dias em que não foi dada.
9. **Given** um uso de material anulado ou uma atividade pontual cancelada, **When** o relatório é aberto, **Then** não aparece em nenhum bloco nem nos totais.
10. **Given** uma intercorrência registrada num atendimento, **When** o relatório é aberto, **Then** ela aparece nos registros descritivos e nos destaques, com dia, hora e autor.

### User Story 4 - Escolher os blocos (Priority: P2)

Para o médico, a enfermeira desmarca Cuidados e Materiais e baixa só Medições e Medicamentos. O cabeçalho do documento diz quais blocos ele contém, para ninguém achar que está completo.

**Independent Test:** Desmarcar blocos muda a prévia e o PDF juntos, os destaques passam a considerar só os blocos incluídos, e o cabeçalho e o evento em Logs registram a escolha.

**Acceptance Scenarios:**

1. **Given** todos os blocos marcados por padrão, **When** a enfermeira desmarca Cuidados e Materiais, **Then** a prévia e o PDF deixam de ter esses blocos e os destaques não trazem itens deles.
2. **Given** blocos desmarcados, **When** o PDF é gerado, **Then** o cabeçalho lista os blocos incluídos, e o evento em Logs registra a mesma lista.
3. **Given** todos os blocos desmarcados, **When** se tenta gerar, **Then** o sistema pede ao menos um bloco e não gera.

### User Story 5 - Acesso restrito, sem dinheiro e com rastro da geração (Priority: P2)

O gestor confere em Logs quem gerou o PDF de qual residente, de qual período e com quais blocos. Nenhum documento traz preço, valor nem dados da ficha.

**Independent Test:** O servidor recusa o cuidador na consulta e no PDF, nenhuma resposta traz reais nem campos da ficha, e cada PDF gerado deixa um evento em Logs.

**Acceptance Scenarios:**

1. **Given** o perfil cuidador, **When** chama a consulta, a busca ou o PDF, **Then** o servidor recusa antes de ler o corpo, e nada é gerado.
2. **Given** materiais com preço, **When** a prévia e o PDF são gerados, **Then** nenhum deles contém preço unitário, valor ou total em reais.
3. **Given** um residente com CPF, endereço, quarto, nascimento, alergias e diagnósticos preenchidos, **When** o PDF é gerado, **Then** só o nome (e o que o protótipo aprovar como identificação mínima) aparece.
4. **Given** um PDF gerado, **When** o gestor abre Logs, **Then** vê o evento "Gerou o relatório em PDF" com autor, instante, residente, período e blocos.
5. **Given** o módulo desligado, **When** o perfil e o menu abrem, **Then** a aba não aparece, o menu fica exatamente como hoje (item "Histórico" desabilitado), as rotas recusam e Logs não mostra eventos de geração.

### Edge Cases

- **Dia de cada registro:** o atendimento e a dose prevista pertencem ao dia **previsto** na Rotina. A dose "se necessário" pertence ao dia em que foi dada. O uso de material pertence ao dia em que **foi usado**. Tudo no fuso da casa. Um atendimento previsto às 23:30 e registrado às 00:10 do dia seguinte fica no dia previsto.
- **Limites do período:** a data inicial e a final entram inteiras (00:00 a 23:59:59 no fuso da casa). Registros feitos depois do fim do período, de dias que estão dentro dele, entram.
- **"SR", "em aberto" e "RNG":** uma célula só vira "SR" quando a janela de registro da 012 já fechou. Antes disso ela fica "em aberto", que não é exceção. O sistema só gera as tarefas de ontem e de hoje sob demanda; um dia em que ninguém abriu a Rotina a tempo fica "não gerado" e não tem tarefas, então a coluna inteira é marcada **RNG** e os destaques avisam. A pausa geral da Rotina também não vira "SR".
- **Plantão que vira a meia-noite:** o "Noturno de 22/12" vai de 22/12 às 19:00 a 23/12 às 07:00; a grade mostra as duas datas, só com as células dentro da janela.
- **Medicamento fora da Rotina:** sem horário na Rotina, não há grade nem "SR"; só o que foi registrado.
- **Medicamento de dose variável:** a célula traz a dose aplicada; um registro antigo, de antes da 020, mostra só "A".
- **Dose "se necessário" e atividade pontual:** "se necessário" nunca gera "SR". Atividades pontuais aparecem na grade numa linha própria ("pontual"), só nos dias em que existem.
- **Correção que muda o dia:** o registro conta no dia vigente, com a nota do anterior.
- **Módulo desligado depois de gravar:** os registros continuam gravados, mas o bloco some da prévia, do PDF e da escolha de blocos enquanto o módulo estiver desligado.
- **Modelo de cuidado versionado:** as linhas mostram os rótulos e as unidades da versão do modelo que valia no atendimento. Mudar a faixa de uma variável não reescreve alertas antigos.
- **Variável numérica sem nenhum valor no período:** não vira coluna nem entra no resumo. Muitas variáveis numéricas: a tabela continua em mais de uma faixa de colunas, sem cortar.
- **Pressão arterial:** sistólica e diastólica do mesmo atendimento aparecem juntas como "PA" (por exemplo, "120/80"). Se só uma foi medida, aparece só ela, com o rótulo.
- **Grade em período longo:** a grade é dividida por quinzena (1–15 e 16–fim do mês, ou trechos de até 16 dias quando o período não começa no dia 1º), com dias da semana no cabeçalho.
- **Muitos horários do mesmo cuidado ou medicamento:** cada horário é uma linha da grade. Linhas que não tiveram nenhuma tarefa no trecho mostrado não aparecem.
- **Medicamento que começa ou termina no meio do período:** as células fora da vigência ficam vazias, não "SR".
- **Iniciais repetidas:** duas pessoas com as mesmas iniciais ganham um sufixo que as distingue (por exemplo, "AS" e "AS2"), igual na grade e na legenda.
- **Seção sem registro:** mostra "Nenhum registro no período". Destaques vazios mostram "Nenhuma exceção registrada no período".
- **Residente arquivado:** gera normalmente e o cabeçalho indica "arquivado". Período anterior ao cadastro mostra "Nenhum registro neste período".
- **Nome muito longo, observação longa e muitos campos num atendimento:** o texto quebra de linha, nunca é cortado nem sai da página.
- **Nome do arquivo:** sem acentos, espaços nem caracteres inválidos (por exemplo `relatorio-maria-da-silva-2026-12-01-2026-12-07.pdf`).
- **Registros entrando durante a geração:** o documento reflete um instante único (o da geração, impresso no cabeçalho). Nada muda no meio.
- **Sessão expirada durante a geração:** a tela leva ao login e não baixa arquivo parcial.
- **Texto a 200% e celular de 390 px:** a aba e a página funcionam sem perda de conteúdo (as grades rolam na horizontal dentro do bloco). O PDF é baixado e aberto pelo leitor do aparelho.
- **Dois cliques em "Baixar PDF":** gera uma vez.
- **Módulo único ligado:** com só Materiais, ou só Cuidados, a aba e a página existem e mostram só esses blocos (Medições depende de Cuidados).

## Requirements

### Functional Requirements

**Acesso, entradas e módulo**

- **FR-001:** O sistema DEVE permitir que **gestor e enfermeiro** vejam o relatório e gerem o PDF de um residente. O servidor DEVE recusar o cuidador na consulta, na busca e no PDF, antes de ler o corpo da requisição.
- **FR-002:** O perfil do residente DEVE ter a aba **"Relatório"** só para gestor e enfermeiro e só quando ao menos um dos módulos de cuidados, medicação ou materiais estiver ligado.
- **FR-003:** O menu DEVE trocar o item desabilitado "Histórico" por **"Relatórios"**, que leva a uma página onde se busca o residente (ativos e arquivados, por nome) e se vê a mesma prévia e o mesmo PDF da aba. Para o cuidador, o item DEVE seguir o padrão do item "Materiais" da 018 (visível e indisponível) e a rota DEVE recusar.
- **FR-004:** O módulo DEVE ser ligável por configuração, ligado na prévia e desligado em produção. Sem banco e sem injeção, fica desligado (assim os contratos antigos rodam). Com ele desligado, a aba, a página, as rotas e os eventos de Logs NÃO DEVEM existir, e o menu e as telas DEVEM ficar exatamente como hoje.

**Período e blocos**

- **FR-005:** O período DEVE ser definido por data inicial e final, inclusive, em dias do fuso da casa, de no máximo **93 dias**, sem data final no futuro, com os atalhos "Hoje", "Ontem", "Últimos 7 dias" (padrão), "Este mês", "Mês passado" e, quando houver plantões configurados (020), **"Plantão"**: escolhe-se o dia em que o plantão começa e o plantão, e entram os registros previstos (ou feitos, para materiais e doses sem horário) dentro da janela dele, inclusive depois da meia-noite.
- **FR-006:** O servidor DEVE recusar período invertido, acima de 93 dias, com data final no futuro ou com data inválida, com mensagem clara e sem expor detalhe técnico.
- **FR-007:** Quem gera DEVE poder desmarcar blocos (Destaques, Medições, Cuidados, Medicamentos, Materiais). Todos os blocos dos módulos ligados vêm marcados, e ao menos um bloco de conteúdo DEVE ficar marcado. Os destaques DEVEM considerar só os blocos incluídos, e o cabeçalho do documento DEVE listar os blocos incluídos.

**Conteúdo dos blocos**

- **FR-008 (Destaques):** O bloco DEVE começar pelas contagens do período (cuidados realizados, não realizados, sem registro e em aberto; doses administradas, não administradas, sem registro, em aberto e "se necessário"; materiais usados) e listar, em ordem de dia e hora, as exceções dos blocos incluídos: valores fora da faixa (com a faixa da época), cuidados não realizados (com o motivo), cuidados e doses "SR", doses não administradas (com o motivo categorizado da 020 e a nota), doses "se necessário" dadas, intercorrências registradas e os **dias com Rotina não gerada**. Cada item DEVE ter dia, hora, o que foi e quem registrou. Itens "em aberto" NÃO DEVEM entrar.
- **FR-009 (Medições):** O bloco DEVE ter (a) um resumo por variável numérica com ao menos um valor no período: número de medições, mínimo, máximo, média, última e quantidade fora da faixa; e (b) uma tabela cronológica com uma linha por atendimento ou **avaliação de enfermagem (020)** que mediu alguma variável numérica, com colunas de data, hora, cada variável numérica medida (na ordem do catálogo, com unidade, e sistólica e diastólica juntas como "PA"), observação (a avaliação aparece como origem) e iniciais do autor. Os valores fora da faixa DEVEM ser marcados; variável sem faixa (como o peso) não tem marca. As colunas NÃO DEVEM ser fixas no código.
- **FR-010 (Cuidados, grade):** O bloco DEVE ter uma grade com uma linha por cuidado e horário previsto que teve tarefa no trecho (atividades pontuais numa linha própria) e uma coluna por dia do trecho, dividida por quinzena. Cada célula mostra **R** (realizado), **N** (não realizado), **SR** (sem registro, janela fechada) ou "em aberto", com as iniciais de quem registrou, e a marca de correção quando houver. Uma célula sem tarefa prevista fica vazia. Um dia em que a Rotina **não foi gerada** DEVE ter a coluna marcada **RNG** (Rotina não gerada), nunca "SR".
- **FR-011 (Cuidados, registros descritivos):** Depois da grade, o bloco DEVE listar, por dia e hora, cada atendimento registrado com campos não numéricos ou observação: cuidado, situação, cada campo com rótulo e valor da versão que valia no atendimento, observação, motivo (no não realizado) e autor.
- **FR-012 (Medicamentos, vigentes):** O bloco DEVE começar pela lista dos medicamentos vigentes no último dia do período: nome, concentração, forma, via, dose, horários (ou "se necessário") e início e fim da vigência.
- **FR-013 (Medicamentos, grade):** O bloco DEVE ter uma grade com uma linha por medicamento de horário **que está na Rotina** e horário previsto, e uma coluna por dia, dividida por quinzena. Cada célula mostra **A** (administrado), **NA** (não administrado), **SR**, "em aberto" ou **RNG**, com as iniciais e a marca de correção. No medicamento de dose variável (020), a célula DEVE mostrar a dose aplicada com a unidade (por exemplo, "4 UI"). Os dados de cada linha DEVEM ser os da época dos registros: uma troca de dose no meio do período abre uma nova linha a partir da troca.
- **FR-014 (Medicamentos, detalhamento):** Depois da grade, o bloco DEVE detalhar só as exceções: doses não administradas, "SR", corrigidas e "se necessário", com dia, hora prevista (ou "se necessário"), **hora em que foi dada**, medicamento com nome, concentração, forma, via e dose da época (e a dose aplicada, na dose variável), situação, motivo categorizado e nota, e autor.
- **FR-014a (Medicamentos fora da Rotina):** Medicamento de horário que não está na Rotina (017, `in_routine` falso) NÃO DEVE ter grade nem "SR". O bloco DEVE listar só as administrações registradas dele, por dia (hora e iniciais), numa tabela própria "Registrados fora da Rotina".
- **FR-015 (Materiais):** O bloco DEVE trazer o total do período por material, em quantidade e unidade, e os usos vigentes (não anulados) por dia, com hora, material, quantidade e iniciais. Nenhum preço, valor ou total em reais DEVE aparecer na prévia nem no PDF, para nenhum perfil.
- **FR-016 (Autoria):** As células e linhas DEVEM identificar o autor por iniciais, únicas no documento. O documento DEVE terminar com a legenda de autores (iniciais, nome completo, perfil e **registro profissional** copiado no registro, da 020, quando houver) e uma linha em branco "Responsável / assinatura".
- **FR-017 (Correções):** Toda linha ou célula corrigida DEVE mostrar o valor vigente, a marca "corrigido" e uma nota com o valor anterior imediato, o autor da correção e o instante, na prévia e no PDF.
- **FR-018 (Exclusões):** Atividades pontuais canceladas, usos de material anulados e o histórico de alterações cadastrais da ficha NÃO DEVEM aparecer. Dias em que a Rotina não gerou tarefas NÃO DEVEM virar "SR".
- **FR-019 (Dia):** Cada registro DEVE pertencer ao dia definido nos Edge Cases, no fuso da casa, inclusive nas viradas de dia e de mês.

**Prévia na tela**

- **FR-020:** A prévia DEVE mostrar os mesmos blocos, linhas, células, marcas e totais do PDF, na mesma ordem. Ela PODE carregar os blocos longos por partes (por quinzena ou por página), mas destaques, resumos e totais DEVEM contar o período inteiro.
- **FR-021:** Abaixo de 768 px, a prévia DEVE caber na largura sem perda de conteúdo: as grades rolam na horizontal dentro do próprio bloco, e o restante quebra em linhas.

**PDF**

- **FR-022:** O sistema DEVE gerar **um único modelo** de PDF em A4 com: nome e logo da instituição (da configuração institucional, sem texto além do nome; sem logo, só o nome), nome e **número de prontuário** do residente, a indicação "arquivado" quando for o caso, o período (ou o plantão), os blocos incluídos, o instante e o autor da geração (com o registro profissional, quando houver), os blocos, a legenda de autores e a linha de assinatura. O rodapé de cada página DEVE ter "Página x de y", o aviso de confidencialidade ("contém dados de saúde") e uma nota de autoria eletrônica (registros feitos com login individual). As grades PODEM sair em páginas paisagem no mesmo arquivo, conforme o protótipo aprovado.
- **FR-023:** O PDF DEVE ter exatamente o conteúdo da prévia para o mesmo residente, período e blocos, lido de um único instante.
- **FR-024:** A identificação do residente DEVE se limitar ao que a 006 e a 020 sempre mostram a todos os perfis: o nome e o número de prontuário (a foto só se o protótipo aprovar). CPF, endereço, contatos, quarto, nascimento, idade, diagnósticos, alergias, avaliações de enfermagem e anexos NÃO DEVEM entrar, por nenhum perfil de quem gera.
- **FR-025:** O PDF DEVE ser legível impresso em preto e branco: as marcas DEVEM ser distinguíveis por texto ou símbolo, não só por cor, e uma legenda das siglas (R, N, A, NA, SR, "em aberto", "corrigido", "fora da faixa") DEVE acompanhar as grades. Os acentos DEVEM sair corretos, o texto DEVE ser selecionável, e nenhum texto pode ser cortado nem sair da página.
- **FR-026:** O PDF DEVE ser gerado **na hora** a partir dos registros e NÃO DEVE ser guardado no sistema. A resposta DEVE ser sem cache, e o nome do arquivo DEVE ser seguro (sem acento, espaço ou caractere inválido).
- **FR-027:** A tela DEVE mostrar o progresso enquanto o PDF é gerado, impedir a geração dupla e informar o erro com opção de tentar de novo, sem baixar arquivo parcial.

**Rastro, leitura e consistência**

- **FR-028:** Cada PDF gerado DEVE aparecer em Configurações › Logs para o gestor, com autor, instante, residente, período e blocos, e ficar oculto com o módulo desligado.
- **FR-029:** A feature DEVE ser **somente leitura**: não altera, corrige nem apaga registro nenhum, e não grava dado clínico novo. O relatório DEVE ser lido pelos mesmos pontos que já aplicam "registro vigente" (nunca por soma digitada), e "SR" DEVE seguir a mesma regra de janela de registro da Rotina (012).
- **FR-030:** A leitura DEVE respeitar residente e módulo: um residente inexistente responde como não encontrado, e um módulo desligado omite o bloco.
- **FR-031:** Nenhuma tela, rótulo, coluna ou conteúdo do PDF DEVE fixar nome, marca, variáveis ou fuso de uma casa (constitution 1.3.0, ADR-012).

### Key Entities

- **Relatório do período:** a consulta que reúne, para um residente, um intervalo de dias e um conjunto de blocos, os registros de cuidados, medicação e materiais, com destaques, resumos e correções marcadas. Não é uma entidade gravada: é leitura dos registros existentes.
- **Bloco:** parte do documento (Destaques, Medições, Cuidados, Medicamentos, Materiais), incluída ou não por escolha de quem gera e pelos módulos ligados.
- **Exceção (destaque):** um item que merece atenção: fora da faixa, não realizado, não administrado, sem registro, "se necessário" dado ou intercorrência.
- **Célula de grade:** a situação de uma tarefa prevista (cuidado ou dose) num dia: R/A, N/NA, SR, "em aberto" ou vazia, com as iniciais e a marca de correção.
- **Resumo de variável:** contagem, mínimo, máximo, média, última e fora da faixa de uma variável numérica no período.
- **Autor no documento:** iniciais únicas, nome completo e perfil, listados na legenda.
- **Documento PDF:** o arquivo gerado na hora, com o mesmo conteúdo da prévia. Não é guardado.
- **Evento de geração:** o rastro em Logs de quem gerou, quando, de qual residente, de qual período e com quais blocos. É o único dado que esta feature grava, e não é clínico.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Da aba aberta até o PDF baixado, para "Últimos 7 dias" ou "Este mês", o gestor ou a enfermeira precisa de até 3 toques e 15 segundos num celular de 390 px, num residente de carga típica. Pelo menu, até 5 toques (busca incluída).
- **SC-002:** A prévia de 31 dias de um residente de carga típica mostra os destaques e o primeiro bloco em até 2 segundos (a medir no plano).
- **SC-003:** O PDF de 31 dias sai em até 10 segundos, e o de 93 dias em até 30 segundos (a medir no plano).
- **SC-004:** Num conjunto de teste com registros nas bordas (início e fim do período, virada de dia e de mês, "se necessário", correções, dose trocada no meio, faixa mudada depois, janela ainda aberta, pausa da Rotina), 100% das células, linhas, resumos e destaques da prévia e do PDF batem com os registros gravados e entre si.
- **SC-005:** 100% das linhas e células corrigidas mostram a marca e a nota completa (anterior, autor, instante). Nenhum uso anulado, pontual cancelado ou dia não gerado aparece, e nenhum "em aberto" vira "SR".
- **SC-006:** Nenhuma resposta da consulta nem o PDF contém preço, valor em reais ou campo da ficha além da identificação aprovada. O cuidador é recusado pelo servidor na consulta, na busca e no PDF, verificado em teste.
- **SC-007:** Cada PDF gerado deixa exatamente um evento em Logs, com os blocos escolhidos, e nenhum arquivo novo fica gravado no armazenamento.
- **SC-008:** O PDF impresso em A4, em preto e branco, mantém legíveis e distinguíveis todas as marcas e siglas, sem texto cortado, inclusive com nome de 80 caracteres, observações longas, 12 variáveis numéricas e 10 medicamentos com 4 horários.
- **SC-009:** Com o módulo desligado, o menu, as telas existentes e os contratos travados das features 001 a 018 continuam iguais e passando.
- **SC-010:** A aba e a página são verificadas em 390 e 1440 px, com texto a 200% sem perda de conteúdo e alvos de toque de pelo menos 44 px.
- **SC-011:** O protótipo novo do PDF e das telas é aprovado pelo usuário antes de qualquer código, e a versão final é registrada como aprovada pelo cliente (termo §8 item 9) antes da produção.

## Assumptions

- O termo v1.1 e o contrato v2.2 continuam minutas sem aceite registrado. A spec segue o texto atual: **um modelo** de PDF individual. Os modelos do protótipo viram blocos desse modelo, e isso deve ser explicado ao cliente na aprovação do modelo. O contrato fala em "consumo de fraldas"; o PDF traz **todos os materiais**, por quantidade, como a 018 generalizou.
- O protótipo recebido é de preenchimento manual e foi derivado dos papéis da casa. Ele não é o modelo aprovado; o protótipo novo, com dados fictícios e lido do sistema, é que passa pelo portão.
- **Os anexos de `.docs/relatorios/` têm dados reais de saúde** de residentes identificados. Eles não devem ser commitados nem usados em protótipos ou testes. O protótipo novo usa só dados fictícios.
- Os três perfis da 004 continuam fixos. "Quem gera" é o mesmo conjunto que cadastra medicamentos e materiais (gestor e enfermeiro). O item do menu segue para o cuidador o padrão já aprovado na 018 (visível e indisponível).
- **A consulta na tela não é registrada em Logs; só a geração do PDF é.** Registrar também cada consulta de dado de saúde é uma decisão de LGPD maior, que fica para a prontidão para dados reais. Se o cliente quiser, entra como ajuste.
- **"SR" muda a decisão anterior** de não mostrar atendimentos sem registro. Nas grades, uma célula vazia seria ambígua, e o papel da casa já usa "SR". A regra é a janela de registro da 012, para nunca marcar como falta o que ainda pode ser registrado.
- **Intercorrências** são os valores preenchidos na variável de intercorrências do catálogo (015, semeada como variável pronta) ou nos campos ligados a ela. A regra exata de reconhecimento (por variável e não por rótulo) é do `sdd-plan`, sem fixar texto da casa.
- O **motivo** de dose não administrada e de cuidado não realizado aparece como a 017 e a 012 o gravam hoje. Separar "recusa", "retida" e "em falta" (prática de mercado) exigiria mudar a 017 e fica para outra entrega.
- O **resumo das medições** é um número, não um diagnóstico: média e extremos usam os valores vigentes, sem ponderar. A "última" é a de data e hora de medição mais recente.
- **Medicamentos vigentes** são os que valem no último dia do período, pela regra de vigência da 017 (inclusive a troca com data futura, `inUseUntil`).
- **A foto do residente fica de fora por padrão**: o protótipo mostra o cabeçalho sem foto, e ela entra só se o usuário e o cliente aprovarem ali.
- **Quarto, nascimento, idade e alergias ficam fora** porque a 006 pode escondê-los por perfil e o documento é um só. Alergias são úteis para o médico (prática de mercado), mas incluí-las exige reabrir a regra de identificação e a LGPD. Fica como pedido possível do cliente.
- A **logo** vem da configuração institucional da implantação (ADR-012). Se hoje só existir a marca do site público, o `sdd-plan` decide se reaproveita esse arquivo ou cria uma chave de configuração própria.
- A **nota de autoria eletrônica** registra que cada lançamento foi feito com login individual. A redação final sai no protótipo, sem afirmar valor legal que o sistema não garante (não é assinatura digital certificada).
- O limite de **93 dias** protege a leitura e o tamanho do arquivo. É um valor inicial, ajustável no plano, e não uma regra do contrato.
- O dia de um atendimento é o **dia previsto** na Rotina, não o do registro: o relatório fica igual ao que a equipe via na Rotina.
- Os campos de cada cuidado saem com o rótulo e a unidade **da versão do modelo da época**, pela leitura que a 015 já fornece. A feature não reinterpreta nem recalcula alertas.
- A nota de correção traz **só o valor imediatamente anterior** à vigente quando há correções em cadeia; o encadeamento completo fica em Logs.
- O PDF é gerado por quem pede, na hora, e o instante de leitura é único. Não há fila nem trabalho em segundo plano nesta entrega.
- A tela e o PDF usam os mesmos dados e a mesma regra de leitura, para nunca divergirem.
- Indicadores coletivos da RDC 502 (quedas com lesão, lesão por pressão etc.) não são registrados de forma estruturada hoje e são relatórios institucionais. Ficam como ideia futura.
- Usar esses dados como contexto de IA continua exigindo ADR de LGPD antes.

## Dependencies

- **020 (complementos de registro): vem antes da 019.** Ela entrega o prontuário, o registro profissional, a dose aplicada, o motivo categorizado, a avaliação de enfermagem e os plantões que o relatório usa.
- Pré-configuração do catálogo (`scripts/dev/preconfigure_care_fields.py`) aplicada na implantação, para peso, diurese e contagens aparecerem nas Medições.
- 004 (perfis e sessão), 006 (residentes, arquivamento, perfil, busca, regra de visibilidade e a identificação sempre visível), 008 (perfil no celular), 009 (moldura, menu com o item "Histórico", Logs), 010 a 015 (cuidados, Rotina e sua janela de registro, variáveis, faixas e correções), 014 (a Visão geral cobre o painel), 017 (medicação, vigência, Rotina e correção de dose), 018 (materiais, a visão de usos vigentes e o padrão de menu para o cuidador) e o ajuste do perfil no PC (abas e atalhos).
- ADR-001 (aplicação unificada), ADR-003 e ADR-012 (configuração institucional: nome, logo e fuso), ADR-010 (perfis).
- **Forma de gerar o PDF** (biblioteca no servidor ou renderização para impressão, retrato e paisagem no mesmo arquivo) é decisão do `sdd-plan`, com a política de dependências do projeto (lock com hash, uv, sem Node em runtime).
- **Protótipo novo aprovado do PDF e das telas** antes de código (memória `mostrar-estrutura-antes`) e aprovação do cliente (termo §8 item 9) antes da produção.
- Se o evento de geração exigir migração, ela precisa de autorização do usuário no banco da prévia antes do push para `main`. A produção continua sem as migrações `0002` a `0009` e sem esta feature.

## References

- `.docs/brainstorm/termo-escopo-aceite-belotti-2026-12-03.md` §4 (histórico, painel, PDF), §3 (medicação, fraldas), §5 (limites: um modelo de PDF) e §8 item 9 (modelo final e correções); `.docs/onboarding/Contrato_Casa_Belotti_Fase_1.html`.
- `.docs/relatorios/` (não versionado; dados reais): papéis da casa (folha mensal, cuidados diários, checklist de medicação, ficha de admissão) e `Casa_Belotti_Prototipo_Relatorios (2).html` (quatro modelos de preenchimento).
- Pesquisa de mercado (2026-12-23):
  - [RDC 502/2021](https://sejus.df.gov.br/documents/8999020/10938264/RESOLUCAO-RDC-No-502-DE-27-DE-MAIO-DE-2021.pdf) e [roteiro de inspeção da ANVISA](https://www.gov.br/anvisa/pt-br/assuntos/servicosdesaude/11.1RoteiroObjetivodeInspeoemILPI_Verso1.2.pdf): prontuário individual e indicadores.
  - [Res. COFEN 754/2024](https://cofen.gov.br/wp-content/uploads/2024/05/Resolucao-Cofen-no-754-2024-Normatiza-o-uso-do-prontuario-eletronico-e-plataformas-digitais-no-ambito-da-Enfermagem.pdf): assinatura eletrônica por login individual.
  - [AHRQ, relatórios do registro eletrônico](https://www.ahrq.gov/patient-safety/settings/long-term-care/resource/ontime/pruprev/ereports.html): tendências de sinais vitais e perfil por residente.
  - [PointClickCare, gestão de medicação](https://pointclickcare.com/wp-content/uploads/2024/09/PointClickCare-Medication-Management-Solutions-Guide.pdf) e [estudo de omissões de dose](https://pmc.ncbi.nlm.nih.gov/articles/PMC7409702): exceções de dose.
  - [Formulário de transferência INTERACT](https://secure.in.gov/health/files/INTERACT_Nursing_Home_to_Hospital_Transfer_Form.pdf): resumo para médico ou hospital.
- `.docs/roadmap-2026-12-22.md` §1 e `.planning/backlog.md`: entrega 4.
- `.planning/memory/dados-reuso.md` (visões de leitura de cuidados, medicação e materiais) e `.planning/memory/estrutura-visual-aprovacao.md`.
- Specs 012 (janela de registro), 014 (painel), 015 (variáveis), 017 (medicação) e 018 (materiais e padrão de menu).
- Protótipo do modelo a criar em `.docs/prototipos/relatorio-residente/`.
