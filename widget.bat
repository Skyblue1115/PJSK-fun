@echo off
rem Double-click to open PJSK.fun as a desktop widget: just the game card, in a window you can
rem drag anywhere. Right-click it for settings. Needs Python 3 and pywebview (pip install pywebview).
rem Downloads any missing songs first, like start.bat.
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
%PY% -c "import webview" 2>nul || (
  echo The widget needs pywebview. Install it with:  %PY% -m pip install pywebview
  pause
  exit /b 1
)
%PY% scripts\download.py
rem pythonw: the widget runs without a console window
where pythonw >nul 2>nul && (start "" pythonw widget.pyw & exit /b)
where pyw >nul 2>nul && (start "" pyw -3 widget.pyw & exit /b)
start "" %PY% widget.pyw
