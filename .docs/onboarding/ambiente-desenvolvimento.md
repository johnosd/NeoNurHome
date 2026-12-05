# Ambiente de desenvolvimento e credenciais

Conferência: 2026-12-05 · America/Sao_Paulo.

O arquivo local [`.env`](../../.env) fica na raiz. O [`.env.example`](../../.env.example) contém somente o modelo compartilhável. Git e contexto Docker já ignoram `.env` e `.env.*`. Não copiar os valores locais para documentação, commits, imagens ou mensagens.

## Estado atual

| Área | Configuração | Situação |
| --- | --- | --- |
| Landing | `APP_STAGE`, `PUBLIC_SITE_CONFIG`, `STATIC_DIR` | Utilizadas pelo backend; prévia local não depende de credenciais externas |
| Projeto | `GOOGLE_CLOUD_PROJECT`, `FIREBASE_PROJECT_ID` | Projeto `app-casa-repouso`, ativo e acessível pela sessão gcloud |
| Firebase Web | `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID` | Aplicativo “Casa Belotti Web” registrado; configuração obtida pela API e salva apenas no `.env` local |
| Firebase Authentication | Provedor Google e domínios | Confirmado pela API em 05/12/2026: Google habilitado e `localhost` autorizado; login no aplicativo ainda não implementado |
| PostgreSQL | `DATABASE_URL` | Campo vazio; integração de banco ainda não implementada |
| Cloudflare R2 | Campos `R2_*` | Preenchidos pelo usuário; consulta autenticada `ListObjectsV2` respondeu HTTP 200 em 05/12/2026. Integração de arquivos ainda não implementada |

O cadastro Web identifica o aplicativo; não publica o site nem implementa login. Cadastrar outro app no mesmo projeto não isola usuários/dados de Authentication. O frontend e o backend ainda não têm SDK Firebase, driver PostgreSQL ou cliente R2.

## Carregar o arquivo no backend

Execute na raiz, com a `.venv` preparada conforme o [README](../../README.md):

```powershell
uv run --env-file .env .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

Em outro terminal:

```powershell
npm.cmd --prefix frontend run dev
```

O uv 0.11.29 carrega o arquivo para o processo filho, usando o Python explícito da `.venv` já preparada. Não há manifesto uv na raiz nem dependências adicionais neste comando. Variáveis já exportadas no terminal têm precedência: se a prévia usar outro estágio/caminho, confira esses valores. Apenas criar `.env` não faz o comando antigo de Python lê-lo automaticamente. Reinicie o backend após editar o arquivo. A referência do comando é a [documentação do uv](https://docs.astral.sh/uv/reference/cli/#uv-run).

Os campos Firebase/R2/banco são preparação para as features correspondentes e ainda não têm consumidores no código. O Vite atual não carrega o `.env` da raiz. Ao implementar o login, passar ao frontend somente a configuração Web pública necessária; nunca expor chaves R2, senha do banco ou credenciais administrativas com prefixo `VITE_`.

## Firebase e conta Google

O ID Google Cloud deve ser o mesmo do projeto Firebase. Não é necessário criar uma chave genérica Google API para esta landing. O mapa atual é incorporado, sem SDK/chave.

Para conferir a configuração Web manualmente:

1. Abra o [projeto no Firebase](https://console.firebase.google.com/project/app-casa-repouso/settings/general).
2. Em **Configurações do projeto → Geral → Seus apps**, selecione **Casa Belotti Web**.
3. Em **Configuração do SDK**, confira `apiKey`, `authDomain`, `projectId` e `appId` contra os campos correspondentes no `.env`.

Esses campos compõem a configuração pública do aplicativo Web; não substituem autorização no backend. Referências: [configuração Web](https://firebase.google.com/docs/web/setup) e [configuração Firebase](https://firebase.google.com/docs/web/learn-more#config-object).

Para preparar o provedor da futura feature de login:

1. Abra **Authentication** no mesmo projeto e confira se é necessário concluir **Começar**.
2. Em **Método de login / Sign-in method**, habilite **Google** e selecione o e-mail de suporte adequado à instituição.
3. Em **Configurações → Domínios autorizados**, confira `localhost` para testes locais. Projetos recentes não o incluem automaticamente. Preserve os domínios existentes. Confira separadamente o host efetivamente usado pelo desenvolvimento, hoje `127.0.0.1`; autorizar `localhost` não autoriza automaticamente outro host.

Referências: [login Google](https://firebase.google.com/docs/auth/web/google-signin) e [domínios autorizados](https://firebase.google.com/docs/auth/faq-and-troubleshooting).

**Conferência após a configuração pelo usuário, em 05/12/2026:** as consultas administrativas passaram a responder com sucesso. O provedor `google.com` está habilitado, com Client ID e segredo configurados no provedor; esses valores não foram exibidos nem copiados para o `.env`. Os domínios autorizados são `localhost`, `app-casa-repouso.firebaseapp.com` e `app-casa-repouso.web.app`. `127.0.0.1` não consta na lista: para os futuros testes do login, usar `http://localhost:5173` e conferir o host no fluxo implementado. A landing atual continua podendo ser aberta em `127.0.0.1`, pois ainda não autentica. Esta conferência valida a configuração do provedor, sem comprovar login, sessão ou autorização no aplicativo.

Não foi baixada nem criada chave privada de conta de serviço. A sessão do gcloud permitiu consultar e registrar o aplicativo Web; isso não comprova autenticação do futuro backend. Para o Firebase Admin local, definir credenciais e permissões na implementação da integração. O login comum do gcloud e Application Default Credentials são mecanismos separados; credenciais de usuário ADC têm requisitos específicos para Firebase Authentication. Não copiar tokens de acesso temporários para o `.env`. Referência: [Firebase Admin e credenciais locais](https://firebase.google.com/docs/admin/setup).

## Cloudflare R2

Use a conta da instituição. Se R2 ainda não estiver ativo, confira assinatura, faturamento e custo antes de ativar. A landing atual não exige R2 nem Cloud SQL para funcionar.

Com R2 ativo e bucket de desenvolvimento já definido:

1. Abra **Storage & databases → R2 → Overview** no [painel Cloudflare](https://dash.cloudflare.com/).
2. Copie o **Account ID** para `R2_ACCOUNT_ID` e o nome do bucket privado para `R2_BUCKET_NAME`. Use um bucket exclusivo de desenvolvimento e arquivos sintéticos.
3. Em **API Tokens → Manage**, prefira **Create Account API token**, quando disponível às suas permissões.
4. Escolha **Object Read & Write** e limite o acesso apenas ao bucket de desenvolvimento. Não usar token administrativo global nem acesso a todos os buckets.
5. Salve **Access Key ID** em `R2_ACCESS_KEY_ID` e **Secret Access Key** em `R2_SECRET_ACCESS_KEY`, diretamente no `.env`. O segredo só é exibido na criação; não envie pelo chat.
6. Copie o endpoint S3 indicado pelo painel para `R2_ENDPOINT_URL`. Para buckets sem jurisdição específica, o formato é `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`; buckets com jurisdição usam endpoint próprio. `R2_REGION=auto` fica preparado para o futuro cliente S3.

Mantenha o bucket privado, sem `r2.dev` público. Credenciais de produção e de backup serão separadas, conforme as ADRs. O assistente não criou token, bucket ou assinatura R2 nesta preparação. Referências: [credenciais R2](https://developers.cloudflare.com/r2/api/tokens/) e [API S3](https://developers.cloudflare.com/r2/api/s3/api/).

**Validação real em 05/12/2026:** após o preenchimento pelo usuário, os campos `R2_*` foram carregados pelo uv. O endpoint HTTPS foi conferido contra o Account ID; uma requisição S3 assinada com SigV4, `GET /<bucket>?list-type=2&max-keys=1`, retornou HTTP 200 e XML `ListBucketResult`. Nenhum objeto foi criado, alterado ou excluído; nomes de objetos e credenciais não foram registrados na saída. Isso comprova acesso autenticado à listagem do bucket configurado. Permissão de escrita, restrição do token a um único bucket, configuração de acesso público, backups e integração no aplicativo não foram verificados.

## Banco e implantação

`DATABASE_URL` permanece vazia porque a landing não acessa banco. Definir o banco de desenvolvimento e o driver na feature de persistência, sem apontar testes para dados reais. Não provisionar Cloud SQL apenas para preencher este campo.

Esta preparação não cria Cloud Run, Cloud SQL, deploy, rotinas de backup ou credenciais de CI. O login Google real, a integração R2 e o acesso a banco permanecem sem validação no aplicativo; a consulta R2 acima foi uma verificação isolada de credenciais. Os limites de custo e as decisões das [ADRs](../../.sdd/adr/) continuam vigentes.

**Atualização (002-deploy-landing, 05/12/2026):** a landing ganhou deploy no Cloud Run sem chaves:

- foram criadas as APIs, o registro `neonurhome`, quatro contas de serviço e a federação GitHub → Google, restrita ao repositório e com o sujeito OIDC imutável;
- o serviço `neonurhome-preview` está no ar;
- o GitHub tem as variáveis `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER`, que não são segredos, e o ambiente `production`.

Nada disso vai para o `.env`: o CI se autentica por federação, e o uso local continua pelo seu login gcloud, sempre com `--project=app-casa-repouso`. Comandos e limites estão no [README](../../README.md#deploy-no-cloud-run-feature-002) e no [quickstart da feature](../../.sdd/specs/002-deploy-landing/quickstart.md). Cloud SQL, backups e credenciais de banco continuam fora.
