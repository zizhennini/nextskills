param([switch]$Test,[switch]$Packed,[string]$TestTools)
$ErrorActionPreference="Stop"
Set-Location "$PSScriptRoot/.."
. ./isolate.ps1
$runtime='D:\Dev\DSH NEXT\resources\runtime\x64\primary-runtime\dependencies\node\bin'
if(Test-Path "$runtime/node.exe"){$env:PATH="$runtime;$env:PATH"}
if(!$TestTools){$TestTools="../../lvgl-workbench/.local/tools"}
$env:MCU_TEST_TOOLS=(Resolve-Path $TestTools).Path
$env:PLAYWRIGHT_BROWSERS_PATH="$local\browsers"
$dsh="$env:MCU_TEST_TOOLS/node_modules/@deepseek-ai/dsh/lib/bin.js"
if(!(Test-Path $dsh)){throw "Missing private DSH test runtime"}
$dir="$env:DSH_HOME/profiles/web"
if(!(Test-Path "$dir/package.json")){
 node $dsh web --help | Out-Null
 if($LASTEXITCODE){exit $LASTEXITCODE}
}
$manifest=Get-Content package.json -Raw | ConvertFrom-Json
$dest="$dir/node_modules/$($manifest.name)"
[void][IO.Directory]::CreateDirectory($dest)
if($Packed){
 $archive="../$($manifest.name)-$($manifest.version).tgz"
 tar -xf $archive -C $dest --strip-components=1
 if($LASTEXITCODE){exit $LASTEXITCODE}
}else{
 foreach($entry in ($manifest.files + @('package.json','README.md','LICENSE'))){
  if($entry -eq 'locale/*.json'){$entry='locale'}
  Copy-Item $entry $dest -Recurse -Force
 }
}
$pkg=Get-Content "$dir/package.json" -Raw | ConvertFrom-Json
$pkg.dependencies=@{'dsh-plugin-mcu-workbench'=$manifest.version}
if($pkg.dsh.profile.bundles -notcontains $manifest.name){$pkg.dsh.profile.bundles+=$manifest.name}
$pkg | ConvertTo-Json -Depth 6 | Set-Content "$dir/package.json"
if($Test){
 node dev/host.mjs
}else{
 node $dsh web --no-open --host 127.0.0.1 --port 0
}
exit $LASTEXITCODE
