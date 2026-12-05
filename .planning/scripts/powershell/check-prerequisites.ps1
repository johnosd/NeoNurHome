[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidateSet('specify','plan','execute','converge')][string]$Stage,
    [string]$Slug,
    [switch]$Json
)
$ErrorActionPreference = 'Stop'
$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$constitution = Join-Path $repoRoot '.planning/memory/constitution.md'
if ($Stage -ne 'specify' -and -not (Test-Path -LiteralPath $constitution -PathType Leaf)) {
    throw 'constitution não existe. Crie a constitution antes de planejar'
}
if ($Stage -ne 'specify' -and [string]::IsNullOrWhiteSpace($Slug)) { throw 'Informe -Slug.' }
if ($Slug -and $Slug -notmatch '^\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*$') { throw 'Slug inválido.' }
$featureDir = if ($Slug) { Join-Path $repoRoot ".sdd/specs/$Slug" } else { $null }
if ($Stage -ne 'specify') {
    if (-not (Test-Path -LiteralPath (Join-Path $featureDir 'spec.md') -PathType Leaf)) { throw 'spec.md não existe. Rode sdd-specify primeiro.' }
    if ($Stage -in @('execute','converge')) {
        foreach ($file in @('plan.md','tasks.md')) {
            if (-not (Test-Path -LiteralPath (Join-Path $featureDir $file) -PathType Leaf)) { throw "$file não existe. Rode sdd-plan primeiro." }
        }
    }
} elseif (-not (Test-Path -LiteralPath $constitution)) { Write-Warning 'Constitution ausente; será exigida no sdd-plan.' }
$result = [ordered]@{ REPO_ROOT=$repoRoot; FEATURE_DIR=$featureDir; SLUG=$Slug; STAGE=$Stage; CONSTITUTION_FILE=$constitution }
if ($featureDir) {
    $result.SPEC_FILE = Join-Path $featureDir 'spec.md'
    $result.PLAN_FILE = Join-Path $featureDir 'plan.md'
    $result.TASKS_FILE = Join-Path $featureDir 'tasks.md'
}
if ($Json) { $result | ConvertTo-Json } else { [PSCustomObject]$result }
