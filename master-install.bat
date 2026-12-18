@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo    HR Modular Cloud Systems - MASTER INSTALLER v8 (Windows)
echo    Security-Upgrade (Next 16, MongoDB 7, Zod 4, 0 CVEs)
echo    + Echtzeit-SSE + Web Push (VAPID) + Backup + Craft Suite
echo ============================================================
echo.

if not exist "package.json" goto :WRONG_DIR
if not exist "src\app" goto :WRONG_DIR
goto :CHECK_MODULES

:WRONG_DIR
echo [FEHLER] Bitte lege master-install.bat direkt in deinen entpackten Ordner 'hr-modular-cloud'!
pause
exit /b 1

:CHECK_MODULES
echo [1/9] Pruefe Module ^& bereinige Altlasten...
if exist "src\components\CloudShell.tsx" (echo   [OK] Basis ^& Studio Layout + Handy-Stall-App) else (echo   [--] Basis fehlt!)
if exist "src\components\modules\PonyPlanModule.tsx" (echo   [OK] Pony-Planer, Fuetterung, Pflege-Doku ^& Historie) else (echo   [--] Pony-Planer fehlt!)
if exist "src\app\api\shift-events\route.ts" (echo   [OK] Eventplaner ^(Bereiche, Posten, Feste Zuteilung, Druckliste^)) else (echo   [--] Eventplaner fehlt!)
if exist "src\app\api\realtime\stream\route.ts" (echo   [OK] Echtzeit-Synchronisierung ^(SSE^) ^& Benachrichtigungs-Glocke) else (echo   [--] Echtzeit-SSE fehlt!)
if exist "src\lib\web-push.ts" (echo   [OK] Echtes Web Push ^(VAPID^) fuer geschlossene Smartphones) else (echo   [--] Web Push Modul nicht vorhanden)
if exist "src\lib\backup.ts" (echo   [OK] Hybrid Backup ^& Restore Center ^(28 Collections + Storage^)) else (echo   [--] Backup-Modul fehlt!)
if exist "src\lib\zip.ts" (echo   [OK] Native Node.js ZIP-Engine ^(ohne anfaelliges archiver/glob^)) else (echo   [--] Native ZIP-Engine fehlt!)
if exist "src\app\wordcraft\[id]\page.tsx" (echo   [OK] WordCraft + GridCraft + DeckCraft WebAssembly Suite) else (echo   [--] Craft Suite fehlt!)

set "CLEANED=0"
for %%D in ("plugins\collabora-office" "plugins\mailcraft-web" "public\mailcraft" "src\app\api\wopi" "src\app\office" "src\components\office") do (
    if exist "%%~D" (
        rmdir /s /q "%%~D" >nul 2>&1
        set "CLEANED=1"
    )
)
for %%F in ("install.bat" "install.sh" "build-wordcraft.bat" "build-wordcraft.sh" "build-gridcraft.bat" "build-gridcraft.sh") do (
    if exist "%%~F" (
        del /f /q "%%~F" >nul 2>&1
        set "CLEANED=1"
    )
)
if "!CLEANED!"=="1" echo   [OK] Veraltete Altlasten sauber entfernt.
echo.

echo [2/9] Pruefe ^& installiere Laufzeiten ^(Node.js 20.19+ / 22 LTS, Python 3, Java JDK 21^)...
set "HAS_WINGET=0"
where winget >nul 2>&1
if not errorlevel 1 set "HAS_WINGET=1"

set "NEED_NODE=1"
where node >nul 2>&1
if not errorlevel 1 (
    powershell -NoProfile -Command "$v = (node -v).TrimStart('v').Split('.'); if ([int]$v[0] -gt 20 -or ([int]$v[0] -eq 20 -and [int]$v[1] -ge 19)) { exit 0 } else { exit 1 }" >nul 2>&1
    if not errorlevel 1 set "NEED_NODE=0"
)
if "!NEED_NODE!"=="1" (
    if "!HAS_WINGET!"=="1" (
        echo   [...] Installiere/aktualisiere Node.js LTS ^(erforderlich fuer Next.js 16 ^& MongoDB 7^)...
        winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements --silent
        call :REFRESH_PATH
    ) else (
        echo   [FEHLER] Bitte Node.js 22 LTS ^(mind. v20.19^) manuell von https://nodejs.org/ installieren.
        pause
        exit /b 1
    )
)
where node >nul 2>&1
if errorlevel 1 (
    echo   [INFO] Node.js installiert - bitte Fenster schliessen und master-install.bat erneut starten.
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node -v') do echo   [OK] Node.js: %%i

set "NEED_PY=1"
python -c "import sys; assert sys.version_info[0] >= 3" >nul 2>&1
if not errorlevel 1 set "NEED_PY=0"
if "!NEED_PY!"=="1" if "!HAS_WINGET!"=="1" (
    echo   [...] Installiere Python 3.12...
    winget install --id Python.Python.3.12 -e --accept-package-agreements --accept-source-agreements --silent
    call :REFRESH_PATH
)
python -c "import sys; print('Python ' + '.'.join(map(str, sys.version_info[:3])))" >nul 2>&1
if not errorlevel 1 (
    for /f "tokens=*" %%p in ('python -c "import sys; print('Python ' + '.'.join(map(str, sys.version_info[:3])))"') do echo   [OK] %%p
)

set "NEED_JAVA=1"
where javac >nul 2>&1
if not errorlevel 1 where java >nul 2>&1 && set "NEED_JAVA=0"
if "!NEED_JAVA!"=="1" if "!HAS_WINGET!"=="1" (
    echo   [...] Installiere Eclipse Temurin JDK 21...
    winget install --id EclipseAdoptium.Temurin.21.JDK -e --accept-package-agreements --accept-source-agreements --silent
    call :REFRESH_PATH
)
where java >nul 2>&1
if not errorlevel 1 echo   [OK] Java JDK bereit.

echo.
echo [3/9] Speicher- ^& Backup-Verzeichnisse sowie .env.local einrichten...
for %%D in ("storage\files" "storage\avatars" "storage\mail-blobs" "storage\backups" "storage\temp" "storage\fonts" "plugins" "public\fonts" "public\wordcraft" "public\gridcraft" "public\deckcraft") do (
    if not exist "%%~D" mkdir "%%~D"
)

if not exist ".env.local" (
    if exist ".env.example" (
        copy /Y ".env.example" ".env.local" >nul
    ) else (
        echo MONGODB_URI=mongodb://127.0.0.1:27017/hr_modular_cloud> ".env.local"
        echo JWT_SECRET=BITTE_MIT_ZUFALLSWERT_ERSETZEN_MINDESTENS_32_ZEICHEN>> ".env.local"
        echo STORAGE_DIR=./storage>> ".env.local"
    )
    for /f "delims=" %%s in ('powershell -NoProfile -Command "-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | ForEach-Object {[char]$_})"') do set RAND_SECRET=%%s
    powershell -NoProfile -Command "(Get-Content '.env.local') -replace 'BITTE_MIT_ZUFALLSWERT_ERSETZEN_MINDESTENS_32_ZEICHEN', '!RAND_SECRET!' | Set-Content '.env.local'"
    echo   [OK] .env.local erzeugt.
) else (
    echo   [OK] Bestehende .env.local bleibt erhalten.
)

echo.
echo [4/9] Synchronisiere Standard-Office-Schriftarten...
if exist "scripts\sync-system-fonts.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\sync-system-fonts.ps1"
)

echo.
echo [5/9] Craft Office Suite ^(WordCraft + GridCraft + DeckCraft WebAssembly^)...
if exist "scripts\install-craft-suite.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-craft-suite.ps1"
)
if exist "gridcraft-src\apps\gridcraft-web\Cargo.toml" (
    set /p DO_GC_PATCH="Entpackter GridCraft-Quellcode gefunden! Echte Fett/Kursiv-Schriften jetzt einpatchen ^& bauen? [j/N]: "
    if /i "!DO_GC_PATCH!"=="j" (
        powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\patch-and-build-gridcraft.ps1"
    )
)

echo.
echo [6/9] Pruefe / starte MongoDB-Datenbank...
if exist "scripts\setup-mongodb.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-mongodb.ps1"
)

echo.
echo [7/9] Installiere aktuelle, bereinigte NPM-Pakete ^(Next 16.5+, MongoDB 7.10+, Zod 4.6+, Web Push^)...
REM Falls noch eine alte package-lock.json mit archiver/glob/next15 existiert, sauber neu aufloesen!
if exist "package-lock.json" (
    findstr /C:"\"node_modules/archiver\"" package-lock.json >nul 2>&1
    if not errorlevel 1 (
        echo   [...] Altes Lockfile ^(mit anfaelligem archiver/next15^) erkannt - bereinige fuer sauberes Security-Upgrade...
        del /f /q "package-lock.json" >nul 2>&1
        if exist "node_modules\archiver" rmdir /s /q "node_modules\archiver" >nul 2>&1
    )
)
call npm install --no-fund
if errorlevel 1 (
    echo   [WARNUNG] Erster npm install Versuch meldete Konflikt - fuehre kompletten Sauber-Neuaufbau von node_modules aus...
    if exist "package-lock.json" del /f /q "package-lock.json" >nul 2>&1
    if exist "node_modules" rmdir /s /q "node_modules" >nul 2>&1
    call npm install --no-fund
    if errorlevel 1 (
        echo [FEHLER] npm install ist fehlgeschlagen!
        pause
        exit /b 1
    )
)

REM Sicherstellen, dass web-push fuer Smartphone-Hintergrundbenachrichtigungen in package.json & node_modules vorhanden ist
set "NEED_WEBPUSH=0"
if not exist "node_modules\web-push\package.json" set "NEED_WEBPUSH=1"
findstr /C:"\"web-push\"" package.json >nul 2>&1
if errorlevel 1 set "NEED_WEBPUSH=1"
if "!NEED_WEBPUSH!"=="1" (
    echo   [...] Installiere fehlendes Paket 'web-push' ^(fuer Smartphone-Hintergrund-Push^)...
    call npm install web-push --save --no-fund
    if errorlevel 1 (
        echo [FEHLER] Installation von web-push ist fehlgeschlagen!
        pause
        exit /b 1
    )
    echo   [OK] Paket 'web-push' installiert und in package.json eingetragen.
) else (
    echo   [OK] Paket 'web-push' bereits vorhanden.
)

echo.
echo   [...] Fuehre Sicherheitspruefung ^(npm audit --omit=dev^) aus...
call npm audit --omit=dev
echo.

echo [8/9] Erstelle sauberen Next.js Produktions-Build...
if exist ".next" rmdir /s /q ".next"
call npm run build
if errorlevel 1 (
    echo [FEHLER] Build meldete Fehler - bitte Ausgabe oben pruefen!
    pause
    exit /b 1
)
echo   [OK] Produktions-Build erfolgreich abgeschlossen!

echo.
echo [9/9] Automatisches Nacht-Backup ^(Windows Aufgabenplanung, taeglich 03:00 Uhr^)...
if exist "backup-cloud.bat" (
    set /p SETUP_BACKUP_TASK="Taegliches automatisches Nacht-Backup um 03:00 Uhr einrichten? [j/N]: "
    if /i "!SETUP_BACKUP_TASK!"=="j" (
        schtasks /Create /F /SC DAILY /ST 03:00 /TN "HR-Modular-Cloud-Nachtbackup" /TR "\"%~dp0backup-cloud.bat\" --silent" >nul 2>&1
        if not errorlevel 1 (
            echo   [OK] Geplante Aufgabe 'HR-Modular-Cloud-Nachtbackup' ^(taeglich 03:00 Uhr^) eingerichtet!
        ) else (
            echo   [INFO] Aufgabe konnte ohne Admin-Rechte nicht automatisch eingetragen werden - starte backup-cloud.bat bei Bedarf manuell oder fuehre master-install.bat als Administrator aus.
        )
    )
)

echo.
echo ============================================================
echo    MASTER-INSTALLATION v8 ERFOLGREICH ABGESCHLOSSEN!
echo ------------------------------------------------------------
echo    Starten ^(inkl. Python ^& Java^):  start-cloud-mit-plugins.bat
echo    Starten ^(nur Cloud^):             start-cloud.bat
echo    Sofort-Backup ^(CLI^):             backup-cloud.bat
echo    Weboberflaeche:                  http://127.0.0.1:3000
echo    Backup-Center ^(Web^):             Admin -^> Backup ^& Restore
echo ============================================================
pause
exit /b 0

:REFRESH_PATH
for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%P"
if exist "C:\Program Files\nodejs" set "PATH=C:\Program Files\nodejs;!PATH!"
for /d %%D in ("C:\Program Files\Eclipse Adoptium\jdk-*") do if exist "%%~fD\bin" set "PATH=%%~fD\bin;!PATH!"
for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do if exist "%%~fD\python.exe" set "PATH=%%~fD;%%~fD\Scripts;!PATH!"
exit /b 0
