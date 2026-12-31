param(
 [ValidateSet('identify','build','registers','step','backup','trial','download','uart')]
 [string]$Action='identify',
 [string]$Source='D:\Project\Embedded\CW32\C8T6\demo'
)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
$py="$env:IDF_TOOLS_PATH/python_env/idf5.5_py3.11_env/Scripts/python.exe"
if($Action -eq 'uart'){node dev/cw32-uart.mjs --echo;exit $LASTEXITCODE}
if($Action -in 'build','download'){
    if($env:CW32_PROJECT -and !$PSBoundParameters.ContainsKey('Source')){$Source=$env:CW32_PROJECT}
    . ./isolate.ps1
    $copy="$local/cw32-build-"+[guid]::NewGuid().ToString('N')
    & $py -B dev/keil_project.py $Source $copy
    if($LASTEXITCODE){throw 'Keil project discovery failed'}
    $meta=Get-Content "$copy/workbench.json" -Raw|ConvertFrom-Json
    $dir=Split-Path "$copy/$($meta.project)"
    $project=Split-Path $meta.project -Leaf
    $arguments='-r "{0}" -t "{1}" -o lab-build.log -j0' -f $project,$meta.target
    $env:CW32_MDK=$dir
    $p=Start-Process -FilePath 'D:\Dev\Keil_v5\UV4\UV4.exe' -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden -PassThru -Wait
    $log=Get-Content "$dir/lab-build.log" -Raw
    $log -split "\r?\n" | Select-Object -Last 6
    if($p.ExitCode -or $log -notmatch '0 Error\(s\)'){throw 'Keil failed'}
    & 'D:/Dev/Keil_v5/ARM/ARMCC/bin/fromelf.exe' --bin --output "$copy/image.bin" "$copy/$($meta.axf)"
    if($LASTEXITCODE){throw 'fromelf failed'}
    Copy-Item "$copy/image.bin" .local/reports/keil.bin -Force
    Copy-Item "$copy/$($meta.map)" .local/reports/keil.map -Force
    [IO.File]::WriteAllText("$local/reports/keil-build.txt",$copy)
    if($Action -eq 'build'){exit 0}
}
& $py -B dev/cw32.py $Action
exit $LASTEXITCODE

