# ADR-004: Portabilidade pragmática e dependências de fornecedores aceitas

## Status

Aceita pelo usuário em 04/12/2026, mediante “sim adicione”, após discussão sobre vendor lock-in e medidas proporcionais de portabilidade.

Complementa as [ADRs de infraestrutura](ADR-001-aplicacao-unificada-no-cloud-run.md), [entrega](ADR-002-testes-locais-implantacao-verificavel.md) e [white-label](ADR-003-preparacao-minima-white-label.md). Preserva fornecedores e escopo vigentes. Não comprova implementação, ensaio de migração ou independência total de fornecedor.

## Data

2026-12-04 · America/Sao_Paulo.

## Contexto

O projeto adotou FastAPI/React em contêiner no Cloud Run, PostgreSQL no Cloud SQL, Firebase Authentication, Cloudflare R2, ferramentas Google de operação e GitHub Actions. Essas escolhas reduzem trabalho operacional e permitem aproveitar franquias, mas criam dependências de APIs, identidade, configurações e condições comerciais.

O objetivo é conseguir trocar fornecedores com trabalho conhecido, preservando dados, arquivos, autoria e permissões. Construir uma plataforma multi-cloud antecipada acrescentaria esforço e custo incompatíveis com a prioridade da Belotti e o teto inicial de R$ 150/mês. Portabilidade e white-label têm preocupações comuns, mas não equivalem a migração sem trabalho ou operação simultânea em diversas nuvens.

## Decisão

### 1. Manter serviços gerenciados com fronteiras explícitas

Preservar os fornecedores escolhidos. Concentrar integrações de autenticação e armazenamento em módulos pequenos, com contratos definidos pelas operações realmente utilizadas. Manter regras assistenciais e de autorização independentes das chamadas aos SDKs desses provedores.

Não construir um framework universal de provedores, duplicar infraestrutura nem implementar um segundo provedor por antecipação. Cada integração deve ter um ponto de substituição compreensível, sem abstrações que apenas repitam integralmente um SDK.

**Atualização (ADR-005, 2026-12-04):** [integrações de negócio futuras](ADR-005-integracoes-desacopladas-por-contratos-filas.md) usarão contratos do domínio, adaptadores de fornecedor e desacoplamento assíncrono durável nos fluxos adequados. ERP, fiscal, financeiro, filas e conectores não serão implementados na primeira entrega; a direção fica registrada para quando houver integração concreta.

### 2. Identidade e autoria próprias do domínio

- Dar a cada profissional um identificador interno estável, distinto do UID do Firebase.
- Vincular a identidade externa ao usuário interno por provedor e identificador externo. Modelo concreto e restrições de unicidade serão definidos no plano de dados.
- Referenciar o usuário interno na autoria e nos vínculos institucionais. Não usar e-mail como identidade imutável; alteração de e-mail ou provedor não deve reatribuir o histórico.
- Manter permissões e vínculos com a instituição sob autoridade da aplicação. Claims e sessões do provedor não substituem essa verificação.
- Planejar troca de autenticação com exportação protegida, mapeamento de identidades e encerramento/recriação de sessões. Compatibilidade de hashes depende do destino; redefinição de senha pode ser necessária. Não prometer migração transparente de senhas.

### 3. PostgreSQL e restauração portátil

- Usar PostgreSQL e migrações versionadas, documentando versão, extensões e recursos utilizados. Avaliar dependências específicas antes de adotá-las.
- Manter dados de negócio fora de APIs proprietárias do serviço de hospedagem do banco. A decisão de não adotar SQL Connect inicialmente permanece.
- Incluir no ensaio de recuperação uma exportação e restauração em PostgreSQL fora do Cloud SQL, usando ambiente local/isolado compatível. Conferir schema, dados, vínculos e permissões aplicáveis.
- Backup gerenciado/PITR prova recuperação naquele mecanismo; não equivale a exportação portátil. Definir frequência e retenção das exportações no planejamento, sem presumir cópia diária adicional por esta ADR.
- Tratar dumps e arquivos de migração contendo dados como sensíveis, com destino e acesso controlados. Ensaios iniciais usam dados fictícios; uso de dados reais depende de autorização e controles próprios.

### 4. Arquivos com identidade independente da URL

- Guardar identificador interno do arquivo, chave do objeto, metadados, vínculo institucional e informação de integridade no modelo de arquivos; não tornar a URL pública ou assinada do R2 a identidade permanente.
- Configurar endpoint, bucket e credenciais fora das regras de negócio. Centralizar acesso às operações utilizadas da API compatível com S3.
- Verificar o subconjunto de operações e diferenças antes de migrar; compatibilidade S3 não é equivalência integral de comportamento.
- Manter inventários de backup que permitam copiar e conferir os objetos e reconciliá-los com os registros restaurados. Documentar como recuperar as referências sem depender de URLs antigas.

### 5. Aplicação e operação reproduzíveis

- Manter aplicação HTTP em contêiner, configuração externa e estado durável fora do contêiner, conforme ADR-001. Executar a imagem localmente conforme ADR-002.
- Não espalhar chamadas Cloud Run, Scheduler ou Monitoring nas regras assistenciais. A rotina de backup deve ter entrada própria, invocável por outro agendador se necessário.
- Versionar definições e procedimentos de publicação, agendamento, configuração e permissões sem segredos. Inventariar o que exige recriação no destino: rede, identidades, domínio, segredos, jobs, alertas, registry e regras de acesso.
- Identificar imagens por digest e preservar o fluxo de testes independentemente do executor de CI escolhido. Trocar registry ou hospedagem exige validar o artefato e sua nova configuração, não apenas copiar arquivos.
- Não remover proteções ou substituir identidades por chaves permanentes apenas para facilitar uma migração.

### Dependências aceitas

| Componente | Dependência aceita | Saída a planejar |
|---|---|---|
| Cloud Run | Execução, escala, rede e identidade Google | Publicar imagem e recriar configurações/identidades |
| Cloud SQL | Operação, backups e recuperação gerenciados | Restaurar PostgreSQL compatível e revisar conexões/extensões |
| Firebase Authentication | Contas, credenciais externas e sessões | Mapear identidades; verificar hashes ou redefinir senhas |
| R2 | Endpoints, permissões e recursos específicos | Copiar/conferir objetos e trocar configuração |

**Atualização (ADR-011, 2026-12-06):** o R2 deixou de ser adotado; a linha acima fica como histórico. O armazenamento passa a ser o Cloud Storage (Firebase Storage), cuja API de interoperabilidade compatível com S3 mantém a saída possível: copiar os objetos pela chave e trocar o adaptador. Ver [ADR-011](ADR-011-firebase-storage-no-lugar-cloudflare.md).

| Scheduler/Monitoring | Agendamento, métricas e alertas | Recriar rotinas e observabilidade no destino |
| GitHub Actions/Artifact Registry | Execução do pipeline e armazenamento de imagens | Adaptar pipeline e transferir/republicar imagem validada |

### Evidência e limites

Antes de declarar portabilidade comprovada, registrar o que foi exportado, ambiente/versão de destino, conferências efetuadas e limites do ensaio. Incluir aplicação em contêiner local, restauração PostgreSQL fora do Cloud SQL e recuperação de arquivos com seus vínculos. A saída de autenticação exige análise do provedor de destino quando houver um candidato real; não implementar outra autenticação agora.

Ferramentas de exportação existentes e documentação não comprovam capacidade de migrar nosso produto. Tempo, custo, transferência, compatibilidade, tratamento de sessões e disponibilidade dependem do cenário. Não há promessa de custo zero, ausência de interrupção ou migração imediata.

## Alternativas Consideradas

### Eliminar qualquer serviço proprietário

**Não adotada:** exigiria assumir operação de identidade, banco, agendamento e observabilidade ou contratar alternativas, aumentando esforço sem demonstrar benefício para a primeira entrega. Serviços abertos também têm custos de operação e migração.

### Implementar operação multi-cloud desde o início

**Rejeitada nesta etapa:** duplicaria configuração, permissões, testes e potencialmente infraestrutura para uma demanda ainda hipotética. Preferimos manter fronteiras e procedimentos que facilitem uma saída futura.

### Acoplar diretamente os dados de negócio aos identificadores e URLs dos fornecedores

**Rejeitada:** tornaria a troca de autenticação ou armazenamento uma alteração transversal em autoria, permissões e dados. Identificadores internos e integrações concentradas reduzem esse retrabalho.

### Considerar backup gerenciado suficiente para portabilidade

**Rejeitada:** restauração no mesmo provedor não comprova exportação e execução fora dele. Reaproveitar os ensaios de recuperação para validar também um destino PostgreSQL independente.

## Consequências

### Positivas

- Mantém benefícios dos serviços gerenciados e as escolhas já aprovadas.
- Preserva autoria e vínculos quando e-mail, provedor ou localização dos arquivos mudarem.
- Reduz dependência de URLs, SDKs e configurações espalhadas pelo domínio.
- Torna o trabalho de saída identificável e passível de ensaio.
- Complementa a preparação mínima para white-label sem construir uma plataforma multi-cloud.

### Negativas

- Identificadores internos, módulos de integração e inventários exigem algum trabalho inicial.
- Ensaios e exportações consomem tempo, armazenamento e eventualmente transferência; devem caber no orçamento ou ter impacto apresentado antes de execução paga.
- Firebase Authentication permanece um ponto de atenção; senhas e sessões podem exigir ações dos usuários na saída.

  **Atualização (ADR-010, 2026-12-06):** Firebase Authentication não será usado para a equipe. Contas, hashes e sessões ficam no PostgreSQL da própria aplicação, e a identidade interna é um UUID próprio; esta dependência de fornecedor deixa de existir. Ver [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).
- Infraestrutura e observabilidade ainda precisam ser recriadas no novo provedor.
- Portabilidade não garante equivalência de desempenho, SLA, preço ou recursos em outro serviço.

### Caminho de Migração / Evolução Futura

Revisitar quando houver aumento de preços, mudança de termos, restrição de localização, necessidade comercial de outro ambiente ou requisito de cliente que justifique saída. Documentar o destino concreto e testar uma migração isolada antes de autorizar o corte.

O plano de saída deve cobrir inventário, compatibilidade, orçamento, exportação de dados/identidades/objetos, conferência de vínculos, novas permissões, tratamento de sessões, janela de mudança e condições de retorno. Evitar escritas concorrentes sem estratégia específica durante o corte.

Novas dependências específicas de fornecedor devem ter benefício e custo de saída registrados no plano correspondente. Não exigir suporte universal nem rejeitar automaticamente recursos úteis; decidir proporcionalmente ao impacto.

## Referências

- [Contrato do contêiner Cloud Run](https://docs.cloud.google.com/run/docs/container-contract).
- [Importação e exportação PostgreSQL no Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/import-export).
- [Exportação de usuários Firebase Authentication](https://firebase.google.com/docs/auth/import-export-users-cli).
- [Compatibilidade S3 do R2](https://developers.cloudflare.com/r2/api/s3/api/).

Documentação consultada durante a discussão de 04/12/2026; compatibilidade deverá ser reconfirmada para uma migração concreta.

## Relação com a constitution

Nenhuma constitution foi criada ou alterada. A decisão é registrada nesta ADR; não promove automaticamente suas medidas a novos gates da futura constitution.
