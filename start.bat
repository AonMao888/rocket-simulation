@echo off
title Orbital Forge - Competition Server
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8080/"
  node serve.mjs
  goto :eof
)
echo Node.js was not found. Trying Python...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8080/"
  python -m http.server 8080
  goto :eof
)
echo Please install Node.js or Python to run the simulator.
pause
