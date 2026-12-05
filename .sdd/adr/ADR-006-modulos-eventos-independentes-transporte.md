# ADR-006: Monólito modular com eventos independentes do transporte

## Status

Aceita em 04/12/2026. O usuário confirmou o monólito modular com eventos internos e pediu preparação para uma futura fila como SQS ou Kafka, reduzindo o custo de migração.

Complementa o monólito da [ADR-001](ADR-001-aplicacao-unificada-no-cloud-run.md), a portabilidade da [ADR-004](ADR-004-portabilidade-dependencias-fornecedores.md) e as integrações futuras da [ADR-005](ADR-005-integracoes-desacopladas-por-contratos-filas.md). Não escolhe nem autoriza contratar um broker. Não comprova implementação ou migração sem custo.

## Data

2026-12-04 · America/Sao_Paulo.

## Contexto

O aplicativo precisa representar acontecimentos como cuidado registrado, fralda utilizada e sinal vital aferido, preservando autoria, correções e consistência. A ADR-001 escolheu monólito modular; a ADR-005 tratou principalmente de integrações externas futuras, deixando a comunicação entre módulos internos para detalhamento.

O usuário quer começar com uma aplicação simples e manter um caminho para transporte durável externo, sem fazer o núcleo conhecer fornecedor, SDK de broker ou formato proprietário. A primeira entrega continua para a Belotti, com teto inicial de R$ 150/mês e prioridade para reduzir custo e esforço. Não há integração ERP, estoque, fiscal ou financeira aprovada para implementação inicial.

## Decisão

### 1. Módulos com responsabilidade explícita

- Manter uma aplicação e um PostgreSQL inicialmente. Cada módulo controla suas regras e operações de escrita; outros módulos usam contratos explícitos em vez de modificar suas tabelas diretamente.
- Organizar domínio, casos de uso e integrações de infraestrutura com dependências voltadas às regras do produto. Evitar imports circulares e dependência direta de handlers HTTP no domínio.
- Consultas e relatórios podem combinar dados por um caminho de leitura definido, sem obrigar reconstrução de todas as telas por eventos.
- A lista e as fronteiras exatas dos módulos serão definidas no planejamento. Não transformar cada tabela em módulo ou cada módulo em microsserviço.

### 2. Eventos de domínio próprios e serializáveis

- Evento descreve um fato concluído, como `FraldaUtilizada`; comando solicita uma ação. A existência de uma mensagem não comprova execução do cuidado nem de uma operação externa.
- Definir contratos tipados e versionados, serializáveis em formato de dados simples. Não transportar objetos ORM, sessões de banco, callbacks, clientes de SDK ou referências em memória como parte do evento.
- Prever identificador estável do evento, tipo/versão, instituição, entidade relacionada, horários pertinentes e correlação. Referenciar o autor por identificador interno quando necessário e usar payload mínimo, sem credenciais.
- Evento e payload não devem incluir queue URL, receipt handle, offset, tópico ou códigos de um fornecedor como conceitos do domínio. Metadados de transporte pertencem ao adaptador.
- Publicação e reentrega preservam o identificador original; tentativas não criam novos fatos de domínio.
- Minimizar dados assistenciais em mensagens. Contexto institucional deve ser validado; não confiar em tenant ou autor apenas porque constam num payload.

### 3. Porta de publicação e consumidores independentes

- O núcleo usa uma porta interna de publicação/registro de eventos. Composição da aplicação escolhe a implementação e registra consumidores fora dos emissores.
- Emissores não precisam conhecer todos os consumidores ou o SDK do transporte. Consumidores recebem contratos de domínio, e dependências necessárias são injetadas pela composição.
- Começar com despacho local dentro da aplicação para reações que possam executar nesse modelo. Separar o tratamento da mensagem do invólucro HTTP, callback local ou cliente de fila, para reaproveitar a lógica num executor futuro.
- A porta deve expressar apenas as capacidades realmente usadas. Não criar API universal que imite todas as funções de SQS e Kafka.
- APIs de consumir, confirmar/rejeitar, serializar e traduzir mensagens ficam na infraestrutura. Adotar transporte externo não deve exigir reescrever regras assistenciais.

### 4. Consistência define o modo de execução

| Necessidade | Tratamento inicial | Condição para evolução |
|---|---|---|
| Efeito obrigatório para validade da operação | Caso de uso coordena a mesma transação local, por contratos de módulo | Não mover para fila sem rever consistência e comportamento do produto |
| Reação local simples sem garantia de entrega posterior | Despacho local com falhas tratadas conforme o fluxo | Não presumir durabilidade ou reprocessamento após reinício |
| Efeito que pode ocorrer depois, mas não pode ser perdido | Persistência transacional de intenção e processamento durável | Implementar outbox ou equivalente no primeiro caso concreto |
| Integração externa futura | Contratos, adaptadores e entrega durável da ADR-005 | Especificar integração e transporte antes de implementar |

Autoria, registro do cuidado, correções e trilha obrigatória não dependerão exclusivamente de eventos em memória. Falha após commit e antes de despacho pode perder reações locais; qualquer efeito com garantia de execução precisa de persistência própria.

Não confirmar ao usuário que um efeito assíncrono terminou apenas porque foi aceito para processamento. Definir estados e tratamento de falhas no caso de uso correspondente. Trocar síncrono por assíncrono muda semântica e experiência; não é apenas troca de adaptador.

### 5. Preparação para entrega durável

- Projetar os contratos considerando reentrega, duplicação, falha e possível desordem, sem implementar um broker antecipadamente.
- Quando houver consumidor durável, usar idempotência por evento/operação e consumidor, com persistência transacional da deduplicação e do efeito local quando aplicável. Não depender de um conjunto de IDs somente em memória.
- Especificar necessidade de ordem por entidade/fluxo, usando identificador e sequência/versão quando necessário. Não presumir ordem global ou entrega exatamente uma vez.
- Confirmar a mensagem de transporte somente após o efeito durável correspondente; falha antes da confirmação pode provocar repetição. Para efeitos externos, aplicar reconciliação da ADR-005.
- Definir reprocessamento e política de compatibilidade dos contratos; distinguir repetição operacional de reexecução de efeitos de negócio.
- Testar serialização, contrato, contexto institucional, duplicação e falhas conforme as garantias implementadas. Evitar testes que apenas reproduzem a implementação ou uma plataforma de filas fictícia sem consumidor concreto.

### 6. Outbox e broker sob demanda

Não criar tabelas de outbox, workers ou infraestrutura de broker somente para a hipótese de expansão. Quando o primeiro efeito precisar ocorrer depois com garantia de recuperação, registrar alteração e intenção na mesma transação PostgreSQL e implementar executor durável com monitoramento.

Uma outbox em PostgreSQL poderá servir de etapa inicial sem broker externo. O publicador poderá depois encaminhar mensagens a um serviço de fila/log, preservando IDs e contratos e reconciliando operações em andamento. O desenho final depende de volume, latência e custo.

**SQS e Kafka são opções futuras, não substitutos semanticamente idênticos.** SQS Standard admite reentrega; Kafka trabalha com partições, grupos de consumidores, offsets e retenção. Ordenação, distribuição a vários consumidores, confirmação e replay precisam de projeto e testes específicos no transporte escolhido. A independência do domínio reduz retrabalho, sem eliminar essas adaptações.

### 7. Estado e auditoria

Não adotar event sourcing inicialmente. Registros relacionais continuam como fonte do estado de negócio conforme o modelo aprovado. Eventos comunicam fatos; auditoria e versões/correções têm suas responsabilidades explícitas.

Totalizações não podem contar novamente o mesmo cuidado porque um evento foi reentregue. Definir a fonte das somas e regras de correção/anulação no plano de dados. Não duplicar um registro de consumo na ficha e em outro módulo sem vínculo e idempotência.

### Fluxo de evolução

```mermaid
flowchart LR
    N[Módulo: caso de uso e transação local] --> E[Contrato próprio de evento]
    E --> P[Porta de publicação]
    P --> L[Despacho local inicial]
    L --> H[Tratamento por contrato de domínio]
    P -.-> O[Outbox quando houver exigência de durabilidade]
    O -.-> T[Adaptador: transporte a escolher]
    T -.-> C[Consumidor: confirmação e tentativas]
    C -.-> H
```

O ramo futuro não será provisionado agora. Nem todo handler local poderá ser movido para ele sem revisar transação e consistência.

## Alternativas Consideradas

### Chamadas cruzadas sem contratos e gravação direta entre módulos

**Não adotada:** acopla regras, persistência e ordem de execução, dificultando testes e evolução. Usar contratos e propriedade das operações de escrita.

### Broker e microsserviços desde a primeira entrega

**Rejeitada nesta etapa:** acrescenta operação, custo e consistência distribuída sem necessidade demonstrada. Modularidade e contratos podem começar dentro de uma aplicação.

### Usar somente um event bus em memória para todos os efeitos

**Rejeitada como garantia geral:** reinício e falha entre commit e despacho podem perder efeitos. Efeitos obrigatórios exigem transação ou intenção durável conforme sua natureza.

### Contratos específicos de SQS ou Kafka dentro do domínio

**Rejeitada:** torna a migração uma alteração transversal. Manter SDK, envelopes e confirmação no adaptador, reconhecendo diferenças reais entre os transportes.

### Event sourcing de todo o sistema

**Não adotado:** não há requisito que justifique reconstrução integral de estado e sua complexidade de projeções, versionamento e replay para o escopo inicial.

## Consequências

### Positivas

- Mantém operação inicial simples e prepara módulos para evoluir com menos alterações transversais.
- Reaproveita contratos e lógica de consumidores numa futura execução durável.
- Torna visíveis consistência, propriedade dos dados e falhas de entrega.
- Evita dependência do fornecedor de fila nas regras do produto.
- Preserva os limites de prazo, escopo e orçamento da primeira casa.

### Negativas

- Contratos e fronteiras exigem algum trabalho de projeto e testes; não há promessa de esforço zero.
- Despacho local não oferece as garantias de fila durável.
- Consistência eventual pode exigir novos estados e mudanças de interface na migração.
- Broker, retenção, consumidores, permissões, observabilidade e custos precisam ser definidos no momento da adoção.
- SQS e Kafka exigem estratégias diferentes; não há promessa de troca transparente ou de ausência de indisponibilidade.

### Caminho de Migração / Evolução Futura

Retomar a adoção de transporte externo quando houver efeito durável concreto, necessidade de isolamento de execução, volume ou múltiplos consumidores que justifiquem operação adicional.

Antes da migração, inventariar contratos, consumidores, transações e dependências de ordem; separar os handlers que podem executar com consistência eventual. Definir transporte, canais, assinaturas/grupos, retenção, confirmações, tentativas, falhas e custo.

Preservar IDs e versões, drenar/reconciliar pendências e evitar consumo local e remoto simultâneo do mesmo efeito sem deduplicação. Testar reentrega, duplicação, desordem relevante, queda após efeito antes da confirmação e retorno ao caminho anterior. Ativar por fluxo com evidência e procedimento de corte, sem mudar todas as operações de uma vez.

## Referências

- [SQS: visibilidade e possibilidade de reentrega](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).
- [Kafka: posição e offsets do consumidor](https://github.com/apache/kafka/blob/trunk/clients/src/main/java/org/apache/kafka/clients/consumer/KafkaConsumer.java).

Referências consultadas em 04/12/2026 para fundamentar as diferenças de transporte; não constituem escolha de tecnologia de fila.

## Relação com a constitution

Nenhuma constitution foi criada ou alterada. A decisão fica nesta ADR e não promove automaticamente novas restrições para a futura constitution.
