param([switch]$Update)
$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'GuitaristAssistant'
$settings=Join-Path $dir 'settings.json'
if ($Update) {
 $saved=Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json
 if($saved.version -ne 1){throw 'Unsupported settings'}
 $resource=(Get-Item -LiteralPath $saved.resourcePath).FullName
} else {
if (Test-Path -LiteralPath $settings) { throw 'Existing settings preserved' }
function Read-DirectoryPath([string]$prompt) {
 $item=Get-Item -LiteralPath (Read-Host $prompt)
 if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Invalid directory'}
 return $item.FullName
}
$exe=Get-Item -LiteralPath (Read-Host 'Full path to reaper.exe')
if ($exe.Name -ine 'reaper.exe' -or $exe.PSIsContainer) {throw 'Invalid executable'}
if ($exe.VersionInfo.ProductVersion -notmatch '^(\d+)\.(\d+)' -or [int]$Matches[1] -lt 7 -or ([int]$Matches[1] -eq 7 -and [int]$Matches[2] -lt 86)) { throw 'REAPER 7.86 or newer required for project creation' }
$signature=Get-AuthenticodeSignature -LiteralPath $exe.FullName
if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Cockos'){throw 'Publisher not verified'}
$resource=Read-DirectoryPath 'REAPER resource directory'
$profile=Read-Host 'Profile ID (letters, digits, underscore)'
if ($profile -notmatch '^[a-zA-Z0-9_]{1,80}$') {throw 'Invalid profile'}
$config=[ordered]@{
 version=1
 profile=$profile
 reaperExe=$exe.FullName
 resourcePath=$resource
 projectsRoot=Read-DirectoryPath 'Projects directory'
 importRoot=Read-DirectoryPath 'Scores directory'
 readOnlyFxRoots=@(Read-DirectoryPath 'FXChains directory')
}
[void][IO.Directory]::CreateDirectory($dir)
$pin=Join-Path $dir 'reaper.sha256'
if(Test-Path -LiteralPath $pin){throw 'Existing executable pin preserved'}
}
function Write-NewText($path,$text) {
 $file=[IO.File]::Open($path,[IO.FileMode]::CreateNew)
 try {
  $bytes=[Text.Encoding]::UTF8.GetBytes($text)
  $file.Write($bytes,0,$bytes.Length)
 } finally { $file.Dispose() }
}
$base=Split-Path -Parent $PSScriptRoot
$pkg=Get-Content -Raw -LiteralPath (Join-Path $base 'package.json') | ConvertFrom-Json
$version=$pkg.version+'-v3-'+$(if($pkg.edition -eq 'core'){'core'}else{'full'})
$target=Join-Path $resource "Scripts\GuitaristAssistant\$version"
$node=Join-Path $base 'node.exe'
if(!(Test-Path -LiteralPath $node)){ $node=(Get-Command node.exe).Source }
$server=Join-Path $base 'dist\server.js'
if(!(Test-Path -LiteralPath $server)){throw 'Build server first'}
if(Test-Path -LiteralPath $target){throw 'Existing scripts preserved'}
[void][IO.Directory]::CreateDirectory($target)
Get-ChildItem -LiteralPath (Join-Path $base 'reaper') -File -Filter '*.lua' | ForEach-Object {
 [IO.File]::Copy($_.FullName,(Join-Path $target $_.Name),$false)
}
$toml=Join-Path $dir "guitarist-$version.toml"
Write-NewText $toml ('[mcp_servers.guitarist]'+[Environment]::NewLine+'command = '+(ConvertTo-Json $node)+[Environment]::NewLine+'args = ['+(ConvertTo-Json $server)+']')
if(!$Update){
Write-NewText $pin (Get-FileHash -LiteralPath $exe.FullName -Algorithm SHA256).Hash
Write-NewText $settings ($config|ConvertTo-Json -Depth 4)
}
Write-Output "Load $target\bridge.lua in REAPER Actions. MCP fragment: $toml"