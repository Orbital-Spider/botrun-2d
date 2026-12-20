@echo off
setlocal
rem Always run from a temporary copy. Branch checkout may delete this launcher.
if /i "%~1"=="--running" goto :run
set "BOTRUN_ROOT=%~dp0"
set "BOTRUN_REPAIR=0"
if not exist "%BOTRUN_ROOT%package.json" (
  for %%D in ("%~dp0..") do set "BOTRUN_ROOT=%%~fD"
  set "BOTRUN_REPAIR=1"
)
set "BOTRUN_COPY=%TEMP%\Botrun-publish-%RANDOM%-%RANDOM%.cmd"
copy /y "%~f0" "%BOTRUN_COPY%" >nul || goto :failed
rem Transfer control, rather than calling back into a file that may disappear.
"%BOTRUN_COPY%" --running "%BOTRUN_ROOT%" "%BOTRUN_REPAIR%"
exit /b

:run
cd /d "%~2" || goto :failed
if not exist package.json goto :failed
set "BOTRUN_REPAIR=%~3"
title Botrun - Publish to main
echo This will publish Botrun and trigger GitHub Pages.
for /f "delims=" %%B in ('git branch --show-current') do set "BRANCH=%%B"
if /i not "%BRANCH%"=="botrun-2.5d" if /i not "%BRANCH%"=="main" goto :failed
if /i "%BRANCH%"=="main" (
  for /f "delims=" %%S in ('git status --porcelain') do (
    echo Main has local changes. Please resolve them before publishing.
    goto :failed
  )
)
git status --short --branch || goto :failed
echo.
git log -3 --oneline main..botrun-2.5d || goto :failed
if "%BOTRUN_REPAIR%"=="1" echo The tracked publisher will also be repaired so it survives branch switching.
echo.
choice /c YN /m "Commit and publish the reviewed Botrun changes to main"
if errorlevel 2 goto :cancelled

git fetch origin || goto :failed
git merge-base --is-ancestor origin/botrun-2.5d botrun-2.5d || goto :failed
git merge-base --is-ancestor main origin/main || goto :failed
if /i "%BRANCH%"=="main" git switch botrun-2.5d || goto :failed
if "%BOTRUN_REPAIR%"=="1" (
  copy /y "%~f0" "Publish Botrun to main.cmd" >nul || goto :failed
)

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
echo Check https://github.com/Orbital-Spider/botrun-2d/actions for deployment completion.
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
