<#
.SYNOPSIS
  Teste de restauração do banco e dos arquivos, juntos (ADR-001, ADR-011 §7; 021, FR-007).

.DESCRIPTION
  1. Pega o último backup AUTOMÁTICO do banco: é ele que precisa funcionar (D-012).
  2. Cria uma instância TEMPORÁRIA e restaura o backup nela.
  3. Cria um bucket TEMPORÁRIO, vazio e privado.
  4. Compara o banco recuperado com o de origem, recupera os arquivos que ele cita, confere
     conteúdo e tipo de cada um e mede o tempo (python -m app.backup.drill).
  5. Grava o resultado no cofre do ambiente, em drills/, só com contagens.
  6. Apaga a instância e o bucket temporários, mesmo se algo falhar (a menos que -Keep).

  O banco, os arquivos e o cofre de origem só são lidos. Só executa com -Execute (a instância
  temporária é cobrada por hora) e com a conta do cliente no gcloud. Nenhum segredo é impresso.
  A produção exige -AllowProduction: a partir do piloto, são dados reais.

.EXAMPLE
  .\infra\restore-drill.ps1                                            # só mostra o plano
  .\infra\restore-drill.ps1 -Environment preview -Execute
  .\infra\restore-drill.ps1 -Environment production -AllowProduction -Execute
#>
[CmdletBinding()]
param(
    [ValidateSet('preview', 'production')]
    [string]$Environment = 'preview',
    [switch]$AllowProduction,
    [switch]$Execute,
    [string]$SourceInstance = 'neonurhome-db',
    [string]$Tier = 'db-f1-micro',
    [switch]$Keep,
    [string]$ExpectedAccount = 'casaderepousobelotti@gmail.com'
)
$ErrorActionPreference = 'Stop'

$Started = [DateTimeOffset]::UtcNow
$Project = 'app-casa-repouso'
$Region = 'southamerica-east1'
$Targets = @{
    preview    = @{ Secret = 'database-url-preview'; Vault = "$Project-arquivos-teste-copia" }
    production = @{ Secret = 'database-url'; Vault = "$Project-arquivos-copia" }
}
$Target = $Targets[$Environment]
$Stamp = $Started.ToString('yyyyMMddHHmmss')
$TempInstance = "neonurhome-db-restore-$Stamp"
$TempBucket = "$Project-ensaio-$Stamp"
$Root = Resolve-Path (Join-Path $PSScriptRoot '..')
$Python = if ($IsLinux -or $IsMacOS) { Join-Path $Root '.venv/bin/python' } else { Join-Path $Root '.venv\Scripts\python.exe' }

if ($Environment -eq 'production' -and -not $AllowProduction) {
    throw 'O teste com a produção lê dados reais: use -AllowProduction, só com autorização.'
}
if (-not $Execute) {
    Write-Output "DRY-RUN ($Environment). Com -Execute faria, em ${Project}/${Region}:"
    Write-Output "  1. achar o último backup automático concluído de $SourceInstance"
    Write-Output "  2. criar a instância $TempInstance ($Tier, PostgreSQL 17 Enterprise, sem backup) e restaurar nela"
    Write-Output "  3. criar o bucket $TempBucket (privado, sem lixeira)"
    Write-Output "  4. comparar os bancos e recuperar os arquivos citados a partir de $($Target.Vault)"
    Write-Output "  5. gravar o resultado em $($Target.Vault)/drills/ (só contagens)"
    Write-Output "  6. apagar $TempInstance e $TempBucket, mesmo em caso de falha"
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

# Um proxy por instância, em 127.0.0.1. O chamador encerra o processo devolvido.
function Start-Proxy([string]$Instance, [int]$Port) {
    $process = Start-Process -FilePath $proxy -ArgumentList @("${Project}:${Region}:$Instance", '--port', $Port, '--address', '127.0.0.1', '--gcloud-auth') -PassThru -WindowStyle Hidden
    $script:Proxies += $process
    foreach ($attempt in 1..40) {
        Start-Sleep -Milliseconds 750
        if ($process.HasExited) { throw "O proxy de $Instance encerrou ao iniciar (porta $Port em uso?)." }
        try { $c = New-Object System.Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $Port); $c.Close(); return } catch { }
    }
    throw "O proxy de $Instance não abriu a porta a tempo."
}

$Proxies = @()
$instanceStarted = $false
$bucketStarted = $false
$passed = $false
$leftovers = @()
try {
    Write-Output "== 1. último backup automático de $SourceInstance"
    $found = (& gcloud sql backups list "--instance=$SourceInstance" "--project=$Project" '--filter=type=AUTOMATED AND status=SUCCESSFUL' '--format=json(id,startTime,endTime)') -join "`n"
    if ($LASTEXITCODE -ne 0) { throw 'Não consegui listar os backups.' }
    # As datas seguem como texto: o ConvertFrom-Json as trocaria pelo formato local.
    $backup = [regex]::Matches($found, '\{[^}]*\}') | ForEach-Object {
        [pscustomobject]@{
            Id    = [regex]::Match($_.Value, '"id":\s*"?(\d+)').Groups[1].Value
            Start = [regex]::Match($_.Value, '"startTime":\s*"([^"]+)"').Groups[1].Value
            End   = [regex]::Match($_.Value, '"endTime":\s*"([^"]+)"').Groups[1].Value
        }
    } | Sort-Object End -Descending | Select-Object -First 1
    if (-not $backup -or -not $backup.Id -or -not $backup.Start) { throw 'Nenhum backup automático concluído.' }
    Write-Output "   $($backup.Id), iniciado em $($backup.Start)"

    Write-Output "== 2. instância temporária $TempInstance e restauração"
    # Marcado antes: se a criação falhar no meio, a limpeza ainda tenta apagar.
    $instanceStarted = $true
    Invoke-Checked @('sql', 'instances', 'create', $TempInstance, '--database-version=POSTGRES_17', '--edition=ENTERPRISE',
        "--tier=$Tier", "--region=$Region", '--availability-type=ZONAL', '--storage-type=SSD', '--storage-size=10GB', '--no-backup')
    Invoke-Checked @('sql', 'backups', 'restore', $backup.Id, "--restore-instance=$TempInstance", "--backup-instance=$SourceInstance", '--quiet')

    Write-Output "== 3. bucket temporário $TempBucket"
    $bucketStarted = $true
    Invoke-Checked @('storage', 'buckets', 'create', "gs://$TempBucket", "--location=$Region", '--soft-delete-duration=0', '--public-access-prevention', '--uniform-bucket-level-access')

    Write-Output '== 4. conferência do banco e dos arquivos'
    Start-Proxy $SourceInstance 5433
    Start-Proxy $TempInstance 5434
    $url = (& gcloud secrets versions access latest "--secret=$($Target.Secret)" "--project=$Project" 2>$null) -join ''
    if ($url -notmatch '^postgresql://([^:]+):([^@]+)@/([^?]+)\?host=') { throw 'Segredo em formato inesperado.' }
    $env:DRILL_SOURCE_URL = "postgresql://$($Matches[1]):$($Matches[2])@127.0.0.1:5433/$($Matches[3])?sslmode=disable"
    $env:DRILL_RESTORED_URL = "postgresql://$($Matches[1]):$($Matches[2])@127.0.0.1:5434/$($Matches[3])?sslmode=disable"
    $url = $null
    $env:BACKUP_VAULT = $Target.Vault
    $env:BACKUP_ACCESS_TOKEN = (& gcloud auth print-access-token) -join ''
    $env:PYTHONPATH = Join-Path $Root 'backend'
    & $Python -m app.backup.drill --at $backup.Start --started $Started.ToString('o') --environment $Environment --target $TempBucket
    $passed = ($LASTEXITCODE -eq 0)
} finally {
    Remove-Item Env:\DRILL_SOURCE_URL, Env:\DRILL_RESTORED_URL, Env:\BACKUP_ACCESS_TOKEN, Env:\BACKUP_VAULT -ErrorAction SilentlyContinue
    foreach ($process in $Proxies) {
        if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue }
    }
    if ($Keep) {
        Write-Output "== -Keep: $TempInstance e $TempBucket mantidos. Têm cópia dos dados e custam por hora: apague à mão."
    } else {
        Write-Output '== 6. limpeza'
        if ($bucketStarted) {
            & gcloud storage rm --recursive "gs://$TempBucket" "--project=$Project" --quiet *> $null
            & gcloud storage buckets describe "gs://$TempBucket" "--project=$Project" *> $null
            if ($LASTEXITCODE -eq 0) { $leftovers += "bucket $TempBucket" }
        }
        if ($instanceStarted) {
            & gcloud sql instances delete $TempInstance "--project=$Project" --quiet *> $null
            & gcloud sql instances describe $TempInstance "--project=$Project" *> $null
            if ($LASTEXITCODE -eq 0) { $leftovers += "instância $TempInstance" }
        }
        if ($leftovers) { Write-Warning "NÃO APAGADO, apague à mão agora: $($leftovers -join '; ')" }
        else { Write-Output '   nada temporário ficou para trás' }
    }
}
Write-Output "== RESULTADO: $(if ($passed) { 'RESTAURAÇÃO APROVADA' } else { 'RESTAURAÇÃO REPROVADA: veja os números acima' })"
if (-not $passed -or $leftovers) { exit 1 }
# Sem isto, sairia com o código da última conferência da limpeza, que falha de propósito.
exit 0
