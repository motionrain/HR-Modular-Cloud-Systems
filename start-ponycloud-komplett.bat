@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set "APP_DIR=%CD%"

title HR Cloud - Hauptserver (Port 3000)

echo ====================================================================
echo  HR Modular Cloud - 1-Klick-Start (Cloud + Plugins + Cloudflare Tunnel)
echo  Domain: https://ponycloud.info  (ohne Caddy / ohne Portfreigaben)
echo ====================================================================
echo.

if exist "package.json" goto :CHECK_NPM
echo [FEHLER] package.json nicht gefunden!
echo          Bitte diese Datei direkt in den Ordner "hr-modular-cloud" legen.
pause
exit /b 1

:CHECK_NPM
where npm >nul 2>&1
if not errorlevel 1 goto :CHECK_NODE_MODULES
echo [FEHLER] Node.js / npm wurde im PATH nicht gefunden!
echo          Bitte Node.js ab Version 20.19 installieren und neu starten.
pause
exit /b 1

:CHECK_NODE_MODULES
if exist "node_modules" goto :CHECK_BUILD
echo [INFO] Ordner "node_modules" fehlt. Starte npm install...
call npm install
if not errorlevel 1 goto :CHECK_BUILD
echo [FEHLER] npm install fehlgeschlagen. Abbruch.
pause
exit /b 1

:CHECK_BUILD
if exist ".next\BUILD_ID" goto :STEP_MONGO
echo [INFO] Kein Produktions-Build (.next) gefunden. Starte npm run build...
call npm run build
if not errorlevel 1 goto :STEP_MONGO
echo [FEHLER] Build fehlgeschlagen. Abbruch.
pause
exit /b 1

REM --------------------------------------------------------------------
REM 1. MongoDB (Port 27017) pruefen / starten
REM --------------------------------------------------------------------
:STEP_MONGO
echo [1/4] Pruefe MongoDB (Port 27017)...
netstat -ano | findstr /C:":27017 " | findstr /I "LISTENING ABH" >nul 2>&1
if not errorlevel 1 goto :MONGO_OK
echo       MongoDB laeuft nicht - versuche Windows-Dienst "MongoDB" zu starten...
net start MongoDB >nul 2>&1
if not errorlevel 1 goto :MONGO_STARTED
echo       [HINWEIS] Dienst konnte ohne Adminrechte nicht gestartet werden oder heisst anders.
echo                 Bitte pruefen, falls die Cloud keine Datenbankverbindung bekommt.
goto :STEP_PLUGINS

:MONGO_STARTED
echo       OK: MongoDB-Dienst gestartet.
goto :STEP_PLUGINS

:MONGO_OK
echo       OK: MongoDB laeuft bereits auf Port 27017.

REM --------------------------------------------------------------------
REM 2. Python-Plugin (Port 8101) und optional Java-Plugin (Port 8102)
REM --------------------------------------------------------------------
:STEP_PLUGINS
echo [2/4] Pruefe Plugins...
if not exist "plugins\python-file-analyzer\service.py" goto :PY_SKIP
netstat -ano | findstr /C:":8101 " | findstr /I "LISTENING ABH" >nul 2>&1
if not errorlevel 1 goto :PY_RUNNING

set "PY_CMD="
where python >nul 2>&1
if not errorlevel 1 set "PY_CMD=python"
if defined PY_CMD goto :PY_START
where py >nul 2>&1
if not errorlevel 1 set "PY_CMD=py -3"
if defined PY_CMD goto :PY_START
echo       [HINWEIS] Python nicht im PATH gefunden - Python-Plugin uebersprungen.
goto :CHECK_JAVA

:PY_START
start "HR Cloud - Python Plugin (8101)" /min /D "%APP_DIR%" cmd /k "%PY_CMD% plugins\python-file-analyzer\service.py"
echo       OK: Python-Plugin minimiert gestartet (%PY_CMD%).
goto :CHECK_JAVA

:PY_RUNNING
echo       OK: Python-Plugin laeuft bereits auf Port 8101.
goto :CHECK_JAVA

:PY_SKIP
echo       Python-Plugin uebersprungen (service.py nicht vorhanden).

:CHECK_JAVA
if not exist "plugins\java-enterprise-bridge\PluginServer.java" goto :STEP_TUNNEL
netstat -ano | findstr /C:":8102 " | findstr /I "LISTENING ABH" >nul 2>&1
if not errorlevel 1 goto :JAVA_RUNNING
where java >nul 2>&1
if errorlevel 1 goto :STEP_TUNNEL
start "HR Cloud - Java Plugin (8102)" /min /D "%APP_DIR%" cmd /k "java plugins\java-enterprise-bridge\PluginServer.java"
echo       OK: Java-Plugin (Port 8102) minimiert gestartet.
goto :STEP_TUNNEL

:JAVA_RUNNING
echo       OK: Java-Plugin laeuft bereits auf Port 8102.

REM --------------------------------------------------------------------
REM 3. Cloudflare Tunnel (cloudflared) pruefen / starten
REM --------------------------------------------------------------------
:STEP_TUNNEL
echo [3/4] Pruefe Cloudflare Tunnel (cloudflared)...
sc query cloudflared >nul 2>&1
if errorlevel 1 goto :TUNNEL_NO_SERVICE
sc query cloudflared | findstr /I "RUNNING" >nul 2>&1
if not errorlevel 1 goto :TUNNEL_RUNNING
echo       cloudflared-Dienst ist gestoppt - versuche zu starten...
net start cloudflared >nul 2>&1
if not errorlevel 1 goto :TUNNEL_STARTED
echo       [WARNUNG] Start fehlgeschlagen - ggf. Rechtsklick "Als Administrator ausfuehren"
echo                 oder in Admin-PowerShell: Start-Service cloudflared
goto :STEP_CLOUD

:TUNNEL_STARTED
echo       OK: Cloudflare Tunnel gestartet.
goto :STEP_CLOUD

:TUNNEL_RUNNING
echo       OK: Cloudflare Tunnel (cloudflared) laeuft bereits.
goto :STEP_CLOUD

:TUNNEL_NO_SERVICE
tasklist /FI "IMAGENAME eq cloudflared.exe" 2>nul | findstr /I "cloudflared.exe" >nul 2>&1
if not errorlevel 1 goto :TUNNEL_PROCESS
echo       [WARNUNG] Windows-Dienst "cloudflared" ist noch nicht installiert.
echo                 Einmalig in Admin-PowerShell ausfuehren:
echo                 cloudflared.exe service install DEIN_TOKEN_AUS_CLOUDFLARE
goto :STEP_CLOUD

:TUNNEL_PROCESS
echo       OK: cloudflared.exe laeuft bereits als Prozess.

REM --------------------------------------------------------------------
REM 4. Pruefen ob Port 3000 bereits belegt ist, dann Cloud starten
REM --------------------------------------------------------------------
:STEP_CLOUD
netstat -ano | findstr /C:":3000 " | findstr /I "LISTENING ABH" >nul 2>&1
if errorlevel 1 goto :START_CLOUD_BANNER
echo.
echo [HINWEIS] Port 3000 ist bereits belegt - die HR Modular Cloud laeuft schon!
echo           Zum sauberen Neustarten zuerst "stop-ponycloud-komplett.bat" ausfuehren.
pause
exit /b 0

:START_CLOUD_BANNER
echo [4/4] Starte HR Modular Cloud (Port 3000) mit Auto-Update-Schleife...
echo.
echo ====================================================================
echo  Alles bereit! Erreichbar unter: https://ponycloud.info
echo  - Caddy wird nicht mehr benoetigt (HTTPS laeuft ueber Cloudflare)
echo  - Dieses Fenster offen lassen (fuer automatische GitHub-Neustarts)
echo  - Zum Beenden von Cloud + Plugins: "stop-ponycloud-komplett.bat"
echo ====================================================================
echo.

:CLOUD_LOOP
if exist ".hr-restart-requested" del /f /q ".hr-restart-requested" >nul 2>&1

echo [%TIME%] Starte Next.js Server (npm run start)...
call npm run start
set "EXITCODE=%ERRORLEVEL%"

if "%EXITCODE%"=="42" goto :RESTART_BY_CODE
if exist ".hr-restart-requested" goto :RESTART_BY_MARKER

echo.
echo [%TIME%] HR Modular Cloud wurde beendet (Exit-Code %EXITCODE%).
pause
exit /b %EXITCODE%

:RESTART_BY_CODE
echo.
echo [%TIME%] Geplanter Neustart nach GitHub-Update erkannt (Exit-Code 42)!
echo [%TIME%] Starte neue Version in 3 Sekunden...
timeout /t 3 /nobreak >nul
goto :CLOUD_LOOP

:RESTART_BY_MARKER
echo.
echo [%TIME%] Neustart-Marker nach GitHub-Update erkannt! Starte neu...
timeout /t 3 /nobreak >nul
goto :CLOUD_LOOP
