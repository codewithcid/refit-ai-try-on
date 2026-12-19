@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "NODE=node"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"
"%NODE%" --version >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 22 or newer, or extract the entire Windows kit first.
 pause
 exit /b 1
)
if not exist "source-data\gallery.zip" (
 echo No local practice set installed. The sample portrait and uploads still work.
)
set "PORT=4173"
echo Keep this window open for the fitting room. Press Ctrl+C to stop.
start "" "http://127.0.0.1:4173/#picks"
"%NODE%" server.mjs --practice
pause
