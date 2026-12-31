@echo off
rem Builds Blot on this PC. Installs nothing, sends nothing, opens no wallet.
setlocal
cd /d "%~dp0.."
if not defined NODE set "NODE=node"
"%NODE%" build\build.mjs all
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" (echo Finished. The installer is in out\release.) else (echo Stopped with an error. Details are in out\build.log.)
pause
exit /b %RESULT%
