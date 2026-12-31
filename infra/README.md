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

Variações úteis: `-Steps sql,sql-user` (só banco e segredos), `-SqlTier db-g1-small` (banco maior), `-BudgetAmount 220BRL` (alerta de orçamento), `-IncludeHosting` e `-IncludeDomain` (domínio público; leia o aviso abaixo).

## Etapas, na ordem

| Etapa | O que cria | Custo | Observações |
| --- | --- | --- | --- |
| `apis` | Habilita as APIs (Cloud Run, Artifact Registry, IAM, STS, orçamentos) | — | |
| `registry` | Repositório Docker `neonurhome` e política de limpeza de imagens | Armazenamento mínimo | |
| `identities` | Contas de serviço: `run-preview`, `run-prod` (execução, sem papéis) e `gh-preview-deployer`, `gh-prod-deployer` (GitHub Actions) | — | |
| `federation` | Pool e provedor de identidade do GitHub (sem chave de serviço) | — | Imprime `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER` |
| `preview-service` | Serviço Cloud Run `neonurhome-preview` (casca; o CI publica a imagem real) | Mínimo 0 instâncias | |
| `budget` | Alerta de orçamento, com avisos em 50%, 80% e 100% do valor | — | Só com `-Execute` e `-BudgetAmount` (ex.: `220BRL`); exige acesso ao faturamento. Atualiza o orçamento existente em vez de criar outro. Só avisa: não corta a cobrança |
| `sql` | Cloud SQL `neonurhome-db` (PostgreSQL 17, **edição Enterprise**, zonal, SSD 10 GB, backup diário com 30 cópias, recuperação pontual de 7 dias, proteção contra exclusão), bancos `neonurhome` e `neonurhome_preview`, papéis `cloudsql.client` (produção e prévia) e `cloudsql.viewer` (publicador de produção) | **Cobrado enquanto existir** | Só com `-Execute`, tipo `-SqlTier` (padrão `db-f1-micro`) |
| `sql-user` | Usuários `neonur_app` (produção) e `neonur_preview` (prévia), um por banco, e os segredos `database-url` e `database-url-preview` no Secret Manager, com acesso só da conta de execução correspondente | Centavos | Senha gerada na hora; nunca é exibida nem gravada no repositório |
| `storage` | Buckets privados do Cloud Storage (Firebase Storage, [ADR-011](../.sdd/adr/ADR-011-firebase-storage-no-lugar-cloudflare.md)): `app-casa-repouso-arquivos` (produção) e `app-casa-repouso-arquivos-teste` (prévia e testes), acesso uniforme, acesso público bloqueado, `roles/storage.objectUser` só para a conta de execução correspondente | **Cobrado** (sem franquia gratuita em São Paulo); exige o plano Blaze | Só com `-Execute`. Região por `-StorageLocation` (padrão São Paulo). A cópia diária é a etapa `backup` |
| `preview-files` | Variáveis `FILES_STORAGE=gcs` e `FILES_BUCKET=app-casa-repouso-arquivos-teste` no `neonurhome-preview` (anexos da 006 com dados fictícios) | — | Só com `-Execute`. **Antes:** aplicar a migração `0002_residents` no banco `neonurhome_preview` (o serviço recusa partir com esquema antigo). A produção não muda: o módulo fica desligado sem `RESIDENTS_ENABLED` |
| `sql-retention` | 30 cópias diárias do banco numa instância que já existe; a volta a um horário exato segue em 7 dias | Armazenamento das cópias a mais | Só com `-Execute`. Confere o resultado e falha se não ficou como o esperado |
| `backup` | Cópia diária dos arquivos: dois cofres (`…-arquivos-copia` e `…-arquivos-teste-copia`), as identidades `run-backup` e `run-backup-preview`, os jobs `neonurhome-backup`, `neonurhome-backup-preview` e `neonurhome-backup-check`, os agendamentos e a tag de imagem `prod-backup` | Armazenamento e poucos minutos de execução por dia | Só com `-Execute`, **depois** de a prévia ter imagem publicada. Ver "Cópia dos arquivos e avisos" |
| `monitoring` | Avisos por e-mail: cópia com problema, conferência que não rodou e sistema fora do ar | Zero até 31/08/2027; depois, cerca de US$ 1 por mês | Só com `-Execute` e `-AlertEmail`. O endereço não vai para o repositório |
| `hosting` | Firebase Hosting encaminhando o domínio ao serviço escolhido | — | Opcional. Com `-HostingService neonurhome-preview` o domínio mostra a **prévia** (desvio temporário R-015) |
| `domain` | Domínio `casaderepousobelotti.com.br` e `www` no Hosting | — | Opcional. Imprime os registros DNS a criar |

Bancos separados na mesma instância: produção e prévia nunca compartilham dados, e a prévia só pode ter **contas fictícias** (ADR-002, ADR-010).

## Fora do script (passos manuais ou com outras ferramentas)

1. **Variáveis do GitHub** (`gh variable set` ou pelo site): `GCP_WIF_PROVIDER`, `GCP_PREVIEW_DEPLOYER` e `GCP_PROD_DEPLOYER`, com os valores impressos pela etapa `federation`. O ambiente `production` do repositório também. Mexe no GitHub: só com autorização.
2. **DNS** do domínio: criar os registros que a etapa `domain` imprime, no provedor do domínio.
3. **Migrações e primeiro gestor** no banco da nuvem: use `.\infra\db.ps1 -Environment preview -Migrate -Manager <usuario> -ManagerName "<Nome>" -GeneratePassword -Execute` (sem `-Execute` só mostra o plano; sobe o proxy, lê o segredo só em memória e mostra a senha temporária uma vez). A produção exige `-AllowProduction`. O texto abaixo descreve o equivalente manual, por Cloud SQL Auth Proxy a partir da máquina do desenvolvedor, usando a senha do segredo (leia-a com `gcloud secrets versions access latest --secret=database-url-preview` só quando for usar, sem colar em histórico ou chat):
   ```powershell
   # com o proxy escutando em 127.0.0.1:5433 e DATABASE_URL apontando para ele
   $env:PYTHONPATH='backend'; python -m app.db.migrate
   python -m app.access.bootstrap create-manager --username <usuario> --name "<Nome>"
   ```
   Se o usuário do banco não puder criar tabelas no esquema `public` (erro de permissão), conceda a ele a posse do banco com o usuário `postgres` do Cloud SQL. Esse caminho ainda não foi exercitado.
4. **Publicação com banco:** `release.sh` lê `CLOUDSQL_INSTANCE=app-casa-repouso:southamerica-east1:neonurhome-db`, `DATABASE_URL_SECRET=database-url`, `ACCESS_ALLOWED_ORIGINS=<domínio e endereço run.app>` e `MIN_INSTANCES=1`, e **recusa mínimo 0 com banco**. O `release.yml` ainda não repassa essas variáveis; acrescentá-las é parte deste passo. A prévia com banco precisa de `--add-cloudsql-instances` e `--set-secrets=DATABASE_URL=database-url-preview:latest` no serviço dela.
5. **Teste de restauração:** o do banco foi feito em 06/12/2026. O teste conjunto, de banco e arquivos, é `infra/restore-drill.ps1` e precisa ser aprovado antes do primeiro dado real (ADR-001). Ver a seção seguinte.

## Cópia dos arquivos e avisos

O banco tem o backup automático do Cloud SQL. Os arquivos dos residentes (fotos, documentos e receitas) são copiados todos os dias para um **cofre** separado, que o sistema não alcança.

| Horário (São Paulo) | O que roda |
| --- | --- |
| por volta de 00:00 | Backup automático do banco |
| 03:00 | `neonurhome-backup` e `neonurhome-backup-preview`: copiam o que é novo e conferem o cofre |
| 05:00 e 17:00 | `neonurhome-backup-check`: confere se as duas proteções da produção estão em dia |

**Ordem para ligar** (cada passo com autorização): `sql-retention`, `backup`, uma execução de cada cópia (`gcloud run jobs execute <job> --region=southamerica-east1 --project=app-casa-repouso --wait`) e `monitoring`.

- **Nunca** dar a `run-prod` ou `run-preview` um papel em um cofre: um erro do sistema passaria a poder apagar as cópias.
- Os jobs usam uma imagem fixa e **não** mudam com a publicação. Para mudar, rode de novo a etapa `backup` (com `-BackupDigest` ou com a imagem da prévia) e refaça o teste de restauração.
- Se a conta de serviço acabou de nascer, a primeira execução pode falhar ao dar o papel. Rode a etapa outra vez: ela não duplica nada.
- Um arquivo apagado no sistema continua no cofre por cerca de 31 dias.

### O que fazer com cada aviso

O registro do job diz a causa em `event`: `gcloud logging read 'resource.type="cloud_run_job" AND severity>=ERROR' --project=app-casa-repouso --freshness=1d --format="value(timestamp,jsonPayload.event)"`.

| Aviso | Causa em `event` | O que fazer |
| --- | --- | --- |
| Cópia com problema | `backup-incomplete`, `backup-failed` | Se houver um `backup-complete` logo depois, a nova tentativa resolveu. Senão, executar o job à mão |
| | `files-backup-late` | A cópia das 03:00 não rodou: ver o agendamento e executar o job à mão |
| | `database-backup-late` | Ver os backups do Cloud SQL no console; fazer um à mão até entender a causa |
| | `restore-drill-due` | Refazer o teste de restauração. Avisa às segundas-feiras, até ser aprovado |
| Conferência não rodou | — | Ver o agendamento `neonurhome-backup-check` e executar o job à mão |
| Sistema fora do ar | — | Ver o Cloud Run `neonurhome` e o Firebase Hosting; se foi uma publicação, voltar pelo workflow `Release` (`rollback`) |

### Teste de restauração

```powershell
.\infra\restore-drill.ps1                                                       # só mostra o plano
.\infra\restore-drill.ps1 -Environment production -AllowProduction -Execute     # com autorização
```

- **Quando:** antes do primeiro dado real, a cada 3 meses e depois de mudança importante no banco ou nas cópias.
- **O que prova:** o último backup automático volta em uma instância separada, os registros anteriores a ele estão inteiros, e todo arquivo citado no banco existe, com o mesmo conteúdo, e abre. Precisa terminar em até 4 horas.
- **Depois:** o script apaga o que criou. Se aparecer `NÃO APAGADO`, apagar à mão na hora: é uma cópia dos dados e custa por hora.
- Copiar o resultado (só números) para a evidência da feature.

### Teste de capacidade

```powershell
.\infra\load-test.ps1             # só mostra o plano
.\infra\load-test.ps1 -Execute    # com autorização; cerca de 1 hora, custa centavos
```

- **O que prova:** 10 pessoas ao mesmo tempo, com 30 residentes e um ano de registros fictícios, no mesmo tamanho de banco e de sistema da produção. Aprova com 95% das ações em até 2 segundos, PDF de um mês em até 10 segundos e nenhuma falha.
- **Não toca** na instância da produção e da prévia: cria banco, serviço e segredo temporários e apaga tudo no fim. Se aparecer `NÃO APAGADO`, apagar à mão na hora.
- **Reprovou:** a publicação para até a decisão do usuário. Nada é ampliado sozinho.
- **Ensaio no computador** (não vale como aprovação): criar o banco local `neonur_capacity`, rodar `scripts/dev/capacity_seed.py`, subir o sistema com esse banco e rodar `scripts/dev/capacity_test.py --url http://127.0.0.1:<porta> --warmup 0.15 --minutes 0.75`. A semente **apaga** esse banco e recusa qualquer outro nome.

### Restaurar de verdade

Só depois de decidido com a casa, porque o que foi registrado depois do backup se perde.

1. **Parar o uso** do sistema e avisar a equipe, que volta ao papel.
2. **Backup sob demanda do estado atual**, mesmo estragado: `gcloud sql backups create --instance=neonurhome-db --project=app-casa-repouso`.
3. **Só alguns arquivos sumiram e o banco está bom:** não mexer no banco. Recuperar em um bucket novo e vazio e copiar de volta só o que falta (passo 5).
4. **Banco:** restaurar em uma instância **nova**, nunca por cima, e conferir. Para um horário exato dos últimos 7 dias: `gcloud sql instances clone neonurhome-db <nova> --point-in-time=<instante em UTC> --project=app-casa-repouso`. Para um dia mais antigo: `gcloud sql backups restore <id> --restore-instance=<nova> --backup-instance=neonurhome-db`. A instância guarda também o banco da prévia: ele volta junto.
5. **Arquivos:** com o proxy na instância nova, listar as chaves citadas e recuperá-las em um bucket vazio. As chaves citam residentes: não gravar em arquivo nem colar em conversa.
   ```powershell
   $env:PYTHONPATH='backend'; $env:BACKUP_SOURCE='app-casa-repouso-arquivos'; $env:BACKUP_VAULT='app-casa-repouso-arquivos-copia'
   $env:BACKUP_ACCESS_TOKEN = gcloud auth print-access-token   # vale cerca de 1 hora
   # <chaves> = saída da consulta de .sdd/specs/021-preparacao-dados-reais/logic/backup.md §4
   <chaves> | .\.venv\Scripts\python.exe -m app.backup restore --at <início do backup, com fuso> --target <bucket novo> --keys-stdin
   gcloud storage cp --recursive --no-clobber "gs://<bucket novo>/residents" gs://app-casa-repouso-arquivos/
   ```
6. **Apontar a produção** para a instância nova: `CLOUDSQL_INSTANCE` no `release.yml`, o segredo `database-url` e as etapas que citam `neonurhome-db`. Publicar e conferir entrada, um residente e uma foto antes de liberar.
7. **Apagar** o que sobrou de temporário e registrar o que se perdeu, para a casa completar pelo papel.

## Custos

- O preço oficial do Cloud SQL em São Paulo **não foi verificado** (a página da Google não expôs a tarifa; só há uma estimativa de terceiros, cerca de US$ 38/mês para `db-g1-small`, sem armazenamento, backup e tráfego). `db-f1-micro` custa menos, mas ainda não há valor oficial. Conferir na calculadora oficial antes de seguir, e lembrar do teto de R$ 220/mês do projeto (ADR-001, 30/12/2026, sujeito à concordância da casa).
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
| Migrações e primeiro gestor | **`0002_residents` (006):** aplicada em `neonurhome_preview` em 07/12/2026 (`infra/db.ps1 -Environment preview -Migrate`); em `neonurhome` (produção), `0002` a `0011` aplicadas em 31/12/2026. **Prévia:** `0001_access` em `neonurhome_preview` e gestor fictício `gestor.demo`. **Produção:** `0001_access` em `neonurhome` e primeiro gestor real `admin` (senha temporária entregue ao solicitante, troca obrigatória no primeiro acesso) |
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
| 31/12/2026 | Ensaio de restauração com a prévia (`infra/restore-drill.ps1 -Environment preview -Execute`) | Aprovado, com autorização do usuário: 5 de 5 arquivos, 21 minutos; temporários apagados |
| 31/12/2026 | Teste de capacidade (`infra/load-test.ps1 -Execute`) | Aprovado, com autorização do usuário; temporários apagados. Números na `evidence.md` da 021 |
| 31/12/2026 | Migrações `0002` a `0011` em `neonurhome` (produção) | Aplicadas **por engano, sem autorização e sem o backup prévio**; `db.ps1` não tinha simulação. Site no ar o tempo todo em que foi consultado. O usuário decidiu manter; backup sob demanda feito depois. `db.ps1` agora exige `-Execute` |
| 31/12/2026 | Release `promote`, `rollback` e `promote` em `production` (`52952024722`, `52952310649`, `52952550419`) | Produção em `93690f8` com os cinco módulos; volta em 77 s; autorizado pelo usuário |
| 31/12/2026 | Orçamento `NeoNurHome infraestrutura` (`provision.ps1 -Step budget -BudgetAmount 220BRL -Execute`) | R$ 220 por mês, avisos em 50%, 80% e 100%; antes R$ 150; autorizado pelo usuário |
| 06/12/2026 | CI no GitHub (execução `47702939450`, commit `f398298`) | `checks` e `deploy-preview` passaram; imagem `sha256:30d150217bb4c822969d1739169d4a4a7a79c7b6fc3b7a9987b4754ec9220c55` na prévia |
| 06/12/2026 | Ensaio de restauração (`infra/restore-drill.ps1 -Execute`) | Conferido; backup sob demanda e instância temporária apagados |
| 06/12/2026 | Migração `0001_access` em `neonurhome` (produção) | Aplicada por `infra/db.ps1 -Environment production -AllowProduction` |
| 06/12/2026 | Serviço Cloud Run `neonurhome` (produção) | Criado pelo workflow Release (`promote`/`production`); gate aprovou, `verify-release` ok |
| 06/12/2026 | Primeiro gestor real `admin` em `neonurhome` | Criado com senha temporária gerada, mostrada uma vez; troca obrigatória |
| 06/12/2026 | Firebase Hosting do domínio oficial | Aponta para o serviço de produção `neonurhome` (`up.ps1 -Steps hosting -HostingService neonurhome`) |
| 07/12/2026 | Release `promote`/`production` (execução `47845275013`) com o conteúdo da 005 | `release-gate: ok`, revisão `neonurhome-00002-new` sem tráfego, `verify-release: ok`, tráfego 100% na nova; `neonurhome-00001-fq8` marcada `previous` |
