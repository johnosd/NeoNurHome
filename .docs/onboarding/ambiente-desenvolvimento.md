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
| Arquivos (Firebase Storage) | `STORAGE_BUCKET` | Decisão da ADR-011 (substitui o R2); bucket ainda não criado e integração não implementada. Os campos `R2_*` do `.env` local deixaram de ser usados |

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

## Firebase Storage (arquivos privados)

Decisão da [ADR-011](../../.sdd/adr/ADR-011-firebase-storage-no-lugar-cloudflare.md): fotos e arquivos assistenciais ficam no Cloud Storage for Firebase, do mesmo projeto `app-casa-repouso`, em bucket privado acessado **só pelo backend** com a identidade do ambiente (conta de execução do Cloud Run, ou credenciais padrão do gcloud no seu computador), **sem chave em arquivo**. Buckets separados para produção e para teste; dados reais nunca no de teste.

- O plano Blaze (pagamento por uso) é obrigatório para o Firebase Storage; a franquia gratuita permanente só vale para buckets nos EUA, não em São Paulo. Região, custo e backup de arquivos ainda dependem de decisão do usuário.
- Nada foi criado na nuvem nem integrado ao código. `STORAGE_BUCKET` no `.env.example` é só a reserva do nome.
- O R2 deixou de ser adotado. **As credenciais R2 criadas para desenvolvimento (token e chaves no painel Cloudflare) podem ser revogadas** e os campos `R2_*` removidos do seu `.env` local; o assistente não as usa mais.

## Banco e implantação

`DATABASE_URL` permanece vazia porque a landing não acessa banco. Definir o banco de desenvolvimento e o driver na feature de persistência, sem apontar testes para dados reais. Não provisionar Cloud SQL apenas para preencher este campo.

Esta preparação não cria Cloud Run, Cloud SQL, deploy, rotinas de backup ou credenciais de CI. O login Google real, o armazenamento de arquivos (Firebase Storage) e o acesso a banco permanecem sem validação no aplicativo; a consulta R2 acima foi uma verificação isolada de credenciais. Os limites de custo e as decisões das [ADRs](../../.sdd/adr/) continuam vigentes.

**Atualização (002-deploy-landing, 05/12/2026):** a landing ganhou deploy no Cloud Run sem chaves:

- foram criadas as APIs, o registro `neonurhome`, quatro contas de serviço e a federação GitHub → Google, restrita ao repositório e com o sujeito OIDC imutável;
- o serviço `neonurhome-preview` está no ar;
- o GitHub tem as variáveis `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER`, que não são segredos, e o ambiente `production`.

Nada disso vai para o `.env`: o CI se autentica por federação, e o uso local continua pelo seu login gcloud, sempre com `--project=app-casa-repouso`. Comandos e limites estão no [README](../../README.md#deploy-no-cloud-run-feature-002) e no [quickstart da feature](../../.sdd/specs/002-deploy-landing/quickstart.md). Cloud SQL, backups e credenciais de banco continuam fora.
