@echo off
setlocal EnableExtensions

:: Self-elevate to Administrator privileges if not already elevated
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo Requesting Administrator privileges for Multiv8X Hospital LAN setup...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b %errorLevel%
)

cd /d "%~dp0"
title Multiv8X Technology - Hospital LAN Installer

echo.
echo ====================================================================
echo   Multiv8X Technology - One-Click Hospital LAN Host Installer
echo ====================================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-hospital.ps1"
set "EXIT_CODE=%errorLevel%"

echo.
if not "%EXIT_CODE%"=="0" (
    echo [ERROR] Setup exited with code %EXIT_CODE%. Please review the messages above.
)
pause
exit /b %EXIT_CODE%
