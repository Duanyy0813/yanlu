@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="
if exist "%~dp0release\言录-win-x64\言录.exe" (
  start "" "%~dp0release\言录-win-x64\言录.exe"
  exit /b 0
)
where node >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js，请安装 Node 20+ 或直接运行 release\言录-win-x64\言录.exe
  pause
  exit /b 1
)
node "%~dp0scripts\start.js"
if errorlevel 1 pause
