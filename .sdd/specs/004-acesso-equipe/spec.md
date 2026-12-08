# Feature Specification: Acesso da equipe por usuário e senha com cadastro prévio

**Feature Branch:** `004-acesso-equipe`  
**Created:** 2026-12-06  
**Status:** Convergida

## Context

O backlog previa a feature `login-google` (“Acesso da equipe com Google via Firebase Authentication”). Em 06/12/2026 o usuário reabriu a decisão: **nem todo colaborador da Casa Belotti tem conta Google**, então o acesso passa a ser por **usuário e senha**. Além disso, **o acesso precisa ser cadastrado previamente**, para que ninguém de fora entre no aplicativo interno. Esta feature substitui `login-google` (a linha do backlog é renomeada) e **revoga, nesta parte, a decisão “login Google como fluxo inicial”** da ADR-001 e da referência de arquitetura; a emenda formal é tarefa do `sdd-plan`.

Esta feature entrega a porta de entrada do sistema interno: entrar, sair, sessão, gestão de contas e registro de acessos. **Não entrega nenhum módulo assistencial** (residentes, registros de cuidado, PDF). A landing pública continua aberta e sem login.

Princípios herdados que continuam valendo: a autenticação comprova quem a pessoa é, e **o acesso é concedido pelo cadastro interno** (vínculo ativo e perfil atribuído por gestor autorizado); a identidade interna e a autoria independem do mecanismo de autenticação; ninguém atribui o próprio perfil.

## Scope

### Included

- Tela de entrada com nome de usuário e senha, alcançável pelo “Acesso da equipe” da landing, no lugar do aviso “acesso em preparação”.
- Contas **somente cadastradas por gestor autorizado**; não existe autocadastro.
- Primeiro gestor criado pelo desenvolvedor por operação técnica, fora da interface.
- Senha temporária definida pelo gestor, com troca obrigatória no primeiro acesso e após cada redefinição; recuperação de senha esquecida pelo gestor.
- Troca da própria senha por quem está autenticado.
- Perfis `gestor`, `enfermeiro` e `cuidador`, atribuídos pelo gestor. Nesta feature o perfil só distingue quem administra contas de quem não administra.
- Gestão da equipe pelo gestor: criar, desativar, reativar, redefinir senha, desbloquear e alterar perfil.
- Proteção contra adivinhação de senha: bloqueio temporário após falhas seguidas e mensagem de falha genérica.
- Sessão que expira por inatividade e por limite de plantão, botão Sair, troca de conta segura em aparelho compartilhado.
- Área interna inicial mínima, protegida: nome e perfil do usuário, Alterar senha, Sair e, para gestor, Gestão da equipe e Registro de acessos.
- Registro de acessos: entradas, saídas, falhas, bloqueios e ações de gestão, consultável pelo gestor.
- Retorno, após a entrada, ao destino interno que o usuário tentava abrir, aceitando apenas caminhos internos.
- Páginas de entrada e internas fora de buscadores e do mapa do site.
- Preparação, por exigência da ADR-007, do mínimo de 1 instância em produção; a prévia segue por link com contas fictícias. A criação dos recursos de nuvem é passo posterior autorizado, fora desta entrega.

### Out of Scope

- Login com Google ou qualquer provedor social, e vínculo de conta Google (podem virar feature futura).
- Autocadastro, convite por link, recuperação por e-mail ou SMS, autenticação em dois fatores.
- Matriz completa de permissões por perfil (pendente de aprovação); esta feature só aplica a regra “gestor administra contas”.
- Módulos assistenciais: residentes, registros de cuidado, histórico, fotos, PDF, QR code. O retorno por QR será integrado quando o fluxo de residentes existir.
- Exclusão definitiva de contas, importação em massa, vários estabelecimentos ou perfis personalizados.
- Aviso de “primeira visita lenta” da landing (mínimo 0 instâncias): deixa de existir ao restaurar o mínimo de 1 instância, sem tratamento próprio.
- Alterar o H1, o botão “Conversar pelo WhatsApp” ou a estrutura visual da landing além do destino de “Acesso da equipe”; qualquer mudança de estrutura exige maquete aprovada antes.

## Clarifications

### Sessão 2026-12-06

Origem: pedido do usuário para rever o login, pois colaboradores sem conta Google precisam de usuário e senha e o acesso deve ser cadastrado previamente para impedir entrada de qualquer pessoa.

- Q: Qual o método de entrada? → A: Usuário e senha para todos. Google fica fora do escopo.
- Q: O que a pessoa digita como usuário? → A: Nome de usuário definido pelo gestor, sem exigir e-mail.
- Q: Como é a primeira senha e a recuperação? → A: O gestor define uma senha temporária, com troca obrigatória no primeiro acesso, e redefine quando for esquecida. Não depende de e-mail nem SMS.
- Q: Quem cadastra e administra as contas? → A: Gestores, em tela da própria aplicação. O primeiro gestor é criado pelo desenvolvedor por operação técnica, pois ninguém pode se cadastrar sozinho.
- Q: Como é a sessão? → A: Expira por inatividade e por limite de plantão, com botão Sair e sem “lembrar de mim”. Valores iniciais: 30 minutos parado e 12 horas no total (premissa ajustável).
- Q: Como proteger contra adivinhação de senha? → A: Bloqueio temporário após falhas seguidas e mensagem genérica que não revela se o usuário existe. Valor inicial: 5 falhas seguidas, bloqueio de 15 minutos; o gestor vê e pode desbloquear (premissa ajustável).
- Q: Haverá registro de acessos? → A: Sim. Entradas, falhas e ações de gestão, consultáveis pelo gestor, sem guardar senhas.
- Q: Qual a regra de senha? → A: Mínimo de 6 caracteres, sem outras regras de composição (decisão do usuário; ver risco em Assumptions).

### Sessão 2026-12-06 (planejamento)

- Q: Como implementar a autenticação? → A: Própria no FastAPI com PostgreSQL (contas, hash de senha, bloqueio, sessão e registro), sem Firebase Authentication. Exige emenda às ADRs e à constitution (plano, T001).
- Q: Como fica a prévia, que a casa usa para validar a landing? → A: Continua por link, e o login da prévia só aceita contas fictícias; a restrição da ADR-007 passa a valer quando houver dado real ou interno. Resolve o marcador de FR-026.
- Q: Até onde esta feature vai na nuvem? → A: Pronta localmente, na imagem e no CI. Cloud SQL, mínimo de 1 instância e contas reais ficam como passo operacional posterior, com autorização e custo verificado.
- Q: O contrato 003-C02 exige "Acesso da equipe" como `button` no rodapé. → A: Preservar o papel: o botão passa a navegar para a entrada, sem editar o contrato. Resolve o marcador de FR-028.

## User Scenarios & Testing

### User Story 1 - Profissional cadastrado entra, usa e sai com segurança (Priority: P1)

Como profissional da casa com conta criada pelo gestor, quero entrar com meu usuário e senha, trocar a senha temporária e sair ao terminar, para acessar o sistema interno sem que pessoas sem cadastro consigam entrar.

**Independent Test:** Com um gestor criado tecnicamente e uma segunda conta de teste, abrir a landing, ativar “Acesso da equipe”, entrar com a senha temporária, trocar a senha, ver a área interna, sair, e confirmar que, sem conta, nada interno abre. Entrega valor mesmo sem a tela de gestão: contas podem ser criadas por operação técnica.

**Acceptance Scenarios:**

1. **Given** a landing, **When** o visitante ativa “Acesso da equipe”, **Then** chega à tela de entrada com campos de usuário e senha, sem aviso de “em preparação”, e consegue voltar à landing.
2. **Given** uma conta ativa com senha temporária, **When** entra com usuário e senha corretos, **Then** é obrigado a definir uma nova senha antes de qualquer outra tela e, depois, chega à área interna.
3. **Given** usuário inexistente, senha errada ou conta desativada, **When** tenta entrar, **Then** recebe a mesma mensagem genérica de falha, sem indicar qual dado falhou.
4. **Given** falhas seguidas acima do limite, **When** tenta novamente, **Then** a entrada fica bloqueada temporariamente, mesmo com a senha correta, e a mensagem orienta aguardar ou procurar o gestor sem revelar se a conta existe.
5. **Given** um visitante sem sessão, **When** abre diretamente qualquer endereço ou chamada interna, **Then** é levado à entrada (ou recebe recusa) e nenhum conteúdo interno é exibido.
6. **Given** um usuário autenticado, **When** aciona Sair, **Then** a sessão termina no servidor e, ao voltar pelo navegador ou atualizar, não vê conteúdo interno.
7. **Given** uma sessão parada além do limite de inatividade ou além do limite de plantão, **When** o usuário volta a agir, **Then** é levado à entrada e, após entrar, retorna ao destino interno que tentava abrir.
8. **Given** um endereço de retorno externo ou malformado, **When** o usuário entra, **Then** o destino é ignorado e ele chega à área interna inicial.
9. **Given** um aparelho compartilhado, **When** um usuário sai e outro entra, **Then** nenhum dado, nome ou tela do primeiro aparece ao segundo.

### User Story 2 - Gestor administra as contas da equipe (Priority: P2)

Como gestor, quero cadastrar, desativar e redefinir a senha dos profissionais e definir o perfil de cada um, para controlar quem acessa o sistema sem depender do desenvolvedor.

**Independent Test:** Entrar como gestor, criar uma conta com senha temporária, entrar com ela em outro navegador, redefinir a senha, desativar a conta e verificar que a sessão aberta perde o acesso. Entregável sobre a US1.

**Acceptance Scenarios:**

1. **Given** um gestor autenticado, **When** cria uma conta com nome completo, nome de usuário, perfil e senha temporária, **Then** a conta pode entrar e é obrigada a trocar a senha no primeiro acesso.
2. **Given** um nome de usuário já existente (ignorando maiúsculas e minúsculas), **When** o gestor tenta usá-lo, **Then** o cadastro é recusado com orientação para escolher outro.
3. **Given** um profissional que esqueceu a senha, **When** o gestor redefine, **Then** uma nova senha temporária é definida, as sessões da conta são encerradas e a troca volta a ser obrigatória.
4. **Given** uma conta ativa, **When** o gestor a desativa, **Then** ela não entra mais e uma sessão já aberta perde o acesso na próxima ação; o histórico e a autoria são preservados.
5. **Given** uma conta desativada, **When** o gestor a reativa, **Then** ela volta a poder entrar, com troca de senha obrigatória.
6. **Given** uma conta bloqueada por tentativas, **When** o gestor desbloqueia, **Then** ela pode tentar entrar de imediato.
7. **Given** um gestor, **When** altera o perfil de uma conta, **Then** o novo perfil vale na próxima ação dessa conta.
8. **Given** um usuário sem perfil de gestor, **When** tenta abrir a gestão da equipe ou o registro de acessos, ou usar suas chamadas, **Then** é recusado, e a recusa não depende apenas de ocultar o botão.
9. **Given** o único gestor ativo, **When** alguém tenta desativá-lo ou mudar seu perfil, **Then** a ação é recusada com explicação.

### User Story 3 - Gestor consulta quem entrou e quem administrou contas (Priority: P3)

Como gestor, quero ver o registro de entradas, falhas e ações de gestão, para identificar acesso indevido e saber quem fez cada alteração.

**Independent Test:** Gerar entradas, falhas, um bloqueio e uma redefinição de senha; abrir o registro como gestor e confirmar que cada evento aparece com autor, alvo e horário, sem senhas.

**Acceptance Scenarios:**

1. **Given** entradas, saídas, falhas e bloqueios, **When** o gestor abre o registro de acessos, **Then** vê cada evento com horário e usuário, em ordem do mais recente.
2. **Given** criação, desativação, reativação, redefinição, desbloqueio ou troca de perfil, **When** o gestor consulta, **Then** vê quem fez, em qual conta e quando.
3. **Given** muitos eventos, **When** filtra por período ou usuário, **Then** vê apenas os correspondentes.
4. **Given** qualquer evento, **When** exibido ou armazenado, **Then** nunca contém senha, nem tentativa de senha.

### User Story 4 - A prévia deixa de ser aberta (Priority: P2)

Como responsável pela operação, quero que a imagem e os scripts de publicação recusem subir o acesso com a produção em zero instâncias e que a prévia só aceite contas fictícias, para que a infraestrutura com login cumpra a ADR-007 emendada.

**Independent Test:** Executar o script de publicação em modo de simulação com banco configurado e mínimo 0 e confirmar a recusa; na prévia local, confirmar que só as contas fictícias semeadas entram.

**Acceptance Scenarios:**

1. **Given** a prévia com login, **When** alguém tenta entrar com uma conta que não é de teste, **Then** é recusado como qualquer conta inexistente, e nenhum dado real existe na prévia.
2. **Given** a configuração de produção com banco, **When** o script de publicação é executado com mínimo de instâncias igual a zero, **Then** ele se recusa, pois a produção com login exige ao menos 1 instância pronta.
3. **Given** as páginas de entrada e internas, **When** buscadores ou o mapa do site as consultam, **Then** elas são marcadas para não indexação e não constam do mapa.

### Edge Cases

- Digitação do nome de usuário com maiúsculas, acentos ou espaços nas pontas: a comparação ignora maiúsculas/minúsculas e espaços nas pontas; acentos não são aceitos em nomes de usuário.
- Duas abas ou dois aparelhos abertos com a mesma conta: Sair, redefinição e desativação valem para todos.
- Redefinição de senha enquanto o profissional está logado: a sessão atual é encerrada.
- O gestor esquece a própria senha: outro gestor redefine; se não houver outro gestor ativo, o desenvolvedor redefine por operação técnica.
- Troca de senha obrigatória interrompida (fechar a aba): no próximo acesso, a troca continua obrigatória.
- Nova senha igual à senha temporária: recusada.
- Rede cai ou o servidor falha durante a entrada: mensagem compreensível, sem criar sessão parcial nem revelar detalhes técnicos.
- Navegador com cookies bloqueados: mensagem informando que o acesso exige cookies.
- Perfil alterado ou conta desativada enquanto a pessoa usa o sistema: efeito na próxima ação, sem esperar a sessão expirar.
- Bloqueio por tentativas atinge uma conta de gestor: expira sozinho e o gestor pode ser desbloqueado por outro gestor.
- Tentativa de entrar por URL de retorno externa, com protocolo estranho ou aninhada: ignorada.
- Usuário com texto que parece senha digitado no campo de usuário: o registro de falhas não grava o texto informado quando não corresponde a uma conta.
- Texto ampliado a 200% e teclado: a tela de entrada permanece utilizável.
- Aparelho compartilhado com gerenciador de senhas do navegador: o campo de senha usa o tipo próprio para que o navegador possa gerenciá-la, sem exibir a senha.

## Requirements

### Functional Requirements

- **FR-001:** O acesso à área interna DEVE exigir nome de usuário e senha de uma conta previamente cadastrada, ativa e não bloqueada. NÃO DEVE existir autocadastro nem outro método de entrada.
- **FR-002:** Toda página, chamada e recurso internos DEVEM recusar solicitações sem sessão válida, verificando no servidor e não apenas na interface.
- **FR-003:** O “Acesso da equipe” da landing DEVE levar à tela de entrada, substituindo o aviso de acesso em preparação, sem alterar o restante da landing.
- **FR-004:** Falha de entrada por usuário inexistente, senha incorreta, conta desativada ou bloqueada DEVE exibir a mesma mensagem genérica, sem revelar qual condição ocorreu, nem por diferença perceptível de resposta.
- **FR-005:** Após 5 falhas seguidas (valor inicial) para uma conta, o sistema DEVE bloqueá-la por 15 minutos (valor inicial), inclusive para a senha correta. Entrada bem-sucedida zera a contagem.
- **FR-006:** A senha DEVE ter no mínimo 6 caracteres e NÃO DEVE exigir outras regras de composição. NÃO DEVE ser exibida, registrada nem armazenada de forma reversível.
- **FR-007:** O gestor DEVE poder criar uma conta informando nome completo, nome de usuário único (sem diferenciar maiúsculas de minúsculas), perfil e senha temporária.
- **FR-008:** Uma conta com senha temporária (nova, redefinida ou reativada) DEVE obrigar a troca antes de qualquer outra tela ou chamada interna; a nova senha DEVE ser diferente da temporária.
- **FR-009:** O usuário autenticado DEVE poder trocar a própria senha informando a senha atual.
- **FR-010:** O gestor DEVE poder redefinir a senha de uma conta; a redefinição DEVE encerrar as sessões dessa conta.
- **FR-011:** O gestor DEVE poder desativar e reativar contas. Contas NÃO DEVEM ser excluídas e nomes de usuário NÃO DEVEM ser reutilizados, preservando a autoria.
- **FR-012:** Desativação, mudança de perfil e redefinição DEVEM valer na próxima ação da conta afetada, sem esperar a expiração da sessão.
- **FR-013:** O gestor DEVE poder ver contas bloqueadas e desbloqueá-las.
- **FR-014:** O gestor DEVE poder atribuir e alterar o perfil (`gestor`, `enfermeiro`, `cuidador`). Nenhum usuário DEVE poder atribuir ou alterar o próprio perfil.
- **FR-015:** Somente o perfil `gestor` DEVE acessar a gestão da equipe e o registro de acessos, com recusa no servidor para os demais.
- **FR-016:** O sistema DEVE impedir desativar ou remover o perfil de gestor do último gestor ativo.
- **FR-017:** A sessão DEVE expirar por 30 minutos de inatividade e por 12 horas de duração total (valores iniciais), sem opção “lembrar de mim”.
- **FR-018:** O botão Sair DEVE estar visível em toda tela interna e DEVE encerrar a sessão no servidor; após Sair ou expirar, voltar ou atualizar a página NÃO DEVE exibir conteúdo interno, inclusive de dados mantidos em cache do navegador.
  - _Emenda (2026-12-08, [009](../009-tela-inicial-menu/spec.md) FR-011):_ abaixo de 768 px, "Sair" fica a um toque (folha "Mais" e chip do perfil) em vez de sempre visível; no PC e no tablet continua visível. O encerramento no servidor e a proteção contra voltar/atualizar não mudam.
- **FR-019:** Ao entrar após ser redirecionado, o usuário DEVE voltar ao destino interno solicitado; destinos externos, malformados ou inexistentes DEVEM ser ignorados em favor da área inicial.
- **FR-020:** Após Sair, nenhum dado do usuário anterior DEVE permanecer acessível a quem usar o aparelho em seguida.
- **FR-021:** A área interna inicial DEVE mostrar nome e perfil do usuário, Alterar senha e Sair; para gestor, também Gestão da equipe e Registro de acessos. NÃO DEVE exibir dados assistenciais.
  - _Emenda (2026-12-08, [009](../009-tela-inicial-menu/spec.md) FR-012/013):_ a área inicial passa a ser a "Visão geral". Nome e perfil ficam no chip do topo, "Alterar senha" no chip e na folha "Mais", e os atalhos do gestor em Configurações (Contas e Logs; o registro de acessos é consultado em Logs). Continua sem exibir dados assistenciais.
- **FR-022:** O sistema DEVE registrar entrada, saída, falha, bloqueio, desbloqueio, expiração e as ações de criar, desativar, reativar, redefinir senha e alterar perfil, com horário, autor e conta afetada. Falhas DEVEM registrar o usuário informado apenas quando corresponder a uma conta. Senhas, ou tentativas de senha, NÃO DEVEM ser registradas.
- **FR-023:** O gestor DEVE poder consultar o registro de acessos, do mais recente ao mais antigo, filtrando por período e por usuário. NÃO DEVE haver edição nem exclusão pela interface. [NEEDS CLARIFICATION: por quanto tempo o registro de acessos é mantido (prazo de retenção).]
- **FR-024:** A criação do primeiro gestor DEVE ocorrer por operação técnica documentada, sem expor essa capacidade pela interface ou por chamada pública, e sem gravar a senha em repositório ou log.
- **FR-025:** As páginas de entrada e internas DEVEM ser respondidas com instrução de não indexação e NÃO DEVEM constar do mapa do site.
- **FR-026:** A publicação de produção com acesso configurado DEVE exigir ao menos 1 instância pronta, e a prévia DEVE usar apenas contas e banco fictícios, nos termos da ADR-007 emendada. Decisão do plano: a prévia segue por link e o login dela só aceita contas fictícias (a restrição da ADR-007 passa a valer para dado real ou interno).
- **FR-027:** A tela de entrada e as telas internas DEVEM funcionar em 390, 768 e 1440 px, por teclado e com texto ampliado a 200%, com erros e estados anunciados de forma perceptível.
- **FR-028:** A landing pública DEVE continuar acessível sem login e preservar seus contratos (H1 com o nome da instituição, botão “Conversar pelo WhatsApp” sem mensagem). O contrato C02 da 003 exige “Acesso da equipe” como `button` no rodapé; o papel é preservado (botão que navega para a entrada).

### Key Entities

- **Conta de acesso:** nome completo, nome de usuário (único, imutável), perfil, estado (ativa, desativada), bloqueio temporário, indicação de troca de senha pendente, datas de criação e de última entrada. Identificador interno estável, independente do mecanismo de autenticação.
- **Perfil:** `gestor`, `enfermeiro` ou `cuidador`. Nesta feature, só `gestor` tem permissão adicional.
- **Sessão:** período autenticado de uma conta em um aparelho, com início, última atividade e fim, encerrável por Sair, expiração, redefinição ou desativação.
- **Registro de acesso:** evento com horário, tipo, autor, conta afetada e resultado, sem senhas.

## Success Criteria

### Measurable Outcomes

- **SC-001:** 100% das tentativas com usuário inexistente, senha errada, conta desativada ou conta bloqueada são recusadas, com mensagem idêntica.
- **SC-002:** Nenhuma página, chamada ou recurso interno responde com conteúdo a quem não tem sessão válida, verificado em todos os pontos de entrada internos.
- **SC-003:** Um profissional entra e chega à área interna em até 30 segundos no celular; o primeiro acesso, incluindo a troca de senha, em até 2 minutos.
- **SC-004:** O gestor cria uma conta utilizável em até 2 minutos.
- **SC-005:** Desativação, mudança de perfil e redefinição passam a valer na próxima ação da conta afetada, em até 1 minuto em qualquer aparelho.
- **SC-006:** Após Sair ou expiração, 100% das tentativas de reabrir conteúdo interno (voltar, atualizar, endereço direto) são recusadas.
- **SC-007:** 100% das entradas, falhas, bloqueios e ações de gestão testadas aparecem no registro, com 0 ocorrências de senha.
- **SC-008:** Um usuário sem perfil de gestor recebe recusa em 100% das tentativas de usar a gestão da equipe e o registro de acessos, inclusive por chamada direta.
- **SC-009:** Entrada e telas internas são utilizáveis por teclado, sem rolagem horizontal em 390, 768 e 1440 px e com texto a 200%.
- **SC-010:** A landing continua com seus contratos e testes, e o custo recorrente da infraestrutura permanece dentro do teto de R$ 150/mês.

## Assumptions

- Os limites de sessão (30 min de inatividade, 12 h de duração) e de bloqueio (5 falhas, 15 min) são valores iniciais ajustáveis em conteúdo/configuração, sem nova especificação.
- **Risco aceito pelo usuário:** senha mínima de 6 caracteres sem outras regras é fraca para dados de saúde. A mitigação desta feature é o bloqueio temporário, o registro de acessos e a troca obrigatória da senha temporária. Elevar o mínimo exige apenas mudar a regra; fica registrado como ponto de revisão antes de haver dados de residentes.
- Os perfis `gestor`, `enfermeiro` e `cuidador` seguem o plano de produto; a matriz de permissões completa será definida em feature própria. Hoje o perfil só habilita a administração de contas.
- Grupo inicial: dois gestores, dois enfermeiros e quatro cuidadores. Um acesso por pessoa; contas compartilhadas não são permitidas, pois a autoria depende de conta individual.
- O gestor entrega a senha temporária ao profissional por canal próprio (pessoalmente ou mensagem); o sistema não envia e-mail nem SMS.
- Nomes de usuário seguem um padrão simples (letras sem acento, números, ponto, hífen e sublinhado), definido no plano.
- Dados pessoais tratados se limitam a nome completo, nome de usuário, perfil e eventos de acesso; a base legal e o aviso aos colaboradores são tratados no plano e na política de privacidade.
- Esta feature não entrega dados assistenciais; o isolamento por instituição segue ADR-003 (uma única casa nesta fase).
- A mudança de mecanismo (usuário e senha no lugar do Google) exige emenda às ADRs/arquitetura, e a escolha técnica do mecanismo e dos meios de bloqueio e sessão é do `sdd-plan`.
- O número desta feature (004) passa a ser desta spec. A futura feature de conteúdo de conversão da landing, citada como “004” no backlog, será renumerada quando for especificada.

## Dependencies

- ADR-001 (emenda: landing primeiro e login Google), arquitetura de referência (seções de autenticação e identidade) e backlog: precisam de emenda para substituir Google por usuário e senha.
- ADR-007: exige restaurar o mínimo de 1 instância junto com o login; sua condição sobre a prévia é emendada (prévia por link com contas fictícias). ADR-002 (acesso restrito do preview) e a feature 002-deploy-landing (pipeline de prévia/produção) são afetadas.
- Features 001 e 003: o comportamento de “Acesso da equipe” (001 FR-012, FR-013, FR-017 e SC-008) e o contrato C02 da 003 passam a ser tratados por esta feature; contratos 001 C01 permanecem.
- ADR-004 e ADR-003: manter identidade interna independente do provedor e preparação mínima white-label.
- Operação técnica para o primeiro gestor e autorização do usuário para qualquer alteração em nuvem ou GitHub.

## References

- [Backlog](../../../.planning/backlog.md)
- [Arquitetura de referência](../../../.docs/arquitetura/arquitetura-referencia.md)
- [ADR-001](../../adr/ADR-001-aplicacao-unificada-no-cloud-run.md), [ADR-002](../../adr/ADR-002-testes-locais-implantacao-verificavel.md), [ADR-003](../../adr/ADR-003-preparacao-minima-white-label.md), [ADR-004](../../adr/ADR-004-portabilidade-dependencias-fornecedores.md), [ADR-007](../../adr/ADR-007-publicacao-landing-previa-por-link.md)
- [Spec 001](../001-landing-institucional/spec.md), [Spec 002](../002-deploy-landing/spec.md), [Spec 003](../003-landing-seo-conversao/spec.md)
- [Plano de produto](../../../.docs/brainstorm/plano-produto.md) e [pedido inicial](../../../.docs/brainstorm/PedidoInicial.md)
