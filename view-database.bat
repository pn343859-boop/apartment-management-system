@echo off
title ApartAI - Visual Database Viewer (Prisma Studio)
cd /d "%~dp0"

echo =========================================================================
echo    ApartAI Visual Database Explorer (Prisma Studio)
echo    Ensuring PostgreSQL (Port 5432) is active...
echo    Starting Prisma Studio at http://localhost:5555
echo =========================================================================
echo.
echo TIP: Once started, you can also view it inside VS Code:
echo      1. Press Ctrl+Shift+P
echo      2. Type "Simple Browser: Show"
echo      3. Enter: http://localhost:5555
echo.
npm run studio:all
pause
