<#
.SYNOPSIS
  Aplica as migrações e cria o primeiro gestor no banco do Cloud SQL, por Cloud SQL Auth Proxy.

.DESCRIPTION
  Sobe o proxy oficial (componente `cloud-sql-proxy` do gcloud) em 127.0.0.1, lê a URL do banco
  do Secret Manager SÓ EM MEMÓRIA (nunca imprime nem grava), troca o host pelo do proxy e roda
  `python -m app.db.migrate` e, se pedido, `python -m app.access.bootstrap create-manager`.
  Ao terminar, derruba o proxy e limpa as variáveis do processo.

  Sem -Execute só mostra o plano: nada é lido nem alterado na nuvem.

  Exige a conta do cliente no gcloud (casaderepousobelotti@gmail.com). A produção só com
  -AllowProduction: nela entram contas REAIS, e antes disso o backup e o ensaio de restauração
  precisam ter sido feitos (ADR-001).

  Pré-requisito único: gcloud components install cloud-sql-proxy

.EXAMPLE
  .\infra\db.ps1 -Environment preview -Migrate                          # só mostra o plano
  .\infra\db.ps1 -Environment preview -Migrate -Execute
  .\infra\db.ps1 -Environment preview -Migrate -Manager gestor.demo -ManagerName "Gestor de Demonstração" -GeneratePassword -Execute
  .\infra\db.ps1 -Environment preview -Manager gestor.demo -ManagerName "Gestor" -Execute        # senha digitada, sem eco
  .\infra\db.ps1 -Environment production -AllowProduction -ResetPassword <usuario> -Execute       # resgate: nenhum gestor consegue entrar
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('preview', 'production')]
    [string]$Environment,
    [switch]$Migrate,
    [string]$Manager,
    [string]$ManagerName = 'Gestor',
    # Gera uma senha temporária aleatória (troca obrigatória no primeiro acesso) e a mostra UMA vez.
    [switch]$GeneratePassword,
    # Resgate do único gestor: senha temporária digitada sem eco, por quem vai usá-la.
    [string]$ResetPassword,
    [switch]$AllowProduction,
    [switch]$Execute,
    [int]$Port = 5433,
    [string]$ExpectedAccount = 'casaderepousobelotti@gmail.com'
)
$ErrorActionPreference = 'Stop'

$Project = 'app-casa-repouso'
$Region = 'southamerica-east1'
$Instance = 'neonurhome-db'
$Connection = "${Project}:${Region}:${Instance}"
$Targets = @{
    preview    = @{ Secret = 'database-url-preview'; Database = 'neonurhome_preview' }
    production = @{ Secret = 'database-url'; Database = 'neonurhome' }
}
$Target = $Targets[$Environment]
$Root = Resolve-Path (Join-Path $PSScriptRoot '..')
$Python = if ($IsLinux -or $IsMacOS) { Join-Path $Root '.venv/bin/python' } else { Join-Path $Root '.venv\Scripts\python.exe' }

if (-not $Migrate -and -not $Manager -and -not $ResetPassword) { throw 'Informe -Migrate, -Manager ou -ResetPassword.' }
if ($Environment -eq 'production' -and -not $AllowProduction) {
    throw 'Produção recebe contas reais: use -AllowProduction só depois do backup e do ensaio de restauração (ADR-001).'
}
if (-not $Execute) {
    Write-Output "DRY-RUN ($Environment). Com -Execute faria, no banco $($Target.Database) de ${Instance}:"
    if ($Migrate) { Write-Output '  - aplicar as migrações pendentes (sem volta automática: faça o backup antes)' }
    if ($Manager) { Write-Output "  - criar o gestor $Manager" }
    if ($ResetPassword) { Write-Output "  - redefinir a senha de $ResetPassword, digitada sem eco, e encerrar as sessões dessa conta" }
    return
}
if (-not (Test-Path $Python)) { throw "Ambiente Python ausente em $Python (uv venv --python 3.14 .venv)." }

$env:CLOUDSDK_BILLING_QUOTA_PROJECT = $Project
$env:CLOUDSDK_CORE_DISABLE_PROMPTS = '1'
$active = (& gcloud auth list '--filter=status:ACTIVE' '--format=value(account)' 2>$null | Select-Object -First 1)
if ($active -ne $ExpectedAccount) {
    throw "gcloud está com a conta '$active'; a conta do cliente é '$ExpectedAccount'. Rode: gcloud auth login."
}

$proxy = (Get-Command cloud-sql-proxy -ErrorAction SilentlyContinue).Source
if (-not $proxy) {
    $sdk = (& gcloud info '--format=value(installation.sdk_root)' 2>$null)
    $candidate = Join-Path $sdk 'bin\cloud-sql-proxy.exe'
    if ($sdk -and (Test-Path $candidate)) { $proxy = $candidate }
}
if (-not $proxy) { throw 'cloud-sql-proxy não encontrado. Rode: gcloud components install cloud-sql-proxy' }

$log = Join-Path ([System.IO.Path]::GetTempPath()) ("neonur-proxy-" + [guid]::NewGuid().ToString('N') + '.log')
$process = $null
try {
    Write-Output "== $Environment · banco $($Target.Database) · proxy em 127.0.0.1:$Port"
    $process = Start-Process -FilePath $proxy -ArgumentList @($Connection, '--port', $Port, '--address', '127.0.0.1', '--gcloud-auth') `
        -PassThru -WindowStyle Hidden -RedirectStandardError $log
    $ready = $false
    foreach ($attempt in 1..40) {
        Start-Sleep -Milliseconds 750
        if ($process.HasExited) { throw "O proxy encerrou ao iniciar. Veja: $log" }
        try {
            $client = New-Object System.Net.Sockets.TcpClient
            $client.Connect('127.0.0.1', $Port)
            $client.Close()
            $ready = $true
            break
        } catch { }
    }
    if (-not $ready) { throw 'O proxy não abriu a porta a tempo.' }

    # URL do segredo (host por soquete do Cloud Run) -> URL local pelo proxy. Nunca é impressa.
    $secretUrl = (& gcloud secrets versions access latest "--secret=$($Target.Secret)" "--project=$Project" 2>$null) -join ''
    if ($secretUrl -notmatch '^postgresql://([^:]+):([^@]+)@/([^?]+)\?host=') {
        throw "O segredo $($Target.Secret) não está no formato esperado."
    }
    $env:DATABASE_URL = "postgresql://$($Matches[1]):$($Matches[2])@127.0.0.1:$Port/$($Matches[3])?sslmode=disable"
    $secretUrl = $null
    $env:PYTHONPATH = Join-Path $Root 'backend'

    if ($Migrate) {
        Write-Output '-- migrações'
        & $Python -m app.db.migrate
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao aplicar as migrações (veja a mensagem acima).' }
    }
    if ($Manager) {
        Write-Output "-- primeiro gestor: $Manager"
        if ($GeneratePassword) {
            $bytes = New-Object byte[] 12
            [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
            $temporary = ([Convert]::ToBase64String($bytes) -replace '[^A-Za-z0-9]', '') + 'a1'
            $temporary | & $Python -m app.access.bootstrap create-manager --username $Manager --name $ManagerName --password-stdin
            if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar o gestor.' }
            Write-Output "Senha temporária de $Manager (troca obrigatória no primeiro acesso; mostrada só agora): $temporary"
        } else {
            & $Python -m app.access.bootstrap create-manager --username $Manager --name $ManagerName
            if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar o gestor.' }
        }
    }
    if ($ResetPassword) {
        Write-Output "-- nova senha temporária de $ResetPassword"
        & $Python -m app.access.bootstrap reset-password --username $ResetPassword
        if ($LASTEXITCODE -ne 0) { throw 'A senha não foi redefinida (veja a mensagem acima).' }
    }
} finally {
    Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
    if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue }
    Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue
}
Write-Output '== concluído (proxy encerrado)'
