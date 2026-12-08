# Feature Specification: Residentes no celular — lista, cadastro passo a passo, edição em sanfona, perfil com cartão e QR, percentual de preenchimento

**Feature Branch:** `008-residentes-celular`  
**Created:** 2026-12-08  
**Status:** Convergida

## Context

Depois de testar a 006 e a 007 na prévia, o usuário achou que o módulo de residentes funciona bem no PC, mas não no celular: "a usabilidade não está como eu imaginava para usar no celular". Ele revisou as telas uma a uma (registro em `.docs/ajustes-telas-formularios.md`):

- **Residentes (lista):** no PC ficou bom; no celular a busca ocupa muito espaço, o botão de cadastrar deveria ser flutuante "igual do WhatsApp" e os residentes poderiam aparecer em lista ou em cards.
- **Residentes › Novo:** no PC ficou bom; no celular "não está bom", pedindo propostas de preenchimento rápido e fácil, com o cadastro do Facebook (uma pergunta por tela) como exemplo.
- **Residente {id}:** no PC e no celular, "muitos botões no início da tela roubando espaço nobre"; foto, nome e QR deveriam aparecer logo de cara.

Os protótipos clicáveis em `.docs/prototipos/residentes-celular/` foram aprovados em 2026-12-08: `1-lista.html` como está; em `2-cadastro-novo.html`, a proposta **A (passo a passo) para criar** e a **C (sanfona) para editar**, com o "cadastro mínimo e completar depois" e o "quanto falta" da proposta B; `3-perfil.html` como está.

## Scope

### Included

- **Lista de residentes no celular:** busca compacta, abas Ativos/Arquivados com contagem, alternância lista/cards lembrada no aparelho, toque no residente abre o perfil, botão flutuante ＋ para cadastrar.
- **Cadastro novo no celular:** passo a passo com uma pergunta por tela (14 passos), salvando a partir do nome, terminando numa tela "o que falta" por seção.
- **Edição no celular:** cadastro inteiro em seções sanfona (uma aberta por vez), com um único botão "Salvar".
- **Tela do residente no PC e no celular:** cartão de identificação com foto, nome, nome de preferência, idade, acomodação, grau de dependência e QR; topo só com "‹ Residentes", "Editar" e menu ⋯; "Editar" por seção.
- **Percentual de preenchimento e "Cadastro incompleto":** percentual sobre todos os itens do cadastro; etiqueta "Cadastro incompleto" enquanto faltar algum item essencial; lista do que falta.
- **Atualizar o wireframe de referência** (`.docs/design-system/wireframes/wireframes-casa-belotti.html`) com as telas aprovadas, ao concluir.

### Out of Scope

- Mudar a lista e o cadastro/edição no PC e no tablet (≥ 768 px): continuam como estão (abas), exceto a tela do residente.
- Novos itens no cadastro, nova regra de validação ou mudança na visibilidade por perfil (006).
- Tornar obrigatório qualquer item além do nome.
- Rascunho guardado só no aparelho ou funcionamento sem internet.
- Mudar a tela do QR (ver, imprimir, baixar), a tela de visibilidade por perfil e o histórico (além de movê-lo para o menu ⋯).
- Foto pela câmera com recorte ou edição de imagem além do que a 006 já oferece.
- Ordenar ou filtrar a lista por percentual ou por "incompleto".
- Mudar a área da equipe (feature 004) e o cabeçalho do app.
  - _Emenda (2026-12-08, [009](../009-tela-inicial-menu/spec.md)):_ o cabeçalho do app foi trocado pela moldura da 009 (topo compacto e barra inferior no celular). O topo próprio da tela do residente continua; o ＋ flutuante da lista fica acima da barra.

## Clarifications

### Sessão 2026-12-08

- Q: Lista no celular: lista ou cards? → A: Os dois, com botão para alternar.
- Q: Busca e filtro Ativos/Arquivados? → A: Busca numa linha só; Ativos/Arquivados em abas pequenas com contagem.
- Q: Formato do botão de cadastrar? → A: Círculo só com ＋, só no celular.
- Q: Propostas do cadastro a prototipar? → A: As três (passo a passo, rápido + completar depois, sanfona).
- Q: Topo da tela do residente? → A: Cartão com foto, nome e QR.
- Q: Botões do topo? → A: "‹ Residentes" + um "Editar" + menu ⋯ (Arquivar/Reativar, Histórico); sai o "Acesso rápido".
- Q: Edição no celular? → A: Abre na seção tocada.
- Q: Interrupção no meio do cadastro? → A: Salva a partir do nome; o residente aparece na lista como "Cadastro incompleto".
- Revisão dos protótipos: lista aprovada; cadastro: "gostei do A e do C… passo a passo quando o usuário clicar em criar novo, e o C quando for editar"; "cadastro mínimo e completar depois" e "mostrar o quanto falta para concluir o cadastro" entram; "quando concluirmos não esqueça de atualizar nosso wireframe de referência".
- Q: A tela do residente (protótipo 3) entra nesta feature? → A: Sim, aprovada como está.
- Q: Onde valem o passo a passo e a sanfona? → A: Só no celular (< 768 px); tablet e PC como hoje.
- Q: Quando deixa de ser "Cadastro incompleto"? → A: "Mostra percentual de preenchimento; o essencial precisa ser preenchido."
- Q: "O essencial precisa ser preenchido" significa? → A: Salva só com o nome, mas fica marcado como incompleto enquanto faltar essencial; nada é bloqueado.
- Q: Percentual sobre o quê? → A: Sobre todos os itens do cadastro; a etiqueta depende só do essencial.
- Q: Lista de essenciais e passo a passo? → A: Lista aprovada (foto, nome, nascimento, CPF, endereço, acomodação, data de entrada, grau de dependência, alergias, um responsável com telefone); o passo a passo pergunta todos (14 passos).
- Q: Ordem dos passos? → A: A do protótipo, com a foto depois do nome, mais data de entrada, grau de dependência e alergias.
- Q: Percentual para perfis que não veem alguns campos? → A: Conta tudo para todos (decisão consciente do usuário: o percentual pode revelar indiretamente se itens ocultos estão preenchidos, nunca o valor).
- Q: Lista "o que falta" para esses perfis? → A: Mostra só os itens que o perfil vê, mais "e outros N itens que seu perfil não vê".
- Q: Histórico com um salvamento por passo? → A: Um registro por passo salvo.
- Q: "Não informado" conta como preenchido? → A: Não conta.
- Pedido do usuário: "tem campos opcionais também que não precisam contar".
- Q: Quais itens não contam no percentual? → A: Nome de preferência, profissão, naturalidade, nacionalidade, RG; observações médicas, diagnóstico médico, tratamentos anteriores, cirurgias anteriores, uso de prótese(s), práticas religiosas, atividade física, tabagismo/etilismo/drogas; e-mail e endereço do responsável; vigência da mensalidade; fotos da entrada, documentos digitalizados, inventário de pertences e contratos de admissão (20 itens). Contam os 25 restantes (FR-026).

## Divergências do wireframe (exigem permissão do usuário)

| ID | No wireframe | Nesta spec | Situação |
| --- | --- | --- | --- |
| D1 | Lista: rótulo "Buscar por nome", botão "Limpar busca", segmento Ativos/Arquivados, cards com "Abrir perfil ›", botão "＋ Cadastrar residente" no título | No celular: busca de uma linha com ✕, abas com contagem, lista/cards alternáveis, toque abre o perfil, botão flutuante ＋ | **Aprovada** (protótipo 1, 2026-12-08) |
| D2 | Cadastro novo em abas com barra fixa (nome, status, "‹", "Próxima seção", "Salvar cadastro") | No celular: passo a passo de 14 perguntas e tela "o que falta" | **Aprovada** (protótipo 2-A, 2026-12-08; passos acrescentados nesta sessão) |
| D3 | Edição em abas | No celular: seções sanfona e um único "Salvar" | **Aprovada** (protótipo 2-C, 2026-12-08) |
| D4 | Perfil: cabeçalho com "Trocar residente", título "Perfil do residente", "Arquivar"/"Editar cadastro" no topo, bloco "Acesso rápido", segundo "Editar cadastro" | Cartão de identificação com QR; "‹ Residentes", "Editar", menu ⋯; "Editar" por seção | **Aprovada** (protótipo 3, 2026-12-08) |
| D5 | Não existem percentual, etiqueta "Cadastro incompleto" nem lista "o que falta" | Etiqueta com percentual na lista; percentual e "o que falta" no perfil e no fim do passo a passo | **Aprovada** (protótipo 4, 2026-12-08) |

## User Scenarios & Testing

### User Story 1 - Cadastrar um residente pelo celular em passo a passo (Priority: P1)

Gestor ou enfermeiro, só com o celular, cadastra um residente respondendo uma pergunta por tela; o cadastro fica salvo a partir do nome e pode ser interrompido a qualquer momento.

**Independent Test:** em 390 px, tocar no ＋ da lista, responder as 14 perguntas (pulando algumas), sair no meio de outra tentativa e conferir que os dois residentes existem, com o que foi respondido, e que o interrompido aparece como "Cadastro incompleto".

**Acceptance Scenarios:**

1. **Given** a lista no celular, **When** o usuário toca em ＋, **Then** abre a primeira pergunta ("Qual é o nome completo do residente?") com o teclado de texto e o botão "Continuar" desabilitado até haver nome.
2. **Given** o nome digitado, **When** toca em "Continuar", **Then** o residente é criado e a tela indica que o cadastro está salvo e pode ser interrompido.
3. **Given** uma pergunta opcional em branco, **When** o usuário olha o botão, **Then** ele diz "Pular esta pergunta"; com resposta, diz "Continuar" e salvar a resposta é condição para avançar.
4. **Given** uma pergunta de escolha (sexo, grau de dependência, vínculo), **When** o usuário toca numa opção, **Then** a resposta é salva e a próxima pergunta abre sozinha.
5. **Given** o passo do CEP, **When** um CEP existente é digitado, **Then** o endereço é preenchido como na 007 (inclusive bloqueio e "Corrigir endereço") e ficam visíveis "Número" e "Complemento".
6. **Given** uma resposta inválida (CPF com dígitos errados, data impossível, CPF já cadastrado), **When** toca em "Continuar", **Then** vê o erro na própria pergunta e não avança; apagar a resposta permite pular.
7. **Given** qualquer pergunta, **When** toca em "‹", **Then** volta à anterior com a resposta salva à vista e pode alterá-la.
8. **Given** o cadastro salvo, **When** toca em "Sair" no meio, **Then** volta à lista e o residente aparece com "Cadastro incompleto" e o percentual, se faltar algum essencial.
9. **Given** a última pergunta respondida ou pulada, **When** conclui, **Then** vê a tela "Cadastro de {nome} salvo" com o percentual, as seções e quanto falta em cada uma, "Abrir perfil" e "Cadastrar outro residente"; tocar numa seção abre a edição (história 3) nela.

### User Story 2 - Encontrar o residente pela lista no celular (Priority: P1)

Qualquer pessoa da equipe acha o residente rapidamente no celular e abre o perfil com um toque.

**Independent Test:** em 390 px, buscar por parte do nome sem acento, alternar lista/cards, recarregar a página e conferir que o modo escolhido foi mantido; trocar para Arquivados e conferir que o ＋ some.

**Acceptance Scenarios:**

1. **Given** a lista no celular, **When** a página abre, **Then** busca, abas e pelo menos 6 residentes (no modo lista) cabem na primeira tela de 390 × 844.
2. **Given** um termo na busca, **When** o usuário digita, **Then** a lista filtra como hoje e aparece um ✕ que limpa a busca.
3. **Given** as abas, **When** o usuário troca entre Ativos e Arquivados, **Then** cada aba mostra sua contagem e a lista correspondente.
4. **Given** o botão de modo, **When** o usuário escolhe lista ou cards, **Then** a escolha vale nas próximas visitas naquele aparelho.
5. **Given** um usuário que pode cadastrar e a aba Ativos, **When** a lista é exibida, **Then** o botão flutuante ＋ aparece no canto inferior direito, sem cobrir a busca, e não aparece para quem não pode cadastrar nem na aba Arquivados.
6. **Given** um residente com algum essencial faltando, **When** aparece na lista (qualquer modo, qualquer largura), **Then** mostra a etiqueta "Cadastro incompleto" com o percentual.
7. **Given** PC ou tablet (≥ 768 px), **When** a lista abre, **Then** a tela é a de hoje, acrescida apenas da etiqueta do cenário 6.

### User Story 3 - Editar um cadastro no celular em seções sanfona (Priority: P2)

Quem edita completa ou corrige um cadastro no celular abrindo uma seção por vez, com um único botão "Salvar".

**Independent Test:** em 390 px, no perfil, tocar em "Editar" da seção Saúde, conferir que só ela está aberta, preencher, tocar em "Próxima seção", salvar e conferir os dados, o percentual e o histórico.

**Acceptance Scenarios:**

1. **Given** o perfil no celular, **When** o usuário toca no "Editar" de uma seção (ou numa seção da tela "o que falta"), **Then** abre a edição com aquela seção aberta e as outras fechadas.
2. **Given** o "Editar" do topo do perfil no celular, **When** tocado, **Then** abre a edição com a primeira seção que tiver item essencial faltando aberta (ou a primeira seção, se não faltar nenhum).
3. **Given** a edição, **When** o usuário abre uma seção, **Then** a que estava aberta fecha; cada seção mostra no título quantos itens tem preenchidos ("x de y").
4. **Given** a última seção não aberta, **When** o usuário toca em "Próxima seção: {título} ›", **Then** a atual fecha e a próxima abre no topo da tela.
5. **Given** alterações feitas, **When** toca em "Salvar", **Then** tudo é salvo de uma vez com as validações e o controle de alteração simultânea da 006; erros levam à seção e ao campo com problema, abrindo-a.
6. **Given** alterações não salvas, **When** o usuário tenta sair, **Then** vale o aviso de alterações não salvas que já existe.
7. **Given** PC ou tablet, **When** "Editar" (de topo ou de seção) é tocado, **Then** abre o cadastro em abas de hoje, já na aba da seção tocada.

### User Story 4 - Ver o residente com foto, nome e QR logo de cara (Priority: P2)

No PC e no celular, a tela do residente começa pelo que identifica a pessoa, e as ações ficam fora do caminho.

**Independent Test:** abrir um residente em 390 e 1440 px e conferir o cartão com foto, nome, nome de preferência, idade, acomodação, grau de dependência e QR na primeira tela, e as ações só em "‹ Residentes", "Editar" e menu ⋯.

**Acceptance Scenarios:**

1. **Given** um residente, **When** a tela abre, **Then** o primeiro bloco é o cartão de identificação; dados ocultos para o perfil não aparecem no cartão.
2. **Given** o QR no cartão, **When** tocado, **Then** abre a tela do QR que já existe.
3. **Given** o topo, **When** a tela abre, **Then** há "‹ Residentes" (volta à lista), um "Editar" (só para quem pode editar) e o menu ⋯ com "Histórico de alterações" e "Arquivar residente"/"Reativar residente" (este só para quem pode).
4. **Given** "Arquivar residente" no menu, **When** escolhido, **Then** pede confirmação antes de arquivar.
5. **Given** um residente arquivado, **When** a tela abre, **Then** a faixa "Este residente está arquivado" continua acima do cartão.
6. **Given** o cadastro com essencial faltando, **When** a tela abre, **Then** o percentual e a lista "o que falta" aparecem perto do cartão, com atalho para editar (história 3).
7. **Given** as seções do cadastro, **When** exibidas, **Then** cada uma pode ser aberta e fechada e tem seu "Editar" (só para quem pode editar).

### User Story 5 - Saber quanto falta para concluir o cadastro (Priority: P3)

A equipe sabe, pela lista e pelo perfil, quais cadastros ainda não têm o essencial e o que falta neles.

**Independent Test:** com um residente que tenha só o nome, conferir 4% (1 de 25) e "Cadastro incompleto"; preencher só itens opcionais (por exemplo RG e profissão) e conferir que o percentual não muda; preencher todos os essenciais e conferir que a etiqueta some e o percentual sobe.

**Acceptance Scenarios:**

1. **Given** um residente, **When** o percentual é mostrado, **Then** ele é a parte dos 25 itens que contam (FR-026) que está preenchida, arredondada para inteiro, igual para todos os perfis; itens opcionais não alteram o percentual.
2. **Given** todos os essenciais preenchidos, **When** a lista ou o perfil é exibido, **Then** não aparece "Cadastro incompleto", mesmo com percentual abaixo de 100%.
3. **Given** um perfil que não vê alguns itens, **When** vê a lista "o que falta", **Then** ela nomeia só itens visíveis a ele e acrescenta "e outros N itens que seu perfil não vê" quando faltar algum oculto.
4. **Given** um item respondido "Não informado", **When** o percentual é calculado, **Then** o item conta como não preenchido.

### Edge Cases

- **Largura muda com a tela aberta** (girar o aparelho, redimensionar a janela): lista, tela do residente e edição acompanham a largura; o passo a passo continua aberto até o fim (decisão de 2026-12-08); o que foi digitado e não salvo não se perde.
- **Cadastro novo aberto no PC e terminado no celular** (ou o contrário): é o mesmo residente; continua pela edição.
- **Duas pessoas editando o mesmo residente**: vale o controle de alteração simultânea da 006; no passo a passo, o conflito mostra o aviso e recarrega a pergunta com o valor atual.
- **Sem conexão ao tocar "Continuar"**: a resposta não se perde da tela, aparece aviso de que não foi salva e o usuário pode tentar de novo; não avança sem salvar.
- **Foto**: o envio pode demorar; o passo mostra o andamento e permite pular; falha no envio não apaga as respostas.
- **Residente sem foto**: o cartão e a lista mostram as iniciais (ou o ícone de hoje).
- **Cuidador (somente leitura)**: não vê ＋, "Editar" nem "Arquivar"; vê percentual e "o que falta".
- **Item essencial oculto para o perfil que cadastra** (por exemplo CPF oculto ao enfermeiro): a pergunta não aparece no passo a passo para esse perfil.
- **Responsáveis**: o passo a passo cria só o primeiro responsável; os demais se acrescentam na edição. O essencial é satisfeito por qualquer responsável com nome e telefone.
- **Alergias**: escolher "Alergias informadas" pede a lista na mesma pergunta; "Nenhuma alergia relatada" preenche o item.
- **Nome alterado no passo a passo depois de salvo**: ao voltar e mudar o nome, a alteração é salva como qualquer outra.
- **Residente arquivado incompleto**: continua com a etiqueta na aba Arquivados.
- **Texto a 200% e teclado (sem toque)**: todas as telas novas continuam utilizáveis.

## Requirements

### Functional Requirements

- **FR-001**: Abaixo de 768 px de largura, a lista, o cadastro novo e a edição DEVEM usar os formatos desta feature; a partir de 768 px, os de hoje (exceto a tela do residente, FR-020 a FR-024, e a etiqueta da FR-029, que valem em todas as larguras).
- **FR-002**: A lista no celular DEVE ter busca de uma linha com ícone de lupa e comando para limpar, sem rótulo visível acima (com nome acessível), e as abas "Ativos (n)" e "Arquivados (n)".
- **FR-003**: A lista no celular DEVE oferecer os modos lista (uma linha por residente: foto ou iniciais, nome, acomodação e idade) e cards (duas colunas, foto grande), com a escolha lembrada no aparelho.
- **FR-004**: Tocar em qualquer ponto do residente na lista DEVE abrir o perfil.
- **FR-005**: No celular, para quem pode cadastrar e na aba Ativos, DEVE haver um botão flutuante circular "＋" (nome acessível "Cadastrar residente") no canto inferior direito, que abre o passo a passo; o botão no título deixa de aparecer no celular.
- **FR-006**: O passo a passo DEVE fazer, nesta ordem, uma pergunta por tela: nome completo; foto; nome de preferência; data de nascimento; sexo; CPF; CEP e endereço (com número e complemento); acomodação; data de entrada; grau de dependência; alergias; nome do responsável; vínculo do responsável; telefone do responsável.
- **FR-007**: O nome DEVE ser a única pergunta obrigatória; as demais DEVEM poder ser puladas.
- **FR-008**: Ao avançar da pergunta do nome, o residente DEVE ser criado; cada avanço seguinte com resposta DEVE salvar aquela resposta antes de mostrar a próxima pergunta.
- **FR-009**: Cada tela do passo a passo DEVE mostrar o progresso ("Pergunta n de N" e barra), "‹" para voltar, "Sair" (ou "Cancelar" antes do nome) e um botão principal largo no rodapé, visível com o teclado aberto, que diz "Pular esta pergunta" quando a resposta está vazia e "Continuar"/"Concluir" quando há resposta.
- **FR-010**: As perguntas DEVEM usar o teclado adequado (numérico para datas, CPF, CEP, acomodação; telefone para telefone) e as máscaras e validações da 006/007; uma resposta inválida DEVE impedir o avanço com a mensagem na própria pergunta.
- **FR-011**: Perguntas de escolha DEVEM usar opções grandes tocáveis e avançar sozinhas ao escolher.
- **FR-012**: A pergunta do CEP DEVE preencher o endereço como na 007, inclusive o bloqueio e "Corrigir endereço".
- **FR-013**: A pergunta de um item oculto para o perfil de quem cadastra NÃO DEVE aparecer.
- **FR-014**: Ao concluir, o passo a passo DEVE mostrar "Cadastro de {nome} salvo", o percentual, as seções com "x de y preenchidos" e o indicador de essencial faltando, "Abrir perfil" e "Cadastrar outro residente"; tocar numa seção DEVE abrir a edição nela.
- **FR-015**: A edição no celular DEVE mostrar todas as seções do cadastro como sanfona, uma aberta por vez, cada título com "x de y preenchidos", e um botão "Próxima seção: {título} ›" ao fim de cada seção (menos a última).
- **FR-016**: A edição no celular DEVE ter um único botão "Salvar" no rodapé, que salva tudo de uma vez com as regras da 006 (validação, controle de alteração simultânea, responsável oculto preservado) e abre a seção do primeiro erro.
- **FR-017**: A edição DEVE abrir com a seção pedida aberta (FR-014, FR-024) ou, pelo "Editar" do topo, com a primeira seção que tiver essencial faltando.
- **FR-018**: O aviso de alterações não salvas da 006 DEVE valer no passo a passo (resposta digitada e ainda não salva) e na edição em sanfona.
- **FR-019**: No PC e no tablet, "Editar" de seção DEVE abrir o cadastro em abas na aba correspondente.
- **FR-020**: A tela do residente DEVE começar (abaixo da faixa de arquivado, se houver) por um cartão com foto ou iniciais, nome, nome de preferência, idade, acomodação, grau de dependência e o QR; itens ocultos ao perfil não aparecem no cartão.
- **FR-021**: O QR do cartão DEVE levar à tela do QR existente.
- **FR-022**: O topo da tela do residente DEVE ter apenas "‹ Residentes", "Editar" (para quem pode editar) e o menu ⋯ com "Histórico de alterações" e "Arquivar residente"/"Reativar residente" (para quem pode); "Arquivar" DEVE pedir confirmação.
- **FR-023**: DEVEM sair da tela do residente o título "Perfil do residente", o texto de apoio, o botão "Trocar residente", o bloco "Acesso rápido" e o segundo "Editar cadastro".
- **FR-024**: Cada seção da tela do residente DEVE poder ser aberta e fechada e ter seu "Editar" para quem pode editar.
- **FR-025**: Um item do cadastro DEVE contar como preenchido quando tiver valor diferente de vazio e de "Não informado"; listas (antecedentes, inventário) e arquivos (fotos da entrada, documentos, contratos), quando tiverem pelo menos um elemento; itens de responsável, quando algum responsável o tiver; o endereço, quando tiver logradouro, número, cidade e UF.
- **FR-026**: O percentual de preenchimento DEVE ser a razão entre os itens que contam preenchidos e o total de itens que contam, arredondada para inteiro, igual para todos os perfis. Contam 25 itens: foto, nome completo, data de nascimento, CPF, sexo, estado civil, endereço do residente; grau de dependência, estado de saúde informado, alergias, antecedentes clínicos, sono e repouso, hábitos alimentares, dificuldade na deglutição; nome, parentesco/vínculo e telefone do responsável; data de entrada, acomodação, procedência, como chegou, responsável pelas informações, motivo da hospedagem, mensalidade vigente e dia de pagamento. Os demais itens do cadastro são opcionais e não entram na conta.
- **FR-026a**: O "x de y preenchidos" de cada seção (FR-014, FR-015) DEVE contar só os itens que contam; uma seção sem itens que contam (Pertences e anexos) mostra o que tem ("3 itens no inventário · 2 documentos") em vez de "x de y".
- **FR-027**: Os itens essenciais DEVEM ser: foto, nome completo, data de nascimento, CPF, endereço do residente, acomodação, data de entrada, grau de dependência, alergias (status diferente de "Não informado") e um responsável com nome e telefone.
- **FR-028**: Um residente DEVE ser "Cadastro incompleto" enquanto faltar algum item essencial; nada é bloqueado por isso.
- **FR-029**: A etiqueta "Cadastro incompleto · {percentual}%" DEVE aparecer na lista (os dois modos, todas as larguras, ativos e arquivados).
- **FR-030**: A tela do residente e o fim do passo a passo DEVEM mostrar o percentual e a lista do que falta entre os essenciais, nomeando só itens visíveis ao perfil e acrescentando "e outros N itens que seu perfil não vê" quando faltar algum oculto; NUNCA o valor de um item oculto.
- **FR-031**: O histórico de alterações DEVE registrar cada salvamento do passo a passo como um registro, como qualquer alteração.
- **FR-032**: As telas novas DEVEM funcionar com toque, teclado e leitor de tela, com alvos de toque de pelo menos 48 px e texto a 200%, em 390 px; a tela do residente também em 768 e 1440 px.
- **FR-033**: O desenho do percentual e da lista "o que falta" (D5) DEVE ser aprovado em protótipo antes da implementação.
- **FR-034**: Ao concluir a feature, o wireframe de referência DEVE ser atualizado com as telas aprovadas (lista no celular, passo a passo, edição em sanfona, tela do residente, percentual).
- **FR-035**: A feature segue a condição de disponibilidade dos residentes: onde o módulo está desligado (produção), nada disto aparece.

### Key Entities

- **Residente** (existente, 006): sem item novo. O percentual e o estado "incompleto" são derivados dos itens existentes, não digitados.
- **Itens essenciais**: lista fixa (FR-027), igual para todos os residentes.
- **Itens que contam no percentual**: lista fixa de 25 itens (FR-026), que inclui todos os essenciais; os demais itens são opcionais.
- **Preferência de exibição da lista**: lista ou cards, por aparelho; não é dado do residente.

## Success Criteria

### Measurable Outcomes

- **SC-001**: No celular (390 px), um residente com os 14 itens do passo a passo é cadastrado sem rolagem lateral, sem campo escondido pelo teclado e sem tocar em nenhuma aba, em até 4 minutos por quem conhece os dados (conferido pelo usuário na prévia).
- **SC-002**: Interromper o passo a passo em qualquer pergunta depois do nome nunca perde uma resposta já avançada (100% dos testes).
- **SC-003**: Na lista no celular, busca, abas e pelo menos 6 residentes cabem na primeira tela (390 × 844) no modo lista.
- **SC-004**: Na tela do residente, foto, nome e QR ficam visíveis sem rolar em 390 × 844 e 1440 × 900.
- **SC-005**: O percentual e a etiqueta conferem com a regra em 100% dos casos de teste, inclusive "Não informado", itens opcionais (que não alteram o percentual), listas e responsáveis.
- **SC-006**: A lista "o que falta" nunca nomeia nem mostra valor de item oculto ao perfil (100% dos testes de visibilidade).
- **SC-007**: No PC e no tablet, lista, cadastro novo e edição continuam iguais aos de hoje (comparação por capturas), salvo a etiqueta e os "Editar" de seção.
- **SC-008**: Contratos travados das features anteriores íntegros e suítes de frontend e backend verdes.

## Assumptions

- "Celular" é largura abaixo de 768 px, que é a menor largura testada como tablet no projeto (390/768/1440).
- O percentual usa os 25 itens que contam (FR-026) dentre os 45 do catálogo da 006; o planejamento confere os nomes contra o catálogo.
- O endereço conta como um item; não cada campo do endereço.
- Antecedentes clínicos vazios contam como não preenchidos (não há opção "nenhum"); se isso incomodar no uso, é ajuste futuro.
- Contar todos os itens para todos os perfis foi escolha consciente do usuário; o planejamento confere essa escolha com a Constitution e a regra da 006 de que um valor oculto nunca sai do servidor (o percentual revela no máximo quantos itens estão preenchidos, nunca qual nem o valor).
- O passo a passo é só para criar; voltar a um cadastro incompleto é feito pela edição.
- Quem pode cadastrar, editar, arquivar e ver cada item continua como na 006.
- A preferência lista/cards fica guardada no aparelho e não precisa acompanhar o usuário em outro aparelho.
- O nome do botão "Salvar" da edição no celular substitui "Salvar cadastro" só no celular.

## Dependencies

- **Feature 006 (residentes):** catálogo de itens, visibilidade por perfil, validações e máscaras, controle de alteração simultânea, histórico, aviso de alterações não salvas, telas de lista, cadastro, perfil e QR.
- **Feature 007 (CEP):** preenchimento e bloqueio do endereço.
- **Feature 004 (acesso):** sessão e perfis.
- **Regra "mostrar estrutura antes":** D5 precisa de protótipo aprovado antes de implementar.

## References

- [Ajustes de telas pedidos pelo usuário](../../../.docs/ajustes-telas-formularios.md)
- Protótipos aprovados: [lista](../../../.docs/prototipos/residentes-celular/1-lista.html), [cadastro novo](../../../.docs/prototipos/residentes-celular/2-cadastro-novo.html), [tela do residente](../../../.docs/prototipos/residentes-celular/3-perfil.html)
- [Spec da 006](../006-residentes-cadastro-qr/spec.md) e [da 007](../007-busca-cep/spec.md)
- [Wireframes](../../../.docs/design-system/wireframes/wireframes-casa-belotti.html), rotas da lista, `#resident-new` e do perfil
