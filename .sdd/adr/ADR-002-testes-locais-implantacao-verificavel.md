# ADR-002: Testes locais e implantação verificável sem staging permanente

## Status

Aceita em 04/12/2026, mediante solicitação do usuário: “otimo vale criar uma adr para isso”, após apresentação do fluxo de testes locais, preview temporário e produção.

Complementa a [ADR-001](ADR-001-aplicacao-unificada-no-cloud-run.md), sem substituir suas decisões de aplicação, infraestrutura, persistência, região e proteção dos dados. Esta ADR define o processo; não comprova testes, pipeline, provisionamento ou implantação executados.

**Atualização (ADR-007, 2026-12-05):** exceções aceitas para a fase de landing pública: preview por link com noindex, mínimo zero em produção, primeira criação da produção com tráfego imediato após gate na imagem e perfil de produção versionado na imagem. Ver [ADR-007](ADR-007-publicacao-landing-previa-por-link.md).

## Data

2026-12-04 · America/Sao_Paulo.

## Contexto

O NeoNurHome começa com uma instituição, oito profissionais informados e teto inicial de infraestrutura de R$ 150/mês. A ADR-001 define React e FastAPI na mesma imagem, Cloud Run em São Paulo com capacidade mínima pronta em produção, PostgreSQL gerenciado externo e R2 privado para arquivos.

O usuário quer desenvolver e testar localmente, publicar na nuvem e evitar outra conta ou staging permanente. Precisamos provar as regras do produto e o funcionamento do pacote, além de validar conexões e permissões reais antes de expor uma versão à casa, sem usar os dados assistenciais como massa de teste.

Testes locais não comprovam IAM, conectividade Cloud SQL, permissões do R2, comportamento do Cloud Run ou recuperação dos serviços reais. Por outro lado, reproduzir toda a infraestrutura permanentemente em outro ambiente acrescenta custo fixo ainda sem justificativa para esta etapa.

## Decisão

**Atualização aceita (2026-12-04):** usar GitHub Actions como executor de CI, Artifact Registry para imagens e Cloud Run para implantação, autenticando por OIDC/Workload Identity Federation. A promoção da imagem validada para produção será manual. Detalhes e limites operacionais estão na emenda ao final desta ADR.

### 1. Desenvolvimento e testes locais como caminho principal

- Executar frontend, FastAPI e PostgreSQL local, com dependências e versões controladas. Usar a mesma versão principal do PostgreSQL selecionada para produção.
- Usar dados e arquivos fictícios, com configuração local independente e sem credenciais produtivas como padrão de desenvolvimento.
- Cobrir regras de plantão/datas, autoria, correções, permissões, idempotência, consumo de materiais, medicação, histórico e PDF conforme especificações aprovadas. Incluir testes de integração com PostgreSQL real local e jornadas no navegador.
- Testar acesso a arquivos com implementação local/emulação compatível com o contrato utilizado. Simulação local não constitui prova de autorização ou comportamento do R2 real; sua interface S3 local consultada é experimental.
- Antes de publicar, construir e executar localmente a imagem final que contém frontend e API. Mecanismo de execução local, ferramentas e comandos exatos serão definidos na implementação.

### 2. Validação temporária na nuvem, no mesmo projeto

- Usar um serviço Cloud Run de preview separado da produção, no mesmo projeto Google/Firebase e na região aprovada. Nome ilustrativo: `neonurhome-preview`.
- Preview terá mínimo de **zero** instâncias e acesso restrito. Essa exceção é exclusiva de testes; produção mantém o mínimo de uma instância pronta da ADR-001.

  **Atualização (ADR-007, 2026-12-05):** na fase de landing sem dados privados, o preview é acessível por link não divulgado, sem login, com `X-Robots-Tag: noindex, nofollow`. Ele volta a ter acesso restrito quando contiver login, dados internos ou dados não públicos. A produção também usa mínimo zero nessa fase. Ver [ADR-007](ADR-007-publicacao-landing-previa-por-link.md).

  **Atualização (ADR-010, 2026-12-06):** a prévia por link pode oferecer a tela de entrada, desde que só com contas fictícias. Dado real ou interno exige produção com mínimo de 1 instância e acesso restrito. A autenticação é própria, sem fornecedor externo. Ver [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).
- Usar uma **base PostgreSQL de teste separada**, inicialmente na mesma instância Cloud SQL, com usuário restrito a essa base e sem acesso aos dados de produção. A configuração exata de grants precisa ser testada; separar nomes não basta para provar isolamento.
- Usar **bucket R2 de teste separado**, com credenciais limitadas ao necessário e sem acesso ao bucket produtivo.

  **Atualização (ADR-011, 2026-12-06):** o bucket de teste passa a ser um bucket do Cloud Storage (Firebase Storage) separado do de produção, com identidade de execução própria e sem acesso cruzado, em vez de um bucket R2. Ver [ADR-011](ADR-011-firebase-storage-no-lugar-cloudflare.md).
- Usar apenas dados fictícios, seeds identificáveis e limpeza restrita aos recursos de teste. Definir integração de autenticação quando o fornecedor for escolhido; contas e fluxos reais da instituição não são massa de teste.
- Verificar inicialização, HTTPS, identidade do serviço, conexão com banco, migrações na base de teste, acesso privado aos arquivos e jornadas principais com a imagem candidata.
- Não executar carga pesada, restauração destrutiva ou migrações sobre a base produtiva como forma de homologação. Bases no mesmo Cloud SQL compartilham recursos; planejar horário, volume e duração para não prejudicar o atendimento.
- Remover dados/recursos temporários quando dispensáveis e contabilizar execução, armazenamento e operações no orçamento. Escala a zero não implica custo total zero de toda a validação.

### 3. Construir uma vez e promover o mesmo artefato

1. Executar os testes aplicáveis e construir imagem identificada pelo commit e digest imutável. Registrar a versão no runtime para conferência.
2. Validar essa imagem localmente e no preview, registrando resultados e limites de evidência.
3. Planejar migrações, compatibilidade e retorno; confirmar backup/recuperação conforme a ADR-001 antes de operações relevantes.
4. Publicar **a mesma imagem por digest** em uma revisão de produção, inicialmente sem tráfego principal. Configuração de ambiente e identidades continuam próprias de produção; artefato igual não implica credenciais iguais.

   **Atualização (ADR-007, 2026-12-05):** a **primeira criação** do serviço de produção não admite revisão sem tráfego (limite do Cloud Run). Ela é precedida pelo gate executado dentro da imagem candidata e, se a verificação falhar, o acesso público é retirado. As promoções seguintes mantêm este item. O perfil de produção e o registro de aceite, sem dados pessoais, são versionados e viajam na mesma imagem. Ver [ADR-007](ADR-007-publicacao-landing-previa-por-link.md).
5. Verificar a revisão candidata e então direcionar o tráfego. O modo de acesso a revisão sem tráfego precisa preservar autenticação e privacidade; a URL de revisão não é segredo nem isolamento de dados.
6. Conferir imagem/versão servida, saúde, logs sem dados sensíveis e comportamento depois da troca; manter referência da revisão anterior para retorno.

Revisões de produção podem se conectar ao banco produtivo mesmo com zero tráfego principal. Sua validação deve ser não destrutiva, sem seeds, limpeza automática ou rotinas de teste com escrita assistencial. Escritas e jornadas completas ficam no preview isolado. Inicializações não devem executar migrações automaticamente.

### 4. Migrações e rollback

- Versionar migrações e ensaiá-las na base de teste, inclusive com dados fictícios representativos de versões anteriores.
- Preferir mudanças aditivas e compatíveis: adicionar antes de remover, preservando a versão anterior durante a publicação.
- Executar migrações de forma controlada, com identidade própria quando necessário e uma execução coordenada, sem corrida entre instâncias.
- Retornar tráfego para revisão anterior **não desfaz schema ou dados**. Uma migração incompatível exige plano específico; restaurar backup também pode descartar registros posteriores e não é rollback rotineiro de aplicação.
- Ensaio de recuperação de infraestrutura real permanece obrigatório. Restaurar Cloud SQL pode exigir uma instância temporária adicional, com custo a prever; simulação local e segunda base na mesma instância não substituem essa prova.

### Fluxo macro

```mermaid
flowchart LR
    L[Testes locais: API, PostgreSQL e navegador] --> I[Imagem identificada por commit e digest]
    I --> P[Preview temporário: dados fictícios e recursos restritos]
    P --> V[Revisão de produção sem tráfego principal]
    V --> T[Verificação e direcionamento de tráfego]
    T --> M[Monitoramento e conferência da versão]
    M -->|Falha compatível com retorno| R[Revisão anterior]
```

### Pendências de implementação

GitHub Actions, OIDC/Workload Identity Federation, Artifact Registry e promoção manual estão escolhidos. Permanecem para detalhamento ferramenta de migração, testes/gates por feature, nomes de recursos, grants, duração de preview, critérios de aprovação, políticas de limpeza de imagens e procedimento de promoção/retorno. Cloud Logging/Monitoring está escolhido na ADR-001; definir as condições e notificações. O fluxo de entrega não exige outra conta, mas mantém separação lógica e de permissões entre teste e produção. Publicações e despesas continuam sujeitas às autorizações aplicáveis; esta ADR não autoriza executá-las.

## Alternativas Consideradas

### Staging permanente em outro projeto com toda a infraestrutura duplicada

Oferece isolamento mais forte e ambiente continuamente disponível. **Não adotado inicialmente** pelo teto de custo e escala atual. Pode ser necessário com mais instituições, equipe ou risco operacional.

### Somente testes locais e publicação direta para os usuários

Tem menor consumo de nuvem, mas deixa conexões, IAM e serviços reais sem validação prévia. **Rejeitado como único caminho**, porque o pacote pode funcionar localmente e falhar na implantação.

### Testar escrevendo nos mesmos dados e arquivos da produção

Dispensa recursos de teste separados. **Rejeitado** pelo risco de alteração e exposição de registros, contaminação dos relatórios e limpeza indevida.

### Usar apenas URL de revisão como staging

Permite acessar uma versão candidata sem trocar o tráfego principal. **Insuficiente como ambiente de teste completo:** sem separar configuração e permissões, a revisão continua usando recursos produtivos. Será utilizada apenas para verificação limitada de publicação, não para jornadas com escrita em dados reais.

### Reconstruir a imagem depois da homologação

**Rejeitado** porque o pacote reconstruído pode diferir do que foi validado. Promover o digest testado permite rastrear exatamente o artefato entregue.

## Consequências

### Positivas

- Desenvolvimento rápido e testes frequentes sem depender de ambiente de nuvem disponível.
- Validação real de serviços com recursos temporários e sem outra conta de staging.
- Separação dos registros de teste e produção e rastreabilidade do artefato publicado.
- Menor custo fixo inicial que uma infraestrutura completa duplicada.
- Retorno de tráfego planejado e migrações com compatibilidade explícita.

### Negativas

- Preview consome execução e armazenamento; há custos adicionais em ensaios de recuperação real.
- A instância SQL compartilhada não isola desempenho, disponibilidade e administração de infraestrutura entre as bases.
- Mesmo projeto oferece isolamento menor do que projetos independentes; grants e configurações incorretos podem cruzar ambientes e precisam ser verificados.
- Preview com mínimo zero não reproduz integralmente latência e capacidade de produção; testar separadamente os requisitos de capacidade pronta.
- Manter configurações, credenciais e migrações corretas exige disciplina; testar localmente não elimina prova operacional.
- Uma revisão anterior não resolve automaticamente alterações incompatíveis ou corrupção de dados.

### Caminho de Migração / Evolução Futura

- Adotar projeto e instância de staging separados se equipe, múltiplas instituições, testes de carga ou requisitos de isolamento justificarem custo adicional.
- Ampliar automação de promoção, auditoria e rollback à medida que a entrega amadurecer, preservando a identificação da imagem e a separação dos dados.
- Revisar o compartilhamento da instância SQL se testes afetarem produção ou se o modelo de permissões não oferecer isolamento aceitável.
- Rever a frequência de previews e os limites de consumo com base nos custos medidos, mantendo os gates necessários para a mudança.

## Referências

- [ADR-001: infraestrutura e persistência](ADR-001-aplicacao-unificada-no-cloud-run.md).
- [Testar serviços Cloud Run localmente](https://docs.cloud.google.com/run/docs/testing/local).
- [Revisões, tags, migração de tráfego e rollback](https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration).
- [Criar e gerenciar bases no Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/create-manage-databases).
- [Desenvolvimento local R2](https://developers.cloudflare.com/r2/local-development/).

## Relação com a constitution

Não foi encontrada constitution neste projeto. Nenhuma foi criada ou alterada. Recomenda-se considerar como gates futuros a separação de dados/credenciais de teste e produção e a promoção do mesmo artefato validado; a promoção para constitution depende de confirmação explícita.

**Atualização aceita (2026-12-04):** o usuário respondeu “Sim, tornar essas regras recomendadas”. Para a futura constitution, registrar como **recomendações**:

- Separar dados e credenciais de teste e produção.
- Promover para produção a mesma imagem validada, identificada por digest.

A formulação como recomendações foi confirmada; sua promoção a gates obrigatórios não foi autorizada nesta resposta. As decisões de implementação desta ADR permanecem vigentes. Nenhuma constitution foi criada ou alterada; incorporar essas recomendações quando ela for elaborada, preservando esta distinção.

## Emenda aceita — ferramentas de CI e publicação

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita pelo usuário mediante “siga com isso”, após recomendação das ferramentas e do fluxo de publicação.

- **GitHub Actions** para executar testes, build e fluxo de entrega.
- **Artifact Registry** para guardar a imagem identificada por commit/digest, com retenção e limpeza a configurar dentro do orçamento.
- **Cloud Run** como destino do preview e produção, preservando a promoção do mesmo digest descrita nesta ADR.
- **OIDC/Workload Identity Federation** para autenticação temporária, sem chave permanente de conta de serviço no repositório. Restringir confiança ao repositório e contexto de publicação aprovados, com permissões mínimas.
- **Promoção manual para produção**, após validação. O mecanismo concreto deve respeitar os recursos disponíveis no plano GitHub do usuário; não pressupor suporte gratuito a aprovação por revisores em qualquer tipo de repositório.
- Logs e saúde conferidos após promoção, com revisão anterior identificada para retorno compatível.

Não houve criação de repositório Git/remoto, workflows, identidades, registry ou serviços. Franquias de CI, armazenamento de imagens e custos de execução precisam ser conferidos no orçamento global de R$ 150/mês. A emenda escolhe ferramentas e preserva os gates de testes, isolamento de dados e migrações, sem constituir autorização de implantação.

**Referência:** [OIDC GitHub Actions com Google Cloud](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-google-cloud-platform).
