# NeoNurHome — Arquitetura de referência

**Versão:** 1.1 · **Data:** 04/12/2026 · **Fuso:** America/Sao_Paulo.  
**Inspeção iniciada:** 2026-12-04T14:36:42-03:00 · **Repositório:** `J:\NeoNurHome`.  
**Branch/SHA:** indisponíveis; não há `.git` na raiz inspecionada.  
**Natureza:** arquitetura alvo com atualização da landing local `001`. Evidências locais estão na feature; não comprovam operação em nuvem.

## 1. Como usar este documento

Esta referência conecta produto, módulos, dados, infraestrutura e operação. Consulte-a antes de especificar uma feature ou introduzir uma dependência. Ela não substitui o plano funcional, o aceite comercial, as specs nem as ADRs.

Os termos abaixo distinguem o grau de compromisso:

- **Decidido:** escolha aceita pelo usuário e registrada nas ADRs ou no backlog.
- **Recomendado:** detalhamento arquitetural proposto nesta referência; confirmar no plano da feature antes de torná-lo contrato de implementação.
- **Pendente:** definição ou comprovação necessária, sem escolha presumida.
- **Futuro:** possibilidade de evolução, fora da implementação inicial.

Nas decisões técnicas, considerar as ADRs com suas emendas vigentes; um trecho histórico superado não reabre uma escolha aceita. Protótipos, pesquisas e minutas não ampliam automaticamente o escopo. Uma alteração fundamental deve ser registrada por emenda ou nova ADR, preservando o histórico.

### Fontes principais

| Referência | Papel |
|---|---|
| [AGENTS.md](../../AGENTS.md) | Orientação aos contribuidores e uso das ferramentas |
| [Plano do produto](../brainstorm/plano-produto.md) | Visão funcional, jornadas e perguntas ainda em entrevista |
| [Proposta original](../brainstorm/proposta-mvp-alexandre-2026-12-03.md) | Compromissos originais; preservar alterações posteriores explícitas |
| [Termo v1.1](../brainstorm/termo-escopo-aceite-belotti-2026-12-03.md) e [contrato HTML v2.1](../onboarding/Contrato_Casa_Belotti_Fase_1.html) | Minutas para revisão; sem evidência de aceite das partes nesta inspeção |
| [Backlog](../../.planning/backlog.md) | Prioridade atual: landing institucional, depois acesso da equipe por usuário e senha (feature 004) |
| [Roadmap de 04/12](../brainstorm/roadmap-2026-12-04.md) | Diagnóstico histórico e sequência proposta; revalidar estado e caminhos |
| [Design system responsivo](../design-system/design-system-belotti-responsivo.html) | Tokens, identidade, componentes e comportamento responsivo |
| [Wireframe v2](../design-system/wireframes/wireframes-casa-belotti-v2.html) | Estrutura visual dos fluxos; funcionamento demonstrativo |
| [Brainstorm](../brainstorm/) e [pesquisas](../research/) | Origem das ideias e possibilidades; não equivalem a funcionalidades contratadas |

### Decisões arquiteturais que sustentam a referência

| ADR | Assunto vigente |
|---|---|
| [ADR-001](../../.sdd/adr/ADR-001-aplicacao-unificada-no-cloud-run.md) | Aplicação unificada, infraestrutura, persistência, identidade, arquivos e operação |
| [ADR-002](../../.sdd/adr/ADR-002-testes-locais-implantacao-verificavel.md) | Testes locais, preview temporário e promoção do mesmo artefato |
| [ADR-003](../../.sdd/adr/ADR-003-preparacao-minima-white-label.md) | Preparação mínima para white-label |
| [ADR-004](../../.sdd/adr/ADR-004-portabilidade-dependencias-fornecedores.md) | Portabilidade e dependências de fornecedores aceitas |
| [ADR-005](../../.sdd/adr/ADR-005-integracoes-desacopladas-por-contratos-filas.md) | Integrações de negócio futuras por contratos e adaptadores |
| [ADR-006](../../.sdd/adr/ADR-006-modulos-eventos-independentes-transporte.md) | Monólito modular, eventos e evolução para transporte durável |

## 2. Estado observado e limites da análise

O inventário inicial das 14:36 encontrou **269 arquivos**; naquela inspeção não havia código/manifests do aplicativo. Esse retrato histórico é preservado na tabela abaixo. Após o planejamento e a execução de `001-landing-institucional`, existem frontend, FastAPI, locks, contratos/testes, Dockerfile e workflow CI. Consulte a atualização seguinte para o estado atual.

### Atualização da entrega local — feature 001

React/TypeScript/Vite em `frontend/`, FastAPI em `backend/app/`, configuração institucional em `content/`. `GET /api/public/site` expõe uma projeção sem aprovação interna; estágio é resolvido no servidor e conteúdo é um snapshot do startup. `/` recebe metadados escapados; apenas assets/fontes/mídia públicos são montados. Produção incompleta recusa o startup. Não há banco, SDK Firebase/R2, dados clínicos ou login nesta feature.

O Dockerfile compila com Node e serve HTML/API/assets em runtime Python, com UID 10001 e `PORT` configurável. Imagens base e dependências têm locks/digests. A imagem e testes locais não representam implantação Cloud Run. O workflow valida sem deploy/credenciais; não há Git/remoto inicializado nem prova de CI remoto.

Vitest/Testing Library, pytest, Biome/Ruff e Playwright estão configurados. A suíte Chromium cobre 390/768/1440 px, zoom de texto, teclado, navegação, contato interceptado, falha de vídeo e mídia sintética. Materiais institucionais reais, publicação e aceite continuam pendentes. [Plano](../../.sdd/specs/001-landing-institucional/plan.md), [evidências](../../.sdd/specs/001-landing-institucional/evidence.md) e [execução local](../../README.md).

Atualização local de conteúdo em 06/12/2026: textos da Belotti e fotos recebidas foram integrados, mantendo a prévia identificada. A foto coletiva foi dispensada pelo cliente; apresentação textual da equipe permanece e `teamImage` continua aceito como campo legado, sem obrigatoriedade. A foto de Daiane e a aprovação institucional seguem pendentes; a atualização não altera a arquitetura nem publica recursos remotos.

| Área | Inspeção realizada | Interpretação |
|---|---|---|
| Produto e escopo | Pedido inicial, plano, proposta, termo, ideias, análise de propostas e roadmap; propostas de terceiros examinadas quanto a escopo e tecnologia | Documentação funcional e histórica, com divergências explicitadas adiante |
| Arquitetura | Seis ADRs e suas emendas | Decisões aprovadas, ainda sem implementação comprovada |
| Interface | Estrutura, texto, tokens e lógica demonstrativa dos HTMLs de design system e wireframes original/v2 | Referências de experiência; sem backend real |
| Materiais assistenciais | Adicional em Markdown e inspeção visual da ficha fotografada | Referência de campos; não estabelece protocolo clínico |
| Pesquisa | Dois relatórios HTML de benchmarking, incluindo propostas de evolução | Inspiração, sem nova verificação dos sistemas comerciais citados |
| Onboarding e marca | Contrato HTML, texto dos dois PDFs e inventário dos arquivos de logo | Materiais de preparação; não prova de aceite ou entrega |
| Planejamento e agentes | Backlog, scripts, templates, instruções e inventário dos espelhos de skills/configurações | Ferramentas de desenvolvimento, não componentes do aplicativo |

Os arquivos binários e dados incorporados aos HTMLs foram tratados como assets, sem reproduzir seu conteúdo codificado. Os espelhos de skills foram inventariados, sem auditoria linha a linha de todas as regras de terceiros. Configurações locais de ferramentas foram identificadas sem divulgar segredos. Não houve consulta a contas de nuvem, provisionamento, testes do aplicativo ou validação em navegador dos protótipos nesta análise.

A ausência de infraestrutura versionada não prova inexistência de recursos externos. A arquitetura das próximas seções é **alvo**, não descrição de um sistema já implantado.

## 3. Objetivo do produto e recorte inicial

O NeoNurHome começa pela Casa Belotti: equipe registra cuidados dos residentes ao longo do plantão, com autoria, histórico e correções preservadas; gestores acompanham os registros e exportam um PDF individual. A interface deve ser rápida em celular, tablet e computador.

O escopo funcional vigente contempla landing de uma página, acesso individual, três perfis, residentes com foto, entrada por QR, ficha por residente/plantão, sinais vitais, resumo de medicação, checagem individual simples de medicamentos, uso de fraldas, totalizações, histórico, painel simples, PDF e recuperação dos dados/fotos. Os detalhes assistenciais seguem sujeitos à especificação e validação da casa.

O grupo inicial informado é de quatro cuidadores, dois enfermeiros e dois gestores. O desenvolvedor opera a infraestrutura; a equipe da casa opera o produto. A resposta anterior “20 pessoas” não distingue residentes, usuários e simultaneidade e não é adotada como capacidade contratada.

Não implementar inicialmente estoque completo, financeiro, fiscal, ERP, portal de familiares, agenda, ocupação de leitos, aplicativo nativo, operação offline, agentes de IA ou plataforma comercial multi-instituição. Esses temas aparecem em ideias e pesquisas, mas não decorrem automaticamente do MVP. A checagem de medicamentos não inclui prescrição ou cálculo/recomendação de dose.

## 4. Princípios e restrições

1. **Monólito modular:** uma aplicação e um PostgreSQL inicialmente; responsabilidades explícitas dentro do processo.
2. **Regra de negócio no backend:** autenticação, autorização, autoria, contexto institucional e integridade não dependem apenas do frontend.
3. **Estado durável externo:** banco e arquivos sobrevivem a reinício, substituição e multiplicação dos contêineres.
4. **Identidade do domínio:** usuário, instituição, residente, arquivo e operação têm IDs próprios; nomes, e-mails e IDs de fornecedores não são chaves de autoria.
5. **Consistência antes de assincronia:** registros obrigatórios e suas correções são transacionais; eventos em memória não garantem recuperação.
6. **Preparação proporcional:** configurar marca e instituição desde o início; generalizar apenas quando houver necessidade concreta.
7. **Economia verificável:** perseguir custo recorrente próximo de zero, com teto inicial de R$ 150/mês, sem presumir franquias disponíveis ou créditos permanentes.
8. **Evidência explícita:** separar teste local, simulação, prova real do provedor, preview, produção e restauração.

## 5. Visão de contexto e implantação

**Atualização (ADR-010, 2026-12-06):** a autenticação da equipe é própria (usuário e senha no FastAPI e PostgreSQL); o Firebase Authentication e o nó "Login Google" do diagrama abaixo deixam de valer. O Firebase Hosting segue só como encaminhador do domínio (ADR-009).

**Atualização (ADR-011, 2026-12-06):** fotos e arquivos passam do Cloudflare R2 para o **Firebase Storage (Cloud Storage)**, bucket privado acessado só pelo backend com a identidade do Cloud Run, bucket de teste separado e backup a redefinir. Onde este documento diz R2, leia Cloud Storage; os diagramas e as seções de arquivos e backup abaixo ficam como histórico até a redefinição. Ver [ADR-011](../../.sdd/adr/ADR-011-firebase-storage-no-lugar-cloudflare.md).

**Decidido:** React/TypeScript com Vite; FastAPI/Python; frontend compilado e API na mesma imagem Cloud Run; PostgreSQL gerenciado no Cloud SQL; Firebase Authentication (superado pela ADR-010); R2 privado. Aplicação e banco em São Paulo (`southamerica-east1`), no mesmo projeto Google Cloud/Firebase. Não adotar SQL Connect inicialmente.

```mermaid
flowchart TB
    V[Visitante] -->|HTTPS: página pública| APP
    P[Profissional: conta individual] -->|HTTPS: interface e API| APP
    P -->|Login Google| AUTH[Firebase Authentication]
    subgraph G[Projeto Google Cloud e Firebase]
        APP[Cloud Run: React compilado e FastAPI]
        DB[(Cloud SQL PostgreSQL)]
        OBS[Cloud Logging e Monitoring]
        SCH[Cloud Scheduler]
        JOB[Cloud Run Job de backup]
        APP -->|Conexão protegida| DB
        APP -->|Verificação de identidade| AUTH
        APP --> OBS
        SCH -->|Invocação autenticada| JOB
        JOB --> OBS
    end
    APP -->|Arquivos privados via API| R2[R2: bucket ativo]
    JOB -->|Leitura| R2
    JOB -->|Inventários e cópias| BAK[R2: bucket de backup]
```

O frontend é compilado durante o build; não exige servidor Node em produção. O contêiner executa a aplicação HTTP e serve os assets públicos. O processo de backup tem execução separada como Job. Um único código/artefato pode conter entradas diferentes para serviço e rotina, se isso simplificar o plano; não executar ambos como processos permanentes por conveniência.

### Capacidade e disponibilidade

- **Produção:** mínimo de uma instância pronta no Cloud Run, preservando a decisão de evitar escala a zero após inatividade.
- **Banco:** CPU compartilhada inicialmente, tipo exato ainda não escolhido; expansão vertical para mais recursos quando justificada.
- **Preview:** serviço separado com mínimo zero, sem alterar a política produtiva.
- **Escala:** limites de instâncias, concorrência, processos e pool de conexões precisam ser dimensionados em conjunto.

Instância mínima reduz a espera associada à escala a zero, mas pode reiniciar e não assegura latência constante ou alta disponibilidade. A documentação atual descreve o mínimo como alvo de melhor esforço. [Cloud Run: instâncias mínimas](https://docs.cloud.google.com/run/docs/configuring/min-instances).

CPU compartilhada e instâncias SQL de uma zona estão excluídas do serviço coberto pelo SLA consultado. Isso não mede a frequência de falhas. Aumentar CPU não equivale a contratar HA; nenhuma garantia percentual de disponibilidade é assumida para este produto. [SLA do Cloud SQL](https://cloud.google.com/sql/sla).

## 6. Organização lógica do monólito

**Decidido:** dependências voltadas às regras do produto; módulos expõem contratos para suas operações de escrita. Não há banco ou microsserviço por módulo. Leituras de histórico/relatórios podem combinar dados por um caminho de leitura definido.

**Recomendado:** começar com as fronteiras abaixo e ajustá-las no planejamento. Os nomes não são pacotes já existentes nem obrigação de criar todas as pastas na primeira entrega.

| Área | Responsabilidade | Limite |
|---|---|---|
| Instituição e apresentação | Marca, contatos, conteúdo público e contexto institucional | Sem CMS, editor de temas ou onboarding comercial |
| Identidade e acesso | Usuário interno, identidade externa, vínculo, perfil, sessão e autorização | Firebase comprova identidade; a aplicação decide acesso |
| Residentes | Cadastro mínimo, identificação, foto e destino QR | QR não é credencial de acesso |
| Cuidados e plantões | Fichas, contribuições, medições, intercorrências e correções | Sem regras clínicas inferidas do formulário |
| Medicação | Cadastro autorizado das orientações e checagem individual | Resumo da ficha é conceito distinto; sincronização depende de decisão |
| Consumo | Uma unidade por fralda usada, correções e somas por data/período | Sem estoque, compra ou cobrança |
| Histórico e relatórios | Consultas, acompanhamento e PDF individual | Não se torna nova autoridade de escrita dos cuidados |
| Arquivos | Metadados, integridade e acesso privado aos objetos | SDK e endpoint R2 ficam no adaptador |
| Operação técnica | Configuração, migrações, logs, backup e entrega | Não contém regras assistenciais |

```mermaid
flowchart LR
    UI[React: telas e componentes] --> HTTP[FastAPI: transporte HTTP]
    HTTP --> UC[Casos de uso e autorização]
    UC --> DOM[Domínio: regras e contratos]
    INF[Adaptadores: PostgreSQL, Firebase, R2] --> DOM
    ROOT[Composição da aplicação] --> HTTP
    ROOT --> INF
```

As setas representam dependências de código. Em execução, os casos de uso utilizam implementações injetadas dos contratos. O domínio não importa FastAPI, SDK Firebase, cliente R2 ou SDK de fila. Evitar criar uma interface por função ou replicar integralmente APIs de fornecedores; abstrair as operações realmente usadas.

Uma estrutura possível, **a confirmar no primeiro plano**, é:

```text
backend/app/
  main.py               # composição e entrada HTTP
  modules/              # áreas funcionais criadas conforme as entregas
  infrastructure/       # integrações e configuração técnica
frontend/src/
  features/             # landing, acesso e jornadas seguintes
  components/           # componentes compartilhados da interface
  styles/               # tokens e estilos
tests/                  # organização definida com os frameworks escolhidos
migrations/             # mudanças versionadas do banco
```

Na landing, npm/package-lock e uv/requirements locks gerenciam dependências; Biome/Ruff, Vitest/pytest/Playwright verificam qualidade. ORM/driver, migrações e bibliotecas de PDF/QR continuam pendentes para as features pertinentes; não são aprovados implicitamente por esta referência.

## 7. Interface, design system e mídia pública

O [design system](../design-system/design-system-belotti-responsivo.html) orienta tokens, componentes e acessibilidade: marfim/marrom/bronze; Fraunces nos títulos editoriais e Inter nos controles/textos; alvos de toque de referência de 48 px; estados de erro, vazio, carregamento, foco e confirmação. Preservar rótulos, teclado e movimento reduzido. O catálogo não comprova acessibilidade do aplicativo final.

O [wireframe v2](../design-system/wireframes/wireframes-casa-belotti-v2.html) orienta a organização das telas. Ele usa dados e login simulados, inclusive escolha de perfil. A implementação real deve substituir o acesso demonstrativo por Google e não permitir ao usuário atribuir seu próprio perfil. A presença de uma tela de materiais no protótipo não autoriza implementar estoque ou catálogo genérico agora.

**Landing primeiro:** apresentação, espaços, contato e acesso da equipe, com conteúdo confirmado. O [checklist de mídias](../onboarding/checklist-midias-casa-belotti.pdf) orienta a coleta de fotos e clipes para uma visita virtual curta; os arquivos reais ainda precisam de validação, otimização e definição de entrega. Não há contratação de streaming por esta referência.

**Recomendado:** separar assets institucionais autorizados para publicação de fotos/documentos assistenciais privados. Não tornar o bucket assistencial público para servir o hero da landing. Assets públicos pequenos podem acompanhar o build; a estratégia para vídeo deve considerar tamanho da imagem, rede, carregamento e orçamento. Não copiar indiscriminadamente os megabytes de dados base64 dos protótipos para o código de produção.

## 8. Identidade, sessão e autorização

**Atualização (ADR-010, 2026-12-06):** o acesso da equipe passa a ser por **usuário e senha próprios, com cadastro prévio pelo gestor**, no FastAPI e no PostgreSQL. Não há Firebase Authentication nem login Google; o fluxo, o diagrama e as recomendações abaixo sobre Google/Firebase ficam como histórico. Vigente: senha com scrypt, sessão opaca (token só em hash no banco) em cookie `__session` (`HttpOnly`, `SameSite=Lax`, `Secure`), expiração por 30 min de inatividade e 12 h no total, CSRF por `Origin` em lista, bloqueio de 5 falhas por 15 min, resposta única de falha, registro de acessos só de anexar e identidade interna por UUID próprio. Primeiro gestor criado pelo desenvolvedor por comando local. Detalhes em [ADR-010](../../.sdd/adr/ADR-010-autenticao-prpria-por-usurio-senha.md) e na [spec 004](../../.sdd/specs/004-acesso-equipe/spec.md).

**Decidido (histórico, superado pela ADR-010):** login Google por Firebase Authentication como fluxo inicial; sessão em cookie protegido; usuários individuais; acesso interno concedido/desativado pelo gestor autorizado. Confirmar se toda a equipe terá conta Google e se e-mail/senha precisará continuar como alternativa.

**Recomendação de implementação:** trocar a prova de identidade do Firebase por cookie de sessão validado no backend, seguindo o SDK Admin, sem implementar um autenticador próprio. Proteger a criação da sessão contra CSRF e conferir autenticação recente quando pertinente. Definir `HttpOnly`, `Secure`, política `SameSite`, expiração, revogação e inatividade no plano de acesso. O exemplo de duração da documentação não define a duração do produto. [Cookies de sessão Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies).

```mermaid
sequenceDiagram
    actor P as Profissional
    participant UI as Interface
    participant F as Google e Firebase
    participant API as FastAPI
    participant DB as PostgreSQL
    P->>UI: Entrar com Google
    UI->>F: Autenticar conta individual
    F-->>UI: Prova de identidade
    UI->>API: Solicitar sessão protegida contra CSRF
    API->>F: Validar identidade
    API->>DB: Consultar usuário e vínculo ativo
    alt Acesso permitido
        API-->>UI: Cookie protegido
        UI->>API: Abrir destino interno
        API->>DB: Autorizar recurso e instituição
        API-->>UI: Dados autorizados
    else Sem vínculo autorizado
        API-->>UI: Acesso não liberado
    end
```

Cada requisição protegida deve combinar identidade válida com usuário/vínculo ativo e permissão para a operação e instituição. Claims antigas ou uma conta Google recém-criada não substituem o vínculo local. Definir a política de revogação e impedir que caches prolonguem acesso após desativação.

O modelo deve separar usuário interno, vínculo institucional e identidade externa `(provedor, identificador externo)`. A estratégia de vinculação inicial, confirmação de e-mail e bootstrap do primeiro gestor permanece pendente; não vincular autoria histórica apenas por coincidência de e-mail.

Em dispositivos compartilhados, exibir quem está conectado e oferecer saída/troca explícitas. Sair do aplicativo não remove a conta Google do aparelho. Definir tratamento de rascunhos e limpar estado privado ao trocar usuário. Páginas, fotos e PDFs assistenciais não devem entrar em cache público; proteção de sessão não é autorização de exportação.

### Matriz de acesso conhecida

| Ação | Definição |
|---|---|
| Criar/desativar acesso interno e atribuir perfil | Gestor autorizado da casa |
| Autenticar a própria identidade | Profissional com conta individual |
| Consultar, cadastrar residente, registrar, corrigir, exportar e administrar medicação | Matriz completa ainda a aprovar para gestor, enfermeiro e cuidador |
| Operação técnica excepcional | Procedimento, escopo e rastreabilidade a definir; não é acesso clínico irrestrito implícito |

## 9. Dados e integridade

**Decidido:** PostgreSQL é a fonte relacional de negócio; fotos/arquivos ficam no Cloud Storage (ADR-011; antes R2), com metadados e vínculos no banco. O navegador não acessa SQL diretamente. Schema e migrações são versionados; não há event sourcing inicial.

**Modelo conceitual recomendado**, sem DDL ou cardinalidades finais:

| Conceito | Informação/responsabilidade essencial |
|---|---|
| Instituição | Identificador estável, marca e configuração |
| Usuário e identidade externa | Autoria interna preservada independentemente do Firebase ou e-mail |
| Vínculo institucional | Usuário, instituição, perfil e estado de acesso |
| Residente | Identificação mínima, instituição e referência à foto |
| Ficha de plantão | Residente, instituição, período e data de referência conforme regra aprovada |
| Lançamento e correção | Ocorrência, gravação, autor e histórico de versões/relação com o original |
| Uso de fralda | Uma unidade, residente, instante da troca, autor e estado válido/corrigido |
| Orientação e checagem de medicamento | Dados fornecidos pela instituição e marcações individuais rastreáveis |
| Arquivo | ID próprio, chave do objeto, instituição, tipo/tamanho e integridade |

**Recomendado:** usar integridade referencial e restrições coerentes com o contexto institucional, evitando ligações cruzadas entre casas. Definir unicidade da ficha conforme a regra de plantão, índices pelas consultas reais e transações para efeitos obrigatórios. Não usar JSON genérico para esconder toda a ficha antes de avaliar campos, evolução e consultas no plano de dados.

### Tempo, concorrência e correção

- Separar instante da ocorrência, instante de gravação e data de referência da ficha. Recomenda-se persistir instantes com fuso/UTC e calcular datas de negócio no fuso da instituição.
- Os plantões conhecidos são 07h–19h e 19h–07h. A data identificadora do noturno ainda precisa de reconciliação entre fontes; uma virada de meia-noite não cria automaticamente outra ficha.
- Fraldas pertencem à data real da troca: 02h de 1º de janeiro conta em janeiro, mesmo no plantão iniciado em dezembro.
- Ficha e visão de consumo consultam os mesmos usos válidos. Totais derivados não são novos lançamentos e não podem duplicar uma unidade por reentrega de evento.
- Correções preservam o conteúdo anterior e o responsável; não sobrescrever silenciosamente. Permissões, justificativa, anulação e apresentação no PDF ainda precisam de regra final.
- Recomenda-se controle explícito de concorrência e idempotência nas ações sujeitas a toque repetido/reenvio. O formato de chave e a política de conflito serão definidos na spec; um retry HTTP não é autorização para duplicar um cuidado.
- Autoria obrigatória e trilha de correção integram a transação correspondente, sem depender exclusivamente de logging ou de evento em memória.

A checagem individual de medicamento e o resumo por período são conceitos diferentes. A minuta propõe ausência de sincronização automática; isso deve ser conciliado antes do desenvolvimento. Preservar o significado histórico quando orientações mudarem é requisito a detalhar, sem inferir validação clínica ou cálculo de dose.

## 10. Fluxos de referência

### 10.1 Entrada por QR e abertura do residente

O QR aponta para um destino interno opaco, sem nome, informação clínica ou credencial. A API resolve o residente somente após autenticação e autorização. Se necessário, guardar o destino interno validado e retomá-lo após login, impedindo redirecionamento externo. Mostrar nome/foto apenas a usuário autorizado. Código inválido, sem acesso ou residente indisponível deve permitir recuperação pela lista/busca, sem revelar dados.

### 10.2 Gravação de cuidado ou consumo

1. A interface identifica residente, plantão e usuário, coleta os dados e mostra o estado do salvamento.
2. O caso de uso valida sessão, vínculo, permissão, contexto institucional e conteúdo aprovado.
3. A transação grava o fato e a autoria/trilha obrigatória; trata repetição e conflito conforme contrato.
4. Só confirmar a gravação após sucesso durável. Depois, atualizar histórico/totalizações a partir da fonte de dados válida.
5. Se a resposta se perder, distinguir resultado desconhecido de falha comprovada e reconciliar/repetir com idempotência.

Registro posterior à contingência em papel precisa distinguir quem realizou/informou e quem digitou, conforme regra ainda a definir. O MVP depende de internet; não prometer sincronização offline ou preservação de rascunhos após fechar o navegador.

### 10.3 Consulta e PDF

Autorizar instituição, residente, período e exportação no backend. O PDF usa a mesma semântica de datas/correções do histórico e a marca institucional configurada. O modelo final ainda será validado. Se precisar persistir o documento, tratá-lo como arquivo privado; não criar cache público ou job assíncrono por antecipação. A escolha de biblioteca e estratégia depende de tamanho e tempo medidos.

## 11. Arquivos privados e consistência entre banco e objetos

**Decidido (superado pela ADR-011: agora Cloud Storage/Firebase Storage privado):** bucket R2 Standard privado exclusivo do aplicativo; FastAPI autoriza cada solicitação e entrega os arquivos inicialmente. Buckets de teste e backup têm permissões próprias. Nenhuma URL pública permanente identifica foto assistencial.

**Recomendado:** tratar upload como operação com estados e compensação, pois SQL e R2 não compartilham uma transação atômica:

1. Autorizar a operação e validar tamanho, tipo efetivo e vínculo do arquivo.
2. Gerar chave opaca e preferencialmente imutável; guardar integridade, sem nome de residente na chave.
3. Confirmar upload e vínculo no banco segundo protocolo definido; não apresentar como disponível um arquivo incompleto.
4. Se houver falha entre etapas, registrar/reconciliar pendências e limpar órfãos por rotina controlada.
5. Ao trocar uma foto, preservar o necessário aos backups retidos antes de apagar o objeto anterior.

A compatibilidade S3 deve ficar concentrada no adaptador e testada nas operações utilizadas. Localização do R2 é uma pendência anterior ao envio de dados reais: location hints são de melhor esforço e não comprovam armazenamento no Brasil. Endpoint e jurisdição precisam ser compatíveis com o bucket escolhido. [Localização dos dados R2](https://developers.cloudflare.com/r2/reference/data-location/).

O filesystem do Cloud Run é temporário e consome recursos da instância; não recebe banco, fotos, backups ou sessões duráveis como armazenamento principal. Arquivos temporários exigem limite de tamanho e limpeza. [Contrato do contêiner](https://docs.cloud.google.com/run/docs/container-contract).

## 12. Eventos, durabilidade e integrações futuras

**Decidido:** eventos próprios, tipados, versionados e serializáveis; núcleo sem SDK de broker/ERP. Não construir broker, workers ou outbox apenas para uma expansão hipotética.

Um envelope pode conter ID estável, tipo/versão, instituição, entidade, instante e correlação. Autor interno quando necessário; payload mínimo. Nomes como `CuidadoRegistrado` ou `FraldaUtilizada` são exemplos, não contratos já aprovados. Objetos ORM, sessões SQL, endpoints e metadados específicos de transporte ficam fora do domínio.

| Efeito | Tratamento |
|---|---|
| Obrigatório para validar a operação | Coordenação por caso de uso na transação local |
| Reação local que pode ser perdida conforme contrato | Dispatcher local, com tratamento de falha definido |
| Processamento posterior que precisa sobreviver a reinício | Alteração e intenção durável na mesma transação; outbox ou equivalente no primeiro caso concreto |
| Capacidade externa de ERP/fiscal/financeiro, futuramente | Contrato do domínio, adaptador e entrega durável quando pertinente |

```mermaid
flowchart LR
    UC[Caso de uso] --> TX[Transação e estado relacional]
    UC --> EV[Evento do domínio]
    EV --> LOCAL[Despacho local quando adequado]
    TX -.->|Somente com requisito durável| OUT[Outbox transacional]
    OUT -.-> PUB[Publicador por contrato]
    PUB -.-> QUEUE[Transporte futuro]
    QUEUE -.-> HANDLER[Consumidor e adaptador]
```

A outbox poderá começar no próprio PostgreSQL, sem broker externo. A evolução para SQS/Kafka preservará contratos e lógica quando compatíveis, mas exigirá projeto de confirmação, reentrega, deduplicação persistente, ordem por entidade, falhas, replay e corte. Não são transportes semanticamente intercambiáveis nem garantia de execução exatamente uma vez.

Para integrações futuras, timeout pode ocorrer depois de o fornecedor executar o efeito: consultar/reconciliar antes de repetir. Manter autoridade local dos cadastros/estoque quando esses módulos forem aprovados; definir por capacidade o que depende de confirmação externa. Nada disso adiciona ERP, estoque ou financeiro à entrega atual.

## 13. Ambientes, build e publicação

**Decidido:** desenvolvimento local como caminho principal; preview temporário no mesmo projeto; GitHub Actions, Artifact Registry e Cloud Run; OIDC/Workload Identity Federation; promoção manual da mesma imagem por digest.

| Ambiente | Dados e identidades | Limite |
|---|---|---|
| Local | PostgreSQL da mesma versão principal escolhida, dados fictícios, arquivos locais/implementação de teste | Não comprova Google IAM, Firebase/R2 real ou recuperação gerenciada |
| Preview | Cloud Run separado, base SQL de teste e credencial restrita, bucket R2 de teste, dados fictícios | SQL pode compartilhar instância; desempenho e administração não ficam totalmente isolados |
| Produção | Dados reais autorizados, identidades e configuração produtivas, mínimo uma instância | Jornada com escrita real não serve como homologação |

A separação de usuários/fluxos de teste no Firebase e os domínios de autenticação ainda precisam ser definidos. Reutilizar o projeto não autoriza usar contas de funcionários como massa de teste. A restrição de acesso ao preview deve ser compatível com o teste de login em navegador.

### Fluxo de entrega

1. Rodar verificações proporcionais à mudança, construir e executar o contêiner final localmente.
2. Identificar imagem por commit e digest; validar o mesmo artefato no preview com recursos de teste.
3. Preparar migrações compatíveis, backup pertinente e retorno.
4. Criar revisão produtiva inicialmente sem tráfego principal; fazer verificação restrita sem escrita assistencial.
5. Promover manualmente o digest validado, conferir versão, erros, latência e fluxos autorizados.
6. Se necessário, retornar tráfego para revisão compatível anterior; retorno da imagem não desfaz schema ou dados.

**Recomendado:** configuração pública dependente do ambiente deve ser fornecida de forma controlada em runtime quando necessária para promover a mesma imagem. Não reconstruir o frontend para trocar preview por produção nem embutir segredos no bundle. O plano deve definir configuração Firebase pública, origem, destinos e cache por ambiente.

Migrações são coordenadas, não executadas automaticamente por cada instância ao iniciar. Preferir adicionar antes de remover e manter compatibilidade durante a promoção. Uma URL de revisão apontando para recursos produtivos não é staging isolado. Não realizar carga pesada ou ensaios destrutivos na instância compartilhada sem avaliar impacto.

## 14. Backup, recuperação e portabilidade

| Objeto | Política aceita | Evidência necessária |
|---|---|---|
| PostgreSQL | Backup automático diário, retenção inicial de 14 dias | Configuração, conclusão e restauração |
| Recuperação pontual SQL | Janela inicial de sete dias, conforme suporte/configuração | Habilitação efetiva, janela disponível e teste |
| Arquivos R2 | Backup diário incremental, 14 pontos de recuperação, bucket separado | Inventário completo, integridade e recuperação dos vínculos |
| Ensaio | Antes da entrega e após mudanças relevantes de persistência/backup | Dados e fotos conferidos em destino isolado; tempos observados |
| Saída de fornecedor | Aplicação em contêiner, exportação/restauração PostgreSQL fora do Cloud SQL e objetos com manifestos | Ensaio de portabilidade; não apenas existência de ferramenta de exportação |

Scheduler aciona Job autenticado de backup R2. O Job só conclui um ponto após verificar objetos e inventário. A aplicação não precisa de permissão sobre o bucket de backup. Alertar falha e ausência de execução, não apenas saída com erro.

Não expirar indiscriminadamente arquivos ativos após 14 dias; preservar objetos referenciados por qualquer ponto retido. A recuperação do banco e a dos arquivos precisam reconciliar o mesmo estado lógico. Chaves imutáveis e inventários ajudam a evitar que a restauração do SQL aponte para uma foto já perdida.

Buckets separados na mesma conta/provedor não protegem contra todos os incidentes da conta. RPO e RTO ainda não foram definidos. Backup diário, retenção e janela de PITR são conceitos diferentes; sete dias de janela não significam sete dias de perda aceitável.

O PITR documentado cria uma nova instância SQL, portanto seu ensaio exige destino e custo previstos; uma base de teste na instância original não substitui esse procedimento. [Recuperação pontual no Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/pitr).

O procedimento de saída deve preservar IDs internos, autoria, permissões, arquivos e integridade; autenticação exige mapeamento de identidades e revisão de sessões. Não prometer migração de senhas ou troca de fornecedor sem trabalho. Frequência de dumps portáveis, destino e retenção ainda serão definidos.

## 15. Segurança, configuração e observabilidade

**Decidido:** HTTPS, arquivos restritos, autorização no backend, credenciais no servidor e Cloud Logging/Monitoring com alertas ao mantenedor técnico. Produção, migração, preview e backup devem receber somente as permissões necessárias às suas funções.

**Recomendado:** definir armazenamento gerenciado de segredos, rotação e inventário de configuração no plano operacional; não escolher automaticamente um novo serviço por este documento. Separar configuração pública institucional de credenciais técnicas. Não versionar dados de residentes, dumps, tokens, chaves ou imagens assistenciais como fixtures.

| Sinal | Finalidade |
|---|---|
| Erros, latência e disponibilidade HTTP | Identificar impacto nas jornadas de consulta e registro |
| CPU/memória, conexões e consultas SQL | Dimensionar capacidade e antecipar saturação |
| Backup concluído, falho ou ausente | Detectar perda de recuperabilidade |
| Volume de logs, armazenamento e custo | Controlar consumo e projeção mensal |
| Versão/digest e correlação técnica | Relacionar incidentes ao artefato sem expor conteúdo assistencial |

Não registrar conteúdo de fichas, medicamentos individuais, fotos, tokens ou URLs que concedam acesso. Auditoria de negócio precisa ser persistida sob contrato próprio; logs técnicos não substituem histórico de correções. Limiares, retenção de logs, destinatário, escalação e prova de alerta permanecem pendentes.

Antes de dados reais, alinhar responsabilidades de tratamento, localização/transferência dos dados, retenção assistencial, pedidos de acesso/exclusão e resposta a incidentes com a instituição. Esta arquitetura não estabelece conformidade legal, prazo de guarda ou aceite de fiscalização por inferência de uma minuta.

## 16. Custo e caminho de crescimento

O teto inicial é **R$ 150/mês**, perseguindo custo recorrente próximo de zero. Não há cotação completa ou comprovação de enquadramento. Cloud Run com mínimo uma instância e Cloud SQL permanente geram compromissos recorrentes; a meta de gratuidade não os remove.

Dimensionar o total: aplicação, SQL, disco, backups/PITR, R2 ativo/backup/teste, operações, rede, registry, builds, Scheduler/Jobs, logs/alertas e validações temporárias. Registrar também domínio, tributos e conversão cambial quando aplicáveis, esclarecendo seu tratamento no orçamento. Franquias podem ser compartilhadas; trials não são economia permanente. Alertas de orçamento não são bloqueio automático de cobrança.

Se a composição não couber, apresentar o conflito e alternativas com impacto antes de contratar ou alterar escolhas aceitas. São Paulo só deve ser reconsiderada se houver economia substancial demonstrada e decisão explícita. Não reduzir recuperação ou voltar a escala a zero silenciosamente.

**Recomendado:** dimensionar conexões pela soma de instâncias, processos e limite de pool, reservando capacidade para administração, migração e preview. Considerar sobreposição de revisões durante deploy. Limitar expansão da API para não derrubar um SQL pequeno; revisar consultas/índices antes de ampliar máquina.

| Gatilho observado | Evolução possível, mediante avaliação |
|---|---|
| Saturação SQL, consultas lentas ou maior carga | Otimização e redimensionamento, incluindo CPU dedicada; prever interrupção |
| Mais tráfego público/mídia | Separar distribuição do frontend/CDN, revendo sessões, cache e publicação |
| Efeito posterior que não pode ser perdido | Outbox e executor durável antes de escolher broker |
| Múltiplos consumidores/volume/isolamento de execução | Transporte externo e consumidores independentes |
| Segunda instituição concreta | ADR de topologia, isolamento, migração e operação por casa |
| Exigência de maior continuidade | Avaliar HA e orçamento; escalabilidade não substitui disponibilidade |

## 17. White-label mínimo e saída de fornecedores

**Decidido:** uma base de código, marca/configuração institucional centralizadas e instituição explícita nos dados que lhe pertencem. Sem forks permanentes por cliente, seletor de casas, editor genérico de formulários ou infraestrutura adicional apenas para hipótese comercial.

O backend resolve contexto pela sessão/vínculo e configuração autorizada, não por um `institution_id` arbitrário recebido do navegador. Prefixo de objeto e filtro visual não provam isolamento. A primeira operação atende somente a Belotti.

Antes da segunda casa, decidir implantação/banco/buckets compartilhados ou separados, domínio, custos e recuperação por instituição; demonstrar ausência de acesso cruzado. Identificadores institucionais não tornam o aplicativo multi-tenant comprovado.

Portabilidade é preservada por contratos pequenos de identidade/arquivos, PostgreSQL documentado, contêiner HTTP, configuração externa e procedimentos reproduzíveis. Ainda existirão dependências de IAM, rede, sessões, jobs e observabilidade. Não operar duas nuvens ou implementar um segundo fornecedor antecipadamente.

## 18. Estratégia de validação e critérios de prontidão

A landing usa os comandos registrados no README/quickstart: typecheck/lint, testes TS/Python, build, Playwright e smoke da imagem. Não há meta numérica arbitrária de cobertura. A tabela abaixo orienta entregas futuras; banco, acesso e arquivos privados ainda não foram implementados/testados.

| Camada | Evidência esperada conforme a entrega |
|---|---|
| Domínio | Datas/plantões, correções, consumo e ausência de duplicação |
| Integração local | PostgreSQL real local, transações, restrições, concorrência e migrações |
| Acesso | Sessão inválida/revogada, vínculo inativo, recusa por perfil e contexto incompatível |
| Arquivos | Recusa sem autorização, upload incompleto e reconciliação de metadados |
| Navegador | Landing responsiva, login, troca de conta, QR e confirmação de gravação |
| Preview real | Imagem, conectividade, identidades, grants, Firebase e R2 nos recursos de teste |
| Operação | Restauração de SQL/objetos, alerta de falha/ausência e versão publicada |

Medir abertura após inatividade, consulta e gravação, inclusive reconexão/reinício, sem inventar meta numérica de latência. Validar os dispositivos/navegadores acordados e dados realistas fictícios. Simulação não comprova serviço real; sucesso no preview não comprova carga ou disponibilidade produtiva.

### Lacunas da inspeção original e atualização

- Constitution ratificada no planejamento de `001`, com cinco princípios e pronto técnico separado de publicação/aceite. Recomendações da ADR-002 mantidas como recomendações.
- Template `spec-template.md` criado durante a especificação; gate passou.
- Adaptador `scripts/check-contract-tests.cjs` criado no planejamento, restrito a Vitest/frontend; hashes e três casos verificados em cada checkpoint.
- `constitution-template.md` ainda usa o nome **NeoStudy**; revisar sua adequação antes de adotá-lo neste projeto.
- Links de documentos movidos para `.docs/brainstorm/` estão quebrados no backlog, roadmap, plano e em algumas ADRs. Esta referência usa os destinos atuais; os documentos de origem não foram corrigidos nesta tarefa.

Essas são pendências verificadas por inspeção estática, não defeitos do aplicativo ou testes executados. Corrigi-las é trabalho de preparação distinto do registro desta referência.

## 19. Divergências que precisam de reconciliação

| Tema | Fontes encontradas | Orientação para implementação |
|---|---|---|
| Autenticação | Pedido/proposta/contrato e wireframe mostram usuário/senha; ADR-001 emendada e backlog priorizavam Google | **Superado pela ADR-010 (2026-12-06):** a direção vigente é usuário e senha com cadastro prévio pelo gestor, no FastAPI e no PostgreSQL; sem Firebase Authentication nem Google. Implementado na feature 004 e em produção |
| Backup | ADR-001 aceita 14 dias SQL/14 pontos R2; contrato HTML propõe 30 dias | Banco: preservar a política aceita (restauração ensaiada em 06/12/2026). Arquivos: o R2 foi substituído pelo Cloud Storage (ADR-011) e o **backup de arquivos está a redefinir**; conciliar a minuta antes de firmar obrigação diferente |
| Data noturna | Plano/termo mantêm dúvida; contrato HTML v2.1 usa data de início | Proposta identificada na minuta, sem aceite comprovado; confirmar antes de fechar a regra |
| Períodos de fraldas | Plano mantém horários em aberto; contrato HTML define 07h–12h, 12h–19h e 19h–07h, início inclusivo/fim exclusivo | Candidatos concretos a validar; a contagem pela data real da troca já está decidida |
| Gestão de contas | Plano antigo ainda pergunta quem cadastra; ADR atribui ao gestor e contrato menciona Alexandre | Não reabrir a decisão de gestor autorizado; definir bootstrap e contas técnicas |
| Medicação | Proposta original excluía; plano inclui checklist; minuta detalha ausência de sincronização | Preservar a inclusão posterior e especificar limites, autoria, exceções e relação com resumo |
| Infraestrutura | Contrato HTML diz fornecedor a escolher; seis ADRs já escolhem serviços | ADRs são a referência técnica; alinhar minuta sem presumir contratação ou aceite do cliente |
| Roadmap e escopo | Pesquisas propõem PMS/ERP amplo; backlog inicia landing e Google | Entregar o recorte priorizado; não transformar benchmarking em compromisso do MVP |

Também permanecem abertos: matriz completa de permissões, cadastro mínimo, obrigatoriedade dos campos, fechamento/complementação de ficha, regras de correção, medicamentos/horários, PDF, QR físico, retenção assistencial e dimensionamento.

## 20. Próximas entregas e manutenção da referência

1. **Preparação e especificação:** reconciliar as fontes do recorte inicial e completar as ferramentas SDD necessárias, sem decidir novas regras clínicas por inferência.
2. **Landing institucional:** implementar primeiro com tokens/marca e conteúdo confirmado, mantendo dados privados fora da área pública.
3. **Acesso da equipe (antes "Login Google"):** entregue como usuário e senha (ADR-010, feature 004) e em produção; faltam contas reais e a revisão da senha mínima antes de dados de residentes.
4. **Residentes, foto e QR:** provar identificação correta, privacidade e recuperação pela busca/lista.
5. **Cuidados, consumo e medicação:** especificar por fluxo as regras pendentes; preservar autoria, integridade e correções.
6. **Histórico/PDF e aceite:** validar modelo, dispositivos e coerência dos registros; demonstrar recuperação antes da entrega.

Testes, orçamento, configuração segura e entrega acompanham cada recorte. CI e preview devem existir antes da publicação que deles dependa; restauração e custo devem ser demonstrados antes de assumir operação com dados reais.

Antes da publicação, ainda são necessários cotação/configuração dentro do teto, versão/capacidade SQL, conectividade, permissões, limites da aplicação, domínio, sessões, localização dos arquivos, monitoramento, contingência e recuperação. Não é necessário escolher ERP ou broker para começar a landing e o acesso.

Atualizar esta referência quando uma decisão aceita alterar componentes, fronteiras, fluxos de dados ou operação. Registrar a decisão na ADR correspondente e o comportamento da feature em spec/plano; depois sincronizar texto e diagramas. Manter visível a diferença entre aprovado, recomendado, implementado e comprovado em operação.
