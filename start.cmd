@echo off
setlocal
cd /d "%~dp0"
set "NODE_BIN=node.exe"
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>nul
if errorlevel 1 set "NODE_BIN=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%NODE_BIN%" -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 or later and try again.
  pause
  exit /b 1
)
if not exist node_modules\sharp (
  call npm ci --ignore-scripts
  if errorlevel 1 exit /b 1
)
if not exist admin\editor-bundle.js (
  call npm run build
  if errorlevel 1 exit /b 1
)
set "HOST=127.0.0.1"
set "PORT=4317"
set "DATA_DIR=%~dp0data"
set "SITE_ORIGIN="
set "ADMIN_PASSWORD="
echo Blog:  http://127.0.0.1:4317/
echo Admin: http://127.0.0.1:4317/admin/
echo Keep this window open. Press Ctrl+C to stop.
"%NODE_BIN%" server.mjs
if errorlevel 1 pause
