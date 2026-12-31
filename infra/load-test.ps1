<#
.SYNOPSIS
  Teste de capacidade em estrutura temporária, igual à da produção (021, FR-015 a FR-017).

.DESCRIPTION
  1. Cria uma instância de banco TEMPORÁRIA do mesmo tipo da produção e semeia um ano fictício.
  2. Publica um serviço TEMPORÁRIO com a mesma imagem e o mesmo tamanho da produção.
  3. Simula 10 pessoas por 10 minutos (scripts/dev/capacity_test.py) e dá o veredito.
  4. Lê memória, processador e conexões no Cloud Monitoring.
  5. Apaga instância, serviço e segredo temporários, mesmo se algo falhar (a menos que -Keep).

  Nunca toca na instância que atende a produção e a prévia (D-011). Só executa com -Execute e com
  a conta do cliente. Leva cerca de uma hora e custa centavos. A senha das contas fictícias e a do
  banco são geradas aqui, vivem em memória e somem com a estrutura.

  Reprovou: a publicação para e o usuário decide (FR-017). Nada é ampliado sozinho.

.EXAMPLE
  .\infra\load-test.ps1             # só mostra o plano
  .\infra\load-test.ps1 -Execute
#>
[CmdletBinding()]
param(
    [switch]$Execute,
    # Vazio = a imagem que a prévia serve agora, a mesma que irá para a produção.
    [ValidatePattern('^(sha256:[0-9a-f]{64})?$')]
    [string]$Digest = '',
    [string]$Tier = 'db-f1-micro',
    [ValidateRange(1, 60)]
    [int]$Minutes = 10,
    [switch]$Keep,
    [string]$ExpectedAccount = 'casaderepousobelotti@gmail.com'
)
$ErrorActionPreference = 'Stop'

$Project = 'app-casa-repouso'
$ProjectNumber = '762771043920'
$Region = 'southamerica-east1'
$Stamp = [DateTimeOffset]::UtcNow.ToString('MMddHHmm')
$Instance = "neonurhome-db-capacity-$Stamp"
$Service = "neonurhome-capacity-$Stamp"
$Secret = "database-url-capacity-$Stamp"
$Database = 'neonur_capacity'  # a semente só grava em um banco com este nome
$User = 'neonur_capacity'
$Runner = "run-preview@$Project.iam.gserviceaccount.com"
$Url = "https://$Service-$ProjectNumber.$Region.run.app"
$Connection = "${Project}:${Region}:$Instance"
$Port = 5435
$Root = Resolve-Path (Join-Path $PSScriptRoot '..')
$Python = if ($IsLinux -or $IsMacOS) { Join-Path $Root '.venv/bin/python' } else { Join-Path $Root '.venv\Scripts\python.exe' }

if (-not $Execute) {
    Write-Output "DRY-RUN. Com -Execute faria, em ${Project}/${Region}:"
    Write-Output "  1. criar a instância $Instance ($Tier, PostgreSQL 17 Enterprise), com o banco $Database e um ano fictício"
    Write-Output "  2. criar o segredo $Secret e o serviço $Service (1 a 2 instâncias, 512 Mi, 1 CPU, imagem da prévia)"
    Write-Output "  3. simular 10 pessoas por $Minutes minutos em $Url"
    Write-Output '  4. ler memória, processador e conexões no Cloud Monitoring'
    Write-Output "  5. apagar $Service, $Secret e $Instance, mesmo em caso de falha"
    return
}

$env:CLOUDSDK_BILLING_QUOTA_PROJECT = $Project
$env:CLOUDSDK_CORE_DISABLE_PROMPTS = '1'
$active = (& gcloud auth list '--filter=status:ACTIVE' '--format=value(account)' 2>$null | Select-Object -First 1)
if ($active -ne $ExpectedAccount) { throw "gcloud está com '$active'; a conta do cliente é '$ExpectedAccount'." }
if (-not (Test-Path $Python)) { throw "Ambiente Python ausente em $Python." }
$proxy = (Get-Command cloud-sql-proxy -ErrorAction SilentlyContinue).Source
if (-not $proxy) {
    $sdk = (& gcloud info '--format=value(installation.sdk_root)' 2>$null)
    $candidate = Join-Path $sdk 'bin\cloud-sql-proxy.exe'
    if ($sdk -and (Test-Path $candidate)) { $proxy = $candidate }
}
if (-not $proxy) { throw 'cloud-sql-proxy não encontrado. Rode: gcloud components install cloud-sql-proxy' }

function Invoke-Checked([string[]]$Arguments) {
    & gcloud @Arguments "--project=$Project" 2>&1 | ForEach-Object { if ("$_" -match '\S') { "$_" } }
    if ($LASTEXITCODE -ne 0) { throw "Falha em: gcloud $($Arguments[0..2] -join ' ')" }
}

function New-Password {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    return -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

# Maior valor de uma métrica no intervalo do teste.
function Get-Peak([string]$Filter, [string]$Aligner, [string]$From, [string]$To) {
    $query = "filter=$([uri]::EscapeDataString($Filter))&interval.startTime=$([uri]::EscapeDataString($From))&interval.endTime=$([uri]::EscapeDataString($To))" +
    "&aggregation.alignmentPeriod=60s&aggregation.perSeriesAligner=$Aligner&aggregation.crossSeriesReducer=REDUCE_MAX"
    $headers = @{ Authorization = "Bearer $(gcloud auth print-access-token)"; 'x-goog-user-project' = $Project }
    $found = Invoke-RestMethod -Uri "https://monitoring.googleapis.com/v3/projects/$Project/timeSeries?$query" -Headers $headers
    $values = @($found.timeSeries.points.value | ForEach-Object { if ($null -ne $_.doubleValue) { [double]$_.doubleValue } else { [double]$_.int64Value } })
    if (-not $values) { return $null }
    return ($values | Measure-Object -Maximum).Maximum
}

$proxyProcess = $null
$made = @{ instance = $false; secret = $false; service = $false }
$passed = $false
$leftovers = @()
try {
    if (-not $Digest) {
        $preview = (& gcloud run services describe neonurhome-preview "--region=$Region" '--format=json' "--project=$Project") -join "`n" | ConvertFrom-Json
        $Digest = ($preview.spec.template.spec.containers[0].env | Where-Object { $_.name -eq 'APP_IMAGE_DIGEST' }).value
        if ($Digest -notmatch '^sha256:[0-9a-f]{64}$') { throw 'Não achei a imagem servida pela prévia: informe -Digest.' }
    }
    Write-Output "== 1. banco temporário $Instance"
    $made.instance = $true
    Invoke-Checked @('sql', 'instances', 'create', $Instance, '--database-version=POSTGRES_17', '--edition=ENTERPRISE',
        "--tier=$Tier", "--region=$Region", '--availability-type=ZONAL', '--storage-type=SSD', '--storage-size=10GB', '--no-backup')
    Invoke-Checked @('sql', 'databases', 'create', $Database, "--instance=$Instance")
    $databasePassword = New-Password
    & gcloud sql users create $User "--instance=$Instance" "--password=$databasePassword" "--project=$Project" *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar o usuário do banco temporário.' }

    $proxyProcess = Start-Process -FilePath $proxy -ArgumentList @($Connection, '--port', $Port, '--address', '127.0.0.1', '--gcloud-auth') -PassThru -WindowStyle Hidden
    $ready = $false
    foreach ($attempt in 1..40) {
        Start-Sleep -Milliseconds 750
        if ($proxyProcess.HasExited) { throw "O proxy encerrou ao iniciar (porta $Port em uso?)." }
        try { $c = New-Object System.Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $Port); $c.Close(); $ready = $true; break } catch { }
    }
    if (-not $ready) { throw 'O proxy não abriu a porta a tempo.' }
    $env:CAPACITY_PASSWORD = New-Password
    $env:DATABASE_URL = "postgresql://${User}:$databasePassword@127.0.0.1:$Port/${Database}?sslmode=disable"
    & $Python (Join-Path $Root 'scripts/dev/capacity_seed.py')
    if ($LASTEXITCODE -ne 0) { throw 'A semente falhou.' }
    Remove-Item Env:\DATABASE_URL

    Write-Output "== 2. serviço temporário $Service"
    $temp = Join-Path ([System.IO.Path]::GetTempPath()) ('neonur-capacity-' + [guid]::NewGuid().ToString('N'))
    try {
        [System.IO.File]::WriteAllText($temp, "postgresql://${User}:$databasePassword@/${Database}?host=/cloudsql/$Connection", (New-Object System.Text.UTF8Encoding($false)))
        $made.secret = $true
        Invoke-Checked @('secrets', 'create', $Secret, '--replication-policy=automatic', "--data-file=$temp")
    } finally {
        Remove-Item -LiteralPath $temp -Force -ErrorAction SilentlyContinue
    }
    Invoke-Checked @('secrets', 'add-iam-policy-binding', $Secret, "--member=serviceAccount:$Runner", '--role=roles/secretmanager.secretAccessor')
    # Mesmo tamanho e mesmos limites de scripts/deploy/release.sh. Estágio de prévia: os módulos
    # ligados são os mesmos, e nenhum buscador indexa. Sem arquivos: o disco é o do contêiner.
    $made.service = $true
    Invoke-Checked @('run', 'deploy', $Service, "--region=$Region",
        "--image=$Region-docker.pkg.dev/$Project/neonurhome/app@$Digest", "--service-account=$Runner", '--no-invoker-iam-check',
        '--min-instances=1', '--max-instances=2', '--memory=512Mi', '--cpu=1',
        "--add-cloudsql-instances=$Connection", "--set-secrets=DATABASE_URL=${Secret}:latest",
        "--set-env-vars=APP_STAGE=preview,APP_IMAGE_DIGEST=$Digest,FILES_STORAGE=local,FILES_LOCAL_DIR=/tmp/files,ACCESS_ALLOWED_ORIGINS=$Url,ACCESS_COOKIE_SECURE=true")

    Write-Output "== 3. 10 pessoas por $Minutes minutos"
    $from = [DateTimeOffset]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    & $Python (Join-Path $Root 'scripts/dev/capacity_test.py') --url $Url --minutes $Minutes
    $passed = ($LASTEXITCODE -eq 0)
    $to = [DateTimeOffset]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')

    Write-Output '== 4. folga de recursos (as métricas demoram alguns minutos)'
    Start-Sleep -Seconds 240
    $database = "resource.type=`"cloudsql_database`" AND resource.labels.database_id=`"${Project}:$Instance`""
    $app = "resource.type=`"cloud_run_revision`" AND resource.labels.service_name=`"$Service`""
    $peaks = [ordered]@{
        'memória do banco (fração)'     = Get-Peak "metric.type=`"cloudsql.googleapis.com/database/memory/utilization`" AND $database" 'ALIGN_MAX' $from $to
        'processador do banco (fração)' = Get-Peak "metric.type=`"cloudsql.googleapis.com/database/cpu/utilization`" AND $database" 'ALIGN_MAX' $from $to
        'conexões do banco'             = Get-Peak "metric.type=`"cloudsql.googleapis.com/database/postgresql/num_backends`" AND $database" 'ALIGN_MAX' $from $to
        'memória do sistema (fração)'   = Get-Peak "metric.type=`"run.googleapis.com/container/memory/utilizations`" AND $app" 'ALIGN_PERCENTILE_99' $from $to
        'instâncias do sistema'         = Get-Peak "metric.type=`"run.googleapis.com/container/instance_count`" AND $app" 'ALIGN_MAX' $from $to
    }
    foreach ($name in $peaks.Keys) {
        $value = if ($null -eq $peaks[$name]) { 'sem dado: conferir no console antes de apagar (-Keep)' } else { [math]::Round($peaks[$name], 3) }
        Write-Output "   pico de ${name}: $value"
    }
    Write-Output '   O limite de conexões do banco é o max_connections mostrado pela semente.'
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\CAPACITY_PASSWORD -ErrorAction SilentlyContinue
    if ($proxyProcess -and -not $proxyProcess.HasExited) { Stop-Process -Id $proxyProcess.Id -Force -ErrorAction SilentlyContinue }
    if ($Keep) {
        Write-Output "== -Keep: $Service, $Secret e $Instance mantidos. O banco e o serviço custam por hora: apague à mão."
    } else {
        Write-Output '== 5. limpeza'
        if ($made.service) {
            & gcloud run services delete $Service "--region=$Region" "--project=$Project" --quiet *> $null
            & gcloud run services describe $Service "--region=$Region" "--project=$Project" *> $null
            if ($LASTEXITCODE -eq 0) { $leftovers += "serviço $Service" }
        }
        if ($made.secret) {
            & gcloud secrets delete $Secret "--project=$Project" --quiet *> $null
            & gcloud secrets describe $Secret "--project=$Project" *> $null
            if ($LASTEXITCODE -eq 0) { $leftovers += "segredo $Secret" }
        }
        if ($made.instance) {
            & gcloud sql instances delete $Instance "--project=$Project" --quiet *> $null
            & gcloud sql instances describe $Instance "--project=$Project" *> $null
            if ($LASTEXITCODE -eq 0) { $leftovers += "instância $Instance" }
        }
        if ($leftovers) { Write-Warning "NÃO APAGADO, apague à mão agora: $($leftovers -join '; ')" }
        else { Write-Output '   nada temporário ficou para trás' }
    }
}
Write-Output "== VEREDITO: $(if ($passed) { 'APROVADO' } else { 'REPROVADO: a publicação para até a decisão do usuário (FR-017)' })"
if (-not $passed -or $leftovers) { exit 1 }
# Sem isto, sairia com o código da última conferência da limpeza, que falha de propósito.
exit 0
