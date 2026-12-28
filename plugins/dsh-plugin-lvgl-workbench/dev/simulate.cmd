@echo off
pwsh -NoProfile -File "%~dp0scripts\simulate.ps1" "%~1"
if errorlevel 1 pause
