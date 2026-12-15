@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo    HR Modular Cloud Systems - Server-Starter (Port 3000)
echo    Photoshop Light-Gray Studio + Craft Office Suite (WASM)
echo ============================================================
echo.

where node >nul 2>&1
if errorlevel 1 if exist "C:\Program Files\nodejs" set "PATH=C:\Program Files\nodejs;%PATH%"
where node >nul 2>&1
if errorlevel 1 (
    echo [FEHLER] Node.js nicht gefunden! Bitte zuerst master-install.bat ausfuehren.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [INFO] node_modules fehlt - fuehre npm install aus...
    call npm install
)

REM MongoDB blitzschnell pruefen & bei Bedarf automatisch starten (max. 6s Timeout)
if exist "scripts\setup-mongodb.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-mongodb.ps1" -StartOnly
)

echo.
echo [INFO] PC-Adresse:      http://127.0.0.1:3000  (oder http://localhost:3000)
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|Docker|Loopback|VirtualBox|VMware' } | Select-Object -First 1 -ExpandProperty IPAddress); if ($ip) { Write-Output $ip }"`) do (
    echo [INFO] Handy ^(WLAN^):   http://%%I:3000
)
echo [INFO] Dieses Fenster MUSS offen bleiben, solange die Cloud laeuft!
echo.

if exist ".next\BUILD_ID" (
    echo [START] Produktions-Server ^(npm run start^)...
    call npm run start
) else (
    echo [START] Entwicklungs-Server ^(npm run dev^)...
    call npm run dev
)

echo.
echo [INFO] Cloud-Server wurde beendet ^(Exit-Code: %ERRORLEVEL%^).
pause
