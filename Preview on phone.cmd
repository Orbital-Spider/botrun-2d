@echo off
cd /d "%~dp0"
node tools/find-phone-preview.mjs
if not errorlevel 1 goto done
echo Open the Network URL on your phone. Leave this window open for live updates.
call npm.cmd run phone
:done
pause
