@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $t=Get-Content -LiteralPath '.botrun-editor/pixellab.dpapi' | ConvertTo-SecureString; $env:PIXELLAB_API_KEY=[Net.NetworkCredential]::new('',$t).Password; node tools/sync-pixellab.mjs --animations-only; exit $LASTEXITCODE"
if errorlevel 1 goto :end
call "Preview on phone.cmd"
:end
pause

