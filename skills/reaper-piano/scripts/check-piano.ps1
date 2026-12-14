param(
    [Parameter(Mandatory)][string]$Path,
    [string]$TrackId
)
$ErrorActionPreference = 'Stop'
$lines = Get-Content -LiteralPath $Path -Encoding UTF8
$track = ''
$found = 0
for ($i = 1; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*<TRACK\s+(\{[^}]+\})') { $track = $Matches[1] }
    if ($TrackId -and $track -ne $TrackId) { continue }
    if ($lines[$i] -notmatch '^\s*<VST "VST3i: Analog Lab V \(Arturia\)" ') { continue }
    if ($lines[$i-1] -notmatch '^\s*BYPASS (\d+) (\d+)') { throw 'Unknown FX bypass state' }
    $enabled = $Matches[1] -eq '0' -and $Matches[2] -eq '0'
    $state = [Text.StringBuilder]::new()
    for ($i++; $i -lt $lines.Count -and $lines[$i].Trim() -ne '>'; $i++) {
        $bytes = [Convert]::FromBase64String($lines[$i].Trim())
        [void]$state.Append([Text.Encoding]::ASCII.GetString($bytes))
    }
    if ($i -ge $lines.Count) { throw 'Truncated FX block' }
    if ($state.ToString() -cnotmatch 'serialization::archive [\d ]{1,80} 19 American Home Grand 7 Factory ') {
        throw "Could not confirm American Home Grand in track $track"
    }
    $found++
    [pscustomobject]@{ TrackId=$track; Preset='American Home Grand'; Enabled=$enabled }
}
if (!$found) { throw 'No matching Analog Lab V VST3i block' }
