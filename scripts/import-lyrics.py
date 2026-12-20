"""Puts a song's lyrics into data/lyrics.json from its two wiki pages. (get-lyrics.py does this for every song.)
Sekaipedia gives the layout: the game version's lines and who sings what. The Vocaloid Lyrics Wiki has the last
word on the romaji: where the two differ, its is used. Only if that can't be right (it doesn't fit the kana of the
Japanese line, and Sekaipedia's does) Sekaipedia's stays, and the line is marked for you to look at.
The pages have no timing: time-lyrics.py works that out from the audio (give it the page's address and it does
both). Timing that's already in the file is kept.

    python scripts/import-lyrics.py https://www.sekaipedia.org/wiki/Song_Name
    python scripts/import-lyrics.py page.html      a page saved from the browser (Ctrl+S)

  --other X   the Vocaloid Lyrics Wiki page (address or saved .html), if Sekaipedia doesn't link to it
  --id 511    the song's number, if the page doesn't say it
  --full      the full version's lyrics instead of the game version's

One page per run. The lyrics belong to their writers: they're for your own copy of the app.
"""
import argparse
import difflib
import json
import os
import re
import shutil
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, "data", "lyrics.json")  # every song's lyrics: { "<song id>": { "lines": [...], ... } }
SITE, OTHER_SITE = "sekaipedia.org", "vocaloidlyrics.miraheze.org"
# the names lyrics.js knows (SINGERS)
SINGERS = set("""ichika saki honami shiho minori haruka airi shizuku kohane an akito toya tsukasa emu nene rui
kanade mafuyu ena mizuki miku rin len luka meiko kaito""".split())
COLUMNS = {"lyrics-japanese": "ja", "lyrics-romaji": "ro", "lyrics-english": "en"}


def read_all():
    try:
        with open(FILE, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def write_all(data):
    """One lyric line per row, so the file is easy to read and edit."""
    js = lambda v: json.dumps(v, ensure_ascii=False)
    rows = []
    for song_id in sorted(data, key=int):
        song = data[song_id]
        rest = "".join(f",\n  {js(k)}: {js(v)}" for k, v in song.items() if k != "lines")
        rows.append(f'{js(song_id)}: {{\n  "lines": [\n   ' + ",\n   ".join(js(l) for l in song["lines"]) + f"\n  ]{rest}\n }}")
    with open(FILE + ".part", "w", encoding="utf-8") as f:
        f.write("{\n " + ",\n ".join(rows) + "\n}\n")
    os.replace(FILE + ".part", FILE)


class Page(HTMLParser):
    """Collects the lyrics tables: [{"tab": name, "rows": [{"ja": cell, "ro": cell}]}], where a cell
    is a list of lines and a line is a list of [singers, text]."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables, self.song_id, self.tab = [], None, ""
        self.other = None  # the song's page on the Vocaloid Lyrics Wiki
        self.cell = None   # the cell being read
        self.spans = []    # the singers of each open <span> (None: not a singer's span)
        self.skip = 0      # inside furigana, a footnote mark or styling code

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = (a.get("class") or "").split()
        if tag == "a" and self.song_id is None:
            m = re.match(r"https?://sekai\.best/music/(\d+)$", a.get("href") or "")
            if m:
                self.song_id = int(m[1])
        if tag == "a" and not self.other and re.match(rf"https?://{re.escape(OTHER_SITE)}/wiki/.", a.get("href") or ""):
            self.other = a["href"]
        if (a.get("id") or "").startswith("tabber-"):
            self.tab = a["id"][len("tabber-"):].replace("_", " ")
        if tag == "table":
            self.tables.append({"tab": self.tab, "rows": []})
        elif tag == "tr" and self.tables:
            self.tables[-1]["rows"].append({})
        elif tag == "td" and self.tables and self.tables[-1]["rows"]:
            col = next((COLUMNS[c] for c in classes if c in COLUMNS), None)
            self.cell, self.spans, self.skip = None, [], 0
            if col:
                self.cell = self.tables[-1]["rows"][-1][col] = [[]]
        elif self.cell is not None:
            if tag == "br":
                self.cell.append([])
            elif tag == "span":
                self.spans.append(a.get("data-singers"))
            elif tag in ("rt", "rp", "sup", "style"):
                self.skip += 1

    def handle_endtag(self, tag):
        if tag in ("td", "tr", "table"):
            self.cell = None
        elif self.cell is not None:
            if tag == "span" and self.spans:
                self.spans.pop()
            elif tag in ("rt", "rp", "sup", "style") and self.skip:
                self.skip -= 1

    def handle_data(self, text):
        if self.cell is None or self.skip or not text.strip():
            return
        who = next((s for s in reversed(self.spans) if s is not None), "")
        line = self.cell[-1]
        if line and line[-1][0] == who:
            line[-1][1] += text
        else:
            line.append([who, text])


class OtherPage(HTMLParser):
    """The Vocaloid Lyrics Wiki's table: [(Japanese, romaji)], one lyric line per row."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self.cols, self.inside = [], {}, False
        self.cells, self.skip = None, 0

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.inside, self.cols = "lyrics-table" in (dict(attrs).get("class") or "").split(), {}
        elif not self.inside:
            return
        elif tag == "tr":
            self.cells, self.skip = [], 0
        elif tag in ("td", "th") and self.cells is not None:
            self.cells.append("")
        elif tag == "br" and self.cells:
            self.cells[-1] += " "
        elif tag in ("rt", "rp", "sup", "style"):
            self.skip += 1

    def handle_endtag(self, tag):
        if tag == "table":
            self.inside = False
        elif tag in ("rt", "rp", "sup", "style") and self.skip:
            self.skip -= 1
        elif tag == "tr" and self.cells is not None and self.inside:
            cells, self.cells = [tidy(c) for c in self.cells], None
            if not self.cols:
                self.cols = {c.lower(): i for i, c in enumerate(cells)}
            else:
                ja, ro = self.cols.get("japanese"), self.cols.get("romaji")
                if ja is not None and ro is not None and len(cells) > max(ja, ro) and cells[ja] and cells[ro]:
                    self.rows.append((cells[ja], cells[ro]))

    def handle_data(self, text):
        if self.inside and self.cells and not self.skip:
            self.cells[-1] += text


# ---------- comparing two romaji ----------
def plain(text):
    """Only what can be heard, so two spellings compare: no spaces or marks, katakana as hiragana."""
    out = []
    for c in unicodedata.normalize("NFKC", text).lower():
        if "\u30a1" <= c <= "\u30f6":
            c = chr(ord(c) - 0x60)
        if c.isalnum() or c == "ー":
            out.append(c)
    return "".join(out)


MACRON = {"ā": "aa", "ī": "ii", "ū": "uu", "ē": "ee", "ō": "ou", "â": "aa", "î": "ii", "û": "uu", "ê": "ee", "ô": "ou"}
SAME = [(r"tch", "cch"), (r"wo", "o"), (r"dzu|du", "zu"), (r"jy", "j"), (r"m(?=[bp])", "n"),
        (r"a+", "a"), (r"i+", "i"), (r"u+", "u"), (r"e[ei]*", "e"), (r"o[ou]*", "o")]


def sound(romaji):
    """The romaji without spelling habits (ō / ou / oo, wo / o, spaces...), and where each letter was."""
    s, at = [], []
    for i, c in enumerate(romaji.lower()):
        for x in MACRON.get(c, c):
            if "a" <= x <= "z":
                s.append(x), at.append(i)
    s = "".join(s)
    for pattern, new in SAME:
        out, where, end = "", [], 0
        for m in re.finditer(pattern, s):
            out += s[end:m.start()] + new
            where += at[end:m.start()] + [at[m.start()]] * len(new)
            end = m.end()
        s, at = out + s[end:], where + at[end:]
    return s, at


KANA = {}
for _row, _kana in {"": "あいうえお", "k": "かきくけこ", "g": "がぎぐげご", "s": "さしすせそ", "z": "ざじずぜぞ", "t": "たちつてと", "d": "だぢづでど",
                    "n": "なにぬねの", "h": "はひふへほ", "b": "ばびぶべぼ", "p": "ぱぴぷぺぽ", "m": "まみむめも", "r": "らりるれろ"}.items():
    KANA.update({k: _row + v for k, v in zip(_kana, "aiueo")})
KANA.update({"し": "shi", "じ": "ji", "ち": "chi", "ぢ": "ji", "つ": "tsu", "づ": "zu", "ふ": "fu", "や": "ya", "ゆ": "yu", "よ": "yo", "わ": "wa", "を": "o", "ゔ": "vu"})
SMALL = dict(zip("ぁぃぅぇぉゃゅょ", ("a", "i", "u", "e", "o", "ya", "yu", "yo")))


def tokens(japanese):
    """What the line can sound like: a list of [possible spellings], or a number: up to that many letters (kanji)."""
    out, vowel, text = [], "?", plain(japanese)  # vowel: the one before ("?": not known)
    i = 0
    while i < len(text):
        c = text[i]
        i += 1
        small = SMALL.get(text[i]) if i < len(text) and c in KANA else None
        if c == "ー":
            continue
        if c == "っ":
            nxt = KANA.get(text[i], "") if i < len(text) else ""
            out.append([nxt[0]] if nxt and nxt[0] not in "aiueo" else ["", *"kstpc"])
            continue
        if c == "ん":
            out.append(["n", "m"])
            vowel = ""
            continue
        if c not in KANA:
            if c in SMALL:
                out.append(["", SMALL[c]])
            else:
                out.append(9 if not c.isascii() or c.isdigit() else 2)  # a kanji, a number, or a letter of an English word
            vowel = "?"
            continue
        base = KANA[c]
        if small and small != base[-1]:  # きゃ, ふぁ, てぃ (but not なぁ: that's just a longer な)
            i += 1
            stem = base[:-1]
            if len(small) == 2 and stem in ("sh", "ch", "j"):
                small = small[1:]
            alts = [stem + small, base + small]
            if stem == "":
                alts += [("w" if base == "u" else "y") + small]
            if stem == "v":
                alts += ["b" + small, "bu" + small]
            vowel = small[-1]
        else:
            if small:
                i += 1
            alts = {"は": ["ha", "wa"], "へ": ["he", "e"], "ゔ": ["vu", "bu", "v"]}.get(c, [base])
            # sound() folds long vowels into one letter, so this one may not be there
            longer = base == vowel or vowel == "?" or (vowel, base) in (("o", "u"), ("e", "i"))
            if base in "aiueo" and longer or c == "へ" and vowel in "e?":
                alts = alts + [""]
                vowel = base if vowel == "?" else vowel
                if vowel == base and text[i - 1:i] and out and out[-1].__class__ is int:
                    vowel = "?"
            else:
                vowel = base[-1]
        out.append([sound(a)[0] if a else "" for a in alts])
    return out


def fits(japanese, romaji):
    """Can the line be read like this? Kana must sound as written; a kanji can be anything."""
    s = sound(romaji)[0]
    here = {0}
    for t in tokens(japanese):
        if isinstance(t, int):
            here = {j for i in here for j in range(i, min(len(s), i + t) + 1)}
        else:
            here = {i + len(a) for i in here for a in t if s.startswith(a, i)}
        if not here:
            return False
    return len(s) in here


def locate(a, b):
    """Where `a` is in `b`, allowing differences: for each letter of a, its place in b (and the end's)."""
    n, m = len(a), len(b)
    cost, back = [0] * (m + 1), []
    for i in range(1, n + 1):
        prev, cost, row = cost, [i] + [0] * m, [1] + [0] * m
        for j in range(1, m + 1):
            options = (prev[j - 1] + (a[i - 1] != b[j - 1]), prev[j] + 1, cost[j - 1] + 1)
            cost[j] = min(options)
            row[j] = options.index(cost[j])
        back.append(row)
    j = min(range(m + 1), key=lambda x: (cost[x], abs(x - m)))
    places, i = [0] * n + [j], n
    while i:
        k = back[i - 1][j] if j else 1
        if k == 2:
            j -= 1
            continue
        i, j = i - 1, j - (k == 0)
        places[i] = j
    return places


def other_romaji(line, rows, after):
    """The same line on the other page: (its romaji for each part, the row it's in), or None.
    The pages can break lines differently, so up to 3 rows in a row are looked at together."""
    want = plain("".join(p["ja"] for p in line["parts"]))
    if not want:
        return None
    best = None
    for i in range(len(rows)):
        have = ""
        for n in range(1, 4):
            if i + n > len(rows):
                break
            have += rows[i + n - 1][2]
            if len(have) < len(want) * 0.7:
                continue
            got = 1.0 if want in have else sum(b.size for b in difflib.SequenceMatcher(None, want, have, False).get_matching_blocks()) / len(want)
            score = got - 0.1 * n - 0.1 * min(1, (len(have) - len(want)) / len(want)) - (0.02 if i < after else 0)
            if got >= 0.75 and (best is None or score > best[0]):
                best = (score, i, n)
            if len(have) > len(want) * 1.5:
                break
    if not best:
        return None
    _, i, n = best
    raw = " ".join(r[1] for r in rows[i:i + n])
    a = [sound(p["ro"])[0] for p in line["parts"]]
    b, at = sound(raw)
    whole = sound(" ".join(p["ro"] for p in line["parts"]))[0]
    if plain(raw) and want == plain("".join(r[0] for r in rows[i:i + n])):
        places = locate(whole, b)
        places[0], places[-1] = 0, len(b)  # the very same line: all of it
    else:
        places = locate(whole, b)
    cuts, k = [], 0
    for x in a[:-1]:  # between two singers: at the nearest space
        k += len(x)
        p = places[min(k, len(whole))]
        spot = at[p] if p < len(at) else len(raw)
        spaces = [m.start() for m in re.finditer(" ", raw)] or [spot]
        cuts.append(min(spaces, key=lambda s: abs(s - spot)))
    first = at[places[0]] if places[0] < len(at) and places[0] else 0
    last = at[places[-1]] if places[-1] < len(at) else len(raw)
    edges = [first, *[min(max(c, first), last) for c in cuts], last]
    return [raw[s:e].strip() for s, e in zip(edges, edges[1:])], i


class Refused(SystemExit):
    """The site couldn't be reached or said no (not: there's no such page)."""


def compare(lines, rows):
    """Checks the romaji against the other page's. Returns what was found, as [(line number, what)]."""
    rows, after, found = [(ja, ro, plain(ja)) for ja, ro in rows], 0, []
    for n, line in enumerate(lines, 1):
        ja, ro = (" ".join(p[k] for p in line["parts"]) for k in ("ja", "ro"))
        hit = other_romaji(line, rows, after)
        if not hit:
            found.append((n, "missing"))
            continue
        other, after = hit
        theirs = " ".join(other)
        if not ro:
            found.append((n, "filled"))
            for p, o in zip(line["parts"], other):
                p["ro"] = o
            continue
        if sound(theirs)[0] == sound(ro)[0]:
            continue
        doubtful = fits(ja, ro) and not fits(ja, theirs)
        found.append((n, "doubtful" if doubtful else "differs"))
        for p, o in zip(line["parts"], other):
            p["alt" if doubtful else "ro"] = o  # alt: the reading that isn't used, until you decide
    return found


unknown = set()


def singer_ids(names):
    ids = []
    for name in re.split(r"[,&/]", names):
        # "Tōya" -> toya, "Hatsune Miku" -> miku
        words = unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode().lower().split()
        hit = next((w for w in words if w in SINGERS), None)
        if hit and hit not in ids:
            ids.append(hit)
        elif words and not hit:
            unknown.add(name.strip())
    return ids


def tidy(text):
    return re.sub(r"[ \t\r\n ]+", " ", text).replace("|", "/").strip(" 　")


def join_n(ro, ja):
    """An n that belongs to the word before it isn't spaced from it: iru nda -> irunda (いるんだ).
    Where ん really starts something (a dot, a quote or a space before it: ・ん・) the romaji is left alone."""
    if re.search(r"(^|[^\w々〜～])[んンﾝ]", ja):
        return ro
    ro = re.sub(r"(?<=[a-zāīūēō]) n (?=d[ae])", " nd", ro, flags=re.I).replace(" ndd", " nd")  # ikeru n da -> ikeru nda
    return re.sub(r"(?<=[a-zāīūēō]) (?=n[bcdfghjkmnpqrstvwz])", "", ro, flags=re.I)


def loanwords():
    if not hasattr(loanwords, "all"):
        with open(os.path.join(ROOT, "data", "loanwords.json"), encoding="utf-8") as f:
            loanwords.all = json.load(f)
    return loanwords.all


def join_tsu(ro, ja):
    """The same for the small っ: da tte -> datte (だって). Not after a dot or a quote, nor next to an English word."""
    if not re.search("[っッｯ]", ja) or re.search(r"(^|[^\w\s々〜～])[っッｯ]", ja):
        return ro
    latin = set(re.findall(r"[a-z']+", unicodedata.normalize("NFKC", ja).lower()))
    loans = [k for k in re.findall("([ァ-ヶー]{2,})[っッ]", ja) if k in loanwords()]  # (the app shows these in English)
    return re.sub(r"([a-zāīūēō']*[a-zāīūēō]) (?=((?:([bcdfghjkmprstvwz])\3|tch)[a-zāīūēō']*))",
                  lambda m: m[0] if {m[1].lower(), m[2].lower()} & latin or any(fits(m[1].lower(), k) for k in loans) else m[1], ro, flags=re.I)


def to_lines(table):
    lines, uneven = [], 0
    for row in table["rows"]:
        ja, ro = (row.get(k, []) for k in ("ja", "ro"))
        if len(ja) == len(ro):  # side by side, so a line without romaji doesn't take the next one's
            ro = [r for j, r in zip(ja, ro) if j]
        else:
            ro = [l for l in ro if l]
        ja = [l for l in ja if l]
        for i, line in enumerate(ja):
            other = ro[i] if i < len(ro) else []
            if len(other) == len(line):
                parts = [(who, text, r[1]) for (who, text), r in zip(line, other)]
            else:  # the two columns split this line differently: keep it as one part, sung by all of them
                uneven += 1
                parts = [(",".join(w for w, _ in line if w), " ".join(tidy(t) for _, t in line), " ".join(tidy(t) for _, t in other))]
            lines.append({"parts": [{"who": singer_ids(w), "ja": tidy(j), "ro": tidy(r)} for w, j, r in parts]})
    return lines, uneven


def read_page(source, site=SITE, fail=sys.exit, strict=False):
    if not re.match(r"https?://", source):
        with open(source, encoding="utf-8") as f:
            return f.read()
    host = urllib.parse.urlsplit(source).hostname or ""
    if host != site and not host.endswith("." + site):
        return fail(f"That isn't a {site} page.")
    source = urllib.parse.quote(source, safe=":/?#[]@!$&'()*+,;=%~")  # Japanese in a link -> %XX
    req = urllib.request.Request(source, headers={"User-Agent": "pjsk-fun-lyrics-import"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read().decode("utf-8", "replace")
    except (urllib.error.URLError, OSError) as e:
        if strict and getattr(e, "code", 0) != 404:
            raise Refused(f"Couldn't open {source} ({e}).")
        return fail(f"Couldn't open the page ({e}).\n"
                    "Open it in your browser instead, save it with Ctrl+S, and give this script the saved .html file.")


def pick_table(page, full, column="ja"):
    tables = [t for t in page.tables if any(column in r for r in t["rows"])]
    if not tables:
        return None
    want = "full" if full else "game"
    table = next((t for t in tables if want in t["tab"].lower()), None)
    if not table:
        table = tables[0]
        if full or len(tables) > 1:
            print(f"No {want} version tab: using the first table ({table['tab'] or 'no tab name'}).")
    return table


def save(song_id, lines, compared, lang=None):
    everything = read_all()
    was_song = everything.get(str(song_id), {})
    old = was_song.get("lines", [])
    text = lambda l: "".join(p["ja"] for p in l["parts"])
    # timing carries over: line by line if the line count is the same, otherwise by text, in order
    pool, kept = list(old), 0
    for i, line in enumerate(lines):
        was = old[i] if len(old) == len(lines) else next((o for o in pool if text(o) == text(line)), None)
        if was is None:
            continue
        if len(old) != len(lines):
            pool.remove(was)
        timing = {k: was[k] for k in ("t", "e", "check") if was.get(k) is not None}
        kept += "t" in timing
        line.update(timing)
        # a reading you picked stays picked
        if text(was) == text(line) and len(was["parts"]) == len(line["parts"]) and all("alt" in p for p in line["parts"]):
            picked = [p["ro"] for p in was["parts"]]
            if not any("alt" in p for p in was["parts"]) and (picked == [p["alt"] for p in line["parts"]] or was_song.get("ok")):
                for p, ro in zip(line["parts"], picked):
                    p["ro"] = ro
                    del p["alt"]
    if kept < sum(l.get("t") is not None for l in old):  # some timing doesn't fit the new text
        shutil.copyfile(FILE, FILE + ".bak")
        print(f"  The old lyrics had timing that doesn't fit these: the file as it was is in {os.path.basename(FILE)}.bak")
    said = lambda ls: [[(p["ja"], p["ro"]) for p in l["parts"]] for l in ls]
    same = {k: was_song[k] for k in ("notes", "ok") if k in was_song} if said(old) == said(lines) else {}
    if was_song.get("flag"):
        same["flag"] = True  # (a flag stays until you take it off)
    everything[str(song_id)] = {"lines": lines, **({"lang": lang} if lang else {}), **same, "compared": compared}
    write_all(everything)
    return kept


def import_page(source, song_id=None, full=False, other=None, strict=False, pause=lambda: None):
    """Returns the song's number. strict: raises Refused, saving nothing, if a site can't be reached."""
    page = Page()
    page.feed(read_page(source, strict=strict))
    song_id = song_id or page.song_id
    if not song_id:
        sys.exit("The page doesn't say the song's number: add --id (the number in its sekai.best address).")
    with open(os.path.join(ROOT, "data", "songs.json"), encoding="utf-8") as f:
        song = next((s for s in json.load(f) if s["id"] == song_id), None)
    if not song:
        sys.exit(f"Song {song_id} isn't in data/songs.json.")
    # the second opinion on the romaji; without it the lyrics are still imported
    problem, rows = [], []
    other = other or page.other
    if other:
        pause()
        html = read_page(other, OTHER_SITE, problem.append, strict)
        if html:
            second = OtherPage()
            second.feed(html)
            rows = second.rows
            if not rows:
                problem.append("No lyrics table on that page.")
    else:
        problem.append("Sekaipedia has no link to it. If there is a page, add --other and its address.")
    table = pick_table(page, full)
    lines, uneven = to_lines(table) if table else ([], 0)
    found = compare(lines, rows) if rows else []
    lang = None
    if not lines and not rows:  # a song in English has only the English column: that's what's sung
        table = pick_table(page, full, "en")
        if table:
            lines = to_lines({"rows": [{"ja": r["en"]} for r in table["rows"] if "en" in r]})[0]
        if not lines:
            sys.exit("Neither page has lyrics." if other else "Sekaipedia has no lyrics for it, and no link to the Vocaloid Lyrics Wiki.")
        lang = "en"
    elif not lines:
        print("  Sekaipedia has no lyrics for it: using the Vocaloid Lyrics Wiki's. They have no singers, and are the full\n"
              "  version's, so lines the game version doesn't sing will be marked.")
        lines = [{"parts": [{"who": [], "ja": ja, "ro": ro}]} for ja, ro in rows]
    for l in lines:
        for p in l["parts"]:
            # (invisible characters on the wiki's page: one inside a word split it in two)
            p.update({k: re.sub("[\u200b\u200e\u200f\u2060\ufeff]", "", p[k]) for k in ("ja", "ro", "alt") if p.get(k)})
            p.update({k: join_tsu(join_n(p[k], p["ja"]), p["ja"]) for k in ("ro", "alt") if p.get(k)})
    kept = save(song_id, lines, bool(rows) or lang == "en", lang)  # (English has no romaji to compare)

    print(f"{song['titleEn']} ({song['title']}), song {song_id}: {len(lines)} lines -> data/{os.path.basename(FILE)}")
    if lang:
        print("  Only English lyrics on the page, so it's taken as sung in English (no romaji).")
    elif problem:
        print(f"  The romaji was NOT compared with the Vocaloid Lyrics Wiki{': ' + other if other else ''}\n    " + problem[0].replace("\n", "\n    "))
    else:
        print(f"  Romaji compared with {urllib.parse.unquote(other)}")
        for what, says in (("differs", "they differ, so the Vocaloid Lyrics Wiki's is used: line"),
                           ("doubtful", "they differ, but the Vocaloid Lyrics Wiki's doesn't fit the kana, so Sekaipedia's stays (please check): line"),
                           ("filled", "no romaji on Sekaipedia, so the Vocaloid Lyrics Wiki's is used: line"),
                           ("missing", "not on the other page, so not compared: line")):
            at = [str(n) for n, w in found if w == what]
            if at:
                print(f"    {says} {', '.join(at)}")
        if not found:
            print("    They agree on every line.")
    nobody = sum(not p["who"] for l in lines for p in l["parts"])
    if nobody:
        print(f"  {nobody} part(s) have no singer on the page: shown in white.")
    if uneven:
        print(f"  {uneven} line(s) were split differently in Japanese and romaji, so each was kept whole.")
    if unknown:
        print(f"  Singers the app has no colour for: {', '.join(sorted(unknown))}")
    if kept:
        print(f"  Kept the timing of {kept} line(s).")
    return song_id


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("page", help="the song's Sekaipedia address, or a saved .html file")
    ap.add_argument("--other", help="the Vocaloid Lyrics Wiki page: address or saved .html file")
    ap.add_argument("--id", type=int, help="the song's number")
    ap.add_argument("--full", action="store_true", help="the full version's lyrics")
    args = ap.parse_args()

    song_id = import_page(args.page, args.id, args.full, args.other)
    print(f"Next: python scripts/time-lyrics.py {song_id}")


if __name__ == "__main__":
    main()
