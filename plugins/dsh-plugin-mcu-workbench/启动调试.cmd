@echo off
cd /d "%~dp0"
"%IDF_TOOLS_PATH%\python_env\idf5.5_py3.11_env\Scripts\python.exe" -B dev\debug_server.py --open
if errorlevel 1 pause
