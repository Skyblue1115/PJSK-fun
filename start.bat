@echo off
rem Double-click to start PJSK.fun (needs Python 3).
rem First downloads any songs that are missing (the first time this is about 1.6 GB),
rem then starts the game and opens it in your browser.
rem This window closes by itself once every game tab is closed.
cd /d "%~dp0"
set PY=
where python >nul 2>nul && set PY=python
if not defined PY where py >nul 2>nul && set PY=py -3
if not defined PY (
  echo Python 3 is needed to run PJSK.fun.
  echo Get it from https://www.python.org/downloads/ ^(tick "Add python.exe to PATH"^), then run this again.
  pause
  exit /b 1
)
%PY% scripts\download.py
echo.
%PY% server.py 8765
