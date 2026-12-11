# PJSK.fun

A Project Sekai song-guessing game (Heardle). Hear a clip, guess the song. There are several game modes plus a Radio mode.

There are two ways to play:

- **The release (easiest):** one `.exe`. Nothing to install.
- **From this source code:** in your browser or as a desktop widget, using Python.

---

## Release: `PJSK.fun Widget.exe`

Download the exe from this project's Releases page and double-click it. That's it: Python and everything else it uses are built in.

### What you need

- **Windows 10 or 11.**
- **Microsoft Edge WebView2 Runtime**, which the widget uses to show the game. It's already part of Windows 11 and of up-to-date Windows 10. If the widget opens as a blank window, install it from https://developer.microsoft.com/microsoft-edge/webview2/ ("Evergreen Bootstrapper").
- **About 1.7 GB of free space** for the songs and jackets.

### First run

1. **Put the exe in a folder of its own**, for example `Documents\PJSK.fun`. It downloads the songs and jackets into that folder, next to itself.
2. **Run it.** Windows may show "Windows protected your PC", because the exe isn't signed. Click **More info**, then **Run anyway**.
3. **A download window shows the progress** (about 1.7 GB the first time). When enough songs are there, **Play now** lights up. Click it to start playing right away; the rest download next time you open it. If you wait, the widget opens by itself when everything is done.

After that it opens straight away and only fetches songs that are new.

### Using the widget

- **Move it:** drag any empty part of it.
- **Settings:** right-click to open settings. resize it, keep it on top of other windows, show or hide the side music bars, switch on the Glass mode or the CD jacket, or close it.

Everything it saves stays in its folder:

| In the exe's folder | What it is |
| --- | --- |
| `assets/audio/`, `assets/jacket/` | The downloaded songs and jackets |
| `.widget-data/` | Your settings, stats, favourites and the window's position |

To move the game, move the whole folder. To start over, delete `.widget-data`.

---

## From source

The songs and jackets aren't included in this folder (about 1.7 GB). They download automatically the first time you start the game. Unit icons are already here.

### What you need

- **Windows** (the .bat files and the widget are made for Windows)
- **Python 3**: get it from https://www.python.org/downloads/. Tick **"Add python.exe to PATH"** while installing.
- **For the widget only:** pywebview. Install it once with:

  ```
  python -m pip install pywebview
  ```

### In your browser: `start.bat`

Double-click **start.bat**.

1. It downloads any jackets and songs that are missing (jackets first). The first time this takes a while (about 1.7 GB). After that it only fetches new ones, so it's quick.
2. It starts the game on http://localhost:8765 and opens it in your browser.

Keep the black window open while you play. It closes by itself once every game tab is closed.

### As a desktop widget: `widget.bat`

Double-click **widget.bat**. It downloads any missing jackets and songs like start.bat does, then opens the same widget as the release. It keeps its settings in `.widget-data` in this folder.

### Building the release exe

```
python -m pip install pywebview pyinstaller
scripts\build-exe.bat
```

The exe ends up in `dist\`. Put it in this folder to reuse the songs, settings and stats that are already here.

### Updating the song list

`data/songs.json` holds every song. To refresh it with new songs, install [Node.js](https://nodejs.org/) 18 or newer and run:

```
node scripts/scrape.mjs
```

Then run start.bat or widget.bat to download the new songs and jackets.

### What's in this folder

| Path | What it is |
| --- | --- |
| `start.bat` | Starts the game in your browser |
| `widget.bat` | Starts the desktop widget |
| `index.html`, `app.js`, `style.css` | The game |
| `widget.html`, `widget.js`, `widget.css`, `widget.pyw` | The desktop widget |
| `server.py` | The small local server both of them use |
| `widget_app.py` | The entry point for the release exe |
| `data/songs.json` | The song list |
| `assets/icons/` | Unit icons |
| `assets/jacket/`, `assets/audio/` | Song jackets and songs (created when they download) |
| `scripts/download.py` | Downloads the jackets and songs |
| `scripts/build-exe.bat`, `scripts/icon.ico` | Build the release exe |
| `scripts/scrape.mjs` and the `*.json` / `translit.mjs` next to it | Rebuild the song list |
