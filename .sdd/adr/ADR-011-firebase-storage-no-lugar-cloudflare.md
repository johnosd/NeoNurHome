# ADR-011: Firebase Storage no lugar do Cloudflare R2 para fotos e arquivos

## Status

Aceita por decisão expressa do usuário em 2026-12-06 ("coloque para usarmos o armazenamento do Firebase Storage no lugar do R2"). Supera a escolha do R2 nas emendas da ADR-001 ("Arquivos…", "Backup de arquivos") e as menções do R2 nas ADR-002 e ADR-004. **Confirmações do usuário em 2026-12-06:** região **São Paulo**, custo aceito e plano **Blaze**. Os buckets foram criados nesse dia (ver `infra/README.md`). **Pendências restantes:** backup de arquivos e medição do custo real. Nenhuma chamada de armazenamento existe no código ainda.

## Data

2026-12-06

## Contexto

A ADR-001 escolheu o Cloudflare R2 para fotos e arquivos assistenciais, em bucket privado, pela franquia gratuita e pela ausência de cobrança de saída de dados, com o backend entregando os arquivos após conferir o acesso. Até hoje o R2 só existiu como preparação: os campos `R2_*` do `.env.example`, uma conta e credenciais de desenvolvimento validadas por uma listagem de objetos, e as emendas de arquivos e backup da ADR-001. Não há código, bucket de produção nem rotina de backup.

O usuário decidiu concentrar o armazenamento no mesmo projeto Google Cloud/Firebase da aplicação (`app-casa-repouso`), onde já estão o Cloud Run, o Cloud SQL, o Artifact Registry e o Firebase Hosting.

Fatos conferidos na documentação oficial do Firebase em 06/12/2026:
- O Cloud Storage for Firebase exige o plano de pagamento por uso (**Blaze**); no plano Spark as chamadas aos buckets falham com 402 ou 403.
- Um bucket padrão novo tem o nome `PROJECT_ID.firebasestorage.app` e segue o preço e o uso do Google Cloud Storage. A faixa gratuita permanente ("Always Free") vale apenas para buckets em `US-CENTRAL1`, `US-EAST1` e `US-WEST1`, **não em São Paulo**.
- As Security Rules do Firebase se aplicam ao acesso por SDK de cliente. Uma regra que nega toda leitura e escrita fecha o acesso direto dos clientes; os arquivos continuam acessíveis pelas APIs do Google Cloud Storage com credenciais de servidor, que não passam pelas regras.

## Decisão

1. **Usar o Cloud Storage for Firebase** (buckets do Cloud Storage no projeto `app-casa-repouso`) para fotos e arquivos privados, no lugar do R2. O R2 deixa de ser adotado.
2. **Bucket privado e acesso só pelo backend.** O FastAPI acessa o bucket com a identidade de execução do Cloud Run (`run-prod` na produção, `run-preview` na prévia) por credenciais padrão do ambiente, **sem chaves em arquivo ou variável**. Se o bucket estiver ligado ao Firebase, as Security Rules ficam em "negar tudo": o navegador nunca fala com o bucket. A entrega continua pelo FastAPI, que confere vínculo, perfil e permissão a cada solicitação (ADR-001, Constitution I). URLs assinadas de curta duração só entram por nova decisão.
3. **Buckets separados por ambiente:** um para produção e outro, de teste, para a prévia e os testes, com identidades diferentes e sem acesso cruzado (ADR-002). Dados reais de residentes nunca vão ao bucket de teste.
4. **Região:** proposta de **São Paulo (`southamerica-east1`)**, coerente com a aplicação e o banco (ADR-001) e com o tratamento de dados de saúde de pessoas no Brasil. Os buckets dos EUA com franquia gratuita ficam **descartados por padrão**, por implicarem transferência internacional de dados de saúde; qualquer exceção exige decisão e base legal registradas. **Região confirmada pelo usuário em 2026-12-06.**
5. **Contrato pequeno de armazenamento no código.** O domínio guarda só a chave do objeto (caminho lógico), nunca URL, nome de bucket ou identificador do fornecedor como fato de negócio (ADR-004). As operações são as realmente usadas (gravar, ler, remover, listar), sem camada genérica universal.
6. **Ativos públicos da landing não mudam:** continuam no build da imagem (ADR-001).
7. **Backup de arquivos: a definir.** O desenho da ADR-001 (dois buckets R2, cópia diária incremental por Cloud Run Job e inventário) não vale como está. Deve ser redefinido com os recursos do Cloud Storage (versionamento de objetos, exclusão reversível e cópia para um segundo bucket) e aprovado antes de qualquer foto real. Até lá, **nenhum arquivo assistencial real** é guardado.

   **Atualização (2026-12-30, feature 021, aprovada pelo usuário):** backup definido. Uma rotina diária copia os arquivos para um **bucket privado separado, em São Paulo**, com retenção de 30 dias não travada e identidade própria. A aplicação não tem acesso à cópia. Cada execução grava um inventário e só conta como completa depois de conferida. Uma segunda rotina avisa por e-mail se a cópia falhar ou não rodar. O ensaio de restauração com o banco acontece antes do primeiro dado real, a cada 3 meses e após mudança importante. Limite: original e cópia ficam no mesmo projeto Google, sem proteção contra a perda da conta inteira. A proibição de guardar arquivo real continua até a [liberação da feature 021](../specs/021-preparacao-dados-reais/liberacao.md). Ver o [desenho da cópia](../specs/021-preparacao-dados-reais/logic/backup.md).

## Alternativas Consideradas

- **Manter o Cloudflare R2.** Rejeitada pelo usuário, que prefere um único fornecedor, um único projeto e uma única fatura. Ela tem a vantagem concreta de não cobrar saída de dados e de ter franquia gratuita em qualquer região, e exigia manter uma conta e chaves de acesso separadas.
- **Cloud Storage sem a camada Firebase.** É o mesmo armazenamento. Ligar ao Firebase só acrescenta SDK de cliente e Security Rules, que não usaremos para acessar arquivos; as regras "negar tudo" servem apenas como proteção extra caso o bucket esteja ligado ao Firebase.
- **Envio direto do navegador ao bucket com regras do Firebase.** Rejeitada: a autorização precisaria viver em regras fora do backend, contrariando a Constitution I (o backend é a autoridade de permissão) e a ADR-001.
- **Bucket nos EUA para aproveitar a franquia gratuita.** Rejeitada por padrão: transferência internacional de dados de saúde sem decisão e base legal registradas.
- **Arquivos no PostgreSQL.** Rejeitada na ADR-001: encarece banco, backup e restauração.

## Consequências

### Positivas
- Um só fornecedor e um só projeto: identidades, permissões, faturamento e orçamento no mesmo lugar, e sem chaves de acesso guardadas (a identidade de execução do Cloud Run basta).
- Menos uma conta e menos segredos a proteger e revogar.
- O acesso por identidade de serviço combina com o restante da arquitetura (Cloud SQL, Secret Manager).

### Negativas
- **Exige o plano Blaze.** O projeto tem faturamento ligado (há orçamento criado), mas o plano do Firebase precisa ser conferido antes de criar o bucket.
- **Sem franquia gratuita em São Paulo:** o armazenamento e a saída de dados são cobrados desde o primeiro byte, por preço da região que ainda **não foi verificado**. As franquias gratuitas citadas pelo usuário (5 GB armazenados, 10 GiB de saída por mês) não se aplicam, até onde conferi, a buckets de São Paulo. O custo esperado é pequeno para algumas centenas de fotos, mas deve ser medido no relatório de faturamento e respeitar o teto de R$ 150/mês do projeto.
- **Perde-se a saída de dados sem custo do R2**; fotos entregues pelo Cloud Run passam a gerar tráfego de saída cobrado e tráfego entre serviços.
- **Dependência do Google aumenta** (ADR-004): banco, aplicação, imagem, domínio e arquivos no mesmo fornecedor. O Cloud Storage tem API de interoperabilidade compatível com S3 (chaves HMAC), o que mantém a volta ao R2 ou a outro armazenamento S3 como caminho viável, desde que o código use o contrato pequeno e guarde só chaves de objeto.
- **Pendências:** redefinir o backup de arquivos, medir o custo real no relatório de faturamento e revogar as credenciais R2 de desenvolvimento que o usuário criou. Região (São Paulo), custo e plano Blaze já foram confirmados pelo usuário.

### Caminho de Migração / Evolução Futura
- Se o custo de saída ou de armazenamento ultrapassar o aceitável, migrar para R2 ou outro armazenamento S3 trocando apenas o adaptador do contrato de armazenamento e copiando os objetos pela chave.
- Se um dia houver envio direto do navegador, tratar em ADR própria (URLs assinadas ou Security Rules com validação), nunca como padrão.
- Revisar a região e o backup antes do primeiro arquivo real.

## Referências

- [Cloud Storage for Firebase: perguntas sobre os planos de preço](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) e [Security Rules do Cloud Storage](https://firebase.google.com/docs/rules/insecure-rules), consultadas em 06/12/2026.
- [ADR-001](ADR-001-aplicacao-unificada-no-cloud-run.md) (emendas de arquivos e backup), [ADR-002](ADR-002-testes-locais-implantacao-verificavel.md), [ADR-004](ADR-004-portabilidade-dependencias-fornecedores.md) e [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).
