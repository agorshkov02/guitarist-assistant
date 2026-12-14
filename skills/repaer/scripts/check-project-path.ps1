param(
    [Parameter(Mandatory)]
    [ValidatePattern('^(?:[0-9a-fA-F]{2})+$')]
    [string] $ProjectHex
)

$ErrorActionPreference = 'Stop'
try {
    $root = Join-Path $env:USERPROFILE "Downloads\Studing Guitar"
    $bytes = New-Object byte[] ($ProjectHex.Length / 2)
    for ($i = 0; $i -lt $bytes.Length; $i++) {
        $bytes[$i] = [Convert]::ToByte($ProjectHex.Substring($i * 2, 2), 16)
    }
    $decoded = [Text.UTF8Encoding]::new($false, $true).GetString($bytes)
    $path = [IO.Path]::GetFullPath($decoded)
    $comparison = [StringComparison]::OrdinalIgnoreCase
    if (-not $path.Equals($decoded, $comparison) -or
        -not $path.StartsWith("$root\", $comparison) -or
        -not [IO.Path]::GetExtension($path).Equals('.rpp', $comparison)) {
        throw 'The save path must be a canonical RPP path inside Studing Guitar.'
    }
    if (-not [IO.Directory]::Exists($root)) {
        throw 'Studing Guitar is not available.'
    }

    $exists = $false
    for ($segment = $path; $segment; $segment = [IO.Path]::GetDirectoryName($segment)) {
        $entry = Get-Item -LiteralPath $segment -Force -ErrorAction SilentlyContinue -ErrorVariable lookupError
        if (-not $entry) {
            if ($lookupError.Where({ $_.CategoryInfo.Category -ne 'ObjectNotFound' })) {
                throw "Cannot inspect $segment"
            }
            continue
        }
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw "Redirected path component: $segment"
        }
        if ($segment -eq $path) {
            if ($entry.PSIsContainer) { throw 'The RPP path is a directory.' }
            if ($entry.IsReadOnly) { throw 'The RPP file is read-only.' }
            $exists = $true
        } elseif (-not $entry.PSIsContainer) {
            throw "A project path component is not a directory: $segment"
        }
    }
    if ($exists) { 'EXISTS' } elseif ([IO.Directory]::Exists([IO.Path]::GetDirectoryName($path))) { 'READY' } else { 'NEW' }
} catch {
    Write-Output $_.Exception.Message
    exit 1
}
