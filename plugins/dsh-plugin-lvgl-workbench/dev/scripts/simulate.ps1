param([string]$Project)
$ErrorActionPreference='Stop'
if($Project){$Project=(Resolve-Path -LiteralPath $Project).Path}
Set-Location "$PSScriptRoot/.."
. ./isolate.ps1
if(!(Test-Path .local/lvgl-9.3.0/src)){throw 'Run scripts/fetch-lvgl.ps1 first'}
if($Project){node scripts/generate.mjs $Project}else{node scripts/generate.mjs}
if($LASTEXITCODE){throw 'Invalid UI project'}
pwsh -NoProfile -File scripts/build-pc.ps1
if($LASTEXITCODE){throw 'PC build failed'}
& ./.local/pc/workbench.exe
