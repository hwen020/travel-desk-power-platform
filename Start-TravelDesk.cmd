@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -File "%~dp0backend\standalone\launch.ps1" Start
if errorlevel 1 (
  pause
  exit /b 1
)
