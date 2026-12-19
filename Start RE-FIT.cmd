@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "PORT=4173"
set "NODE=node"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"
start "" http://127.0.0.1:4173
"%NODE%" server.mjs
pause
