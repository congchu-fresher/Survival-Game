@echo off
title Island Adventure - Infinite Horizons Launcher
cd /d "%~dp0"

echo =======================================================
echo          ISLAND ADVENTURE: INFINITE HORIZONS
echo   Procedural Simplex Noise World (Minecraft-Style)
echo =======================================================
echo.
echo Starting local HTTP server at http://localhost:8080/
echo Only the server script is allowed to open the browser.
echo Keep this window open while playing.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"

if errorlevel 1 (
    echo.
    echo Server stopped with an error.
    pause
)
