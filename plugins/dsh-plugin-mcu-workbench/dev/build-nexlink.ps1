param([Parameter(Mandatory)][string]$Source)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
. ./isolate.ps1

$dest="$local/nex"
if(Test-Path $dest){throw "Use a fresh .local/nex directory for a new snapshot"}
New-Item -ItemType Directory -Path $dest | Out-Null
foreach($item in 'CMakeLists.txt','main','managed_components','sdkconfig','sdkconfig.defaults','partitions.csv','dependencies.lock'){
  Copy-Item -LiteralPath "$Source/$item" -Destination $dest -Recurse
}
$path="$dest/main/CMakeLists.txt"
(Get-Content $path -Raw).Replace('cherry-embedded__cherryusb','cherry-embedded__cherryusb espressif__cjson') | Set-Content $path
git --no-optional-locks -C $Source describe --always --dirty | Set-Content "$dest/version.txt"
if($LASTEXITCODE){exit $LASTEXITCODE}
$tools=$env:IDF_TOOLS_PATH
$env:IDF_PYTHON_ENV_PATH="$tools\python_env\idf5.5_py3.11_env"
$env:ESP_ROM_ELF_DIR="$tools\tools\esp-rom-elfs\20241011"
$env:IDF_COMPONENT_MANAGER='0'
$env:IDF_CCACHE_ENABLE='0'
$env:PATH="$env:IDF_PYTHON_ENV_PATH\Scripts;$tools\tools\cmake\3.30.2\bin;$tools\tools\ninja\1.12.1;$tools\tools\xtensa-esp-elf\esp-14.2.0_20260121\xtensa-esp-elf\bin;$tools\tools\esp32ulp-elf\2.38_20240113\esp32ulp-elf\bin;$env:PATH"
$py="$env:IDF_PYTHON_ENV_PATH\Scripts\python.exe"
$cfg=("$local/nex/sdkconfig").Replace('\','/')
cmake -S .local/nex -B .local/nb -G Ninja "-DEXTRA_COMPONENT_DIRS=$local/nex/managed_components" "-DPYTHON=$py" "-DSDKCONFIG=$cfg" -DIDF_TARGET=esp32s3 -DESP_PLATFORM=1 -DPYTHON_DEPS_CHECKED=1
if($LASTEXITCODE){exit $LASTEXITCODE}
cmake --build .local/nb --parallel 6
exit $LASTEXITCODE




