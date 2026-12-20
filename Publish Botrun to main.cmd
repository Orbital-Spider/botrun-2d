@echo off
setlocal
cd /d "%~dp0"
title Botrun - Publish to main
echo This publishes the current Botrun changes and triggers GitHub Pages.
echo Run this yourself from Windows so Git can use your normal login.
echo.
for /f "delims=" %%B in ('git branch --show-current') do set "BRANCH=%%B"
if not "%BRANCH%"=="botrun-2.5d" (
  echo Expected the botrun-2.5d working branch. Current branch: %BRANCH%
  goto :failed
)
git status --short --branch || goto :failed
echo.
echo Review the file list above. Only continue if all these changes should be published.
choice /c YN /m "Commit and publish to main"
if errorlevel 2 goto :cancelled

git fetch origin || goto :failed
git merge-base --is-ancestor origin/botrun-2.5d HEAD || goto :failed
git merge-base --is-ancestor main origin/main || goto :failed

set "GITHUB_REF_NAME=main"
call npm.cmd run build || goto :failed

git add -A || goto :failed
git diff --cached --quiet
if errorlevel 2 goto :failed
if errorlevel 1 (
  git commit -m "chore: publish Botrun updates" || goto :failed
)
git push origin botrun-2.5d || goto :failed

git switch main || goto :failed
git merge --ff-only origin/main || goto :failed
git merge --no-ff --no-edit botrun-2.5d || goto :failed
call npm.cmd run build || goto :failed
git push origin main || goto :failed
git switch botrun-2.5d || goto :failed
echo.
echo Published successfully. GitHub Pages deployment has been triggered.
pause
exit /b 0

:cancelled
echo Cancelled. No changes were committed or pushed.
pause
exit /b 0

:failed
echo.
echo Publishing stopped. No force push or reset was performed.
echo Check the Git error above before retrying. Your changes or commits are retained.
git status --short --branch
pause
exit /b 1
