"""Downloads the jacket (webp) and song audio (mp3) for every song in data/songs.json into
assets/jacket/ and assets/audio/, then updates data/available.json so the game knows which
songs it can play.

start.bat and widget.bat run this before starting the game, so missing jackets and songs (new
ones included) download by themselves. Files already there are skipped; Ctrl+C skips the rest
for now and the game starts with the songs it has.
Usage: python scripts/download.py
"""
import json
import os
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "assets", "audio")
JACKET = os.path.join(ROOT, "assets", "jacket")
SONGS = os.path.join(ROOT, "data", "songs.json")
AVAILABLE = os.path.join(ROOT, "data", "available.json")
AUDIO_URL = "https://storage.sekai.best/sekai-jp-assets/music/long/{0}/{0}.mp3"
JACKET_URL = "https://storage.sekai.best/sekai-jp-assets/music/jacket/{0}/{0}.webp"
WORKERS = 6

songs = json.load(open(SONGS, encoding="utf-8"))
os.makedirs(AUDIO, exist_ok=True)
os.makedirs(JACKET, exist_ok=True)
audio_path = lambda s: os.path.join(AUDIO, s["audio"] + ".mp3")
jacket_path = lambda s: os.path.join(JACKET, s["jacket"] + ".webp")
exists = lambda p: os.path.isfile(p) and os.path.getsize(p) > 0
have = lambda s: exists(audio_path(s))  # a song can be played once its audio is here

lock = threading.Lock()
done = 0
failed = []
# jackets first: they're small (about 55 MB in all), so every song has its picture early on
jackets = [(JACKET_URL.format(s["jacket"]), jacket_path(s), s, "jacket") for s in songs if not exists(jacket_path(s))]
audio = [(AUDIO_URL.format(s["audio"]), audio_path(s), s, "song") for s in songs if not have(s)]
todo = jackets + audio


def fetch(job):
    global done
    url, out, song, kind = job
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "pjsk-heardle-downloader"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            with open(out + ".part", "wb") as f:
                f.write(data)
            os.replace(out + ".part", out)  # only complete files get the real name
            break
        except Exception as e:  # network hiccup: retry a couple of times
            if attempt == 2:
                with lock:
                    failed.append(f'{song["id"]} {song["title"]} ({kind}: {e})')
            else:
                time.sleep(2)
    with lock:
        done += 1
        print(f"\r  {done}/{len(todo)} downloaded", end="", flush=True)


def write_available():
    ids = [s["id"] for s in songs if have(s)]
    with open(AVAILABLE, "w", encoding="utf-8") as f:
        f.write(json.dumps(ids, separators=(",", ":")) + "\n")
    return len(ids)


def main():
    if not todo:
        n = write_available()
        print(f"All {n} songs and jackets are downloaded.")
        return 0
    print(f"{len(songs) - len(audio)}/{len(songs)} songs and {len(songs) - len(jackets)}/{len(songs)} jackets already downloaded.")
    mb = len(audio) * 2.2 + len(jackets) * 0.075
    size = f"{mb / 1000:.1f} GB" if mb >= 1000 else f"{max(1, round(mb))} MB"
    what = []
    if jackets:
        what.append(f"{len(jackets)} jacket{'s' if len(jackets) != 1 else ''}")
    if audio:
        what.append(f"{len(audio)} song{'s' if len(audio) != 1 else ''}")
    print(f"Downloading {' and '.join(what)} (about {size}). Ctrl+C skips the rest for now.")
    try:
        with ThreadPoolExecutor(WORKERS) as pool:
            list(pool.map(fetch, todo))
    except KeyboardInterrupt:
        print("\nSkipped for now. The rest download next time you start the game.")
    print()
    n = write_available()
    print(f"{n}/{len(songs)} songs are ready to play.")
    if failed:
        print("Could not download:")
        for f in failed:
            print("  " + f)
        print("They'll be tried again next time you start the game.")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
