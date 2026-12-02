@echo off
title ApartAI - Full Stack Platform
cd /d "%~dp0"

echo =========================================================================
echo    ApartAI Enterprise Apartment Management System
echo    Starting PostgreSQL Database, Backend API, and Frontend App...
echo =========================================================================
echo.
echo    [1] Database:  PostgreSQL (Port 5432)
echo    [2] Backend:   http://localhost:5001/api
echo    [3] Frontend:  http://localhost:5173
echo.
echo    Opening http://localhost:5173 in your default browser...
echo =========================================================================

:: Launch default browser automatically in background once servers boot
start "" powershell -NoProfile -Command "Start-Sleep -Seconds 4; Start-Process 'http://localhost:5173'"

call npm run dev
pause
