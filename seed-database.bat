@echo off
title ApartAI - Database Seeder
cd /d "%~dp0"

echo =========================================================================
echo    ApartAI Dataset Seeder
echo    Populating Users, Flats, Payments, Attendance, Leaves, Visitors...
echo =========================================================================
echo.
npm run prisma:seed
pause
