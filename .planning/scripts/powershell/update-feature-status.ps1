[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$Slug,
    [string]$Status,
    [switch]$Json
)
$ErrorActionPreference = 'Stop'
if ($Slug -notmatch '^\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*$') { throw 'Slug inválido.' }
if ($PSBoundParameters.ContainsKey('Status') -and
    ([string]::IsNullOrWhiteSpace($Status) -or $Status -match '[|\r\n]')) { throw 'Status inválido.' }

$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$backlog = Join-Path $repoRoot '.planning/backlog.md'
$taskFile = Join-Path $repoRoot ".sdd/specs/$Slug/tasks.md"
$lines = [IO.File]::ReadAllLines($backlog, [Text.Encoding]::UTF8)
$section = -1
for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^## Features\s*$') { $section = $i; break }
}
if ($section -lt 0) { throw 'Seção Features ausente; nenhuma alteração feita.' }
$end = $lines.Length
for ($i = $section + 1; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^## ') { $end = $i; break }
}
$headerIndex = -1
for ($i = $section + 1; $i -lt $end; $i++) {
    if ($lines[$i] -match '^\|\s*Slug\s*\|') { $headerIndex = $i; break }
}
if ($headerIndex -lt 0 -or $headerIndex + 1 -ge $end) { throw 'Tabela Features inválida.' }
function Read-Cells([string]$Line) {
    @($Line.Trim().Trim('|').Split('|') | ForEach-Object { $_.Trim() })
}
$headers = @(Read-Cells $lines[$headerIndex])
$slugColumn = [array]::IndexOf($headers, 'Slug')
$statusColumn = [array]::IndexOf($headers, 'Status')
$progressColumn = [array]::IndexOf($headers, 'Progresso')
if ($slugColumn -lt 0 -or $statusColumn -lt 0) { throw 'Colunas Slug/Status ausentes.' }
if ($lines[$headerIndex + 1] -notmatch '^\|[\s:|\-]+\|$') { throw 'Separador da tabela inválido.' }

$target = -1
$tableEnd = $headerIndex + 2
for ($i = $tableEnd; $i -lt $end -and $lines[$i] -match '^\|'; $i++) {
    $cells = @(Read-Cells $lines[$i])
    if ($cells.Count -ne $headers.Count) { throw 'Quantidade de colunas inválida; nenhuma alteração feita.' }
    if ($cells[$slugColumn] -eq $Slug) {
        if ($target -ge 0) { throw 'Feature duplicada; nenhuma alteração feita.' }
        $target = $i
    }
    $tableEnd = $i + 1
}
if ($target -lt 0) { throw 'Feature não encontrada; nenhuma alteração feita.' }

$completed = $null
$total = $null
$percent = $null
if (Test-Path -LiteralPath $taskFile -PathType Leaf) {
    $taskText = [IO.File]::ReadAllText($taskFile, [Text.Encoding]::UTF8)
    # Contar tasks Txxx, sem duplicar os gates do Checklist de Release.
    $tasks = [regex]::Matches($taskText, '(?m)^- \[([ xX])\] (T\d{3,})\b')
    $ids = @($tasks | ForEach-Object { $_.Groups[2].Value })
    if (@($ids | Select-Object -Unique).Count -ne $ids.Count) { throw 'IDs de task duplicados.' }
    $total = $tasks.Count
    $completed = @($tasks | Where-Object { $_.Groups[1].Value -match '[xX]' }).Count
    $percent = if ($total) { [math]::Round(100 * $completed / $total, 2) } else { 0 }
    if ($progressColumn -lt 0) {
        $progressColumn = $headers.Count
        $headers += 'Progresso'
        for ($i = $headerIndex + 2; $i -lt $tableEnd; $i++) { $lines[$i] = $lines[$i].TrimEnd() + '  |' }
        $lines[$headerIndex] = '| ' + ($headers -join ' | ') + ' |'
        $lines[$headerIndex + 1] = '| ' + ((@($headers | ForEach-Object { '---' })) -join ' | ') + ' |'
    }
} elseif (-not $PSBoundParameters.ContainsKey('Status')) {
    throw 'tasks.md ausente; não é possível recalcular progresso.'
}

$cells = @(Read-Cells $lines[$target])
if ($PSBoundParameters.ContainsKey('Status')) { $cells[$statusColumn] = $Status }
if ($null -ne $total) {
    $percentText = $percent.ToString('0.##', [Globalization.CultureInfo]::InvariantCulture)
    $cells[$progressColumn] = "$completed/$total ($percentText%)"
}
$lines[$target] = '| ' + ($cells -join ' | ') + ' |'
[IO.File]::WriteAllText($backlog, ($lines -join "`n") + "`n", (New-Object Text.UTF8Encoding($false)))

$result = [ordered]@{ Slug=$Slug; Status=$cells[$statusColumn]; Completed=$completed; Total=$total; Percent=$percent }
if ($Json) { $result | ConvertTo-Json } else { Write-Output "$Slug -> $($cells[$statusColumn]); $completed/$total tasks" }
