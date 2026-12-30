# Constitution — NeoNurHome

Version: 1.4.0 | Ratified: 2026-12-04 | Last amended: 2026-12-30

**Emenda 1.1.0 (2026-12-06, MINOR, aprovada pelo usuário):** a restrição "Firebase Authentication, inicialmente login Google" foi substituída por autenticação própria por usuário e senha com cadastro prévio, conforme a ADR-010. Os cinco princípios não mudaram. Texto anterior preservado no histórico do git (1.0.0).

**Emenda 1.2.0 (2026-12-06, MINOR, decisão expressa do usuário):** na restrição de armazenamento, "Fotos/arquivos assistenciais em R2 privado" foi substituída por Firebase Storage (Cloud Storage) privado, conforme a ADR-011. Os cinco princípios não mudaram. Texto anterior preservado no histórico do git (1.1.0).

**Emenda 1.3.0 (2026-12-12, MINOR, decisão expressa do usuário):** a restrição "Belotti primeiro" passa a registrar a topologia da ADR-012 (implantação isolada por instituição na nuvem da própria casa, sem identificador de instituição nas tabelas) e a proibir marca, textos institucionais e fuso fixos em código novo. Os cinco princípios não mudaram. Texto anterior preservado no histórico do git (1.2.0).

**Emenda 1.4.0 (2026-12-30, MINOR, decisão expressa do usuário):** o teto de infraestrutura passa de R$ 150 para R$ 220 por mês, válido depois da concordância da casa (ADR-001, atualização de 2026-12-30), e a restrição de armazenamento passa a citar a cópia de segurança definida na ADR-011. Os cinco princípios não mudaram. Texto anterior preservado no histórico do git (1.3.0).

Consolidada no bootstrap do planejamento da feature `001-landing-institucional`, a partir do AGENTS.md, das ADRs e das duas respostas expressas do usuário em 04/12/2026. Os cinco princípios abaixo e a definição de pronto foram confirmados nessa entrevista. Esta ratificação técnica não comprova aceite comercial do cliente ou implantação.

## Princípios Fundamentais

### I. Segurança, privacidade e acesso autorizado

O sistema DEVE proteger dados pessoais, arquivos privados e credenciais. Operações protegidas DEVEM validar identidade, vínculo institucional e permissão no backend; o frontend não é autoridade de autorização. Segredos e dados reais de residentes NÃO DEVEM integrar código, fixtures compartilhadas ou logs técnicos. Páginas públicas DEVEM usar apenas conteúdo institucional autorizado; conteúdo provisório deve ser identificado como tal.

**Verificação:** testes proporcionais à superfície, inspeção de configuração/logs e validação de acesso quando houver dados protegidos. Uma landing pública sem dados privados não precisa antecipar o módulo de autenticação.

### II. Modularidade e fronteiras com fornecedores

O código DEVE manter responsabilidades explícitas e separar regras do produto de transporte e integrações de infraestrutura. O núcleo NÃO DEVE depender de identificadores, URLs ou SDKs de fornecedores como identidade dos fatos de negócio. Integrações DEVEM usar contratos pequenos definidos pelas operações necessárias, sem framework universal ou segundo fornecedor antecipado.

**Verificação:** dependências e contratos revisados no plano e na convergência; a estrutura implementada deve ser proporcional ao caso de uso. Não criar camadas, filas ou microsserviços apenas para satisfazer um desenho abstrato.

### III. Escopo explícito e decisões rastreáveis

Cada entrega DEVE seguir sua spec e as decisões arquiteturais vigentes. Referências visuais, pesquisas e sugestões NÃO DEVEM ampliar automaticamente o escopo. Mudanças fundamentais DEVEM ser registradas por emenda ou ADR, preservando o histórico. Preparação para expansão e white-label DEVE ser mínima e não pode alterar silenciosamente prazo, custo ou comportamento aprovado.

**Verificação:** rastreabilidade de requisitos, tarefas e evidências; conflitos devem ser explicitados antes de implementação dependente. Login real não faz parte da landing inicial.

### IV. Qualidade verificável e evidência honesta

Uma mudança DEVE apresentar verificações proporcionais ao comportamento e risco, incluindo testes relevantes, checagens de tipo/lint e build quando aplicáveis ao código existente ou introduzido. Mudanças de interface DEVEM ser verificadas no navegador nas classes de dispositivo previstas, com foco em comportamento, responsividade e acessibilidade. Falhas relevantes DEVEM ser resolvidas antes de declarar a entrega tecnicamente pronta.

**Verificação:** registrar comandos, resultados e limites; manter testes de contrato íntegros quando existirem. Não exigir testes que apenas reproduzam a implementação, porcentagem de cobertura arbitrária ou prova de provedor real quando só houve simulação. Ausência de ferramenta deve ser tratada no plano, não relatada como check aprovado.

### V. Integridade, autoria e recuperação

Dados duráveis DEVEM permanecer fora do contêiner da aplicação. Registros assistenciais, autoria e correções obrigatórias DEVEM ter consistência e preservação de histórico conforme a regra aprovada, sem depender exclusivamente de eventos em memória. Operação com dados persistentes reais DEVE cumprir as políticas de backup e ensaio de recuperação aceitas nas ADRs. Reenvio ou reentrega NÃO DEVE duplicar efeitos de negócio.

**Verificação:** transações, restrições, idempotência e restauração conforme a superfície implementada. Uma feature pública sem persistência assistencial não precisa criar banco, outbox ou rotina de backup apenas para passar esse princípio; sua não aplicabilidade deve ser justificada.

## Restrições do Projeto

- Belotti primeiro, com uma base de código. Topologia decidida na [ADR-012](../../.sdd/adr/ADR-012-implantacao-isolada-por-instituicao.md): uma implantação isolada por instituição, no projeto de nuvem da própria casa, com a mesma imagem. Tabelas NÃO DEVEM receber identificador de instituição; o dado de uma implantação pertence a uma só casa, identificada por código estável na configuração. Código novo NÃO DEVE fixar nome, marca, contatos, textos institucionais ou fuso de uma casa: DEVEM vir da configuração institucional validada (o fuso só pode ser fixado enquanto ainda não existir essa configuração, por meio de uma única constante). Recursos entre casas só por exportação de leitura, com autorização contratual e ADR de LGPD antes de sair dado.
- Stack aceita: Python/FastAPI e React/TypeScript/Vite; frontend compilado e API na mesma imagem. Cloud Run em São Paulo, com mínimo de uma instância pronta em produção; preview temporário pode ter mínimo zero.
- PostgreSQL externo gerenciado no Cloud SQL, acesso pelo backend e CPU compartilhada inicial a dimensionar. Não adotar SQL Connect inicialmente. Fotos/arquivos assistenciais em Firebase Storage (Cloud Storage) privado, acessado só pelo backend, com bucket separado por ambiente ([ADR-011](../../.sdd/adr/ADR-011-firebase-storage-no-lugar-cloudflare.md)); região São Paulo e cópia diária em bucket separado, com 30 dias de retenção, definidas na ADR-011. A cópia e a restauração DEVEM ser validadas antes de dados reais.
- Autenticação própria por usuário e senha com cadastro prévio pelo gestor, no FastAPI e no PostgreSQL ([ADR-010](../../.sdd/adr/ADR-010-autenticao-prpria-por-usurio-senha.md)); autorização local pelo perfil. Firebase Authentication e login Google não são usados. Sessão, bloqueio e registro de acessos estão na feature 004.
- Teto de infraestrutura de R$ 220/mês, válido depois da concordância da casa (até lá, nenhum recurso pago novo é criado), perseguindo custo recorrente próximo de zero. Franquias e créditos não comprovam custo permanente; não contratar, provisionar ou ampliar despesas sem autorização pertinente.
- Direção de titularidade aprovada: infraestrutura/faturamento e domínio sob controle da instituição, acesso técnico delegado e código no GitHub do desenvolvedor; direitos e operação comercial seguem o acordo específico.
- UI segue o design system e o wireframe v2. Prévia pode conter materiais provisórios identificados; publicação oficial exige conteúdo real validado. Não incluir funcionalidades apenas porque aparecem no protótipo.
- Não antecipar ERP, fiscal, financeiro, estoque completo, broker, event sourcing, operação offline ou agentes de IA na primeira entrega.
- Decisões e limites completos continuam nas [ADRs](../../.sdd/adr/) e na [arquitetura de referência](../../.docs/arquitetura/arquitetura-referencia.md). Esta síntese não substitui suas emendas.

## Fluxo de Desenvolvimento

1. Especificar o comportamento e resolver ambiguidades pertinentes em `sdd-specify`.
2. Planejar sob esta constitution em `sdd-plan`, com checagens pré/pós-design, tarefas e testes de contrato proporcionais quando necessários.
3. Executar as tarefas e registrar evidências em `sdd-execute`; testes travados não podem ser editados para acomodar a implementação.
4. Conferir aderência à spec, plano e princípios em `sdd-converge`, preservando a diferença entre implementação, comprovação e publicação.

### Definição de pronto técnico

Uma feature DEVE atender aos requisitos do seu recorte e apresentar testes aplicáveis, build e validação visual quando houver interface, com documentação/status coerentes e sem falhas relevantes pendentes. O conjunto concreto de comandos e evidências deve constar no plano e nas tarefas.

Conclusão técnica, publicação em nuvem, validação de provedor real e aceite do cliente DEVEM ser registrados separadamente. Conteúdo provisório aprovado para prévia não autoriza lançamento público. Pendências de material real podem permanecer como condição de publicação, claramente identificadas; não podem ser relatadas como conteúdo final aprovado.

### Verificações antes da publicação

Conferir conteúdo real e autorização de mídia; configuração sem segredos públicos; identidade e permissões dos recursos usados; custo e capacidade dentro do limite acordado; migrações/retorno quando aplicáveis; observabilidade e backup/recuperação dos dados persistentes pertinentes. Infraestrutura não utilizada pela feature não precisa ser contratada como pré-requisito artificial.

### Recomendações preservadas da ADR-002

- Recomenda-se separar dados e credenciais de teste e produção.
- Recomenda-se promover a mesma imagem validada, identificada por digest.

O usuário confirmou essa formulação como recomendações para a constitution. Elas não são promovidas aqui a princípios obrigatórios adicionais. As decisões de implementação, separação de ambientes e entrega registradas na ADR-002 continuam vigentes e devem orientar os planos correspondentes.

## Governança

Emendas exigem decisão explícita registrada. MAJOR altera ou remove princípios; MINOR acrescenta regras; PATCH esclarece redação sem mudar obrigações. Datas e origem das alterações devem ser preservadas.

O Constitution Check avalia os princípios reais acima. Exceção justificável deve ter motivo e alternativa mais simples documentados; violação não justificável requer decisão do usuário antes de seguir. Notas de memória e relatórios de análise não alteram esta constitution.
