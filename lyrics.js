// Radio's lyrics: three moving lines (before, now, next) that fill with the singers' colours as they
// are sung. They come from data/lyrics.json, made by scripts/import-lyrics.py (the text) and
// scripts/time-lyrics.py (when each line is sung):
//   { "<song id>": { "lines": [ { "t": 12.3, "e": 15.1, "parts": [ { "who": ["minori"], "ja": "...", "ro": "..." } ] } ] } }
// "alt" on a part: the Vocaloid Lyrics Wiki's romaji, where it doesn't fit the kana (so isn't used) and you haven't decided yet.
// "check" on a line: the timing script isn't sure of it. "notes" on a song: what's odd about it.
// "ok" / "flag" on a song: you've tagged it Verified / Flagged (debug mode); neither: still to be checked. "lang": "en" on a song: it's sung in English (the text is in "ja" all the same, without "ro").
// t / e: when the line starts / ends being sung, in seconds of the audio file (e can be missing).
// A line is several parts when different singers take turns within it.

// Colours as on a dark background. A part sung by several goes through all of theirs, left to right.
const SINGERS = {
  ichika: ["Ichika", "#5fb8ff"], saki: ["Saki", "#ffe066"], honami: ["Honami", "#ff8f8f"], shiho: ["Shiho", "#cdea4a"],
  minori: ["Minori", "#ffb58a"], haruka: ["Haruka", "#82c1fc"], airi: ["Airi", "#ff93b0"], shizuku: ["Shizuku", "#75e2b9"],
  kohane: ["Kohane", "#ff7fa8"], an: ["An", "#35d0ee"], akito: ["Akito", "#ff9450"], toya: ["Toya", "#5a9dff"],
  tsukasa: ["Tsukasa", "#ffc633"], emu: ["Emu", "#ff80c8"], nene: ["Nene", "#4fe3a6"], rui: ["Rui", "#c79bff"],
  kanade: ["Kanade", "#d987a8"], mafuyu: ["Mafuyu", "#a3a3ea"], ena: ["Ena", "#dfbf9c"], mizuki: ["Mizuki", "#eebbdd"],
  miku: ["Miku", "#33ccba"], rin: ["Rin", "#ffcc33"], len: ["Len", "#fff05a"], luka: ["Luka", "#ffbacc"], meiko: ["MEIKO", "#ff6b6b"], kaito: ["KAITO", "#6b93ff"],
};
const gradient = (who) => {
  const c = (who || []).map((w) => SINGERS[w]?.[1]).filter(Boolean);
  if (!c.length) c.push("#ffffff");
  return `linear-gradient(to right, ${(c.length > 1 ? c : [c[0], c[0]]).join(", ")})`;
};

const STR = {
  EN: { none: "No lyrics", untimed: "Lyrics not timed", check: "Check lyrics", verified: "Verified", flagged: "Flagged",
    nomatch: "The lyrics don't match what's sung", low: "Only {n}% of the lyrics were recognised", extra: "Something sung at {t} isn't in the lyrics", lines: "Lines that may be off: {n}", two: "Lines the two wikis disagree on: {n}" },
  JP: { none: "歌詞なし", untimed: "歌詞のタイミング未設定", check: "歌詞を確認", verified: "確認済み", flagged: "フラグ付き",
    nomatch: "歌詞が歌と一致しません", low: "歌詞の{n}%しか認識できませんでした", extra: "{t} に歌詞にない歌があります", lines: "ずれているかもしれない行: {n}", two: "2つのWikiで読みが違う行: {n}" },
  KO: { none: "가사 없음", untimed: "가사 타이밍 없음", check: "가사 확인 필요", verified: "확인 완료", flagged: "플래그됨",
    nomatch: "가사가 노래와 맞지 않아요", low: "가사의 {n}%만 인식됐어요", extra: "{t}에 가사에 없는 부분이 있어요", lines: "어긋났을 수 있는 줄: {n}", two: "두 위키의 발음이 다른 줄: {n}" },
};

/* ---------- romaji -> Hangul (how it sounds, not what it means) ---------- */
const CHO = { "": 11, k: 15, g: 0, s: 9, sh: 9, z: 12, j: 12, t: 16, ch: 14, ts: 14, d: 3, n: 2, h: 18, f: 17, b: 7, v: 7, p: 17, m: 6, r: 5, l: 5 };
const JUNG = { a: 0, i: 20, u: 13, e: 5, o: 8, ya: 2, yu: 17, yo: 12, ye: 7, wa: 9, wi: 16, we: 15, wo: 8 };
const TENSE = { k: 1, g: 1, t: 4, d: 4, p: 8, b: 8, s: 10, sh: 10, z: 13, j: 13, ch: 13, ts: 13 }; // a っ with nothing before it: tte -> 떼
function hangulWord(word) {
  let tense = false;
  const s = word.toLowerCase().replace(/ā/g, "aa").replace(/ī/g, "ii").replace(/ū/g, "uu").replace(/ē/g, "ee").replace(/[ōô]/g, "ou");
  const out = []; // syllables: [cho, jung, jong]
  const close = (jong) => { const l = out[out.length - 1]; if (l && !l[2]) l[2] = jong; else out.push([11, 18, jong]); };
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i);
    let m;
    if (rest[0] === "'") { i++; continue; }                                                        // yuu'utsu: only a break
    if (/^dz/.test(rest)) { i++; continue; }                                                       // kidzuku -> kizuku
    if (/^(n'|n(?![aiueoy]))/.test(rest)) { close(4); i += rest[1] === "'" ? 2 : 1; continue; }      // ん
    if (/^(([kgsztdhfbpmrjc])\2|tch)/.test(rest)) { if (!out.length) tense = true; else if (!out.at(-1)[2]) close(19); i++; continue; } // っ (after ん it isn't written)
    if (!(m = rest.match(/^(sh|ch|ts|[kgsztdnhfbvpmrlj]?)(y?[aiueo]|w[aieo])/))) return null;      // not romaji
    let [all, c, v] = m, j = JUNG[v];
    if (j === undefined) return null;
    if (/^(sh|ch|j)$/.test(c) && c === "sh" && /^[auo]$/.test(v)) j = JUNG["y" + v];              // sha -> 샤
    if (v === "u" && /^(s|z|ts)$/.test(c)) j = 18;                                                 // su -> 스
    out.push([c === "f" && v === "u" ? 18 : (tense && TENSE[c]) || CHO[c], j, 0]);
    tense = false;
    i += all.length;
  }
  return out.map(([c, v, f]) => String.fromCharCode(0xac00 + (c * 21 + v) * 28 + f)).join("");
}
/* ---------- loanwords: shown as the word itself, not its Japanese sound (fikushon -> fiction / 픽션) ---------- */
// data/loanwords.json: { "フィクション": ["fiction", "픽션"] } ("" for one that should stay as it sounds). A word is only
// replaced where the original line has that katakana, so a Japanese word that happens to sound the same isn't.
let WORDS = {};
export const setWords = (w) => { WORDS = w || {}; };
const WORD = /[a-zāīūēōô]+(?:['’][a-zāīūēōô]+)*/gi;
const KANA = Object.fromEntries(("ア a イ i ウ u エ e オ o カ ka キ ki ク ku ケ ke コ ko サ sa シ shi ス su セ se ソ so タ ta チ chi ツ tsu テ te ト to " +
  "ナ na ニ ni ヌ nu ネ ne ノ no ハ ha ヒ hi フ fu ヘ he ホ ho マ ma ミ mi ム mu メ me モ mo ヤ ya ユ yu ヨ yo ラ ra リ ri ル ru レ re ロ ro ワ wa ヲ o ン n " +
  "ガ ga ギ gi グ gu ゲ ge ゴ go ザ za ジ ji ズ zu ゼ ze ゾ zo ダ da ヂ ji ヅ zu デ de ド do バ ba ビ bi ブ bu ベ be ボ bo パ pa ピ pi プ pu ペ pe ポ po ヴ bu ヱ e ヰ i")
  .split(" ").reduce((l, x, i, all) => (i % 2 ? [...l, [all[i - 1], x]] : l), []));
const SMALL = { ァ: "a", ィ: "i", ゥ: "u", ェ: "e", ォ: "o", ャ: "ya", ュ: "yu", ョ: "yo", ヮ: "wa" };
// romaji without what differs from page to page: long vowels, doubled letters, v / b, l / r...
const sound = (ro) => ro.toLowerCase().replace(/ā/g, "a").replace(/ī/g, "i").replace(/ū/g, "u").replace(/ē/g, "e").replace(/[ōô]/g, "o").replace(/['’]/g, "")
  .replace(/l/g, "r").replace(/v/g, "b").replace(/tch/g, "ch").replace(/dz/g, "z").replace(/jy/g, "j").replace(/([td])h(?=[iu])/g, "$1")
  .replace(/u+(?=i|e|o)/g, "w").replace(/wo/g, "o").replace(/m(?=[bp])/g, "n").replace(/ou/g, "o").replace(/ei/g, "e").replace(/(.)\1+/g, "$1");
function kanaSound(kana) {
  const out = [];
  for (const c of kana) {
    if (!SMALL[c]) { out.push(KANA[c] || ""); continue; } // (ー and ッ: nothing, sound() drops them in the romaji too)
    const v = SMALL[c], was = out.pop() || "", head = was.slice(0, -1);
    out.push(was === "u" ? "w" + v : was === "i" && v === "e" ? "ye" : !head ? was + v : /^(sh|ch|j)$/.test(head) ? head + v.replace("y", "") : head + v);
  }
  return sound(out.join(""));
}
// a word of the list, or several of them written as one (ネットゲーム)
function findWord(kana) {
  if (Object.hasOwn(WORDS, kana)) return WORDS[kana];
  for (let n = kana.length - 2; n >= 2; n--) {
    if (!Object.hasOwn(WORDS, kana.slice(0, n)) || SMALL[kana[n]] || kana[n] === "ー") continue;
    const rest = findWord(kana.slice(n)), first = WORDS[kana.slice(0, n)];
    if (rest) return [first[0] && rest[0] ? first[0] + " " + rest[0] : "", first[1] + " " + rest[1]];
  }
  return null;
}
// the katakana as the romaji splits it: [["ネット", 3], ["ゲーム", 4]] (3, 4: which words), or null if they don't fit
function splitKana(kana, sounds, at) {
  if (!kana) return [];
  for (let n = kana.length; n > 0 && at < sounds.length; n--) {
    if (SMALL[kana[n]] || kana[n] === "ー" || kana[n] === "ッ" || kanaSound(kana.slice(0, n)) !== sounds[at]) continue;
    const rest = splitKana(kana.slice(n), sounds, at + 1);
    if (rest) return [[kana.slice(0, n), at], ...rest];
  }
  return null;
}
// which words of the romaji are loanwords: Map of word number -> { to: the last word it covers, w: [English, Korean] }
function loanwords(ro, ja) {
  const found = new Map(), sounds = (ro.match(WORD) || []).map(sound);
  let from = 0;
  for (const [, before, kana] of ja.normalize("NFKC").matchAll(/(^|[^ァ-ヶ])([ァ-ヶ][ァ-ヶー]+)/g)) {
    const fit = (k) => { let p = null; for (let n = 0; n < sounds.length && !p; n++) p = splitKana(k, sounds, (from + n) % sounds.length); return p; };
    // (after a kanji the first one may be that word's ending: 叫ベ ベノム)
    const parts = fit(kana) || (/[一-龠々]/.test(before) && kana.length > 2 && !SMALL[kana[1]] && kana[1] !== "ー" ? fit(kana.slice(1)) : null);
    if (!parts) continue;
    from = parts.at(-1)[1] + 1;
    for (let i = 0; i < parts.length; i++) {
      for (let j = parts.length; j > i; j--) { // the longest that's in the list: ハッピー エンド before ハッピー
        const w = findWord(parts.slice(i, j).map((p) => p[0]).join(""));
        if (!w) continue;
        found.set(parts[i][1], { to: parts[j - 1][1], w });
        i = j - 1;
        break;
      }
    }
  }
  return found;
}
// particles written onto the word before them (kimi ga -> kimiga), where the original line has that particle.
// (data/lyrics.json keeps them apart: the loanwords are found word by word)
const PARTICLES = { ga: /[がガ]/, o: /[をヲ]/, wo: /[をヲ]/, ni: /[にニ]/, to: /[とト]/, no: /[のノ]/, wa: /[はハわワ]/,
  mo: /[もモ]/, de: /[でデ]/, na: /[なナ]/, ka: /[かカ]/, e: /[へヘ]/, ya: /[やヤ]/, shi: /[しシ]/,
  yo: /[よヨ]/, da: /[だダ]/, ne: /[ねネ]/, sa: /[さサ]/, ja: /じゃ|ジャ/, ze: /[ぜゼ]/, zo: /[ぞゾ]/ };
// the longer ones: some can also begin a phrase (だって, なんて, でも), so they have to follow a word directly in the original
for (const pair of ("kara から,made まで|迄,dake だけ,yori より,nara なら,nado など|等,nante なんて,nanka なんか,demo でも,shika しか,toka とか,yara やら," +
  "kedo けど,keredo けれど,keredomo けれども,noni のに,node ので,dakara だから,dakedo だけど,kurai くらい|位,gurai ぐらい|位,bakari ばかり,bakka ばっか," +
  "hodo ほど|程,koso こそ,sae さえ,sura すら,datte だって,zutsu ずつ,goto ごと|毎,nagara ながら,tachi たち|達,dewa では,niwa には,towa とは,nimo にも," +
  "desu です,deshita でした,deshou でしょう,desho でしょ,datta だった,dattara だったら,darou だろう,daro だろ,kana かな,kashira かしら,kamo かも,naa なあ|なぁ," +
  "nano なの,nanda なんだ,nandesu なんです,janai じゃない,jan じゃん,mitai みたい,rashii らしい,dayo だよ,dane だね,yone よね").split(",")) {
  const [w, kana] = pair.split(" ");
  const kata = kana.replace(/[ぁ-ん]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  PARTICLES[w] = new RegExp(`(?<=[\\p{L}\\p{N}ー])(?:${kana}|${kata})`, "u");
}
// ...and not after these: kore wa nanda (これはなんだ), utatte mitai (歌ってみたい), nor when the word is just repeated
const alone = (w, before) => w.length > 2 && (w === before || (/^nan/.test(w) && /^(wa|tte|datte)$/.test(before)) || (w === "mitai" && /[td]e$/.test(before)));
// the same sounds as a word of their own (kono yo: この世, na mo nai: 名もない): the kanji is there, and the words around it fit
const NOUNS = { yo: /[世夜]/, na: /名/, shi: /[死詩]/, ne: /音/, sa: /差/, e: /絵/ };
const isNoun = (w, ja, before, after) => !!NOUNS[w]?.test(ja) && (/^([ks]ono|ano|no|wa|ga|w?o|ni)$/.test(before) || /^(mo|no|wa|ga|w?o|ni|dake)$/.test(after));
// a ' inside a word belongs to it (don't, kon'ya), one around it is a quote
const key = (w) => w.toLowerCase().replace(/’/g, "'");
// the romaji with its loanwords replaced, and every other word put through `other`
function say(ro, ja, lang, other) {
  // words that are Latin letters in the original too (English in the song) stay as they are
  const latin = new Set((ja.normalize("NFKC").match(/[a-z]+(?:['’][a-z]+)*/gi) || []).map(key));
  const found = loanwords(ro, ja), words = ro.match(WORD) || [];
  let out = "", at = 0, n = -1, skip = -1, english = false; // english: the word before is (in English it keeps its space)
  for (const m of ro.matchAll(WORD)) {
    const gap = ro.slice(at, m.index);
    at = m.index + m[0].length;
    if (++n <= skip) continue; // part of the loanword before it
    const f = found.get(n), w = f?.w[lang];
    if (w) skip = f.to;
    const up = w && !lang && m[0][0] !== m[0][0].toLowerCase(), same = latin.has(key(m[0]));
    const stick = n && gap === " " && !w && !same && Object.hasOwn(PARTICLES, m[0]) && PARTICLES[m[0]].test(ja) && !alone(m[0], words[n - 1]) && !isNoun(m[0], ja, words[n - 1], words[n + 1]) && (lang || !english);
    out += stick ? (!lang && m[0] === "o" && /n$/i.test(out) ? "'" : "") : gap; // (hon o -> hon'o: "hono" would be another word)
    out += w ? (up ? w[0].toUpperCase() + w.slice(1) : w) : same ? m[0] : other(m[0]);
    english = !!w || same;
  }
  return out + ro.slice(at);
}
export const toEnglish = (ro, ja = "") => say(ro, ja, 0, (w) => w);
export const toHangul = (ro, ja = "") => say(ro, ja, 1, (w) => hangulWord(key(w)) ?? w);

/* ---------- loading and saving ---------- */
let D; // what app.js gives: { $, esc, lang, pos, cur }
let all = null; // Promise of the whole file
let stale = false; // the file is to be read again, even if the same song is shown next
export const lyricsReload = () => { all = null; stale = true; };
// the debug button: read data/lyrics.json now and show `song` from it. "" when it worked; a file with a
// mistake in it (or no answer) leaves the lyrics as they are, and says where the mistake is
export async function lyricsReread(song) {
  let file, text = "";
  try {
    const r = await fetch("data/lyrics.json", { cache: "no-store" });
    if (!r.ok) return "?";
    text = await r.text();
    file = JSON.parse(text);
  } catch (e) {
    if (!(e instanceof SyntaxError)) return "?";
    const at = /position (\d+)/.exec(e.message)?.[1]; // (none: the file stops too early)
    return String(text.slice(0, at ?? text.length).split("\n").length);
  }
  const words = await getFile("loanwords");
  setWords(words);
  all = Promise.resolve(file);
  stale = true;
  await lyricsSong(song);
  return "";
}
const getFile = (name) => fetch(`data/${name}.json`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const getAll = () => (all ||= Promise.all([getFile("lyrics"), getFile("loanwords")]).then(([file, words]) => { setWords(words); return file; }));

/* ---------- the three lines in Radio ---------- */
let songId = null, data = null, shown = [], at = -2; // shown: [{ t, e, el, fills }] in order
const LEAD = 0.2; // the lines move up this long before a line is sung, so it's in place in time
const spans = (parts, text, colour) => parts.map((p, n) =>
  `<span${colour ? ` style="background-image:${gradient(p.who)}"` : ""}>${D.esc(text(p) + (n < parts.length - 1 ? " " : ""))}</span>`).join("");
// one row of text: the not yet sung letters, and over them the coloured ones, uncovered as it's sung
const row = (cls, parts, text) => `<div class="lyr-row ${cls}"><span class="lyr-in"><span>${spans(parts, text)}</span><span class="lyr-fill" aria-hidden="true">${spans(parts, text, true)}</span></span></div>`;
export async function lyricsSong(song) {
  if (song && song.id === songId && !stale) return; // already up
  stale = false;
  songId = song?.id ?? null;
  const d = song && (await getAll())[song.id];
  if (songId !== (song?.id ?? null)) return; // the song changed meanwhile
  data = d || null;
  build();
}
// debug: the lines marked "check": true, in the order they're sung: { n: which line of the song, t }
const marked = () => (data?.lines || []).map((l, i) => ({ n: i + 1, t: l.t, check: l.check })).filter((l) => l.check && l.t != null).sort((a, b) => a.t - b.t);
// the next one after `pos` (after the last, the first again), with `from`: a second before it's sung
export function nextCheck(pos, first) {
  if (D.cur()?.song.id !== songId) return null; // another song is on its way
  const list = marked().map((l) => ({ ...l, from: Math.max(first, l.t - 1) }));
  return list.find((l) => l.from > pos + 0.01) || list[0] || null;
}
function build() {
  const box = D.$("radioLyrics"), lang = D.lang();
  const lines = (data?.lines || []).filter((l) => l.t != null).sort((a, b) => a.t - b.t);
  // JP: the original. EN / KO: how it's pronounced, in that language's letters, over the original
  const sung = (p) => (lang === "KO" ? toHangul(p.ro, p.ja) : toEnglish(p.ro, p.ja)) || p.ja;
  const two = lang !== "JP" && lines.some((l) => l.parts.some((p) => p.ro));
  box.classList.toggle("two", two);
  D.$("lyrTrack").innerHTML = lines.map((l) =>
    `<div class="lyr-line${l.check ? " check" : ""}">${two ? row("lyr-main", l.parts, sung) + row("lyr-sub", l.parts, (p) => p.ja) : row("lyr-main", l.parts, (p) => p.ja)}</div>`).join("");
  shown = lines.map((l, i) => {
    const el = D.$("lyrTrack").children[i], next = lines[i + 1]?.t ?? Infinity;
    const len = l.parts.reduce((n, p) => n + p.ja.length, 0);
    const e = l.e > l.t + 0.25 ? l.e : Math.min(next, l.t + Math.max(1.2, len * 0.28)); // no end given: a guess
    return { t: l.t, e, el, fills: [...el.querySelectorAll(".lyr-fill")] };
  });
  at = -2;
  showState();
  D.$("debugCheck").hidden = !marked().length;
  if (box.hidden !== !lines.length) box.hidden = !lines.length; // (the widget makes room when this changes)
  fitText();
  lyricsTick();
}
// a line too long for the strip gets smaller letters, never two rows
function fitText() {
  const w = D.$("lyrTrack").clientWidth;
  if (!w) return;
  const rows = [...D.$("lyrTrack").querySelectorAll(".lyr-row")];
  rows.forEach((r) => (r.style.fontSize = ""));
  const need = rows.map((r) => r.firstElementChild.offsetWidth);
  rows.forEach((r, i) => { if (need[i] > w) r.style.fontSize = Math.max(0.4, w / need[i] * 0.99).toFixed(3) + "em"; });
}
export function lyricsTick() {
  if (!shown.length || !D.cur() || D.cur().song.id !== songId) return;
  const pos = D.pos();
  let i = shown.length - 1;
  while (i >= 0 && shown[i].t - LEAD > pos) i--;
  if (i !== at) {
    at = i;
    D.$("lyrTrack").style.transform = `translateY(calc(var(--lh) * ${1 - i}))`;
    shown.forEach((l, n) => {
      l.el.classList.toggle("now", n === i);
      l.el.classList.toggle("near", Math.abs(n - i) === 1);
      if (n !== i) l.fills.forEach((f) => (f.style.clipPath = n < i ? "none" : "inset(0 100% 0 0)"));
    });
  }
  const l = shown[i];
  if (!l) return;
  const p = Math.max(0, Math.min(1, (pos - l.t) / (l.e - l.t)));
  l.fills.forEach((f) => (f.style.clipPath = p >= 1 ? "none" : `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`));
}
export const lyricsLang = () => build();

/* ---------- missing or doubtful lyrics: said under the progress bar ---------- */
// "" (fine), or what's wrong: "none", "untimed", "check" (the same as state() in scripts/time-lyrics.py)
const doubtful = (d) => d.lines.map((l, i) => (l.check || l.t == null ? i + 1 : 0)).filter(Boolean);
const twoWays = (d) => d.lines.map((l, i) => (l.parts.some((p) => p.alt != null) ? i + 1 : 0)).filter(Boolean); // the wikis differ and it isn't clear who's right
const kindOf = (d) => !d?.lines?.length ? "none" : d.lines.every((l) => l.t == null) && !d.notes?.length ? "untimed"
  : d.flag || !d.ok && (d.notes?.length || doubtful(d).length || twoWays(d).length) ? "check" : "";
// for the Stats: how many of these songs have lyrics that are ready / need a look
export async function lyricsCount(ids) {
  all = null; // (the scripts may have added some since)
  const file = await getAll(), n = { ready: 0, check: 0, total: ids.length };
  for (const id of ids) { const k = kindOf(file[id]); if (!k) n.ready++; else if (k === "check") n.check++; }
  return n;
}
const tr = (k, v = {}) => (STR[D.lang()] || STR.EN)[k].replace(/\{(\w)\}/g, (_, x) => v[x]);
function showState() {
  const b = D.$("lyrState"), tag = D.$("debugTag"), lines = data?.lines || [];
  const off = lines.length ? doubtful(data) : [];
  const why = (data?.notes || []).filter((n) => STR.EN[n.k]).map((n) => {
    const s = Math.max(0, Math.round((n.t || 0) - (n.from || 0)));
    return tr(n.k, { n: n.n, t: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` });
  });
  if (off.length) why.push(tr("lines", { n: off.join(", ") }));
  const two = lines.length ? twoWays(data) : [];
  if (two.length) why.push(tr("two", { n: two.join(", ") }));
  const kind = songId == null ? "" : kindOf(data);
  b.textContent = kind && kind !== "check" ? tr(kind) : ""; // ("check" is only said in debug, by the tag)
  // debug: your tag on the song, and what the scripts found odd about it
  tag.innerHTML = TAGS.map((k) => `<option value="${k}">${tr(k)}</option>`).join("");
  tag.value = tag.className = tagOf(data);
  tag.hidden = !data;
  tag.title = tag.value === "verified" ? "" : why.join("\n");
}
// debug: tag the song that's up "check", "verified" or "flagged" (kept in data/lyrics.json). Verified also takes
// the "check" marks off its lines, for good. False: it couldn't be saved
const TAGS = ["check", "verified", "flagged"];
const tagOf = (d) => (d?.flag ? "flagged" : d?.ok ? "verified" : "check");
export async function lyricsTag(tag) {
  const id = songId, d = data;
  const ok = !!d && await fetch(`__lyrics/${id}/tag`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tag }) })
    .then((r) => r.status === 204).catch(() => false);
  if (ok) {
    delete d.ok; delete d.flag;
    if (tag === "flagged") d.flag = true;
    if (tag === "verified") { d.ok = true; d.lines.forEach((l) => { delete l.check; l.parts.forEach((p) => delete p.alt); }); }
  }
  if (id === songId) { if (ok && data === d) build(); else showState(); }
  return ok;
}
// the first flagged one of these songs (ids) after `id`, going round; null if there's no other
export async function nextFlagged(ids, id) {
  const file = await getAll(), i = ids.indexOf(id);
  return [...ids.slice(i + 1), ...ids.slice(0, Math.max(0, i))].find((x) => file[x]?.flag) ?? null;
}

export function initLyrics(deps) {
  D = deps;
  new ResizeObserver(fitText).observe(D.$("radioLyrics"));
}
