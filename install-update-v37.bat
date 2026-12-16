@echo off
chcp 65001 >nul
setlocal
echo ====================================================================
echo  HR Modular Cloud - Update v37: Automatisierter GitHub-Updater
echo ====================================================================
echo.

if not exist "package.json" (
  echo [FEHLER] Bitte dieses Update-ZIP direkt in den Hauptordner deiner
  echo          HR Modular Cloud entpacken (dort wo package.json liegt)!
  echo.
  pause
  exit /b 1
)

if not exist "src\lib\github-updater.ts" (
  echo [FEHLER] Der Ordner "src" aus dem Update-ZIP wurde nicht gefunden.
  pause
  exit /b 1
)

echo [1/2] Starte Produktions-Build (npm run build)...
call npm run build
if errorlevel 1 (
  echo.
  echo [FEHLER] Build fehlgeschlagen! Bitte Fehlermeldung oben pruefen.
  pause
  exit /b 1
)

echo.
echo [2/2] Update v37 erfolgreich gebaut!
echo       Tipp: Nutze ab sofort "start-cloud-auto-update.bat", damit die Cloud
echo       nach einem 1-Klick- oder Nacht-Update automatisch neu startet.
echo.
pause
