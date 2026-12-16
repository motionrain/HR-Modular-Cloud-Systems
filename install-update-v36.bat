@echo off
chcp 65001 >nul
setlocal
echo ====================================================================
echo  HR Modular Cloud - Update v36: Smartphone-Belegscanner & Admin-Tresor
echo ====================================================================
echo.

if not exist "package.json" (
  echo [FEHLER] Bitte dieses Update-ZIP direkt in den Hauptordner deiner
  echo          HR Modular Cloud entpacken (dort wo package.json liegt)!
  echo.
  pause
  exit /b 1
)

if not exist "src\lib\admin-vault.ts" (
  echo [FEHLER] Der Ordner "src" aus dem Update-ZIP wurde nicht gefunden.
  echo          Bitte alle Dateien inkl. Ordnerstruktur entpacken.
  pause
  exit /b 1
)

echo [1/2] Pruefe Produktions-Build (npm run build)...
call npm run build
if errorlevel 1 (
  echo.
  echo [FEHLER] Build fehlgeschlagen! Bitte Fehlermeldung oben pruefen.
  pause
  exit /b 1
)

echo.
echo [2/2] Update v36 erfolgreich gebaut!
echo       Starte deine Cloud jetzt einfach neu (z. B. start-cloud-mit-plugins.bat)
echo       und lasse Caddy fuer https://ponycloud.info weiterlaufen.
echo.
pause
