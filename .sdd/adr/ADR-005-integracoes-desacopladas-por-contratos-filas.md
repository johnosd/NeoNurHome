# ADR-005: Integrações futuras desacopladas por contratos, adaptadores e filas

## Status

Aceita como **diretriz arquitetural futura**, em 04/12/2026. O usuário pediu uma camada de abstração em que o núcleo não conheça o fornecedor, com desacoplamento por filas, e esclareceu: “inicialmente não iremos usar nada externo mas deixe registrdo”.

Não implementar nem contratar integrações de negócio, filas ou adaptadores de ERP na primeira entrega. “Nada externo”, neste contexto, refere-se à discussão de ERP e capacidades fiscal/financeira; os serviços de infraestrutura e autenticação já aprovados na ADR-001 permanecem vigentes. Não houve implementação, escolha de broker ou fornecedor de negócio.

## Data

2026-12-04 · America/Sao_Paulo.

## Contexto

O usuário considera uma evolução em que o aplicativo mantém seu núcleo e seus cadastros, produtos e controle de estoque, utilizando apenas capacidades específicas de um ERP de terceiro, como motores fiscal e financeiro. Esses módulos e integrações não integram automaticamente o escopo da primeira entrega da Belotti.

A preocupação é evitar que a API, os identificadores ou as regras comerciais de um fornecedor contaminem o núcleo do produto. A proposta aprovada é combinar contratos do domínio, adaptadores e comunicação assíncrona durável quando uma integração real for especificada.

Esta decisão detalha a [ADR-004 de portabilidade](ADR-004-portabilidade-dependencias-fornecedores.md), preservando a [prioridade da Belotti](ADR-003-preparacao-minima-white-label.md), a infraestrutura da [ADR-001](ADR-001-aplicacao-unificada-no-cloud-run.md) e o processo da [ADR-002](ADR-002-testes-locais-implantacao-verificavel.md).

## Decisão

### 1. Preparação mínima agora; integração somente quando necessária

Na primeira entrega, organizar os módulos atuais e suas dependências para manter regras assistenciais separadas de integrações técnicas. Não criar conectores de ERP, módulos de estoque/fiscal/financeiro, tabelas de outbox, workers, broker, SDKs de ERP ou serviços adicionais apenas para cumprir esta diretriz futura.

**Atualização (ADR-006, 2026-12-04):** a [arquitetura de eventos internos](ADR-006-modulos-eventos-independentes-transporte.md) complementa esta diretriz. Despacho local pode existir desde o início; uma outbox só será implementada se um fluxo concreto exigir processamento posterior durável. A restrição acima evita antecipação de infraestrutura para ERP, não impede a durabilidade necessária a um caso de uso aprovado.

Quando houver uma primeira integração concreta, especificar seu contrato e fluxo, implementar somente as capacidades necessárias e escolher o transporte com base no orçamento, durabilidade, operação e requisitos reais. Não transformar a preparação em um framework genérico de plugins.

### 2. Núcleo sem conhecimento do fornecedor

- Definir contratos por capacidades do produto e mensagens em linguagem do domínio, com nomes e formatos próprios, sem copiar o modelo de um ERP.
- Manter a dependência voltada ao núcleo: adaptadores implementam os contratos, enquanto o núcleo não importa SDKs, endpoints, classes ou códigos específicos do fornecedor.
- Resolver fornecedor, credenciais e configuração fora do núcleo, em composição/configuração de infraestrutura, respeitando o contexto institucional autorizado.
- Manter identificadores internos estáveis. Mapeamentos entre IDs internos e externos pertencem à integração; o ID do ERP não será a identidade de produto, residente, usuário ou operação no domínio.
- Traduzir resultados e falhas externos para estados e erros do domínio. Preservar diagnóstico técnico em registro restrito da integração, sem expor detalhes sensíveis ou exigir que as regras de negócio interpretem códigos do fornecedor.
- Avaliar diferenças de capacidade por contrato e caso de uso. Não prometer que qualquer fornecedor será substituível apenas trocando configuração.

### 3. Autoridade dos dados por responsabilidade

Na evolução proposta, cadastros de produtos, movimentações e saldos de estoque permanecem sob autoridade do aplicativo e de seu banco. Não permitir dois sistemas alterando o mesmo saldo ou cadastro sem política explícita.

Uma integração pode exigir cadastro mínimo espelhado no ERP; esse espelho deve ter mapeamento e sincronização definidos, sem mudar implicitamente a autoridade local. Para cada capacidade futura, definir quais fatos são locais e quais resultados dependem de confirmação externa. Um pedido de operação não comprova sua execução.

### 4. Desacoplamento assíncrono durável

- Para operações externas adequadas a processamento assíncrono, persistir a alteração local e a intenção de integração na mesma transação, por **outbox transacional** ou mecanismo de durabilidade equivalente justificado.
- Um publicador/executor encaminha comandos ou eventos por transporte durável. Consumidores de integração selecionam o adaptador e chamam o fornecedor. Resultados retornam por mensagens/contratos internos e atualizam o estado local conforme as regras definidas.
- Não fazer o núcleo depender do SDK do broker. Isolar publicação, consumo, confirmação, tentativas e tradução dos envelopes em infraestrutura.
- Diferenciar comando, que solicita uma ação, de evento, que informa um fato ocorrido. Não chamar uma solicitação fiscal de emissão concluída antes de confirmação.
- Não colocar toda leitura, gravação local ou autorização numa fila. Transações do núcleo continuam locais; fluxos que exigirem resposta imediata deverão declarar essa necessidade e usar a fronteira de integração apropriada.
- Não usar fila em memória ou tarefa após a resposta HTTP como substituto de entrega durável. Reinícios e reentregas precisam fazer parte do desenho.

### 5. Consistência, falhas e reconciliação

- Assumir possibilidade de reentrega. Usar identificadores estáveis de mensagem/operação, deduplicação no consumidor e idempotência do efeito externo quando disponível.
- Timeout não significa que a operação externa falhou. Consultar e reconciliar o resultado antes de repetir um efeito potencialmente duplicado. Não prometer execução exatamente uma vez entre sistemas independentes.
- Definir tentativas limitadas, atrasos, tratamento de erro permanente e fila/registro de falhas para análise e reprocessamento autorizado.
- Validar autenticidade de webhooks, correlação e deduplicação; impedir confirmação cruzada entre instituições ou operações.
- Modelar estados pendente, confirmado e falho/necessitando conciliação conforme o caso. A interface deve refletir o resultado efetivo, não apenas a aceitação da mensagem pela fila.
- Exigir ordenação somente onde a regra precisar dela; não presumir ordem global. Especificar concorrência e consistência eventual por fluxo.
- Mensagens devem carregar contexto institucional validado, correlação e versão do contrato, com o mínimo de dados necessário e sem credenciais. Definir proteção, retenção e acesso aos payloads antes de usar dados reais.

### Fluxo futuro ilustrativo

```mermaid
flowchart LR
    N[Núcleo: operação local] --> T[Transação PostgreSQL: alteração e outbox]
    T --> P[Publicador por contrato interno]
    P --> Q[Fila durável: tecnologia a definir]
    Q --> C[Consumidor de integração]
    C --> A[Adaptador do fornecedor]
    A --> E[API do ERP ou serviço especializado]
    E --> R[Resposta, webhook ou consulta de conciliação]
    R --> A
    A --> I[Resultado em contrato interno]
    I --> S[Estado local atualizado e rastreável]
```

O diagrama é uma direção de evolução, não topologia a provisionar agora. Publicador, consumidor e outbox poderão ter uma implementação enxuta conforme o caso; não implica microsserviços, banco separado por módulo ou contratação de broker neste momento.

## Alternativas Consideradas

### Núcleo chamando diretamente APIs e SDKs do ERP

**Rejeitada como direção:** espalha dependências, dificulta substituir fornecedor e mistura regras locais com falhas externas. Concentrar tradução em adaptadores e contratos próprios.

### Filas usando diretamente o formato e os identificadores do ERP

**Insuficiente:** separa execução no tempo, mas mantém acoplamento semântico ao fornecedor. Mensagens e contratos devem pertencer ao domínio do aplicativo.

### Motor genérico de integrações e operação multi-broker desde o início

**Não adotada:** adiciona complexidade sem caso real e pode comprometer prazo e custo. Implementar a primeira capacidade concreta antes de generalizar.

### Tornar todos os fluxos assíncronos

**Não adotada:** adiciona estados intermediários e dificuldades de consistência onde transações locais resolvem o problema. Filas são instrumento para fronteiras adequadas, não requisito para cada CRUD.

## Consequências

### Positivas

- Mantém regras do produto e identidades internas independentes do ERP.
- Permite substituir adaptadores sem reescrever todo o núcleo, sujeito à compatibilidade das capacidades.
- Desacopla a execução externa da gravação local nos fluxos apropriados.
- Explicita recuperação de falhas, rastreabilidade e reconciliação.
- Preserva entrega inicial e orçamento ao adiar infraestrutura sem demanda concreta.

### Negativas

- Na integração futura, contratos, outbox, consumidores e reconciliação exigirão implementação e operação.
- Consistência eventual precisa aparecer corretamente na experiência do usuário.
- Filas não eliminam lock-in de transporte, diferenças de API, limitações comerciais ou dependência do resultado externo.
- Uma troca de fornecedor poderá exigir migração de mapeamentos, reprocessamento, novos testes e alterações no contrato quando as capacidades diferirem.
- Infraestrutura e execuções futuras deverão ser orçadas; escalabilidade e abstração não garantem permanência no teto inicial de R$ 150/mês.

### Caminho de Migração / Evolução Futura

Retomar quando houver integração de negócio aprovada e fornecedor candidato. Definir autoridade por dado, capacidades, contratos, efeitos, latência aceitável, isolamento institucional, idempotência, reconciliação, custo e tratamento de falhas antes de escolher o broker ou implementar o adaptador.

Testar com fornecedor simulado localmente e depois em sandbox quando disponível, sem confundir essa evidência com operação real. Ensaiar timeout após efeito externo, reentrega, duplicação de webhook, indisponibilidade, ordenação necessária e troca de contexto institucional.

Para substituir um fornecedor, preservar operação e referências internas, inventariar pendências e mapeamentos, definir corte e reconciliação, validar o novo adaptador e planejar retorno. Não trocar o destino de mensagens em andamento sem regra explícita.

## Relação com a constitution

Nenhuma constitution foi criada ou alterada. A diretriz fica nesta ADR; não promove automaticamente gates adicionais nem amplia o escopo contratado da primeira entrega.
