# ADR-003: Preparação mínima para white-label, priorizando a entrega da Belotti

## Status

Aceita pelo usuário em 04/12/2026: preparar minimamente o aplicativo para white-label, preservar a entrega inicial e facilitar eventual migração para atender outras casas.

Complementa o item 8 da [ADR-001](ADR-001-aplicacao-unificada-no-cloud-run.md), sem substituir a infraestrutura ou o fluxo de entrega da [ADR-002](ADR-002-testes-locais-implantacao-verificavel.md). A aceitação é arquitetural: não comprova implementação, ausência de esforço adicional ou prontidão para múltiplas instituições.

## Data

2026-12-04 · America/Sao_Paulo.

## Contexto

O primeiro cliente é a Casa Belotti. O plano do produto registra a intenção de reutilizar e comercializar o software, preservando dados e identidade de cada instituição. A primeira entrega cobre uma casa; não inclui administração comercial de várias instituições, criação automática de clientes ou fluxos personalizados ilimitados.

Após discussão sobre white-label, o usuário confirmou que a preparação deve ser mínima, sem prejudicar a entrega, e permitir migração mais suave se outras casas forem atendidas. A prioridade é evitar acoplamentos desnecessários à primeira instituição enquanto o produto é construído, sem implementar antecipadamente uma plataforma SaaS completa.

A infraestrutura inicial tem teto de R$ 150/mês. Aumentar a quantidade de serviços, ambientes ou bancos apenas para uma expansão hipotética contraria essa restrição. A quantidade, os contratos e as necessidades das próximas casas ainda não foram confirmados.

Fontes: [plano do produto](../../.docs/plano-produto.md), [ideias](../../.docs/ideias.md) e decisões da conversa de 04/12/2026. Esta ADR não constitui aceite do cliente sobre mudanças comerciais ou funcionais.

## Decisão

### 1. Entrega inicial para uma instituição

Implementar e validar a jornada completa da Belotti como primeiro objetivo. Aplicar preparação de white-label junto ao código e à modelagem que já precisam ser construídos. Não abrir uma fase adicional de plataforma comercial nem pressupor que a abstração seja gratuita em esforço.

Se uma preparação exigir mudança relevante de prazo, escopo, infraestrutura ou custo, apresentar seu impacto e optar pelo menor desenho viável para a Belotti, deixando a evolução registrada. Não ampliar ou atrasar silenciosamente a entrega em nome de white-label. Preservação de autoria, acesso autorizado e integridade dos dados continuam requisitos da primeira casa.

### 2. Uma única base de código

Manter um produto e um fluxo de evolução, sem copiar o repositório, criar branches permanentes por cliente ou espalhar condicionais com o nome Belotti. As funcionalidades atuais terão os mesmos fluxos básicos; variações futuras exigem análise de escopo, não forks automáticos.

Essa escolha não determina uma única implantação compartilhada. A mesma base de código poderá apoiar implantações separadas ou uma plataforma compartilhada, conforme decisão posterior.

### 3. Marca e informações institucionais centralizadas

- Centralizar nome de exibição, identidade visual, logotipo e informações institucionais necessárias à landing, interface e PDF em configuração identificada da instituição.
- Reutilizar os tokens visuais existentes, separando identidade de regras de negócio. Não construir um motor genérico de temas ou editor de design.
- Evitar marca fixa em componentes, regras, templates de relatório e textos que precisam representar outra instituição.
- A primeira configuração será a da Belotti, mantida por implantação/cadastro controlado. Não criar painel de personalização só por esta ADR.
- Não transformar todos os campos da ficha, regras assistenciais ou permissões em parâmetros por antecipação. Configurações funcionais serão incluídas apenas quando necessárias e aprovadas no escopo correspondente.

### 4. Contexto institucional explícito, sem plataforma multi-instituição antecipada

- Prever um identificador estável da instituição e vincular a ele os dados que pertencem à casa, como residentes, lançamentos, permissões locais e metadados de arquivos, na modelagem inicial pertinente.
- Centralizar a resolução e a validação do contexto institucional no backend. O contexto autorizado deve vir da sessão/vínculo e configuração validada, nunca da simples confiança em um identificador enviado pelo navegador.
- A primeira implantação opera somente com a Belotti. Não incluir seletor de casas, contas com múltiplas instituições, painel global ou onboarding comercial neste momento.
- Definir relações e restrições de consistência no plano de dados; contexto institucional não equivale, sozinho, a isolamento multi-tenant comprovado.
- Manter acesso a arquivos pelo backend e incluir o vínculo institucional nos metadados e organização dos objetos. Prefixo de bucket não substitui autorização. Destinos de teste/produção e de backup continuam separados conforme ADRs anteriores.

### 5. Facilitar evolução dos dados

- Usar migrações versionadas, identificadores estáveis e referências explícitas, evitando depender de nomes de clientes ou residentes como chaves de identidade.
- Definir o cadastro inicial da Belotti de forma reproduzível, separado de dados fictícios de testes. Não embutir dados pessoais ou credenciais em seeds compartilhados.
- Manter fronteiras claras entre regras do produto, configuração institucional e infraestrutura, sem criar agora uma camada genérica para qualquer banco/provedor.
- Aproveitar os testes existentes para verificar configuração de marca e validação do vínculo institucional. Casos sintéticos de acesso a contexto incompatível devem ser proporcionais ao modelo implementado; não criar uma bateria de plataforma comercial antes de ela existir.

### 6. Decidir a topologia antes da segunda casa

Continuam em aberto: uma implantação por casa ou compartilhada, um banco por casa ou compartilhado, domínios, organização definitiva dos buckets, suporte, contratos e impacto financeiro. A primeira escolha de infraestrutura não autoriza compartilhar dados ou acessos de outras casas.

Antes de atender a segunda instituição, elaborar emenda/ADR específica com os requisitos reais, custo, isolamento, migração, backups e restauração por instituição. Demonstrar ausência de acesso cruzado na configuração escolhida antes de ativar o novo cliente.

**Atualização (ADR-012):** topologia decidida em 2026-12-12: uma implantação isolada por instituição, no projeto de nuvem da própria casa, com a mesma imagem; a instituição é identificada na configuração (código estável), e as tabelas não recebem `institution_id` (o vínculo do §4 é cumprido no nível da implantação). Recursos entre casas só por exportação de leitura. Ver [ADR-012](ADR-012-implantacao-isolada-por-instituicao.md) para o raciocínio completo.

### Limites da preparação

Não estão incluídos por esta decisão: cobrança/assinaturas, cadastro público de instituições, criação automática de infraestrutura, administração global de clientes, marketplace de temas, motor de formulários, workflows próprios por casa, autenticação corporativa específica ou operação simultânea de várias instituições. São evoluções a avaliar, não pré-requisitos da primeira entrega.

```mermaid
flowchart LR
    C[Uma base de código] --> A[Aplicação Belotti]
    M[Marca e configuração Belotti] --> A
    A --> D[Dados vinculados à instituição]
    A --> F[Arquivos privados vinculados à instituição]
    C -.-> E[Evolução para novas casas]
    E -.-> T[Topologia e isolamento: decisão antes da segunda casa]
```

## Alternativas Consideradas

### Construir sem nenhuma preparação e adaptar tudo depois

**Não adotada:** nomes fixos, ausência de contexto institucional e configurações espalhadas criariam retrabalho previsível. Centralizar esses pontos enquanto os módulos iniciais são construídos é a preparação mínima escolhida.

### Construir agora uma plataforma compartilhada completa

**Rejeitada nesta etapa:** exige regras de isolamento, provisionamento, administração e operação ainda não detalhadas e pode comprometer prazo e orçamento da Belotti. White-label inicial não depende de uma plataforma SaaS completa.

### Criar uma cópia do produto para cada cliente

**Rejeitada:** aumenta divergência de código, correções repetidas e custo de manutenção. Implantações separadas continuam possíveis, mas usando a mesma base de código e configurações próprias.

### Tornar todos os fluxos e formulários configuráveis

**Não adotada:** necessidades das próximas casas ainda são hipotéticas. Um motor de personalização amplia desenvolvimento e validação além do escopo inicial; configurar apenas o necessário ao caso aprovado.

## Consequências

### Positivas

- Preserva foco na Belotti e reduz acoplamentos institucionais evitáveis.
- Reaproveita correções e evolução em uma base de código.
- Facilita substituir marca e informações institucionais sem alterar regras de negócio.
- Deixa relações e contexto visíveis para planejar migração e isolamento futuros.
- Evita contratar infraestrutura adicional apenas para suportar crescimento hipotético.

### Negativas

- Há algum esforço inicial de organização, configuração e modelagem; impacto deve ser acompanhado, não prometido como zero.
- Identificador institucional e organização modular não tornam a aplicação pronta para vários clientes.
- Uma segunda instituição ainda exigirá especificação, testes e possíveis mudanças de dados, autenticação, infraestrutura e operação.
- Não há promessa de migração sem interrupção, sem alterações de schema ou sem custo.
- Personalizações profundas ficam fora da preparação mínima; decisões futuras podem exigir compromissos entre padronização e necessidades comerciais.

### Caminho de Migração / Evolução Futura

- Revisar quando houver segunda instituição concreta ou requisito confirmado que os fluxos comuns não atendam.
- Comparar implantações isoladas e plataforma compartilhada usando volume, orçamento, responsabilidade operacional e exigências de isolamento reais.
- Planejar migração com inventário de dados e arquivos, mapeamento da instituição, backup, validação de vínculos e procedimento de retorno; ensaiar com dados fictícios antes da ativação real.
- Introduzir configurações funcionais somente onde houver variação demonstrada, preservando os fluxos existentes e seus testes.
- Se a preparação inicial colocar a entrega em risco, registrar o ponto de extensão adiado e sua consequência, sem remover proteções essenciais do produto vigente.

## Relação com as ADRs existentes e constitution

Esta ADR detalha a preparação institucional já prevista na ADR-001 e mantém o fluxo da ADR-002. Não altera nuvem, banco, armazenamento, orçamento ou os compromissos de backup. Não foi encontrada constitution; nenhuma foi criada ou alterada. Esta decisão fica registrada como orientação arquitetural, sem promover automaticamente novos gates para a futura constitution.
