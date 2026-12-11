// Turns a song's kana reading (e.g. さいかい) into romaji ("saikai") or Hangul ("사이카이").
// Used by scrape.mjs only when no official/fan translation exists for a title.

const toHiragana = (s) => s.normalize("NFKC").replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/* ---------------- romaji (Hepburn) ---------------- */
const ROMA = {
  あ: "a", い: "i", う: "u", え: "e", お: "o", か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so", た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no", は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo", や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro", わ: "wa", ゐ: "i", ゑ: "e", を: "o", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go", ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do", ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po", ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o", ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
};
const SMALL_Y = { ゃ: "a", ゅ: "u", ょ: "o" };
const SMALL_V = { ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o" };

export function kanaToRomaji(text) {
  const h = toHiragana(text);
  let out = "";
  for (let i = 0; i < h.length; i++) {
    const c = h[i], next = h[i + 1];
    if (c === "っ") { const n = ROMA[next]; if (n) out += n[0] === "c" ? "t" : n[0]; continue; }
    if (c === "ー") { const v = out.match(/[aeiou](?=[^aeiou]*$)/)?.[0]; if (v) out += v; continue; }
    let base = ROMA[c];
    if (base == null) { out += c; continue; }
    if (SMALL_Y[next]) {
      const v = SMALL_Y[next];
      base = /(sh|ch|j)i$/.test(base) ? base.slice(0, -1) + v : base.slice(0, -1) + "y" + v;
      i++;
    } else if (SMALL_V[next] && !SMALL_V[c]) {
      const v = SMALL_V[next];
      const cons = c === "う" ? "w" : c === "ゔ" ? "v" : base.replace(/(ts|sh|ch)?[aeiou]$/, (m, d) => d || "");
      base = cons + v;
      i++;
    }
    out += base;
  }
  return out;
}

// "saikai" -> "Saikai"
export const romajiTitle = (kana) => {
  // simple Hepburn as titles are usually written: no doubled long vowels (ゆうき stays "yuuki" -> "yuki")
  const r = kanaToRomaji(kana.replace(/[・･]/g, " ")).replace(/([aeiou])\1+/g, "$1").replace(/\s+/g, " ").trim();
  return r.charAt(0).toUpperCase() + r.slice(1);
};

/* ---------------- Hangul ---------------- */
// initial consonant indices: ㄱ0 ㄲ1 ㄴ2 ㄷ3 ㄸ4 ㄹ5 ㅁ6 ㅂ7 ㅃ8 ㅅ9 ㅆ10 ㅇ11 ㅈ12 ㅉ13 ㅊ14 ㅋ15 ㅌ16 ㅍ17 ㅎ18
// vowel indices: ㅏ0 ㅔ5 ㅗ8 ㅘ9 ㅜ13 ㅝ14 ㅞ15 ㅟ16 ㅠ17 ㅡ18 ㅣ20 ㅑ2 ㅛ12 ㅖ7 ㅕ6
const V = { a: 0, i: 20, u: 13, e: 5, o: 8, ya: 2, yu: 17, yo: 12, eu: 18, wa: 9, wi: 16, we: 15, wo: 14, ye: 7 };
const ROW = { // kana -> [initial, vowel]
  あ: [11, "a"], い: [11, "i"], う: [11, "u"], え: [11, "e"], お: [11, "o"],
  か: [15, "a"], き: [15, "i"], く: [15, "u"], け: [15, "e"], こ: [15, "o"],
  が: [0, "a"], ぎ: [0, "i"], ぐ: [0, "u"], げ: [0, "e"], ご: [0, "o"],
  さ: [9, "a"], し: [9, "i"], す: [9, "eu"], せ: [9, "e"], そ: [9, "o"],
  ざ: [12, "a"], じ: [12, "i"], ず: [12, "eu"], ぜ: [12, "e"], ぞ: [12, "o"],
  た: [16, "a"], ち: [14, "i"], つ: [14, "eu"], て: [16, "e"], と: [16, "o"],
  だ: [3, "a"], ぢ: [12, "i"], づ: [12, "eu"], で: [3, "e"], ど: [3, "o"],
  な: [2, "a"], に: [2, "i"], ぬ: [2, "u"], ね: [2, "e"], の: [2, "o"],
  は: [18, "a"], ひ: [18, "i"], ふ: [18, "u"], へ: [18, "e"], ほ: [18, "o"],
  ば: [7, "a"], び: [7, "i"], ぶ: [7, "u"], べ: [7, "e"], ぼ: [7, "o"],
  ぱ: [17, "a"], ぴ: [17, "i"], ぷ: [17, "u"], ぺ: [17, "e"], ぽ: [17, "o"],
  ま: [6, "a"], み: [6, "i"], む: [6, "u"], め: [6, "e"], も: [6, "o"],
  や: [11, "ya"], ゆ: [11, "yu"], よ: [11, "yo"],
  ら: [5, "a"], り: [5, "i"], る: [5, "u"], れ: [5, "e"], ろ: [5, "o"],
  わ: [11, "wa"], を: [11, "o"], ゐ: [11, "i"], ゑ: [11, "e"], ゔ: [7, "u"],
  ぁ: [11, "a"], ぃ: [11, "i"], ぅ: [11, "u"], ぇ: [11, "e"], ぉ: [11, "o"],
  ゃ: [11, "ya"], ゅ: [11, "yu"], ょ: [11, "yo"],
};
const syl = (l, v, t = 0) => String.fromCharCode(0xac00 + (l * 21 + V[v]) * 28 + t);

export function kanaToHangul(text) {
  const h = toHiragana(text);
  const out = []; // array of [l, v, t] or plain strings
  for (let i = 0; i < h.length; i++) {
    const c = h[i], next = h[i + 1];
    const prev = out[out.length - 1];
    if (c === "っ") { if (Array.isArray(prev)) prev[2] = 19; continue; } // ㅅ batchim
    if (c === "ん") { if (Array.isArray(prev)) prev[2] = 4; else out.push([11, "eu", 0]); continue; } // ㄴ batchim
    if (c === "ー") continue; // long vowels aren't written in Korean
    const row = ROW[c];
    if (!row) { out.push(c); continue; }
    let [l, v] = row;
    if (SMALL_Y[next] && v === "i") { // きゃ 캬, しゃ 샤, ちゃ 차, じゃ 자
      const y = { ゃ: "ya", ゅ: "yu", ょ: "yo" }[next];
      v = l === 14 || l === 12 ? y.slice(1) : y;
      i++;
    } else if (SMALL_V[next] && !SMALL_V[c]) { // ふぁ 파, てぃ 티, うぃ 위, ゔぁ 바
      const sv = SMALL_V[next];
      if (c === "う") v = { a: "wa", i: "wi", e: "we", o: "wo", u: "u" }[sv];
      else if (c === "ふ") { l = 17; v = sv; }
      else if (c === "し" && sv === "e") v = "ye";
      else v = sv;
      i++;
    }
    out.push([l, v, 0]);
  }
  return out.map((x) => (Array.isArray(x) ? syl(...x) : x)).join("");
}
