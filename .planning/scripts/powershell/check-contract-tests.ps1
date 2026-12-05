[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Slug, [switch]$Write, [string[]]$Paths)
$ErrorActionPreference = 'Stop'
$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$arguments = @((Join-Path $repoRoot 'scripts/check-contract-tests.cjs'), '--slug', $Slug)
if ($Write) { $arguments += @('--write', '--paths'); $arguments += $Paths }
& node @arguments
if ($LASTEXITCODE -ne 0) { throw 'Falha na verificação dos contratos.' }
