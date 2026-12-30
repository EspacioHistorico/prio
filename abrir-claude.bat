@echo off
title Claude Code — Proyecto Prio
cd /d "%~dp0"

echo ========================================================
echo   Abriendo Claude Code en: Proyecto Prio
echo   La primera vez te pedira iniciar sesion con Claude Pro
echo   (lee CLAUDE.md y HANDOFF.md automaticamente)
echo ========================================================
echo.

where claude.cmd >nul 2>nul
if %errorlevel%==0 (
  call claude.cmd
  pause
  exit /b 0
)

where claude >nul 2>nul
if %errorlevel%==0 (
  call claude
  pause
  exit /b 0
)

echo [ERROR] No se encontro Claude Code CLI en el PATH.
pause
exit /b 1
