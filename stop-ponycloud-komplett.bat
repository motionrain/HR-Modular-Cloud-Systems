@echo off
chcp 65001 >nul
setlocal

echo ====================================================================
echo  HR Modular Cloud - Cloud und Plugins sauber beenden
echo ====================================================================
echo.

echo [1/3] Beende Plugin- und Cloud-Fenster...
taskkill /F /T /FI "WINDOWTITLE eq HR Cloud - Python Plugin*" >nul 2>&1
taskkill /F /T /FI "WINDOWTITLE eq HR Cloud - Java Plugin*" >nul 2>&1
taskkill /F /T /FI "WINDOWTITLE eq HR Cloud - Hauptserver*" >nul 2>&1

echo [2/3] Beende eventuelle Restprozesse auf Port 3000 (Next.js)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /C:":3000 " ^| findstr /I "LISTENING ABH"') do (
  if not "%%a"=="0" taskkill /F /PID %%a >nul 2>&1
)

echo [3/3] Beende eventuelle Restprozesse auf Port 8101 / 8102 (Plugins)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /C:":8101 " ^| findstr /I "LISTENING ABH"') do (
  if not "%%a"=="0" taskkill /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /C:":8102 " ^| findstr /I "LISTENING ABH"') do (
  if not "%%a"=="0" taskkill /F /PID %%a >nul 2>&1
)

echo.
echo Fertig! Cloud und Plugins wurden beendet.
echo Hinweis: MongoDB und der Cloudflare-Tunnel-Dienst (cloudflared) laufen
echo          im Hintergrund weiter (Tunnel stoppen: Admin-CMD "net stop cloudflared").
timeout /t 3 /nobreak >nul
