#requires -Version 7.0
param(
    [Parameter(Mandatory)][string]$Path,
    [Parameter(Mandatory)][ValidatePattern('^\{[0-9a-fA-F-]{36}\}$')][string]$TrackId
)
$ErrorActionPreference = 'Stop'
$source = (Get-Item -LiteralPath $Path).FullName
if ([IO.Path]::GetExtension($source) -ine '.rpp') { throw 'Expected an RPP file' }
$before = (Get-FileHash -LiteralPath $source).Hash
$matchesFound = @(& "$PSScriptRoot/check-piano.ps1" -Path $source -TrackId $TrackId)
if ($matchesFound.Count -ne 1 -or !$matchesFound[0].Enabled) {
    throw 'Expected exactly one enabled American Home Grand on the selected track'
}
$lines = Get-Content -LiteralPath $source -Encoding utf8
if ((Get-FileHash -LiteralPath $source).Hash -ne $before) { throw 'Project changed during export' }
$target = $false
$blocks = @()
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*<TRACK\s+(\{[^}]+\})') { $target = $Matches[1] -eq $TrackId }
    if (!$target -or $lines[$i] -notmatch '^(\s*)<VST "VST3i: Analog Lab V \(Arturia\)" ') { continue }
    $indent = $Matches[1]
    $first = $i
    while ($i -lt $lines.Count -and $lines[$i].Trim() -ne '>') { $i++ }
    if ($i -eq $lines.Count) { throw 'Incomplete plugin state' }
    $blocks += ,@($lines[$first..$i] | ForEach-Object { $_ -replace "^$indent", '' })
}
if ($blocks.Count -ne 1) { throw 'Ambiguous plugin state' }
$dir = Join-Path $PSScriptRoot '../assets'
[void][IO.Directory]::CreateDirectory($dir)
$file = Join-Path $dir 'American Home Grand.RfxChain'
$stream = [IO.File]::Open($file, 'CreateNew', 'Write', 'None')
try {
    $content = @('BYPASS 0 0 0') + $blocks[0] + @('WAK 0 0', '')
    $bytes = [Text.Encoding]::UTF8.GetBytes(($content -join [Environment]::NewLine))
    $stream.Write($bytes, 0, $bytes.Length)
} finally { $stream.Dispose() }
$file
