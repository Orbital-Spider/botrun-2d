@echo off
cd /d "%~dp0"
echo Open the Network URL on your phone. Leave this window open for live updates.
call npm.cmd run phone
pause
