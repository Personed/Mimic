@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" local\server\main.mjs %*
  goto end
)
where node >nul 2>nul || (echo Instale o Node.js 22.14 ou superior em https://nodejs.org/ && goto end)
if not exist "node_modules\.bin\vite.cmd" (
  call npm ci
  if errorlevel 1 goto end
)
call npm start -- %*
:end
if errorlevel 1 pause
