@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ====================================================================
echo  HR Modular Cloud - Start mit Auto-Restart nach GitHub-Updates
echo ====================================================================
echo  Dieses Fenster laesst die Cloud automatisch neu starten, sobald
echo  im Admin-Panel ein GitHub-Update installiert wurde.
echo  Zum Beenden einfach Strg + C druecken.
echo ====================================================================
echo.

:LOOP
if exist ".hr-restart-requested" del /f /q ".hr-restart-requested" >nul 2>&1

echo [%TIME%] Starte HR Modular Cloud (Port 3000)...
call npm run start
set EXITCODE=%ERRORLEVEL%

if "%EXITCODE%"=="42" (
  echo.
  echo [%TIME%] Geplanter Neustart nach GitHub-Update erkannt (Exit-Code 42)!
  echo [%TIME%] Starte neue Version in 3 Sekunden...
  timeout /t 3 /nobreak >nul
  goto LOOP
)

if exist ".hr-restart-requested" (
  echo.
  echo [%TIME%] Neustart-Marker nach GitHub-Update erkannt! Starte neu...
  timeout /t 3 /nobreak >nul
  goto LOOP
)

echo.
echo [%TIME%] Cloud wurde beendet (Exit-Code %EXITCODE%).
pause
