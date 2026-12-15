@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo   HR Modular Cloud - Lokale WLAN/LAN-Freigabe einrichten
echo   Oeffnet Windows-Firewall Port 3000 fuer dein Heim-WLAN
echo ============================================================
echo.

REM Pruefen ob als Administrator gestartet - falls nein, automatisch UAC anfordern
net session >nul 2>&1
if errorlevel 1 (
    echo [INFO] Fordere Administrator-Rechte fuer die Windows-Firewall an...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b 0
)

echo [1/2] Richte Windows-Firewall-Regel fuer Port 3000 ^(Privates Netzwerk^) ein...
netsh advfirewall firewall delete rule name="HR Modular Cloud (Port 3000)" >nul 2>&1
netsh advfirewall firewall add rule name="HR Modular Cloud (Port 3000)" dir=in action=allow protocol=TCP localport=3000 profile=private,domain >nul
if errorlevel 1 (
    echo [FEHLER] Firewall-Regel konnte nicht angelegt werden!
    pause
    exit /b 1
)
echo   [OK] Port 3000 ist jetzt im lokalen Heimnetz/WLAN freigegeben!
echo.

echo [2/2] Ermittle deine Handy-Adresse im Heim-WLAN...
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|Docker|Loopback|VirtualBox|VMware' } | ForEach-Object { Write-Host ('  -> http://' + $_.IPAddress + ':3000   (' + $_.InterfaceAlias + ')') -ForegroundColor Cyan }"

echo.
echo ============================================================
echo   FERTIG! So testest du jetzt sofort am Handy:
echo   1. Starte die Cloud ueber start-cloud-mit-plugins.bat
echo   2. Oeffne eine der obigen Adressen am Handy im selben WLAN
echo      (oder scanne den QR-Code unter Admin -^> Handy ^& LAN-Freigabe!)
echo ============================================================
pause
exit /b 0
