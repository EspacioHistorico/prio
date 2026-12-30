@echo off
title Prio — League of Legends Tactical Companion
cd /d "%~dp0"

echo ================================================
echo   Iniciando PRIO (http://127.0.0.1:4747)
echo   100%% APIs oficiales de Riot · Cero bloatware
echo ================================================
echo.

node scripts\check-build.mjs
if %errorlevel% neq 0 (
  echo [Prio] Detectados cambios en el codigo. Recompilando...
  call npm.cmd run build
  if %errorlevel% neq 0 (
    echo [Prio] Error al compilar.
    pause
    exit /b 1
  )
)

if exist "desktop\release\win-unpacked\Prio.exe" (
  start "" "desktop\release\win-unpacked\Prio.exe"
  exit /b 0
)

if exist "desktop\node_modules\.bin\electron.cmd" if exist "desktop\dist\main.cjs" (
  start "" "desktop\node_modules\.bin\electron.cmd" "desktop"
  exit /b 0
)

start "Prio Server" /min cmd /c "node server\dist\server\src\start.js"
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
