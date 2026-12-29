# Infraestrutura de nuvem do NeoNurHome

Roteiro para **subir do zero** a infraestrutura do projeto do cliente no Google Cloud (`app-casa-repouso`, região `southamerica-east1`). A infraestrutura é descrita em código, em dois pontos:

- [`infra/up.ps1`](up.ps1): o orquestrador. Roda as etapas na ordem certa. **Dry-run por padrão**; só `-Execute` cria recursos.
- [`scripts/deploy/provision.ps1`](../scripts/deploy/provision.ps1): as etapas individuais, idempotentes (rodar de novo não duplica nada). A publicação da aplicação fica em [`scripts/deploy/release.sh`](../scripts/deploy/release.sh) e no CI, fora desta pasta de propósito: infra se cria uma vez, publicação acontece o tempo todo.

Toda criação na nuvem exige **autorização expressa do usuário** e conta do cliente. Segredos nunca entram no repositório.

Para **abrir o banco** (local em Docker ou na nuvem pelo proxy, com hostname, portas, usuários e onde está a senha), veja [acesso-ao-banco.md](acesso-ao-banco.md).

## Pré-requisitos

1. **Conta do cliente** logada no gcloud: `casaderepousobelotti@gmail.com` (e não a do desenvolvedor). `gcloud auth login`, escolhendo a conta do cliente; confira com `gcloud auth list` (ela deve estar com `*`). O `up.ps1` recusa executar com outra conta.
2. Papéis da conta do cliente no projeto: dono (ou equivalentes para APIs, IAM, Cloud Run, Artifact Registry, Cloud SQL e Secret Manager) e acesso ao faturamento para a etapa `budget`.
3. gcloud instalado. O `up.ps1` aponta a cota de chamadas para o projeto do cliente (`CLOUDSDK_BILLING_QUOTA_PROJECT`) **só no processo dele**; em comandos manuais, defina a mesma variável se aparecer "Caller does not have required permission to use project …".
4. PowerShell 7 (`pwsh`) ou o Windows PowerShell; rode a partir da raiz do repositório.

## Subir do zero

```powershell
.\infra\up.ps1                    # 1) veja o plano completo (nada é criado)
.\infra\up.ps1 -Execute           # 2) crie tudo, depois de autorizado
```

Variações úteis: `-Steps sql,sql-user` (só banco e segredos), `-SqlTier db-g1-small` (banco maior), `-BudgetAmount 150BRL` (alerta de orçamento), `-IncludeHosting` e `-IncludeDomain` (domínio público; leia o aviso abaixo).

## Etapas, na ordem

| Etapa | O que cria | Custo | Observações |
| --- | --- | --- | --- |
| `apis` | Habilita as APIs (Cloud Run, Artifact Registry, IAM, STS, orçamentos) | — | |
| `registry` | Repositório Docker `neonurhome` e política de limpeza de imagens | Armazenamento mínimo | |
| `identities` | Contas de serviço: `run-preview`, `run-prod` (execução, sem papéis) e `gh-preview-deployer`, `gh-prod-deployer` (GitHub Actions) | — | |
| `federation` | Pool e provedor de identidade do GitHub (sem chave de serviço) | — | Imprime `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER` |
| `preview-service` | Serviço Cloud Run `neonurhome-preview` (casca; o CI publica a imagem real) | Mínimo 0 instâncias | |
| `budget` | Alerta de orçamento (R$ 15, 75 e 150) | — | Só com `-BudgetAmount`; exige acesso ao faturamento |
| `sql` | Cloud SQL `neonurhome-db` (PostgreSQL 17, **edição Enterprise**, zonal, SSD 10 GB, backup diário com 14 cópias, recuperação pontual de 7 dias, proteção contra exclusão), bancos `neonurhome` e `neonurhome_preview`, papéis `cloudsql.client` (produção e prévia) e `cloudsql.viewer` (publicador de produção) | **Cobrado enquanto existir** | Só com `-Execute`, tipo `-SqlTier` (padrão `db-f1-micro`) |
| `sql-user` | Usuários `neonur_app` (produção) e `neonur_preview` (prévia), um por banco, e os segredos `database-url` e `database-url-preview` no Secret Manager, com acesso só da conta de execução correspondente | Centavos | Senha gerada na hora; nunca é exibida nem gravada no repositório |
| `storage` | Buckets privados do Cloud Storage (Firebase Storage, [ADR-011](../.sdd/adr/ADR-011-firebase-storage-no-lugar-cloudflare.md)): `app-casa-repouso-arquivos` (produção) e `app-casa-repouso-arquivos-teste` (prévia e testes), acesso uniforme, acesso público bloqueado, `roles/storage.objectUser` só para a conta de execução correspondente | **Cobrado** (sem franquia gratuita em São Paulo); exige o plano Blaze | Só com `-Execute`. Região por `-StorageLocation` (padrão São Paulo). Versionamento e backup de arquivos ainda a definir |
| `preview-files` | Variáveis `FILES_STORAGE=gcs` e `FILES_BUCKET=app-casa-repouso-arquivos-teste` no `neonurhome-preview` (anexos da 006 com dados fictícios) | — | Só com `-Execute`. **Antes:** aplicar a migração `0002_residents` no banco `neonurhome_preview` (o serviço recusa partir com esquema antigo). A produção não muda: o módulo fica desligado sem `RESIDENTS_ENABLED` |
| `hosting` | Firebase Hosting encaminhando o domínio ao serviço escolhido | — | Opcional. Com `-HostingService neonurhome-preview` o domínio mostra a **prévia** (desvio temporário R-015) |
| `domain` | Domínio `casaderepousobelotti.com.br` e `www` no Hosting | — | Opcional. Imprime os registros DNS a criar |

Bancos separados na mesma instância: produção e prévia nunca compartilham dados, e a prévia só pode ter **contas fictícias** (ADR-002, ADR-010).

## Fora do script (passos manuais ou com outras ferramentas)

1. **Variáveis do GitHub** (`gh variable set` ou pelo site): `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER`, com os valores impressos pela etapa `federation`. O ambiente `production` do repositório também. Mexe no GitHub: só com autorização.
2. **DNS** do domínio: criar os registros que a etapa `domain` imprime, no provedor do domínio.
3. **Migrações e primeiro gestor** no banco da nuvem: use `.\infra\db.ps1 -Environment preview -Migrate -Manager <usuario> -ManagerName "<Nome>" -GeneratePassword` (sobe o proxy, lê o segredo só em memória e mostra a senha temporária uma vez). A produção exige `-AllowProduction`. O texto abaixo descreve o equivalente manual, por Cloud SQL Auth Proxy a partir da máquina do desenvolvedor, usando a senha do segredo (leia-a com `gcloud secrets versions access latest --secret=database-url-preview` só quando for usar, sem colar em histórico ou chat):
   ```powershell
   # com o proxy escutando em 127.0.0.1:5433 e DATABASE_URL apontando para ele
   $env:PYTHONPATH='backend'; python -m app.db.migrate
   python -m app.access.bootstrap create-manager --username <usuario> --name "<Nome>"
   ```
   Se o usuário do banco não puder criar tabelas no esquema `public` (erro de permissão), conceda a ele a posse do banco com o usuário `postgres` do Cloud SQL. Esse caminho ainda não foi exercitado.
4. **Publicação com banco:** `release.sh` lê `CLOUDSQL_INSTANCE=app-casa-repouso:southamerica-east1:neonurhome-db`, `DATABASE_URL_SECRET=database-url`, `ACCESS_ALLOWED_ORIGINS=<domínio e endereço run.app>` e `MIN_INSTANCES=1`, e **recusa mínimo 0 com banco**. O `release.yml` ainda não repassa essas variáveis; acrescentá-las é parte deste passo. A prévia com banco precisa de `--add-cloudsql-instances` e `--set-secrets=DATABASE_URL=database-url-preview:latest` no serviço dela.
5. **Backup e restauração:** o backup automático existe, mas **a restauração nunca foi ensaiada**. Ensaiar antes de qualquer dado real (ADR-001).

## Custos

- O preço oficial do Cloud SQL em São Paulo **não foi verificado** (a página da Google não expôs a tarifa; só há uma estimativa de terceiros, cerca de US$ 38/mês para `db-g1-small`, sem armazenamento, backup e tráfego). `db-f1-micro` custa menos, mas ainda não há valor oficial. Conferir na calculadora oficial antes de seguir, e lembrar do teto de R$ 150/mês do projeto.
- `db-f1-micro` não tem garantia de disponibilidade (SLA) e serve para validar com contas fictícias. Antes de dado real, ampliar a **mesma instância**: `gcloud sql instances patch neonurhome-db --tier=db-g1-small --project=app-casa-repouso` (reinicia a instância).
- A produção com acesso da equipe também exige Cloud Run com ao menos 1 instância pronta (ADR-007), o que soma ao custo.

## Recriar só uma parte

- **Só o banco e os segredos:** `.\infra\up.ps1 -Execute -Steps sql,sql-user`. As etapas verificam o que já existe; segredo existente **não** é recriado (a senha não muda).
- **Trocar a senha de um usuário:** `gcloud sql users set-password <usuário> --instance=neonurhome-db --project=app-casa-repouso` e adicionar uma nova versão do segredo correspondente.
- **Apagar o banco** (destrutivo, não automatizado de propósito): a instância tem proteção contra exclusão. Para apagar, primeiro `gcloud sql instances patch neonurhome-db --no-deletion-protection`, depois `gcloud sql instances delete neonurhome-db`. Os dados e os backups vão junto.

## Estado atual (registrado em 06/12/2026; produção atualizada em 07/12/2026)

Em 07/12/2026 só a linha da produção e do domínio foi reconferida (por `/api/public/version` e pelo registro da Release `47845275013`); as demais linhas são o registro de 06/12/2026 e não foram relidas no gcloud.

| Recurso | Estado |
| --- | --- |
| Projeto `app-casa-repouso` | Ativo; `casaderepousobelotti@gmail.com` é proprietária |
| Cloud Run `neonurhome-preview` | Existe (publicado pelo CI) |
| Alerta de orçamento `NeoNurHome landing 15-75-150` | **Criado**: R$ 150/mês, avisos em R$ 15, R$ 75 e R$ 150; só avisa (não corta a cobrança) |
| Cloud SQL `neonurhome-db` | **Criada e RUNNABLE**: PostgreSQL 17, edição Enterprise, `db-f1-micro`, `southamerica-east1-a`, SSD 10 GB, proteção contra exclusão |
| Bancos | `neonurhome` (produção) e `neonurhome_preview` (prévia), além do `postgres` padrão |
| Buckets de arquivos (Firebase Storage) | **Criados** em São Paulo: `app-casa-repouso-arquivos` (produção) e `app-casa-repouso-arquivos-teste` (prévia e testes). Acesso uniforme, acesso público bloqueado, `roles/storage.objectUser` só para `run-prod` e `run-preview`, respectivamente. Sem versionamento nem política de retenção (backup a definir). Usados pela feature 006: a prévia grava anexos em `app-casa-repouso-arquivos-teste` (etapa `preview-files` executada em 07/12/2026, revisão `neonurhome-preview-00015-7lb`); a produção ainda não usa |
| Usuários do banco e segredos | **Criados**: `neonur_app` e `neonur_preview`; segredos `database-url` e `database-url-preview` (valores nunca exibidos), cada um acessível só pela conta de execução do seu ambiente |
| Migrações e primeiro gestor | **`0002_residents` (006):** aplicada em `neonurhome_preview` em 07/12/2026 (`infra/db.ps1 -Environment preview -Migrate`); **ainda não aplicada em `neonurhome`** (produção): aplicar antes da próxima promoção, mesmo com o módulo desligado. **Prévia:** `0001_access` em `neonurhome_preview` e gestor fictício `gestor.demo`. **Produção:** `0001_access` em `neonurhome` e primeiro gestor real `admin` (senha temporária entregue ao solicitante, troca obrigatória no primeiro acesso) |
| Cloud Run da prévia com banco | **Configurado** (etapa `preview-db`): Cloud SQL, segredo `database-url-preview` e origens autorizadas; o CI publicou a imagem do commit `f398298` e a verificação passou. Login conferido pelo `run.app`, pelo `web.app` e pelo domínio oficial |
| Cloud Run de produção `neonurhome` | **Publicado** em 06/12/2026 (workflow Release, execução `47707054259`): mínimo 1 e máximo 2 instâncias, Cloud SQL `neonurhome-db`, segredo `database-url`, `APP_STAGE=production`, conteúdo `content/belotti.production.json`, imagem inicial `sha256:2ee111a9…` (commit `b0f8ecf`). **Atualizado em 07/12/2026** (Release `47845275013`, revisão `neonurhome-00002-new`, anterior `neonurhome-00001-fq8` com a tag `previous`): imagem `sha256:02be96dc89f08d0745ebce1747e17cdc2d0ff5aeb97aaedccbb30452f6fd310a`, commit `51fe00d` (conteúdo da feature 005) |
| Domínio `casaderepousobelotti.com.br` | **Aponta para a produção** (Firebase Hosting, release `1796594432689000`); o `www` redireciona (301). O desvio R-015 acabou |
| Ensaio de restauração do banco | **Feito** em 06/12/2026 (`infra/restore-drill.ps1`): backup, instância temporária, restauração e conferência (1 migração, 1 conta, eventos iguais ou mais); instância temporária e backup do ensaio apagados |

## Registro das criações

| Data | Recurso | Resultado |
| --- | --- | --- |
| 06/12/2026 | APIs `sqladmin` e `secretmanager` | Habilitadas |
| 06/12/2026 | Instância `neonurhome-db` (`db-f1-micro`, PostgreSQL 17 Enterprise) | Criada, RUNNABLE (a criação levou cerca de 15 minutos) |
| 06/12/2026 | Banco `neonurhome` | Criado |
| 06/12/2026 | Banco `neonurhome_preview` | Criado na segunda execução da etapa `sql` (que também provou a idempotência: instância e banco existentes foram reconhecidos) |
| 06/12/2026 | Papéis `cloudsql.client` (`run-prod`) e `cloudsql.viewer` (`gh-prod-deployer`) | Concedidos |
| 06/12/2026 | APIs `cloudbilling` e `billingbudgets` | Habilitadas (a etapa `budget` agora as habilita sozinha) |
| 06/12/2026 | Orçamento `NeoNurHome landing 15-75-150` (id `cdabe530-ec79-47cd-9715-718684414cc5`, conta de faturamento do projeto) | Criado: R$ 150 por mês, limiares de 10%, 50% e 100% |
| 06/12/2026 | APIs `storage` e `firebasestorage` | Habilitadas |
| 06/12/2026 | Buckets `app-casa-repouso-arquivos` e `app-casa-repouso-arquivos-teste` (`southamerica-east1`, STANDARD, acesso uniforme, prevenção de acesso público) | Criados, com autorização, região, custo e plano Blaze confirmados pelo usuário |
| 06/12/2026 | Papel `storage.objectUser` de `run-prod` no bucket de produção e de `run-preview` no de teste | Concedido |
| 06/12/2026 | Usuários `neonur_app` e `neonur_preview` e segredos `database-url` e `database-url-preview` (etapa `sql-user`) | Criados; primeira execução real da etapa |
| 06/12/2026 | Componente `cloud-sql-proxy` no gcloud do desenvolvedor | Instalado (exigiu `gcloud components copy-bundled-python`, modo não interativo) |
| 06/12/2026 | Migração `0001_access` e gestor `gestor.demo` em `neonurhome_preview` (`infra/db.ps1`) | Aplicados; sem problema de permissão no esquema `public` |
| 06/12/2026 | Papéis `cloudsql.client` para `run-preview` e `cloudsql.viewer` para `gh-preview-deployer` | Concedidos (faltavam na primeira execução da etapa `sql`) |
| 06/12/2026 | Buckets `app-casa-repouso-arquivos` e `-teste` | Ver linhas acima |
| 06/12/2026 | Serviço `neonurhome-preview` ligado ao banco (etapa `preview-db`, revisão `00009`) | Configurado |
| 07/12/2026 | Migração `0002_residents` em `neonurhome_preview`; etapa `preview-files` (revisão `00015-7lb`); push de `fb276dc` para `main`, CI `47905944414` e prévia na revisão `00016-v74` com a 006 | Feito, com autorização do usuário |
| 07/12/2026 | Push de `7aa7fc1` para `main` (007, busca por CEP, e correções da 006); CI `47949591365` e prévia atualizada. Sem migração nem recurso novo; produção inalterada (`51fe00d`) | Feito, com autorização do usuário |
| 10/12/2026 | Migração `0005_care_tasks` (Rotina, feature 012) em `neonurhome_preview` (`infra/db.ps1 -Environment preview -Migrate`); produção sem `0002` a `0005` | Feito, com autorização do usuário |
| 10/12/2026 | Migração `0006_care_task_notes` (observação por horário, feature 013) em `neonurhome_preview` (`infra/db.ps1 -Environment preview -Migrate`, conta do cliente); produção sem `0002` a `0006` | Feito, com autorização do usuário |
| 29/12/2026 | Migração `0010_complementos_registro` (complementos de registro, feature 020) em `neonurhome_preview` (`infra/db.ps1 -Environment preview -Migrate`, conta do cliente); produção sem a `0010` | Feito, com autorização do usuário |
| 29/12/2026 | Migração `0011_reports` (relatório do residente, feature 019) em `neonurhome_preview` (`infra/db.ps1 -Environment preview -Migrate`, conta do cliente); produção sem a `0011` | Feito, com autorização do usuário |
| 06/12/2026 | CI no GitHub (execução `47702939450`, commit `f398298`) | `checks` e `deploy-preview` passaram; imagem `sha256:30d150217bb4c822969d1739169d4a4a7a79c7b6fc3b7a9987b4754ec9220c55` na prévia |
| 06/12/2026 | Ensaio de restauração (`infra/restore-drill.ps1 -Execute`) | Conferido; backup sob demanda e instância temporária apagados |
| 06/12/2026 | Migração `0001_access` em `neonurhome` (produção) | Aplicada por `infra/db.ps1 -Environment production -AllowProduction` |
| 06/12/2026 | Serviço Cloud Run `neonurhome` (produção) | Criado pelo workflow Release (`promote`/`production`); gate aprovou, `verify-release` ok |
| 06/12/2026 | Primeiro gestor real `admin` em `neonurhome` | Criado com senha temporária gerada, mostrada uma vez; troca obrigatória |
| 06/12/2026 | Firebase Hosting do domínio oficial | Aponta para o serviço de produção `neonurhome` (`up.ps1 -Steps hosting -HostingService neonurhome`) |
| 07/12/2026 | Release `promote`/`production` (execução `47845275013`) com o conteúdo da 005 | `release-gate: ok`, revisão `neonurhome-00002-new` sem tráfego, `verify-release: ok`, tráfego 100% na nova; `neonurhome-00001-fq8` marcada `previous` |
