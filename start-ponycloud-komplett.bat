@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"

title HR Cloud - Hauptserver (Port 3000)

echo ====================================================================
echo  HR Modular Cloud - 1-Klick-Start (Cloud + Plugins + Caddy HTTPS)
echo  Domain: https://ponycloud.info
echo ====================================================================
echo.

if not exist "package.json" (
  echo [FEHLER] package.json nicht gefunden!
  echo          Bitte diese Datei direkt in den Ordner "hr-modular-cloud" legen.
  pause
  exit /b 1
)

if not exist ".next\BUILD_ID" (
  echo [INFO] Kein Produktions-Build (.next) gefunden. Starte npm run build...
  call npm run build
  if errorlevel 1 (
    echo [FEHLER] Build fehlgeschlagen. Abbruch.
    pause
    exit /b 1
  )
)

REM --------------------------------------------------------------------
REM 1. MongoDB (Port 27017) pruefen / starten
REM --------------------------------------------------------------------
echo [1/4] Pruefe MongoDB (Port 27017)...
netstat -ano | findstr ":27017 " | findstr "LISTENING" >nul 2>&1
if errorlevel 1 (
  echo       MongoDB laeuft nicht - versuche Windows-Dienst "MongoDB" zu starten...
  net start MongoDB >nul 2>&1
  if errorlevel 1 (
    echo       [HINWEIS] Dienst konnte ohne Adminrechte nicht gestartet werden oder heisst anders.
    echo                 Bitte pruefen, falls die Cloud keine Datenbankverbindung bekommt.
  ) else (
    echo       OK: MongoDB-Dienst gestartet.
  )
) else (
  echo       OK: MongoDB laeuft bereits auf Port 27017.
)

REM --------------------------------------------------------------------
REM 2. Python-Plugin (Port 8101) starten (falls vorhanden & nicht aktiv)
REM --------------------------------------------------------------------
echo [2/4] Pruefe Python-Plugin (Port 8101)...
if exist "plugins\python-file-analyzer\service.py" (
  netstat -ano | findstr ":8101 " | findstr "LISTENING" >nul 2>&1
  if errorlevel 1 (
    set "PY_CMD="
    where python >nul 2>&1 && set "PY_CMD=python"
    if not defined PY_CMD (
      where py >nul 2>&1 && set "PY_CMD=py -3"
    )
    if defined PY_CMD (
      start "HR Cloud - Python Plugin (8101)" /min cmd /k "cd /d "%~dp0" && !PY_CMD! plugins\python-file-analyzer\service.py"
      echo       OK: Python-Plugin minimiert gestartet (!PY_CMD!).
    ) else (
      echo       [HINWEIS] Python nicht im PATH gefunden - Python-Plugin uebersprungen.
    )
  ) else (
    echo       OK: Python-Plugin laeuft bereits auf Port 8101.
  )
) else (
  echo       Uebersprungen (plugins\python-file-analyzer\service.py nicht vorhanden).
)

REM Optionales Java-Plugin (Port 8102)
if exist "plugins\java-enterprise-bridge\PluginServer.java" (
  netstat -ano | findstr ":8102 " | findstr "LISTENING" >nul 2>&1
  if errorlevel 1 (
    where java >nul 2>&1
    if not errorlevel 1 (
      start "HR Cloud - Java Plugin (8102)" /min cmd /k "cd /d "%~dp0" && java plugins\java-enterprise-bridge\PluginServer.java"
      echo       OK: Java-Plugin (Port 8102) minimiert gestartet.
    )
  )
)

REM --------------------------------------------------------------------
REM 3. Caddy Reverse Proxy (Port 80/443 HTTPS) starten
REM --------------------------------------------------------------------
echo [3/4] Pruefe Caddy HTTPS-Proxy (Port 443)...
if exist "Caddyfile" (
  netstat -ano | findstr ":443 " | findstr "LISTENING" >nul 2>&1
  if errorlevel 1 (
    where caddy >nul 2>&1
    if not errorlevel 1 (
      start "HR Cloud - Caddy HTTPS" /min cmd /k "cd /d "%~dp0" && caddy run --config .\Caddyfile"
      echo       OK: Caddy HTTPS-Proxy minimiert gestartet.
    ) else (
      echo       [WARNUNG] caddy.exe nicht im PATH gefunden! HTTPS wird nicht gestartet.
    )
  ) else (
    echo       OK: Caddy / Port 443 laeuft bereits.
  )
) else (
  echo       [HINWEIS] Kein Caddyfile im Ordner gefunden - Caddy uebersprungen.
)

REM --------------------------------------------------------------------
REM 4. HR Modular Cloud (Port 3000) mit Auto-Restart-Schleife starten
REM --------------------------------------------------------------------
echo [4/4] Starte HR Modular Cloud (Port 3000) mit Auto-Update-Schleife...
echo.
echo ====================================================================
echo  Alles bereit! Erreichbar unter: https://ponycloud.info
echo  - Dieses Fenster offen lassen (fuer automatische GitHub-Neustarts)
echo  - Zum kompletten Beenden: "stop-ponycloud-komplett.bat" ausfuehren
echo ====================================================================
echo.

:CLOUD_LOOP
if exist ".hr-restart-requested" del /f /q ".hr-restart-requested" >nul 2>&1

echo [%TIME%] Starte Next.js Server (npm run start)...
call npm run start
set "EXITCODE=%ERRORLEVEL%"

if "%EXITCODE%"=="42" (
  echo.
  echo [%TIME%] Geplanter Neustart nach GitHub-Update erkannt (Exit-Code 42)!
  echo [%TIME%] Starte neue Version in 3 Sekunden...
  timeout /t 3 /nobreak >nul
  goto CLOUD_LOOP
)

if exist ".hr-restart-requested" (
  echo.
  echo [%TIME%] Neustart-Marker nach GitHub-Update erkannt! Starte neu...
  timeout /t 3 /nobreak >nul
  goto CLOUD_LOOP
)

echo.
echo [%TIME%] HR Modular Cloud wurde beendet (Exit-Code %EXITCODE%).
pause
