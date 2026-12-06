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
  .\scripts\deploy\provision.ps1 -Step budget -BudgetAmount 150BRL
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('apis', 'registry', 'identities', 'federation', 'preview-service', 'budget', 'hosting', 'domain', 'sql')]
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
    [string]$SqlTier = 'db-g1-small'
)
$ErrorActionPreference = 'Stop'

# A etapa sql nunca executa sem -Execute: sem ele, é dry-run mesmo que -DryRun não tenha sido dado.
if ($Step -eq 'sql' -and -not $Execute) { $DryRun = [System.Management.Automation.SwitchParameter]::new($true) }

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
        if (-not $BudgetAmount) { throw 'Informe -BudgetAmount (ex.: 150BRL), na moeda da conta de faturamento.' }
        $account = (& gcloud billing projects describe $Project --format='value(billingAccountName)').Replace('billingAccounts/', '')
        if (-not $account) { throw 'Conta de faturamento não encontrada.' }
        $display = 'NeoNurHome landing 15-75-150'
        $existing = & gcloud billing budgets list "--billing-account=$account" "--filter=displayName='$display'" '--format=value(name)' 2>$null
        if ($LASTEXITCODE -ne 0) { throw 'Sem permissão para ler orçamentos na conta de faturamento (R-003): criar pelo console.' }
        if ($existing) { Write-Output "já existe: orçamento '$display'"; break }
        Invoke-Gcloud @('billing', 'budgets', 'create', "--billing-account=$account",
            "--display-name=$display", "--budget-amount=$BudgetAmount", '--calendar-period=month',
            "--filter-projects=projects/$Project", '--threshold-rule=percent=0.1',
            '--threshold-rule=percent=0.5', '--threshold-rule=percent=1.0')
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
                    '--storage-size=10GB', '--backup-start-time=03:00', '--retained-backups-count=14',
                    '--enable-point-in-time-recovery', '--retained-transaction-log-days=7',
                    '--deletion-protection') + $Common)
        }
        Invoke-Gcloud (@('sql', 'databases', 'create', $Database, "--instance=$SqlInstance") + $Common)
        # O serviço de produção usa o soquete do Cloud SQL (--add-cloudsql-instances) com a
        # identidade de execução; quem publica precisa apenas enxergar a instância.
        Invoke-Gcloud (@('projects', 'add-iam-policy-binding', $Project,
                "--member=serviceAccount:$($Sa.RunProd)", '--role=roles/cloudsql.client',
                '--condition=None', '--quiet'))
        Invoke-Gcloud (@('projects', 'add-iam-policy-binding', $Project,
                "--member=serviceAccount:$($Sa.ProdDeployer)", '--role=roles/cloudsql.viewer',
                '--condition=None', '--quiet'))
        Write-Output "Passos manuais (não automatizados de propósito, para a senha nunca aparecer em argumentos nem histórico):"
        Write-Output "  1. Criar o usuário '$DatabaseUser' (gcloud sql users create ... --instance=$SqlInstance) com senha gerada fora do repositório."
        Write-Output "  2. Guardar a DATABASE_URL (soquete /cloudsql/$Project`:$SqlRegion`:$SqlInstance, banco $Database) no Secret Manager como segredo 'database-url' e conceder roles/secretmanager.secretAccessor a $($Sa.RunProd)."
        Write-Output "  3. Aplicar as migrações (python -m app.db.migrate) e criar o primeiro gestor (python -m app.access.bootstrap create-manager) por Cloud SQL Auth Proxy."
        Write-Output "  4. Publicar com CLOUDSQL_INSTANCE=$Project`:$SqlRegion`:$SqlInstance, DATABASE_URL_SECRET=database-url, ACCESS_ALLOWED_ORIGINS=<domínio e run.app> e MIN_INSTANCES=1 (release.sh recusa mínimo 0 com banco)."
    }
}
