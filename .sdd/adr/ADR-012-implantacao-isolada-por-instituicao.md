# ADR-012: Uma implantação isolada por instituição, na nuvem da própria casa

## Status

Aceita pelo usuário em 2026-12-12. Atualiza a [ADR-003](ADR-003-preparacao-minima-white-label.md) §4 e §6 (decide a topologia que ela deixou em aberto) sem substituir o restante dela.

## Data

2026-12-12 · America/Sao_Paulo.

## Contexto

A ADR-003 pediu preparação mínima para white-label e deixou para "antes da segunda casa" a escolha entre implantação por casa ou compartilhada, banco por casa ou compartilhado. Também pediu "prever um identificador estável da instituição" nos dados; nenhuma migração (0001–0007) tem esse identificador.

A medicação (próxima entrega com dados clínicos novos, ver `.docs/brainstorm/medicacao-pesquisa-2026-12-12.md`) precisava saber se as tabelas novas nascem com `institution_id`. Para não especificá-la sobre uma suposição, a topologia foi decidida antes.

Requisitos e restrições levantados com o usuário em 2026-12-12:

- **A nuvem de cada casa fica na conta da própria casa**, como a Belotti hoje (projeto `app-casa-repouso` na conta Google da cliente); a casa paga a própria infraestrutura e é a controladora dos dados (LGPD; termo §14).
- **Escala prevista: 2 a 5 casas em 12–24 meses.**
- Mensalidade ainda indefinida (concorrentes brasileiros: R$ 120–700/mês).
- Recursos entre casas desejados: **rede do mesmo dono** (um grupo vê suas unidades) e **indicadores agregados anonimizados** entre clientes (benchmark, IA). Os dois são de leitura.
- Teto de infraestrutura da Belotti: R$ 150/mês (ADR-001); operação feita por uma pessoa.
- O termo da Belotti proíbe reutilizar os dados da casa (termo:120) e exclui "várias instituições em uma plataforma" (termo:76).

## Decisão

### 1. Topologia: uma implantação por instituição contratante

Cada instituição contratante (controladora) tem a sua implantação completa no **seu próprio projeto de nuvem**: serviço Cloud Run, banco PostgreSQL, buckets privados, segredos e backups próprios. Todas usam **a mesma imagem** e o mesmo fluxo de entrega (ADR-002); diferem apenas por configuração.

- Isolamento entre casas é garantido pela fronteira de projeto/conta, não por filtro em consulta.
- Backup, restauração, exclusão e portabilidade são por casa, com as ferramentas que já usamos.
- O fluxo de release passa a publicar a mesma imagem em N projetos; com 2–5 casas isso se faz parametrizando `infra/` e o workflow `Release`, sem plataforma de administração.

### 2. Identidade da instituição na configuração, não em colunas

- Cada implantação tem um **código estável da instituição** (ex.: `belotti`) e seus dados institucionais (nome, marca, fuso, origem pública) em configuração validada no startup, estendendo a que já existe (`PUBLIC_SITE_CONFIG`).
- **As tabelas não ganham `institution_id`.** Dentro de uma implantação, todo dado pertence à instituição dela. Isso cumpre o "vínculo à instituição" da ADR-003 §4 no nível da implantação.
- O código da instituição é carimbado onde o dado **sai** da implantação: exportações, metadados de arquivos, PDF, contexto de IA e a camada de dados entre casas (item 4).
- Consequência imediata: a spec de medicação (e as próximas) **não** precisa de colunas de instituição.

### 3. Remover o acoplamento à Belotti do código

Passam a vir da configuração institucional, à medida que cada área for tocada ou antes da segunda casa: símbolo/nomes em `backend/app/seo.py`, símbolo em `LoginPage.tsx`/`access.css`, chave `belotti-consent-v1` em `consent.ts`, cabeçalho do PDF, Instagram/responsáveis da landing, e o fuso `HOUSE_TZ` de `schedule.py` (hoje fixo em `America/Sao_Paulo`). `infra/up.ps1` deixa de aceitar só a conta da Belotti e passa a receber a conta/projeto esperados por parâmetro, mantendo a recusa de conta diferente da informada.

### 4. Recursos entre casas por exportação de leitura, nunca por banco compartilhado

- **Rede do mesmo dono:** cada unidade continua sendo uma implantação; a visão do grupo lê dados exportados pelas unidades do mesmo controlador. Unidades dentro de uma mesma implantação (filiais operando juntas, equipe ou residente transitando entre unidades) não são suportadas por esta decisão.
- **Agregado anonimizado entre clientes:** só indicadores agregados e anonimizados, gerados a partir das views de leitura (como `care_observation_series`), com cláusula contratual específica de cada casa e ADR de LGPD antes de sair qualquer dado. O contrato atual da Belotti não autoriza; nada é enviado sem isso.
- Para não fechar essas portas, todo dado novo segue `.planning/memory/dados-reuso.md` (tipos, unidades, autor, instante, tabelas append-only e views de leitura).

## Alternativas Consideradas

### Banco por casa com aplicação compartilhada (roteamento por domínio)

Um serviço único descobre a casa pelo domínio e conecta no banco dela, numa instância compartilhada. **Não adotada:** exige que a infraestrutura seja do fornecedor, contrariando o requisito de nuvem na conta de cada casa; também concentra num só serviço o risco de rotear para o banco errado. Fica como caminho se o modelo comercial passar a hospedar as casas (ver evolução).

### Plataforma compartilhada com `institution_id` em todas as tabelas (RLS)

**Rejeitada:** menor custo por casa, mas exige alterar as migrações 0001–0007, todas as consultas e os contratos travados, e faz o isolamento depender de cada SQL estar correto. Restauração e exclusão por casa ficam difíceis. Com 2–5 casas e nuvem na conta de cada uma, o ganho de custo não existe.

### Schema por casa num banco compartilhado

**Rejeitada:** mesmo problema de hospedagem compartilhada, com migrações multiplicadas por schema e `search_path` como fronteira de segurança.

### Colocar `institution_id` só nas tabelas novas (medicação em diante)

**Rejeitada:** cria um modelo misto em que parte dos dados tem dono explícito e parte não, sem isolar nada de fato, e induz a crer numa prontidão multi-tenant que não existe.

## Consequências

### Positivas

- Isolamento forte e simples de demonstrar (ADR-003 §6 pede demonstrar ausência de acesso cruzado): são projetos diferentes.
- Cada casa é dona da sua nuvem, dos custos e dos backups, alinhado à LGPD (casa controladora, desenvolvedor operador).
- Nenhuma refatoração de dados existente; as próximas specs seguem sem colunas de instituição.
- Mesma imagem e mesmos testes para todas as casas.

### Negativas

- Custo fixo por casa (banco gerenciado e instância mínima em produção, ADR-007/010): cada casa paga a sua infraestrutura, o que pesa para casas pequenas e precisa entrar no preço.
- Operação multiplicada por N: migrações, releases, monitoramento e acessos a N projetos e contas. Aceitável para 2–5 casas; não para dezenas.
- Recursos entre casas dependem de uma camada de exportação ainda não construída e de acordos de dados por casa.
- Um grupo com filiais que operam juntas (equipe compartilhada, transferência de residente) não é atendido.

### Caminho de Migração / Evolução Futura

- **Revisar quando:** houver mais de ~5 casas; o modelo comercial mudar para hospedagem pelo fornecedor; o custo por casa inviabilizar vendas; ou um cliente exigir unidades operando juntas numa implantação.
- **Hospedagem pelo fornecedor:** a evolução natural é a alternativa "banco por casa com aplicação compartilhada", porque o código não muda de modelo de dados (cada banco continua de uma só casa); exige ADR própria com roteamento, segredos por casa e teste de acesso cruzado.
- **Filiais numa implantação:** exigiria `unit_id` com migração das tabelas que pertencem à unidade; avaliar com o caso real.
- **Antes da segunda casa:** parametrizar `infra/` e `Release` por projeto, concluir o item 3 e ensaiar uma implantação com dados fictícios num projeto separado.
