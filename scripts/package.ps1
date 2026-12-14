param([switch]$Core)
$ErrorActionPreference='Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
 & node.exe scripts/package.mjs $(if($Core){'core'}else{'full'})
 if($LASTEXITCODE){throw 'Package build failed'}
}finally{Pop-Location}
