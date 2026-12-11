"""Downloads the song audio (mp3) for every song in data/songs.json into assets/audio/,
then updates data/available.json so the game knows which songs it can play.

start.bat runs this before starting the game, so missing songs (new ones included) download
by themselves. Already-downloaded songs are skipped; Ctrl+C skips the rest for now and the
game starts with the songs it has.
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
SONGS = os.path.join(ROOT, "data", "songs.json")
AVAILABLE = os.path.join(ROOT, "data", "available.json")
URL = "https://storage.sekai.best/sekai-jp-assets/music/long/{0}/{0}.mp3"
WORKERS = 6

songs = json.load(open(SONGS, encoding="utf-8"))
os.makedirs(AUDIO, exist_ok=True)
path = lambda s: os.path.join(AUDIO, s["audio"] + ".mp3")
have = lambda s: os.path.isfile(path(s)) and os.path.getsize(path(s)) > 0

lock = threading.Lock()
done = 0
failed = []
todo = [s for s in songs if not have(s)]


def fetch(song):
    global done
    out = path(song)
    for attempt in range(3):
        try:
            req = urllib.request.Request(URL.format(song["audio"]), headers={"User-Agent": "pjsk-heardle-downloader"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            with open(out + ".part", "wb") as f:
                f.write(data)
            os.replace(out + ".part", out)  # only complete files get the real name
            break
        except Exception as e:  # network hiccup: retry a couple of times
            if attempt == 2:
                with lock:
                    failed.append(f'{song["id"]} {song["title"]} ({e})')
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
        print(f"All {n} songs are downloaded.")
        return 0
    print(f"{len(songs) - len(todo)}/{len(songs)} songs already downloaded.")
    if todo:
        mb = len(todo) * 2.2
        size = f"{mb / 1000:.1f} GB" if mb >= 1000 else f"{max(1, round(mb))} MB"
        print(f"Downloading {len(todo)} missing song{'s' if len(todo) != 1 else ''} (about {size}). Ctrl+C skips the rest for now.")
        try:
            with ThreadPoolExecutor(WORKERS) as pool:
                list(pool.map(fetch, todo))
        except KeyboardInterrupt:
            print("\nSkipped for now. The rest download next time you run start.bat.")
        print()
    n = write_available()
    print(f"{n}/{len(songs)} songs are ready to play.")
    if failed:
        print("Could not download:")
        for f in failed:
            print("  " + f)
        print("They'll be tried again next time you run start.bat.")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
