param([switch]$Setup,[switch]$Test)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
. ./isolate.ps1
$nodeDir='D:\Dev\DSH NEXT\resources\runtime\x64\primary-runtime\dependencies\node\bin'
if(Test-Path "$nodeDir/node.exe"){$env:PATH="$nodeDir;$env:PATH"}
$dsh="$local/tools/node_modules/@deepseek-ai/dsh/lib/bin.js"
if($Setup){
  Copy-Item scripts/test-host/package*.json "$local/tools"
  npm ci --prefix "$local/tools" --ignore-scripts --no-fund --no-audit
  if($LASTEXITCODE){throw 'Install failed'}
}
if(!(Test-Path $dsh)){throw 'Run with -Setup first'}
$dir="$env:DSH_HOME/profiles/web"
if(!(Test-Path "$dir/package.json")){
  node $dsh web --help | Out-Null
  if($LASTEXITCODE){throw 'DSH initialization failed'}
}
[void][IO.Directory]::CreateDirectory("$dir/node_modules")
$dest="$dir/node_modules/dsh-plugin-lvgl-workbench"
[void][IO.Directory]::CreateDirectory($dest)
$manifest=Get-Content ../package.json -Raw | ConvertFrom-Json
foreach($entry in ($manifest.files + @('package.json','README.md','LICENSE'))){
  if($entry -eq 'locale/*.json'){$entry='locale'}
  Copy-Item "../$entry" $dest -Recurse -Force
}
$pkg=Get-Content "$dir/package.json" -Raw | ConvertFrom-Json
$pkg.dependencies=@{'dsh-plugin-lvgl-workbench'='0.3.0'}
if($pkg.dsh.profile.bundles -notcontains 'dsh-plugin-lvgl-workbench'){$pkg.dsh.profile.bundles+='dsh-plugin-lvgl-workbench'}
$pkg | ConvertTo-Json -Depth 6 | Set-Content "$dir/package.json"
if($Test){
  node scripts/test-registry.mjs
  if($LASTEXITCODE){exit $LASTEXITCODE}
  node scripts/test-browser.mjs
  if($LASTEXITCODE){exit $LASTEXITCODE}
  node scripts/test-host/test.mjs
}else{
  node $dsh web --no-open --host 127.0.0.1 --port 0
}
exit $LASTEXITCODE
