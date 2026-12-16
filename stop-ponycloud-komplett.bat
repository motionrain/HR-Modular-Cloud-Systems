@echo off
chcp 65001 >nul
setlocal

echo ====================================================================
echo  HR Modular Cloud - Alle Dienste sauber beenden
echo ====================================================================
echo.

echo [1/3] Beende Caddy HTTPS-Proxy...
taskkill /F /IM caddy.exe >nul 2>&1

echo [2/3] Beende Plugin- & Cloud-Fenster...
taskkill /F /T /FI "WINDOWTITLE eq HR Cloud - Caddy HTTPS*" >nul 2>&1
taskkill /F /T /FI "WINDOWTITLE eq HR Cloud - Python Plugin*" >nul 2>&1
taskkill /F /T /FI "WINDOWTITLE eq HR Cloud - Java Plugin*" >nul 2>&1
taskkill /F /T /FI "WINDOWTITLE eq HR Cloud - Hauptserver*" >nul 2>&1

echo [3/3] Pruefe verbleibenden Next.js-Prozess auf Port 3000...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000 " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%a >nul 2>&1
)

echo.
echo Fertig! Cloud, Plugins und Caddy wurden beendet (MongoDB bleibt im Hintergrund aktiv).
timeout /t 3 /nobreak >nul
