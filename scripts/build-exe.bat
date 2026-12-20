@echo off
rem Builds dist\PJSK.fun Widget.exe from widget_app.py (needs Python 3 with pywebview and pyinstaller:
rem   python -m pip install pywebview pyinstaller).
rem The exe holds the game files; songs and jackets download next to it on first run. Put it in the
rem PJSK.fun folder to keep the songs, stats and settings that are already there.
cd /d "%~dp0.."
python -m PyInstaller --noconfirm --onefile --windowed --name "PJSK.fun Widget" --icon "%CD%\scripts\icon.ico" ^
  --workpath build --distpath dist --specpath build ^
  --add-data "%CD%\index.html;." --add-data "%CD%\app.js;." --add-data "%CD%\lyrics.js;." --add-data "%CD%\style.css;." ^
  --add-data "%CD%\widget.html;." --add-data "%CD%\widget.css;." --add-data "%CD%\widget.js;." ^
  --add-data "%CD%\widget.pyw;." --add-data "%CD%\server.py;." ^
  --add-data "%CD%\data\songs.json;data" --add-data "%CD%\data\loanwords.json;data" --add-data "%CD%\data\lyrics.json;data" --add-data "%CD%\assets\icons;assets\icons" ^
  --hidden-import http.server --hidden-import webbrowser --hidden-import select ^
  widget_app.py
