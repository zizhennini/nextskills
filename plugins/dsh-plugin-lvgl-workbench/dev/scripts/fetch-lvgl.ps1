$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
. ./isolate.ps1
if(!(Test-Path .local/lvgl.zip)){
  curl.exe -fsSL --retry 2 -o .local/lvgl.zip https://codeload.github.com/lvgl/lvgl/zip/refs/tags/v9.3.0
  if($LASTEXITCODE){throw 'LVGL download failed'}
}
if((Get-FileHash .local/lvgl.zip).Hash -ne '7225E7D2B83F89F3D089D3C3492083D447ABB990FDED24AD5BBAAA541E8746AF'){throw 'Unexpected LVGL archive digest'}
if(!(Test-Path .local/lvgl-9.3.0)){
  tar -xf .local/lvgl.zip -C .local lvgl-9.3.0/src lvgl-9.3.0/lvgl.h lvgl-9.3.0/lv_version.h lvgl-9.3.0/lv_conf_template.h lvgl-9.3.0/LICENCE.txt lvgl-9.3.0/CMakeLists.txt lvgl-9.3.0/env_support lvgl-9.3.0/Kconfig lvgl-9.3.0/lvgl_private.h
  if($LASTEXITCODE){throw 'LVGL extraction failed'}
}
