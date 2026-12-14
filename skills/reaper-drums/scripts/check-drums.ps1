#requires -Version 7.2
# Read-only by default. Export only the five verified FX, without project IDs.
param(
    [Parameter(Mandatory)][string]$Path,
    [string]$TrackId,
    [string]$ExportPath
)
$ErrorActionPreference = 'Stop'
$file = Get-Item -LiteralPath $Path
$raw = [IO.File]::ReadAllText($file.FullName).Replace("`r", '')
if ($file.Extension -ieq '.rpp') {
    if ($TrackId -notmatch '^\{[\da-f-]{36}\}$') { throw 'Supply the project track GUID from project_read' }
    $tracks = @([regex]::Split($raw, '(?m)(?=^  <TRACK )') | Where-Object {
        $_.StartsWith("  <TRACK $TrackId", [StringComparison]::OrdinalIgnoreCase)
    })
    if ($tracks.Count -ne 1) { throw 'Expected one matching track' }
    if ($tracks[0] -notmatch '(?m)^    FX 1 *$') { throw 'Track FX disabled or unknown' }
    $fx = [regex]::Match($tracks[0], '(?ms)^    <FXCHAIN *\n(.*?)^    > *$')
    if (!$fx.Success) { throw 'Missing track FX chain' }
    $raw = $fx.Groups[1].Value -replace '(?m)^      ', ''
} elseif ($file.Extension -ine '.RfxChain' -or $TrackId) {
    throw 'Use a .RfxChain alone or an .rpp with -TrackId'
}

$headers = @('<VST "VST3i: EZdrummer 3 (Toontrack) (32 out)" "EZdrummer 3.vst3"',
    '<VST "VST: ReaEQ (Cockos)" reaeq.dll', '<VST "VST: ReaComp (Cockos)" reacomp.dll',
    '<VST "VST: ReaVerbate (Cockos)" reaverbate.dll', '<JS loser/Saturation ""')
# Fingerprints from the matching drum tracks. No plugin binary or user preset is stored here.
$expected = @(
    'A1F02C5FBBCD7BF2C849066B3444D526F6C613DD928C66805D6A926F06275A7F',
    '27E8EE9E1E1CC04BE4FF65E9696AA37185F9BD72B5E0548508975BB7EC3A8111',
    'AEA23D592EBF37FAB8C77DD19A2D01DEC7D3959C6B1206F65B5CA4C7F7DDF275',
    '37B8686507A3A80E4FAAB7F42B7538848F67328EA707EBABDE6A5BF6657F6B8B',
    'DE50B58BDA82C955FEAEA60BC96E4EE0946D67B6A0C5D514E7374D015CD1CAF0'
)
$parts = [regex]::Split($raw, '(?m)^BYPASS ')
if ($parts.Count -ne 6 -or $parts[0] -match '(?m)^<') { throw 'Expected five FX in the main drum chain' }
$output = [Collections.Generic.List[string]]::new()
for ($i=0; $i -lt 5; $i++) {
    $lines = $parts[$i+1].TrimEnd() -split "`n"
    if ($lines[0] -notmatch '^0 0( 0)?$' -or !$lines[1].StartsWith($headers[$i])) {
        throw "Disabled, offline or unexpected FX at slot $($i+1)"
    }
    $end = [array]::IndexOf($lines, '>')
    if ($end -lt 3 -or $end -ge $lines.Count-1) { throw 'Incomplete FX' }
    $tail = $lines[($end+1)..($lines.Count-1)]
    if ($tail -match '^(?!(FXID |FLOATPOS |WAK |PRESETNAME Basic$|MULTIFXLINK 0$))') {
        throw 'Unexpected FX metadata, check routing, mix or automation manually'
    }
    $data = $lines[2..($end-1)]
    if ($i -eq 0) {
        if ($tail -notcontains 'PRESETNAME Basic') { throw 'Expected EZdrummer Basic' }
        $buffer = [IO.MemoryStream]::new()
        foreach ($line in $data) { $buffer.Write([Convert]::FromBase64String($line)) }
        $state = [Text.Encoding]::Latin1.GetString($buffer.ToArray())
        $buffer.Dispose()
        $start = $state.IndexOf('SAMPLER {', [StringComparison]::Ordinal)
        if ($start -lt 0 -or !$state.Contains('EZX3_EZdrummer3_BrightRoom') -or
            !$state.Contains('DrumsMixerPresetName "Classic"')) { throw 'Check Bright Room / Classic' }
        # Ignore the EZdrummer timeline, viewport and empty browser selections.
        $state = $state.Substring($start) -replace '(?m)^(?:TrackLength |VisibleArea |PlayHeadPos |SelectedPaths ""|ExcludedPaths "")[^\n]*\n',''
    } elseif ($i -eq 4) {
        $state = ($data -join ' ').Trim() -replace '\s+', ' '
    } else {
        # The last serialized line contains REAPER's program label.
        $state = ($data[0..($data.Count-2)] -join '') -replace '\s',''
    }
    $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::Latin1.GetBytes($state)))
    if ($digest -ne $expected[$i]) { throw "State differs at slot $($i+1). Inspect this plugin in REAPER." }
    $output.Add('BYPASS 0 0 0')
    $output.AddRange([string[]]$lines[1..$end])
    if ($i -eq 0) { $output.Add('PRESETNAME Basic') }
    $output.Add('WAK 0 0')
}
if ($ExportPath) {
    if ([IO.Path]::GetExtension($ExportPath) -ine '.RfxChain') { throw 'Expected .RfxChain destination' }
    $target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ExportPath)
    $stream = [IO.File]::Open($target, 'CreateNew', 'Write', 'None')
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes(($output -join "`r`n") + "`r`n")
        $stream.Write($bytes, 0, $bytes.Length)
    } finally { $stream.Dispose() }
}
[pscustomobject]@{Match=$true; TrackId=$TrackId; Effects=5; Library='Bright Room'; Mixer='Classic'; Export=$ExportPath}
