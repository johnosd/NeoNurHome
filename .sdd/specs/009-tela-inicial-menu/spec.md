# Feature Specification: Tela inicial (Visão geral) com menu lateral no PC e barra inferior no celular, e Configurações com Contas, Perfis de acesso e Logs

**Feature Branch:** `009-tela-inicial-menu`  
**Created:** 2026-12-08  
**Status:** Convergida

## Context

Hoje a área da equipe abre em "Olá, {nome}" com botões soltos (Residentes, Alterar senha e, para o gestor, Equipe e Acessos) e um cabeçalho horizontal com logo, links, nome/perfil e "Sair" (`HomePage.tsx`/`AppShell.tsx`, features 004 e 006). O usuário quer a tela inicial e o menu do wireframe de referência (`.docs/design-system/wireframes/wireframes-casa-belotti.html#admin`, "Painel administrativo"), conforme a captura de PC enviada em 2026-12-08: barra lateral com a marca, itens de navegação, "Ver página institucional" e "Sair"; topo com o contexto da tela e o chip do perfil; conteúdo "Visão geral" com "Cadastrar residente", "Localizar residente" e números do dia.

O wireframe no celular troca a barra lateral por uma barra inferior (Painel, Residentes, Cuidados, Mais). O usuário avaliou que **a versão de celular "está muito ruim e precisa ser melhorada"**: a direção escolhida é manter a barra inferior com "Mais", melhorada, e a proposta visual será mostrada em protótipo antes da execução.

Vários itens do wireframe dependem de módulos que ainda não existem (cuidados, medicação, materiais/fraldas, histórico). Esta feature entrega a **moldura de navegação** e a **Visão geral** com o que já tem dado; o restante entra com cada módulo.

## Scope

### Included

- **Moldura das telas internas no PC e no tablet (≥ 768 px):** barra lateral fixa com marca (símbolo + nome da instituição), itens de navegação, rodapé com "Ver página institucional" e "Sair"; topo com nome da instituição + título da tela atual e o chip do perfil (iniciais, nome, perfil e ⌄ com "Alterar senha" e "Sair").
- **Itens do menu:** Visão geral, Residentes, Cuidados, Medicação, Materiais, Histórico e Configurações. Cuidados, Medicação, Materiais e Histórico aparecem **acinzentados e não clicáveis** até seus módulos existirem. Configurações (só gestor) se expande em **Contas**, **Perfis de acesso** e **Logs**.
- **Contas:** a tela de contas que já existe, com as ações atuais (criar, redefinir senha, trocar o perfil, desbloquear, desativar/reativar), sem o atalho para a visibilidade, que passa a Perfis de acesso.
- **Perfis de acesso:** hoje só a visibilidade dos campos por perfil (a tela existente); é o lugar onde, no futuro, entram outros perfis.
- **Logs:** tela nova que centraliza os registros da ferramenta: o registro de acessos (entradas, saídas, bloqueios, mudanças de conta) e o histórico de alterações dos cadastros de todos os residentes, em ordem do mais recente, com filtros. O histórico de cada residente continua também no menu ⋯ do perfil dele.
- **Moldura no celular (< 768 px):** topo compacto e barra inferior fixa com Painel, Residentes e "Mais"; "Mais" abre uma folha com os demais itens (desabilitados inclusos), Configurações (gestor), "Ver página institucional", "Alterar senha" e "Sair". A barra some em formulários.
- **Tela inicial "Visão geral"** (substitui o "Olá, {nome}"): título e subtítulo, "Cadastrar residente" (perfis que podem cadastrar), "Localizar residente" (abre a lista) e o total de residentes ativos.
- **Protótipo navegável (PC e celular) e capturas em 390 e 1440 px**, aprovados pelo usuário antes da execução (gate no `sdd-plan`).
- **Emendas nas specs anteriores** que esta feature altera (004 FR-018 no celular; 004 FR-021 quanto ao conteúdo da tela inicial; 008 quanto ao cabeçalho do app) e **atualização do wireframe de referência** ao concluir.

### Out of Scope

- Filtros "Data da consulta" e "Plantão", os números "Com registros no plantão" e "Trocas na data consultada", e o bloco "Acompanhamento dos residentes" (tabela com ficha, trocas, "Abrir residente" e "Registrar cuidado"): entram com os módulos de cuidados e fraldas, que ainda não existem.
- **Nomes, fotos ou qualquer dado de residente na tela inicial**: decisão do usuário (mantém a 004 FR-021, "a área inicial não exibe dados assistenciais"); a tela inicial mostra só a contagem.
- As telas de Cuidados, Medicação, Materiais e Histórico (nem telas vazias "em construção").
- "Mapa e definições" (existe só no protótipo do wireframe).
- Mudar o conteúdo das telas de Residentes, Contas, Visibilidade, QR e Alterar senha; muda só a moldura em volta delas (e Contas perde o atalho para a visibilidade).
- Criar perfis além de gestor, enfermeiro e cuidador (Perfis de acesso fica preparado para isso; vai para Ideias Futuras).
- Logs de erros técnicos do servidor ou da nuvem: "Logs" trata só de registros de uso da ferramenta (acessos e alterações de cadastro).
- Mudar regras de acesso, perfis ou permissões (004/006); o servidor continua sendo quem decide.
- Ligar o módulo de residentes na produção.

## Clarifications

### Sessão 2026-12-08

- Q: Como aparecem Cuidados, Medicação, Materiais e Histórico, que ainda não têm código? → A: Mostrar desabilitados.
- Q: Os desabilitados mostram algum aviso ("Em breve")? → A: Só acinzentado.
- Q: O que o painel mostra agora, sem os módulos de cuidados/fraldas? → A: Só o que tem dado (data, plantão, fichas e trocas entram com os módulos).
- Q: Onde ficam Alterar senha, Equipe e Registro de acessos? → A: "Configurações > Equipe e acesso": item Configurações com subitens (Equipe e acesso, Registro de acessos, Visibilidade dos campos; só gestor); "Alterar senha" e "Sair" ficam no chip do perfil.
- Q: Direção de navegação no celular a prototipar? → A: Barra inferior + "Mais" (melhorada em relação ao wireframe).
- Q: Atalhos fixos da barra inferior? → A: Painel, Residentes e Mais (Cuidados entra quando existir).
- Q: Em que telas do celular a barra inferior aparece? → A: Telas principais; some em formulários; o ＋ flutuante da lista sobe para ficar acima dela.
- Q: A tabela do painel ganha algo? → A: (Respondido "Cadastro incompleto", depois superado pela decisão sobre a FR-021 abaixo: não há tabela.)
- Q: Com o módulo de residentes desligado (produção), o que o painel mostra? → A: Painel sem o bloco de residentes; "Residentes" some do menu, como hoje.
- Q: "Mapa e definições" e "Ver página institucional"? → A: Omitir o Mapa; manter "Ver página institucional".
- Q: Quando fazer o protótipo HTML + capturas? → A: No `sdd-plan`, como gate antes da execução.
- Q: Onde fica o "Sair" no celular, já que a 004 FR-018 exige "Sair" visível em toda tela interna? → A: Dentro de "Mais" e do chip do perfil (a um toque); emenda da FR-018 só para o celular; no PC continua sempre visível.
- Q: A tela inicial pode listar residentes (nome, foto), substituindo a 004 FR-021? → A: Não; só contagem.
- Revisão do usuário sobre Configurações: separar em "contas: cria conta, edita, troca senha, bloqueia; acesso: gerencia perfis e acessos; logs: centralizaria os logs da ferramenta aqui" — "todos dentro de Configurações".
- Q: O que entra em "Acesso"? → A: Hoje só a visibilidade dos campos; no futuro, outros perfis ("ajuste o nome se julgar necessário"): nome adotado **Perfis de acesso**; a troca de perfil de cada conta continua em Contas.
- Q: O que entra em "Logs" nesta feature? → A: Registro de acessos **e** histórico de alterações dos residentes, já nesta feature.
- Q (execução): Contas não tem hoje "editar" (nome/usuário) nem bloqueio manual (o bloqueio é automático, por tentativas). Como seguir? → A: Manter as ações atuais: "editar" = Alterar perfil e "bloquear" = Desativar; editar nome/usuário vai para Ideias Futuras.
- Q (execução): Com o módulo de residentes desligado, como fica "Perfis de acesso"? → A: Esconder o item, como o atalho é escondido hoje.
- Q (execução): Com residentes desligados, que frase fica abaixo de "Visão geral" (a captura dizia "Bem-vinda")? → A: "Boas-vindas à área da equipe.", seguida do aviso.
- Q (convergência): No PC, Perfis de acesso, Logs e Alterar senha ficam a 2 cliques, e o SC-001 dizia 1. → A: Aceitar 2 cliques (desenho aprovado); SC-001 ajustado.
- Q (convergência): Como manter "Sair" à vista em telas baixas (FR-011)? → A: Menu compacto abaixo de 760 px de altura; se ainda faltar, o menu rola e o rodapé fica.
- Q (execução): Que nome acompanha o símbolo na moldura? → A: "Casa de Repouso Belotti" (o nome já cadastrado no conteúdo do site).

## Divergências do wireframe (exigem permissão do usuário)

Aprovadas nesta sessão (as respostas acima):

- **D1** Cuidados, Medicação, Materiais e Histórico aparecem acinzentados e não clicáveis (no wireframe são links ativos).
- **D2** "Equipe e acesso" do menu vira "Configurações", com os subitens Contas, Perfis de acesso e Logs; Logs é uma tela que o wireframe não tem (reúne o registro de acessos e o histórico dos residentes); seu desenho é mostrado no protótipo.
- **D3** A Visão geral não tem "Data da consulta", "Plantão", "Com registros no plantão", "Trocas na data consultada" nem o bloco "Acompanhamento dos residentes".
- **D4** "Mapa e definições" é omitido.
- **D5** Celular: a barra inferior tem Painel, Residentes e Mais (sem Cuidados) e some em formulários; "Sair" fica em "Mais" e no chip.
- **D6** Com o módulo de residentes desligado, a Visão geral não tem o bloco de residentes e o menu não tem "Residentes".
- **D7** O aviso de revisão do protótipo ("O painel é uma proposta de acompanhamento simples…") é omitido.

A confirmar no protótipo (gate do `sdd-plan`):

- **D8** Textos que citam dados de demonstração ou plantão: o número "Residentes na demonstração" vira "Residentes ativos"; o chip mostra nome e perfil reais em vez de "Conta demonstrativa"; o subtítulo "Acompanhe os registros do plantão e abra o residente para continuar." precisa de texto coerente com o que a tela oferece hoje (proposta a mostrar).
- **D9** Melhorias do celular em relação ao wireframe (topo compacto, conteúdo da folha "Mais", posição do ＋ flutuante): detalhadas no protótipo.

## User Scenarios & Testing

### User Story 1 - Navegar pela área da equipe no PC pela barra lateral (Priority: P1)

Como membro da equipe usando o computador, quero um menu lateral sempre visível com os módulos do sistema, para ir direto ao que preciso e saber onde estou.

**Why this priority:** é a base de todas as telas internas e o pedido principal ("menu lateral e itens conforme foto").

**Independent Test:** entrar como gestor em 1440 px, ver a barra lateral com os itens na ordem do wireframe, abrir Residentes e voltar à Visão geral pelo menu, conferir o item atual destacado, e entrar como cuidador e conferir que Configurações não aparece.

**Acceptance Scenarios:**

1. **Given** um gestor conectado em tela ≥ 768 px, **When** abre qualquer tela interna, **Then** vê a barra lateral com marca, Visão geral, Residentes, Cuidados, Medicação, Materiais, Histórico e Configurações, e no rodapé "Ver página institucional" e "Sair".
2. **Given** a barra lateral, **When** o usuário está em `/app/residentes` ou em qualquer tela de um residente, **Then** "Residentes" aparece marcado como item atual (também para leitor de tela).
3. **Given** um cuidador ou enfermeiro, **When** vê a barra lateral, **Then** Configurações não aparece.
4. **Given** um gestor, **When** abre Configurações, **Then** vê Contas, Perfis de acesso e Logs; Contas abre a gestão de contas, Perfis de acesso abre a visibilidade dos campos e Logs abre os registros centralizados.
5. **Given** os itens Cuidados, Medicação, Materiais e Histórico, **When** o usuário clica neles ou os alcança pelo teclado, **Then** nada acontece, aparecem acinzentados e o leitor de tela os anuncia como indisponíveis.
6. **Given** o topo da tela, **When** o usuário abre o ⌄ do chip do perfil, **Then** vê "Alterar senha" e "Sair".
7. **Given** um formulário com alterações não salvas, **When** o usuário escolhe outro item do menu ou "Sair", **Then** recebe a mesma confirmação de saída que já existe hoje.

### User Story 2 - Começar o turno pela Visão geral (Priority: P1)

Como membro da equipe, ao entrar quero uma tela inicial com o que posso fazer agora (cadastrar e localizar residentes) e quantos residentes ativos há.

**Why this priority:** é a tela que o usuário pediu ("tela inicial") e substitui o "Olá, {nome}".

**Independent Test:** entrar como gestor e ver "Visão geral", "Cadastrar residente", "Localizar residente" e o total de residentes ativos igual ao da aba Ativos da lista; entrar como cuidador e não ver "Cadastrar residente".

**Acceptance Scenarios:**

1. **Given** um usuário que pode cadastrar residentes, **When** entra em `/app`, **Then** vê o título "Visão geral", o subtítulo, "Cadastrar residente", "Localizar residente" e o número de residentes ativos.
2. **Given** um perfil que não pode cadastrar residentes, **When** abre a Visão geral, **Then** não vê "Cadastrar residente" e vê o restante.
3. **Given** a Visão geral, **When** toca em "Cadastrar residente", **Then** abre o cadastro (passo a passo no celular, formulário no PC, como na 008); **When** toca em "Localizar residente", **Then** abre a lista de residentes.
4. **Given** a Visão geral, **Then** nenhum nome, foto ou outro dado de residente aparece nela.
5. **Given** o módulo de residentes desligado, **When** abre a Visão geral, **Then** vê o título e uma mensagem curta, sem "Cadastrar residente", "Localizar residente" nem contagem, e o menu não tem "Residentes".

### User Story 3 - Navegar pelo celular com barra inferior e "Mais" (Priority: P2)

Como cuidador usando o celular, quero alcançar as telas com o polegar e sem um menu que ocupe a tela inteira.

**Why this priority:** o usuário considera o celular do wireframe "muito ruim"; depende da aprovação do protótipo.

**Independent Test:** em 390 px, entrar, ver a barra inferior com Painel, Residentes e Mais; abrir Residentes; abrir "Mais", ver os itens desabilitados, Alterar senha e Sair; abrir o cadastro novo e conferir que a barra some.

**Acceptance Scenarios:**

1. **Given** um usuário em tela < 768 px, **When** abre a Visão geral, a lista de residentes ou o perfil de um residente, **Then** vê o topo compacto e a barra inferior com Painel, Residentes e Mais, com o item atual marcado, e não vê a barra lateral.
2. **Given** a barra inferior, **When** toca em "Mais", **Then** abre uma folha com Cuidados, Medicação, Materiais e Histórico (acinzentados), Configurações e seus subitens (só gestor), "Ver página institucional", "Alterar senha" e "Sair".
3. **Given** a folha "Mais" aberta, **When** toca fora dela, aperta Esc ou toca em fechar, **Then** ela fecha e o foco volta ao botão "Mais".
4. **Given** o passo a passo do cadastro, a edição de um residente ou a troca de senha, **When** abertos no celular, **Then** a barra inferior não aparece.
5. **Given** a lista de residentes no celular, **Then** o ＋ flutuante fica acima da barra inferior, sem cobrir nenhum item dela.
6. **Given** o chip do perfil no topo do celular, **When** tocado, **Then** oferece "Alterar senha" e "Sair".

### User Story 4 - Consultar todos os registros da ferramenta em Logs (Priority: P3)

Como gestor, quero ver num só lugar quem entrou no sistema e quem alterou o cadastro de cada residente, para conferir o que aconteceu sem abrir residente por residente.

**Why this priority:** é tela nova, com trabalho no servidor; a navegação (P1/P2) entrega valor sem ela, e o registro de acessos e o histórico por residente já existem separados.

**Independent Test:** como gestor, entrar, alterar o cadastro de dois residentes, abrir Configurações › Logs e ver a entrada e as duas alterações, do mais recente ao mais antigo; filtrar por "Residentes" e por um residente e ver só as alterações dele; como cuidador, tentar abrir o endereço de Logs e ser recusado.

**Acceptance Scenarios:**

1. **Given** um gestor, **When** abre Logs, **Then** vê numa lista única, do mais recente ao mais antigo, os eventos de acesso (como no Registro de acessos atual) e as alterações de cadastro de residentes (criação, alteração de campo com valor anterior e novo, arquivamento/reativação, anexos), cada um com data e hora, autor e descrição.
2. **Given** a lista de Logs, **When** o gestor filtra por tipo (Acessos ou Residentes), por período, por pessoa da equipe ou por residente, **Then** vê só os eventos que atendem a todos os filtros escolhidos.
3. **Given** muitos eventos, **When** a lista passa do tamanho de uma página, **Then** ela é paginada como o Registro de acessos atual.
4. **Given** um evento de residente, **When** o gestor o toca, **Then** pode abrir o residente (ou o histórico dele).
5. **Given** um enfermeiro ou cuidador, **When** tenta abrir Logs por endereço direto, **Then** o servidor recusa, como nas demais telas de Configurações.
6. **Given** o módulo de residentes desligado, **When** o gestor abre Logs, **Then** vê só os eventos de acesso, sem filtro de residente.

### Edge Cases

- **Troca de senha obrigatória** (004): sem barra lateral, sem barra inferior e sem links; só a tela de troca e "Sair" visível, como hoje.
- **Falha ao carregar a contagem de residentes:** a Visão geral continua usável (botões funcionam) e mostra que o número não pôde ser carregado, sem quebrar a moldura.
- **Nenhum residente cadastrado:** a contagem mostra 0 e "Cadastrar residente" continua disponível para quem pode cadastrar.
- **Nome longo do usuário** no chip: abrevia sem empurrar o topo nem criar rolagem horizontal.
- **Tela entre 768 px e 1023 px** (tablet): barra lateral, como no wireframe, sem rolagem horizontal.
- **Girar o celular** de retrato para paisagem (≥ 768 px): troca barra inferior por barra lateral sem perder o que foi digitado (regra de rotação da 008 continua valendo para o passo a passo).
- **Zoom de 200 %** e texto ampliado: itens do menu continuam legíveis e alcançáveis.
- **Sessão expirada** ao navegar pelo menu: mesmo comportamento atual (volta ao `/entrar` com retorno seguro).
- **Telas da 008 que já têm topo próprio** ("‹ Residentes", "Editar", ⋯): convivem com o topo compacto sem duplicar o título; arranjo mostrado no protótipo.

## Requirements

### Functional Requirements

- **FR-001:** Em telas internas com largura ≥ 768 px, o sistema DEVE exibir uma barra lateral com a marca da instituição (link para a Visão geral), os itens de navegação na ordem Visão geral, Residentes, Cuidados, Medicação, Materiais, Histórico, Configurações, e no rodapé "Ver página institucional" e "Sair".
- **FR-002:** O item correspondente à tela atual DEVE ficar destacado e marcado como página atual para tecnologias assistivas; telas de um residente (perfil, edição, QR, cadastro) marcam "Residentes", e as telas de Configurações marcam Configurações e o subitem.
- **FR-003:** Cuidados, Medicação, Materiais e Histórico DEVEM aparecer acinzentados, sem levar a lugar algum, e ser anunciados como indisponíveis por leitor de tela; não DEVEM exibir etiqueta textual ("Em breve").
- **FR-004:** "Configurações" DEVE aparecer só para o perfil gestor e agrupar, nesta ordem, **Contas** (a gestão de contas hoje em `/app/equipe`), **Perfis de acesso** (a visibilidade dos campos hoje em `/app/equipe/visibilidade`) e **Logs**. O servidor DEVE recusar essas telas a outros perfis.
- **FR-004a:** Contas DEVE manter todas as ações atuais (criar, redefinir senha, trocar perfil, desbloquear, desativar/reativar) e NÃO DEVE ter mais o atalho para a visibilidade dos campos.
- **FR-004b:** Logs DEVE reunir numa lista única, do mais recente ao mais antigo, os eventos do registro de acessos (004) e as alterações de cadastro de todos os residentes (006/008: criação, alteração de campo com valor anterior e novo, arquivamento, reativação, anexos), cada um com data e hora, autor, tipo e descrição.
- **FR-004c:** Logs DEVE permitir filtrar por tipo (Acessos, Residentes), período, pessoa da equipe e residente, combinando os filtros, e paginar a lista.
- **FR-004d:** Um evento de residente em Logs DEVE oferecer o caminho para abrir aquele residente; o histórico de cada residente DEVE continuar disponível no menu ⋯ do perfil dele.
- **FR-004e:** Logs DEVE respeitar as regras de visibilidade e de registro já existentes: não mostra senhas nem dados que hoje não aparecem no registro de acessos ou no histórico do residente, e não altera nem apaga nenhum registro.
- **FR-004f:** Com o módulo de residentes desligado, Logs DEVE mostrar só os eventos de acesso, sem o filtro de residente.
- **FR-004g:** O endereço atual do Registro de acessos (`/app/acessos`) DEVE continuar funcionando, levando a Logs filtrado por Acessos.
- **FR-005:** "Residentes" DEVE sumir do menu (lateral, inferior e "Mais") quando o módulo de residentes estiver desligado, como hoje. Nesse caso, "Perfis de acesso" (que hoje só controla campos de residente) também some do menu, da folha "Mais" e das abas de Configurações.
- **FR-006:** O topo das telas internas DEVE mostrar o nome da instituição e o título da tela atual, e o chip do perfil com iniciais, nome e perfil do usuário; o ⌄ do chip DEVE abrir "Alterar senha" e "Sair".
- **FR-007:** Em telas internas com largura < 768 px, o sistema DEVE trocar a barra lateral por um topo compacto e uma barra inferior fixa com Painel, Residentes e Mais.
- **FR-008:** "Mais" DEVE abrir uma folha com os itens desabilitados (FR-003), Configurações e subitens (gestor), "Ver página institucional", "Alterar senha" e "Sair"; a folha DEVE fechar por toque fora, Esc ou botão de fechar, devolvendo o foco ao botão "Mais", e manter o foco dentro dela enquanto aberta.
- **FR-009:** A barra inferior NÃO DEVE aparecer no cadastro novo, na edição de residente nem na troca de senha; nas demais telas internas, DEVE aparecer.
- **FR-010:** No celular, o botão flutuante ＋ da lista de residentes DEVE ficar acima da barra inferior sem sobrepor seus itens.
- **FR-011:** "Sair" DEVE estar sempre visível no PC/tablet (rodapé da barra lateral) e, no celular, a no máximo um toque (em "Mais" e no chip). Emenda a 004 FR-018 só quanto à visibilidade no celular; o encerramento no servidor e a proteção contra voltar/atualizar continuam iguais.
- **FR-012:** `/app` DEVE mostrar a Visão geral: título "Visão geral", subtítulo, "Cadastrar residente" (só se o perfil puder cadastrar), "Localizar residente" (abre `/app/residentes`) e o número de residentes ativos.
- **FR-013:** A Visão geral NÃO DEVE exibir nome, foto ou qualquer outro dado de um residente; só a contagem de ativos (mantém a 004 FR-021 quanto a dados assistenciais). "Alterar senha" e os atalhos do gestor (Gestão da equipe e Registro de acessos), que a FR-021 punha na tela inicial, passam ao chip e a Configurações › Contas e Logs (FR-004, FR-006).
- **FR-014:** O número de residentes ativos DEVE ser o mesmo da aba Ativos da lista de residentes para o mesmo usuário.
- **FR-015:** Com o módulo de residentes desligado, a Visão geral DEVE mostrar só o título e uma mensagem curta, sem botões de residentes nem contagem.
- **FR-016:** Se a contagem não puder ser carregada, a Visão geral DEVE continuar mostrando os botões e informar que o número não está disponível.
- **FR-017:** Toda navegação pelo menu, barra inferior, folha "Mais", chip e marca DEVE passar pela confirmação de saída com alterações não salvas que já existe.
- **FR-018:** Na troca de senha obrigatória, a moldura NÃO DEVE mostrar menu, barra inferior, folha "Mais" nem "Alterar senha" no chip; só "Sair".
- **FR-019:** A moldura NÃO DEVE gerar rolagem horizontal entre 320 px e 1920 px, nem com zoom de 200 %; alvos de toque no celular DEVEM ter ao menos 44 × 44 px.
- **FR-020:** Os textos e a estrutura DEVEM seguir o wireframe `#admin` e a captura de PC de 2026-12-08, com as divergências D1 a D9; qualquer outra mudança exige permissão do usuário.
- **FR-021:** A estrutura do PC e a proposta do celular DEVEM ser aprovadas pelo usuário em protótipo navegável e capturas em 390 e 1440 px antes da execução; a aprovação é registrada no `evidence.md` da feature.
- **FR-022:** Ao concluir, o wireframe de referência DEVE ser atualizado com a moldura e a Visão geral aprovadas, e as specs 004 (FR-018, FR-021) e 008 (cabeçalho do app) DEVEM receber nota de emenda apontando para esta feature.

### Key Entities

- **Item de navegação:** rótulo, ícone, destino (ou nenhum, se desabilitado), perfis que o veem, estado (ativo, atual, desabilitado) e subitens (Configurações).
- **Evento de log:** data e hora, autor (conta da equipe), tipo (acesso ou residente), descrição e, quando for de residente, o residente e o campo com valor anterior e novo. Vem dos registros que já existem (registro de acessos da 004 e histórico da 006); a feature só os reúne para leitura.
- **Resumo da Visão geral:** número de residentes ativos visíveis ao usuário e se ele pode cadastrar residentes; nenhum dado individual.

## Success Criteria

### Measurable Outcomes

- **SC-001:** A partir da Visão geral, no PC, Residentes, Cadastrar residente, Contas e Sair são alcançados em 1 clique, e Perfis de acesso, Logs e Alterar senha em no máximo 2; no celular, qualquer um deles em no máximo 2 toques.
- **SC-002:** Em 320, 390, 768, 1024 e 1440 px e com zoom de 200 %, nenhuma tela interna apresenta rolagem horizontal causada pela moldura.
- **SC-003:** 100 % dos itens de navegação são alcançáveis e acionáveis só pelo teclado, e os itens desabilitados são anunciados como indisponíveis.
- **SC-004:** A contagem de residentes ativos da Visão geral coincide com a aba Ativos em todos os perfis testados.
- **SC-005:** Nenhum nome, foto ou dado de residente aparece em `/app` (verificado nos três perfis).
- **SC-007:** Uma alteração de cadastro de residente e uma entrada no sistema aparecem em Logs, com autor e horário corretos, na próxima vez que a tela é aberta; filtrar por um residente mostra exatamente os mesmos eventos do histórico desse residente.
- **SC-006:** O usuário aprova o protótipo (PC e celular) antes do início da execução, e a tela entregue corresponde ao protótipo aprovado nas capturas de 390 e 1440 px.

## Assumptions

- "Tablet" segue o PC: a barra lateral aparece a partir de 768 px, mesmo ponto de corte da 008 (`MOBILE_QUERY`).
- "Visão geral" (PC) e "Painel" (barra inferior do celular) são a mesma tela, `/app`, como no wireframe.
- A contagem de ativos usa o que o servidor já informa ao listar residentes (incluindo a permissão de cadastrar); não há regra nova de permissão.
- A saudação "Olá, {nome}" deixa de ser o título da tela inicial; nome e perfil passam ao chip do topo.
- Ícones seguem o conjunto do design system/wireframe (casa, pessoas, prancheta, pílula, gota, relógio, escudo/engrenagem).
- Testes existentes que esperam "Olá, {nome}" ou "Sair" dentro do cabeçalho (E2E/unidade da 004) serão adaptados no `sdd-plan`/`sdd-execute`; nenhum contrato travado (`contract-tests.lock`) depende desses textos.
- Logs lê os registros que já existem; não cria registros novos de uso (ex.: quem abriu qual tela) e não muda a retenção do registro de acessos (decisão ainda em aberto na 004).
- Os filtros de Logs (tipo, período, pessoa, residente) são os mínimos para "centralizar"; outros filtros, exportação ou impressão dos logs ficam para depois.
- Os itens desabilitados ficam no menu até a entrega de cada módulo, quando passam a ser links.

## Dependencies

- Feature 004 (sessão, perfis, Alterar senha, Equipe, Acessos, Sair; FR-018 e FR-021 emendadas aqui).
- Feature 006 (lista de residentes, permissão de cadastrar, visibilidade dos campos).
- Feature 008 (corte de 768 px, ＋ flutuante, passo a passo, topo próprio das telas de residente).
- Design system e wireframe V7 (`.docs/design-system/`).

## References

- Wireframe de referência: `.docs/design-system/wireframes/wireframes-casa-belotti.html#admin` (`B.pages.admin`, `shell()`, `navItems`).
- Captura de PC enviada pelo usuário em 2026-12-08 (Visão geral, barra lateral, chip "GE").
- Telas atuais: `frontend/src/features/access/HomePage.tsx`, `AppShell.tsx`, `routes.ts`.
- `.planning/memory/estrutura-visual-aprovacao.md` (aprovação prévia e fidelidade ao wireframe).
- Specs: `.sdd/specs/004-acesso-equipe/spec.md` (FR-018, FR-021), `.sdd/specs/008-residentes-celular/spec.md`.
