# Feature Specification: Deploy da landing institucional

**Feature Branch:** `002-deploy-landing`  
**Created:** 2026-12-05  
**Status:** Convergida

## Context

A landing institucional ([001-landing-institucional](../001-landing-institucional/spec.md)) está implementada e validada localmente, inclusive como imagem única. Ainda não existe ambiente na nuvem: os responsáveis da casa só veem a prévia na máquina do desenvolvedor, e não há caminho verificável para publicar a versão oficial quando o conteúdo real for aprovado.

Esta feature leva a mesma imagem validada a um ambiente de prévia na nuvem, acessível aos responsáveis da casa para conferência, e deixa pronto o caminho de promoção manual para produção. A produção permanece bloqueada até o aceite registrado do conteúdo real, conforme FR-017 e SC-007 da feature 001.

As decisões de plataforma já estão aceitas nas ADRs: um serviço por ambiente no Google Cloud Run em São Paulo, imagens em registro de contêineres, publicação por GitHub Actions com identidade federada temporária, construção única e promoção da mesma imagem por digest ([ADR-001](../../adr/ADR-001-aplicacao-unificada-no-cloud-run.md), [ADR-002](../../adr/ADR-002-testes-locais-implantacao-verificavel.md)). Esta spec define o comportamento esperado do fluxo de entrega. O plano detalha sua realização.

## Scope

### Included

- Ambiente de **prévia na nuvem**, atualizado automaticamente a cada versão da linha principal que passe nas verificações existentes, acessível por link não divulgado, fora de indexação por buscadores e com o aviso de prévia já existente.
- Fluxo de **promoção manual para produção** da mesma imagem validada na prévia, condicionado à checagem automática de publicação e ao aceite registrado do conteúdo pela casa.
- Produção no **endereço padrão fornecido pela plataforma**, sem domínio próprio nesta entrega.
- **Retorno manual** da produção para a versão anterior, com procedimento documentado e ensaiado.
- Identificação da versão servida, ligando o ambiente ao commit e à imagem de origem.
- **Alerta de orçamento** por e-mail do provedor em R$ 15, R$ 75 e R$ 150 de gasto mensal do projeto.
- Retenção automática de imagens: as 10 mais recentes, mais as que estiverem em uso pelas revisões ativa e anterior.
- Preparação dos recursos de nuvem por scripts versionados e reexecutáveis, aplicados pelo agente somente após autorização do usuário a cada etapa que crie recurso cobrável ou conceda permissão.
- Emenda à ADR-001 para permitir mínimo zero de instâncias na produção enquanto a aplicação for apenas a landing pública.

### Out of Scope

- Primeira publicação oficial da produção com conteúdo real. Ela é um passo operacional posterior, registrado separadamente, e não condiciona a conclusão desta feature.
- Domínio próprio, DNS e certificado personalizado.
- Alertas de disponibilidade, erros ou latência; painéis de observabilidade além dos registros padrão da plataforma.
- Retorno automático de versão.
- Ambientes por pull request.
- Banco de dados, armazenamento de arquivos, Firebase Authentication e login Google, que pertencem a features futuras.
- CDN ou hospedagem estática separada.
- Alterações de conteúdo, layout ou comportamento da landing.
- Infraestrutura declarativa (IaC).

## Clarifications

### Sessão 2026-12-05

- Q: Qual o recorte, dado que o conteúdo real está pendente? → A: Prévia na nuvem agora e produção pronta, mas bloqueada até o aceite do conteúdo.
- Q: Quem acessa a prévia na nuvem? → A: Qualquer pessoa com o link não divulgado, sem login, com bloqueio de indexação e aviso de prévia. A ADR-002 previa "acesso restrito" para o preview; a conciliação fica para o plano (emenda ou justificativa), já que a landing não contém dados privados.
- Q: Que endereço a produção usa? → A: O endereço padrão da plataforma por enquanto; domínio próprio fica fora.
  - **Atualização (execução, 05/12/2026):** o usuário registrou `casaderepousobelotti.com.br` no registro.br e pediu o domínio ligado **à produção** (não à prévia), com o endereço sem www como principal e o www redirecionando. Ver R-014 no plano.
- Q: Em qual projeto de nuvem? → A: `app-casa-repouso`, o mesmo do Firebase, conforme a ADR-001. A configuração local ativa hoje aponta para outro projeto, então o fluxo precisa explicitar o projeto alvo.
- Q: Quantas instâncias mínimas na produção da landing? → A: Mínimo zero até o login, aceitando espera na primeira visita após inatividade. Exige emenda à ADR-001 restrita à fase de landing; o mínimo de uma instância volta quando houver uso interno/login.
- Q: Como as versões chegam à prévia? → A: Automaticamente, após verificações verdes na linha principal. A produção continua manual.
- Q: Quais alertas? → A: Somente orçamento/gasto. Disponibilidade e erros/latência ficam fora.
- Q: Como é o retorno em caso de problema? → A: Manual, para a revisão anterior, por procedimento documentado e ensaiado.
- Q: Em que valores o alerta de orçamento avisa? → A: R$ 15, R$ 75 e R$ 150 de gasto mensal. O alerta é um e-mail do próprio provedor de nuvem, configurado no faturamento, e não algo dentro do app. Ele não corta gastos.
- Q: O que é exigido para promover à produção? → A: Checagem automática de publicação aprovada, aceite do conteúdo registrado em `content/approvals` e disparo manual pelo desenvolvedor.
- Q: Quem prepara os recursos de nuvem? → A: O agente, por scripts versionados e reexecutáveis, com autorização do usuário a cada etapa que crie recurso cobrável ou permissão.
- Q: Qual a retenção de imagens? → A: As 10 mais recentes, mais as que estão em uso.
- Q (execução, ADR-007): o perfil de produção e o registro de aceite podem ficar versionados no repositório público e dentro da imagem? → A: Sim. O registro de aceite contém apenas data, papel, `site-sha256` e referência ao comprovante privado, sem dados pessoais. Isso substitui a premissa anterior de fornecer o perfil só no momento da promoção.
- Q: Quando a feature está concluída? → A: Com a prévia no ar, o bloqueio de promoção sem aceite comprovado e a promoção e o retorno ensaiados com a imagem real. A primeira publicação oficial fica como passo operacional posterior.

## User Scenarios & Testing

### User Story 1 - Prévia na nuvem para conferência da casa (Priority: P1)

Como responsável da casa, quero abrir a prévia da landing pelo celular ou computador, a partir de um link enviado pelo desenvolvedor, para conferir textos, fotos e contatos sem depender da máquina dele.

**Independent Test:** enviar uma alteração verificada à linha principal, aguardar a publicação automática e abrir o link da prévia em um aparelho externo à rede do desenvolvedor. Conferir o aviso de prévia, o bloqueio de indexação e a versão servida igual ao commit enviado. Entrega valor mesmo sem produção.

**Acceptance Scenarios:**

1. **Given** uma alteração na linha principal com todas as verificações aprovadas, **When** a entrega automática concluir, **Then** a prévia servirá a imagem construída a partir desse commit, identificável pela versão exposta.
2. **Given** uma alteração cujas verificações falhem, **When** o fluxo executar, **Then** nenhuma imagem será publicada na prévia, e a versão anterior continuará servida.
3. **Given** um visitante com o link da prévia, **When** abrir a página, **Then** verá a landing com o aviso de prévia, sem precisar de login.
4. **Given** um buscador ou robô acessando a prévia, **When** ler a resposta, **Then** receberá instrução para não indexar.
5. **Given** a prévia sem acessos por um período, **When** alguém voltar a abrir, **Then** a página carregará após possível espera inicial, sem erro.

### User Story 2 - Promoção controlada para produção (Priority: P2)

Como desenvolvedor, quero promover manualmente à produção a mesma imagem validada na prévia, somente quando o conteúdo real tiver aceite registrado, para publicar a versão oficial sem reconstruir e sem risco de publicar conteúdo provisório.

**Independent Test:** disparar a promoção sem aceite registrado e confirmar a recusa antes de qualquer mudança de tráfego. Com uma configuração e um aceite válidos, ou em ensaio equivalente, confirmar que a imagem promovida tem o mesmo digest da prévia e só recebe tráfego após a verificação.

**Acceptance Scenarios:**

1. **Given** uma imagem validada na prévia e nenhum aceite de conteúdo registrado, **When** a promoção for disparada, **Then** ela será recusada com motivo claro, sem alterar a produção.
2. **Given** uma configuração de produção que falhe na checagem de publicação (placeholder, número inválido, mídia ausente), **When** a promoção for disparada, **Then** ela será recusada listando as pendências.
3. **Given** aceite registrado e checagem aprovada, **When** a promoção for disparada, **Then** a mesma imagem (mesmo digest) da prévia será implantada como nova revisão sem tráfego, verificada e só então receberá o tráfego.
4. **Given** uma revisão candidata que falhe na verificação, **When** a promoção avaliar o resultado, **Then** o tráfego permanecerá na revisão anterior.
5. **Given** uma promoção concluída, **When** a versão servida for consultada, **Then** corresponderá ao commit e ao digest promovidos.

### User Story 3 - Retorno à versão anterior (Priority: P2)

Como desenvolvedor, quero redirecionar o tráfego da produção para a revisão anterior por um procedimento documentado, para corrigir rapidamente uma publicação com problema.

**Independent Test:** em ensaio, com duas revisões conhecidas, executar o procedimento de retorno e confirmar pela versão exposta que a revisão anterior voltou a ser servida.

**Acceptance Scenarios:**

1. **Given** uma revisão nova servindo tráfego e a anterior preservada, **When** o retorno for executado, **Then** a versão exposta voltará a ser a da revisão anterior.
2. **Given** um retorno executado, **When** a imagem da revisão anterior for consultada no registro, **Then** ela ainda existirá, protegida pela política de retenção.

### User Story 4 - Proteção de custo (Priority: P3)

Como responsável técnico, quero receber um e-mail quando o gasto mensal do projeto atingir R$ 15, R$ 75 e R$ 150, e que imagens antigas sejam limpas, para manter o custo próximo de zero dentro do teto aprovado.

**Independent Test:** conferir a configuração do orçamento, com valores, destinatário e projeto, e a política de retenção do registro, incluindo uma simulação ou execução sem efeito real (dry-run) que preserve as imagens em uso.

**Acceptance Scenarios:**

1. **Given** o orçamento configurado, **When** o gasto mensal do projeto atingir cada valor, **Then** o mantenedor técnico receberá um e-mail do provedor.
2. **Given** mais de 10 imagens no registro, **When** a limpeza rodar, **Then** restarão as 10 mais recentes e as das revisões em uso.

### Edge Cases

- **Projeto de nuvem errado na configuração local:** a sessão local aponta hoje para outro projeto. Scripts e pipeline DEVEM declarar o projeto alvo explicitamente e não depender do projeto ativo.
- **Duas publicações simultâneas na prévia:** a mais recente prevalece, sem estado intermediário inconsistente. Publicações não se sobrepõem.
- **Promoção de imagem que nunca passou pela prévia:** recusada.
- **Imagem da prévia removida pela retenção antes da promoção:** a promoção falha com motivo claro. A retenção não remove imagens em uso.
- **Aceite registrado para outra versão do conteúdo:** a promoção é recusada se o aceite não corresponder à configuração que será publicada.
- **Credencial de entrega expirada ou revogada:** o fluxo falha sem publicar e sem expor segredos nos registros.
- **Primeira visita após inatividade (mínimo zero):** espera inicial aceita. A página não pode exibir erro por isso.
- **Gasto acima do teto:** o alerta avisa, mas não interrompe o serviço. A ação fica com o responsável.
- **Repositório público ou privado:** registros de execução e artefatos não podem conter segredos, conteúdo de aprovação interno ou dados pessoais.

## Requirements

### Functional Requirements

- **FR-001:** Cada versão da linha principal que passe em todas as verificações existentes DEVE ser construída uma única vez em imagem identificada pelo commit e por digest imutável, e publicada automaticamente na prévia.
- **FR-002:** Uma versão com qualquer verificação falha NÃO DEVE ser publicada em nenhum ambiente.
- **FR-003:** A prévia DEVE ser acessível sem login por quem tiver o link, DEVE instruir buscadores a não indexar e DEVE exibir o aviso de prévia existente.
- **FR-004:** Cada ambiente DEVE expor a versão servida (commit e identificação da imagem) de forma consultável, sem revelar configuração interna, aprovação ou segredos.
- **FR-005:** A promoção para produção DEVE ser disparada manualmente e DEVE usar a mesma imagem (mesmo digest) validada na prévia, sem reconstrução.
- **FR-006:** A promoção DEVE ser recusada, antes de alterar a produção, se a checagem de publicação falhar ou se não houver aceite de conteúdo registrado correspondente à configuração de produção.
- **FR-007:** A promoção DEVE implantar a nova revisão sem tráfego, verificá-la e só então direcionar o tráfego. Uma falha na verificação DEVE manter o tráfego na revisão anterior.
- **FR-008:** DEVE existir procedimento manual documentado e ensaiado de retorno do tráfego da produção para a revisão anterior.
- **FR-009:** A produção DEVE usar o endereço padrão da plataforma e permitir indexação. A prévia e a produção DEVEM ser serviços separados.
- **FR-010:** O pipeline DEVE autenticar-se na nuvem por credencial federada temporária, sem chave permanente armazenada no repositório ou em segredos do pipeline.
- **FR-011:** As identidades de entrega e de execução DEVEM ter apenas as permissões necessárias, e a identidade de execução da prévia NÃO DEVE ter permissões da produção.
- **FR-012:** A configuração e os registros de aprovação de produção NÃO DEVEM ser expostos por rotas públicas nem impressos nos registros do pipeline.
- **FR-013:** DEVE existir orçamento do projeto `app-casa-repouso` com avisos por e-mail ao mantenedor técnico ao atingir R$ 15, R$ 75 e R$ 150 de gasto mensal.
- **FR-014:** O registro de imagens DEVE reter automaticamente as 10 imagens mais recentes e nunca remover imagens usadas pelas revisões ativa e anterior de cada ambiente.
- **FR-015:** Os recursos de nuvem DEVEM ser preparados por scripts versionados, reexecutáveis sem duplicar recursos e com projeto e região explícitos. Cada etapa que crie recurso cobrável ou conceda permissão DEVE ser autorizada pelo usuário antes da execução.
- **FR-016:** Prévia e produção DEVEM rodar em São Paulo, com mínimo zero de instâncias e limite máximo de instâncias que proteja o custo. O mínimo zero da produção DEVE ser registrado como emenda à ADR-001, válida enquanto a aplicação for apenas a landing pública.
- **FR-017:** A conclusão técnica, o ensaio de promoção/retorno e a primeira publicação oficial DEVEM ser registrados como evidências distintas.

### Key Entities

- **Imagem candidata:** artefato construído uma vez, identificado por commit e digest. É a unidade promovida entre ambientes.
- **Ambiente:** prévia ou produção. Cada um tem serviço, identidade de execução, configuração e política de indexação próprios.
- **Revisão:** implantação de uma imagem com uma configuração em um ambiente, com tráfego atribuído ou não. A revisão anterior é o alvo do retorno.
- **Aceite de conteúdo:** registro humano, em `content/approvals`, de que o conteúdo da configuração de produção foi conferido pela casa. É distinto da checagem automática.
- **Orçamento:** limite mensal do projeto com pontos de aviso. Não é corte de gastos.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Uma alteração verificada na linha principal fica visível na prévia em até 15 minutos após o envio, sem ação manual.
- **SC-002:** 100% das tentativas de promoção sem aceite registrado ou com checagem falha são recusadas antes de qualquer alteração na produção, com o ensaio registrado.
- **SC-003:** A versão exposta pela produção após a promoção corresponde ao mesmo digest servido na prévia em 100% das promoções.
- **SC-004:** O retorno à revisão anterior restabelece a versão anterior em até 5 minutos, com o ensaio registrado.
- **SC-005:** Nenhuma chave permanente de acesso à nuvem existe no repositório ou nos segredos do pipeline, e os registros de execução não contêm segredos nem conteúdo de aprovação.
- **SC-006:** O gasto mensal do projeto atribuível à landing permanece abaixo de R$ 15 em uso normal, conferido no faturamento após o primeiro mês. O orçamento com os três avisos fica comprovado na configuração.
- **SC-007:** Um responsável da casa consegue abrir a prévia em celular e computador a partir do link, sem login, com o aviso de prévia visível.

## Assumptions

- O repositório remoto no GitHub (`johnosd/NeoNurHome`) será usado pelo pipeline, e o CI existente é a base das verificações.
- O projeto `app-casa-repouso` tem faturamento ativo ou ativável pelo usuário. A criação de recursos cobráveis depende de autorização expressa.
- O e-mail do mantenedor técnico, destinatário do alerta de orçamento, será informado pelo usuário no momento da configuração.
- O ensaio de promoção e retorno pode usar a prévia ou um ensaio equivalente, porque a produção se recusa a iniciar sem conteúdo aprovado. O plano define o ensaio que prova o fluxo sem publicar conteúdo provisório como oficial.
- A prévia usa a configuração provisória já versionada (`content/belotti.preview.json`). A configuração de produção e o registro de aceite, sem dados pessoais, são versionados e copiados para a imagem, fora dos mounts públicos (ADR-007, 05/12/2026).
- A espera inicial da primeira visita após inatividade é aceitável para a landing pública nesta fase.

## Dependencies

- [001-landing-institucional](../001-landing-institucional/spec.md): imagem única, `APP_STAGE`, `publication:check` e conferência de conteúdo em `content/approvals`.
- [ADR-001](../../adr/ADR-001-aplicacao-unificada-no-cloud-run.md): plataforma, região, teto de custo e mínimo de instâncias. Exige emenda para o mínimo zero da produção na fase de landing.
- [ADR-002](../../adr/ADR-002-testes-locais-implantacao-verificavel.md): preview, construção única, promoção por digest e retorno. Exige conciliação do "acesso restrito" do preview com o link não divulgado.
- [ADR-004](../../adr/ADR-004-portabilidade-dependencias-fornecedores.md): integrações concentradas e portabilidade.
- Ação do usuário: autorizar cada etapa de provisionamento, informar o destinatário do alerta e confirmar o faturamento do projeto.

## References

- [Constitution](../../../.planning/memory/constitution.md)
- [Backlog](../../../.planning/backlog.md)
- [Guia de ambiente](../../../.docs/onboarding/ambiente-desenvolvimento.md)
- [Conferência de conteúdo](../../../content/approvals/README.md)
