@echo off
title GamerZone FF - Local Web Server (http://localhost:5500)
start "" "http://localhost:5500"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1"
pause
