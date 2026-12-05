@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0tools\editor.ps1" -Connect
pause
