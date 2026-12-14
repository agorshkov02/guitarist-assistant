[CmdletBinding(DefaultParameterSetName='Install')]
param(
 [Parameter(ParameterSetName='Update')][switch]$Update,
 [Parameter(ParameterSetName='Check')][switch]$Check,
 [Parameter(ParameterSetName='Repair')][switch]$Repair
)
$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'GuitaristAssistant'
$settings=Join-Path $dir 'settings.json'
$existing=$Update -or $Repair -or $Check
if ($existing) {
 if(!(Test-Path -LiteralPath $settings -PathType Leaf)){throw 'Missing settings.json. Run setup.cmd for initial installation.'}
 $saved=Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json
 if($saved.version -ne 1){throw 'Unsupported settings'}
 if($saved.resourcePath -notmatch '^[A-Za-z]:[\\/]|^\\\\'){throw 'Expected absolute resourcePath'}
 $resourceItem=Get-Item -LiteralPath $saved.resourcePath
 if(!$resourceItem.PSIsContainer -or ($resourceItem.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Invalid resource directory'}
 $resource=$resourceItem.FullName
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
$manifest=Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'bridge.config.json') | ConvertFrom-Json
$edition=if($pkg.edition -eq 'core'){'core'}else{'full'}
$version="$($pkg.version)-v$($manifest.protocol)-$edition"
if($version -notmatch '^[\d.]+-v\d+-(core|full)$'){throw 'Invalid bridge version'}
$modules=@($manifest.core)
if($edition -eq 'full'){$modules+=@($manifest.full)}
$target=Join-Path $resource "Scripts\GuitaristAssistant\$version"
$node=Join-Path $base 'node.exe'
if(!(Test-Path -LiteralPath $node)){ $node=(Get-Command node.exe).Source }
$server=Join-Path $base 'dist\server.js'
if(!(Test-Path -LiteralPath $server)){throw 'Build server first'}
$toml=Join-Path $dir "guitarist-$version.toml"
$fragment='[mcp_servers.guitarist]'+[Environment]::NewLine+'command = '+(ConvertTo-Json $node)+[Environment]::NewLine+'args = ['+(ConvertTo-Json $server)+']'
if(!$Check -and !$Repair){
 if(Test-Path -LiteralPath $target){throw 'Existing scripts preserved'}
 if(Test-Path -LiteralPath $toml){throw 'Existing MCP fragment preserved'}
}
# Do the entire comparison before creating any files. Never mix edited and stock modules.
foreach($folder in @((Join-Path $resource 'Scripts'),(Join-Path $resource 'Scripts\GuitaristAssistant'),$target)){
 if(Test-Path -LiteralPath $folder){
  $item=Get-Item -LiteralPath $folder -Force
  if(!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Invalid scripts directory: $folder"}
 }
}
$missing=@()
foreach($name in $modules){
 if($name -notmatch '^[a-z0-9_]+$'){throw 'Invalid Lua module name'}
 $source=Join-Path $base "reaper\$name.lua"
 $dest=Join-Path $target "$name.lua"
 if(!(Test-Path -LiteralPath $source -PathType Leaf)){throw "Incomplete package: $name.lua"}
 if(!(Test-Path -LiteralPath $dest)){$missing+=$name;continue}
 $item=Get-Item -LiteralPath $dest -Force
 if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Invalid module: $dest"}
 $original=[IO.File]::ReadAllText($source).Replace("`r`n","`n").TrimEnd()
 $installed=[IO.File]::ReadAllText($dest).Replace("`r`n","`n").TrimEnd()
 if($original -cne $installed){throw "Modified module preserved: $dest. Compare with the matching release."}
}
$needToml=!(Test-Path -LiteralPath $toml)
if($Check){
 if($missing.Count -or $needToml){throw "Missing modules: $($missing -join ', '); missing MCP fragment: $needToml. Run setup.cmd -Repair."}
 Write-Output "OK: $($modules.Count) Lua modules and MCP fragment present. Run doctor.cmd to check heartbeat."
}else{
 [void][IO.Directory]::CreateDirectory($target)
 foreach($name in $missing){
  [IO.File]::Copy((Join-Path $base "reaper\$name.lua"),(Join-Path $target "$name.lua"),$false)
 }
 if($needToml){Write-NewText $toml $fragment}
}
if(!$needToml -and [IO.File]::ReadAllText($toml).Trim() -cne $fragment){
 Write-Warning 'Existing MCP fragment differs from this installation. Preserved. Verify command and args in Codex.'
}
if(!$existing){
Write-NewText $pin (Get-FileHash -LiteralPath $exe.FullName -Algorithm SHA256).Hash
Write-NewText $settings ($config|ConvertTo-Json -Depth 4)
}
Write-Output "REAPER Actions (run once if offline): $target\bridge.lua. MCP fragment: $toml"
