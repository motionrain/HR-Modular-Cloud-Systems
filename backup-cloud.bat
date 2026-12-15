@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

REM ============================================================================
REM HR Modular Cloud Systems - Automatisches Hybrid-Backup (Windows)
REM Sichert alle 24 MongoDB-Collections + storage/ als Restore-faehige ZIP-Datei.
REM
REM Optionales zweites Ziel (USB-Platte, zweite Festplatte, NAS):
REM   Trage unten einfach einen Pfad ein ODER setze BACKUP_COPY_DIR in .env.local
REM   Beispiel: set "EXTERNES_ZIEL=D:\Backups\HR-Modular-Cloud"
REM ============================================================================
set "EXTERNES_ZIEL="
set "BEHALTE_ANZAHL=14"

echo ============================================================
echo   HR Modular Cloud Systems - Backup wird erstellt...
echo ============================================================

if not "%EXTERNES_ZIEL%"=="" (
    node scripts\backup-cloud-node.mjs --keep=%BEHALTE_ANZAHL% --copy-to="%EXTERNES_ZIEL%"
) else (
    node scripts\backup-cloud-node.mjs --keep=%BEHALTE_ANZAHL%
)

if errorlevel 1 (
    echo [FEHLER] Backup konnte nicht abgeschlossen werden!
    if /i not "%~1"=="--silent" pause
    exit /b 1
)

echo.
echo [OK] Backup vollstaendig abgeschlossen!
if /i not "%~1"=="--silent" pause
exit /b 0
