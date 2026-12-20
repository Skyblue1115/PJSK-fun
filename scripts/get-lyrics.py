"""Every song's lyrics in one run: goes through data/songs.json, gets each song's lyrics from the two wikis
(import-lyrics.py), times them from its audio (time-lyrics.py), and saves them in data/lyrics.json.

    python scripts/get-lyrics.py

It takes hours. Stop it whenever you like (Ctrl+C): finished songs are kept, and the next run goes on from there.
  --only 10     stop after 10 songs (a good first try)
  --no-time     only get the lyrics; time them later with time-lyrics.py --all
  --retry       also try again the songs that had no lyrics last time

It reads the wikis slowly on purpose (WAIT), and stops by itself if they refuse.
"""
import argparse
import importlib.util
import os
import sys
import time
import traceback
import urllib.parse
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = "https://www.sekaipedia.org/wiki/Song_data_list"  # every song's number and page
WAIT = 4       # seconds between two pages
GIVE_UP = 3    # refused this many times in a row: stop

_spec = importlib.util.spec_from_file_location("timer", os.path.join(ROOT, "scripts", "time-lyrics.py"))
timer = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(timer)
importer = timer.importer


class SongList(HTMLParser):
    """{song number: page address} from the list's table (the ID and Song name columns)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.pages, self.cols, self.col, self.text, self.row = {}, None, -1, "", {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table":
            self.cols = None
        elif tag == "tr":
            self.col, self.row = -1, {}
        elif tag in ("td", "th"):
            self.col, self.text = self.col + 1, ""
        elif tag == "a" and self.cols and self.col == self.cols.get("song name") and (a.get("href") or "").startswith("/wiki/"):
            self.row.setdefault("page", urllib.parse.urljoin(LIST, a["href"]))

    def handle_endtag(self, tag):
        if tag in ("td", "th"):
            self.row[self.col] = self.text.strip()
        elif tag == "tr":
            if self.cols is None:
                names = {str(v).lower(): k for k, v in self.row.items()}
                if "id" in names and "song name" in names:
                    self.cols = names
            elif self.row.get(self.cols["id"], "").isdigit() and "page" in self.row:
                self.pages[int(self.row[self.cols["id"]])] = self.row["page"]

    def handle_data(self, text):
        self.text += text


_last = [0.0]


def pause():
    """Waits until WAIT seconds after the last page."""
    time.sleep(max(0, _last[0] + WAIT - time.monotonic()))
    _last[0] = time.monotonic()


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", type=int, metavar="NUMBER", help="stop after this many songs")
    ap.add_argument("--no-time", action="store_true", help="only get the lyrics")
    ap.add_argument("--retry", action="store_true", help="also the songs that had no lyrics last time")
    ap.add_argument("--model", default="large-v3", help="the faster-whisper model (default large-v3)")
    args = ap.parse_args()
    args.text, args.redo, args.lang = None, False, None  # (what time_song looks at)

    have = importer.read_all()
    todo = []
    for s in timer.songs():
        d = have.get(str(s["id"]))
        get = not d or not d["lines"] and args.retry
        if d and d["lines"] and "compared" not in d and not d.get("own") and not d.get("ok"):
            get = True  # from before the wikis were compared (its times are kept)
        if get or d["lines"] and not args.no_time and timer.state(d)[0] == "untimed":
            todo.append((s, get))
    print(f"{len(timer.songs()) - len(todo)} songs are done already, {len(todo)} to go.")
    todo = todo[:args.only] if args.only else todo
    pages, refused = {}, 0
    if any(get for _, get in todo):
        pause()
        songlist = SongList()
        songlist.feed(importer.read_page(LIST))
        pages = songlist.pages
        if not pages:
            sys.exit("Couldn't find the songs in Sekaipedia's list: has the page changed?")
    began = time.time()
    try:
        for i, (song, get) in enumerate(todo):
            left = f", about {(time.time() - began) / i * (len(todo) - i) / 60:.0f} min left" if i else ""
            print(f"\n[{i + 1}/{len(todo)}{left}]", flush=True)
            if get:
                importer.unknown.clear()
                why = ""
                if song["id"] not in pages:
                    why = "not in Sekaipedia's list of songs"
                else:
                    try:
                        pause()
                        importer.import_page(pages[song["id"]], song["id"], strict=True, pause=pause)
                        refused = 0
                    except importer.Refused as e:
                        refused += 1
                        print(f"{song['id']} {song['titleEn']}: {e} It'll be tried again next run.")
                        if refused >= GIVE_UP:
                            print(f"\nRefused {GIVE_UP} times in a row, so stopping here. Try again later: it goes on from where it was.")
                            break
                        time.sleep(WAIT * 5)
                        continue
                    except SystemExit as e:
                        why = str(e).split("\n")[0]
                if why:
                    print(f"{song['id']} {song['titleEn']}: {why}")
                    everything = importer.read_all()
                    everything[str(song["id"])] = {"lines": [], "why": why}  # so the next run doesn't ask again
                    importer.write_all(everything)
                    continue
            if not args.no_time and timer.state(timer.read(song["id"]))[0] == "untimed":
                try:
                    timer.time_song(song, args)
                except SystemExit as e:  # no audio
                    print(e)
                except Exception:
                    traceback.print_exc()
                    print(f"{song['id']} {song['titleEn']}: couldn't be timed. Its lyrics are kept.")
    except KeyboardInterrupt:
        print("\nStopped. The next run goes on from here.")
    print()
    timer.report()


if __name__ == "__main__":
    main()
