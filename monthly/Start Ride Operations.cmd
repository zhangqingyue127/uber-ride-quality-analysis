@echo off
setlocal
cd /d "%~dp0"
if exist "..\..\.deps\duckdb" set "PYTHONPATH=%CD%\..\..\.deps"
if exist "..\..\.deps" set "TEMP=%CD%\..\..\.deps"
set "TMP=%TEMP%"
python launch.py
if errorlevel 1 pause
