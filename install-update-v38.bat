@echo off
chcp 65001 >nul
setlocal
echo ====================================================================
echo  HR Modular Cloud - Update v38: Wetter-Standortverwaltung
echo ====================================================================
echo.

if not exist "package.json" (
  echo [FEHLER] Bitte dieses Update-ZIP direkt in den Hauptordner deiner
  echo          HR Modular Cloud entpacken (dort wo package.json liegt)!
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
echo [2/2] Update v38 erfolgreich gebaut!
echo       Starte deine Cloud jetzt einfach neu (z. B. start-ponycloud-komplett.bat).
echo.
pause
