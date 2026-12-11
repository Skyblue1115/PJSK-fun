// Builds data/songs.json from the same data sources sekai.best's /music/{id} pages load at runtime.
// Run with: node scripts/scrape.mjs   (Node 18+)
import { writeFile, mkdir, stat } from "node:fs/promises";
import { romajiTitle, kanaToHangul } from "./translit.mjs";
import { readFileSync } from "node:fs";

const KO_TITLES = JSON.parse(readFileSync(new URL("./ko-titles.json", import.meta.url), "utf8"));
// hand-checked English titles for songs the EN server doesn't have yet (beats sekai.best and romaji)
const EN_TITLES = JSON.parse(readFileSync(new URL("./en-titles.json", import.meta.url), "utf8"));

// kana/kanji, but not the "・" middle dot that English titles also use
const JAPANESE = /[\u3040-\u30fa\u30fc-\u30ff\u3400-\u9fff]/;
const fillTitle = (title, m, translit) => {
  // the KR server lists some unreleased songs with just their id as the title
  const usable = title && !JAPANESE.test(title) && !(title === String(m.id) && m.title !== title);
  if (usable) return title;
  return JAPANESE.test(m.title) && m.pronunciation ? translit(m.pronunciation) : m.title;
};

const SRC = {
  musics: "https://sekai-world.github.io/sekai-master-db-diff/musics.json",
  vocals: "https://sekai-world.github.io/sekai-master-db-diff/musicVocals.json",
  tags: "https://sekai-world.github.io/sekai-master-db-diff/musicTags.json",
  difficulties: "https://sekai-world.github.io/sekai-master-db-diff/musicDifficulties.json",
  enMusics: "https://sekai-world.github.io/sekai-master-db-en-diff/musics.json",
  krMusics: "https://sekai-world.github.io/sekai-master-db-kr-diff/musics.json", // official Korean titles in infos[0].title
  enTitles: "https://i18n-json.sekai.best/en/music_titles.json",
  metas: "https://storage.sekai.best/sekai-best-assets/music_metas.json",
};

// Unit tags in musicTags.json -> group key used by the site
const UNIT_TAGS = ["light_music_club", "idol", "street", "theme_park", "school_refusal", "other"];

// Preferred audio version: virtual singer first (vs_0xxx_01), then the original, then SEKAI ver.
// unit songs use the unit's own (SEKAI) version; VIRTUAL SINGER-only songs fall back to the VS version
const VOCAL_PRIORITY = ["sekai", "virtual_singer", "original_song", "another_vocal", "instrumental"];

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const [musics, vocals, tags, difficulties, enMusics, krMusics, enTitles, metas] = await Promise.all(Object.values(SRC).map(get));
const now = Date.now();

const enById = new Map(enMusics.map((m) => [m.id, m.title]));
const koById = new Map(krMusics.filter((m) => m.infos?.[0]?.title).map((m) => [m.id, m.infos[0].title]));
const masterById = new Map(difficulties.filter((d) => d.musicDifficulty === "master").map((d) => [d.musicId, d.playLevel]));
const timeById = new Map();
for (const m of metas) timeById.set(m.music_id, Math.max(timeById.get(m.music_id) ?? 0, m.music_time));

const songs = [];
for (const m of musics) {
  if (m.publishedAt > now) continue; // not released yet

  const vs = vocals
    .filter((v) => v.musicId === m.id && VOCAL_PRIORITY.includes(v.musicVocalType))
    .sort((a, b) => VOCAL_PRIORITY.indexOf(a.musicVocalType) - VOCAL_PRIORITY.indexOf(b.musicVocalType) || a.seq - b.seq);
  if (!vs.length) continue;

  const musicTags = tags.filter((t) => t.musicId === m.id).map((t) => t.musicTag);
  const units = UNIT_TAGS.filter((u) => musicTags.includes(u));
  const groups = units.length ? units : ["vocaloid"];

  const duration = timeById.get(m.id);
  if (!duration) continue; // no length info -> can't cut safely

  songs.push({
    id: m.id,
    title: m.title, // Japanese
    // no English/Korean title yet (newer songs): fall back to the reading in romaji / Hangul,
    // or keep the original when it's already written in Latin letters
    titleEn: enById.get(m.id) ?? EN_TITLES[m.id] ?? fillTitle(enTitles[m.id], m, romajiTitle),
    // Korean: titles in Latin letters stay as they are (like namu.wiki); otherwise ko-titles.json
    // (checked against namu.wiki), then the KR server's title, then the reading in Hangul
    titleKo: !JAPANESE.test(m.title) ? m.title : KO_TITLES[m.id] ?? fillTitle(koById.get(m.id), m, kanaToHangul),
    pronunciation: m.pronunciation,
    groups,
    composer: m.composer,
    master: masterById.get(m.id) ?? null, // MASTER difficulty level
    publishedAt: m.publishedAt, // when the song was added to the JP game (ms)
    releasedAt: m.releasedAt,   // when the song itself first came out (ms, midnight JST)
    audio: vs[0].assetbundleName, // e.g. vs_0300_01 or 0001_01
    jacket: m.assetbundleName, // e.g. jacket_s_001
    fillerSec: Math.round(m.fillerSec * 1000) / 1000,
    duration: Math.round((duration + m.fillerSec) * 1000) / 1000, // full mp3 length incl. leading silence
  });
}

songs.sort((a, b) => a.id - b.id);
await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(new URL("../data/songs.json", import.meta.url), JSON.stringify(songs, null, 1) + "\n");
console.log(`Wrote ${songs.length} songs`);

// List the songs whose audio is in assets/audio/, so the game only picks songs it can play.
const hasFile = async (f) => { try { return (await stat(new URL(f, new URL("../", import.meta.url)))).size > 0; } catch { return false; } };
const available = [];
for (const s of songs) if (await hasFile(`assets/audio/${s.audio}.mp3`)) available.push(s.id);
await writeFile(new URL("../data/available.json", import.meta.url), JSON.stringify(available) + "\n");
console.log(`${available.length}/${songs.length} songs have audio in assets/audio/`);
