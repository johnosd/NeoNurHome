# Como rodar e conectar ao banco de dados

Guia rápido para abrir o PostgreSQL do NeoNurHome, seja o **local de desenvolvimento** (Docker) ou o **da nuvem** (Cloud SQL, produção e prévia). Nenhum segredo está escrito aqui: as senhas da nuvem ficam no arquivo `.env` (ignorado pelo Git) e no Secret Manager.

## 1. Banco local de desenvolvimento (Docker)

Dados fictícios, descartáveis. Serve para desenvolver e testar.

```bash
.tools/start.sh            # sobe o banco, aplica as migrações, cria o gestor de teste se não houver contas e inicia o app
.tools/start.sh --build    # o mesmo, recompilando o frontend antes
.tools/start.sh --manager  # cria/redefine o gestor de teste dr.gestor (pede a senha, sem mostrar)
```

Só o banco, sem o app:

```powershell
docker compose -f docker-compose.dev.yml up -d db     # sobe (contêiner neonur-dev-db)
docker compose -f docker-compose.dev.yml stop db      # para, mantendo os dados
```

Dados de conexão (fictícios, só para a sua máquina):

| Campo | Valor |
| --- | --- |
| Hostname | `127.0.0.1` |
| Porta | `55432` |
| Usuário / senha | `neonur` / `neonur` |
| Bancos | `neonur_dev` (o app local), `neonur_e2e` (testes E2E de acesso), `neonur_test` (testes do backend) |

URL do app local: `postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev`. É o único banco a que a variável `DATABASE_URL` deve apontar.

## 2. Banco na nuvem (Cloud SQL): produção e prévia

O Cloud SQL **não é aberto para a internet**. A conexão passa pelo **Cloud SQL Auth Proxy**, que roda na sua máquina e leva o tráfego, criptografado, até o banco. Por isso o hostname é sempre `127.0.0.1`.

**Passo 1: use a conta do cliente no gcloud** (o `infra/db.ps1` e o runbook recusam outra):

```powershell
gcloud auth list      # a conta com * deve ser casaderepousobelotti@gmail.com
```

**Passo 2: abra o proxy e deixe o terminal aberto:**

```powershell
cloud-sql-proxy app-casa-repouso:southamerica-east1:neonurhome-db --port 5433 --address 127.0.0.1 --gcloud-auth
```

**Passo 3: conecte** (pelo `psql`, pela extensão PostgreSQL do VS Code ou por outra ferramenta):

| Campo | Produção | Prévia |
| --- | --- | --- |
| Hostname | `127.0.0.1` | `127.0.0.1` |
| Porta | `5433` | `5433` |
| Usuário | `neonur_app` | `neonur_preview` |
| Banco | `neonurhome` | `neonurhome_preview` |
| SSL | desligado (o proxy já criptografa) | desligado |
| Senha | `CLOUD_PROD_DB_URL` no `.env` | `CLOUD_PREVIEW_DB_URL` no `.env` |

**Onde está a senha:**

- No `.env`, na URL de cada chave: `postgresql://<usuário>:<SENHA>@127.0.0.1:5433/<banco>`. A senha é o trecho entre os dois pontos e o `@`.
- A fonte original é o Secret Manager do projeto `app-casa-repouso`: segredo `database-url` (produção) e `database-url-preview` (prévia). Para ler, com a conta do cliente: `gcloud secrets versions access latest --secret=database-url --project app-casa-repouso`.
- O `.env` já traz também `CLOUD_SQL_CONNECTION_NAME` e `CLOUD_SQL_LOCAL_PORT`.

## 3. Extensão PostgreSQL do VS Code

Crie uma conexão com os campos das tabelas acima (hostname `127.0.0.1`). Para a nuvem, ligue o proxy antes, senão aparece "connection refused".

## 4. Regras e cuidados

- **Nunca** coloque a URL de produção ou da prévia em `DATABASE_URL`. É a variável que `uv run --env-file .env` e o `.tools/start.sh` leem: um teste ou o app local escreveria em dados reais. Por isso as chaves da nuvem se chamam `CLOUD_*_DB_URL`.
- **Produção tem dados reais.** Prefira só leitura (`SELECT`); não faça `UPDATE` ou `DELETE` direto.
- Contas de acesso se criam, redefinem e desativam pela tela de gestão da equipe. Para migrações ou o primeiro gestor use `infra/db.ps1` (ele lê o segredo só em memória e nunca o imprime): `.\infra\db.ps1 -Environment preview -Migrate -Execute` (sem `-Execute`, só mostra o plano). Em produção exige também `-AllowProduction`.
- **Nenhum gestor consegue entrar?** Quem vai usar a conta roda, em uma janela própria do PowerShell, `.\infra\db.ps1 -Environment production -AllowProduction -ResetPassword <usuario> -Execute` e digita uma senha temporária (nada aparece na tela). As sessões da conta caem e o sistema pede a senha definitiva na próxima entrada. Se outro gestor ainda entra, use a tela da equipe.
- A prévia só pode ter **contas fictícias** (ADR-002, ADR-010).
- Senha em chat, arquivo versionado ou captura de tela: não. O `.env` está no `.gitignore`.

## 5. Problemas comuns

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| `connection refused` na porta 5433 | O proxy não está rodando, ou outra coisa usa a porta | Reabra o proxy; se a porta estiver ocupada, use `--port 5434` e ajuste a ferramenta |
| `connection refused` na porta 55432 | O Docker do banco local está parado | `docker compose -f docker-compose.dev.yml up -d db` |
| `Caller does not have required permission` no gcloud | Conta errada ou sem papel no projeto | `gcloud auth login` com a conta do cliente; defina `CLOUDSDK_BILLING_QUOTA_PROJECT=app-casa-repouso` |
| Erro de senha | `.env` desatualizado ou senha trocada | Releia o segredo no Secret Manager e atualize a linha do `.env` |
| App local mostra "acesso ainda não está disponível" | `DATABASE_URL` vazia | Use `.tools/start.sh`, que define o banco local |

Mais contexto: [runbook da infraestrutura](README.md), [ADR-010](../.sdd/adr/ADR-010-autenticao-prpria-por-usurio-senha.md) e [ADR-001](../.sdd/adr/ADR-001-aplicacao-unificada-no-cloud-run.md) (backup e restauração).
