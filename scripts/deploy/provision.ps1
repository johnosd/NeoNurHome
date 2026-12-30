<#
.SYNOPSIS
  Provisiona, por etapas idempotentes, os recursos de nuvem da 002-deploy-landing.

.DESCRIPTION
  Cada etapa cria recurso cobrável ou concede permissão e DEVE ser executada somente após
  autorização explícita do usuário (FR-015). Rode antes com -DryRun para ver os comandos.
  Projeto e região são sempre explícitos: o projeto ativo do gcloud local é outro.
  Reexecutar uma etapa não duplica recursos: tudo é descrito antes de ser criado.

.EXAMPLE
  .\scripts\deploy\provision.ps1 -Step apis -DryRun
  .\scripts\deploy\provision.ps1 -Step identities
  .\scripts\deploy\provision.ps1 -Step budget -BudgetAmount 220BRL -Execute
  .\scripts\deploy\provision.ps1 -Step backup -Execute
  .\scripts\deploy\provision.ps1 -Step monitoring -AlertEmail <e-mail> -Execute
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('apis', 'registry', 'identities', 'federation', 'preview-service', 'budget', 'hosting', 'domain', 'sql', 'sql-user', 'storage', 'preview-db', 'preview-files', 'sql-retention', 'backup', 'monitoring')]
    [string]$Step,
    [switch]$DryRun,
    [string]$BudgetAmount,
    # Etapa hosting: serviço que recebe o domínio. neonurhome-preview só como desvio
    # temporário (R-015); o destino definitivo é a produção.
    [ValidateSet('neonurhome', 'neonurhome-preview')]
    [string]$HostingService = 'neonurhome',
    # Etapa sql (feature 004, ADR-010): cria o PostgreSQL do acesso da equipe. Cobrável e fora
    # do escopo da implementação: SEMPRE em dry-run, a menos que -Execute seja informado depois
    # de autorização expressa do usuário (custo, versão e região apresentados antes; R-004).
    [switch]$Execute,
    [string]$SqlInstance = 'neonurhome-db',
    # Edição Enterprise explícita: a partir da versão 16 o Cloud SQL assume Enterprise Plus
    # (mais cara) quando a edição não é informada.
    [ValidateSet('ENTERPRISE')]
    [string]$SqlEdition = 'ENTERPRISE',
    [ValidatePattern('^POSTGRES_(1[2-8])$')]
    [string]$SqlVersion = 'POSTGRES_17',
    [string]$SqlRegion = 'southamerica-east1',
    # Etapa storage (ADR-011): região dos buckets de arquivos. São Paulo por padrão; os EUA
    # (franquia gratuita do Firebase) implicam transferência internacional de dados de saúde.
    [string]$StorageLocation = 'southamerica-east1',
    # db-f1-micro (núcleo compartilhado, sem SLA) basta para validar com contas fictícias e
    # cabe no teto de R$ 150/mês; antes de dado real, ampliar a MESMA instância (por exemplo
    # para db-g1-small) com: gcloud sql instances patch <instância> --tier=db-g1-small.
    [string]$SqlTier = 'db-f1-micro',
    # Etapa backup (021): imagem dos jobs. Vazio = a que a prévia serve agora.
    [ValidatePattern('^(sha256:[0-9a-f]{64})?$')]
    [string]$BackupDigest = '',
    # Etapa monitoring (021): quem recebe os avisos. Informado na hora; nunca vai ao repositório.
    [string]$AlertEmail
)
$ErrorActionPreference = 'Stop'

# Estas etapas nunca executam sem -Execute: sem ele, é dry-run mesmo que -DryRun não tenha sido dado.
if ($Step -in @('sql', 'sql-user', 'storage', 'preview-files', 'budget', 'sql-retention', 'backup', 'monitoring') -and -not $Execute) { $DryRun = [System.Management.Automation.SwitchParameter]::new($true) }

$Project = 'app-casa-repouso'
$ProjectNumber = '762771043920'
$Region = 'southamerica-east1'
$Registry = 'neonurhome'
$GitHubRepo = 'johnosd/NeoNurHome'
$GitHubOwnerId = '22200130'
# O repositório usa o "immutable subject" do OIDC do GitHub (sub com ids numéricos de dono e
# repositório): gh api repos/johnosd/NeoNurHome/actions/oidc/customization/sub
$GitHubSubjectPrefix = 'repo:johnosd@22200130/NeoNurHome@1484821588'
$Pool = 'github'
$Provider = 'neonurhome-repo'
$PreviewService = 'neonurhome-preview'
$Sa = @{
    RunPreview      = "run-preview@$Project.iam.gserviceaccount.com"
    RunProd         = "run-prod@$Project.iam.gserviceaccount.com"
    PreviewDeployer = "gh-preview-deployer@$Project.iam.gserviceaccount.com"
    ProdDeployer    = "gh-prod-deployer@$Project.iam.gserviceaccount.com"
    Backup          = "run-backup@$Project.iam.gserviceaccount.com"
    BackupPreview   = "run-backup-preview@$Project.iam.gserviceaccount.com"
}
$PoolResource = "projects/$ProjectNumber/locations/global/workloadIdentityPools/$Pool"
$Common = @("--project=$Project")

function Invoke-Gcloud([string[]]$Arguments) {
    $printable = ($Arguments | ForEach-Object { if ($_ -match '\s') { "'$_'" } else { $_ } }) -join ' '
    if ($DryRun) { Write-Output "[dry-run] gcloud $printable"; return }
    Write-Output "> gcloud $printable"
    & gcloud @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Falha em: gcloud $printable" }
}

function Test-Gcloud([string[]]$Arguments) {
    & gcloud @Arguments *> $null
    return ($LASTEXITCODE -eq 0)
}

function Confirm-ServiceAccount([string]$Email, [string]$DisplayName) {
    if (Test-Gcloud (@('iam', 'service-accounts', 'describe', $Email) + $Common)) {
        Write-Output "já existe: $Email"
        return
    }
    $name = $Email.Split('@')[0]
    Invoke-Gcloud (@('iam', 'service-accounts', 'create', $name, "--display-name=$DisplayName") + $Common)
}

# R-014: o mapeamento de domínio do Cloud Run não existe em southamerica-east1; o domínio
# oficial entra pelo Firebase Hosting (site padrão), que só encaminha ao serviço de produção.
$HostingSite = $Project
$HostingApi = 'https://firebasehosting.googleapis.com/v1beta1'
$Domain = 'casaderepousobelotti.com.br'

function Invoke-Hosting([string]$Method, [string]$Path, $Body) {
    $printable = "$Method $Path"
    if ($DryRun -and $Method -ne 'GET') { Write-Output "[dry-run] hosting $printable"; return }
    $headers = @{ Authorization = "Bearer $(gcloud auth print-access-token)"; 'x-goog-user-project' = $Project }
    $arguments = @{ Method = $Method; Uri = "$HostingApi/$Path"; Headers = $headers; ContentType = 'application/json' }
    if ($null -ne $Body) { $arguments.Body = ($Body | ConvertTo-Json -Depth 10 -Compress) }
    if ($Method -ne 'GET') { Write-Output "> hosting $printable" | Out-Host }
    return Invoke-RestMethod @arguments
}

function Show-DomainRecords([string]$Name) {
    $current = Invoke-Hosting GET "projects/$Project/sites/$HostingSite/customDomains/$Name"
    Write-Output "== $Name (host: $($current.hostState); dono: $($current.ownershipState); certificado: $($current.cert.state))"
    foreach ($set in $current.requiredDnsUpdates.desired) {
        foreach ($record in $set.records) {
            Write-Output ("{0,-6} {1,-45} {2}  [{3}]" -f $record.type, $set.domainName, $record.rdata, $record.requiredAction)
        }
    }
    foreach ($set in $current.requiredDnsUpdates.discovered) {
        foreach ($record in $set.records) {
            if ($record.requiredAction -eq 'REMOVE') {
                Write-Output ("REMOVER {0,-6} {1,-45} {2}" -f $record.type, $set.domainName, $record.rdata)
            }
        }
    }
}

function Grant-OnServiceAccount([string]$Target, [string]$Member, [string]$Role) {
    Invoke-Gcloud (@('iam', 'service-accounts', 'add-iam-policy-binding', $Target,
            "--member=$Member", "--role=$Role", '--condition=None', '--quiet') + $Common)
}

# Avisos (021) pela API: o canal de e-mail exigiria o componente beta do gcloud, e os filtros têm
# aspas, que se perdem ao passar pelo gcloud.cmd do Windows.
$MonitoringApi = "https://monitoring.googleapis.com/v3/projects/$Project"
$LoggingApi = "https://logging.googleapis.com/v2/projects/$Project"

function Invoke-Monitoring([string]$Method, [string]$Path, $Body, [string]$Api = $MonitoringApi) {
    $headers = @{ Authorization = "Bearer $(gcloud auth print-access-token)"; 'x-goog-user-project' = $Project }
    $arguments = @{ Method = $Method; Uri = "$Api/$Path"; Headers = $headers; ContentType = 'application/json; charset=utf-8' }
    if ($null -ne $Body) { $arguments.Body = ($Body | ConvertTo-Json -Depth 12 -Compress) }
    return Invoke-RestMethod @arguments
}

# Cria a política ou a deixa igual ao script, achando pelo nome.
function Set-AlertPolicy($Policy) {
    if ($DryRun) {
        Write-Output "[dry-run] política de aviso '$($Policy.displayName)':"
        Write-Output ($Policy | ConvertTo-Json -Depth 12)
        return
    }
    $all = Invoke-Monitoring GET 'alertPolicies?pageSize=500'
    $same = @($all.alertPolicies | Where-Object { $_.displayName -eq $Policy.displayName })
    if ($same.Count -gt 1) { throw "Há mais de uma política '$($Policy.displayName)': conferir no console." }
    # Uma métrica recém-criada leva alguns minutos para ser aceita em uma política (404).
    foreach ($attempt in 1..20) {
        try {
            if ($same) {
                $id = $same[0].name.Split('/')[-1]
                $null = Invoke-Monitoring PATCH "alertPolicies/$id" $Policy
            } else {
                $null = Invoke-Monitoring POST 'alertPolicies' $Policy
            }
            break
        } catch {
            if ($attempt -eq 20 -or [int]$_.Exception.Response.StatusCode -ne 404) { throw }
            Write-Output '   métrica ainda não disponível; nova tentativa em 30 s'
            Start-Sleep -Seconds 30
        }
    }
    Write-Output "política pronta: $($Policy.displayName)"
}

switch ($Step) {
    'apis' {
        Invoke-Gcloud (@('services', 'enable', 'run.googleapis.com', 'artifactregistry.googleapis.com',
                'iam.googleapis.com', 'iamcredentials.googleapis.com', 'sts.googleapis.com',
                'billingbudgets.googleapis.com') + $Common)
    }
    'registry' {
        if (Test-Gcloud (@('artifacts', 'repositories', 'describe', $Registry, "--location=$Region") + $Common)) {
            Write-Output "já existe: repositório $Registry"
        } else {
            Invoke-Gcloud (@('artifacts', 'repositories', 'create', $Registry, '--repository-format=docker',
                    "--location=$Region", '--description=Imagens da aplicação NeoNurHome') + $Common)
        }
        # Ativa desde a T018 (05/12/2026), depois que a tag preview passou a ser movida pelo CI (R-013).
        $policy = Join-Path $PSScriptRoot 'registry-cleanup-policy.json'
        Invoke-Gcloud (@('artifacts', 'repositories', 'set-cleanup-policies', $Registry,
                "--location=$Region", "--policy=$policy", '--no-dry-run') + $Common)
    }
    'identities' {
        Confirm-ServiceAccount $Sa.RunPreview 'Execução da prévia (sem papéis)'
        Confirm-ServiceAccount $Sa.RunProd 'Execução da produção e do ensaio (sem papéis)'
        Confirm-ServiceAccount $Sa.PreviewDeployer 'GitHub Actions: publicação da prévia'
        Confirm-ServiceAccount $Sa.ProdDeployer 'GitHub Actions: promoção e retorno'
        # R-013: mover as tags preview/prod/prod-previous exige artifactregistry.tags.delete,
        # ausente em writer; repoAdmin restrito a ESTE repositório.
        foreach ($deployer in @($Sa.PreviewDeployer, $Sa.ProdDeployer)) {
            Invoke-Gcloud (@('artifacts', 'repositories', 'add-iam-policy-binding', $Registry,
                    "--location=$Region", "--member=serviceAccount:$deployer",
                    '--role=roles/artifactregistry.repoAdmin') + $Common)
            if (-not $DryRun) {
                & gcloud artifacts repositories remove-iam-policy-binding $Registry "--location=$Region" `
                    "--member=serviceAccount:$deployer" '--role=roles/artifactregistry.writer' @Common *> $null
            }
        }
        Grant-OnServiceAccount $Sa.RunPreview "serviceAccount:$($Sa.PreviewDeployer)" 'roles/iam.serviceAccountUser'
        Grant-OnServiceAccount $Sa.RunProd "serviceAccount:$($Sa.ProdDeployer)" 'roles/iam.serviceAccountUser'
        # R-008: tornar público na criação exige run.services.setIamPolicy (só em run.admin).
        # Identidade usável apenas pelo ambiente GitHub "production" (ver etapa federation).
        Invoke-Gcloud (@('projects', 'add-iam-policy-binding', $Project,
                "--member=serviceAccount:$($Sa.ProdDeployer)", '--role=roles/run.admin',
                '--condition=None', '--quiet'))
    }
    'federation' {
        if (Test-Gcloud (@('iam', 'workload-identity-pools', 'describe', $Pool, '--location=global') + $Common)) {
            Write-Output "já existe: pool $Pool"
        } else {
            Invoke-Gcloud (@('iam', 'workload-identity-pools', 'create', $Pool, '--location=global',
                    '--display-name=GitHub Actions') + $Common)
        }
        if (Test-Gcloud (@('iam', 'workload-identity-pools', 'providers', 'describe', $Provider,
                    '--location=global', "--workload-identity-pool=$Pool") + $Common)) {
            Write-Output "já existe: provider $Provider"
        } else {
            # R-002: repositório público; a condição restringe dono (id numérico) e repositório.
            Invoke-Gcloud (@('iam', 'workload-identity-pools', 'providers', 'create-oidc', $Provider,
                    '--location=global', "--workload-identity-pool=$Pool",
                    '--display-name=NeoNurHome no GitHub',
                    '--issuer-uri=https://token.actions.githubusercontent.com',
                    '--attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_owner_id=assertion.repository_owner_id',
                    "--attribute-condition=assertion.repository_owner_id=='$GitHubOwnerId' && assertion.repository=='$GitHubRepo'") + $Common)
        }
        Grant-OnServiceAccount $Sa.PreviewDeployer "principal://iam.googleapis.com/$PoolResource/subject/${GitHubSubjectPrefix}:ref:refs/heads/main" 'roles/iam.workloadIdentityUser'
        Grant-OnServiceAccount $Sa.ProdDeployer "principal://iam.googleapis.com/$PoolResource/subject/${GitHubSubjectPrefix}:environment:production" 'roles/iam.workloadIdentityUser'
        Write-Output "GCP_WIF_PROVIDER=$PoolResource/providers/$Provider"
        Write-Output "GCP_PREVIEW_DEPLOYER=$($Sa.PreviewDeployer)"
        Write-Output "GCP_PROD_DEPLOYER=$($Sa.ProdDeployer)"
    }
    'preview-service' {
        $regionArg = "--region=$Region"
        if (Test-Gcloud (@('run', 'services', 'describe', $PreviewService, $regionArg) + $Common)) {
            Write-Output "já existe: serviço $PreviewService"
        } else {
            # Casca com a imagem pública de exemplo; o CI substitui pela imagem real por digest.
            Invoke-Gcloud (@('run', 'deploy', $PreviewService, $regionArg,
                    '--image=us-docker.pkg.dev/cloudrun/container/hello',
                    "--service-account=$($Sa.RunPreview)", '--no-invoker-iam-check',
                    '--min-instances=0', '--max-instances=2', '--memory=512Mi', '--cpu=1',
                    '--set-env-vars=APP_STAGE=preview') + $Common)
        }
        Invoke-Gcloud (@('run', 'services', 'add-iam-policy-binding', $PreviewService, $regionArg,
                "--member=serviceAccount:$($Sa.PreviewDeployer)", '--role=roles/run.developer') + $Common)
    }
    'hosting' {
        # Sem arquivos estáticos: tudo vai ao serviço escolhido (padrão: produção). O Hosting
        # recusa um serviço inexistente, então a produção só entra após a primeira promoção.
        $config = @{ rewrites = @(@{ glob = '**'; run = @{ serviceId = $HostingService; region = $Region } }) }
        $live = Invoke-Hosting GET "sites/$HostingSite/releases?pageSize=1"
        $liveRun = $live.releases | Select-Object -First 1 | ForEach-Object { $_.version.config.rewrites[0].run }
        if ($liveRun -and $liveRun.serviceId -eq $HostingService -and $liveRun.region -eq $Region) {
            Write-Output "já existe: Hosting encaminhando para $HostingService ($Region)"
            break
        }
        $version = Invoke-Hosting POST "sites/$HostingSite/versions" @{ config = $config }
        if ($DryRun) { break }
        $null = Invoke-Hosting PATCH "$($version.name)?update_mask=status" @{ status = 'FINALIZED' }
        $release = Invoke-Hosting POST "sites/$HostingSite/releases?versionName=$($version.name)" $null
        Write-Output "release: $($release.name)"
    }
    'domain' {
        # O domínio sem www é o principal; o www redireciona para ele.
        foreach ($entry in @(@{ Name = $Domain; Body = @{} }, @{ Name = "www.$Domain"; Body = @{ redirectTarget = $Domain } })) {
            $exists = $true
            try { $null = Invoke-Hosting GET "projects/$Project/sites/$HostingSite/customDomains/$($entry.Name)" }
            catch { $exists = $false }
            if ($exists) { Write-Output "já existe: domínio $($entry.Name)" }
            else {
                $null = Invoke-Hosting POST "projects/$Project/sites/$HostingSite/customDomains?customDomainId=$($entry.Name)" $entry.Body
            }
        }
        if (-not $DryRun) {
            Start-Sleep -Seconds 5
            Show-DomainRecords $Domain
            Show-DomainRecords "www.$Domain"
        }
    }
    'budget' {
        # Ler a conta de faturamento do projeto e criar o orçamento exige estas duas APIs.
        # Um orçamento só avisa: não corta a cobrança.
        Invoke-Gcloud (@('services', 'enable', 'cloudbilling.googleapis.com', 'billingbudgets.googleapis.com') + $Common)
        if ($BudgetAmount -notmatch '^\d+[A-Z]{3}$') { throw 'Informe -BudgetAmount (ex.: 220BRL), na moeda da conta de faturamento.' }
        $display = 'NeoNurHome infraestrutura'
        $rules = @('0.5', '0.8', '1.0')
        if ($DryRun) {
            Write-Output "[dry-run] orçamento '$display' (ou o antigo 'NeoNurHome landing 15-75-150', que será atualizado e renomeado): $BudgetAmount por mês, avisos em 50%, 80% e 100%"
            break
        }
        $account = (& gcloud billing projects describe $Project --format='value(billingAccountName)').Replace('billingAccounts/', '')
        if (-not $account) { throw 'Conta de faturamento não encontrada.' }
        $listed = & gcloud billing budgets list "--billing-account=$account" '--format=json' 2>$null
        if ($LASTEXITCODE -ne 0) { throw 'Sem permissão para ler orçamentos na conta de faturamento (R-003): criar pelo console.' }
        $existing = @(($listed -join "`n" | ConvertFrom-Json) | Where-Object { $_.displayName -in @($display, 'NeoNurHome landing 15-75-150') })
        if ($existing.Count -gt 1) { throw 'Há mais de um orçamento do NeoNurHome: conferir no console antes de mudar.' }
        if ($existing) {
            Invoke-Gcloud (@('billing', 'budgets', 'update', $existing[0].name, "--display-name=$display",
                    "--budget-amount=$BudgetAmount", '--clear-threshold-rules') + @($rules | ForEach-Object { "--add-threshold-rule=percent=$_" }))
        } else {
            Invoke-Gcloud (@('billing', 'budgets', 'create', "--billing-account=$account",
                    "--display-name=$display", "--budget-amount=$BudgetAmount", '--calendar-period=month',
                    "--filter-projects=projects/$Project") + @($rules | ForEach-Object { "--threshold-rule=percent=$_" }))
        }
    }
    'sql' {
        $Database = 'neonurhome'
        $DatabaseUser = 'neonur_app'
        if ($DryRun) {
            Write-Output 'sql: DRY-RUN (nenhuma chamada à nuvem). Para executar de verdade: -Execute, só com autorização do usuário.'
        }
        Invoke-Gcloud (@('services', 'enable', 'sqladmin.googleapis.com', 'secretmanager.googleapis.com') + $Common)
        # No dry-run não há consulta à nuvem: a existência só é conferida na execução real.
        if (-not $DryRun -and (Test-Gcloud (@('sql', 'instances', 'describe', $SqlInstance) + $Common))) {
            Write-Output "já existe: instância $SqlInstance"
        } else {
            Invoke-Gcloud (@('sql', 'instances', 'create', $SqlInstance,
                    "--database-version=$SqlVersion", "--edition=$SqlEdition", "--tier=$SqlTier",
                    "--region=$SqlRegion", '--availability-type=ZONAL', '--storage-type=SSD',
                    '--storage-size=10GB', '--backup-start-time=03:00', '--retained-backups-count=30',
                    '--enable-point-in-time-recovery', '--retained-transaction-log-days=7',
                    '--deletion-protection') + $Common)
        }
        # Dois bancos na mesma instância: um para a produção e outro, separado, para a prévia
        # com contas fictícias (ADR-002: base de teste separada, nunca dados reais na prévia).
        foreach ($name in @($Database, "${Database}_preview")) {
            if (-not $DryRun -and (Test-Gcloud (@('sql', 'databases', 'describe', $name, "--instance=$SqlInstance") + $Common))) {
                Write-Output "já existe: banco $name"
            } else {
                Invoke-Gcloud (@('sql', 'databases', 'create', $name, "--instance=$SqlInstance") + $Common)
            }
        }
        # O serviço de produção usa o soquete do Cloud SQL (--add-cloudsql-instances) com a
        # identidade de execução; quem publica precisa apenas enxergar a instância.
        Invoke-Gcloud (@('projects', 'add-iam-policy-binding', $Project,
                "--member=serviceAccount:$($Sa.RunProd)", '--role=roles/cloudsql.client',
                '--condition=None', '--quiet'))
        # A prévia (banco separado, contas fictícias) também se conecta pelo soquete do Cloud SQL.
        Invoke-Gcloud (@('projects', 'add-iam-policy-binding', $Project,
                "--member=serviceAccount:$($Sa.RunPreview)", '--role=roles/cloudsql.client',
                '--condition=None', '--quiet'))
        # Quem publica a prévia também precisa enxergar a instância que o serviço referencia.
        Invoke-Gcloud (@('projects', 'add-iam-policy-binding', $Project,
                "--member=serviceAccount:$($Sa.PreviewDeployer)", '--role=roles/cloudsql.viewer',
                '--condition=None', '--quiet'))
        Invoke-Gcloud (@('projects', 'add-iam-policy-binding', $Project,
                "--member=serviceAccount:$($Sa.ProdDeployer)", '--role=roles/cloudsql.viewer',
                '--condition=None', '--quiet'))
        Write-Output "Próximo: -Step sql-user (usuários e segredos). Depois, fora deste script: migrações e primeiro gestor por Cloud SQL Auth Proxy, e publicação com CLOUDSQL_INSTANCE=$Project`:$SqlRegion`:$SqlInstance (release.sh recusa mínimo 0 com banco)."
    }
    'sql-user' {
        # Um usuário por banco, cada um com SEU segredo no Secret Manager. A senha é gerada aqui,
        # nunca é impressa nem gravada em arquivo do repositório; vive só na memória e, por
        # instantes, num arquivo temporário (apagado em seguida) usado para criar o segredo sem
        # quebra de linha. Ela aparece brevemente nos argumentos do `gcloud sql users create`,
        # na máquina de quem executa (limitação do gcloud, que não aceita ler a senha por stdin).
        $Targets = @(
            @{ Database = 'neonurhome'; User = 'neonur_app'; Secret = 'database-url'; Runner = $Sa.RunProd },
            @{ Database = 'neonurhome_preview'; User = 'neonur_preview'; Secret = 'database-url-preview'; Runner = $Sa.RunPreview }
        )
        $Connection = "${Project}:${SqlRegion}:${SqlInstance}"
        if ($DryRun) {
            Write-Output 'sql-user: DRY-RUN (nenhuma chamada à nuvem). Para executar de verdade: -Execute.'
        }
        Invoke-Gcloud (@('services', 'enable', 'secretmanager.googleapis.com') + $Common)
        foreach ($target in $Targets) {
            if (-not $DryRun -and (Test-Gcloud (@('secrets', 'describe', $target.Secret) + $Common))) {
                Write-Output "já existe: segredo $($target.Secret) (a senha NÃO é recriada; para trocar, adicione uma versão do segredo e use gcloud sql users set-password)"
                continue
            }
            if ($DryRun) {
                Write-Output "[dry-run] gerar senha aleatória; gcloud sql users create $($target.User) --instance=$SqlInstance --password=<gerada>"
                Write-Output "[dry-run] gcloud secrets create $($target.Secret) --replication-policy=automatic --data-file=<postgresql://$($target.User):<senha>@/$($target.Database)?host=/cloudsql/$Connection>"
                Write-Output "[dry-run] gcloud secrets add-iam-policy-binding $($target.Secret) --member=serviceAccount:$($target.Runner) --role=roles/secretmanager.secretAccessor"
                continue
            }
            $bytes = New-Object byte[] 24
            [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
            $password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
            $listed = & gcloud sql users list "--instance=$SqlInstance" "--filter=name=$($target.User)" '--format=value(name)' @Common 2>$null
            if ($listed) {
                & gcloud sql users set-password $target.User "--instance=$SqlInstance" "--password=$password" @Common | Out-Null
            } else {
                & gcloud sql users create $target.User "--instance=$SqlInstance" "--password=$password" @Common | Out-Null
            }
            if ($LASTEXITCODE -ne 0) { throw "Falha ao criar o usuário $($target.User)" }
            $url = "postgresql://$($target.User):$password@/$($target.Database)?host=/cloudsql/$Connection"
            $temp = Join-Path ([System.IO.Path]::GetTempPath()) ("neonur-secret-" + [guid]::NewGuid().ToString('N'))
            try {
                [System.IO.File]::WriteAllText($temp, $url, (New-Object System.Text.UTF8Encoding($false)))
                & gcloud secrets create $target.Secret '--replication-policy=automatic' "--data-file=$temp" @Common | Out-Null
                if ($LASTEXITCODE -ne 0) { throw "Falha ao criar o segredo $($target.Secret)" }
            } finally {
                Remove-Item -LiteralPath $temp -Force -ErrorAction SilentlyContinue
            }
            Invoke-Gcloud (@('secrets', 'add-iam-policy-binding', $target.Secret,
                    "--member=serviceAccount:$($target.Runner)", '--role=roles/secretmanager.secretAccessor') + $Common)
            Write-Output "criado: usuário $($target.User) e segredo $($target.Secret) (valor não exibido)"
        }
        Write-Output "Próximo: aplicar as migrações e criar o primeiro gestor por Cloud SQL Auth Proxy (infra/README.md)."
    }
    'storage' {
        # ADR-011: arquivos privados no Cloud Storage (Firebase Storage), acesso só pelo backend.
        # Cobrável (sem franquia gratuita em São Paulo) e exige o plano Blaze: só com -Execute,
        # depois de autorização expressa. Sem versionamento nem política de retenção por ora:
        # o backup de arquivos ainda será redefinido (ADR-011, Decisão 7).
        $Buckets = @(
            @{ Name = "$Project-arquivos"; Runner = $Sa.RunProd; Purpose = 'produção' },
            @{ Name = "$Project-arquivos-teste"; Runner = $Sa.RunPreview; Purpose = 'prévia e testes (dados fictícios)' }
        )
        if ($DryRun) {
            Write-Output 'storage: DRY-RUN (nenhuma chamada à nuvem). Para executar de verdade: -Execute.'
        }
        Invoke-Gcloud (@('services', 'enable', 'storage.googleapis.com', 'firebasestorage.googleapis.com') + $Common)
        foreach ($bucket in $Buckets) {
            $uri = "gs://$($bucket.Name)"
            if (-not $DryRun -and (Test-Gcloud (@('storage', 'buckets', 'describe', $uri) + $Common))) {
                Write-Output "já existe: bucket $($bucket.Name) ($($bucket.Purpose))"
            } else {
                Invoke-Gcloud (@('storage', 'buckets', 'create', $uri, "--location=$StorageLocation",
                        '--default-storage-class=STANDARD', '--uniform-bucket-level-access',
                        '--public-access-prevention') + $Common)
            }
            # Privilégio mínimo: ler, gravar e apagar objetos; sem administrar o bucket.
            Invoke-Gcloud (@('storage', 'buckets', 'add-iam-policy-binding', $uri,
                    "--member=serviceAccount:$($bucket.Runner)", '--role=roles/storage.objectUser') + $Common)
        }
        Write-Output "Fora do script: conferir o plano Blaze do Firebase; se os buckets forem ligados ao Firebase (console, Storage), publicar regras que neguem toda leitura e escrita de clientes (o backend não passa por elas); definir versionamento e backup de arquivos (ADR-011)."
    }
    'preview-db' {
        # Liga o serviço da prévia ao banco SEPARADO de teste (contas fictícias, ADR-002/010):
        # soquete do Cloud SQL, segredo com a URL e origens autorizadas para o login. Os deploys
        # do CI (`--update-env-vars`) preservam estes ajustes. Idempotente.
        $regionArg = "--region=$Region"
        $origins = @(
            'https://neonurhome-preview-hubke2heua-rj.a.run.app',
            'https://neonurhome-preview-762771043920.southamerica-east1.run.app',
            'https://casaderepousobelotti.com.br',
            "https://$Project.web.app",
            "https://$Project.firebaseapp.com"
        ) -join ','
        # Delimitador alternativo "@": a lista de origens tem vírgulas.
        $envs = "^@^ACCESS_ALLOWED_ORIGINS=$origins@ACCESS_COOKIE_SECURE=true"
        Invoke-Gcloud (@('run', 'services', 'update', $PreviewService, $regionArg,
                "--add-cloudsql-instances=${Project}:${SqlRegion}:${SqlInstance}",
                '--set-secrets=DATABASE_URL=database-url-preview:latest',
                "--update-env-vars=$envs") + $Common)
    }
    'preview-files' {
        # 006 (residentes): anexos da prévia no bucket de TESTE (dados fictícios, ADR-011). A conta
        # run-preview já tem storage.objectUser nele (etapa storage). Só com -Execute, depois de
        # autorização, e só DEPOIS de aplicar a migração 0002_residents no banco da prévia (R-001):
        # com o esquema antigo o serviço recusa a partida. A prévia liga o módulo sem
        # RESIDENTS_ENABLED; a produção continua desligada (nenhuma variável é mexida nela).
        if ($DryRun) {
            Write-Output 'preview-files: DRY-RUN (nenhuma chamada à nuvem). Para executar de verdade: -Execute.'
        }
        Invoke-Gcloud (@('run', 'services', 'update', $PreviewService, "--region=$Region",
                "--update-env-vars=FILES_STORAGE=gcs,FILES_BUCKET=$Project-arquivos-teste") + $Common)
    }
    'sql-retention' {
        # 021 (FR-003): 30 cópias diárias do banco; a volta a um horário exato continua em 7 dias.
        Invoke-Gcloud (@('sql', 'instances', 'patch', $SqlInstance, '--retained-backups-count=30', '--quiet') + $Common)
        if ($DryRun) { break }
        $config = (& gcloud sql instances describe $SqlInstance '--format=json(settings.backupConfiguration)' @Common) -join "`n" | ConvertFrom-Json
        $kept = $config.settings.backupConfiguration
        if ($kept.backupRetentionSettings.retainedBackups -ne 30 -or -not $kept.enabled -or
            -not $kept.pointInTimeRecoveryEnabled -or $kept.transactionLogRetentionDays -ne 7) {
            throw 'O backup do banco não ficou como o esperado (30 cópias e 7 dias de volta a um horário): conferir no console.'
        }
        Write-Output 'conferido: 30 cópias diárias e volta a um horário exato dos últimos 7 dias'
    }
    'backup' {
        # 021 (US1; ADR-011 §7): cópia diária dos arquivos, em Cloud Run Jobs com identidade
        # própria. NUNCA dar a run-prod ou run-preview papel em um cofre (FR-004, D-001).
        if ($DryRun) { Write-Output 'backup: DRY-RUN (nenhuma chamada à nuvem). Para executar de verdade: -Execute.' }
        Invoke-Gcloud (@('services', 'enable', 'run.googleapis.com', 'cloudscheduler.googleapis.com',
                'storage.googleapis.com', 'sqladmin.googleapis.com') + $Common)

        # Imagem fixa, marcada para a limpeza de imagens não a apagar (D-010, research R5). Mudar
        # de imagem é rodar esta etapa de novo e refazer o ensaio de restauração.
        $image = "$Region-docker.pkg.dev/$Project/$Registry/app"
        $digest = $BackupDigest
        if (-not $digest -and $DryRun) { $digest = '<digest servido pela prévia>' }
        if (-not $digest) {
            $preview = (& gcloud run services describe $PreviewService "--region=$Region" '--format=json' @Common) -join "`n" | ConvertFrom-Json
            $digest = ($preview.spec.template.spec.containers[0].env | Where-Object { $_.name -eq 'APP_IMAGE_DIGEST' }).value
            if ($digest -notmatch '^sha256:[0-9a-f]{64}$') { throw 'Não achei a imagem servida pela prévia: informe -BackupDigest.' }
        }
        Invoke-Gcloud (@('artifacts', 'docker', 'tags', 'add', "$image@$digest", "${image}:prod-backup", '--quiet') + $Common)

        $instanceName = "${Project}:${SqlRegion}:${SqlInstance}"
        $copies = @(
            @{ Job = 'neonurhome-backup'; Source = "$Project-arquivos"; Runner = $Sa.Backup; Purpose = 'produção' },
            @{ Job = 'neonurhome-backup-preview'; Source = "$Project-arquivos-teste"; Runner = $Sa.BackupPreview; Purpose = 'prévia' }
        )
        $jobs = @()
        foreach ($copy in $copies) {
            $vault = "$($copy.Source)-copia"
            $member = "--member=serviceAccount:$($copy.Runner)"
            if ($DryRun) { Write-Output "[dry-run] conta de serviço $($copy.Runner), se não existir" }
            else { Confirm-ServiceAccount $copy.Runner "Cópia diária dos arquivos ($($copy.Purpose))" }
            # Retenção de 30 dias sem travar e sem lixeira: nada some antes nem fica depois (R2).
            $hold = @('--retention-period=30d', '--soft-delete-duration=0', '--public-access-prevention', '--uniform-bucket-level-access')
            if (-not $DryRun -and (Test-Gcloud (@('storage', 'buckets', 'describe', "gs://$vault") + $Common))) {
                Invoke-Gcloud (@('storage', 'buckets', 'update', "gs://$vault") + $hold + $Common)
            } else {
                Invoke-Gcloud (@('storage', 'buckets', 'create', "gs://$vault", "--location=$StorageLocation",
                        '--default-storage-class=STANDARD') + $hold + $Common)
            }
            Invoke-Gcloud (@('storage', 'buckets', 'add-iam-policy-binding', "gs://$($copy.Source)", $member, '--role=roles/storage.objectViewer') + $Common)
            Invoke-Gcloud (@('storage', 'buckets', 'add-iam-policy-binding', "gs://$vault", $member, '--role=roles/storage.objectUser') + $Common)
            # Uma nova tentativa: a falha passageira não custa a cópia do dia.
            $jobs += @{ Name = $copy.Job; Runner = $copy.Runner; Command = 'run'; Schedule = '0 3 * * *'; Retries = 1
                Env = "BACKUP_SOURCE=$($copy.Source),BACKUP_VAULT=$vault" }
        }
        # O vigia lê a lista de backups do banco; nenhuma das identidades acessa o banco em si.
        Invoke-Gcloud @('projects', 'add-iam-policy-binding', $Project, "--member=serviceAccount:$($Sa.Backup)",
            '--role=roles/cloudsql.viewer', '--condition=None', '--quiet')
        $jobs += @{ Name = 'neonurhome-backup-check'; Runner = $Sa.Backup; Command = 'check'; Schedule = '0 5,17 * * *'; Retries = 0
            Env = "BACKUP_VAULT=$Project-arquivos-copia,BACKUP_SQL_INSTANCE=$instanceName" }

        foreach ($job in $jobs) {
            Invoke-Gcloud (@('run', 'jobs', 'deploy', $job.Name, "--region=$Region", "--image=$image@$digest",
                    "--service-account=$($job.Runner)", '--command=python', "--args=-m,app.backup,$($job.Command)",
                    "--set-env-vars=PYTHONPATH=/app/backend,$($job.Env)", "--max-retries=$($job.Retries)",
                    '--task-timeout=30m', '--memory=512Mi', '--cpu=1', '--quiet') + $Common)
            # A própria identidade do job é a que o agendador usa para iniciá-lo, e só ele.
            Invoke-Gcloud (@('run', 'jobs', 'add-iam-policy-binding', $job.Name, "--region=$Region",
                    "--member=serviceAccount:$($job.Runner)", '--role=roles/run.invoker') + $Common)
            $action = 'create'
            if (-not $DryRun -and (Test-Gcloud (@('scheduler', 'jobs', 'describe', $job.Name, "--location=$Region") + $Common))) { $action = 'update' }
            Invoke-Gcloud (@('scheduler', 'jobs', $action, 'http', $job.Name, "--location=$Region",
                    "--schedule=$($job.Schedule)", '--time-zone=America/Sao_Paulo', '--http-method=POST',
                    "--uri=https://run.googleapis.com/v2/projects/$Project/locations/$Region/jobs/$($job.Name):run",
                    "--oauth-service-account-email=$($job.Runner)", '--max-retry-attempts=3') + $Common)
        }
        Write-Output "Próximo: rodar cada cópia uma vez (gcloud run jobs execute <job> --region=$Region --wait), a etapa monitoring e o ensaio (infra/restore-drill.ps1)."
    }
    'monitoring' {
        # 021 (FR-006, FR-031, FR-032): e-mail por falha, por vigia calado e por site fora do ar.
        if ($AlertEmail -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') { throw 'Informe -AlertEmail (quem recebe os avisos).' }
        if ($DryRun) { Write-Output 'monitoring: DRY-RUN (nenhuma chamada à nuvem). Para executar de verdade: -Execute.' }
        Invoke-Gcloud (@('services', 'enable', 'monitoring.googleapis.com', 'logging.googleapis.com') + $Common)

        $channel = '<canal de e-mail>'
        if ($DryRun) {
            Write-Output '[dry-run] canal de e-mail para o endereço informado (não exibido), se não existir'
        } else {
            $known = Invoke-Monitoring GET 'notificationChannels?pageSize=500'
            $found = $known.notificationChannels | Where-Object { $_.type -eq 'email' -and $_.labels.email_address -eq $AlertEmail } | Select-Object -First 1
            if (-not $found) {
                $found = Invoke-Monitoring POST 'notificationChannels' @{ type = 'email'; displayName = 'Avisos do NeoNurHome'; labels = @{ email_address = $AlertEmail }; enabled = $true }
            }
            $channel = $found.name
            Write-Output 'canal de e-mail pronto'
        }

        $metric = 'neonurhome-backup-check'
        $counter = @{ name = $metric; description = 'Conferências das cópias concluídas (021)'
            filter = 'resource.type="cloud_run_job" AND resource.labels.job_name="neonurhome-backup-check" AND jsonPayload.event="backup-check"' }
        if ($DryRun) { Write-Output "[dry-run] métrica ${metric}: $($counter.filter)" }
        else {
            $metrics = Invoke-Monitoring GET 'metrics?pageSize=500' $null $LoggingApi
            if ($metrics.metrics | Where-Object { $_.name -eq $metric }) { Write-Output "já existe: métrica $metric" }
            else {
                $null = Invoke-Monitoring POST 'metrics' $counter $LoggingApi
                Write-Output "criada: métrica $metric"
            }
        }

        $uptime = 'NeoNurHome produção'
        $check = '<id da verificação>'
        if ($DryRun) { Write-Output "[dry-run] verificação externa '$uptime': https://$Domain/api/public/version a cada 5 min, de 3 regiões" }
        else {
            $checks = Invoke-Monitoring GET 'uptimeCheckConfigs?pageSize=100'
            $config = $checks.uptimeCheckConfigs | Where-Object { $_.displayName -eq $uptime } | Select-Object -First 1
            if (-not $config) {
                $config = Invoke-Monitoring POST 'uptimeCheckConfigs' @{
                    displayName = $uptime; period = '300s'; timeout = '10s'
                    monitoredResource = @{ type = 'uptime_url'; labels = @{ host = $Domain; project_id = $Project } }
                    httpCheck = @{ requestMethod = 'GET'; path = '/api/public/version'; port = 443; useSsl = $true; validateSsl = $true }
                    selectedRegions = @('SOUTH_AMERICA', 'USA_VIRGINIA', 'EUROPE')
                }
            }
            $check = $config.name.Split('/')[-1]
            Write-Output "verificação externa pronta: $uptime"
        }

        $series = "metric.type=`"logging.googleapis.com/user/$metric`" AND resource.type=`"cloud_run_job`""
        $sum = @{ perSeriesAligner = 'ALIGN_DELTA'; crossSeriesReducer = 'REDUCE_SUM' }
        $guide = 'Roteiro: infra/README.md, seção "Cópia dos arquivos e avisos".'
        Set-AlertPolicy @{
            displayName = 'NeoNurHome: cópia com problema'
            combiner = 'OR'; enabled = $true; notificationChannels = @($channel)
            documentation = @{ mimeType = 'text/markdown'; content = "Uma cópia falhou, ficou incompleta ou está atrasada, ou o teste de restauração venceu. O registro do job diz qual foi o caso. $guide" }
            conditions = @(@{
                    displayName = 'Erro em um job de cópia'
                    conditionMatchedLog = @{ filter = 'resource.type="cloud_run_job" AND severity>=ERROR AND resource.labels.job_name=("neonurhome-backup" OR "neonurhome-backup-check" OR "neonurhome-backup-preview")' }
                })
            alertStrategy = @{ notificationRateLimit = @{ period = '3600s' }; autoClose = '86400s' }
        }
        # Vigia às 05:00 e às 17:00: 14 h sem conferência é uma que não rodou. As duas condições
        # cobrem as duas formas de silêncio da métrica: sem dado nenhum e com zeros (R-006).
        Set-AlertPolicy @{
            displayName = 'NeoNurHome: conferência das cópias não rodou'
            combiner = 'OR'; enabled = $true; notificationChannels = @($channel)
            documentation = @{ mimeType = 'text/markdown'; content = "Faz 14 horas que ninguém confere as cópias: uma falha delas passaria sem aviso. $guide" }
            conditions = @(
                @{ displayName = 'Sem dado há 14 horas'
                    conditionAbsent = @{ filter = $series; duration = '50400s'; aggregations = @($sum + @{ alignmentPeriod = '3600s' }) }
                },
                @{ displayName = 'Nenhuma conferência em 14 horas'
                    conditionThreshold = @{ filter = $series; comparison = 'COMPARISON_LT'; thresholdValue = 1; duration = '0s'; aggregations = @($sum + @{ alignmentPeriod = '50400s' }) }
                })
        }
        Set-AlertPolicy @{
            displayName = 'NeoNurHome: sistema fora do ar'
            combiner = 'OR'; enabled = $true; notificationChannels = @($channel)
            documentation = @{ mimeType = 'text/markdown'; content = "O endereço público não responde em mais de um ponto de verificação. $guide" }
            conditions = @(@{
                    displayName = 'Falha em mais de uma região'
                    conditionThreshold = @{
                        filter = "metric.type=`"monitoring.googleapis.com/uptime_check/check_passed`" AND resource.type=`"uptime_url`" AND metric.labels.check_id=`"$check`""
                        comparison = 'COMPARISON_GT'; thresholdValue = 1; duration = '60s'; trigger = @{ count = 1 }
                        aggregations = @(@{ alignmentPeriod = '1200s'; perSeriesAligner = 'ALIGN_NEXT_OLDER'; crossSeriesReducer = 'REDUCE_COUNT_FALSE'; groupByFields = @('resource.label.*') })
                    }
                })
        }
    }
}
