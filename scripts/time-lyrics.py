"""Works out when each lyric line is sung, from the song's audio and its lyrics, and writes the times into
data/lyrics.json (what Radio shows). Uses faster-whisper on this PC; nothing is uploaded.
To do every song at once, use get-lyrics.py.

    python scripts/time-lyrics.py 511                      a song that has lyrics already (number or title)
    python scripts/time-lyrics.py https://www.sekaipedia.org/wiki/Song_Name     import-lyrics.py, then times it
    python scripts/time-lyrics.py 511 --text lyrics.txt    lyrics from a text file: one line per row
                                                           (Japanese, or Japanese <tab> romaji <tab> singers)
    python scripts/time-lyrics.py --all                    every song with lyrics that aren't timed yet
    python scripts/time-lyrics.py --report                 which songs have no lyrics, no timing, or need a look

What you decide always wins. Lines it isn't sure of are marked, here and in the app:
    python scripts/time-lyrics.py 511 --show               the lines, numbered, with their times and marks
    python scripts/time-lyrics.py 511 --line 12 1:03.4     line 12 starts at 1:03.4 (as Radio shows it)
    python scripts/time-lyrics.py 511 --other 12 15        lines 12 and 15: use the OTHER romaji that --show lists
    python scripts/time-lyrics.py 511 --shift -0.2         everything 0.2 s earlier
    python scripts/time-lyrics.py 511 --ok                 it's right: take the marks away
A song you've marked right isn't timed again unless you add --redo.
"""
import argparse
import importlib.util
import json
import os
import re
import sys
import time
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_spec = importlib.util.spec_from_file_location("importer", os.path.join(ROOT, "scripts", "import-lyrics.py"))
importer = importlib.util.module_from_spec(_spec)  # reads and writes data/lyrics.json
_spec.loader.exec_module(importer)
RATE = 16000
WINDOW = 28.0   # seconds of audio aligned at a time (Whisper hears 30)
TOKENS = 400    # most text aligned at a time (Whisper reads 448 tokens, a few go to its prompt)


# ---------- text ----------
plain = importer.plain


def line_text(line):
    return " ".join(p["ja"] for p in line["parts"])


def match(a, b):
    """Best in-order matching of two strings: [(index in a, index in b)] of the equal characters."""
    n, m = len(a), len(b)
    score = [-0.6 * j for j in range(m + 1)]
    back = []
    for i in range(1, n + 1):
        prev, score, row = score, [-0.6 * i] + [0] * m, bytearray(m + 1)
        for j in range(1, m + 1):
            d = prev[j - 1] + (2 if a[i - 1] == b[j - 1] else -1)
            u, l = prev[j] - 0.6, score[j - 1] - 0.6
            if d >= u and d >= l:
                score[j] = d
            elif u >= l:
                score[j], row[j] = u, 1
            else:
                score[j], row[j] = l, 2
        back.append(row)
    pairs, i, j = [], n, m
    while i and j:
        k = back[i - 1][j]
        if k == 0:
            if a[i - 1] == b[j - 1]:
                pairs.append((i - 1, j - 1))
            i, j = i - 1, j - 1
        elif k == 1:
            i -= 1
        else:
            j -= 1
    return pairs[::-1]


# ---------- listening ----------
_model = {}


def model(name):
    if name not in _model:
        import torch  # its CUDA files are the ones faster-whisper uses
        from faster_whisper import WhisperModel
        gpu = torch.cuda.is_available()
        print(f"Loading {name} on the {'graphics card' if gpu else 'processor (slow)'}...", flush=True)
        _model[name] = WhisperModel(name, device="cuda" if gpu else "cpu", compute_type="float16" if gpu else "int8", local_files_only=True)
    return _model[name]


def hear(m, audio, lang):
    """What Whisper hears by itself: [(character, start, end)]."""
    segments, _ = m.transcribe(audio, language=lang, word_timestamps=True, condition_on_previous_text=False,
                               vad_filter=False, beam_size=5, hallucination_silence_threshold=2.0)
    chars = []
    for s in segments:
        for w in s.words or []:
            t = plain(w.word)
            for k, c in enumerate(t):
                step = (w.end - w.start) / len(t)
                chars.append((c, w.start + k * step, w.start + (k + 1) * step))
    return chars


def align_window(m, audio, t0, t1, texts, lang):
    """Times of every character of the texts, known to be sung in t0..t1: per text [(start, end, sureness)]."""
    from faster_whisper.audio import pad_or_trim
    from faster_whisper.tokenizer import Tokenizer
    tok = Tokenizer(m.hf_tokenizer, True, task="transcribe", language=lang)
    clip = audio[int(t0 * RATE):int(t1 * RATE)]
    features = m.feature_extractor(clip)
    frames = min(features.shape[-1], 3000)
    encoded = m.encode(pad_or_trim(features, 3000))
    joined = " " + " ".join(texts)
    if len(tok.encode(joined)) > TOKENS:  # Whisper can't take that much text at once: leave it to the rough times
        return [[] for _ in texts]
    words = m.find_alignment(tok, [tok.encode(joined)], encoded, frames)[0]
    owner = []  # which text each character of `joined` belongs to (None: the space between)
    for i, t in enumerate(texts):
        owner += [None] + [i] * len(t)
    out, at = [[] for _ in texts], 0
    for w in words:
        n = len(w["word"])
        inside = [i for i in owner[at:at + n] if i is not None]
        at += n
        if inside and plain(w["word"]):
            out[inside[0]].append((t0 + float(w["start"]), t0 + float(w["end"]), float(w["probability"]), len(plain(w["word"]))))
    return out


def time_lines(m, audio, lines, lang):
    """Puts t / e (and check, if unsure) on the lines. Returns what's odd about the whole song."""
    total = len(audio) / RATE
    texts = [line_text(l) for l in lines]
    keys = [plain(t) for t in texts]
    heard = hear(m, audio, lang)
    # 1. what was heard, matched to the lyrics: roughly where each line is
    pairs = match("".join(keys), "".join(c for c, _, _ in heard))
    first, hits = [], [[] for _ in lines]
    owner = [i for i, k in enumerate(keys) for _ in k]
    for k in keys:
        first.append(sum(map(len, keys[:len(first)])))
    for a, b in pairs:
        hits[owner[a]].append((a - first[owner[a]], heard[b][1], heard[b][2]))
    spans, share = [], []
    for k, h in zip(keys, hits):
        share.append(len(h) / len(k) if k else 0)
        good = len(h) >= 2 and share[-1] >= 0.3 and h[-1][1] - h[0][1] < 15
        if good:
            pace = min(0.5, max(0.05, (h[-1][1] - h[0][1]) / max(1, h[-1][0] - h[0][0])))
            spans.append((max(0, h[0][1] - h[0][0] * pace), min(total, h[-1][2] + (len(k) - 1 - h[-1][0]) * pace)))
        else:
            spans.append(None)
    sure = [s is not None for s in spans]
    if not any(sure):
        for l in lines:
            l.pop("t", None), l.pop("e", None)
        return [{"k": "nomatch"}]
    # lines that weren't recognised: spread over the gap between their neighbours
    i = 0
    while i < len(spans):
        if spans[i]:
            i += 1
            continue
        j = i
        while j < len(spans) and not spans[j]:
            j += 1
        size = [max(1, len(k)) * 0.22 + 0.3 for k in keys[i:j]]
        lo = spans[i - 1][1] if i else max(0, (spans[j][0] if j < len(spans) else 0) - sum(size))
        hi = spans[j][0] if j < len(spans) else min(total, lo + sum(size))
        hi = max(hi, lo + 0.1 * (j - i))
        for n in range(i, j):
            a = lo + (hi - lo) * sum(size[:n - i]) / sum(size)
            spans[n] = (a, lo + (hi - lo) * sum(size[:n - i + 1]) / sum(size))
        i = j
    # 2. the known words against the sound, a window at a time. Each window starts with the line before
    # (its own start can't be trusted there), whose result is only used if it had none
    from faster_whisper.tokenizer import Tokenizer
    tok = Tokenizer(m.hf_tokenizer, True, task="transcribe", language=lang)
    tokens_in = lambda ts: len(tok.encode(" " + " ".join(ts)))
    found = [None] * len(lines)
    i = 0
    while i < len(lines):
        a = i - 1 if i and spans[i][0] - spans[i - 1][0] < 12 else i
        t0 = max(0, spans[a][0] - 0.8)
        j = i + 1
        while j < len(lines) and spans[j][1] + 0.8 - t0 <= WINDOW and tokens_in(texts[a:j + 1]) <= TOKENS:
            j += 1
        t1 = min(total, t0 + 29.9, max(spans[j - 1][1] + 1.5, t0 + 2), *([spans[j][0] + 0.2] if j < len(lines) and spans[j][0] > spans[j - 1][1] else []))
        if t1 - t0 > 0.5:
            for n, r in zip(range(a, j), align_window(m, audio, t0, t1, texts[a:j], lang)):
                if r and (n >= i or not found[n]):
                    found[n] = r
        i = j
    # 3. put together
    for n, l in enumerate(lines):
        for k in ("t", "e", "check"):
            l.pop(k, None)
        a, b = spans[n]
        r, prob = found[n], 0.0
        if r:
            prob = sum(p * c for _, _, p, c in r) / sum(c for *_, c in r)
            paces = sorted((e - s) / c for s, e, _, c in r)
            pace = max(0.06, paces[len(paces) // 2])
            s, e = r[0][0], r[-1][1]
            # silence before the line counts as its first letter, and after it as its last: cut both
            s = max(s, r[0][1] - min(0.4, max(0.12, 1.2 * pace)) * r[0][3])
            e = min(e, r[-1][0] + max(1.6, 5 * pace * r[-1][3]))
            s = min(s + 0.2, max(s, r[0][1] - 0.05))  # Whisper places starts a little early (measured: 0.2 - 0.35 s)
            apart = abs(e - b) > 2 and abs(s - a) > (2 if sure[n] else 4)  # the two ways disagree
            if apart and share[n] >= 0.5 and prob < 0.4:
                s, e = a, b
        else:
            s, e, apart = a, b, True
        l["t"], l["e"] = round(float(s), 2), round(float(max(e, s + 0.3)), 2)
        if apart or (share[n] < 0.45 and prob < 0.35):
            l["check"] = True
    for n in range(1, len(lines)):  # in order, and not over each other
        p, l = lines[n - 1], lines[n]
        if l["t"] <= p["t"]:
            l["t"], l["check"] = round(p["t"] + 0.2, 2), True
            l["e"] = max(l["e"], round(l["t"] + 0.3, 2))
        p["e"] = min(p["e"], l["t"])
    # what's odd about the song as a whole
    notes = []
    got = len(pairs) / max(1, sum(map(len, keys)))
    if got < 0.45:
        notes.append({"k": "low", "n": round(got * 100)})
    used, run = {b for _, b in pairs}, []
    for b in range(len(heard) + 1):  # a long stretch that was heard but isn't in the lyrics
        if b < len(heard) and b not in used:
            run.append(b)
            continue
        if len(run) >= 14 and heard[run[-1]][2] - heard[run[0]][1] > 4:
            t = (heard[run[0]][1], heard[run[-1]][2])
            if not any(l["t"] < t[1] - 1 and l["e"] > t[0] + 1 for l in lines):
                notes.append({"k": "extra", "t": round(float(t[0]), 1)})
        run = []
    return notes


# ---------- files ----------
def songs():
    with open(os.path.join(ROOT, "data", "songs.json"), encoding="utf-8") as f:
        return json.load(f)


def read(song_id):
    return importer.read_all().get(str(song_id))


def write(song_id, data):
    everything = importer.read_all()
    everything[str(song_id)] = data
    importer.write_all(everything)


def find_song(what):
    all_songs = songs()
    if what.isdigit():
        hit = [s for s in all_songs if s["id"] == int(what)]
    else:
        names = lambda s: [plain(s[k]) for k in ("title", "titleEn", "titleKo") if s.get(k)]
        hit = [s for s in all_songs if plain(what) in names(s)] or [s for s in all_songs if any(plain(what) in n for n in names(s))]
    if len(hit) != 1:
        sys.exit(f"No song called {what}." if not hit else f"Which one? " + ", ".join(f"{s['id']} {s['titleEn']}" for s in hit[:12]))
    return hit[0]


def from_text(path, old):
    """Lyrics from a text file. Singers are kept from the old lyrics where the line is the same."""
    with open(path, encoding="utf-8-sig") as f:
        rows = [r.rstrip("\r\n").split("\t") for r in f if r.strip()]
    was = {line_text(l): l["parts"] for l in (old or {}).get("lines", [])}
    lines = []
    for r in rows:
        ja, ro, who = (r + ["", "", ""])[:3]
        parts = {"who": [w.strip().lower() for w in who.split(",") if w.strip()], "ja": ja.strip(), "ro": ro.strip()}
        lines.append({"parts": was.get(ja.strip()) if not ro and not who and ja.strip() in was else [parts]})
    return lines


def lead_in(song, audio):
    """Radio counts from where the sound starts (soundBounds in app.js), the file from its beginning."""
    import numpy as np
    loud = np.flatnonzero(np.abs(audio) > 0.01)
    return loud[0] / RATE if len(loud) else 0.0


def load_audio(song):
    from faster_whisper.audio import decode_audio
    path = os.path.join(ROOT, "assets", "audio", song["audio"] + ".mp3")
    if not os.path.isfile(path):
        sys.exit(f"{song['titleEn']}: its audio isn't downloaded.")
    return decode_audio(path, sampling_rate=RATE)


def clock(t):
    return f"{int(t // 60)}:{t % 60:04.1f}"


NOTE = {"nomatch": lambda n: "the lyrics don't match what's sung at all: is it the right song or version?",
        "low": lambda n: f"only {n['n']}% of the lyrics were recognised in the audio",
        "extra": lambda n: f"something is sung at {clock(max(0, n['t'] - n.get('from', 0)))} that isn't in the lyrics"}


def state(data):
    """(short state, details) of a song's lyrics."""
    if not data or not data["lines"]:
        return "none", []
    lines = data["lines"]
    missing = sum(l.get("t") is None for l in lines)
    if missing == len(lines) and not data.get("notes"):
        return "untimed", []
    if data.get("ok"):
        return "right", []
    why = ["you flagged it"] if data.get("flag") else []
    why += [NOTE[n["k"]](n) for n in data.get("notes", []) if n["k"] in NOTE]
    marked = [i + 1 for i, l in enumerate(lines) if l.get("check")]
    if marked:
        why.append(f"line{'s' if len(marked) > 1 else ''} {', '.join(map(str, marked))} of {len(lines)} may be off")
    two = [i + 1 for i, l in enumerate(lines) if any("alt" in p for p in l["parts"])]
    if two:
        why.append(f"line{'s' if len(two) > 1 else ''} {', '.join(map(str, two))}: the wikis differ, and the Vocaloid Lyrics one doesn't fit the kana (Sekaipedia's is used)")
    if missing and missing < len(lines):
        why.append(f"{missing} lines have no time")
    return ("check" if why else "timed"), why


def time_song(song, args):
    data = read(song["id"])
    if args.text:
        data = {"lines": from_text(args.text, data), "own": True, **({"lang": data["lang"]} if data and data.get("lang") else {})}  # (get-lyrics.py leaves your own text alone)
    if not data or not data["lines"]:
        print(f"{song['id']} {song['titleEn']}: no lyrics. Import them first (import-lyrics.py), or use --text.")
        return
    if data.get("ok") and not args.redo:
        print(f"{song['id']} {song['titleEn']}: you've marked this one right, so it's left alone (--redo times it again).")
        return
    began = time.time()
    audio = load_audio(song)
    data.pop("ok", None)
    data["notes"] = time_lines(model(args.model), audio, data["lines"], args.lang or data.get("lang") or "ja")
    start = round(lead_in(song, audio), 2)
    for n in data["notes"]:
        if "t" in n:
            n["from"] = start
    write(song["id"], data)
    kind, why = state(data)
    print(f"{song['id']} {song['titleEn']}: {len(data['lines'])} lines timed in {time.time() - began:.0f}s. "
          + ("Looks fine." if kind == "timed" else "Please check:"))
    for w in why:
        print("   - " + w)


def show(song, data, start):
    for i, l in enumerate(data["lines"], 1):
        t = "  -   " if l.get("t") is None else clock(max(0, l["t"] - start)).rjust(6)
        print(f"{i:3} {t} {'?' if l.get('check') and not data.get('ok') else ' '} {line_text(l)}")
        ro = lambda k: " ".join(p.get(k, p["ro"]) for p in l["parts"])
        print(f"             {ro('ro')}")
        if any("alt" in p for p in l["parts"]) and not data.get("ok"):
            print(f"    OTHER:   {ro('alt')}")


def report():
    everything = importer.read_all()
    groups = {"none": [], "untimed": [], "check": [], "timed": [], "right": []}
    for s in songs():
        kind, why = state(everything.get(str(s["id"])))
        groups[kind].append((s, why))
    total, ready = sum(map(len, groups.values())), len(groups["right"]) + len(groups["timed"])
    out = [f"Lyrics ready: {ready} / {total} ({int(1000 * ready / max(1, total)) / 10:g}%)",
           f"{len(groups['right'])} marked right, {len(groups['timed'])} timed with nothing odd, {len(groups['check'])} to check, "
           f"{len(groups['untimed'])} not timed, {len(groups['none'])} without lyrics"]
    for kind, title in (("check", "To check"), ("untimed", "Not timed"), ("none", "No lyrics")):
        if groups[kind]:
            out += ["", title + ":"]
            for s, why in groups[kind]:
                gone = everything.get(str(s["id"]), {}).get("why")
                out.append(f"  {s['id']} {s['titleEn']} ({s['title']})" + (f": {gone}" if gone else "") + "".join("\n      - " + w for w in why))
    single = [s for s in songs() if everything.get(str(s["id"]), {}).get("compared") is False]
    if single:
        out[2:2] = ["", "Romaji from Sekaipedia only, not compared:"] + [f"  {s['id']} {s['titleEn']}" for s in single]
    with open(os.path.join(os.path.dirname(importer.FILE), "lyrics-report.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    cut = out if len(out) <= 60 else out[:60] + [f"  ... and {len(out) - 60} more rows, in data/lyrics-report.txt"]
    print("\n".join(cut))


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("song", nargs="*", help="song numbers or titles, or Sekaipedia pages")
    ap.add_argument("--text", help="a text file with the lyrics")
    ap.add_argument("--all", action="store_true", help="every song with lyrics that aren't timed")
    ap.add_argument("--redo", action="store_true", help="also songs that are timed or marked right")
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--show", action="store_true")
    ap.add_argument("--ok", action="store_true")
    ap.add_argument("--shift", type=float, metavar="SECONDS")
    ap.add_argument("--other", nargs="+", type=int, metavar="NUMBER", help="use the other wiki's romaji for these lines")
    ap.add_argument("--line", nargs=2, metavar=("NUMBER", "TIME"))
    ap.add_argument("--model", default="large-v3", help="the faster-whisper model (default large-v3)")
    ap.add_argument("--lang", help="the language that's sung (default: what the lyrics are in, so ja or en)")
    args = ap.parse_args()
    if args.report:
        return report()
    if args.all:
        for s in songs():
            data = read(s["id"])
            if data and (args.redo and not data.get("ok") or state(data)[0] == "untimed"):
                time_song(s, args)
        return report()
    if not args.song:
        return ap.print_help()
    for what in args.song:
        if re.match(r"https?://", what) or what.lower().endswith((".html", ".htm")):
            song = find_song(str(importer.import_page(what)))
        else:
            song = find_song(what)
        if not (args.show or args.ok or args.line or args.other or args.shift is not None):
            time_song(song, args)
            continue
        data = read(song["id"])
        if not data:
            sys.exit(f"{song['titleEn']} has no lyrics.")
        start = lead_in(song, load_audio(song))
        if args.shift is not None:
            for l in data["lines"]:
                for k in ("t", "e"):
                    if l.get(k) is not None:
                        l[k] = round(max(0, l[k] + args.shift), 2)
        if args.line:
            n = int(args.line[0])
            if not 1 <= n <= len(data["lines"]):
                sys.exit(f"There are {len(data['lines'])} lines.")
            l = data["lines"][n - 1]
            m, _, s = args.line[1].rpartition(":")
            t = round(int(m or 0) * 60 + float(s) + start, 2)
            long = l["e"] - l["t"] if l.get("t") is not None and l.get("e") else 3
            l["t"], l["e"] = t, round(t + long, 2)
            l.pop("check", None)
            if n > 1 and data["lines"][n - 2].get("e"):
                data["lines"][n - 2]["e"] = min(data["lines"][n - 2]["e"], t)
        for n in args.other or []:
            if not 1 <= n <= len(data["lines"]) or not any("alt" in p for p in data["lines"][n - 1]["parts"]):
                sys.exit(f"Line {n} has no other reading.")
            for p in data["lines"][n - 1]["parts"]:
                p["ro"] = p.pop("alt", p["ro"])
        if args.ok:
            data["ok"] = True
            data.pop("flag", None)
            for l in data["lines"]:
                l.pop("check", None)
                for p in l["parts"]:
                    p.pop("alt", None)  # what's used now is right
        write(song["id"], data)
        if args.show or args.line or args.other:
            show(song, data, start)
        print(f"{song['id']} {song['titleEn']}: " + {"right": "marked right.", "timed": "timed, nothing odd.", "untimed": "not timed.", "check": "to check."}[state(data)[0]])


if __name__ == "__main__":
    main()
