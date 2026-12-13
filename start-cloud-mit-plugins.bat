@echo off
chcp 65001 >nul
cd /d "%~dp0"

if exist "plugins\python-file-analyzer\service.py" (
    start "HR Python Plugin (Port 8101)" cmd /k python plugins\python-file-analyzer\service.py
)
if exist "plugins\java-enterprise-bridge\PluginServer.java" (
    start "HR Java Plugin (Port 8102)" cmd /k java plugins\java-enterprise-bridge\PluginServer.java
)

call "%~dp0start-cloud.bat"
