"""PJSK.fun widget as one program (what the .exe runs; build it with scripts/build-exe.bat).

Everything widget.bat needs Python for happens inside this one process:
  - the game files (pages, code, song list, unit icons) are packed into the exe;
  - songs and jackets are downloaded next to the exe on first run (a small window shows the
    progress; "Play now" starts with the songs it already has, the rest download next time);
  - the game server runs inside the program, on the same port as start.bat (8765). If start.bat's
    server is already running, the widget uses that one instead;
  - the widget itself is widget.pyw, unchanged (its stats and settings go in .widget-data next to
    the exe).
Put the exe in the PJSK.fun folder to keep the songs, stats and settings that are already there.
Run from source: python widget_app.py
"""
import functools
import importlib.util
import json
import os
import socket
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import webview

FROZEN = getattr(sys, "frozen", False)
# game files: inside the exe (unpacked to a temp folder while it runs), or this folder from source
BUNDLE = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
# downloads, stats and logs: next to the exe (from source: this folder, same as widget.bat)
HOME = os.path.dirname(sys.executable) if FROZEN else os.path.dirname(os.path.abspath(__file__))
HOME_PATHS = (os.path.join("assets", "audio"), os.path.join("assets", "jacket"), os.path.join("data", "available.json"), os.path.join("data", "lyrics.json"))

AUDIO_URL = "https://storage.sekai.best/sekai-jp-assets/music/long/{0}/{0}.mp3"
JACKET_URL = "https://storage.sekai.best/sekai-jp-assets/music/jacket/{0}/{0}.webp"
WORKERS = 6


def load_module(name, filename):
    spec = importlib.util.spec_from_loader(name, importlib.machinery.SourceFileLoader(name, os.path.join(BUNDLE, filename)))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


server = load_module("pjsk_server", "server.py")
widget = load_module("pjsk_widget", "widget.pyw")
server.LOG = os.path.join(HOME, "server.log")
server.LYRICS = os.path.join(HOME, "data", "lyrics.json")
widget.DATA = os.path.join(HOME, ".widget-data")
widget.STATE = os.path.join(widget.DATA, "window.json")


# ---------- downloads ----------
SONGS = json.load(open(os.path.join(BUNDLE, "data", "songs.json"), encoding="utf-8"))
AUDIO = os.path.join(HOME, "assets", "audio")
JACKET = os.path.join(HOME, "assets", "jacket")


def have(path):
    return os.path.isfile(path) and os.path.getsize(path) > 0


def jobs():
    """Missing files: jackets first (small, and the song list shows them), then songs."""
    out = [(JACKET_URL.format(s["jacket"]), os.path.join(JACKET, s["jacket"] + ".webp")) for s in SONGS]
    out += [(AUDIO_URL.format(s["audio"]), os.path.join(AUDIO, s["audio"] + ".mp3")) for s in SONGS]
    return [j for j in out if not have(j[1])]


def write_available():
    ids = [s["id"] for s in SONGS if have(os.path.join(AUDIO, s["audio"] + ".mp3"))]
    os.makedirs(os.path.join(HOME, "data"), exist_ok=True)
    with open(os.path.join(HOME, "data", "available.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps(ids, separators=(",", ":")) + "\n")
    return len(ids)


class Downloader:
    def __init__(self, todo):
        self.todo, self.done, self.failed, self.stop = todo, 0, 0, False
        self.finished = threading.Event()

    def fetch(self, job):
        url, out = job
        for attempt in range(3):
            if self.stop:
                return
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "pjsk-heardle-downloader"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = r.read()
                os.makedirs(os.path.dirname(out), exist_ok=True)
                with open(out + ".part", "wb") as f:
                    f.write(data)
                os.replace(out + ".part", out)  # only complete files get the real name
                break
            except Exception:
                if attempt == 2:
                    self.failed += 1
                else:
                    time.sleep(2)
        self.done += 1

    def run(self):
        with ThreadPoolExecutor(WORKERS) as pool:
            list(pool.map(self.fetch, self.todo))
        write_available()
        self.finished.set()


class ProgressApi:
    def __init__(self, dl):
        self._dl = dl

    def progress(self):
        d = self._dl
        songs = sum(1 for s in SONGS if have(os.path.join(AUDIO, s["audio"] + ".mp3")))
        return {"done": d.done, "total": len(d.todo), "songs": songs, "all": len(SONGS),
                "failed": d.failed, "finished": d.finished.is_set()}

    def play_now(self):
        self._dl.stop = True  # files already downloading finish; the rest wait for next time


PROGRESS_HTML = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  body { margin: 0; font-family: "Segoe UI", "Malgun Gothic", sans-serif; background: #f4f5ff; color: #1e2756;
         display: flex; flex-direction: column; justify-content: center; height: 100vh; padding: 0 26px; box-sizing: border-box; }
  h1 { font-size: 20px; margin: 0 0 4px; } h1 span { color: #6a4fd8; }
  p { margin: 4px 0; font-size: 13px; color: #5b6390; }
  .bar { height: 10px; border-radius: 5px; background: #dfe2f5; overflow: hidden; margin: 14px 0 6px; }
  .fill { height: 100%; width: 0; background: linear-gradient(90deg, #3b6cf0, #8a6cf0); transition: width .3s; }
  button { margin-top: 14px; align-self: flex-end; font: inherit; font-size: 13px; font-weight: 600; color: #fff; border: 0;
           border-radius: 999px; padding: 7px 16px; background: linear-gradient(135deg, #3b6cf0, #8a6cf0); cursor: pointer; }
  button:disabled { opacity: .4; cursor: default; }
</style></head><body>
  <h1>PJSK.<span>fun</span></h1>
  <p>Downloading songs for the first time (about 1.6 GB). This only happens once.</p>
  <div class="bar"><div class="fill" id="fill"></div></div>
  <p id="txt">Starting…</p>
  <button id="go" disabled>Play now</button>
<script>
  const go = document.getElementById("go");
  go.onclick = () => { go.disabled = true; go.textContent = "Starting…"; window.pywebview.api.play_now(); };
  async function tick() {
    if (!window.pywebview || !window.pywebview.api) return setTimeout(tick, 200);
    const p = await window.pywebview.api.progress();
    document.getElementById("fill").style.width = (p.total ? p.done / p.total * 100 : 100) + "%";
    document.getElementById("txt").textContent = `${p.songs} / ${p.all} songs ready` + (p.failed ? ` (${p.failed} failed, tried again next time)` : "");
    if (go.textContent === "Play now") go.disabled = p.songs < 20; // a few songs first, so a game can start
    if (!p.finished) setTimeout(tick, 400);
  }
  tick();
</script></body></html>"""


# ---------- game server, inside this program ----------
class Handler(server.Handler):
    """Serves the packed game files, except downloads, which are next to the exe."""

    def translate_path(self, path):
        full = super().translate_path(path)  # under BUNDLE
        rel = os.path.relpath(full, BUNDLE)
        if any(rel == p or rel.startswith(p + os.sep) for p in HOME_PATHS):
            here = os.path.join(HOME, rel)
            # no lyrics next to the exe: the ones packed into it
            return full if rel == os.path.join("data", "lyrics.json") and not os.path.exists(here) else here
        return full


def start_server():
    """True when the game server is answering on its port: ours, or start.bat's already running."""
    if widget.server_alive():
        return True
    try:
        srv = server.Server(("::" if server.Server.address_family == socket.AF_INET6 else "", server.PORT),
                            functools.partial(Handler, directory=BUNDLE))
    except OSError:
        return widget.server_alive()
    threading.Thread(target=srv.serve_forever, daemon=True).start()  # ends with the program
    return True


def open_widget():
    api = widget.Api()
    win = webview.create_window(
        "PJSK.fun", f"{widget.URL}/widget.html?v={int(time.time())}{'&nodebug' if FROZEN else ''}", js_api=api,
        width=560, height=480, frameless=True, easy_drag=False, resizable=False,
        background_color="#000000", shadow=False,
    )
    api._window = win
    win.events.closing += api.save
    win.events.shown += api.hide_until_shaped
    return win


def main():
    if os.environ.get("PJSK_PORT"):  # testing next to a running game: another port (and its own stats)
        widget.PORT = int(os.environ["PJSK_PORT"])
        widget.URL = f"http://localhost:{widget.PORT}"
    server.PORT = widget.PORT
    if not start_server():
        webview.create_window("PJSK.fun", html="<p style='font-family:sans-serif'>Couldn't start the game "
                              f"(port {widget.PORT} is used by another program).</p>", width=420, height=160)
        webview.start()
        return
    todo = jobs()
    if not todo:
        write_available()
        open_widget()
        webview.start(private_mode=False, storage_path=widget.DATA)
        return
    # first run (or new songs): a progress window, then the widget in its place
    dl = Downloader(todo)
    prog = webview.create_window("PJSK.fun", html=PROGRESS_HTML, js_api=ProgressApi(dl), width=440, height=250, resizable=False)

    def switch():
        dl.finished.wait()
        open_widget()
        prog.destroy()

    def begin():
        threading.Thread(target=dl.run, daemon=True).start()
        threading.Thread(target=switch, daemon=True).start()

    webview.start(begin, private_mode=False, storage_path=widget.DATA)


if __name__ == "__main__":
    main()
