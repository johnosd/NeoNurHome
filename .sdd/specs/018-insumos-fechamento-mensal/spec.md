# Feature Specification: Materiais: registro de uso por residente e fechamento mensal com quantidade e valor

**Feature Branch:** `018-insumos-fechamento-mensal`  
**Created:** 2026-12-21  
**Status:** Especificada

## Context

O termo de escopo (v1.1, §3) e o contrato v2.2 (§3) incluem o controle de **fraldas**: cada troca é registrada individualmente, com residente, autoria, data e hora efetivas; o sistema soma o consumo diário e mensal por residente, por período e no total; uma troca às 02h do dia 4 conta no dia 4, também na virada do mês; existe uma ação rápida para registrar a fralda na tela do residente aberta pelo QR; e "o fechamento é a consulta das somas, sem faturamento, bloqueio mensal ou estoque".

Duas decisões do usuário ampliam o desenho do contrato:

- **A fralda é um "material" genérico** (decisão de 2026-12-10): hoje fralda, amanhã absorvente ou luva. Cada tipo (por exemplo, "Fralda M", "Fralda G") é um material, com unidade, categoria e preço.
- **O fechamento do mês dá quantidade E valor.** O valor é o **custo da casa** (consulta interna), não uma cobrança da família (decisão de 2026-12-21). O contrato fala em "somas" e exclui financeiro, faturamento e cobrança; o valor como custo interno é a soma da quantidade pelo preço do momento. Se o cliente entender que isso vai além do contrato, a cláusula 6 pede um acordo escrito.

Hoje a Casa Belotti controla fraldas em planilha de papel, por plantão. Não há código de materiais: o item "Materiais" do menu lateral aparece acinzentado desde a 009.

Vale a regra de reuso de dados (`.planning/memory/dados-reuso.md`): cada uso é uma linha estruturada (material, categoria, unidade, quantidade, preço unitário do momento, instante em que foi usado, instante em que foi gravado, autor), só de anexar, e o fechamento é uma consulta sobre esses registros, nunca um total digitado. A topologia é a da [ADR-012](../../adr/ADR-012-implantacao-isolada-por-instituicao.md): sem identificador de instituição nas tabelas, fuso pela configuração da casa.

O sistema **registra o que a equipe informa**: não controla estoque, não gera compras nem cobra.

## Scope

### Included

- **Cadastro de materiais** (menu Materiais), por gestor e enfermeiro: nome, categoria, unidade, preço unitário e disponível ou indisponível. Cada tipo de fralda é um material.
- **Preço com histórico:** mudar o preço vale daquele instante em diante e fica registrado (antes, depois, autor, instante). O uso já registrado não muda.
- **Registro de uso** de um material por residente: material, quantidade (padrão 1), data e hora em que foi usado (padrão agora), autor e instante de gravação automáticos. O **preço do momento é copiado** para o registro.
- **Ação rápida no perfil do residente** (a tela que o QR abre): registra o uso com o material da última troca daquele residente já escolhido, a quantidade 1 e a hora agora.
- **Atalho "Registrar material" na Rotina**: o cuidador escolhe residente e material na hora e grava o uso, sem agenda e sem aparecer como tarefa.
- **Aba "Materiais" no perfil do residente:** lista dos usos dele, por dia, com as quantidades do mês. Gestor e enfermeiro também veem os valores. Dali se corrige e se anula um uso.
- **Correção e anulação com rastro:** o registro anterior é preservado (valor anterior, autor, instante). Quem registrou corrige até o fim do dia seguinte; gestor e enfermeiro, a qualquer tempo.
- **Fechamento do mês** (menu Materiais, gestor e enfermeiro): mês escolhido, uma linha por residente e material com **manhã, tarde, noite e total**, em quantidade e valor; total geral; filtros por material, por categoria e por residente; detalhe dia a dia. Períodos do contrato: manhã 07h às 12h, tarde 12h às 19h, noite 19h às 07h, incluindo o início e excluindo o fim.
- **Regra da data efetiva:** o uso conta no dia e no mês em que **foi usado**, no fuso da casa (uma troca às 02h do dia 4 conta no dia 4, inclusive na virada do mês; a das 02h do dia 1º conta no mês novo).
- **Logs (009):** cadastro, mudança de preço, uso, correção e anulação aparecem em Configurações › Logs, com filtro por residente, e ficam ocultos com o módulo desligado.
- **Módulo ligável por configuração**, ligado na prévia e desligado em produção.

### Out of Scope

- Estoque, compras, reposição, fornecedor e nota fiscal.
- Faturamento, cobrança da família, boleto e qualquer repasse (o contrato os exclui).
- Bloqueio ou "fechamento definitivo" do mês: o fechamento é só uma consulta.
- Excel, PDF e exportações. O PDF individual e o histórico por período são uma entrega futura.
- Intervalo livre de datas: só o mês escolhido.
- Material agendado por residente e troca como tarefa da Rotina (só o atalho de registro).
- Campo "material usado" dentro de um cuidado do catálogo.
- Preço por residente, desconto, unidade de compra diferente da de uso, quantidades fracionadas e controle de lote ou validade.
- Alertas e notificações de qualquer tipo (consumo acima do normal, troca atrasada).
- Funcionamento sem internet e lote (um uso para vários residentes de uma vez).

## Clarifications

### Sessão 2026-12-21

- Q: Para que serve o valor dos materiais? → A: Custo da casa, consulta interna. Não há cobrança da família.
- Q: Como o uso é registrado? → A: Um registro por uso, com quantidade (padrão 1), data e hora efetivas e autor.
- Q: Quem cadastra materiais e preços, e quem vê o preço? → A: Gestor e enfermeiro cadastram. O cuidador registra o uso e não vê preço nem valor.
- Q: Onde o cuidador registra? → A: Ação rápida no perfil do residente (aberto pelo QR) e um atalho "Registrar material" na Rotina, sem agenda.
- Q: Como funciona o atalho da Rotina? → A: Só um atalho: escolhe residente e material na hora e grava o uso. Não é tarefa agendada.
- Q: Até quando se lança ou corrige um uso? → A: Quem registrou, até o fim do dia seguinte. Gestor e enfermeiro, a qualquer tempo, sempre guardando o registro anterior.
- Q: Como ficam os tipos de fralda? → A: Cada tipo é um material, com categoria. O fechamento soma por material ou por categoria.
- Q: Nome do item do menu? → A: "Materiais", como no wireframe V9 e no contrato.
- Q: O módulo deve se preparar para virar fonte de dados de um ERP? → A: Só o mínimo agora: um campo opcional "Código" no material (SKU do ERP ou do fornecedor), copiado em cada uso. Exportação, API e controle de envio ficam para quando houver um ERP definido (ADR-005; o contrato exclui integrações).
- Q: Como chamar o item controlado? → A: "material" (pedido do usuário depois do protótipo, 2026-12-21), em telas e documentos. O menu Materiais tem as abas "Fechamento do mês" e "Cadastro"; o perfil ganha a aba "Materiais". A pasta da feature, os nomes dos testes travados e o código (`supplies`) mantêm o nome antigo.
- Q: Quem acessa o menu Materiais? → A: Gestor e enfermeiro. O cuidador vê só as quantidades, no perfil do residente.
- Q: Como a ação rápida sugere o material? → A: Pelo último material usado por aquele residente; sem uso anterior, pede para escolher.
- Q: O preço é obrigatório? → A: Sim, aceita R$ 0,00, para o valor do fechamento nunca ficar incompleto.
- Q: O que o fechamento mostra? → A: O mês escolhido, com dia a dia e totais por período. Intervalo livre fica para o histórico e PDF.

## User Scenarios & Testing

### User Story 1 - Cadastrar os materiais e seus preços (Priority: P1)

A enfermeira abre Materiais e cadastra "Fralda M" (categoria Fraldas, unidade unidade, R$ 2,40) e "Fralda G". Quando o preço sobe, ela muda o preço sem mexer nos meses já fechados.

**Independent Test:** Com só esta história, gestor e enfermeiro criam, editam, desativam e reativam materiais e mudam preços, com histórico. O cuidador não abre o menu.

**Acceptance Scenarios:**

1. **Given** o menu Materiais vazio, **When** a enfermeira cadastra "Fralda M, categoria Fraldas, unidade unidade, R$ 2,40", **Then** o material aparece disponível na lista com o preço.
2. **Given** um material com preço R$ 2,40, **When** o gestor muda para R$ 2,60, **Then** o histórico mostra antes, depois, autor e instante, e o novo preço vale só para os usos gravados dali em diante.
3. **Given** um material já usado, **When** o gestor tenta excluí-lo, **Then** o sistema só permite desativá-lo; ele sai das escolhas, e os usos antigos continuam no fechamento.
4. **Given** dois materiais com o mesmo nome (ignorando maiúsculas e acentos), **When** se tenta cadastrar o segundo, **Then** o sistema recusa.
5. **Given** o perfil cuidador, **When** a sessão é aberta, **Then** o menu Materiais não aparece, e o servidor recusa qualquer rota de cadastro de material.

### User Story 2 - Registrar o uso pela ação rápida (Priority: P1)

A cuidadora lê o QR da cama, abre o perfil da Dona Cida, toca em "Registrar material" e salva. O material da última troca já vem escolhido, com quantidade 1 e a hora de agora.

**Independent Test:** Com as histórias 1 e 2, um uso registrado pela ação rápida guarda residente, material, quantidade, instante efetivo, preço do momento e autor, e aparece na aba do residente.

**Acceptance Scenarios:**

1. **Given** um residente cuja última troca usou "Fralda M", **When** a cuidadora abre a ação rápida, **Then** vê "Fralda M", quantidade 1 e a hora de agora, e salva com um toque.
2. **Given** um residente sem uso anterior, **When** a ação rápida abre, **Then** pede para escolher o material entre os disponíveis.
3. **Given** o material a R$ 2,40, **When** o uso é salvo e depois o preço muda para R$ 2,60, **Then** o registro continua com R$ 2,40.
4. **Given** a cuidadora, **When** vê o resultado, **Then** a tela mostra material e quantidade, nunca preço nem valor.
5. **Given** um envio repetido por falha de conexão, **When** o mesmo registro chega duas vezes, **Then** o uso é gravado uma só vez.
6. **Given** um residente arquivado, **When** se tenta registrar um uso, **Then** o sistema recusa com uma mensagem clara.

### User Story 3 - Fechar o mês: quantidade e valor (Priority: P1)

No fim do mês, a gestora abre Materiais, escolhe dezembro e vê, por residente e por material, quantas fraldas foram usadas de manhã, de tarde e de noite e quanto isso custou, com o total da casa.

**Independent Test:** Com as histórias 1 a 3, um mês de usos fictícios, inclusive nas viradas de período e de mês, aparece no fechamento com as quantidades e os valores certos, e um reajuste de preço não muda os meses passados.

**Acceptance Scenarios:**

1. **Given** usos de "Fralda M" às 06:59, 07:00, 11:59, 12:00, 18:59, 19:00 e 02:00 (dia seguinte), **When** o fechamento é aberto, **Then** 06:59 e 02:00 contam na noite, 07:00 e 11:59 na manhã, 12:00 e 18:59 na tarde, 19:00 na noite, cada um no dia em que foi usado.
2. **Given** um uso às 02:00 do dia 1º, **When** o fechamento do mês anterior e o do mês novo são abertos, **Then** o uso aparece só no mês novo.
3. **Given** um material que mudou de R$ 2,40 para R$ 2,60 no dia 15, **When** o fechamento de dezembro é aberto, **Then** os usos até o dia 15 valem R$ 2,40 e os seguintes R$ 2,60, e o fechamento de novembro não mudou.
4. **Given** filtros por material, por categoria e por residente, **When** são aplicados, **Then** a tabela e o total geral acompanham o filtro, em quantidade e valor.
5. **Given** um dia na tabela, **When** a gestora o abre, **Then** vê os usos daquele dia, com hora, residente, material, quantidade e autor.
6. **Given** o perfil cuidador, **When** tenta abrir o fechamento por endereço direto ou pela API, **Then** o servidor recusa.

### User Story 4 - Ver, corrigir e anular usos no perfil do residente (Priority: P2)

A enfermeira abre a aba Materiais de um residente, vê os usos do mês e corrige uma quantidade lançada errada, com o registro anterior guardado.

**Independent Test:** A aba lista os usos por dia com as quantidades do mês; a correção e a anulação preservam o anterior e aparecem em Logs; o cuidador só vê quantidades.

**Acceptance Scenarios:**

1. **Given** uma cuidadora que registrou um uso hoje, **When** corrige a quantidade de 1 para 2 até o fim do dia seguinte, **Then** o registro passa a 2, o anterior fica no histórico e a correção aparece em Logs.
2. **Given** a mesma cuidadora depois do fim do dia seguinte, **When** tenta corrigir, **Then** o sistema recusa e informa que só gestor e enfermeiro podem corrigir.
3. **Given** a enfermeira, **When** corrige um uso de duas semanas atrás, **Then** o sistema aceita e o fechamento do mês daquele uso muda, com o registro anterior guardado.
4. **Given** um uso lançado por engano, **When** a enfermeira o anula, **Then** ele sai dos totais, continua no histórico com o motivo e o autor da anulação.
5. **Given** a aba aberta pelo cuidador, **When** a lista carrega, **Then** mostra material, quantidade, hora e autor, sem preço nem valor.

### User Story 5 - Atalho "Registrar material" na Rotina (Priority: P2)

No meio do plantão, a cuidadora está na Rotina e registra uma fralda de qualquer residente sem sair da tela.

**Independent Test:** O atalho grava o mesmo uso da ação rápida (mesmo registro, mesmas regras) e não cria tarefa nem linha na lista da Rotina.

**Acceptance Scenarios:**

1. **Given** a Rotina aberta, **When** a cuidadora toca "Registrar material", escolhe o residente e o material e salva, **Then** o uso aparece na aba Materiais do residente e no fechamento.
2. **Given** o atalho, **When** a Rotina é recarregada, **Then** nenhuma tarefa nova aparece, e os números do painel da Visão geral não mudam.
3. **Given** o módulo de materiais desligado, **When** a Rotina abre, **Then** o atalho não aparece e a Rotina fica exatamente como hoje.

### Edge Cases

- **Material desativado:** sai das escolhas de novo uso e da ação rápida (que pede para escolher outro), mas os usos antigos continuam nas contas e no fechamento.
- **Preço R$ 0,00:** aceito; o uso entra com valor zero.
- **Quantidade:** inteira de 1 a 99; zero, negativa, decimal e acima de 99 são recusadas.
- **Hora no futuro:** recusada. **Hora de antes do dia anterior:** para o cuidador, recusada (só gestor e enfermeiro lançam retroativo).
- **Mês sem usos:** o fechamento mostra "Nenhum uso neste mês", sem erro.
- **Meses de 28 a 31 dias:** o detalhe dia a dia acompanha o mês.
- **Residente arquivado:** não recebe novo uso, mas os usos dele continuam no fechamento do período em que ocorreram.
- **Material com nome parecido:** unicidade pelo nome sem acentos e sem diferenciar maiúsculas.
- **Reenvio por falha de conexão:** o mesmo envio não duplica o uso (identificador de envio).
- **Dois cuidadores registrando ao mesmo tempo:** dois usos distintos; não há bloqueio.
- **Correção que muda o dia ou o mês do uso:** o uso passa a contar no novo dia e no novo mês, com o registro anterior preservado.
- **Perfil sem acesso ao valor:** a API e a tela nunca recebem preço nem valor para o cuidador (o servidor omite; esconder só na tela não basta).
- **Módulo desligado:** o menu Materiais fica acinzentado como hoje; a aba, a ação rápida e o atalho não aparecem; as telas existentes ficam exatamente como estão.
- **Sem conexão ao salvar:** a tela informa o erro e mantém o que foi preenchido, sem fila offline.

## Requirements

### Functional Requirements

**Materiais e preços**

- **FR-001:** O sistema DEVE permitir a gestor e enfermeiro cadastrar, editar, desativar e reativar materiais, com nome (1 a 100 caracteres), categoria (1 a 60), unidade (1 a 30) e preço unitário em reais, com duas casas, de R$ 0,00 a R$ 9.999,99.
- **FR-002:** O nome do material DEVE ser único, sem diferenciar maiúsculas nem acentos.
- **FR-002a:** O material PODE ter um **código** opcional (1 a 40 caracteres: letras, números, ponto, hífen e sublinhado), pensado para casar o item com o código de um ERP ou do fornecedor no futuro. Quando informado, DEVE ser único entre os materiais não excluídos, sem diferenciar maiúsculas. O código aparece no cadastro e é copiado em cada uso, como o nome.
- **FR-003:** Um material já usado NÃO DEVE poder ser excluído; só desativado. Um material sem uso PODE ser excluído, com o evento guardado em Logs.
- **FR-004:** Mudar o preço DEVE valer a partir do instante da mudança, gravar o histórico (preço anterior, novo, autor, instante) e NÃO alterar nenhum uso já registrado.
- **FR-005:** O servidor DEVE recusar o cadastro, a edição e a exclusão de materiais vindos do cuidador, antes de ler o corpo.

**Registro de uso**

- **FR-006:** O sistema DEVE permitir registrar o uso de um material disponível para um residente ativo, com quantidade inteira de 1 a 99 (padrão 1) e a data e hora em que foi usado (padrão agora), no fuso da casa, nunca no futuro.
- **FR-007:** Cada uso DEVE gravar: residente, material, uma cópia de nome, categoria e unidade da época, quantidade, o preço unitário do momento, o instante em que foi usado, o instante em que foi gravado e o autor. O registro é só de anexar.
- **FR-008:** Repetir o mesmo envio NÃO DEVE duplicar o uso.
- **FR-009:** O cuidador DEVE poder registrar uso com data e hora até o início do dia anterior; gestor e enfermeiro, em qualquer data passada.
- **FR-010:** O perfil do residente DEVE ter a ação rápida "Registrar material", com o material do último uso daquele residente já escolhido (ou a escolha, se nunca houve), quantidade 1 e hora agora. A ação rápida DEVE estar na tela que o QR abre.
- **FR-011:** A Rotina DEVE ter o atalho "Registrar material": escolhe residente e material, informa quantidade e hora, e grava o mesmo uso da ação rápida. O atalho NÃO DEVE criar tarefa nem alterar a lista, os números ou o painel da Rotina.
- **FR-012:** Residente arquivado NÃO DEVE receber novo uso.

**Correção e anulação**

- **FR-013:** O autor de um uso DEVE poder corrigir a quantidade, o material e a hora até o fim do dia seguinte à data em que foi usado; gestor e enfermeiro, a qualquer tempo. Toda correção DEVE preservar o registro anterior (valores, autor, instante).
- **FR-014:** Um uso DEVE poder ser anulado por quem pode corrigi-lo, com o motivo opcional. O uso anulado sai de todos os totais, mas continua no histórico.
- **FR-015:** A correção DEVE manter o preço do momento do uso original, salvo se o material for trocado, caso em que vale o preço vigente do novo material no instante da correção.

**Consulta e fechamento**

- **FR-016:** A aba "Materiais" do perfil DEVE listar os usos do residente por dia, mais recentes primeiro, com material, quantidade, hora e autor, e as quantidades do mês. Gestor e enfermeiro também DEVEM ver preço e valor.
- **FR-017:** O fechamento do mês (menu Materiais) DEVE listar, para o mês escolhido, uma linha por residente e material com manhã, tarde, noite e total, em quantidade e valor, além do total geral. Os períodos são manhã 07h às 12h, tarde 12h às 19h e noite 19h às 07h do dia seguinte, incluindo o início e excluindo o fim.
- **FR-018:** Um uso DEVE contar no dia e no mês da sua data efetiva, no fuso da casa, inclusive na virada do mês. Um uso entre 00h e 07h conta no dia em que foi usado e no período noite.
- **FR-019:** O fechamento DEVE permitir filtrar por material, por categoria e por residente, e abrir o detalhe de um dia com os usos (hora, residente, material, quantidade, autor).
- **FR-020:** O valor de cada uso DEVE ser a quantidade vezes o preço unitário gravado no próprio uso. O fechamento NÃO DEVE usar o preço atual do material.
- **FR-021:** O fechamento DEVE ser só uma consulta: nenhum bloqueio de mês, nenhuma confirmação de fechamento e nenhuma cobrança.
- **FR-022:** O cuidador NÃO DEVE receber, por nenhuma tela ou rota, preço unitário nem valor. O servidor DEVE omitir esses campos para o perfil cuidador.
- **FR-023:** O menu Materiais, o cadastro de materiais e o fechamento DEVEM ficar acessíveis só a gestor e enfermeiro; o servidor DEVE recusar o cuidador.

**Rastro, módulo e consistência**

- **FR-024:** Cadastro, edição, mudança de preço, desativação, uso, correção e anulação DEVEM aparecer em Configurações › Logs para o gestor, filtráveis por residente quando houver residente, e ocultos com o módulo desligado. Os logs técnicos NÃO DEVEM conter preços nem observações.
- **FR-025:** Com o módulo de materiais desligado, o menu Materiais DEVE seguir acinzentado como hoje, e a aba, a ação rápida e o atalho NÃO DEVEM aparecer; as telas existentes DEVEM ficar como estão. A produção DEVE manter o módulo desligado, salvo configuração explícita.
- **FR-026:** Nenhuma tela, rótulo ou dado novo DEVE fixar nome, marca ou fuso de uma casa (constitution 1.3.0, ADR-012).
- **FR-027:** Os registros DEVEM poder ser lidos depois por relatórios, histórico e PDF por uma visão única de usos vigentes (sem os substituídos por correção nem os anulados), com material, categoria, unidade, quantidade, preço, instante de uso, instante de gravação e autor.

### Key Entities

- **Material:** o item controlado (por exemplo "Fralda M"). Tem nome, código opcional, categoria, unidade, preço unitário vigente, disponível ou não e histórico de preços.
- **Categoria:** o agrupamento do material (por exemplo "Fraldas"), usado nos filtros e nos totais.
- **Uso de material:** o registro de que um residente usou uma quantidade de um material num instante. Guarda a cópia do material da época e o preço unitário do momento. É só de anexar: a correção cria um registro novo que substitui o anterior, e a anulação marca o uso como retirado dos totais.
- **Fechamento do mês:** a consulta que soma os usos vigentes por residente, material e período (manhã, tarde, noite), em quantidade e valor. Não é uma entidade gravada.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Uma cuidadora registra uma fralda pela ação rápida do perfil, de abrir a ação até salvar, em até 2 toques e 10 segundos num celular de 390 px, com o material já sugerido.
- **SC-002:** Para um mês de teste com usos nas viradas de período (06:59, 07:00, 11:59, 12:00, 18:59, 19:00) e de mês (02:00 do dia 1º), o fechamento bate 100% com os registros gravados, em quantidade e valor.
- **SC-003:** Um reajuste de preço no meio do mês não altera nenhum valor de uso já registrado, nem o fechamento de meses passados.
- **SC-004:** 100% dos usos, correções e anulações têm autor, instante de uso, instante de gravação e a cópia do material; nenhum registro é apagado ou sobrescrito.
- **SC-005:** Nenhuma resposta enviada ao perfil cuidador contém preço unitário ou valor, e nenhuma rota de cadastro ou de fechamento é aceita do cuidador, verificado pelo servidor.
- **SC-006:** O fechamento de um mês com 60 residentes e cerca de 9.000 usos abre em até 2 segundos (a medir no plano).
- **SC-007:** Com o módulo desligado, as telas existentes e os contratos travados das features 001 a 017 continuam iguais e passando.
- **SC-008:** Telas verificadas em 390 e 1440 px, com texto a 200% sem perda de conteúdo e alvos de toque de pelo menos 44 px.

## Assumptions

- O contrato v2.2 e o termo v1.1 continuam minutas sem aceite registrado. A spec segue o texto atual e registra que o **valor** (custo interno) é uma soma a mais que o contrato não descreve: confirmar com o cliente, pela cláusula 6, antes da produção.
- Os três perfis da 004 continuam fixos. O perfil que cadastra materiais é o mesmo que cadastra medicamentos (gestor e enfermeiro).
- A moeda é o real (R$), com preço em centavos; a casa ainda não tem configuração de moeda.
- A quantidade é sempre inteira: os materiais contados (fralda, luva, absorvente) não são fracionados.
- O período do uso (manhã, tarde, noite) é calculado pela hora de uso, no fuso da casa; não é um dado digitado.
- Materiais recém-cadastrados começam disponíveis. Não há catálogo pronto de materiais: o primeiro acesso mostra a lista vazia e um convite a cadastrar o primeiro.
- O módulo segue o padrão dos anteriores: ligado na prévia, desligado em produção, por configuração; sem banco e sem injeção fica desligado (assim os contratos antigos rodam).
- Os registros ficam estruturados para reuso (relatórios, histórico, PDF e IA): tipos e unidades explícitos, preço do momento, autor e instante reais, só de anexar. Usar esses dados como contexto de IA exige ADR de LGPD antes.
- O PDF individual (entrega seguinte) vai listar o consumo por residente e período a partir da mesma visão de leitura.
- O atalho da Rotina só abre a mesma janela de registro: não muda a Rotina, o painel nem o modelo de tarefas.

## Dependencies

- 004 (perfis e sessão), 006 (residentes, arquivamento e perfil que o QR abre), 008 (perfil no celular), 009 (moldura, menu "Materiais" hoje acinzentado, e Logs), 012 (Rotina, só para o atalho), 017 (padrão de módulo ligável, de aba no perfil e de leitura por visão).
- ADR-010 (perfis), ADR-011 (sem arquivos nesta feature), ADR-012 (configuração institucional).
- Migração nova no banco da prévia exige autorização do usuário antes do push para `main`; a produção continua sem as migrações `0002` a `0008` e sem esta feature.

## References

- `.docs/onboarding/Contrato_Casa_Belotti_Fase_1.html` §3 (fraldas e períodos), §4 (consolidado mensal) e §5 (limites); `.docs/brainstorm/termo-escopo-aceite-belotti-2026-12-03.md` §3.
- `.planning/backlog.md`: entrega 2 e a nota `insumos-fechamento-mensal`; `.docs/brainstorm/ideias.md` (generalização para materiais).
- Wireframe V9: catálogo de materiais com categoria e unidade e "Consolidado de materiais"; item "Materiais" do menu (`frontend/src/features/access/menu.ts`).
- `.planning/memory/dados-reuso.md` (regra de reuso dos dados).
