// Clip lengths per try. Double mode plays two songs at once with longer clips.
const STEPS_NORMAL = [0.5, 1, 2, 4, 7, 13];
const STEPS_DOUBLE = [1, 2, 4, 8, 14, 26]; // exactly double the normal lengths
const steps = () => (state.mode === "double" ? STEPS_DOUBLE : STEPS_NORMAL);
const maxT = () => steps().at(-1);
const trackCount = () => (state.mode === "double" ? 2 : 1);
const END_MARGIN = 3; // never start a clip so late that it runs into the last few seconds
// Local files: assets/audio/{audio}.mp3 and assets/jacket/{jacket}.webp
// Survival mode: HP change by the try you got it on (0.5s, 1s, 2s, 4s, 7s, 13s), and for a miss.
const HP_START = 1000;
const HP_DELTA = [80, 40, 0, -80, -80, -160];
const HP_MISS = -240;

const audioUrl = (s) => `assets/audio/${s.audio}.mp3`;
const jacketUrl = (s) => `assets/jacket/${s.jacket}.webp`;

import { initLyrics, lyricsSong, lyricsTick, lyricsLang, lyricsCount, lyricsReload, lyricsReread, lyricsTag, nextCheck, nextFlagged } from "./lyrics.js";
const ICON = (f) => "assets/icons/" + encodeURIComponent(f);
const GROUPS = {
  vocaloid:         { name: "VIRTUAL SINGER",        short: "VS",  color: "#33ccbb", icon: ICON("virtual singer.webp") },
  light_music_club: { name: "Leo/need",              short: "L/n", color: "#4455dd", icon: ICON("leo need.webp") },
  idol:             { name: "MORE MORE JUMP!",       short: "MMJ", color: "#88dd44", icon: ICON("more more jump.webp") },
  street:           { name: "Vivid BAD SQUAD",       short: "VBS", color: "#ee1166", icon: ICON("vivid bad squad.webp") },
  theme_park:       { name: "Wonderlands×Showtime",  short: "WxS", color: "#ff9900", icon: ICON("wonderland showtime.webp") },
  school_refusal:   { name: "25-ji, Nightcord de.",  short: "N25", color: "#884499", icon: ICON("night code 25h.webp") },
  other:            { name: "Other",                 short: "etc", color: "#99a0b8" }, // no icon: drawn as a text circle
};

// UI text. Song titles: JP shows Japanese titles, EN English, KO the official KR-server title (English if the song isn't on KR yet).
const LANGS = ["EN", "JP", "KO"];
const STR = {
  EN: {
    langTitle: "Language", menu: "Menu", newGame: "New Game", stats: "Stats", next: "Next song", close: "Close",
    timebar: "Click the unlocked part to play from that point",
    search: "Search for a song…", songName: "Song name", skip: "Skip", giveUp: "(give up)",
    loadingSongs: "Loading songs…", loadingSong: "Loading song…",
    loadFail: "Couldn't load the audio. Try a new game.", listFail: "Couldn't load the song list.",
    noAudio: "No songs downloaded yet. Close this page and run start.bat again to download them.",
    tap: "Tap to play ({s}s)", over: "Game over. Press New Game to play again.",
    yourGuess: "Your guess…", skipped: "Skipped", noSongs: "No songs found",
    won: "GOT IT IN {n}/{max}!", lost: "OUT OF GUESSES",
    played: "Played", winPct: "Win %", streak: "Streak", best: "Best",
    debugOn: "Debug: on", debugOff: "Debug: off", debugTime: "Time in the audio file, front pause included (the t and e in lyrics.json)", debugId: "Song ID, as in lyrics.json", debugCheck: "Next check", debugLine: "Line {n}", debugFlag: "Next flagged", debugUnsaved: "Not saved: restart the server", debugReload: "Reload lyrics", debugDone: "Reloaded", debugBad: "Mistake in lyrics.json, line {n}", debugFail: "Couldn't read it",
    resetStats: "Reset stats", confirmReset: "Reset all stats?",
    sortName: "Name", sortId: "Song ID", sortMaster: "MASTER level", sortDate: "Added to game", sortOrig: "Original release",
    dateGame: "Added to game", dateOrig: "Released",
    asc: "Ascending", desc: "Descending", viewList: "List view", viewGrid: "Jacket view",
    modeEndless: "Endless", modeSurvival: "Survival", songN: "Song {n}", gameMode: "Game mode",
    modeEndlessDesc: "Guess song after song, with no limit.",
    modeSurvivalDesc: "Start with 1000 LIFE. Fast guesses heal, slow ones and misses hurt. Last as long as you can!",
    confirmSwitch: "Switching modes will end your Survival run. Continue?",
    serverGone: "The game server has stopped. Run start.bat again, then reload this page.",
    multiUnit: "Multi-unit songs",
    modeFuse: "Fuse", modeFuseDesc: "Pick the song that's playing from 4 choices.", fuseGraph: "Time left",
    fuseNoPick: "✗ No pick made in sudden death",
    fuseTimeUp: "Time's up! It was",
    modeFuseHard: "Fuse (Hard)", modeFuseHardDesc: "Harder, faster.", volume: "Volume",
    lyrics: "Lyrics", lyrReady: "Ready", lyrDone: "Done", lyrCheck: "To check",
    modeRadio: "Radio", modeRadioDesc: "Not a game: full songs play back to back so you can learn them.",
    fuseScore: "{n} correct", fuseWas: "It was", fuseOver: "GAME OVER — {n} correct", fuseNone: "No songs guessed.",
    radioPick: "Pick a song", radioNext: "Next song", radioShut: "Fold away", radioOpen: "Open", radioUpNext: "Up next: {s}",
    radioRepeat: "Repeat this song", favUnit: "Favorites", favPick: "Choose favorite songs", favToggle: "Favorite", favOnly: "Favorites only",
    favNone: "No songs favorited.", favNoneHint: "Favorite a song in the bottom left button", favAdded: "This song is now favorited!",
    radioWaiting: "Can't reach the game server. Retrying…", radioSongs: "Songs played", radioBest: "Most in a row", radioTime: "Listening time",
    modeDouble: "Double", modeDoubleDesc: "Two songs play at once. Guess both!",
    unitTitle: "Unit", unitAll: "All",
    foundN: "{k}/{n} found", wonDouble: "GOT BOTH IN {n}/{max}!", lostDouble: "GOT {k}/{n}",
    runOver: "RUN OVER — {n} songs",
    runs: "Runs", bestRun: "Best run", avgRun: "Average run",
    confirmNewRun: "Give up this run and start over?",
  },
  JP: {
    langTitle: "言語", menu: "メニュー", newGame: "新しいゲーム", stats: "統計", next: "次の曲", close: "閉じる",
    timebar: "解放された部分をクリックすると、その位置から再生します",
    search: "曲を検索…", songName: "曲名", skip: "スキップ", giveUp: "(諦める)",
    loadingSongs: "曲を読み込み中…", loadingSong: "読み込み中…",
    loadFail: "音声を読み込めませんでした。新しいゲームを試してください。", listFail: "曲リストを読み込めませんでした。",
    noAudio: "曲がまだダウンロードされていません。このページを閉じて start.bat をもう一度実行するとダウンロードされます。",
    tap: "タップして再生 ({s}秒)", over: "ゲーム終了 — 新しいゲームを押してください",
    yourGuess: "回答を入力…", skipped: "スキップ", noSongs: "曲が見つかりません",
    won: "{n}/{max}回目で正解！", lost: "残念…不正解",
    played: "プレイ数", winPct: "正解率", streak: "連続正解", best: "最高記録",
    debugOn: "デバッグ: オン", debugOff: "デバッグ: オフ", debugTime: "音声ファイル内の時間（冒頭の無音を含む。lyrics.json の t と e）", debugId: "曲ID（lyrics.json と同じ）", debugCheck: "次の要確認", debugLine: "{n} 行目", debugFlag: "次のフラグ", debugUnsaved: "保存できません。サーバーを再起動してください", debugReload: "再読み込み", debugDone: "完了", debugBad: "lyrics.json の {n} 行目に誤りがあります", debugFail: "読み込めませんでした",
    resetStats: "統計をリセット", confirmReset: "統計をすべてリセットしますか？",
    sortName: "曲名", sortId: "曲ID", sortMaster: "MASTERレベル", sortDate: "ゲーム配信日", sortOrig: "原曲公開日",
    dateGame: "ゲーム配信", dateOrig: "原曲公開",
    asc: "昇順", desc: "降順", viewList: "リスト表示", viewGrid: "ジャケット表示",
    modeEndless: "エンドレス", modeSurvival: "サバイバル", songN: "{n}曲目", gameMode: "ゲームモード",
    modeEndlessDesc: "制限なしで曲を当て続けよう。",
    modeSurvivalDesc: "LIFE 1000でスタート。早く当てると回復、遅い正解やミスでダメージ。どこまで続くか挑戦！",
    confirmSwitch: "モードを変えると現在のサバイバルは終了します。続けますか？",
    serverGone: "ゲームサーバーが停止しました。start.bat を再実行してからページを再読み込みしてください。",
    multiUnit: "複数ユニットの曲",
    modeFuse: "電光石火", modeFuseDesc: "流れている曲を4つから選ぼう。", fuseGraph: "残り時間",
    fuseNoPick: "✗ サドンデスで未選択",
    fuseTimeUp: "時間切れ！正解:",
    modeFuseHard: "電光石火（ハード）", modeFuseHardDesc: "難しく、速く。", volume: "音量",
    lyrics: "歌詞", lyrReady: "準備完了", lyrDone: "達成率", lyrCheck: "要確認",
    modeRadio: "ラジオ", modeRadioDesc: "ゲームではありません。曲をまるごと続けて流すので、聴いて覚えよう。",
    fuseScore: "{n}曲正解", fuseWas: "正解:", fuseOver: "ゲームオーバー — {n}曲正解", fuseNone: "回答した曲はありません。",
    radioPick: "曲を選ぶ", radioNext: "次の曲", radioShut: "しまう", radioOpen: "開く", radioUpNext: "次の曲: {s}",
    radioRepeat: "この曲をリピート", favUnit: "お気に入り", favPick: "お気に入りの曲を選ぶ", favToggle: "お気に入り", favOnly: "お気に入りだけ",
    favNone: "お気に入りの曲がありません。", favNoneHint: "左下のボタンで曲をお気に入りに追加しよう", favAdded: "お気に入りに追加しました！",
    radioWaiting: "ゲームサーバーに接続できません。再試行中…", radioSongs: "聴いた曲", radioBest: "連続最高", radioTime: "再生時間",
    modeDouble: "ダブル", modeDoubleDesc: "2曲が同時に流れます。両方当てよう！",
    unitTitle: "ユニット", unitAll: "全て",
    foundN: "{k}/{n}曲正解", wonDouble: "{n}/{max}回目で両方正解！", lostDouble: "{k}/{n}曲正解",
    runOver: "ゲームオーバー — {n}曲プレイ",
    runs: "挑戦回数", bestRun: "最高記録", avgRun: "平均",
    confirmNewRun: "このランを諦めて新しく始めますか？",
  },
  KO: {
    langTitle: "언어", menu: "메뉴", newGame: "새 게임", stats: "통계", next: "다음 곡", close: "닫기",
    timebar: "열린 구간을 클릭하면 그 지점부터 들을 수 있어요",
    search: "곡 검색…", songName: "곡 이름", skip: "스킵", giveUp: "(포기)",
    loadingSongs: "곡 목록 불러오는 중…", loadingSong: "곡 불러오는 중…",
    loadFail: "오디오를 불러오지 못했어요. 새 게임을 눌러 주세요.", listFail: "곡 목록을 불러오지 못했어요.",
    noAudio: "아직 곡이 다운로드되지 않았어요. 이 페이지를 닫고 start.bat을 다시 실행하면 다운로드돼요.",
    tap: "탭해서 듣기 ({s}초)", over: "게임 종료 — 새 게임을 누르세요",
    yourGuess: "정답 입력…", skipped: "스킵함", noSongs: "곡을 찾을 수 없어요",
    won: "{n}/{max}번 만에 정답!", lost: "실패",
    played: "플레이", winPct: "승률", streak: "연속 정답", best: "최고 기록",
    debugOn: "디버그: 켜짐", debugOff: "디버그: 꺼짐", debugTime: "오디오 파일 기준 시간 (앞 무음 포함, lyrics.json의 t와 e)", debugId: "곡 ID (lyrics.json과 같음)", debugCheck: "다음 확인", debugLine: "{n}번째 줄", debugFlag: "다음 플래그", debugUnsaved: "저장 실패: 서버를 다시 시작하세요", debugReload: "가사 다시 읽기", debugDone: "완료", debugBad: "lyrics.json {n}번째 줄에 오류", debugFail: "읽지 못했어요",
    resetStats: "통계 초기화", confirmReset: "통계를 모두 초기화할까요?",
    sortName: "곡 이름", sortId: "곡 ID", sortMaster: "MASTER 레벨", sortDate: "게임 추가일", sortOrig: "원곡 발표일",
    dateGame: "게임 추가", dateOrig: "원곡 발표",
    asc: "오름차순", desc: "내림차순", viewList: "목록 보기", viewGrid: "자켓 보기",
    modeEndless: "엔드리스", modeSurvival: "서바이벌", songN: "{n}번째 곡", gameMode: "게임 모드",
    modeEndlessDesc: "제한 없이 계속 곡을 맞혀 보세요.",
    modeSurvivalDesc: "LIFE 1000으로 시작. 최대한 오래 버텨보세요!",
    confirmSwitch: "모드를 바꾸면 현재 서바이벌 도전이 끝나요. 계속할까요?",
    serverGone: "게임 서버가 꺼졌어요. start.bat을 다시 실행한 뒤 새로고침하세요.",
    multiUnit: "여러 유닛 곡",
    modeFuse: "전광석화", modeFuseDesc: "재생 중인 곡을 4개 중에서 고르세요.", fuseGraph: "남은 시간",
    fuseNoPick: "✗ 서든 데스에서 미리 고르지 않았어요",
    fuseTimeUp: "시간 종료! 정답:",
    modeFuseHard: "전광석화 (하드)", modeFuseHardDesc: "어렵고 빨라요", volume: "음량",
    lyrics: "가사", lyrReady: "준비됨", lyrDone: "완성률", lyrCheck: "확인 필요",
    modeRadio: "라디오", modeRadioDesc: "게임이 아니에요. 곡 전체를 이어서 들려줘요. 들으면서 익혀 보세요.",
    fuseScore: "{n}곡 정답", fuseWas: "정답:", fuseOver: "게임 오버 — {n}곡 정답", fuseNone: "답한 곡이 없어요.",
    radioPick: "곡 선택", radioNext: "다음 곡", radioShut: "접기", radioOpen: "펼치기", radioUpNext: "다음 곡: {s}",
    radioRepeat: "이 곡 반복", favUnit: "즐겨찾기", favPick: "즐겨찾기할 곡 고르기", favToggle: "즐겨찾기", favOnly: "즐겨찾기만",
    favNone: "즐겨찾기한 곡이 없어요.", favNoneHint: "왼쪽 아래 버튼으로 곡을 즐겨찾기해 보세요", favAdded: "곡이 즐겨찾기에 추가됐어요!",
    radioWaiting: "게임 서버에 연결할 수 없어요. 다시 시도하는 중…", radioSongs: "들은 곡", radioBest: "연속 최고", radioTime: "들은 시간",
    modeDouble: "더블", modeDoubleDesc: "두 곡이 동시에 재생돼요. 둘 다 맞혀 보세요!",
    unitTitle: "유닛", unitAll: "전체",
    foundN: "{k}/{n}곡 정답", wonDouble: "{n}/{max}번 만에 둘 다 정답!", lostDouble: "{k}/{n}곡 정답",
    runOver: "게임 오버 — {n}곡 플레이",
    runs: "도전 횟수", bestRun: "최고 기록", avgRun: "평균",
    confirmNewRun: "이번 도전을 포기하고 새로 시작할까요?",
  },
};
const t = (key, params = {}) =>
  (STR[state.lang]?.[key] ?? STR.EN[key]).replace(/\{(\w+)\}/g, (_, k) => params[k]);

function applyStaticText() {
  document.documentElement.lang = { EN: "en", JP: "ja", KO: "ko" }[state.lang];
  document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
  document.querySelectorAll("[data-i18n-title]").forEach((el) => (el.title = t(el.dataset.i18nTitle)));
  $("langBtn").textContent = state.lang;
}

const LS = { stats: "pjskh-stats", recent: "pjskh-recent", lang: "pjskh-lang", sort: "pjskh-sort", view: "pjskh-view",
  run: "pjskh-run", survival: "pjskh-survival", statsDouble: "pjskh-stats-double", fuse: "pjskh-fuse", fuseHard: "pjskh-fuse-hard", vol: "pjskh-vol", radio: "pjskh-radio", favs: "pjskh-favs", debug: "pjskh-debug" };
const $ = (id) => document.getElementById(id);

const state = {
  songs: [],
  playable: [],      // songs whose audio has been downloaded
  byId: new Map(),
  // songs being guessed (1, or 2 in Double): { song, buffer, clipStart, bounds, solved, pos }
  tracks: [],
  attempt: 0,        // index into steps() of the current try
  guesses: [],       // { kind: "skip", step } | { kind: "guess", id, step, correct }
  over: false,
  won: false,
  loadToken: 0,
  lang: LANGS.includes(localStorage.getItem(LS.lang)) ? localStorage.getItem(LS.lang) : "EN",
  hintKey: "loadingSongs", // shown while no song is ready
  // Endless/Double can be limited to one unit's songs ("all" = every song). Survival always uses all.
  unit: "all",       // every page load starts on Radio with all units
  filters: new Set(),
  favPick: false,     // song list open from Radio's heart button: clicks mark favorites
  favFilters: new Set(), // that list's own unit filter
  sort: { key: "name", dir: 1, ...loadJSON(LS.sort, {}) }, // dir: 1 ascending, -1 descending
  view: localStorage.getItem(LS.view) === "grid" ? "grid" : "list",
  mode: "radio",
  // survival run: { hp, songs, inRound } — inRound means the current song isn't finished yet
  run: loadJSON(LS.run, null),
  lastDelta: null,   // { before, delta } of the round just finished
  activeIdx: 0,
  resultsList: [],
};

/* ---------- audio ---------- */
let ctx;
const audioCtx = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
// every sound goes through one master gain, set by the volume control
let master = null;
const vol = loadJSON(LS.vol, { level: 1, muted: false });
const volGain = () => (vol.muted ? 0 : vol.level * vol.level); // squared: the slider feels even to the ear
// sources -> bus -> master (volume) -> speakers. The side bars read after the volume:
// turn it down and they shrink, mute it and they rest.
let bus = null, analyser = null;
function out() {
  if (!bus) {
    const ac = audioCtx();
    master = ac.createGain();
    master.gain.value = volGain();
    master.connect(ac.destination);
    bus = ac.createGain();
    bus.connect(master);
    analyser = ac.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;
    master.connect(analyser); // after the volume, so the bars follow the volume control
    globalThis.pjskAnalyser = analyser; // the desktop widget (widget.js) draws its own bars from this
    startViz();
  }
  return bus;
}
function applyVolume() {
  localStorage.setItem(LS.vol, JSON.stringify(vol));
  if (master) master.gain.setTargetAtTime(volGain(), audioCtx().currentTime, 0.015);
  const silent = vol.muted || vol.level === 0;
  $("volBtn").classList.toggle("muted", silent);
  $("volRange").value = Math.round((vol.muted ? 0 : vol.level) * 100);
  $("volRange").style.setProperty("--v", $("volRange").value + "%");
}

const clipPlayer = { srcs: [], startedAt: 0, from: 0, to: 0, raf: 0 };
const fullPlayer = { idx: 0, src: null, startedAt: 0, raf: 0 }; // result screen: one song at a time
const ready = () => state.tracks.length > 0 && state.tracks.every((tr) => tr.buffer);

function stopClip() {
  for (const src of clipPlayer.srcs) { src.onended = null; try { src.stop(); } catch {} }
  clipPlayer.srcs = [];
  cancelAnimationFrame(clipPlayer.raf);
  $("playBtn").classList.remove("playing");
  $("tbProgress").style.width = "0";
}

// play the clip from `from` to `to` seconds (relative to each song's clip start); in Double both songs play together
async function playClip(from, to) {
  if (!ready()) return;
  stopClip();
  const ac = audioCtx();
  if (ac.state === "suspended") await ac.resume();
  const len = to - from;
  const vol = state.tracks.length > 1 ? 0.75 : 1; // keep two songs from clipping
  const when = ac.currentTime + 0.02;             // start every song on the same tick
  for (const tr of state.tracks) {
    const src = ac.createBufferSource();
    src.buffer = tr.buffer;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, when);
    // tiny fade-out to avoid clicks
    gain.gain.setValueAtTime(vol, when + Math.max(0, len - 0.03));
    gain.gain.linearRampToValueAtTime(0, when + len);
    src.connect(gain).connect(out());
    src.start(when, tr.clipStart + from, len);
    clipPlayer.srcs.push(src);
  }
  Object.assign(clipPlayer, { startedAt: when, from, to });
  clipPlayer.srcs[0].onended = stopClip;
  $("playBtn").classList.add("playing");
  let last = -1e9;
  const tick = (now = performance.now()) => {
    clipPlayer.raf = requestAnimationFrame(tick);
    if (now - last < FRAME_MS) return; // 30 fps is smooth enough for a progress bar, and half the GPU work
    last = now;
    const t = Math.min(to, from + Math.max(0, ac.currentTime - clipPlayer.startedAt));
    $("tbProgress").style.width = (t / maxT()) * 100 + "%";
  };
  tick();
}

function stopFull() {
  const tr = state.tracks[fullPlayer.idx];
  if (fullPlayer.src) {
    if (tr) tr.pos = currentFullPos();
    fullPlayer.src.onended = null;
    try { fullPlayer.src.stop(); } catch {}
  }
  fullPlayer.src = null;
  cancelAnimationFrame(fullPlayer.raf);
  document.querySelectorAll(".res-play").forEach((b) => b.classList.remove("playing"));
}
function currentFullPos(i = fullPlayer.idx) {
  const tr = state.tracks[i];
  if (!tr) return 0;
  if (!fullPlayer.src || i !== fullPlayer.idx) return tr.pos;
  return Math.min(tr.buffer.duration, tr.pos + (audioCtx().currentTime - fullPlayer.startedAt));
}
async function playFull(i = fullPlayer.idx) {
  stopFull();
  fullPlayer.idx = i;
  const tr = state.tracks[i];
  const ac = audioCtx();
  if (ac.state === "suspended") await ac.resume();
  if (tr.pos >= tr.buffer.duration - 0.05) tr.pos = tr.clipStart;
  const src = ac.createBufferSource();
  src.buffer = tr.buffer;
  src.connect(out());
  src.start(0, tr.pos);
  fullPlayer.src = src;
  fullPlayer.startedAt = ac.currentTime;
  // at the end it goes back to where the heard part started and plays on, for as long as the screen is open
  src.onended = () => { fullPlayer.src = null; tr.pos = tr.clipStart; playFull(i); };
  resBlock(i)?.querySelector(".res-play").classList.add("playing");
  let last = -1e9;
  const tick = (now = performance.now()) => {
    fullPlayer.raf = requestAnimationFrame(tick);
    if (now - last >= FRAME_MS) { last = now; renderSeek(i); }
  };
  tick();
}

/* ---------- helpers ---------- */
const norm = (s) =>
  (s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)) // katakana -> hiragana
    .replace(/[\s\-_.,:;!?'"“”‘’・~〜()（）[\]{}*&/\\]/g, "");
/* ---------- romaji search ---------- */
// Songs store their reading in kana (雨とペトラ -> あめとぺとら). Convert it to romaji so
// "ame to petora" finds the song, then compare loosely: shi/si, tsu/tu, chi/ti, ji/zi, fu/hu,
// long vowels (ou/oo/o) and double letters all count as the same.
const KANA = {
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

function kanaToRomaji(text) {
  const h = norm(text); // hiragana, lowercase, no spaces/punctuation
  let out = "";
  for (let i = 0; i < h.length; i++) {
    const c = h[i], next = h[i + 1];
    if (c === "っ") { // small tsu: double the next consonant
      const n = KANA[next] ?? "";
      if (n) out += n[0];
      continue;
    }
    if (c === "ー") { // long vowel mark: repeat the last vowel
      const v = out.match(/[aeiou](?=[^aeiou]*$)/)?.[0];
      if (v) out += v;
      continue;
    }
    let base = KANA[c];
    if (base == null) { out += c; continue; } // latin, digits, kanji left as-is
    if (SMALL_Y[next]) { // きゃ kya, しゃ sha, ちゃ cha, じゃ ja
      const v = SMALL_Y[next];
      base = /(sh|ch|j)i$/.test(base) ? base.slice(0, -1) + v : base.slice(0, -1) + "y" + v;
      i++;
    } else if (SMALL_V[next] && c !== "ぁ") { // ふぁ fa, てぃ ti, うぃ wi, ゔぁ va
      const v = SMALL_V[next];
      const cons = c === "う" ? "w" : c === "ゔ" ? "v" : base.replace(/(ts|sh|ch)?[aeiou]$/, (m, d) => (d === "ts" ? "ts" : d ? d : ""));
      base = cons + v;
      i++;
    }
    out += base;
  }
  return out;
}

// Loose romaji form used for both the song key and the typed query.
const romajiKey = (r) =>
  r
    .replace(/[^a-z0-9]/g, "")
    .replace(/l/g, "r") // Japanese has one r/l sound
    .replace(/tch/g, "ch")
    .replace(/shi/g, "si").replace(/sh(?=[aueo])/g, "sy")
    .replace(/chi/g, "ti").replace(/ch(?=[aueo])/g, "ty")
    .replace(/tsu/g, "tu").replace(/ts(?=[aieo])/g, "t")
    .replace(/ji/g, "zi").replace(/j(?=[aueo])/g, "zy")
    .replace(/dzu|du/g, "zu").replace(/fu/g, "hu").replace(/wo/g, "o")
    .replace(/m(?=[bp])/g, "n")
    .replace(/ou|oo|oh(?![aeiou])/g, "o").replace(/uu/g, "u").replace(/aa/g, "a").replace(/ii/g, "i").replace(/ee/g, "e")
    .replace(/([b-df-hj-np-tv-z])\1+/g, "$1");

const jpTitles = () => !!window.__jpTitles; // the widget's "Japanese titles only" (right-click menu)
const titleOf = (s) => (state.lang === "JP" || jpTitles() ? s.title : state.lang === "KO" ? s.titleKo ?? s.titleEn : s.titleEn);
const subTitleOf = (s) => {
  // secondary title: English in JP/KO mode, Japanese in EN mode
  if (jpTitles()) return "";
  const other = state.lang === "EN" ? s.title : s.titleEn;
  return other !== titleOf(s) ? other : "";
};
const groupNames = (s) => s.groups.map((g) => GROUPS[g]?.name ?? g).join(" / ");
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const unlocked = () => steps()[Math.min(state.attempt, steps().length - 1)];

function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

/* ---------- favorites ---------- */
// Only Radio plays them (the Favorites unit). The Heardle result screen can add or remove a song too.
const favs = new Set(loadJSON(LS.favs, []));
// drawn a little low (and a hair left): a heart's wide top makes it look too high when centred exactly
const HEART = `<svg viewBox="0.3 -0.8 24 24" aria-hidden="true"><path d="M12 20.3l-1.3-1.2C6 14.9 3 12.2 3 8.8 3 6.1 5.1 4 7.8 4c1.5 0 3 .7 4.2 1.9C13.2 4.7 14.7 4 16.2 4 18.9 4 21 6.1 21 8.8c0 3.4-3 6.1-7.7 10.3L12 20.3z"/></svg>`;
const favChip = (on, attr) =>
  `<button class="group-chip fav-chip ${on ? "on" : ""}" ${attr}="fav" title="${esc(t("favUnit"))}" aria-label="${esc(t("favUnit"))}">${HEART}</button>`;
function setFav(id, on) {
  if (on === favs.has(id)) return;
  if (on) favs.add(id); else favs.delete(id);
  localStorage.setItem(LS.favs, JSON.stringify([...favs]));
  document.querySelectorAll(`.fav-heart[data-id="${id}"]`).forEach((b) => b.classList.toggle("on", on));
  document.querySelectorAll(`#results li[data-id="${id}"]`).forEach((li) => li.classList.toggle("fav-sel", on));
  // Radio on Favorites: the next song must still be a favorite; the first favorite starts it
  if (state.mode !== "radio" || state.unit !== "fav") return;
  if (radio.empty) { if (state.playable.some((s) => favs.has(s.id))) startRadio(); return; }
  if (!radio.repeat && (!radio.next || !favs.has(radio.next.song.id))) { radioQueueNext(); renderRadio(); }
}
// the jacket's heart button: adding plays the bounce and shows the notice; removing is silent
function favClick(btn) {
  const id = +btn.dataset.id, on = !favs.has(id);
  setFav(id, on);
  if (on) { favBounce(btn); favToast(); }
}
// the heart jumps once and bounces twice; shown for a moment even without hovering, then fades
function favBounce(btn) {
  btn.classList.remove("bounce");
  void btn.offsetWidth; // restart the animation
  btn.classList.add("bounce", "show");
  clearTimeout(btn._hide);
  btn._hide = setTimeout(() => btn.classList.remove("show"), 1000);
}
let toastTimer = 0;
function favToast() {
  const el = $("favToast");
  el.textContent = t("favAdded");
  el.hidden = false;
  el.classList.remove("out", "pop");
  void el.offsetWidth;
  el.classList.add("pop");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.add("out"); toastTimer = setTimeout(() => (el.hidden = true), 300); }, 1800);
}

/* ---------- game flow ---------- */
// modes where a unit can be chosen (Survival and Fuse always use every song)
const UNIT_MODES = ["endless", "double", "radio"];
// "fav" (Favorites) is a Radio-only unit: everywhere else it counts as All
const unitActive = () => state.unit !== "all" && UNIT_MODES.includes(state.mode) && (state.unit !== "fav" || state.mode === "radio");
const inUnit = (s) => (state.unit === "fav" ? favs.has(s.id) : s.groups.includes(state.unit));

function setUnit(unit) {
  if (unit === state.unit) return;
  state.unit = unit;
  presetFilters();
  if (state.mode === "radio" && radio.cur && radioKeepSongs()) return;
  if (radio.repeat) setRadioRepeat(false); // a new unit means new songs
  newGame();
}
// Radio, after the unit changed: songs that are in the new unit stay. Playing song in it: it plays
// on (and the next song stays too if it's in it, else a new one is picked). Only the next song in
// it: that one plays now. Neither: false, and the caller starts over with random songs.
function radioKeepSongs() {
  const fits = (song) => !unitActive() || inUnit(song);
  if (fits(radio.cur.song)) {
    if (radio.next && fits(radio.next.song)) radio.next.unit = state.unit;
    else radioQueueNext();
    renderLife(); // the mode tag shows the unit
    renderRadio();
    return true;
  }
  if (radio.next && !radio.repeat && fits(radio.next.song)) {
    radio.next.unit = state.unit;
    startRadio();
    return true;
  }
  return false;
}
// in a unit game, pre-select that unit in the search filters (the player can still change them)
function presetFilters() {
  state.filters = new Set(unitActive() && state.unit !== "fav" ? [state.unit] : []);
  renderFilters();
}

function renderUnitPick() {
  const show = UNIT_MODES.includes(state.mode);
  $("tagWrap").classList.toggle("pickable", show); // Survival / Fuse always use every song
  if (!show) $("tagWrap").classList.remove("open");
  $("unitRow").innerHTML =
    `<button class="group-chip all-chip ${state.unit === "all" ? "on" : ""}" data-unit="all" title="${esc(t("unitAll"))}" aria-label="${esc(t("unitAll"))}">A</button>` +
    Object.keys(GROUPS).map((k) => unitChip(k, state.unit === k, "data-unit")).join("") +
    (state.mode === "radio" ? favChip(state.unit === "fav", "data-unit") : "");
}

function pickSong(exclude = [], record = true) {
  const recent = loadJSON(LS.recent, []);
  const n = Math.min(150, Math.floor(state.playable.length / 2));
  const avoid = new Set(n ? recent.slice(-n) : []);
  const base = unitActive() ? state.playable.filter(inUnit) : state.playable;
  let pool = base.filter((s) => !avoid.has(s.id) && !exclude.includes(s.id));
  if (!pool.length) pool = base.filter((s) => !exclude.includes(s.id));
  if (!pool.length) pool = base; // e.g. only one favorite: it plays again
  if (!pool.length) return null;
  const song = pool[Math.floor(Math.random() * pool.length)];
  if (record) localStorage.setItem(LS.recent, JSON.stringify([...recent, song.id].slice(-300)));
  return song;
}

async function newGame(tries = 0) {
  stopClip(); stopFull(); stopFuse(); stopRadio();
  closeOverlay("resultOverlay");
  setView();
  if (isFuse()) return startFuse();
  if (state.mode === "radio") return startRadio();
  if (state.mode === "survival" && tries === 0) beginSurvivalRound(); // retries after a load error are the same round
  const token = ++state.loadToken;
  const picked = [];
  for (let k = 0; k < trackCount(); k++) picked.push(pickSong(picked.map((s) => s.id)));
  state.tracks = picked.map((song) => ({ song, buffer: null, clipStart: 0, bounds: { first: 0, last: 0 }, solved: false, pos: 0 }));
  Object.assign(state, { attempt: 0, guesses: [], over: false, won: false });
  render();
  setLoading(true, "loadingSong");
  const M = maxT();
  try {
    await Promise.all(state.tracks.map(async (tr) => {
      const res = await fetch(audioUrl(tr.song));
      if (!res.ok) throw new Error(res.status);
      const buf = await audioCtx().decodeAudioData(await res.arrayBuffer());
      // random start: after the leading silence (the later of fillerSec and the first audible sample),
      // with the longest clip (plus margin) fitting before the last audible sample. Each song gets its own start.
      const { first, last } = (tr.bounds = soundBounds(buf));
      const lo = Math.max(0, Math.min(Math.max(tr.song.fillerSec, first), last - M));
      const hi = Math.max(lo, last - M - END_MARGIN);
      tr.clipStart = lo + Math.random() * (hi - lo);
      tr.pos = tr.clipStart;
      tr.buffer = buf;
    }));
    if (token !== state.loadToken) return;
    setLoading(false);
    render();
  } catch (e) {
    if (token !== state.loadToken) return;
    console.warn("Failed to load", state.tracks.map((tr) => tr.song), e);
    if (tries < 3) return newGame(tries + 1);
    setLoading(true, "loadFail");
  }
}

// Time (s) of the first and last samples louder than SILENCE in any channel.
const SILENCE = 0.01;
function soundBounds(buf) {
  let first = buf.length, last = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    let i = 0;
    while (i < first && Math.abs(d[i]) < SILENCE) i++;
    first = Math.min(first, i);
    let j = d.length - 1;
    while (j > last && Math.abs(d[j]) < SILENCE) j--;
    last = Math.max(last, j);
  }
  if (first >= last) return { first: 0, last: buf.duration }; // silent/odd file: fall back to whole track
  return { first: first / buf.sampleRate, last: last / buf.sampleRate };
}

function setLoading(on, msg) {
  $("playBtn").classList.toggle("loading", on);
  $("playBtn").disabled = on;
  if (msg) { state.hintKey = msg; $("hint").textContent = t(msg); }
}

function skip() {
  if (state.over || !ready()) return;
  state.guesses.push({ kind: "skip", step: unlocked() });
  advance();
}

function guess(id) {
  if (state.mode === "radio") { // Radio: the picked song plays now
    const song = state.playable.find((s) => s.id === id);
    closeOverlay("searchOverlay");
    if (song) { lyricsReload(); startRadio(song); } // (so edits to data/lyrics.json show)
    return;
  }
  if (state.over || !ready()) return;
  closeOverlay("searchOverlay");
  const hit = state.tracks.find((tr) => !tr.solved && tr.song.id === id);
  state.guesses.push({ kind: "guess", id, step: unlocked(), correct: !!hit });
  if (hit) {
    hit.solved = true;
    if (state.tracks.every((tr) => tr.solved)) return finish(true);
    render(); // Double: one found, keep the same clip length for the other
    return;
  }
  advance();
}

function advance() {
  stopClip();
  if (state.attempt >= steps().length - 1) return finish(false);
  state.attempt++;
  render();
  playClip(0, unlocked()); // auto-play the newly unlocked length
}

function finish(won) {
  stopClip();
  state.over = true;
  state.won = won;
  const statsKey = state.mode === "double" ? LS.statsDouble : LS.stats; // Endless + Survival share stats
  const st = loadJSON(statsKey, { played: 0, wins: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0], fails: 0 });
  st.played++;
  if (won) { st.wins++; st.streak++; st.best = Math.max(st.best, st.streak); st.dist[state.attempt]++; }
  else { st.streak = 0; st.fails++; }
  localStorage.setItem(statsKey, JSON.stringify(st));
  if (state.mode === "survival") applyRoundResult(won ? HP_DELTA[state.attempt] : HP_MISS);
  render();
  showResult();
}

/* ---------- survival ---------- */
const saveRun = () => localStorage.setItem(LS.run, JSON.stringify(state.run));
const runActive = () => state.run && state.run.hp > 0;

// Called when a new song starts in survival. A song that was started but never finished
// (page reload, switching mode) counts as a miss.
function beginSurvivalRound() {
  state.lastDelta = null;
  if (!runActive()) state.run = { hp: HP_START, songs: 0 };
  state.run.inRound = true;
  saveRun();
}

function applyRoundResult(delta) {
  const before = state.run.hp;
  state.run.hp = Math.min(HP_START, before + delta); // no overhealing past 1000
  delta = state.run.hp - before; // what actually changed
  state.run.songs++;
  state.run.inRound = false;
  state.lastDelta = { before, delta };
  if (state.run.hp <= 0) endRun();
  saveRun();
}

// Record a finished run (HP hit 0, or the player gave up) in the survival stats.
function endRun() {
  const sv = loadJSON(LS.survival, { runs: 0, best: 0, total: 0 });
  sv.runs++;
  sv.best = Math.max(sv.best, state.run.songs);
  sv.total += state.run.songs;
  localStorage.setItem(LS.survival, JSON.stringify(sv));
  state.run.hp = Math.min(state.run.hp, 0);
}

function renderLife() {
  const on = state.mode === "survival";
  $("life").hidden = !on;
  $("lifeRound").hidden = !on;
  document.querySelectorAll("#modeCards .mode-card").forEach((b) => b.classList.toggle("on", b.dataset.mode === state.mode));
  const modeName = t({ endless: "modeEndless", survival: "modeSurvival", double: "modeDouble", fuse: "modeFuse", fusehard: "modeFuseHard", radio: "modeRadio" }[state.mode]);
  // unit games: mode name + the unit's icon (text circle for units without one, e.g. Other)
  const pickable = UNIT_MODES.includes(state.mode);
  const g = unitActive() && GROUPS[state.unit];
  // the mode's name (hidden on a narrow screen when the unit's icon is there) + the unit
  $("modeTag").innerHTML = `<span class="tag-name">${esc(modeName)}</span>` + (!pickable ? "" : unitActive() && state.unit === "fav"
    ? ` <span class="tag-icon fav-tag" title="${esc(t("favUnit"))}">${HEART}</span>` : !g ? ` <span class="tag-icon txt tag-all" title="${esc(t("unitAll"))}">A</span>` : g.icon
    ? ` <img class="tag-icon" src="${g.icon}" alt="${esc(g.short)}" title="${esc(g.name)}" />`
    : ` <span class="tag-icon txt" style="--c:${g.color}" title="${esc(g.name)}">${esc(g.short)}</span>`);
  if (!on || !state.run) return;
  const hp = Math.max(0, state.run.hp);
  $("lifeNum").textContent = hp;
  $("lifeFill").style.width = Math.min(100, (hp / HP_START) * 100) + "%";
  const color = hp > HP_START / 2 ? "#6ee58a" : hp > HP_START / 4 ? "#f5d142" : "#ff6f8a";
  $("life").style.setProperty("--life", color);
  const d = state.lastDelta?.delta;
  $("lifeDelta").textContent = d == null ? "" : d > 0 ? `+${d}` : d < 0 ? `${d}` : "±0";
  $("lifeDelta").className = "life-delta " + (d > 0 ? "pos" : d < 0 ? "neg" : "zero");
  const songNo = state.run.songs + (state.run.inRound ? 1 : 0);
  $("lifeRound").textContent = (songNo ? t("songN", { n: songNo }) : "");
}

function setMode(mode) {
  if (mode === state.mode) return;
  // switching modes ends the survival run (no HP penalty); entering survival always starts fresh
  if (runActive()) {
    if (state.run.songs > 0) endRun();
    state.run = null;
    saveRun();
  }
  state.mode = mode;
  state.lastDelta = null;
  if (state.unit === "fav" && mode !== "radio") { state.unit = "all"; presetFilters(); }
  if (mode === "radio") { radio.session = 0; radio.sessionSec = 0; } // a new Radio session
  if (radio.repeat) setRadioRepeat(false);
  newGame();
}

/* ---------- views ---------- */
// Endless / Survival / Double share the classic layout; Fuse and Radio have their own sections.
function setView() {
  const v = isFuse() ? "fuse" : state.mode === "radio" ? "radio" : "classic";
  $("game").dataset.view = v;
  $("fuseView").hidden = $("fuseClock").hidden = v !== "fuse";
  $("radioView").hidden = v !== "radio";
  if (v !== "radio") radioUnshut();
  renderLife(); // mode tag + life bar
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Decoded songs for Fuse and Radio, so upcoming songs can be loaded ahead and never stutter.
const songCache = new Map(); // id -> Promise<{ song, buffer, bounds }>
function loadSong(song) {
  if (!songCache.has(song.id)) {
    const p = fetch(audioUrl(song))
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => audioCtx().decodeAudioData(b))
      .then((buffer) => ({ song, buffer, bounds: soundBounds(buffer) }));
    p.catch(() => songCache.delete(song.id));
    songCache.set(song.id, p);
    while (songCache.size > 6) songCache.delete(songCache.keys().next().value); // keep memory in check
  }
  return songCache.get(song.id);
}
const resumeAudio = () => { const ac = audioCtx(); if (ac.state === "suspended") ac.resume().catch(() => {}); };

/* ---------- Fuse (전광석화 / 電光石火) ---------- */
// 30s on the clock (never more). A song loops from somewhere in its middle; pick it out of 4.
// Choices open 4s after each song starts; you can pre-pick one before that and it's sent the moment
// they open. Right: +5s. Wrong: nothing gained. Either way the next song starts at once.
// At 0s sudden death starts: every song must be pre-picked and right, or the run ends.
const FUSE_AHEAD = 3;
// Normal: 30s clock, choices open after 4s, +5s; it gets harder at 10, 20 and 30 right answers,
// ending at +2s (less than the 2s wait), so every run ends eventually.
// Hard: 10s clock, open after 2s, +3s; harder at 10 (+2s, open after 1s) and 20 (+1s, 1s).
const FUSE_CFG = {
  fuse: { max: 30, key: "fuse", tiers: [
    { at: 0, bonus: 5, lock: 4 }, { at: 10, bonus: 4, lock: 3 }, { at: 20, bonus: 3, lock: 2 }, { at: 30, bonus: 2, lock: 2 }] },
  fusehard: { max: 10, key: "fuseHard", tiers: [{ at: 0, bonus: 3, lock: 2 }, { at: 10, bonus: 2, lock: 1 }, { at: 20, bonus: 1, lock: 1 }] },
};
const isFuse = () => state.mode in FUSE_CFG;
const cfg = () => FUSE_CFG[state.mode] ?? FUSE_CFG.fuse;
const tier = (score = fuse.score) => cfg().tiers.findLast((x) => score >= x.at); // bonus and wait right now
const fuse = {
  token: 0, round: 0, running: false, sudden: false, endsAt: 0, left: 30, score: 0, rounds: [],
  queue: [], cur: null, choices: [], unlockAt: 0, pre: null, srcs: new Map(), clock: 0, timers: [], deltaTimer: 0,
  t0: 0, trace: [], suddenAt: null, // time-left history for the result graph: [seconds played, seconds left]
  steps: [], // when it got harder, for the graph: [seconds played, right answers]
};

// fade every Fuse song out and stop it. Short by default (no click); 5s when a run ends.
// The fade runs on the audio thread, so it stays smooth whatever the page is doing.
function stopFuseAudio(fade = 0.05) {
  if (!fuse.srcs.size) return;
  const ac = audioCtx(), now = ac.currentTime;
  for (const [src, g] of fuse.srcs) {
    const v = g.gain.value;
    g.gain.cancelScheduledValues(now);
    if (fade > 0.5) { // long fade: an ease-out curve sounds even, without a sudden drop at the end
      const curve = new Float32Array(256).map((_, i) => v * (1 - i / 255) ** 2);
      g.gain.setValueCurveAtTime(curve, now, fade);
    } else {
      g.gain.setValueAtTime(v, now);
      g.gain.linearRampToValueAtTime(0, now + fade);
    }
    try { src.stop(now + fade + 0.02); } catch {}
  }
  if (fade <= 0.5) fuse.srcs.clear(); // a quick stop also cuts a slow fade still going
}
function stopFuse(fade = 0.05) {
  fuse.token++;
  fuse.round++;
  fuse.running = false;
  clearInterval(fuse.clock);
  fuse.timers.forEach(clearTimeout);
  fuse.timers = [];
  stopFuseAudio(fade);
  $("fuseCount").hidden = true;
}
// keep a few songs loading ahead
function fuseFill() {
  while (fuse.queue.length < FUSE_AHEAD) {
    const busy = [...fuse.queue.map((q) => q.song.id), ...(fuse.cur ? [fuse.cur.song.id] : [])];
    const song = pickSong(busy);
    fuse.queue.push({ song, load: loadSong(song) });
  }
}

// The opening of "JUMPIN' OVER !" (MORE MORE JUMP!) under the 3-2-1 at 0.4x speed (same pitch),
// fading out as "1" ends. Waits up to 0.8s for it to be ready so it starts with "3"; without it
// the countdown is silent. Played by an <audio> element: it can slow down without lowering the pitch.
const JINGLE_ID = 422, JINGLE_SEC = 3, JINGLE_RATE = 0.4;
async function countdownJingle(token) {
  const song = state.byId.get(JINGLE_ID);
  if (!song || !state.playable.includes(song)) return;
  const ready = (async () => {
    const { bounds } = await loadSong(song); // where the sound starts, after the silent lead-in
    const el = new Audio(audioUrl(song));
    el.preservesPitch = true;
    el.playbackRate = JINGLE_RATE;
    await new Promise((ok, fail) => { el.oncanplay = ok; el.onerror = fail; });
    el.currentTime = Math.max(song.fillerSec || 0, bounds.first);
    await new Promise((ok) => (el.onseeked = ok));
    return el;
  })().catch(() => null);
  const el = await Promise.race([ready, sleep(800).then(() => null)]);
  if (!el || token !== fuse.token) return;
  const ac = audioCtx(), t = ac.currentTime, gain = ac.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(1, t + 0.03);
  gain.gain.setValueAtTime(1, t + JINGLE_SEC - 0.5);
  gain.gain.linearRampToValueAtTime(0, t + JINGLE_SEC);
  ac.createMediaElementSource(el).connect(gain).connect(out());
  el.play().catch(() => {});
  // stopped like the other Fuse sounds (stopFuseAudio calls .stop), so leaving Fuse stops it too
  const handle = { stop(when) { setTimeout(() => el.pause(), Math.max(0, (when - ac.currentTime) * 1000)); } };
  fuse.srcs.set(handle, gain);
  setTimeout(() => { el.pause(); fuse.srcs.delete(handle); }, JINGLE_SEC * 1000 + 100);
}

async function startFuse() {
  const token = fuse.token;
  Object.assign(fuse, { left: cfg().max, sudden: false, score: 0, rounds: [], queue: [], cur: null, choices: [], pre: null, trace: [], suddenAt: null, steps: [] });
  $("fuseChoices").innerHTML = "";
  $("fuseLast").textContent = "";
  $("fuseDelta").textContent = "";
  renderFuseClock();
  resumeAudio();
  fuseFill();
  await countdownJingle(token);
  if (token !== fuse.token) return;
  for (const n of [3, 2, 1]) { // countdown while the first songs load
    $("fuseCount").hidden = false;
    $("fuseCount").textContent = n;
    $("fuseCount").classList.remove("pop"); void $("fuseCount").offsetWidth; $("fuseCount").classList.add("pop");
    await sleep(1000);
    if (token !== fuse.token) return;
  }
  $("fuseCount").hidden = true;
  nextFuseRound();
}

async function nextFuseRound() {
  const token = fuse.token, round = ++fuse.round; // a newer round (or a stop) cancels this one
  stopFuseAudio();
  fuse.timers.forEach(clearTimeout);
  fuse.timers = [];
  fuse.cur = null;
  fuse.pre = null;
  let item, data;
  for (let tries = 0; !data; tries++) {
    item = fuse.queue.shift();
    fuseFill();
    try { data = await item.load; } catch (e) { console.warn("Fuse: failed to load", item.song, e); if (tries > 5) return; }
    if (round !== fuse.round) return;
  }
  fuse.cur = item;
  const others = shuffle(state.songs.filter((s) => s.id !== item.song.id)).slice(0, 3);
  fuse.choices = shuffle([item.song, ...others]);
  fuse.unlockAt = performance.now() + tier().lock * 1000;
  renderFuseChoices(true);
  fuse.timers.push(setTimeout(() => { if (round === fuse.round) fuseUnlock(); }, tier().lock * 1000));
  // loop the audible part, starting somewhere in the middle of the song
  const { buffer, bounds } = data, ac = audioCtx();
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.loopStart = bounds.first;
  src.loopEnd = bounds.last;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, ac.currentTime);
  gain.gain.linearRampToValueAtTime(1, ac.currentTime + 0.05);
  src.connect(gain).connect(out());
  src.start(0, bounds.first + (bounds.last - bounds.first) * (0.3 + Math.random() * 0.4));
  fuse.srcs.set(src, gain);
  src.onended = () => fuse.srcs.delete(src);
  if (!fuse.running) { // the clock starts with the first song
    fuse.running = true;
    fuse.t0 = performance.now();
    fuse.endsAt = fuse.t0 + fuse.left * 1000;
    fuseTrace(fuse.left);
    // a timer (not animation frames), so time keeps running out even when the tab isn't visible
    fuse.clock = setInterval(() => {
      if (token !== fuse.token || fuse.sudden) return;
      fuse.left = Math.max(0, (fuse.endsAt - performance.now()) / 1000);
      if (fusePlayed() - (fuse.trace.at(-1)?.[0] ?? -1) >= 0.25) fuseTrace(fuse.left);
      renderFuseClock();
      if (fuse.left <= 0) startSuddenDeath();
    }, 50);
  }
}

// the 4s lock is over: a pre-pick is sent now; in sudden death, no pre-pick ends the run
function fuseUnlock() {
  $("fuseChoices").querySelectorAll(".fuse-choice").forEach((b) => b.classList.remove("locked"));
  // take the sweep away outright: at 360deg the gradient can still leave a thin sliver at its seam,
  // and the animation can finish a frame after the timer
  $("fuseChoices").querySelectorAll(".fc-lock").forEach((el) => el.remove());
  if (fuse.pre != null) fusePick(fuse.pre);
  else if (fuse.sudden) fuseMiss(t("fuseNoPick"));
}

// time ran out. Choices open with nothing picked: the run is over. Still locked (or loading):
// sudden death on the same song; the pre-pick decides it when the lock opens.
const fusePlayed = () => (performance.now() - fuse.t0) / 1000;
const fuseTrace = (left) => fuse.trace.push([fusePlayed(), left]);

function startSuddenDeath() {
  clearInterval(fuse.clock);
  fuseTrace(0);
  $("fuseDelta").textContent = "";
  if (fuse.cur && performance.now() >= fuse.unlockAt) {
    fuse.left = 0;
    renderFuseClock();
    return fuseMiss(`✗ ${t("fuseTimeUp")} ${titleOf(fuse.cur.song)}`);
  }
  fuse.sudden = true;
  fuse.suddenAt = fusePlayed();
  renderFuseClock();
}

// a click or 1-4 key: pre-picks while locked (one at a time; again to un-pick), answers once open
function fuseChoose(id) {
  if (!fuse.running || !fuse.cur) return;
  if (performance.now() < fuse.unlockAt) {
    fuse.pre = fuse.pre === id ? null : id;
    $("fuseChoices").querySelectorAll(".fuse-choice").forEach((b) => b.classList.toggle("pre", +b.dataset.id === fuse.pre));
    return;
  }
  if (!fuse.sudden) fusePick(id); // in sudden death only pre-picks count
}

function fusePick(id) {
  if (!fuse.running || !fuse.cur) return;
  const ans = fuse.cur.song, ok = id === ans.id;
  fuse.rounds.push({ song: ans, ok });
  if (!ok && fuse.sudden) return fuseMiss(`✗ ${t("fuseWas")} ${titleOf(ans)}`);
  let stepped = false, bonus = 0;
  if (ok) {
    const was = tier();
    bonus = was.bonus;
    fuse.score++;
    if (!fuse.sudden) { // this answer still gets the bonus it was played for
      fuseTrace(Math.max(0, (fuse.endsAt - performance.now()) / 1000)); // the graph jumps up here
      fuse.endsAt = Math.min(performance.now() + cfg().max * 1000, fuse.endsAt + bonus * 1000); // never over the start time
      fuseTrace((fuse.endsAt - performance.now()) / 1000);
    }
    if (tier() !== was) { stepped = true; fuse.steps.push([fusePlayed(), fuse.score]); } // harder from the next song
  }
  $("fuseDelta").textContent = stepped ? "▲▲ DIFFICULTY ▲▲" : ok ? (fuse.sudden ? "✓" : `+${bonus}s`) : "✗";
  $("fuseDelta").className = "life-delta " + (stepped ? "up" : ok ? "pos" : "neg");
  clearTimeout(fuse.deltaTimer); // own timer: round changes mustn't cancel it, or the label sticks
  fuse.deltaTimer = setTimeout(() => { $("fuseDelta").textContent = ""; }, stepped ? 2000 : 1200);
  $("fuseLast").textContent = ok ? `✓ ${titleOf(ans)}` : `✗ ${t("fuseWas")} ${titleOf(ans)}`;
  $("fuseLast").className = "hint " + (ok ? "good" : "bad");
  nextFuseRound();
}

// sudden death lost (wrong pick or no pre-pick)
function fuseMiss(msg) {
  if (fuse.rounds.at(-1)?.song !== fuse.cur.song) fuse.rounds.push({ song: fuse.cur.song, ok: false });
  $("fuseLast").textContent = msg;
  $("fuseLast").className = "hint bad";
  endFuse();
}

function endFuse() {
  if (fuse.t0) fuseTrace(fuse.sudden ? 0 : Math.max(0, (fuse.endsAt - performance.now()) / 1000));
  stopFuse(5); // the song fades out over 5s
  const key = LS[cfg().key];
  const st = loadJSON(key, { runs: 0, best: 0, total: 0 });
  st.runs++;
  st.best = Math.max(st.best, fuse.score);
  st.total += fuse.score;
  localStorage.setItem(key, JSON.stringify(st));
  $("fuseChoices").querySelectorAll(".fuse-choice").forEach((b) => (b.disabled = true));
  showFuseResult();
}

function renderFuseClock() {
  $("fuseClock").classList.toggle("sudden", fuse.sudden);
  $("fuseTime").textContent = fuse.sudden ? "SUDDEN DEATH" : fuse.left.toFixed(1);
  const frac = fuse.left / cfg().max;
  $("fuseFill").style.width = fuse.sudden ? "100%" : Math.min(100, frac * 100) + "%";
  $("fuseClock").style.setProperty("--life", fuse.sudden || frac <= 0.24 ? "#ff6f8a" : frac > 0.5 ? "#6ee58a" : "#f5d142");
  $("fuseScore").textContent = t("fuseScore", { n: fuse.score });
}

function renderFuseChoices(fresh = false) {
  const wait = Math.max(0, fuse.unlockAt - performance.now()) / 1000;
  const locked = wait > 0;
  $("fuseChoices").innerHTML = fuse.choices
    .map((s, i) => `<button class="fuse-choice ${locked ? "locked" : ""} ${fuse.pre === s.id ? "pre" : ""}" data-id="${s.id}">
        <img src="${jacketUrl(s)}" alt="" />
        <span class="fc-meta"><b>${esc(titleOf(s))}</b><small>${esc(groupNames(s))}</small></span>
        <span class="fc-key">${i + 1}</span>
        ${locked ? `<span class="fc-lock" style="animation-duration:${fresh ? tier().lock : wait}s"></span>` : ""}
      </button>`)
    .join("");
}

function showFuseResult() {
  $("resStatus").textContent = t("fuseOver", { n: fuse.score });
  $("resStatus").className = "res-status";
  $("resLife").hidden = true;
  $("resSongs").className = "res-songs fuse-list";
  // the graph sits inside the scrolling area, so it scrolls together with the song list
  $("resSongs").innerHTML = `<div class="fuse-graph" id="fuseGraph"></div>` + (fuse.rounds.length
    ? fuse.rounds.map((r) => `<div class="fuse-row ${r.ok ? "ok" : "bad"}"><img src="${jacketUrl(r.song)}" alt="" /><span>${r.ok ? "✓" : "✗"} ${esc(titleOf(r.song))}</span></div>`).join("")
    : `<p class="hint">${t("fuseNone")}</p>`);
  renderFuseGraph();
  $("resultOverlay").hidden = false;
}

// time left (y) against time played (x) for the run just finished, with a hover readout
function renderFuseGraph() {
  const el = $("fuseGraph"), tr = fuse.trace;
  el.hidden = tr.length < 2;
  if (el.hidden) return;
  const W = 440, H = 150, L = 34, R = 10, T = 10, B = 22;
  const maxY = cfg().max, end = Math.max(1, tr.at(-1)[0]);
  const x = (s) => L + (s / end) * (W - L - R), y = (v) => T + (1 - v / maxY) * (H - T - B);
  const pts = tr.map(([s, v]) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const grid = [maxY, maxY / 2, 0].map((v) =>
    `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="fg-grid" /><text x="${L - 6}" y="${y(v) + 4}" class="fg-ax" text-anchor="end">${v}s</text>`).join("");
  const sd = fuse.suddenAt != null
    ? `<rect x="${x(fuse.suddenAt)}" y="${T}" width="${Math.max(2, x(end) - x(fuse.suddenAt))}" height="${H - T - B}" class="fg-sd" />
       ${x(end) - x(fuse.suddenAt) > 90 // label inside the zone if it fits, else right-aligned to the edge
         ? `<text x="${x(fuse.suddenAt) + 4}" y="${T + 12}" class="fg-sdl">SUDDEN DEATH</text>`
         : `<text x="${x(end) - 2}" y="${T + 12}" class="fg-sdl" text-anchor="end">SUDDEN DEATH</text>`}` : "";
  // where it got harder: a red dashed line, labelled with the right answers it took
  const steps = fuse.steps.map(([s, n]) =>
    `<line x1="${x(s)}" x2="${x(s)}" y1="${T}" y2="${H - B}" class="fg-step" />
     <text x="${x(s) + 3}" y="${H - B - 4}" class="fg-stepl">▲${n}</text>`).join("");
  el.innerHTML = `<p class="fg-title">${t("fuseGraph")}</p>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("fuseGraph")}">
      ${sd}${grid}
      <polygon points="${x(0)},${y(0)} ${pts} ${x(end)},${y(0)}" class="fg-area" />
      <polyline points="${pts}" class="fg-line" />
      ${steps}
      <text x="${L}" y="${H - 6}" class="fg-ax">0:00</text>
      <text x="${W - R}" y="${H - 6}" class="fg-ax" text-anchor="end">${fmt(end)}</text>
      <g class="fg-hover" visibility="hidden"><line class="fg-cross" y1="${T}" y2="${H - B}" /><circle r="4.5" class="fg-dot" /></g>
      <rect x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent" class="fg-hit" />
    </svg>`;
  // the hover label lives on <body>: floating above the graph, it can never make the list scroll sideways
  const tip = document.getElementById("fgTip") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "fgTip", className: "fg-tip", hidden: true }));
  const svg = el.querySelector("svg"), hov = el.querySelector(".fg-hover");
  const hide = () => { hov.setAttribute("visibility", "hidden"); tip.hidden = true; };
  const valueAt = (s) => { // straight line between samples
    let i = tr.findIndex((p) => p[0] >= s);
    if (i <= 0) return tr[Math.max(0, i)][1];
    const [s0, v0] = tr[i - 1], [s1, v1] = tr[i];
    return s1 === s0 ? v1 : v0 + ((v1 - v0) * (s - s0)) / (s1 - s0);
  };
  el.querySelector(".fg-hit").onpointermove = (e) => {
    const box = svg.getBoundingClientRect(), k = W / box.width;
    const s = Math.max(0, Math.min(end, (((e.clientX - box.left) * k - L) / (W - L - R)) * end)), v = valueAt(s);
    hov.setAttribute("visibility", "visible");
    hov.querySelector("line").setAttribute("x1", x(s)); hov.querySelector("line").setAttribute("x2", x(s));
    hov.querySelector("circle").setAttribute("cx", x(s)); hov.querySelector("circle").setAttribute("cy", y(v));
    tip.hidden = false;
    tip.textContent = `${fmt(s)} · ${fuse.suddenAt != null && s >= fuse.suddenAt ? "SUDDEN DEATH" : v.toFixed(1) + "s"}`;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const cx = box.left + x(s) / k;
    tip.style.left = Math.max(4, Math.min(innerWidth - tw - 4, cx - tw / 2)) + "px";
    tip.style.top = Math.max(4, box.top - th - 6) + "px";
  };
  el.querySelector(".fg-hit").onpointerleave = hide;
  $("resSongs").onscroll = hide;
}

/* ---------- Radio ---------- */
// Not a game: whole songs back to back (silent intro/outro cut, 1s of silence between them).
// The next song is loaded while the current one plays.
const RADIO_GAP = 1;
const radio = { token: 0, empty: false, cur: null, next: null, src: null, startedAt: 0, pos: 0, playing: false, raf: 0, gapTimer: 0, history: [],
  acctAt: 0, heard: 0, counted: false, session: 0, sessionSec: 0, repeat: false,
  drag: null }; // drag: the progress bar is held (see the radioSeek handlers)

// repeat on: this song plays again after it ends (and shows as the next song).
// Off: a new next song is picked; the current one plays on until it ends.
function setRadioRepeat(on) {
  radio.repeat = on;
  $("radioRepeat").classList.toggle("on", on);
  $("radioRepeat").setAttribute("aria-pressed", on);
  if (radio.cur) { radioQueueNext(); renderRadio(); }
}

// Radio stats: listening time, songs heard (a song counts once half of it has played), and the most
// songs heard in a row in one Radio session.
function radioAccount() {
  if (!radio.playing || !radio.cur) return;
  const now = audioCtx().currentTime, dt = Math.max(0, now - radio.acctAt);
  radio.acctAt = now;
  if (dt <= 0) return;
  const st = loadJSON(LS.radio, { songs: 0, best: 0, seconds: 0 });
  st.seconds += dt;
  radio.sessionSec += dt;
  radio.heard += dt;
  if (!radio.counted && radio.heard >= (radio.cur.bounds.last - radio.cur.bounds.first) / 2) {
    radio.counted = true;
    st.songs++;
    st.best = Math.max(st.best, ++radio.session);
  }
  localStorage.setItem(LS.radio, JSON.stringify(st));
}

function radioStopSource() {
  radioAccount();
  if (radio.src) { radio.src.onended = null; try { radio.src.stop(); } catch {} radio.src = null; }
  radio.playing = false;
  cancelAnimationFrame(radio.raf);
  $("radioPlay").classList.remove("playing");
}
function stopRadio() {
  radio.token++;
  clearTimeout(radio.gapTimer);
  radioStopSource();
}
function radioQueueNext() {
  if (radio.repeat && radio.cur) { // repeat: the next song is this one again (already loaded)
    radio.next = { song: radio.cur.song, load: Promise.resolve(radio.cur), unit: state.unit };
    return;
  }
  const song = pickSong([...radio.history.slice(-100), ...(radio.cur ? [radio.cur.song.id] : [])], false);
  radio.next = song && { song, load: loadSong(song), unit: state.unit };
  if (song) new Image().src = jacketUrl(song); // ready for when it comes out of the player
}
// play `song` now, or the queued/random next song
async function startRadio(song = null, tries = 0) {
  stopRadio();
  const token = radio.token;
  // the queued song was picked for the unit at that time; after a unit change, pick again
  if (!song && radio.next?.unit !== state.unit) radioQueueNext();
  const item = song ? { song, load: loadSong(song) } : radio.next;
  if (!item) return radioEmpty(); // Favorites with no favorite songs
  radio.empty = false;
  if (!song) radio.next = null;
  $("radioPlay").classList.add("loading");
  renderRadioMeta(item.song);
  let data;
  try { data = await item.load; } catch (e) {
    console.warn("Radio: failed to load", item.song, e);
    if (token !== radio.token) return;
    if (e instanceof TypeError) {
      // no answer at all: the server is down or restarting. Keep this song and try again every
      // few seconds, so Radio carries on by itself as soon as the server is back.
      $("radioHint").textContent = t("radioWaiting");
      radio.next = { song: item.song, load: null, unit: state.unit };
      radio.gapTimer = setTimeout(() => {
        if (token !== radio.token) return;
        songCache.delete(item.song.id);
        radio.next.load = loadSong(item.song);
        startRadio();
      }, 5000);
    } else if (tries < 5) startRadio(null, tries + 1); // that file is missing: try another song
    return;
  }
  if (token !== radio.token) return;
  $("radioPlay").classList.remove("loading");
  radio.cur = data;
  if (favs.has(data.song.id)) favBounce($("radioFav"));
  radio.heard = 0;
  radio.counted = false;
  radio.history.push(data.song.id);
  radioQueueNext();
  renderRadio();
  // straight after the page opens the browser won't play sound until you click something:
  // show the first song ready and paused instead of "playing" in silence
  const mayPlay = navigator.userActivation ? navigator.userActivation.hasBeenActive : audioCtx().state === "running";
  if (!mayPlay) { radio.pos = data.bounds.first; renderRadioSeek(); return; }
  radioPlayFrom(data.bounds.first);
}
function radioPos() {
  if (!radio.cur) return 0;
  if (!radio.playing) return radio.pos;
  return Math.min(radio.cur.bounds.last, radio.pos + (audioCtx().currentTime - radio.startedAt));
}
function radioPlayFrom(pos) {
  radioStopSource();
  resumeAudio();
  const ac = audioCtx(), { buffer, bounds } = radio.cur;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.connect(out());
  src.start(0, pos, Math.max(0, bounds.last - pos)); // stops at the last audible sample
  Object.assign(radio, { src, startedAt: ac.currentTime, acctAt: ac.currentTime, pos, playing: true });
  $("radioPlay").classList.add("playing");
  src.onended = () => {
    radio.src = null;
    radioStopSource();
    radio.pos = bounds.last;
    renderRadioSeek();
    // ended while the progress bar is held: quiet, no next song; letting go plays from there
    if (radio.drag?.token === radio.token) { radio.drag.ended = true; return; }
    if (radio.next && radio.next.song.id !== radio.cur.song.id) radioEject(); // folded: out it comes
    const token = radio.token;
    radio.gapTimer = setTimeout(() => { if (token === radio.token) startRadio(); }, RADIO_GAP * 1000);
  };
  let saved = performance.now(), last = -1e9;
  const tick = (now = performance.now()) => {
    radio.raf = requestAnimationFrame(tick);
    lyricsTick();
    if (now - last < 120) return; // a whole song moves the bar a few pixels a second: ~8 redraws/s is plenty
    last = now;
    renderRadioSeek();
    if (now - saved > 2000) { saved = now; radioAccount(); }
  };
  tick();
}
function radioToggle() {
  if (!radio.cur) return;
  if (radio.playing) { radio.pos = radioPos(); radioStopSource(); renderRadioSeek(); return; }
  clearTimeout(radio.gapTimer);
  if (radio.pos >= radio.cur.bounds.last - 0.05) return startRadio(); // finished: go on to the next song
  radioPlayFrom(radio.pos);
}
function renderRadioMeta(song) {
  if (shut.on && !shut.moving) return radioPeek(song);
  radioShow(song);
}
function radioShow(song) {
  shut.shownId = song.id;
  lyricsSong(song);
  $("radioJacketWrap").classList.remove("empty");
  $("radioFav").hidden = false;
  $("radioFav").dataset.id = song.id;
  $("radioFav").classList.toggle("on", favs.has(song.id));
  $("radioJacket").src = jacketUrl(song);
  $("radioTitle").textContent = titleOf(song);
  $("radioGroup").textContent = [subTitleOf(song), groupNames(song)].filter(Boolean).join(" · ");
  $("radioDates").textContent = `${fmtDate(song.releasedAt)} : ${fmtDate(song.publishedAt, true)}`;
  $("radioDates").title = `${t("dateOrig")} : ${t("dateGame")}`;
}
function renderRadio() {
  if (radio.empty) return radioEmpty();
  if (!radio.cur) return;
  renderRadioMeta(radio.cur.song);
  $("radioHint").textContent = radio.next ? t("radioUpNext", { s: titleOf(radio.next.song) }) : "";
  renderRadioSeek();
}
// Favorites chosen but none favorited: an empty jacket and a hint where to add some
function radioEmpty() {
  shut.shownId = null;
  lyricsSong(null);
  if (!radio.empty) { stopRadio(); radio.cur = null; radio.next = null; radio.empty = true; }
  $("radioPlay").classList.remove("loading");
  $("radioJacketWrap").classList.add("empty");
  $("radioJacket").removeAttribute("src");
  $("radioFav").hidden = true;
  $("radioTitle").textContent = t("favNone");
  $("radioGroup").textContent = t("favNoneHint");
  $("radioDates").textContent = "";
  $("radioHint").textContent = "";
  $("radioKnob").style.left = "0%";
  $("radioFill").style.width = "0%";
  $("radioCur").textContent = $("radioDur").textContent = "0:00";
}
// debug: the time in the audio file itself (the bar starts after the pause at the front), as data/lyrics.json has it
// (the exe and the Android app have no debug mode: widget_app.py opens the page with ?nodebug, mobile.html is class "app")
const CAN_DEBUG = !new URLSearchParams(location.search).has("nodebug") && !document.documentElement.classList.contains("app");
const debugOn = () => CAN_DEBUG && localStorage.getItem(LS.debug) === "1";
const fileTime = (s) => { const c = Math.floor(s * 100 + 1e-6); return `${(c / 100).toFixed(2)} (${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, "0")})`; };
function renderDebug() {
  $("debugRow").hidden = !debugOn();
  $("radioView").classList.toggle("debug", debugOn());
  $("debugBtn").hidden = !CAN_DEBUG;
  $("debugBtn").textContent = t(debugOn() ? "debugOn" : "debugOff");
  $("debugBtn").setAttribute("aria-pressed", debugOn());
  renderRadioSeek();
}
let debugTimer;
async function debugReload() {
  if (!radio.cur) return;
  $("debugReload").disabled = true;
  const bad = await lyricsReread(radio.cur.song);
  $("debugReload").disabled = false;
  debugSay(!bad ? t("debugDone") : bad === "?" ? t("debugFail") : t("debugBad", { n: bad }), bad ? 8000 : 2000);
}
function debugSay(text, ms) {
  $("debugSaid").textContent = text;
  clearTimeout(debugTimer);
  debugTimer = setTimeout(() => { $("debugSaid").textContent = ""; }, ms);
}
// on to the next line marked "check": true (playing goes on from there, paused stays paused)
function debugNext() {
  const l = radio.cur && nextCheck(radioPos(), radio.cur.bounds.first);
  if (!l) return;
  radioSeekTo(l.from, radio.pos >= radio.cur.bounds.last - 0.05);
  debugSay(t("debugLine", { n: l.n }), 5000);
}
async function debugTag() {
  const ok = await lyricsTag($("debugTag").value);
  if (!ok) debugSay(t("debugUnsaved"), 8000);
}
// on to the next song tagged Flagged, by ID (after the last, the first again); no other one: nothing happens
async function debugFlagged() {
  if (!radio.cur) return;
  const token = radio.token, ids = state.playable.map((s) => s.id).sort((a, b) => a - b);
  const id = await nextFlagged(ids, radio.cur.song.id);
  if (id != null && token === radio.token) startRadio(state.byId.get(id));
}
// `ended`: the song was over (in the second before the next one), so it plays on from there
function radioSeekTo(pos, ended) {
  clearTimeout(radio.gapTimer);
  if (radio.playing || ended) radioPlayFrom(pos);
  else { radio.pos = pos; renderRadioSeek(); }
}
function renderRadioSeek() {
  if (!radio.cur) return;
  const d = radio.drag?.token === radio.token && radio.drag.pos != null ? radio.drag : null; // being dragged
  const { first, last } = radio.cur.bounds, len = Math.max(0.001, last - first), p = (d ? d.pos : radioPos()) - first;
  const at = (x) => Math.max(0, Math.min(1, x / len)) * 100 + "%";
  $("radioKnob").style.left = at(p);
  $("radioFill").style.width = at(radioPos() - first); // the played part: stays with the song while the knob is dragged
  $("radioCur").textContent = fmt(Math.max(0, p));
  $("radioDur").textContent = fmt(len);
  if (debugOn()) { $("debugId").textContent = "ID " + radio.cur.song.id; $("debugTime").textContent = fileTime(p + first); }
  lyricsTick();
}

/* ---------- Radio: folded away ---------- */
// ^ at the bottom of the card slides everything up under the top bar (slow, then fast: 1s); the same
// button, now v, brings it back (fast, then slowing down: 1s). Folded, each new song is like changing CDs: the old
// jacket and its details come out of the "player" (1s), swap for the new one, and that one goes back
// in (1s). When a song ends the jacket starts out at once, so it's fully out as the next song starts.
// Presses while anything is moving are ignored.
const SHUT_MS = 1000, EASE_IN = "cubic-bezier(.55, 0, .9, .4)", EASE_OUT = "cubic-bezier(.1, .6, .45, 1)";
const shut = { on: false, moving: false, phase: "idle", shownId: null, pending: null, expect: false, holdTimer: 0, anim: null, gen: 0 };
// the section's open height and top margin (with or without the player controls)
function radioSize(peek) {
  const v = $("radioView");
  v.classList.add("anim");
  v.classList.toggle("peek", peek);
  return { h: $("radioBody").offsetHeight + "px", m: getComputedStyle(v).marginTop };
}
function radioAnim(from, to, ease, then) {
  const v = $("radioView"), gen = shut.gen;
  shut.anim?.cancel();
  const a = shut.anim = v.animate([{ height: from.h, marginTop: from.m }, { height: to.h, marginTop: to.m }],
    { duration: SHUT_MS, easing: ease, fill: "forwards" });
  a.onfinish = () => { if (gen === shut.gen && shut.anim === a) then(); };
}
const CLOSED = { h: "0px", m: "0px" };
function radioEndAnim() {
  shut.anim?.cancel();
  shut.anim = null;
  $("radioView").classList.remove("anim");
}
// the fold button points up (fold) or down (open)
function radioFoldBtn(down) {
  const b = $("radioFold");
  b.classList.toggle("down", down);
  b.dataset.i18nTitle = down ? "radioOpen" : "radioShut";
  b.title = t(b.dataset.i18nTitle);
}
// open, the section may be taller than it needs (the widget stretched taller): fold from, and open
// back to, that height. The widget puts the height it was set to in --set-h.
function radioOpenSize() {
  const s = radioSize(false), card = $("game"); // folded, the card is only as tall as it needs
  const set = parseFloat(getComputedStyle(card).getPropertyValue("--set-h")) || 0;
  return { h: $("radioBody").offsetHeight + Math.max(0, set - card.offsetHeight) + "px", m: s.m };
}
function radioShut() {
  if (shut.on || shut.moving) return;
  shut.moving = true;
  const v = $("radioView"), from = { h: v.offsetHeight + "px", m: getComputedStyle(v).marginTop };
  v.classList.add("shut", "anim");
  radioFoldBtn(true);
  radioAnim(from, CLOSED, EASE_IN, () => {
    radioEndAnim();
    $("radioView").classList.add("peek");
    Object.assign(shut, { on: true, moving: false, phase: "idle", pending: null, expect: false });
  });
}
function radioOpen() {
  if (!shut.on || shut.moving || shut.phase !== "idle") return;
  shut.moving = true;
  radioFoldBtn(false);
  renderRadio(); // whatever plays now
  radioAnim(CLOSED, radioOpenSize(), EASE_OUT, () => {
    radioEndAnim();
    $("radioView").classList.remove("shut", "peek");
    shut.on = shut.moving = false;
  });
}
// leaving Radio: unfolded straight away, no animation
function radioUnshut() {
  shut.gen++;
  clearTimeout(shut.holdTimer);
  radioEndAnim();
  $("radioView").classList.remove("shut", "peek");
  radioFoldBtn(false);
  Object.assign(shut, { on: false, moving: false, phase: "idle", pending: null, expect: false });
}
// folded and a (new) song is up
function radioPeek(song) {
  if (song.id === shut.shownId) { if (shut.phase === "idle") radioShow(song); return; } // same song: just refresh
  shut.pending = song;
  if (shut.phase === "idle") radioPeekOut();
  else if (shut.phase === "held") radioPeekIn();
  // "out": swapped when fully out; "in": comes out again once it's back in
}
// the song ended: start bringing the jacket out before the next one is even loaded
function radioEject() {
  if (!shut.on || shut.moving || shut.phase !== "idle") return;
  shut.expect = true;
  radioPeekOut();
}
function radioPeekOut() {
  shut.phase = "out";
  radioAnim(CLOSED, radioSize(true), EASE_OUT, () => {
    if (shut.pending) return radioPeekIn();
    if (!shut.expect) return radioPeekIn();
    shut.phase = "held"; // fully out, the next song is still on its way
    shut.holdTimer = setTimeout(radioPeekIn, 2500);
  });
}
function radioPeekIn() {
  clearTimeout(shut.holdTimer);
  shut.expect = false;
  if (shut.pending) { radioShow(shut.pending); shut.pending = null; }
  shut.phase = "in";
  radioAnim(radioSize(true), CLOSED, EASE_IN, () => {
    radioEndAnim();
    shut.phase = "idle";
    const p = shut.pending;
    if (p && p.id !== shut.shownId) radioPeekOut();
    else shut.pending = null;
  });
}

/* ---------- rendering ---------- */
function render() {
  renderLife();
  const u = unlocked(), M = maxT(), STEPS = steps();
  $("tbMax").textContent = M + "s";
  $("tbUnlocked").style.width = (u / M) * 100 + "%";
  $("tbTicks").innerHTML = STEPS.slice(0, -1)
    .map((s) => `<div class="tb-tick ${s <= u ? "unlocked" : ""}" style="left:${(s / M) * 100}%"></div>`)
    .join("");

  const found = state.tracks.length > 1 ? ` · ${t("foundN", { k: state.tracks.filter((tr) => tr.solved).length, n: state.tracks.length })}` : "";
  $("hint").textContent = ready() ? (state.over ? t("over") : t("tap", { s: u }) + found) : t(state.hintKey);

  const next = STEPS[state.attempt + 1];
  $("skipAmt").textContent = state.over ? "" : next ? `+${+(next - u).toFixed(1)}s` : t("giveUp");
  $("skipBtn").disabled = state.over || !ready();
  $("searchInput").disabled = state.over || !ready();

  const empty = (cur) => `<li class="${cur ? "current" : ""}"><span class="txt" style="color:var(--muted)">${cur ? t("yourGuess") : ""}</span></li>`;
  const rows = state.guesses.map((g) => {
    if (g.kind === "skip") return `<li class="skipped"><span class="mark">»</span><span class="txt">${t("skipped")}</span><span class="badge">${g.step}s</span></li>`;
    const s = state.byId.get(g.id);
    // no hints (e.g. same unit) on wrong guesses
    return `<li class="${g.correct ? "correct" : "wrong"}"><span class="mark">${g.correct ? "✓" : "✗"}</span><span class="txt">${esc(titleOf(s))}</span><span class="badge">${g.step}s</span></li>`;
  });
  if (!state.over) {
    rows.push(empty(true));
    for (let i = state.attempt + 1; i < STEPS.length; i++) rows.push(empty(false));
  }
  while (rows.length < STEPS.length) rows.push(empty(false));
  $("attempts").innerHTML = rows.join("");
}

/* ---------- search panel ---------- */
function openSearch() {
  if (state.mode !== "radio" && (state.over || !ready())) return;
  setFavPick(false);
  $("searchOverlay").hidden = false;
  $("spInput").value = $("searchInput").value;
  $("spInput").focus();
  renderResults();
}

// Radio's heart button: the same song list, but clicking songs marks them as favorites (several
// while it's open). It has its own unit filter, plus a Favorites-only one.
function setFavPick(on) {
  state.favPick = on;
  $("searchOverlay").classList.toggle("fav-picking", on);
  $("spInput").placeholder = t(on ? "favPick" : "songName");
  renderFilters();
}
function openFavPick() {
  if (state.mode !== "radio") return;
  setFavPick(true);
  $("searchOverlay").hidden = false;
  $("spInput").value = "";
  $("spInput").focus();
  renderResults();
}

// round unit button: the unit's icon, or a coloured text circle when there's no icon
const unitChip = (k, on, attr) => {
  const g = GROUPS[k];
  const inner = g.icon ? `<img src="${g.icon}" alt="" />` : esc(g.short);
  return `<button class="group-chip ${g.icon ? "has-icon" : ""} ${on ? "on" : ""}" ${attr}="${k}" style="--c:${g.color}" title="${esc(g.name)}">${inner}</button>`;
};

// "Multi-unit": songs sung by two or more of the six units. Its icon is a pie with one slice of each unit's icon.
const MAIN_UNITS = Object.keys(GROUPS).filter((k) => GROUPS[k].icon);
const isMulti = (s) => s.groups.filter((g) => MAIN_UNITS.includes(g)).length >= 2;
function multiChip(on) {
  const n = MAIN_UNITS.length, step = 360 / n;
  const pt = (deg) => { const a = ((deg - 90) * Math.PI) / 180; return `${50 + 75 * Math.cos(a)}% ${50 + 75 * Math.sin(a)}%`; };
  const slices = MAIN_UNITS.map((k, i) => {
    const a = i * step; // wedge from the centre, through three points well outside the circle
    return `<img src="${GROUPS[k].icon}" alt="" style="clip-path:polygon(50% 50%, ${pt(a)}, ${pt(a + step / 2)}, ${pt(a + step)})" />`;
  }).join("");
  return `<button class="group-chip has-icon multi-chip ${on ? "on" : ""}" data-g="multi" title="${esc(t("multiUnit"))}">${slices}</button>`;
}

const activeFilters = () => (state.favPick ? state.favFilters : state.filters);
function renderFilters() {
  const f = activeFilters();
  $("groupFilters").innerHTML = Object.keys(GROUPS).map((k) => unitChip(k, f.has(k), "data-g")).join("") + multiChip(f.has("multi")) +
    (state.favPick ? favChip(f.has("fav"), "data-g") : "");
  $("groupFilters").classList.toggle("none-on", f.size === 0);
  if (state.favPick) return;
  if (unitActive() && state.unit !== "fav") // unit game: the other units are switched off and can't be turned on
    $("groupFilters").querySelectorAll(".group-chip").forEach((b) => { b.disabled = true; if (b.dataset.g !== state.unit) b.classList.add("locked"); });
}

const SORTERS = {
  name: (s) => titleOf(s),
  id: (s) => s.id,
  master: (s) => s.master,
  date: (s) => s.publishedAt,
  orig: (s) => s.releasedAt,
};

function renderTools() {
  if (!SORTERS[state.sort.key]) state.sort.key = "name";
  if (state.sort.dir !== -1) state.sort.dir = 1;
  $("sortKey").value = state.sort.key;
  $("sortDir").textContent = state.sort.dir === 1 ? "↑" : "↓";
  $("sortDir").title = t(state.sort.dir === 1 ? "asc" : "desc");
  $("viewList").classList.toggle("on", state.view === "list");
  $("viewGrid").classList.toggle("on", state.view === "grid");
  $("results").classList.toggle("grid", state.view === "grid");
}

// Korean 2-beolsik keyboard -> the QWERTY keys pressed, so typing with the Korean IME on still finds
// English titles: "ㅗ디ㅣㅐ" -> "hello"
const KB_L = "rRseEfaqQtTdwWczxvg".split("");
const KB_V = ["k", "o", "i", "O", "j", "p", "u", "P", "h", "hk", "ho", "hl", "y", "n", "nj", "np", "nl", "b", "m", "ml", "l"];
const KB_T = ["", "r", "R", "rt", "s", "sw", "sg", "e", "f", "fr", "fa", "fq", "ft", "fx", "fv", "fg", "a", "q", "qt", "t", "T", "d", "w", "c", "z", "x", "v", "g"];
const KB_COMPAT = ["r", "R", "rt", "s", "sw", "sg", "e", "E", "f", "fr", "fa", "fq", "ft", "fx", "fv", "fg", "a", "q", "Q", "qt", "t", "T", "d", "w", "W", "c", "z", "x", "v", "g", ...KB_V];
function hangulToQwerty(text) {
  let out = "";
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) {
      const i = c - 0xac00;
      out += KB_L[Math.floor(i / 588)] + KB_V[Math.floor((i % 588) / 28)] + KB_T[i % 28];
    } else if (c >= 0x3131 && c <= 0x3163) out += KB_COMPAT[c - 0x3131];
    else out += ch;
  }
  return out.toLowerCase();
}

function renderResults() {
  renderTools();
  const q = norm($("spInput").value);
  const qr = /[a-z]/.test(q) ? romajiKey(q) : ""; // romaji form of a latin query
  const guessed = new Set(state.mode === "radio" ? [] : state.guesses.filter((g) => g.kind === "guess").map((g) => g.id));
  const f = activeFilters();
  let list = state.songs.filter((s) =>
    !state.favPick && unitActive() && !inUnit(s) ? false // unit game: only that unit's songs can be picked
      : !state.favPick && unitActive() && state.unit !== "fav" ? true
      : !f.size || (f.has("fav") ? favs.has(s.id) : f.has("multi") ? isMulti(s) : s.groups.some((g) => f.has(g))));
  const { key, dir } = state.sort;
  const byKey = (a, b) => {
    const va = SORTERS[key](a), vb = SORTERS[key](b);
    if (va == null || vb == null) return (va == null) - (vb == null); // missing values always last
    const c = typeof va === "string" ? va.localeCompare(vb) : va - vb;
    return c * dir || a.id - b.id;
  };
  // a query typed with the Korean keyboard layout is also tried as the English letters it would have been
  // (from the raw text: NFKC in norm() turns standalone jamo like ㅗ into a different code block)
  const raw = $("spInput").value;
  const qk = /[\u3131-\u3163\uac00-\ud7a3]/.test(raw) ? norm(hangulToQwerty(raw)) : "";
  const rankOf = (s, q, qr) => {
    const keys = [s._en, s._jp, s._pr, s._ko];
    if (qr && s._ro.startsWith(qr)) return 0;
    // romaji found mid-reading ranks below real title matches ("rain" shouldn't beat Rain and Petra)
    return keys.some((k) => k.startsWith(q)) ? 0 : keys.some((k) => k.includes(q)) ? 1 : qr && s._ro.includes(qr) ? 2 : -1;
  };
  let ranked = list.map((s) => ({ s, rank: 0 }));
  if (q) {
    ranked = ranked
      .map(({ s }) => {
        const r1 = rankOf(s, q, qr);
        // keyboard-swapped matches rank just after direct matches
        const r2 = qk ? rankOf(s, qk, romajiKey(qk)) : -1;
        return { s, rank: r1 >= 0 ? r1 : r2 >= 0 ? r2 + 0.5 : -1 };
      })
      .filter((x) => x.rank >= 0);
  }
  // with a query and name sort, best matches come first; any other sort is applied as-is
  ranked.sort((a, b) => (key === "name" ? a.rank - b.rank : 0) || byKey(a.s, b.s));
  list = ranked.map((x) => x.s);
  state.resultsList = list;
  state.activeIdx = Math.max(0, list.findIndex((s) => !guessed.has(s.id)));
  $("results").innerHTML = list.length
    ? list
        .map((s, i) => {
          const sub = subTitleOf(s);
          const dots = s.groups.map((g) => `<span class="dot" style="background:${GROUPS[g]?.color}"></span>`).join("");
          // no title attribute: in grid view the name pops up instantly on hover (CSS) instead of a delayed tooltip
          return `<li data-id="${s.id}" class="${guessed.has(s.id) ? "guessed" : ""} ${i === state.activeIdx ? "active" : ""} ${state.favPick && favs.has(s.id) ? "fav-sel" : ""}">
            <img loading="lazy" src="${jacketUrl(s)}" alt="" /><span class="gname">${esc(titleOf(s))}</span>
            <div class="meta"><div class="t">${esc(titleOf(s))}</div>
            <div class="g">${dots}${esc(groupNames(s))}${sub ? " · " + esc(sub) : ""}</div></div></li>`;
        })
        .join("")
    : `<li class="empty">${t("noSongs")}</li>`;
  $("results").scrollTop = 0;
  $("results").classList.remove("kbd");
}

function moveActive(d) {
  const items = [...$("results").querySelectorAll("li[data-id]")];
  if (!items.length) return;
  let i = state.activeIdx;
  do { i = (i + d + items.length) % items.length; } while (items[i].classList.contains("guessed") && i !== state.activeIdx);
  items[state.activeIdx]?.classList.remove("active");
  items[i].classList.add("active");
  items[i].scrollIntoView({ block: "nearest" });
  state.activeIdx = i;
  $("results").classList.add("kbd"); // grid view only marks the selected jacket once the arrow keys are used
}

function submitActive() {
  const s = state.resultsList[state.activeIdx];
  if (state.favPick) { if (s) setFav(s.id, !favs.has(s.id)); return; }
  if (s && $("spInput").value.trim()) guess(s.id);
}

/* ---------- result panel ---------- */
// dates are shown as the Japan calendar day. Songs that were in the game at launch carry a 2019
// placeholder date, so those show the JP launch day instead.
const JP_LAUNCH = Date.UTC(2020, 8, 29, 15); // 2020-09-30 00:00 JST
const fmtDate = (ms, inGame = false) =>
  new Date((inGame ? Math.max(ms, JP_LAUNCH) : ms) + 9 * 3600e3).toISOString().slice(0, 10);

const resBlock = (i) => $("resSongs").querySelector(`.res-song[data-i="${i}"]`);
const PLAY_ICONS = `<svg class="ic-play" viewBox="0 0 24 24"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>
  <svg class="ic-stop" viewBox="0 0 24 24"><path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;

function resultStatusText() {
  const max = steps().length;
  if (state.tracks.length > 1)
    return state.won ? t("wonDouble", { n: state.attempt + 1, max }) : t("lostDouble", { k: state.tracks.filter((tr) => tr.solved).length, n: state.tracks.length });
  return state.won ? t("won", { n: state.attempt + 1, max }) : t("lost");
}

function showResult() {
  $("resSongs").onscroll = null;
  const heard = unlocked();
  const dbl = state.tracks.length > 1;
  $("resSongs").className = "res-songs" + (dbl ? " double" : "");
  $("resSongs").innerHTML = state.tracks
    .map((tr, i) => `<div class="res-song ${dbl ? (tr.solved ? "solved" : "missed") : ""}" data-i="${i}">
        <div class="res-head"><h2 class="res-title"></h2><p class="res-group"></p></div>
        <div class="res-jacket fav-wrap"><img src="${jacketUrl(tr.song)}" alt="Jacket" />
          <button class="fav-heart ${favs.has(tr.song.id) ? "on" : ""}" type="button" data-id="${tr.song.id}" title="${esc(t("favToggle"))}">${HEART}</button></div>
        <p class="res-dates">${fmtDate(tr.song.releasedAt)} : ${fmtDate(tr.song.publishedAt, true)}</p>
        <div class="res-player">
          <div class="seek">
            <div class="seek-mute ms"></div><div class="seek-mute me"></div>
            <div class="seek-heard"></div><div class="seek-knob"></div>
          </div>
          <div class="seek-times"><span class="cur">0:00</span><span>${fmt(tr.buffer.duration)}</span></div>
          <button class="icon-btn round res-play" aria-label="Play">${PLAY_ICONS}</button>
        </div>
      </div>`)
    .join("");
  state.tracks.forEach((tr, i) => {
    const b = resBlock(i), dur = tr.buffer.duration, pct = (x) => (x / dur) * 100 + "%";
    // grey out the silent intro/outro, yellow for the part that was heard
    Object.assign(b.querySelector(".ms").style, { left: "0", width: pct(tr.bounds.first) });
    Object.assign(b.querySelector(".me").style, { left: pct(tr.bounds.last), width: pct(dur - tr.bounds.last) });
    Object.assign(b.querySelector(".seek-heard").style, { left: pct(tr.clipStart), width: pct(heard) });
    tr.pos = tr.clipStart;
    renderSeek(i);
  });
  updateResultText();
  renderResLife();
  $("resultOverlay").hidden = false;
  $("resSongs").querySelectorAll(".fav-heart.on").forEach(favBounce);
  playFull(0);
}

function updateResultText() {
  $("resStatus").textContent = resultStatusText();
  $("resStatus").className = "res-status" + (state.won ? "" : " lost");
  const dbl = state.tracks.length > 1;
  state.tracks.forEach((tr, i) => {
    const b = resBlock(i);
    if (!b) return;
    b.querySelector(".res-title").textContent = (dbl ? (tr.solved ? "✓ " : "✗ ") : "") + titleOf(tr.song);
    b.querySelector(".res-group").textContent = [subTitleOf(tr.song), groupNames(tr.song)].filter(Boolean).join(" · ");
    // original release : added to game (labels only on hover)
    b.querySelector(".res-dates").title = `${t("dateOrig")} : ${t("dateGame")}`;
  });
}

function renderResLife() {
  const el = $("resLife");
  el.hidden = !(state.mode === "survival" && state.lastDelta);
  if (el.hidden) return;
  const { before, delta } = state.lastDelta;
  const after = Math.max(0, before + delta);
  const sign = delta > 0 ? `<span class="pos">+${delta}</span>` : delta < 0 ? `<span class="neg">${delta}</span>` : "±0";
  const over = !runActive();
  el.className = "res-life" + (over ? " over" : "");
  el.innerHTML = `LIFE ${before} → ${after} (${sign})` + (over ? `<br>${esc(t("runOver", { n: state.run.songs }))}` : "");
}

function renderSeek(i = fullPlayer.idx) {
  const tr = state.tracks[i], b = resBlock(i);
  if (!tr || !b) return;
  const p = currentFullPos(i);
  const knob = b.querySelector(".seek-knob");
  knob.style.left = (p / tr.buffer.duration) * 100 + "%";
  // knob turns yellow while playback is inside the part the player heard
  knob.classList.toggle("in-heard", p >= tr.clipStart && p <= tr.clipStart + unlocked());
  b.querySelector(".cur").textContent = fmt(p);
}

/* ---------- stats ---------- */
// Two stacked bars: songs you got right (split by the try you got them on, fast to slow) and songs you missed.
// Both bars share one scale, so their lengths compare directly.
const TRY_COLORS = ["#4fd6ff", "#3aa6ff", "#3b6cf0", "#5b55e6", "#7d5ff0", "#a77df7"];
function renderDist(el, st, steps) {
  const wins = st.dist.reduce((a, b) => a + b, 0);
  const scale = Math.max(1, wins, st.fails);
  const segs = st.dist
    .map((n, i) => (n ? `<span class="seg" style="flex:${n};background:${TRY_COLORS[i]}" title="${steps[i]}s: ${n}">${n}</span>` : ""))
    .join("");
  el.innerHTML = `
    <div class="dist-row"><span class="lbl">✓</span>
      <div class="track"><div class="stack" style="width:${(wins / scale) * 100}%">${segs}</div></div><b class="tot">${wins}</b></div>
    <div class="dist-row"><span class="lbl">✗</span>
      <div class="track"><div class="stack" style="width:${(st.fails / scale) * 100}%">${st.fails ? `<span class="seg x" style="flex:1">${st.fails}</span>` : ""}</div></div><b class="tot">${st.fails}</b></div>
    <div class="dist-legend">${steps.map((s, i) => `<span><i style="background:${TRY_COLORS[i]}"></i>${s}s</span>`).join("")}</div>`;
}

function showStats() {
  const st = loadJSON(LS.stats, { played: 0, wins: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0], fails: 0 });
  const pct = st.played ? Math.round((st.wins / st.played) * 100) : 0;
  $("statNums").innerHTML = [[t("played"), st.played], [t("winPct"), pct], [t("streak"), st.streak], [t("best"), st.best]]
    .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
  renderDist($("dist"), st, STEPS_NORMAL);
  const sv = loadJSON(LS.survival, { runs: 0, best: 0, total: 0 });
  const avg = sv.runs ? (sv.total / sv.runs).toFixed(1) : 0;
  $("survNums").innerHTML = [[t("runs"), sv.runs], [t("bestRun"), sv.best], [t("avgRun"), avg]]
    .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
  const dt = loadJSON(LS.statsDouble, { played: 0, wins: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0], fails: 0 });
  const dpct = dt.played ? Math.round((dt.wins / dt.played) * 100) : 0;
  $("dblNums").innerHTML = [[t("played"), dt.played], [t("winPct"), dpct], [t("streak"), dt.streak], [t("best"), dt.best]]
    .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
  // Fuse: "normal / hard" in each cell
  const [fn, fh] = [LS.fuse, LS.fuseHard].map((key) => {
    const fs = loadJSON(key, { runs: 0, best: 0, total: 0 });
    return [fs.runs, fs.best, fs.runs ? (fs.total / fs.runs).toFixed(1) : 0];
  });
  const rs = loadJSON(LS.radio, { songs: 0, best: 0, seconds: 0 });
  const hm = (sec) => { const m = Math.floor(sec / 60); return m >= 60 ? `${Math.floor(m / 60)}h\u00a0${m % 60}m` : m ? `${m}m` : `${Math.floor(sec)}s`; };
  // listening time: this session (only while in Radio) / all time
  const sess = state.mode === "radio" && radio.sessionSec >= 1 ? hm(radio.sessionSec) : "-";
  $("radioNums").innerHTML = [[t("radioSongs"), rs.songs], [t("radioBest"), rs.best],
    [t("radioTime"), `${sess}<i class="fz-sep">/</i><wbr>${hm(rs.seconds)}`]]
    .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
  $("fuseNums").innerHTML = [t("runs"), t("bestRun"), t("avgRun")]
    .map((l, i) => `<div><b>${fn[i]}<i class="fz-sep">/</i><em class="fz-hard">${fh[i]}</em></b><span>${l}</span></div>`).join("");
  $("statsOverlay").hidden = false;
  lyricsCount(state.songs.map((s) => s.id)).then(({ ready, check, total }) => {
    const p = total ? Math.floor((ready / total) * 1000) / 10 : 0; // (rounded down: 100% only when it's all of them)
    $("lyrNums").innerHTML = [[t("lyrReady"), `${ready}<i class="fz-sep">/</i>${total}`], [t("lyrDone"), p + "%"], [t("lyrCheck"), check]]
      .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
  });
}

function closeOverlay(id) {
  $(id).hidden = true;
  if (id === "searchOverlay" && state.favPick) setFavPick(false);
  if (id === "resultOverlay") { stopFull(); if ($("fgTip")) $("fgTip").hidden = true; }
}

/* ---------- events ---------- */
function bind() {
  $("playBtn").onclick = () => (clipPlayer.srcs.length ? stopClip() : playClip(0, unlocked()));
  $("timebar").onclick = (e) => {
    if (!ready()) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * maxT();
    const u = unlocked();
    if (t < u - 0.05) playClip(Math.max(0, t), u);
  };
  $("skipBtn").onclick = skip;
  $("searchInput").onfocus = openSearch;
  $("searchInput").onclick = openSearch;
  $("spInput").oninput = renderResults;
  $("spInput").onkeydown = (e) => {
    const row = state.view === "grid" ? 4 : 1;
    if (e.key === "ArrowDown") { e.preventDefault(); moveActive(row); }
    else if (e.key === "ArrowUp") { e.preventDefault(); moveActive(-row); }
    else if (state.view === "grid" && e.key === "ArrowRight" && e.target.selectionStart === e.target.value.length) { e.preventDefault(); moveActive(1); }
    else if (state.view === "grid" && e.key === "ArrowLeft" && e.target.selectionStart === 0) { e.preventDefault(); moveActive(-1); }
    else if (e.key === "Enter") submitActive();
    else if (e.key === "Escape") closeOverlay("searchOverlay");
  };
  $("spClose").onclick = () => closeOverlay("searchOverlay"); // X only closes; Enter or a click on a song picks it
  $("sortKey").onchange = () => {
    state.sort.key = $("sortKey").value;
    localStorage.setItem(LS.sort, JSON.stringify(state.sort));
    renderResults(); $("spInput").focus();
  };
  $("sortDir").onclick = () => {
    state.sort.dir *= -1;
    localStorage.setItem(LS.sort, JSON.stringify(state.sort));
    renderResults(); $("spInput").focus();
  };
  for (const b of [$("viewList"), $("viewGrid")]) {
    b.onclick = () => {
      state.view = b.dataset.view;
      localStorage.setItem(LS.view, state.view);
      renderResults(); $("spInput").focus();
    };
  }
  // unit filter: one unit at a time (pressing the selected one again shows all). Reacts on press, so a
  // press that drifts off the button before release still counts.
  $("groupFilters").onpointerdown = (e) => {
    const b = e.target.closest("[data-g]");
    if (!b || b.disabled || e.button !== 0) return;
    e.preventDefault(); // keep focus in the search box
    const g = b.dataset.g, f = activeFilters();
    const next = new Set(f.has(g) ? [] : [g]);
    if (state.favPick) state.favFilters = next; else state.filters = next;
    renderFilters(); renderResults(); $("spInput").focus();
  };
  $("results").onmousemove = () => $("results").classList.remove("kbd");
  $("results").onclick = (e) => {
    const li = e.target.closest("li[data-id]");
    if (!li || li.classList.contains("guessed")) return;
    if (state.favPick) { setFav(+li.dataset.id, !favs.has(+li.dataset.id)); $("spInput").focus(); }
    else guess(+li.dataset.id);
  };

  // result screen: each song has its own play button and seek bar
  $("resSongs").onclick = (e) => {
    const b = e.target.closest(".res-song");
    if (!b) return;
    const i = +b.dataset.i, tr = state.tracks[i];
    if (e.target.closest(".fav-heart")) favClick(e.target.closest(".fav-heart"));
    else if (e.target.closest(".res-play")) {
      if (fullPlayer.src && fullPlayer.idx === i) stopFull();
      else playFull(i);
    } else if (e.target.closest(".seek")) {
      const r = e.target.closest(".seek").getBoundingClientRect();
      const wasPlaying = !!fullPlayer.src && fullPlayer.idx === i;
      stopFull();
      tr.pos = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * tr.buffer.duration;
      renderSeek(i);
      if (wasPlaying) playFull(i);
    }
  };
  $("nextBtn").onclick = () => newGame();
  // volume: click mutes/unmutes (does nothing when the slider is at 0); hover shows the slider
  $("volBtn").onclick = () => { if (vol.level > 0) { vol.muted = !vol.muted; applyVolume(); } };
  $("volRange").oninput = (e) => { vol.level = e.target.value / 100; vol.muted = false; applyVolume(); };
  applyVolume();
  // Fuse: click a choice (or press 1-4)
  $("fuseChoices").onclick = (e) => {
    const b = e.target.closest("button[data-id]");
    if (b && !b.disabled) fuseChoose(+b.dataset.id);
  };
  // Radio controls
  $("radioPlay").onclick = radioToggle;
  $("radioNext").onclick = () => startRadio();
  $("radioRepeat").onclick = () => setRadioRepeat(!radio.repeat);
  $("radioPick").onclick = () => { $("searchInput").value = ""; openSearch(); };
  $("radioFavPick").onclick = openFavPick;
  // narrowest screens: the menu button (three lines) drops the blue buttons down; picking one, or a
  // press anywhere else, closes it
  $("menuBtn").onclick = () => $("menuWrap").classList.toggle("open");
  $("menuWrap").querySelector(".pill").addEventListener("click", (e) => { if (e.target.closest("button")) $("menuWrap").classList.remove("open"); });
  addEventListener("pointerdown", (e) => { if (!e.target.closest("#menuWrap")) $("menuWrap").classList.remove("open"); }, true);
  $("radioFold").onclick = () => (shut.on ? radioOpen() : radioShut());
  $("radioFav").innerHTML = HEART;
  $("radioFav").onclick = () => favClick($("radioFav"));
  // Radio's progress bar: pressing does nothing yet. Dragging moves the knob (and time) with the
  // pointer while the song plays on; if it ends meanwhile it just goes quiet (no next song). Letting
  // go, moved or not, puts the song there (and plays it, if it was playing). So the very start is
  // easy to reach: drag past the left end and let go.
  const seekAt = (e) => {
    const r = $("radioSeek").getBoundingClientRect(), { first, last } = radio.cur.bounds;
    return first + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (last - first);
  };
  const seekBar = $("radioSeek");
  seekBar.addEventListener("pointerdown", (e) => {
    if (!radio.cur || radio.drag || e.button !== 0) return;
    e.preventDefault();
    try { seekBar.setPointerCapture(e.pointerId); } catch {} // keeps following outside the bar
    // pressed in the second between two songs: as if it ended while held (the next song waits)
    const ended = !radio.playing && radio.pos >= radio.cur.bounds.last - 0.05;
    if (ended) clearTimeout(radio.gapTimer);
    radio.drag = { id: e.pointerId, token: radio.token, pos: null, ended, x: e.clientX, y: e.clientY };
  });
  seekBar.addEventListener("pointermove", (e) => {
    const d = radio.drag;
    if (!d || d.id !== e.pointerId || d.token !== radio.token) return;
    // a hand never presses perfectly still: it only counts as dragging once it has moved a little
    if (d.pos == null && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    d.pos = seekAt(e);
    renderRadioSeek();
  });
  seekBar.addEventListener("pointerup", (e) => {
    const d = radio.drag;
    if (!d || d.id !== e.pointerId) return;
    radio.drag = null;
    if (d.token !== radio.token || !radio.cur) return renderRadioSeek(); // another song started meanwhile
    radioSeekTo(seekAt(e), d.ended);
  });
  // the press was taken away (not let go): nothing moves; a song that ended meanwhile goes on to the next
  seekBar.addEventListener("pointercancel", (e) => {
    const d = radio.drag;
    if (!d || d.id !== e.pointerId) return;
    radio.drag = null;
    renderRadioSeek();
    if (d.ended && d.token === radio.token) startRadio();
  });
  // the widget doesn't ask once the round is over (its popups would get in the way); mid-round it still does
  const askLeave = () => !(document.documentElement.classList.contains("widget") && state.over);
  $("newGameBtn").onclick = () => {
    if (state.mode === "survival" && runActive() && (state.run.songs > 0 || state.over) && askLeave()) {
      if (!confirm(t("confirmNewRun"))) return;
    }
    if (state.mode === "survival" && runActive()) {
      if (state.run.songs > 0) endRun(); // giving up ends the run; it still counts in the stats
      state.run = null;
      saveRun();
    }
    newGame();
  };
  $("modeBtn").onclick = () => { $("modeOverlay").hidden = false; };
  $("modeCards").onclick = (e) => {
    const m = e.target.closest("[data-mode]")?.dataset.mode;
    if (!m) return;
    if (m !== state.mode && state.mode === "survival" && runActive() && state.run.songs > 0 && askLeave() && !confirm(t("confirmSwitch"))) return;
    setMode(m);
    presetFilters();
    renderUnitPick();
    closeOverlay("modeOverlay");
  };
  // unit picker on the mode tag: hover shows it (like the volume slider); a click/tap toggles it
  const closeUnits = () => { $("tagWrap").classList.remove("open"); $("tagWrap").classList.add("shut"); };
  $("modeTag").onclick = () => {
    if (!$("tagWrap").classList.contains("pickable")) return;
    const open = !$("tagWrap").classList.contains("open");
    $("tagWrap").classList.toggle("open", open);
    $("tagWrap").classList.toggle("shut", !open);
  };
  $("tagWrap").onmouseleave = () => $("tagWrap").classList.remove("shut"); // hover works again next time
  // narrow layout: the menu spans the top bar but starts right under the mode tag, not under the
  // buttons that wrapped to a second row, so the pointer gets from the tag onto it quickly
  const placeUnits = () => {
    const bar = $("tagWrap").closest(".topbar").getBoundingClientRect(), tag = $("modeTag").getBoundingClientRect();
    const k = bar.height / ($("tagWrap").closest(".topbar").offsetHeight || 1); // the widget's zoom
    $("tagWrap").style.setProperty("--pop-top", (tag.bottom - bar.top) / k + "px");
  };
  $("tagWrap").addEventListener("pointerenter", placeUnits);
  $("modeTag").addEventListener("pointerdown", placeUnits);
  document.addEventListener("pointerdown", (e) => { if (!$("tagWrap").contains(e.target)) $("tagWrap").classList.remove("open"); });
  $("unitRow").onclick = (e) => {
    const u = e.target.closest("[data-unit]")?.dataset.unit;
    if (!u) return;
    closeUnits();
    document.activeElement?.blur();
    setUnit(u);
    renderUnitPick();
  };
  $("statsBtn").onclick = showStats;
  $("resetStats").onclick = () => { if (confirm(t("confirmReset"))) { localStorage.removeItem(LS.stats); localStorage.removeItem(LS.survival); localStorage.removeItem(LS.statsDouble); localStorage.removeItem(LS.fuse); localStorage.removeItem(LS.fuseHard); localStorage.removeItem(LS.radio); showStats(); } };
  const toggleDebug = () => { if (!CAN_DEBUG) return; localStorage.setItem(LS.debug, debugOn() ? "0" : "1"); renderDebug(); };
  $("debugBtn").onclick = toggleDebug;
  addEventListener("toggledebug", toggleDebug); // (the widget's right-click menu)
  $("debugReload").onclick = debugReload;
  $("debugCheck").onclick = debugNext;
  $("debugTag").onchange = debugTag;
  $("debugFlag").onclick = debugFlagged;
  renderDebug();
  const redraw = () => { // everything with words or song titles on it
    render();
    if (!$("statsOverlay").hidden) showStats();
    if (!$("searchOverlay").hidden) renderResults();
    renderUnitPick();
    if (!$("resultOverlay").hidden) {
      if (isFuse()) showFuseResult();
      else { updateResultText(); renderResLife(); }
    }
    if (isFuse()) { renderFuseClock(); if (fuse.choices.length) renderFuseChoices(); }
    if (state.mode === "radio") renderRadio();
  };
  $("langBtn").onclick = () => {
    state.lang = LANGS[(LANGS.indexOf(state.lang) + 1) % LANGS.length];
    localStorage.setItem(LS.lang, state.lang);
    applyStaticText();
    renderDebug();
    redraw();
    lyricsLang();
  };
  addEventListener("jptitles", () => { if (state.songs.length) redraw(); }); // (not loaded yet: they're drawn right the first time)

  // close overlays by clicking the backdrop / close buttons
  // (a press that starts inside the popup and is let go over the backdrop, e.g. a drag, doesn't count).
  // Not the end screen: closing it left the game stuck with no way on but New Game; » is the way on.
  for (const id of ["searchOverlay", "statsOverlay", "modeOverlay"]) {
    let downOnBackdrop = false;
    $(id).addEventListener("pointerdown", (e) => { downOnBackdrop = e.target.id === id; });
    $(id).addEventListener("click", (e) => { if (e.target.id === id && downOnBackdrop) closeOverlay(id); downOnBackdrop = false; });
  }
  document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => closeOverlay(b.dataset.close)));
  initLyrics({ $, esc, lang: () => state.lang, pos: radioPos, cur: () => radio.cur });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") ["searchOverlay", "statsOverlay", "modeOverlay"].forEach(closeOverlay);
    const overlayOpen = ["searchOverlay", "statsOverlay", "modeOverlay", "resultOverlay"].some((id) => !$(id).hidden);
    if (isFuse() && !overlayOpen && /^[1-4]$/.test(e.key)) $("fuseChoices").querySelectorAll("button")[+e.key - 1]?.click();
  });
}

/* ---------- server connection ---------- */
// server.py shuts itself down once every game tab is closed. The tab keeps one connection open
// to /__live; the browser drops it when the tab closes, so no timers are involved and an idle or
// background tab never counts as closed. Under any other server the check fails and this does nothing.
// Closing (or reloading) the tab sends a bye so the server can tell a real close from a dropped
// connection. If the connection can't be restored for a while, a banner says the server is off.
async function startHeartbeat() {
  const ok = await fetch("__ping", { cache: "no-store" }).then((r) => r.status === 204).catch(() => false);
  if (!ok) return;
  let es, lostTimer;
  const connect = () => {
    es = new EventSource("__live");
    es.onopen = () => { clearTimeout(lostTimer); lostTimer = null; $("serverGone").hidden = true; };
    es.onerror = () => {
      if (!lostTimer) lostTimer = setTimeout(() => { $("serverGone").hidden = false; }, 8000);
      if (es.readyState === EventSource.CLOSED) setTimeout(connect, 3000); // the browser gave up: retry ourselves
    };
  };
  connect();
  // a tab the browser put to sleep may come back with a dead connection
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && es.readyState === EventSource.CLOSED) connect();
  });
  addEventListener("pagehide", () => navigator.sendBeacon("__bye"));
}

/* ---------- background lanes ---------- */
// Samples the left edge curve (#laneEdgeL), mirrors it for the right edge,
// and draws the lane area, lane dividers and a judgement bar between them.
const LANES = 6;
const JUDGE_Y = 90;
function drawLanes() {
  const edge = $("laneEdgeL");
  const len = edge.getTotalLength();
  const left = [];
  for (let i = 0; i <= 120; i++) {
    const p = edge.getPointAtLength((len * i) / 120);
    left.push([p.x, p.y]);
  }
  const xAt = (pts, y) => { // edge x at height y (edge is monotonic in y)
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (y <= y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0 || 1);
    }
    return pts.at(-1)[0];
  };
  const line = (pts) => "M" + pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" L");
  const right = left.map(([x, y]) => [100 - x, y]);
  $("laneEdgeLeft").setAttribute("d", line(left));
  $("laneEdgeRight").setAttribute("d", line(right));
  $("laneArea").setAttribute("d", line([...left, ...right.slice().reverse()]) + " Z");
  let dividers = "";
  for (let k = 1; k < LANES; k++) {
    const pts = left.map(([x, y]) => [x + (100 - 2 * x) * (k / LANES), y]);
    dividers += `<path class="lane-div${k === LANES / 2 ? " mid" : ""}" d="${line(pts)}" />`;
  }
  $("laneDividers").innerHTML = dividers;
  const jx = xAt(left, JUDGE_Y);
  $("laneJudge").setAttribute("d", `M${jx},${JUDGE_Y} L${100 - jx},${JUDGE_Y}`);
}

/* ---------- side bars (desktop only) ---------- */
// Horizontal bars stacked down both sides of the screen, growing in from the screen edges toward the
// card with the music. Bass sits in the middle, treble toward the top and bottom.
// Kept cheap: two canvases that only cover the empty side strips (never behind the card, whose
// blurred background would otherwise have to be redrawn every frame), no glow, no layout reads per
// frame, and nothing drawn once the bars have settled.
const FRAME_MS = 1000 / 30 - 2; // animation frame budget: ~30 fps (a little slack so 60 Hz screens hit every other frame)
const VIZ_MEDIA = matchMedia("(min-width: 1100px) and (hover: hover) and (pointer: fine)");
const VIZ_BANDS = 18; // per half: 18 up from the middle, 18 down
let vizOn = false;
function startViz() {
  if (vizOn) return;
  vizOn = true;
  // Each bar is a plain element that only slides sideways (transform), so the GPU just moves it:
  // nothing is repainted or re-uploaded per frame (full-height canvases had to be, 30 times a second).
  const strips = [$("vizL"), $("vizR")];
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const level = new Float32Array(VIZ_BANDS);
  const shown = new Float32Array(VIZ_BANDS).fill(-1); // last length written per band (px)
  const hz = audioCtx().sampleRate / analyser.fftSize;
  const edges = Array.from({ length: VIZ_BANDS + 1 }, (_, i) => Math.max(1, Math.round((40 * (12000 / 40) ** (i / VIZ_BANDS)) / hz)));
  let W = 0, th = 3, show = false, bars = []; // bars[b] = the 4 elements of band b (2 per side)
  const fit = () => {
    const card = $("game").getBoundingClientRect();
    W = Math.floor(card.left - 18); // strip from the screen edge to just short of the card
    const H = innerHeight;
    show = VIZ_MEDIA.matches && W >= 120;
    const slot = H / (VIZ_BANDS * 2), cy = H / 2;
    th = Math.max(3, slot * 0.5);
    bars = Array.from({ length: VIZ_BANDS }, () => []);
    strips.forEach((st) => {
      st.hidden = !show;
      st.style.width = W + "px";
      st.innerHTML = "";
      if (!show) return;
      for (let b = 0; b < VIZ_BANDS; b++)
        for (const y of [cy - (b + 0.5) * slot, cy + (b + 0.5) * slot]) {
          const el = document.createElement("i");
          // full-length bar parked just off the screen edge; sliding it right by len shows len px of it
          el.style.cssText = `top:${(y - th / 2).toFixed(1)}px;height:${th.toFixed(1)}px;width:${W + th}px;left:${-(W + th)}px;transform:translate3d(0,0,0)`;
          st.appendChild(el);
          bars[b].push(el);
        }
    });
    shown.fill(-1);
  };
  addEventListener("resize", fit);
  VIZ_MEDIA.addEventListener("change", fit);
  new ResizeObserver(fit).observe($("game"));
  fit();
  let last = -1e9;
  const frame = (now = performance.now()) => {
    requestAnimationFrame(frame);
    if (!show || document.hidden || now - last < FRAME_MS) return; // 30 fps, also on 120/144 Hz screens
    last = now;
    analyser.getByteFrequencyData(bins);
    for (let b = 0; b < VIZ_BANDS; b++) {
      let sum = 0, n = 0;
      for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) { sum += bins[k] ?? 0; n++; }
      const v = Math.pow(sum / n / 255, 1.6) * (1 + (b / VIZ_BANDS) * 0.8); // lift the quieter highs a little
      level[b] = v > level[b] ? v : level[b] * 0.9 + v * 0.1; // jump up fast, fall back slowly
      // how far the bar's rounded tip reaches into the strip: 0 = fully off-screen (silent),
      // W = the strip's inner edge, so the round tip is never cut off by the strip
      let len = Math.round(Math.min(1, level[b]) * W);
      if (len < th / 2) len = 0; // less than the round tip would show as a sliver: hide it

      if (len === shown[b]) continue; // unchanged: don't touch it
      shown[b] = len;
      for (const el of bars[b]) el.style.transform = `translate3d(${len}px,0,0)`;
    }
  };
  frame();
}

/* ---------- version ---------- */
// major . features & game modes . bug fixes & patches
const VERSION = "1.24.1";
// 1.3.0  English UI text and song titles refined
// 1.3.1  Radio: song picker closes with an X
// 1.3.2  Song picker closes with an X in every mode
// 1.3.3  Popup close buttons no longer show two overlapping X's
// 1.3.4  Fuse renamed in Korean/Japanese: 전광석화 / 電光石火
// 1.3.5  Lower GPU use: no blur behind the card/popups, cached background, 30 fps animations
// 1.3.6  Side bars: round tips no longer cut off at full length, fully hidden when silent
// 1.3.7  Radio stats: listening time no longer overflows past an hour
// 1.4.0  Opens in Radio (All); start.bat downloads missing songs itself (download.bat removed)
// 1.5.0  Desktop widget (widget.bat): just the card, draggable, right-click settings, outward side bars
// 1.5.1  Widget: see-through background, no scrollbar, no freezing, always loads the latest files
// 1.5.2  Widget: clickable again (window cut to the card's shape instead of a see-through colour), opens in front
// 1.6.0  Widget: edges stretch the card (tighter layout, text never shrinks), popups grow the widget instead of scrolling,
//        settings menu keeps one size, exact dragging at any size, Reset size, hard minimum size
// 1.7.0  Fuse countdown jingle (JUMPIN' OVER !); widget: corners stretch freely, Ctrl+scroll zooms,
//        pictures stop growing at the card's sides, the countdown is never cut off
// 1.7.1  Widget: no instruction text on the resize box
// 1.8.0  Fuse: countdown theme at 0.4x speed; normal Fuse gets harder at 10/20/30 right answers
//        (+4s/3s wait, +3s/2s, +2s/2s) with a red DIFFICULTY label, marked on the result graph
// 1.8.1  Widget: on a narrow card, Fuse choices show the title and unit under the picture
// 1.9.0  Hard Fuse gets harder too: at 10 right answers +2s/1s wait, at 20 +1s/1s
// 1.9.1  Widget: the volume slider closes when you click elsewhere on the card
// 1.10.0 Radio: changing units keeps the playing and next songs when they're in the new unit
// 1.10.1 Widget: a taller card gets more side bars instead of thicker ones
// 1.10.2 Volume slider and unit menu open only when hovering their buttons, not the space under them
// 1.11.0 Korean song titles checked against namu.wiki (90 changed); titles in Latin letters stay as they are in Korean;
//        the song list is re-checked on every load, so updates never show stale titles
// 1.11.1 Radio: switching back to All updates the mode tag; All is a round "A" like the unit icons
// 1.12.0 Radio favorites: Favorites unit, a heart button to pick favorite songs, a heart on the jacket;
//        the Heardle result screen can favorite too and loops from the heard part; unit menu sits closer
// 1.12.1 Narrow layout: the unit menu opens right under the mode tag; hearts look centred in their circles
// 1.13.0 The widget as one .exe (widget_app.py, scripts/build-exe.bat): no Python needed; songs and jackets download next to it
// 1.14.0 Widget: Glass skin and CD jacket (right-click menu); the menu opens inside the window (no more
//        shaking on a narrow widget); the widget no longer creeps 1px left each time it opens
// 1.15.0 Widget: Glass fills the card half see-through and text has no white box behind it; CD jacket keeps more of the picture (white margin),
//        can be dragged and flicked, and its heart sits on the rim (reachable in Glass)
// 1.15.1 Widget: CD jacket's white margin is thinner (about 1/17 of the disc)
// 1.15.2 Widget: CD and Glass use far less CPU (spinning and the colour edge are run by the compositor);
//        with Glass + always on top, right-clicking the see-through middle after using another
//        screen left the menu unclickable
// 1.15.3 Widget: CD jacket is centred on the end screen (Endless etc.); its white margin is 1/32 of the jacket
// 1.15.4 Widget: in Glass the progress bar's knob is filled in, not just an outline
// 1.15.5 The end screen no longer closes on a click outside it (that left the game stuck); in the widget,
//        New Game / another mode after a finished Survival round doesn't ask first
// 1.15.6 scripts/download.py (start.bat, widget.bat) also downloads missing jackets, not just songs
// 1.16.0 Radio can fold away: ^ under the song slides it up into the top bar, v there brings it back; folded, each new song's jacket and details come out and go back in like a CD
// 1.16.1 Radio's fold button sits at the card's bottom (^ / v, also when folded); widget: folding starts from a stretched card's real height, no side bars while folding or folded, unit and volume pop-ups aren't cut off when folded; in Glass, Radio's parts no longer show over the top bar while folding
// 1.16.2 On a narrow screen (or widget) the mode tag shows only the unit's icon, not the mode's name; the tag's little arrow is gone
// 1.17.0 Narrowest screens / widget: the top bar stays on one line; no language button, and New Game, Game mode and Stats move into a menu (three lines) that drops down
// 1.17.1 Widget: resizing while Radio is folded is taken into account, so unfolding opens straight to the right size (no jump at the end)
// 1.17.2 Radio's progress bar: press, drag (the song plays on; if it ends it waits quietly) and let go to move the song there
// 1.17.3 Radio's progress bar fills in blue up to the knob; a press only becomes a drag once the pointer moves a little
// 1.18.0 Widget: no largest size any more; on a big card the pictures (also in the song list) grow with it, and the text and buttons go one step bigger
// 1.19.0 Radio: lyrics that follow the song (line before, now, next) in the singers' colours, with romaji / Hangul pronunciation; made in the new Lyrics editor
// 1.20.0 Lyrics: no editor any more; scripts/time-lyrics.py times them from the audio, all in data/lyrics.json; Radio says when a song has no lyrics or they need a check (click: they're right), Stats counts how many are ready
// 1.20.1 Lyrics: scripts/get-lyrics.py gets and times every song's; the romaji is compared between two wikis, and marked to check if it doesn't fit the kana
// 1.20.2 Lyrics: where the two wikis' romaji differ, the Vocaloid Lyrics Wiki's is used (was Sekaipedia's, which has typos)
// 1.20.3 Lyrics: get-lyrics.py no longer crashes on a wiki link with Japanese characters in it
// 1.20.4 Lyrics: time-lyrics.py splits songs with lots of words in a short time instead of failing to time them
// 1.20.5 Lyrics: songs sung in English get their lyrics too (the wiki has them in another column)
// 1.20.6 Lyrics: the wiki's styling code for furigana no longer ends up in the text
// 1.20.7 Lyrics: romaji inside single quotes is put into Hangul too
// 1.20.8 Lyrics: a list of loanwords with their own Korean spelling (konpurekkusu -> 콤플렉스)
// 1.21.0 Widget: right-click > Japanese titles only: songs show their original title in every language
// 1.21.1 Lyrics: picking a song from the list reads data/lyrics.json again, so edits show without a reload
// 1.21.2 The browser always checks for newer app files, so an update never mixes old and new ones
// 1.21.3 Lyrics: the list of loanwords has English too (kukkii -> cookie / 쿠키, konpurekkusu -> complex / 콤플렉스)
// 1.21.4 Lyrics: ん isn't spaced from the word before it any more (iru nda -> irunda, 이룬다)
// 1.21.5 Lyrics: the same for the small っ (da tte -> datte, 닷테)
// 1.21.6 Lyrics: in Korean, a っ with nothing before it is a tense letter (" tte -> 떼, was 읏테)
// 1.21.7 Lyrics: fikushon -> fiction / 픽션
// 1.22.0 Lyrics: katakana loanwords are shown as the word itself in English and Korean (data/loanwords.json, about 1,400 words)
// 1.22.1 Lyrics: the particles ga, wo, ni, to, no and wa are written onto the word before them (kimi ga -> kimiga, 키미가)
// 1.22.2 Lyrics: so are mo, de, na, ka, e, ya, shi, yo, da, ne, sa, ja, ze and zo
// 1.22.3 Lyrics: and the longer ones: kara, made, dake, desu, nante, kedo, darou... (sekai kara -> sekaikara)
// 1.23.0 Debug setting (Stats, or the widget's right-click menu): Radio shows the time in the audio file, front pause included, and a button that reads data/lyrics.json again
// 1.23.1 Debug: a button that jumps to the next lyric line marked "check": true (a second before it), and the song's ID
// 1.23.2 Radio: dragging the progress bar's knob leaves the blue line with the song, until you let go
// 1.23.3 Lyrics: a loanword right after a verb ending in katakana is found too (叫ベベベノム); romaji that had slipped a line in songs 145 and 505 put back; invisible characters from the wiki removed (nom + u -> nomu, 노무)
// 1.23.4 Lyrics: romaji that was on the wrong row, cut off or misspelt put right in 33 songs (data/lyrics.json)
// 1.24.0 Debug: each song's lyrics are tagged Check lyrics, Verified (takes the "check" marks out of data/lyrics.json) or Flagged, and a button goes to the next flagged song; outside debug Radio no longer says they need a check
// 1.24.1 The exe and the Android app have no debug mode; the exe has the lyrics packed in (data/lyrics.json next to it is used first)

/* ---------- boot ---------- */
async function init() {
  $("version").textContent = "v" + VERSION;
  drawLanes();
  applyStaticText();
  $("hint").textContent = t(state.hintKey);
  bind();
  presetFilters();
  renderUnitPick();
  // the game always opens in Radio, so a survival run left from last time is finished and counted
  if (state.run && state.run.hp > 0) {
    if (state.run.songs > 0) endRun();
    state.run = null;
    saveRun();
  }
  try {
    const songs = await (await fetch("data/songs.json", { cache: "no-cache" })).json();
    for (const s of songs) { s._en = norm(s.titleEn); s._jp = norm(s.title); s._pr = norm(s.pronunciation); s._ko = norm(s.titleKo); s._ro = romajiKey(kanaToRomaji(s.pronunciation)); }
    state.songs = songs;
    state.byId = new Map(songs.map((s) => [s.id, s]));
    // every song stays guessable, but only downloaded ones get picked as the answer
    const avail = await fetch("data/available.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    state.playable = avail ? avail.map((id) => state.byId.get(id)).filter(Boolean) : songs;
    if (!state.playable.length) { setLoading(true, "noAudio"); return; }
  } catch (e) {
    setLoading(true, "listFail");
    throw e;
  }
  newGame();
}
startHeartbeat();
init();
