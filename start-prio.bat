@echo off
title Prio — League of Legends Tactical Companion
cd /d "%~dp0"

echo ================================================
echo   Iniciando PRIO (http://127.0.0.1:4747)
echo   100%% APIs oficiales de Riot · Cero bloatware
echo ================================================
echo.

if not exist "server\dist\server\src\index.js" (
  echo [Prio] Compilando primera vez...
  call npm.cmd run build
)

start "Prio Server" /min cmd /c "node server\dist\server\src\index.js"
timeout /t 2 /nobreak >nul

where msedge >nul 2>nul
if %errorlevel%==0 (
  start "" msedge --app=http://127.0.0.1:4747
  exit /b 0
)

where chrome >nul 2>nul
if %errorlevel%==0 (
  start "" chrome --app=http://127.0.0.1:4747
  exit /b 0
)

start "" http://127.0.0.1:4747
exit /b 0
