<#
.SYNOPSIS
  Ensaio de restauração do banco do Cloud SQL (exigência da ADR-001 antes de dados reais).

.DESCRIPTION
  1. Conta as linhas do banco de prévia na instância de origem (por Cloud SQL Auth Proxy).
  2. Cria um backup sob demanda.
  3. Cria uma instância TEMPORÁRIA e restaura o backup nela.
  4. Conta as mesmas linhas na instância restaurada e compara.
  5. Apaga a instância temporária e o backup sob demanda (a menos que -Keep).

  Só executa com -Execute (cria uma instância temporária cobrada por hora e um backup).
  Exige a conta do cliente no gcloud. Nenhum segredo é impresso: a URL é lida do Secret Manager
  em memória, como em infra/db.ps1.

.EXAMPLE
  .\infra\restore-drill.ps1            # só mostra o plano
  .\infra\restore-drill.ps1 -Execute   # executa o ensaio completo
#>
[CmdletBinding()]
param(
    [switch]$Execute,
    [string]$SourceInstance = 'neonurhome-db',
    [string]$Tier = 'db-f1-micro',
    [switch]$Keep,
    [string]$ExpectedAccount = 'casaderepousobelotti@gmail.com'
)
$ErrorActionPreference = 'Stop'

$Project = 'app-casa-repouso'
$Region = 'southamerica-east1'
$Secret = 'database-url-preview'
$Temp = 'neonurhome-db-restore-' + (Get-Date -Format 'yyyyMMddHHmm')
$Root = Resolve-Path (Join-Path $PSScriptRoot '..')
$Python = if ($IsLinux -or $IsMacOS) { Join-Path $Root '.venv/bin/python' } else { Join-Path $Root '.venv\Scripts\python.exe' }

if (-not $Execute) {
    Write-Output "DRY-RUN. Com -Execute faria, em ${Project}/${Region}:"
    Write-Output "  contar linhas em $SourceInstance (banco de prévia) · gcloud sql backups create --instance=$SourceInstance"
    Write-Output "  gcloud sql instances create $Temp ($Tier, PostgreSQL 17 Enterprise) · gcloud sql backups restore <id> --restore-instance=$Temp --backup-instance=$SourceInstance"
    Write-Output "  contar linhas em $Temp e comparar · apagar $Temp e o backup sob demanda"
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
    if ($LASTEXITCODE -ne 0) { throw "Falha em: gcloud $($Arguments -join ' ')" }
}

# Conta linhas do banco de prévia na instância indicada, por proxy local. Devolve um hashtable.
function Get-Counts([string]$Instance, [int]$Port) {
    $process = $null
    try {
        $process = Start-Process -FilePath $proxy -ArgumentList @("${Project}:${Region}:$Instance", '--port', $Port, '--address', '127.0.0.1', '--gcloud-auth') -PassThru -WindowStyle Hidden
        $ready = $false
        foreach ($attempt in 1..40) {
            Start-Sleep -Milliseconds 750
            if ($process.HasExited) { throw 'O proxy encerrou ao iniciar.' }
            try { $c = New-Object System.Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $Port); $c.Close(); $ready = $true; break } catch { }
        }
        if (-not $ready) { throw 'O proxy não abriu a porta a tempo.' }
        $url = (& gcloud secrets versions access latest "--secret=$Secret" "--project=$Project" 2>$null) -join ''
        if ($url -notmatch '^postgresql://([^:]+):([^@]+)@/([^?]+)\?host=') { throw 'Segredo em formato inesperado.' }
        $env:DATABASE_URL = "postgresql://$($Matches[1]):$($Matches[2])@127.0.0.1:$Port/$($Matches[3])?sslmode=disable"
        $url = $null
        $code = "import os, psycopg; c = psycopg.connect(os.environ['DATABASE_URL']); print(*c.execute('SELECT (SELECT count(*) FROM schema_migrations), (SELECT count(*) FROM access_accounts), (SELECT count(*) FROM access_audit)').fetchone())"
        $out = & $Python -c $code 2>&1
        if ($LASTEXITCODE -ne 0) { throw "Falha ao contar linhas em ${Instance}: $out" }
        $n = "$out".Trim() -split '\s+'
        return @{ migrations = [int]$n[0]; accounts = [int]$n[1]; audit = [int]$n[2] }
    } finally {
        Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
        if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue }
    }
}

$backupId = $null
$tempCreated = $false
$result = 'NÃO CONCLUÍDO'
try {
    Write-Output "== 1. contagem na origem ($SourceInstance)"
    $before = Get-Counts $SourceInstance 5433
    Write-Output ("   migrações={0} contas={1} eventos={2}" -f $before.migrations, $before.accounts, $before.audit)

    Write-Output '== 2. backup sob demanda'
    Invoke-Checked @('sql', 'backups', 'create', "--instance=$SourceInstance", '--description=ensaio de restauração')
    $backupId = (& gcloud sql backups list "--instance=$SourceInstance" "--project=$Project" '--sort-by=~startTime' '--limit=1' '--format=value(id)' 2>$null | Select-Object -First 1)
    if (-not $backupId) { throw 'Não achei o backup recém-criado.' }
    Write-Output "   backup id: $backupId"

    Write-Output "== 3. instância temporária $Temp e restauração"
    Invoke-Checked @('sql', 'instances', 'create', $Temp, '--database-version=POSTGRES_17', '--edition=ENTERPRISE',
        "--tier=$Tier", "--region=$Region", '--availability-type=ZONAL', '--storage-type=SSD', '--storage-size=10GB', '--no-backup')
    $tempCreated = $true
    Invoke-Checked @('sql', 'backups', 'restore', $backupId, "--restore-instance=$Temp", "--backup-instance=$SourceInstance", '--quiet')

    Write-Output "== 4. contagem na instância restaurada ($Temp)"
    $after = Get-Counts $Temp 5434
    Write-Output ("   migrações={0} contas={1} eventos={2}" -f $after.migrations, $after.accounts, $after.audit)
    $ok = ($after.migrations -eq $before.migrations) -and ($after.accounts -eq $before.accounts) -and ($after.audit -ge $before.audit)
    $result = if ($ok) { 'RESTAURAÇÃO CONFERIDA: migrações e contas iguais; eventos >= os da origem antes do backup' } else { 'RESTAURAÇÃO DIVERGENTE: confira os números acima' }
} finally {
    if (-not $Keep) {
        Write-Output '== 5. limpeza'
        if ($tempCreated) { & gcloud sql instances delete $Temp "--project=$Project" --quiet 2>&1 | ForEach-Object { "$_" } }
        if ($backupId) { & gcloud sql backups delete $backupId "--instance=$SourceInstance" "--project=$Project" --quiet 2>&1 | ForEach-Object { "$_" } }
    } else {
        Write-Output "== -Keep: instância $Temp e backup $backupId mantidos (apague à mão para não pagar)"
    }
}
Write-Output "== RESULTADO: $result"
if ($result -notlike 'RESTAURAÇÃO CONFERIDA*') { exit 1 }
