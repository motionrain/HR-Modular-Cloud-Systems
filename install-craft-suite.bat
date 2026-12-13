@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PS_ARGS="
if /i "%~1"=="--force" set "PS_ARGS=-Force"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-craft-suite.ps1" %PS_ARGS%
if /i not "%~1"=="--nopause" if /i not "%~2"=="--nopause" pause
exit /b %ERRORLEVEL%
