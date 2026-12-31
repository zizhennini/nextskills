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
    $root=(Resolve-Path $Source).Path
    $proj="$root/Project/MDK/Project.uvprojx"
    if(!(Test-Path $proj)){throw "Missing Project.uvprojx"}
    if((Get-Content $proj -Raw) -match '<RunUserProg[12]>1'){throw 'Custom build hooks require a separate build profile'}
    . ./isolate.ps1
    $copy="$local/cw32-build-"+[guid]::NewGuid().ToString('N')
    [void][IO.Directory]::CreateDirectory($copy)
    foreach($part in 'APP','Board','BSP','Libraries','Module','Project'){
        Copy-Item -LiteralPath "$root/$part" -Destination $copy -Recurse
    }
    $dir="$copy/Project/MDK"
    $env:CW32_MDK=$dir
    $p=Start-Process -FilePath 'D:\Dev\Keil_v5\UV4\UV4.exe' -ArgumentList '-r Project.uvprojx -t Project -o lab-build.log -j0' -WorkingDirectory $dir -WindowStyle Hidden -PassThru -Wait
    $log=Get-Content "$dir/lab-build.log" -Raw
    $log -split "\r?\n" | Select-Object -Last 6
    if($p.ExitCode -or $log -notmatch '0 Error\(s\)'){throw 'Keil failed'}
    & 'D:/Dev/Keil_v5/ARM/ARMCC/bin/fromelf.exe' --bin --output "$copy/image.bin" "$dir/Objects/Project.axf"
    if($LASTEXITCODE){throw 'fromelf failed'}
    Copy-Item "$copy/image.bin" .local/reports/keil.bin -Force
    Copy-Item "$dir/Listings/Project.map" .local/reports/keil.map -Force
    [IO.File]::WriteAllText("$local/reports/keil-build.txt",$copy)
    if($Action -eq 'build'){exit 0}
}
& $py -B dev/cw32.py $Action
exit $LASTEXITCODE

