# PJSK.fun

A Project Sekai song-guessing game. Hear a clip, guess the song. There are several game modes and a Radio that plays songs back to back. You can play it in your browser or as a small desktop widget.

The songs aren't included in this folder (about 1.6 GB). They download automatically the first time you start the game. Jackets and icons are already here.

## What you need

- **Windows** (the .bat files and the widget are made for Windows)
- **Python 3**: get it from https://www.python.org/downloads/. Tick **"Add python.exe to PATH"** while installing.
- **For the widget only:** pywebview. Install it once with:

  ```
  python -m pip install pywebview
  ```

## Starting up

### In your browser: `start.bat`

Double-click **start.bat**.

1. It downloads any songs that are missing. The first time this takes a while (about 1.6 GB). After that it only fetches new songs, so it's quick.
2. It starts the game on http://localhost:8765 and opens it in your browser.

Keep the black window open while you play. It closes by itself once every game tab is closed.

### As a desktop widget: `widget.bat`

Double-click **widget.bat**.

It downloads any missing songs like start.bat does, then opens the game as a small window you can put anywhere on your desktop.

- **Move it:** drag any empty part of it.
- **Settings:** right-click it to resize it, keep it on top of other windows, show or hide the side music bars, switch on the Glass skin or the CD jacket, or close it.

The widget remembers its settings, size and position. These are kept in the `.widget-data` folder, which is created the first time it runs.

## Making the widget into one .exe (optional)

This makes a single `PJSK.fun Widget.exe` that runs without Python. It downloads its own songs and jackets next to itself on first run.

```
python -m pip install pywebview pyinstaller
scripts\build-exe.bat
```

The exe ends up in `dist\`. Put it in this folder to reuse the songs, settings and stats that are already here.

## Updating the song list (optional)

`data/songs.json` holds every song. To refresh it with new songs, install [Node.js](https://nodejs.org/) 18 or newer and run:

```
node scripts/scrape.mjs
```

Then run start.bat or widget.bat to download the new songs.

## What's in this folder

| Path | What it is |
| --- | --- |
| `start.bat` | Starts the game in your browser |
| `widget.bat` | Starts the desktop widget |
| `index.html`, `app.js`, `style.css` | The game |
| `widget.html`, `widget.js`, `widget.css`, `widget.pyw` | The desktop widget |
| `server.py` | The small local server both of them use |
| `widget_app.py` | The entry point for the .exe build |
| `data/songs.json` | The song list |
| `assets/icons/`, `assets/jacket/` | Unit icons and song jackets |
| `assets/audio/` | The songs (created when they download) |
| `scripts/download.py` | Downloads the songs |
| `scripts/build-exe.bat`, `scripts/icon.ico` | Build the .exe |
| `scripts/scrape.mjs` and the `*.json` / `translit.mjs` next to it | Rebuild the song list |
