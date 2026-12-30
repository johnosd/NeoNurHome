<#
.SYNOPSIS
  Sobe do zero a infraestrutura de nuvem do NeoNurHome, no projeto do cliente.

.DESCRIPTION
  Orquestra, na ordem certa, as etapas idempotentes de scripts/deploy/provision.ps1.
  Por padrão é DRY-RUN: mostra o que faria e não cria nada. Só com -Execute cria recursos
  (alguns são cobráveis) e SÓ depois de autorização expressa do usuário.

  Projeto e região são fixos e explícitos. O script recusa executar se o gcloud não estiver
  logado na conta do cliente (casaderepousobelotti@gmail.com) e aponta a cota de chamadas
  para o projeto do cliente apenas neste processo, sem alterar a sua configuração global.

  Leia infra/README.md antes: ele lista o que o script NÃO faz (variáveis do GitHub, DNS,
  migrações, primeiro gestor, publicação).

.EXAMPLE
  .\infra\up.ps1                                  # mostra o plano completo (nada é criado)
  .\infra\up.ps1 -Execute                         # cria tudo (pede conta do cliente já logada)
  .\infra\up.ps1 -Execute -Steps sql,sql-user     # só o banco e os segredos
  .\infra\up.ps1 -Execute -SqlTier db-g1-small    # banco maior (custo maior)
  .\infra\up.ps1 -Steps backup,monitoring -AlertEmail <e-mail> -Execute   # depois de a prévia ter imagem
#>
[CmdletBinding()]
param(
    [switch]$Execute,
    [string[]]$Steps = @('apis', 'registry', 'identities', 'federation', 'preview-service', 'sql', 'sql-user', 'storage', 'preview-db'),
    # Se informado (ex.: 220BRL), inclui a etapa budget, que cria o alerta de orçamento.
    [string]$BudgetAmount,
    # Etapa monitoring: quem recebe os avisos (nunca gravar o endereço no repositório).
    [string]$AlertEmail,
    # Etapas opcionais que mexem no domínio público (ver README antes de usar).
    [switch]$IncludeHosting,
    [switch]$IncludeDomain,
    [ValidateSet('neonurhome', 'neonurhome-preview')]
    [string]$HostingService = 'neonurhome',
    [string]$SqlTier = 'db-f1-micro',
    [string]$StorageLocation = 'southamerica-east1',
    [string]$ExpectedAccount = 'casaderepousobelotti@gmail.com'
)
$ErrorActionPreference = 'Stop'

$Project = 'app-casa-repouso'
$Provision = Join-Path $PSScriptRoot '..\scripts\deploy\provision.ps1'
# Ordem canônica: cada etapa depende das anteriores (APIs, registro, identidades e federação
# antes dos serviços; instância antes dos usuários; hosting só com o serviço existente).
$Order = @('apis', 'registry', 'identities', 'federation', 'preview-service', 'budget', 'sql', 'sql-user', 'storage', 'preview-db', 'sql-retention', 'backup', 'monitoring', 'hosting', 'domain')

if ($BudgetAmount -and $Steps -notcontains 'budget') { $Steps += 'budget' }
if ($IncludeHosting -and $Steps -notcontains 'hosting') { $Steps += 'hosting' }
if ($IncludeDomain -and $Steps -notcontains 'domain') { $Steps += 'domain' }
foreach ($step in $Steps) {
    if ($Order -notcontains $step) { throw "Etapa desconhecida: $step. Válidas: $($Order -join ', ')" }
}
$Plan = @($Order | Where-Object { $Steps -contains $_ })

# A cota das chamadas vai para o projeto do cliente (a conta do cliente não tem acesso ao
# projeto de cota que o gcloud usaria por padrão). Vale só para este processo.
$env:CLOUDSDK_BILLING_QUOTA_PROJECT = $Project
$env:CLOUDSDK_CORE_DISABLE_PROMPTS = '1'

$active = (& gcloud auth list '--filter=status:ACTIVE' '--format=value(account)' 2>$null | Select-Object -First 1)
if ($active -ne $ExpectedAccount) {
    $message = "gcloud está com a conta '$active', e a conta do cliente é '$ExpectedAccount'. Rode: gcloud auth login (escolha a conta do cliente)."
    if ($Execute) { throw $message }
    Write-Warning $message
}

$mode = if ($Execute) { 'EXECUÇÃO REAL' } else { 'DRY-RUN (nada é criado)' }
Write-Output "== NeoNurHome infra · projeto $Project · conta $active · $mode"
Write-Output "Plano: $($Plan -join ' → ')"
if ($Plan -contains 'sql') {
    Write-Output "Aviso de custo: Cloud SQL ($SqlTier, PostgreSQL 17, Enterprise) é cobrado enquanto existir; preço oficial NÃO verificado (infra/README.md, seção Custos)."
}
if ($Plan -contains 'storage') {
    Write-Output "Aviso de custo: buckets do Cloud Storage em $StorageLocation não têm franquia gratuita e exigem o plano Blaze do Firebase (ADR-011)."
}
if ($Plan -contains 'hosting' -or $Plan -contains 'domain') {
    Write-Output "Aviso: hosting e domain mexem no endereço público casaderepousobelotti.com.br; com -HostingService neonurhome-preview o domínio passa a mostrar a PRÉVIA."
}

foreach ($step in $Plan) {
    Write-Output ""
    Write-Output "---- etapa: $step"
    $arguments = @{ Step = $step }
    switch ($step) {
        'budget' { $arguments.BudgetAmount = $BudgetAmount; if ($Execute) { $arguments.Execute = $true } }
        'monitoring' { $arguments.AlertEmail = $AlertEmail; if ($Execute) { $arguments.Execute = $true } }
        { $_ -in @('sql-retention', 'backup') } { if ($Execute) { $arguments.Execute = $true } }
        'hosting' { $arguments.HostingService = $HostingService; if (-not $Execute) { $arguments.DryRun = $true } }
        'sql' { $arguments.SqlTier = $SqlTier; if ($Execute) { $arguments.Execute = $true } }
        'sql-user' { if ($Execute) { $arguments.Execute = $true } }
        'preview-db' { if (-not $Execute) { $arguments.DryRun = $true } }
        'storage' { $arguments.StorageLocation = $StorageLocation; if ($Execute) { $arguments.Execute = $true } }
        default { if (-not $Execute) { $arguments.DryRun = $true } }
    }
    if ($step -eq 'budget' -and -not $BudgetAmount) { throw 'A etapa budget exige -BudgetAmount (ex.: 220BRL).' }
    & $Provision @arguments
}

Write-Output ""
Write-Output "== Fim do plano ($mode). Faltam, fora deste script: variáveis do GitHub, DNS, migrações, primeiro gestor e publicação (infra/README.md, seção 'Fora do script')."
