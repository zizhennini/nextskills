param([string]$CLion='D:\Dev\CLion\CLion 2026.2.1')
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
. ./isolate.ps1
$env:PATH="$CLion\bin\mingw\bin;$CLion\bin\cmake\win\x64\bin;$CLion\bin\ninja\win\x64;$env:PATH"
cmake -S native/pc -B .local/pc -G Ninja -DCMAKE_C_COMPILER=gcc
if($LASTEXITCODE){exit $LASTEXITCODE}
cmake --build .local/pc --parallel 5
if($LASTEXITCODE){exit $LASTEXITCODE}
Set-Location .local/pc
./workbench.exe --test
exit $LASTEXITCODE
