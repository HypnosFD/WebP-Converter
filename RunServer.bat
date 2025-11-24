@echo off
chcp 65001 > nul

TITLE WebP Comparison Server - Node.js

echo ╔═══════════════════════════════════════════╗
echo ║          📸 WebP Comparison Server          ║
echo ╚═══════════════════════════════════════════╝
echo.
echo    ⏳ Starting Node.js server...
echo    (Browser will open automatically on the first available port.)
echo.
echo ---------------------------------------------

node server.js

pause
