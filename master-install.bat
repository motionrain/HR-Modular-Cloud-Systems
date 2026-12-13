@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo    HR Modular Cloud Systems - MASTER INSTALLER v6 (Windows)
echo    Komplett-Setup: Cloud + Schriften + Craft Suite + MongoDB
echo    (WordCraft + GridCraft + DeckCraft - OHNE Collabora!)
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
echo [1/8] Pruefe Module ^& bereinige Altlasten...
if exist "src\components\CloudShell.tsx" (echo   [OK] Basis ^& Photoshop Light-Gray Studio Layout) else (echo   [--] Basis fehlt!)
if exist "src\app\api\files\upload\route.ts" (echo   [OK] Dateien, Bild-Thumbnails ^& Sharing) else (echo   [--] Dateien fehlen)
if exist "src\app\api\admin\users\route.ts" (echo   [OK] Admin-Center ^& Benutzerprofil) else (echo   [--] Admin fehlt)
if exist "src\app\api\chat\channels\route.ts" (echo   [OK] Interner Team-Chat) else (echo   [--] Chat fehlt)
if exist "src\app\api\calendar\export\route.ts" (echo   [OK] Team-Kalender .ics, Benutzer-Uebersicht ^& Aufgaben-Board) else (echo   [--] Team/Kalender fehlen)
if exist "src\app\wordcraft\[id]\page.tsx" (echo   [OK] WordCraft + Cloud-Schriften + AutoSave + Export) else (echo   [--] WordCraft fehlt!)
if exist "src\app\gridcraft\[id]\page.tsx" (echo   [OK] GridCraft + WASM SaveBytes/Export + AutoSave) else (echo   [--] GridCraft fehlt!)
if exist "src\app\deckcraft\[id]\page.tsx" (echo   [OK] DeckCraft + Dual-Export + AutoSave) else (echo   [--] DeckCraft fehlt!)
if exist "src\app\api\fonts\route.ts" (echo   [OK] Zentrale Cloud-Schriftarten-API ^(/api/fonts^)) else (echo   [--] Font-API fehlt!)

set "CLEANED=0"
for %%D in ("plugins\collabora-office" "src\app\api\wopi" "src\app\office" "src\components\office") do (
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
if "!CLEANED!"=="1" echo   [OK] Collabora-/WOPI-Altlasten sauber entfernt.
echo.

echo [2/8] Pruefe ^& installiere Laufzeiten ^(Node.js 20+, Python 3, Java JDK 21^)...
set "HAS_WINGET=0"
where winget >nul 2>&1
if not errorlevel 1 set "HAS_WINGET=1"

set "NEED_NODE=1"
where node >nul 2>&1
if not errorlevel 1 (
    for /f "tokens=1 delims=." %%v in ('node -v') do (
        set "NODE_MAJ=%%v"
        set "NODE_MAJ=!NODE_MAJ:v=!"
        if !NODE_MAJ! GEQ 20 set "NEED_NODE=0"
    )
)
if "!NEED_NODE!"=="1" (
    if "!HAS_WINGET!"=="1" (
        echo   [...] Installiere Node.js LTS ueber winget...
        winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements --silent
        call :REFRESH_PATH
    ) else (
        echo   [FEHLER] Bitte Node.js 20+ manuell von https://nodejs.org/ installieren.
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
echo [3/8] Speicherverzeichnisse ^& .env.local einrichten...
for %%D in ("storage\files" "storage\avatars" "storage\temp" "storage\fonts" "plugins" "public\fonts" "public\wordcraft" "public\gridcraft" "public\deckcraft") do (
    if not exist "%%~D" mkdir "%%~D"
)

if not exist ".env.local" (
    copy /Y ".env.example" ".env.local" >nul
    for /f "delims=" %%s in ('powershell -NoProfile -Command "-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | ForEach-Object {[char]$_})"') do set RAND_SECRET=%%s
    powershell -NoProfile -Command "(Get-Content '.env.local') -replace 'BITTE_MIT_ZUFALLSWERT_ERSETZEN_MINDESTENS_32_ZEICHEN', '!RAND_SECRET!' | Set-Content '.env.local'"
    echo   [OK] .env.local erzeugt.
) else (
    echo   [OK] Bestehende .env.local bleibt erhalten.
)

echo.
echo [4/8] Synchronisiere Standard-Office-Schriftarten ^(Arial, Calibri, Aptos, Times, Inter...^)...
if exist "scripts\sync-system-fonts.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\sync-system-fonts.ps1"
)

echo.
echo [5/8] Craft Office Suite ^(WordCraft + GridCraft + DeckCraft WebAssembly^)...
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
echo [6/8] Pruefe / starte MongoDB-Datenbank ^(mit 6s Timeout-Schutz^)...
if exist "scripts\setup-mongodb.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-mongodb.ps1"
)

echo.
echo [7/8] Installiere NPM-Pakete ^& erstelle sauberen Next.js Produktions-Build...
call npm install
if errorlevel 1 (
    echo [FEHLER] npm install ist fehlgeschlagen!
    pause
    exit /b 1
)
if exist ".next" rmdir /s /q ".next"
call npm run build
if errorlevel 1 (
    echo [FEHLER] Build meldete Fehler - bitte Ausgabe oben pruefen!
    pause
    exit /b 1
)
echo   [OK] Produktions-Build erfolgreich abgeschlossen!

echo.
echo [8/8] Installation vollstaendig abgeschlossen!
echo ============================================================
echo    MASTER-INSTALLATION v6 ERFOLGREICH ABGESCHLOSSEN!
echo ------------------------------------------------------------
echo    Starten ^(inkl. Python ^& Java^):  start-cloud-mit-plugins.bat
echo    Starten ^(nur Cloud^):             start-cloud.bat
echo    GridCraft Bold/Italic Patcher:   patch-gridcraft-styles.bat
echo    Weboberflaeche:                  http://127.0.0.1:3000
echo    Admin-Login:                     admin / ChangeMeNow!2026
echo ============================================================
pause
exit /b 0

:REFRESH_PATH
for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%P"
if exist "C:\Program Files\nodejs" set "PATH=C:\Program Files\nodejs;!PATH!"
for /d %%D in ("C:\Program Files\Eclipse Adoptium\jdk-*") do if exist "%%~fD\bin" set "PATH=%%~fD\bin;!PATH!"
for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do if exist "%%~fD\python.exe" set "PATH=%%~fD;%%~fD\Scripts;!PATH!"
exit /b 0
