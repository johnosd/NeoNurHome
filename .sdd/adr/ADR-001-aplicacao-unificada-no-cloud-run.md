# ADR-001: Aplicação unificada no Cloud Run com capacidade mínima pronta

## Status

Aceita pelo usuário em 04/12/2026, após discussão arquitetural e confirmação: “excelente vamos nesse caminho. registre uma adr usando sdd-adr”.

Esta aceitação registra a direção arquitetural; não comprova implementação, contratação, implantação, custo ou desempenho. Não há ADR anterior a emendar.

**Estado vigente, incluindo a emenda de 04/12/2026:** React e FastAPI no mesmo contêiner Cloud Run, com mínimo de uma instância pronta; PostgreSQL gerenciado no Cloud SQL, no mesmo projeto Firebase/Google Cloud, acessado diretamente pelo FastAPI e fora do contêiner. Firebase SQL Connect não será adotado inicialmente. A escolha do banco está **aceita**; dimensionamento e configuração operacional permanecem em aberto.

**Atualização aceita (2026-12-04):** São Paulo (`southamerica-east1`) para aplicação e banco; backup automático diário do PostgreSQL com retenção inicial de 14 dias; recuperação pontual com janela inicial de sete dias, conforme suporte da configuração; proteção e backup das fotos separados; ensaio de restauração antes da entrega e após mudanças relevantes. Outra região só será sugerida diante de economia substancial demonstrada e dependerá de nova decisão.

**Atualização (ADR-007, 2026-12-05):** na fase em que a aplicação é apenas a landing pública, a produção usa mínimo zero de instâncias e o preview é acessível por link com noindex. Ambos são revertidos obrigatoriamente com o login ou o uso interno. Ver [ADR-007](ADR-007-publicacao-landing-previa-por-link.md).

**Atualização (ADR-009, 2026-12-06):** domínio próprio servido pelo Firebase Hosting como proxy do Cloud Run, sem publicar o frontend separadamente. Ver [ADR-009](ADR-009-dominio-proprio-via-firebase-hosting.md).

**Atualização (ADR-004, 2026-12-04):** [portabilidade e dependências aceitas](ADR-004-portabilidade-dependencias-fornecedores.md) preserva os fornecedores escolhidos e define identificadores internos, integrações concentradas e ensaios de recuperação portátil, sem implantar operação multi-cloud.

**Atualização (2026-12-30, feature 021, aprovada pelo usuário):** o backup diário do PostgreSQL passa de 14 para **30 cópias**, e a recuperação pontual continua em 7 dias. O teto de infraestrutura passa de R$ 150 para **R$ 220 por mês**, porque a produção já custa cerca de R$ 182 pelo preço de tabela. O novo teto vale depois da concordância da casa; até lá, nenhum recurso pago novo é criado. O banco continua `db-f1-micro`, e ampliar exige teste de capacidade reprovado e nova decisão. Altera os itens 11, 13 e 14 da Decisão. Ver a [spec 021](../specs/021-preparacao-dados-reais/spec.md). **Condição cumprida em 2026-12-30:** teto de R$ 220 aprovado, informado pelo usuário. Cada recurso novo ainda pede autorização no momento.

## Data

2026-12-04 · America/Sao_Paulo.

## Contexto

O NeoNurHome começa atendendo a Casa Belotti, com registros de cuidados por plantão, checagem de medicamentos, consumo de fraldas, histórico e PDF individual. A experiência deve funcionar em celular, tablet e computador, com entrada rápida por QR code. A autoria e as correções dos registros precisam ser preservadas.

O desenvolvedor prefere FastAPI e possui experiência com aplicações web, Python, cloud e sistemas agênticos. Ele assumirá a operação técnica usando serviços gerenciados; donos e funcionários operarão o produto. O grupo inicial informado é de quatro cuidadores, dois enfermeiros e dois gestores. Quantidade de residentes, simultaneidade e crescimento continuam sem dimensionamento confirmado.

A estratégia aprovada é atender a Belotti primeiro, preparando expansão. O alvo inicial de infraestrutura é R$ 150/mês, ainda sem orçamento validado para aplicação, banco, fotos, backups e serviços auxiliares.

**Atualização aceita (2026-12-04):** o usuário esclareceu que R$ 150/mês é teto rígido inicial, com prioridade para franquias gratuitas, e confirmou que a casa pode registrar temporariamente em papel durante uma falha e lançar depois. Isso não fixa prazo máximo de recuperação nem autoriza reduzir as proteções já aprovadas.

Foram discutidos frontend e API juntos, frontend no Firebase Hosting, backend por funções Firebase e PostgreSQL via Cloud SQL/SQL Connect. Firebase e Google Cloud podem pertencer ao mesmo projeto; usar Cloud Run não implica outro provedor.

O usuário explicitou que esperar o backend iniciar após inatividade não é aceitável para a rotina comercial. A recomendação de permitir escala a zero foi, portanto, substituída pela manutenção de capacidade mínima pronta, com custo recorrente conscientemente aceito e ainda a calcular.

Fontes funcionais: [plano do produto](../../.docs/plano-produto.md) e [termo de escopo para aprovação](../../.docs/termo-escopo-aceite-belotti-2026-12-03.md). A minuta comercial permanece com seu próprio status; esta ADR não constitui aceite do cliente nem amplia o escopo contratado.

## Decisão

**Atualização (ADR-002, 2026-12-04):** o processo de testes e implantação foi definido em [ADR-002](ADR-002-testes-locais-implantacao-verificavel.md). Preview temporário pode usar mínimo zero no mesmo projeto, com dados e credenciais separados; produção preserva mínimo de uma instância pronta. A base de teste poderá compartilhar a instância Cloud SQL, com limites de isolamento e desempenho explicitados naquela ADR.

1. Usar **FastAPI/Python** como backend principal e **React/TypeScript com Vite** para o frontend.
2. Organizar a aplicação como **monólito modular**, com responsabilidades separadas para acesso, residentes, cuidados, medicação, consumo e relatórios. Separação de módulos não implica serviços independentes.

   **Atualização (ADR-006, 2026-12-04):** [modularidade e eventos internos](ADR-006-modulos-eventos-independentes-transporte.md) definidos com contratos independentes do transporte, despacho local inicial e durabilidade quando exigida pelo fluxo. Preparar evolução para filas sem escolher ou provisionar broker nesta etapa.
3. Compilar o frontend em arquivos estáticos e distribuí-los na **mesma imagem de contêiner** da API. O FastAPI servirá os arquivos e atenderá as rotas de API, com precedência explícita para que o fallback da interface não intercepte a API. Não será necessário servidor Node em produção para servir esse build.
4. Hospedar a aplicação em **um serviço Google Cloud Run**, com HTTPS e frontend/API na mesma origem. Não adotar Firebase Hosting ou App Hosting como publicação separada nesta etapa.

   **Atualização (ADR-009, 2026-12-06):** o domínio próprio `casaderepousobelotti.com.br` é servido pelo Firebase Hosting apenas como **proxy** (rewrite `**` para o serviço Cloud Run), porque o mapeamento de domínio do Cloud Run não existe em `southamerica-east1` e um balanceador de carga custaria cerca de US$ 18/mês. O frontend e a API continuam em um único serviço e uma única imagem, na mesma origem; a decisão de não publicar o frontend separadamente permanece. O Hosting remove cookies exceto `__session`, o que a feature de login deve tratar. Ver [ADR-009](ADR-009-dominio-proprio-via-firebase-hosting.md) para o raciocínio completo.
5. Configurar **mínimo de uma instância no nível do serviço**, mantida pronta mesmo sem tráfego. Produção não deve depender de escalar a partir de zero após inatividade. Essa decisão implica cobrança de capacidade ociosa conforme a configuração de faturamento.

   **Atualização (ADR-007, 2026-12-05):** enquanto a aplicação for apenas a landing pública, sem login nem uso interno, a produção roda com mínimo **zero** e máximo 2 instâncias, aceitando espera na primeira visita após inatividade. A feature que introduzir login ou uso interno DEVE restabelecer o mínimo de uma instância. Ver [ADR-007](ADR-007-publicacao-landing-previa-por-link.md) para o raciocínio completo.
6. Manter o contêiner **sem dados persistentes locais**. Banco, fotos, backups e demais arquivos duráveis ficam em serviços externos ao contêiner. Arquivos temporários devem ter tamanho e ciclo de vida controlados.
7. Usar serviços gerenciados, com permissões mínimas e configuração sensível fora da imagem e do frontend. Definir limites de escala e conexões em conjunto com a capacidade do banco antes da publicação.
8. Começar com a Belotti e separar marca/configurações da instituição do código de negócio. Prever identificação da instituição e autorização centralizada, sem incluir agora painel comercial ou provisionamento automático de novas casas. O modelo de isolamento da expansão será detalhado antes de habilitar outras instituições.

   **Atualização (ADR-003, 2026-12-04):** preparação mínima de white-label aceita, priorizando a entrega da Belotti, uma base de código, marca/configurações centralizadas e contexto institucional explícito. A [ADR-003](ADR-003-preparacao-minima-white-label.md) detalha limites e migração; a topologia das futuras casas permanece aberta e será decidida antes da segunda instituição.
9. Usar **PostgreSQL gerenciado no Cloud SQL**, no mesmo projeto Firebase/Google Cloud, com **acesso direto pelo FastAPI**, sem SQL Connect inicialmente. Banco externo ao contêiner. Decisão consolidada da emenda aceita em 04/12/2026, preservada ao final desta ADR.
10. Hospedar **Cloud Run e Cloud SQL em São Paulo (`southamerica-east1`)**. Não substituir a região automaticamente por economia marginal. Uma alternativa regional exige comparação de custo total com economia substancial e avaliação de latência e localização dos dados antes de nova aprovação. Nenhum percentual foi definido para “muito mais barato”.
11. Configurar **backup automático diário do PostgreSQL e retenção inicial de 14 dias**, e **recuperação pontual com janela inicial de sete dias, conforme suporte da configuração escolhida**. Verificar esse suporte e o custo antes de provisionar; incompatibilidade deve ser apresentada para decisão, sem reduzir silenciosamente a proteção aprovada.

    **Atualização (2026-12-30, feature 021):** retenção de 30 cópias diárias, no lugar de 14 dias. A janela de recuperação pontual não muda.
12. Tratar **proteção e backup das fotos separadamente** do backup do PostgreSQL. Executar e verificar **ensaio de restauração antes da entrega e após mudanças relevantes** que afetem persistência, backup ou recuperação. Preservar evidências de dados, fotos e vínculos recuperados.
13. Respeitar o **teto inicial de R$ 150/mês para a infraestrutura**, priorizando franquias gratuitas e dimensionamento econômico. Avaliar o custo recorrente sem depender de créditos promocionais ou trials; considerar os serviços auxiliares, fotos, backups e margem para variação de uso. A casa aceita contingência temporária em papel, com lançamento posterior; duração máxima e procedimento ainda precisam ser acordados. Caso a composição não caiba no teto, apresentar a incompatibilidade para revisão explícita, sem contratar acima do limite, mudar de região ou reduzir silenciosamente capacidade mínima e proteção dos dados.

    **Esclarecimento aceito (2026-12-04):** “tem teto mas perseguir zero custo”. O objetivo é aproximar o custo recorrente de R$ 0, aproveitando franquias gratuitas e recursos existentes; R$ 150/mês é limite máximo, não meta de gasto. Não foi exigida gratuidade permanente nem autorizada redução dos requisitos aprovados. Custos inevitáveis precisam ser demonstrados e minimizados; créditos temporários não comprovam custo recorrente zero.

    **Atualização (2026-12-30, feature 021):** teto de R$ 220/mês, válido depois da concordância da casa. Até lá, nenhum recurso pago novo é criado. Os itens que citam R$ 150/mês passam a seguir este valor.
14. Começar com **Cloud SQL de CPU compartilhada**, sujeito a orçamento e testes de capacidade, preservando um caminho para aumentar memória/CPU e migrar para CPU dedicada quando necessário. O tipo exato da instância ainda será dimensionado. Monitorar latência, erros, CPU, memória, conexões e consultas lentas para identificar gargalos antes de ampliar recursos. Não assumir aumento automático de CPU/memória do banco ou crescimento ilimitado dentro de R$ 150/mês. Planejar redimensionamento com possível interrupção, teste e verificação de dados; aumento que ultrapasse o teto exige nova decisão de orçamento. Escala da aplicação deve respeitar o limite de conexões do banco.
15. Usar **Cloudflare R2 Standard, em bucket privado**, para fotos e arquivos persistentes do aplicativo, priorizando a franquia gratuita disponível na conta. Manter autorização sob controle da API e credenciais fora do navegador; não habilitar publicação por `r2.dev` ou domínio público para arquivos privados. Conferir consumo conjunto com os demais projetos e incluir cópias de backup no dimensionamento. A opção substitui a recomendação anterior, ainda não aceita, de Cloud Storage como armazenamento principal. Não representa garantia de custo zero ou de armazenamento físico no Brasil.
16. Usar **Firebase Authentication com login Google como fluxo inicial**, conforme atualização aceita ao priorizar landing e acesso, e sessão da aplicação em **cookie protegido**, verificado pelo FastAPI. O mecanismo anterior de e-mail/senha fica registrado no histórico; sua manutenção como alternativa ainda depende de necessidade confirmada. Prever saída visível, troca de usuário e identificação de quem registra, inclusive em dispositivos compartilhados. Detalhar expiração, revogação, proteção CSRF e política de inatividade antes de implementar.
17. Implementar **backup diário incremental dos arquivos R2**, em bucket privado de backup separado, com credenciais próprias e **14 pontos diários de recuperação**. Manter inventário por ponto e preservar objetos necessários a qualquer ponto retido; não aplicar expiração de 14 dias indiscriminadamente aos arquivos ativos. Usar **Cloud Scheduler acionando Cloud Run Job** para a rotina. Franquias e custos de execução, transferência, armazenamento e operações entram no teto global.

    **Atualização (ADR-011, 2026-12-06):** os itens 15 a 17 sobre Cloudflare R2 (armazenamento, bucket de backup separado e cópia diária) foram **superados**: fotos e arquivos passam para o Firebase Storage (Cloud Storage), com acesso só pelo backend. O desenho do backup de arquivos precisa ser redefinido com os recursos do Cloud Storage. Ver [ADR-011](ADR-011-firebase-storage-no-lugar-cloudflare.md).
18. Usar **Cloud Logging e Cloud Monitoring**, com alertas por e-mail ao mantenedor técnico. Monitorar disponibilidade, latência, erros, capacidade/conexões/espaço do banco, conclusão dos backups e consumo/projeção de gastos. Não registrar conteúdo assistencial, credenciais ou tokens. Definir destinatário, volume/retencão de logs e limiares antes da publicação. Alertas de orçamento não constituem corte garantido de gastos.
19. Publicar por **GitHub Actions, Artifact Registry e Cloud Run**, com autenticação temporária **OIDC/Workload Identity Federation**, sem chave permanente de service account no repositório. Seguir testes, preview e promoção manual da mesma imagem da [ADR-002](ADR-002-testes-locais-implantacao-verificavel.md). O repositório remoto, permissões, configuração do pipeline e custos/franquias ainda precisam ser verificados e implementados.

```mermaid
flowchart TD
    U[Celular, tablet ou computador] -->|HTTPS| C
    subgraph C[Cloud Run: um serviço, mínimo de uma instância pronta]
        F[React compilado: landing e telas]
        A[FastAPI: API e regras de negócio]
        F -->|Mesma origem: rotas de API| A
    end
    A -->|Conexão direta autenticada e protegida| B[Cloud SQL: PostgreSQL gerenciado]
    A --> O[Cloudflare R2 Standard: fotos e arquivos privados]
```

### Limites e decisões pendentes

- **Configuração do Cloud SQL:** CPU compartilhada inicial está aceita, com capacidade ampliável. Tipo exato, edição compatível, armazenamento, conectividade, autenticação técnica, pool de conexões e procedimento de migração ainda serão detalhados. PostgreSQL/Cloud SQL, acesso direto e região São Paulo já estão aceitos. A configuração depende de testes e de caber no teto aprovado.
- **Disponibilidade do banco:** selecionar uma configuração sem suspensão automática por inatividade e validar reconexão, manutenção e necessidade de alta disponibilidade, sem reintroduzir a espera rejeitada pelo usuário.
- **Autenticação e arquivos:** Firebase Authentication com login Google inicial, sessão em cookie protegido e R2 privado estão escolhidos. Cada profissional terá e-mail e conta individuais; um gestor autorizado da casa cadastrará/desativará o acesso interno e atribuirá os perfis. A conta Google é do profissional: autenticar no Google não cria autorização para a instituição. Sem cadastro público de acesso à instituição. Arquivos serão entregues pelo FastAPI inicialmente; backup incremental diário separado terá 14 pontos, executado por Scheduler/Cloud Run Job. Ainda precisam de detalhamento disponibilidade de contas Google para a equipe, necessidade de login alternativo, expiração/revogação/CSRF, contas/buckets, grants, limites de upload, matriz completa de permissões e localização efetiva dos objetos.
- **Capacidade e custo:** CPU, memória, concorrência, máximo de instâncias e modo de cobrança precisam de dimensionamento e orçamento em São Paulo. R$ 150/mês é o teto rígido inicial confirmado, com prioridade para franquias gratuitas; ainda não há comprovação de que a composição caiba nesse limite nem autorização de contratação. CPU compartilhada foi escolhida para o início; CPU dedicada é caminho de expansão, e alta disponibilidade continua sem aprovação.
- **Recuperação:** estão aceitos backup diário do PostgreSQL com 14 dias de retenção, recuperação pontual de sete dias conforme suporte, backup R2 incremental diário com 14 pontos em bucket separado e ensaio antes da entrega e após mudanças relevantes. RPO, RTO, janela/horário, permissões e procedimento operacional ainda precisam ser detalhados. Monitoramento por Cloud Monitoring está escolhido; os limiares e a prova de alerta continuam pendentes. A janela de recuperação pontual não representa RPO ou RTO garantido.
- **Desempenho:** definir metas e medir abertura por QR, consulta e gravação após horas sem acesso. Medir também inicialização, reconexão ao banco e comportamento durante publicação/reinício.
- **Disponibilidade:** uma instância mínima reduz a espera decorrente de escala a zero; não garante latência constante, ausência de reinícios ou alta disponibilidade. Instâncias podem reiniciar e novas instâncias podem precisar iniciar durante expansão. Probes, readiness e estratégia de publicação/rollback devem ser definidos e testados.
- Esta ADR não autoriza criar recursos pagos, publicar ambientes ou tratar dados reais.

## Alternativas Consideradas

### Cloud Run com mínimo zero

Reduz cobrança ociosa, mas permite que a primeira requisição após inatividade espere a inicialização da aplicação. **Rejeitada para produção** pelo requisito explicitado de resposta rápida mesmo após horas sem uso.

### Firebase Hosting para React e Cloud Run para FastAPI

Distribui os arquivos estáticos por CDN e permite publicar frontend separadamente. **Não adotada inicialmente** para priorizar um pacote, uma publicação e versões sincronizadas. Acrescenta coordenação entre duas publicações e não elimina a inicialização da API quando ela é necessária. Pode ser reconsiderada sem substituir o backend.

### Firebase App Hosting

Foi considerado na discussão sobre centralizar serviços Firebase. **Não adotado** porque o desenho escolhido usa frontend estático e FastAPI, sem necessidade identificada de servidor de renderização de frontend ou mudança de framework.

### Cloud Functions for Firebase como backend principal

Permite desenvolver funções Python e integrar produtos Firebase. **Não adotada** porque o usuário prefere uma aplicação FastAPI convencional; o modelo documentado de funções HTTP Python usa handlers compatíveis com Flask, exigindo adaptação ou mudança de organização da aplicação.

### Servidor administrado pelo desenvolvedor

Permite hospedar componentes com controle sobre o sistema operacional. **Não adotado** pela preferência explícita por serviços gerenciados e para reduzir manutenção de máquinas, patches e infraestrutura.

### PostgreSQL dentro do contêiner da aplicação

**Rejeitado** porque os dados precisam sobreviver à substituição, ao encerramento e à multiplicação das instâncias. O armazenamento local gravável do Cloud Run é temporário e não constitui uma solução de persistência do banco.

## Consequências

### Positivas

- Preserva a preferência por FastAPI e um padrão já conhecido do portal ccplayTv.
- Mantém frontend e API separados no código, com um único artefato e publicação.
- Evita configuração de origens distintas entre frontend e API na implantação inicial.
- Delega a execução das máquinas ao provedor e mantém capacidade pronta após inatividade.
- Permite evoluir módulos e posteriormente separar a distribuição do frontend ou tarefas específicas.

### Negativas

- Manter uma instância pronta gera custo recorrente e reduz a economia de escala a zero.
- Uma alteração apenas visual também exige publicar a imagem da aplicação.
- A distribuição inicial dos arquivos estáticos não terá uma CDN separada como a do Firebase Hosting. **Atualização (ADR-009, 2026-12-06):** o domínio próprio passa pelo Firebase Hosting como proxy; o conteúdo dinâmico do Cloud Run não é guardado no CDN por padrão, e a aplicação responde `no-store`.
- Frontend e API compartilham a disponibilidade e os recursos do serviço; arquivos estáticos também passam por ele.
- Uma instância mínima não constitui garantia de alta disponibilidade nem elimina todas as fontes de atraso.
- Ainda precisamos validar a composição completa contra o orçamento e demonstrar recuperação e desempenho.

### Caminho de Migração / Evolução Futura

- Separar React no Firebase Hosting se medições, tráfego público ou frequência de publicação justificarem CDN e releases independentes. Preservar o contrato da API e revisar sessões, cache e encaminhamento.
- Reavaliar capacidade mínima e redundância se a tolerância a falhas ou as medições exigirem mais disponibilidade. Dimensionar custo antes de contratar.
- Separar processamento demorado somente quando houver necessidade demonstrada, preservando a independência entre registro assistencial e integrações futuras de IA.
- Detalhar dimensionamento, migrações, conectividade e recuperação do PostgreSQL/Cloud SQL antes da implementação e publicação correspondentes. Uma eventual mudança de banco, fornecedor ou adoção de SQL Connect exige revisar a decisão aceita por emenda explícita.
- Antes da segunda instituição, especificar e testar isolamento, permissões e configuração de marca; esta ADR não declara a aplicação pronta para múltiplas casas.
- Revisões futuras devem preservar o texto histórico e ser registradas como emendas ou novas ADRs referenciadas.

## Referências técnicas

Documentação consultada durante a discussão arquitetural em 04/12/2026:

- [Cloud Run: visão geral](https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run).
- [Cloud Run: instâncias mínimas e cobrança ociosa](https://docs.cloud.google.com/run/docs/configuring/min-instances).
- [Cloud Run: contrato do contêiner e sistema de arquivos temporário](https://docs.cloud.google.com/run/docs/container-contract).
- [Firebase Hosting e integração com Cloud Run](https://firebase.google.com/docs/hosting/cloud-run).
- [Funções HTTP Python no Firebase](https://firebase.google.com/docs/functions/http-events).
- [Firebase SQL Connect](https://firebase.google.com/docs/sql-connect).

## Relação com a constitution

Não foi encontrada constitution neste projeto no momento do registro. Nenhuma foi criada ou alterada por esta ADR. Recomenda-se avaliar a promoção de persistência externa e capacidade pronta em produção a gates de planejamento; a promoção depende de confirmação do usuário e não é implícita nesta aceitação.

## Emenda aceita — PostgreSQL gerenciado no Cloud SQL

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita pelo usuário, mediante “Sim adicioe ao adr”, em resposta à recomendação de PostgreSQL externo ao contêiner, com conexão direta do FastAPI.

**Histórico e consolidação:** no registro inicial, o banco constava como “PostgreSQL é o candidato recomendado” e o diagrama indicava “Banco gerenciado: escolha pendente”. Esta emenda encerrou essa pendência. Após o usuário apontar que a decisão ainda aparecia como pendente, o status, a lista principal de decisões, o primeiro diagrama e as pendências foram sincronizados com a escolha aceita. O contexto da alteração e o raciocínio da emenda permanecem registrados nesta seção.

### Contexto e decisão

Após o registro inicial, o usuário perguntou se o PostgreSQL poderia ficar no contêiner ou ser mantido no ecossistema Firebase. Foi escolhida a persistência gerenciada e externa:

1. Usar **PostgreSQL gerenciado no Google Cloud SQL**, no mesmo projeto Google Cloud com Firebase habilitado.
2. O **FastAPI acessará diretamente o PostgreSQL**, por conexão autenticada e protegida. O navegador não receberá credenciais nem acessará o banco diretamente.
3. **Não incluir PostgreSQL na imagem nem executar o banco dentro do contêiner Cloud Run.** Reinícios, publicações e expansão da aplicação devem preservar uma fonte de dados externa comum.
4. **Não adotar Firebase SQL Connect inicialmente.** Ele é uma camada de operações sobre Cloud SQL for PostgreSQL, não um requisito para conectar FastAPI ao banco. As regras de negócio permanecerão centralizadas na API.
5. Versionar as migrações do schema junto ao projeto, com ferramenta e procedimento a definir. Evitar autoridades concorrentes de alteração do schema.

### Diagrama vigente após a emenda

```mermaid
flowchart TD
    U[Celular, tablet ou computador] -->|HTTPS| C
    subgraph P[Mesmo projeto Firebase / Google Cloud]
        subgraph C[Cloud Run: um serviço, mínimo de uma instância pronta]
            F[React compilado: landing e telas]
            A[FastAPI: API e regras de negócio]
            F -->|Mesma origem: rotas de API| A
        end
        A -->|Conexão direta autenticada e protegida| B[Cloud SQL: PostgreSQL gerenciado]
    end
    A --> O[Cloudflare R2 Standard: fotos e arquivos privados]
```

### Alternativas e consequências

- **PostgreSQL dentro do contêiner:** rejeitado pelos motivos de durabilidade e escala já registrados nesta ADR.
- **Firebase SQL Connect:** não adotado inicialmente porque acrescentaria uma camada de operações e gestão de schema sem necessidade demonstrada, mantendo FastAPI como backend principal. Pode ser revisitado se houver benefício concreto e responsabilidades bem delimitadas.
- **Consequências positivas:** banco relacional gerenciado, preservação dos dados independentemente da aplicação e um caminho de acesso às regras pela API.
- **Consequências negativas:** custo e operação do banco são separados do Cloud Run; precisamos configurar capacidade, conexões, permissões, migrações e recuperação. Serviço gerenciado não dispensa ensaio de restauração.

### Pendências preservadas

Edição/tamanho da instância, armazenamento, alta disponibilidade, conectividade, autenticação técnica, pool de conexões, janela de manutenção, RPO/RTO e orçamento continuam sem configuração aprovada. Selecionar uma configuração sem suspensão automática por inatividade, coerente com o requisito de capacidade pronta, e validar o comportamento de reconexão e manutenção. **Atualização aceita (2026-12-04):** região e política inicial de backup/recuperação foram decididas na emenda abaixo e consolidadas na seção principal; não permanecem como escolhas em aberto.

O alvo de R$ 150/mês continua sem comprovação para a composição completa. Esta emenda não autoriza contratação ou provisionamento e não constitui evidência de banco criado, backups executados ou desempenho validado. A escolha de Cloud SQL substitui a pendência de fornecedor do banco; não resolve as demais pendências operacionais.

**Referência:** [Cloud SQL para PostgreSQL](https://docs.cloud.google.com/sql/docs/postgres/introduction), consultada durante a discussão arquitetural.

## Emenda aceita — São Paulo e política inicial de recuperação

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita pelo usuário, mediante “sim deixe sao-paulo e so sugira outra regiao se for muito mais barato” e aprovação expressa dos quatro itens de backup e restauração.

### Decisões e justificativa

- **Região:** São Paulo (`southamerica-east1`) para aplicação e banco. Prioriza proximidade dos usuários e evita separar API e banco entre regiões. Outra região só deve ser sugerida se uma comparação equivalente demonstrar economia substancial; a mudança exige decisão explícita. Sem valor ou percentual mínimo de economia acordado.
- **Backup PostgreSQL:** automático diário, com retenção inicial de 14 dias.
- **Recuperação pontual PostgreSQL:** janela inicial de sete dias, conforme suporte da configuração escolhida. A seleção deve verificar disponibilidade, custos e habilitação efetiva; não presumir o recurso habilitado.
- **Fotos:** proteção e backup separados da recuperação do banco. Mecanismo, frequência e retenção específicos das fotos ainda precisam ser definidos, preservando o compromisso funcional de backup diário dos dados e fotos.
- **Ensaio:** restaurar antes da entrega e após mudanças relevantes na persistência ou no mecanismo de backup/recuperação. Validar registros, fotos e seus vínculos, além de medir os tempos observados. O ensaio deve usar destino isolado, sem sobrescrever o ambiente em uso.

### Consequências e limites

São Paulo pode ter custo maior que outras regiões; backup e recuperação também entram no orçamento. Essas escolhas não comprovam que o conjunto cabe em R$ 150/mês. A política reduz a dependência de reconstrução manual, mas só sua configuração e teste fornecem evidência operacional.

A janela de sete dias indica o intervalo histórico pretendido de recuperação pontual; não equivale a sete dias de perda aceitável nem fixa tempo de retorno. RPO e RTO continuam para alinhamento com a casa e validação por ensaio. Alta disponibilidade, CPU dedicada/compartilhada e valores de capacidade sugeridos na conversa não foram aprovados nesta rodada.

Esta emenda foi consolidada no estado vigente, nas decisões e na lista principal de pendências. Não autoriza contratar, provisionar ou publicar recursos.

## Emenda aceita — teto inicial e contingência

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita pelo usuário: “inicialmente deveria tentar freetier, não podemos passar de 150” e “sim” para registro temporário em papel em uma falha.

- **Orçamento:** máximo inicial de R$ 150/mês, priorizando franquias gratuitas. A referência anterior a orçamento desejado foi consolidada como limite rígido na seção principal.

  **Esclarecimento aceito (2026-12-04):** o usuário confirmou “tem teto mas perseguir zero custo”. Perseguir custo recorrente próximo de zero dentro do teto, sem tratar os R$ 150 como verba a consumir ou R$ 0 como garantia. As demais decisões arquiteturais permanecem vigentes.
- **Contingência:** registro temporário em papel e lançamento posterior são aceitáveis. RTO, duração tolerada, disponibilidade do mantenedor, autoria do lançamento posterior e procedimento de conciliação ainda precisam ser definidos. Não inferir uma meta de uma ou quatro horas a partir dessa resposta.
- **Limites preservados:** mínimo de uma instância pronta, São Paulo, PostgreSQL externo e política de recuperação continuam vigentes. Esta resposta não aprova CPU compartilhada, alta disponibilidade, uma configuração específica, contratação ou ativação de serviços.

  **Atualização (ADR-001, 2026-12-04):** a rodada posterior aprovou CPU compartilhada para o início com caminho de expansão, conforme emenda abaixo. A ressalva deste item descreve apenas o que estava autorizado na rodada do teto e contingência.
- **Orçamento a verificar:** franquias gratuitas podem ser compartilhadas com outros projetos da conta. Créditos e trials são temporários e não comprovam sustentabilidade mensal. Se houver conflito entre os requisitos e o custo, levar as opções ao usuário antes de alterar a arquitetura ou assumir despesa.

## Emenda aceita — capacidade inicial econômica e expansão

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita pelo usuário: “para uso que pe pequeno funciona, mas precisa poder escalar se necessario”, após discussão sobre CPU compartilhada, limitações de capacidade e ausência de SLA.

- **Começo:** CPU compartilhada no Cloud SQL, com tipo exato a selecionar mediante orçamento e testes. A aceitação não comprova que `db-f1-micro` atende à carga ou cabe no orçamento completo.
- **Expansão:** permitir redimensionar o banco para mais recursos, inclusive CPU dedicada, sem exigir reconstruir a aplicação ou trocar PostgreSQL. Cada transição deve verificar compatibilidade, custo, backup e possível interrupção antes da execução. A escolha inicial não fixa permanentemente a capacidade.
- **Sinais para revisão:** latência de consulta/gravação, erros e timeouts, pressão de CPU/memória, saturação de conexões, consultas lentas e crescimento dos dados. Metas e limiares serão definidos e testados no planejamento.
- **Aplicação:** Cloud Run pode ampliar instâncias dentro dos limites configurados, mas isso não aumenta automaticamente a capacidade do PostgreSQL. Dimensionar conexões por instância e limites da aplicação em conjunto com o banco.
- **Custos:** manter teto de R$ 150/mês no início. Necessidade de ultrapassá-lo deve ser apresentada para decisão, sem aumento pago automático ou retirada silenciosa dos requisitos de recuperação.
- **Disponibilidade:** redimensionar pode interromper conexões e exige procedimento; escalabilidade não equivale a alta disponibilidade. CPU compartilhada e instância de uma zona não têm cobertura do SLA atual do Cloud SQL. O SLA, por si só, não informa frequência observada de falhas.

Esta emenda consolida a escolha de CPU compartilhada na seção principal. Não aprova configuração exata nem provisionamento.

**Referências:** [configurações modificáveis do Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/instance-settings) e [SLA do Cloud SQL](https://cloud.google.com/sql/sla), consultados na discussão de 04/12/2026.

## Emenda aceita — arquivos privados no Cloudflare R2

**Atualização (ADR-011, 2026-12-06):** esta emenda foi **superada**. O armazenamento de fotos e arquivos passa a ser o Firebase Storage (Cloud Storage for Firebase), no mesmo projeto Google Cloud. O R2 deixa de ser adotado; o princípio de bucket privado com entrega pelo FastAPI e a região de São Paulo (sujeita a confirmação) continuam. Ver [ADR-011](ADR-011-firebase-storage-no-lugar-cloudflare.md).

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita como escolha de armazenamento pelo usuário: “se tiver franqui gratuita devemos usar. tambem temos o clouadflare”, após comparação de Cloud Storage e R2. A configuração operacional permanece para detalhamento.

### Decisão e motivo

Usar Cloudflare R2 Standard para fotos e arquivos persistentes, em bucket privado separado dos arquivos dos outros produtos. Priorizar a franquia disponível antes de acrescentar cobrança de armazenamento Google em São Paulo. PostgreSQL mantém os metadados e vínculos dos objetos; os bytes permanecem no R2.

O FastAPI continua responsável por verificar o usuário e o acesso à instituição/residente. O modo de entrega (pela API ou URL assinada de curta duração) será escolhido considerando privacidade, desempenho e custo total. URLs assinadas funcionam como credenciais temporárias de acesso; não equivalem à revalidação da sessão a cada download. Não adotar links públicos permanentes para esses arquivos.

### Franquia, limites e localização

- Na documentação consultada, Standard inclui 10 GB-mês de armazenamento, um milhão de operações classe A e dez milhões classe B por mês, além de transferência de saída do R2 sem cobrança. A franquia não se aplica à classe Infrequent Access.
- A disponibilidade restante na conta do usuário não foi consultada. Conferir utilização dos demais projetos; criar um bucket não deve ser tratado como obtenção de nova franquia independente. Objetos de backup também ocupam armazenamento e consomem operações.
- Transferência sem cobrança no R2 não elimina custos de processamento, rede ou entrega do lado Google, caso o fluxo passe pelo Cloud Run.
- **São Paulo continua definido para Cloud Run e Cloud SQL.** R2 não oferece garantia de localização em São Paulo nos controles consultados. Seus location hints são de melhor esforço e não incluem uma opção brasileira. Esta escolha não implica aceite de um país específico de armazenamento: verificar localização/jurisdição e requisitos da instituição antes de enviar dados reais.
- Se não houver franquia disponível ou houver incompatibilidade de localização, apresentar o custo e as alternativas antes de provisionar. O teto global de R$ 150/mês permanece.

### Proteção e recuperação

Manter bucket privado, permissões restritas ao necessário e segredos apenas no servidor. Conferir formato e tamanho dos uploads e evitar dados identificadores nos nomes de objetos. Não reutilizar URLs públicas, credenciais ou dados dos outros projetos.

O requisito de backup diário de fotos, separado do PostgreSQL, permanece. Conta/bucket de destino, mecanismo de cópia, retenção e permissões da rotina ainda serão detalhados. Armazenamento primário e cópia no mesmo bucket não serão presumidos como backup independente. O ensaio deve recuperar arquivos e reconciliar seus vínculos com o banco restaurado.

O serviço principal está escolhido; não houve inspeção da conta, criação de buckets, leitura de segredos ou publicação de arquivos. O suporte a outros tipos de arquivo não amplia automaticamente as funções contratadas.

**Referências consultadas:** [preços e franquia R2](https://developers.cloudflare.com/r2/pricing/), [localização dos dados](https://developers.cloudflare.com/r2/reference/data-location/), [acesso público desativado por padrão](https://developers.cloudflare.com/r2/buckets/public-buckets/) e [URLs assinadas](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).

## Emenda aceita — identidade individual e gestão de acesso

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita: o usuário escolheu “Firebase authentication”, confirmou e-mails individuais e uso de celular próprio ou celular/tablet/PC da casa, e definiu “Gestor autorizado da casa” como responsável pelo cadastro.

- Usar **Firebase Authentication** como provedor de identidade. Cada profissional terá conta e e-mail individuais; dispositivo compartilhado não implica conta compartilhada.

  **Atualização (ADR-010, 2026-12-06):** o acesso da equipe passa a ser por usuário e senha próprios, com cadastro prévio pelo gestor, no FastAPI e no PostgreSQL. Firebase Authentication e login Google não serão usados. Ver [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).
- O **gestor autorizado da casa** criará e desativará contas e atribuirá os perfis. O cadastro inicial do primeiro gestor e a atuação excepcional do mantenedor técnico ainda precisam ser definidos.
- Não oferecer cadastro público que conceda acesso à instituição. O FastAPI deve validar a identidade e o vínculo/perfil autorizado; uma identidade Firebase existente, sozinha, não concede acesso aos residentes ou arquivos.
- Suportar acesso por dispositivos pessoais e compartilhados, preservando identificação de quem registra cada cuidado. A matriz das demais permissões não foi decidida nesta rodada.
- Escolha de mecanismo de sessão, duração, expiração por inatividade, recuperação de senha, revogação e comportamento de troca de usuário será detalhada antes da implementação.

**Histórico:** esta emenda encerra a pendência de fornecedor de autenticação registrada anteriormente e consolida a decisão na lista principal. Cookies de sessão, estratégia de backup R2, ferramenta de monitoramento e executor de CI são recomendações em discussão, não decisões aprovadas por esta emenda.

**Referência:** [Firebase Authentication e cookies de sessão](https://firebase.google.com/docs/auth/admin/manage-cookies), consultada durante a discussão.

## Emenda aceita — sessões, backup de arquivos e operação

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita pelo usuário mediante “siga com isso”, em resposta às recomendações de autenticação, arquivos/backup, monitoramento e publicação.

### Autenticação e arquivos

**Atualização (ADR-010, 2026-12-06):** substituído por usuário e senha próprios, com sessão opaca em cookie `__session` verificada no backend. Ver [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).

Login por e-mail/senha com recuperação Firebase e sessão protegida por cookie, verificada no backend. Implementar saída clara, identificação do profissional e troca de conta em aparelhos compartilhados. Duração total, inatividade, revogação e comportamento de rascunhos permanecem para especificação. Cookie protegido não dispensa CSRF, verificação de autorização ou tratamento de conta desativada.

**Atualização (2026-12-04):** o usuário priorizou landing e login Google via Firebase. O parágrafo acima registra a escolha anterior; o fluxo inicial vigente e suas pendências estão na emenda “Landing primeiro e login Google” ao final desta ADR.

Entregar arquivos privados pelo FastAPI inicialmente, validando acesso em cada solicitação. Credenciais R2 ficam no servidor e não habilitam publicação pública dos objetos. Custos e desempenho da passagem pelo Cloud Run serão medidos.

**Atualização (ADR-011, 2026-12-06):** a entrega continua pelo FastAPI, agora com a identidade de execução do Cloud Run no Cloud Storage, sem credenciais R2. A frase seguinte, sobre credenciais R2 no servidor, e a subseção "Backup de arquivos" abaixo ficam superadas. Ver [ADR-011](ADR-011-firebase-storage-no-lugar-cloudflare.md).

### Backup de arquivos

**Atualização (ADR-011, 2026-12-06):** esta subseção descrevia o backup dos arquivos R2 (dois buckets, cópia diária e 14 pontos). Está **superada e pendente de redefinição** com versionamento, exclusão reversível e cópia entre buckets do Cloud Storage. Ver [ADR-011](ADR-011-firebase-storage-no-lugar-cloudflare.md).

- Bucket ativo e bucket de backup R2 separados, com permissões e credenciais próprias. A aplicação não recebe acesso ao bucket de backup por conveniência.
- Rotina diária incremental copia objetos novos/alterados e registra inventário suficiente para reconstruir cada um dos **14 pontos diários** retidos. Não confundir 14 pontos com expiração de todos os objetos em 14 dias.
- Preservar objetos referenciados por pontos retidos; definir descarte coordenado de inventários/objetos antes de habilitar limpeza. Planejar recuperação de troca/exclusão de fotos e reconciliação com o estado do banco restaurado.
- Cloud Scheduler aciona Cloud Run Job, com autenticação e permissões próprias. Não executar backup como tarefa em memória depois de responder a uma requisição da API.
- Só considerar um ponto completo após verificar objetos e inventário; registrar término e resultado. Monitorar falha e ausência de execução esperada. Ensaiar restauração conforme decisão vigente.
- Os buckets no mesmo provedor/conta não oferecem isolamento contra todos os incidentes de conta/provedor. Esse limite permanece explícito; cópia em outra conta/provedor pode ser avaliada conforme risco e orçamento.

### Monitoramento e custo

Cloud Logging/Monitoring, com notificações por e-mail ao mantenedor. Cobrir disponibilidade/latência, erros, recursos do banco e aplicação, conclusão/ausência de backup e custo projetado. Manter dados assistenciais e credenciais fora dos logs; prever volume, retenção e custos de alertas no orçamento. Alertas não comprovam corte automático de cobrança.

Franquias serão verificadas antes de configurar: Scheduler possui franquia por conta de faturamento; R2 e CI também podem compartilhar limites com outros projetos. A aceitação dos serviços não comprova custo zero nem autoriza exceder R$ 150/mês. Ainda não há infraestrutura ou monitoramento implementados.

### Publicação e histórico

GitHub Actions + Artifact Registry + Cloud Run e OIDC/Workload Identity Federation, com promoção manual da imagem validada, conforme emenda da ADR-002. Conceder acesso de deploy apenas ao repositório e contexto confiáveis; não executar deploy autenticado a partir de contribuição não confiável. Definir permissões e configuração antes de ativar o pipeline.

Esta emenda encerra as pendências de escolha de mecanismo de sessão, estratégia/retencão de backup R2, serviços de monitoramento e executor de CI deixadas pelas emendas anteriores. Configuração, segurança, testes, limiares e comprovação de custos continuam para implementação. White-label e isolamento futuro entre casas não foram decididos por esta aprovação.

**Referências:** [cookies Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies), [preços do Scheduler](https://cloud.google.com/scheduler/pricing), [Observability e franquias](https://cloud.google.com/products/observability/pricing) e [OIDC GitHub/Google](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-google-cloud-platform).

## Emenda aceita — Landing primeiro e login Google

**Data:** 2026-12-04 · America/Sao_Paulo.  
**Status:** Aceita como direcionamento do usuário: “incluiria a landing page priemiro, login do google”, indicando o wireframe v2.

- Priorizar **landing institucional responsiva e acesso da equipe** como primeira entrega vertical. A fundação local/técnica será construída para sustentar esse recorte, sem exigir implementar residentes e ficha completa antes da página pública.
- Usar o [wireframe v2](../../.docs/design-system/wireframes/wireframes-casa-belotti-v2.html) como referência de estrutura/identidade. A inspeção textual encontrou landing com apresentação, espaços, contato e acesso da equipe; o login existente é uma simulação de usuário/senha/perfil. Google é uma atualização explícita do usuário, não um recurso real já presente no HTML.
- Implementar **login Google via Firebase Authentication** como fluxo inicial. A necessidade de manter e-mail/senha como alternativa depende de confirmação da disponibilidade de contas Google individuais para os profissionais.

  **Atualização (ADR-010, 2026-12-06):** nem todo colaborador terá conta Google. O acesso da equipe será por usuário e senha próprios, com cadastro prévio pelo gestor, sem Firebase Authentication nem login Google. Os itens seguintes sobre vínculo ativo, perfil atribuído, troca de conta, retorno seguro e identidade interna independente do fornecedor continuam valendo. Ver [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).
- O gestor gerencia o cadastro e o vínculo interno de acesso. A autenticação de uma conta Google, inclusive uma nova identidade criada pelo Firebase, não concede acesso automático. O backend deve verificar vínculo ativo e perfil atribuído; o usuário não escolhe seu perfil na tela de login real.
- Preservar sessão protegida e identidade interna independente do UID Firebase. Em aparelhos compartilhados, prever escolha/troca explícita de conta e saída da sessão da aplicação; sair do aplicativo não deve ser confundido com remover a conta Google do dispositivo.
- Preservar retorno a destino interno autorizado após login, incluindo QR quando o fluxo de residentes existir. Validar o destino e não expor identificação assistencial antes da autorização.
- Configurar domínios e integração Google/Firebase e validar o fluxo em navegador/dispositivos acordados. Login simulado ou emulado e prova real do provedor são evidências diferentes.
- Materiais institucionais reais, contatos e mídia serão fornecidos/validados pela casa. Áreas reservadas e dados de demonstração do wireframe não comprovam conteúdo final nem devem ser publicados como fatos reais. Vídeo demonstrativo não autoriza contratar streaming ou ampliar o escopo de mídia.

A mudança de prioridade não altera infraestrutura, orçamento ou escopo funcional contratado. Especificação, implementação, teste e publicação ainda não foram executados nesta emenda.

**Referência técnica:** [login Google no Firebase](https://firebase.google.com/docs/auth/web/google-signin), consultada nesta discussão.
