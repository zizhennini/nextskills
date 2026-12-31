$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
. ./isolate.ps1
node dev/sample.mjs
if($LASTEXITCODE){exit $LASTEXITCODE}
$idf=$env:IDF_PATH
$tools=$env:IDF_TOOLS_PATH
$env:IDF_PYTHON_ENV_PATH="$tools\python_env\idf5.5_py3.11_env"
$env:ESP_ROM_ELF_DIR="$tools\tools\esp-rom-elfs\20241011"
$env:IDF_COMPONENT_MANAGER='0'
$env:IDF_CCACHE_ENABLE='0'
$env:PATH="$env:IDF_PYTHON_ENV_PATH\Scripts;$tools\tools\cmake\3.30.2\bin;$tools\tools\ninja\1.12.1;$tools\tools\xtensa-esp-elf\esp-14.2.0_20260121\xtensa-esp-elf\bin;$tools\tools\esp32ulp-elf\2.38_20240113\esp32ulp-elf\bin;$env:PATH"
$py="$env:IDF_PYTHON_ENV_PATH\Scripts\python.exe"
$cfg=("$local/build-esp/sdkconfig").Replace('\','/')
cmake -S .local/telemetry -B .local/build-esp -G Ninja "-DPYTHON=$py" "-DSDKCONFIG=$cfg" -DIDF_TARGET=esp32s3 -DESP_PLATFORM=1 -DPYTHON_DEPS_CHECKED=1
if($LASTEXITCODE){exit $LASTEXITCODE}
cmake --build .local/build-esp --parallel 6
exit $LASTEXITCODE


