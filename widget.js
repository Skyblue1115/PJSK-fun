// Desktop widget (widget.html, opened by widget.pyw): the game card in a frameless window.
// - drag anywhere on the card that isn't a control to move the window
// - right-click: version, resize, reset size, always on top, side bars, skins, Japanese titles only, debug, close (the menu stays one size)
// - resize: edges and corners stretch the card like any window (narrower/shorter packs it tighter);
//   Ctrl + mouse wheel zooms everything (never below the default size)
// - side bars grow outward from the card's left and right edges with the music
// - popups hang below the card when they're taller than it; the window grows to fit them
// - the window is cut to the shape of what's showing (card, bars, popups, menu), so the rest of it
//   is see-through and click-through: see shapeLoop()
// Window calls go to Python through window.pywebview.api; opened in a normal browser (for testing)
// they're ignored, so the page still works there.

const $ = (id) => document.getElementById(id);
const card = $("game");
const PAD = 18;         // room above and below the card (and beside it, without bars)
const GAP = 8;          // between the card and its side bars
const BAR_SLOT = 26;     // room per side bar (CSS px): a taller card gets more bars, not thicker ones
const BAR_MAX_LEN = 66;  // longest a side bar gets (at the default size); shorter on a small card
// Size limits. Text never gets smaller than at the default size: zooming only goes up from it, and
// stretching never scales text (it only packs things tighter). The card can't get narrower than
// MIN_W (every mode and language still fits) or shorter than its content packed as tight as it goes.
// There's no largest size: the card can be stretched as far as you like (zoom stops at WebView2's own 5x).
const DEFAULT_SCALE = 0.85, MAX_SCALE = 5;
const MIN_W = 300; // CSS px of the card
// a card at least this big gets the bigger text and buttons: one step, no more however big it gets
const BIG_W = 560, BIG_H = 800;
const LS_KEY = "pjskw-settings";
// scale: zoom of everything; w/h: the card's own size before zoom (h null = as tall as its content)
// glass: see-through skin (only the text, controls, pictures and edges show); cd: round spinning jacket
// jp: songs show only their original Japanese title, whatever the language (app.js reads __jpTitles)
const S = { scale: 0.85, w: 620, h: null, onTop: false, bars: true, glass: false, cd: false, jp: false, ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") };
S.scale = Math.min(MAX_SCALE, Math.max(DEFAULT_SCALE, S.scale));
S.w = Math.max(MIN_W, S.w);
const saveS = () => localStorage.setItem(LS_KEY, JSON.stringify(S));
const applyTitles = () => { window.__jpTitles = S.jp; dispatchEvent(new Event("jptitles")); };
if (S.jp) applyTitles();

const T = {
  EN: { resize: "Resize", top: "Always on top", bars: "Side music bars", reset: "Reset size", close: "Close widget", glass: "Glass skin", cd: "CD jacket", jp: "Japanese titles only", debug: "Debug" },
  JP: { resize: "サイズ変更", top: "常に手前に表示", bars: "サイドの音楽バー", reset: "サイズをリセット", close: "ウィジェットを閉じる", glass: "ガラススキン", cd: "CDジャケット", jp: "曲名は日本語のみ", debug: "デバッグ" },
  KO: { resize: "크기 조절", top: "항상 위에 표시", bars: "양옆 음악 막대", reset: "크기 초기화", close: "위젯 닫기", glass: "유리 스킨", cd: "CD 재킷", jp: "일본어 제목만 표시", debug: "디버그" },
};
const tr = (k) => (T[localStorage.getItem("pjskh-lang")] || T.EN)[k];

/* ---------- talking to the window (pywebview) ---------- */
let mouse = [0, 0];
addEventListener("pointermove", (e) => (mouse = [e.screenX * devicePixelRatio, e.screenY * devicePixelRatio]), true);
const stub = { geom: async () => ({ x: screenX, y: screenY, w: innerWidth, h: innerHeight }), set_bounds() {}, set_on_top() {},
  set_zoom: async () => false, show() {}, save() {}, close: () => window.close(), set_shape() {}, set_backdrop() {}, set_text_mask() {}, to_front() {},
  cursor: async () => mouse, drag_window() {}, saved_pos: async () => null, dpi_scale: async () => null };
async function getApi() {
  if (window.pywebview?.api?.geom) return window.pywebview.api;
  if (!navigator.userAgent.includes("Edg/") || !window.chrome?.webview) return stub; // not inside the widget
  await new Promise((r) => addEventListener("pywebviewready", r, { once: true }));
  return window.pywebview.api;
}
const api = await getApi();

// k: screen px per CSS px at zoom 1 (Windows display scaling). Asked from Windows: measuring the
// page doesn't work after a reload, which keeps the previous zoom.
const k = (await api.dpi_scale?.()) || devicePixelRatio || 1;
let zoomMode = "native"; // WebView2's own zoom (keeps the page's layout); "css" if that isn't available
async function applyZoom(z) {
  if (zoomMode === "native") {
    if ((await api.set_zoom(z)) === true) return;
    zoomMode = "css";
  }
  document.documentElement.style.zoom = z;
}
const unit = () => S.scale * k; // screen px per CSS px right now
const clientZ = () => (zoomMode === "css" ? S.scale : 1); // client coordinates per CSS px

// Radio folded away, or on its way: the card's height follows the animation; no side bars
const folded = () => !!document.getElementById("radioView")?.classList.contains("shut");
const barsOn = () => S.bars && !folded();
// Glass draws Radio's parts one by one, so its own clipping (overflow) doesn't reach the window's
// shape: while folded, its parts are cut to its box, or they'd show over the top bar as they slide up
const radioClip = (el) => (folded() && el.closest("#radioView") ? document.getElementById("radioView").getBoundingClientRect() : null);
const clipArgs = (c) => (c ? ["clip", c.left, c.top, c.width, c.height] : []);
const natural = (sq) => { card.style.setProperty("--sq", sq); return card.offsetHeight; };
const minCardH = () => { // the card packed as tight as it goes, in the current mode
  const st = card.style, h0 = st.height, sq0 = st.getPropertyValue("--sq"), jk0 = st.getPropertyValue("--jk");
  const root = document.documentElement.classList, big = root.contains("big");
  const lyr = card.classList.contains("lyr");
  root.remove("big"); card.classList.remove("lyr"); // (a card that short has the normal text, no lyrics)
  st.height = "auto"; st.setProperty("--jk", "0px");
  const h = natural(1);
  root.toggle("big", big); card.classList.toggle("lyr", lyr);
  st.height = h0; st.setProperty("--sq", sq0); st.setProperty("--jk", jk0);
  return h;
};
/* ---------- the card's height: packed tighter or spread out to match S.h ---------- */
function applyHeight() {
  const st = card.style;
  st.height = "auto";
  st.setProperty("--set-h", S.h ? S.h + "px" : "0px"); // Radio unfolds back to this (app.js)
  if (folded()) { // Radio folded (or folding / unfolding): only as tall as it is right now
    // ...but the open layout is still fitted to the widget's size now (the width may have changed
    // since it folded), so unfolding opens to the right size: measured with it open for a moment
    const v = document.getElementById("radioView");
    if (v.classList.contains("anim")) return; // moving: fitted when it stops
    const cls = v.className;
    v.classList.remove("shut", "peek");
    fitOpen();
    v.className = cls;
    radioMO.takeRecords(); // (that wasn't a real fold or unfold)
    st.height = "auto";
    return;
  }
  fitOpen();
}
function fitOpen() {
  const st = card.style;
  const more = (px) => { st.setProperty("--jk", px + "px"); return card.offsetHeight; };
  document.documentElement.classList.toggle("big", !!S.h && S.h >= BIG_H && S.w >= BIG_W);
  st.setProperty("--jk", "0px");
  // Radio's lyrics come before a bigger jacket: they show as soon as they fit under one a bit smaller than normal
  const lyr = !!S.h && card.dataset.view === "radio" && !$("radioLyrics").hidden;
  if (card.classList.contains("lyr") !== lyr) card.classList.toggle("lyr", lyr);
  if (lyr && natural(0.4) > S.h) card.classList.remove("lyr");
  if (!S.h) { natural(0); return; }
  // --sq: -1 roomy .. 0 normal .. 1 tightest; use the roomiest that still fits
  if (natural(1) > S.h) return; // can't get that short: as tight as it goes, and the card stays taller
  let lo = -1, hi = 1;          // natural(hi) always fits
  if (natural(-1) <= S.h) hi = -1;
  else for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (natural(mid) <= S.h) hi = mid; else lo = mid; }
  const left = S.h - natural(hi);
  // --jk: as roomy as it goes and there's still height left: the pictures grow into it
  if (hi === -1 && left > 0 && more(left) > S.h) {
    let a = 0, b = left; // more(a) always fits
    for (let i = 0; i < 8; i++) { const mid = (a + b) / 2; if (more(mid) <= S.h) a = mid; else b = mid; }
    more(a);
  }
  st.height = S.h + "px";
}

/* ---------- window size and place ---------- */
// The window holds the card plus margins, and grows (invisibly: see the shape) to fit a popup or
// the menu. `anchor` says which of the card's edges stay put on screen when its size changes.
let margin = PAD, prev = null, fitBusy = null, fitAgain = null, restore = await api.saved_pos();
const cardH = () => card.offsetHeight;
const barLen = () => Math.round(Math.min(BAR_MAX_LEN, S.w / 8, cardH() / 8)); // longest a side bar gets
// (folded Radio keeps the margin it had, so the window doesn't shift with the card's height)
const wantMargin = () => (S.bars ? (folded() ? margin : GAP + barLen() + 4) : PAD);
function fit(anchor) {
  if (fitBusy) { fitAgain = anchor || fitAgain || {}; return fitBusy; }
  fitBusy = (async () => {
    let a = anchor || {};
    for (;;) {
      await place(a);
      if (!fitAgain) break;
      a = fitAgain; fitAgain = null;
    }
    fitBusy = null;
  })();
  return fitBusy;
}
async function place({ right = false, bottom = false } = {}) {
  const root = document.documentElement.style;
  root.setProperty("--cw", S.w + "px");
  document.documentElement.classList.toggle("wide", S.w > 620); // (the song picker: more or bigger columns)
  applyHeight();
  const m = wantMargin(), ch = cardH(), u = unit();
  root.setProperty("--m", m + "px");
  root.setProperty("--pad", PAD + "px");
  root.setProperty("--chh", ch + "px");
  // room needed (CSS px): the card and its margins, then anything hanging off it
  let needW = S.w + 2 * m, needH = ch + 2 * PAD;
  const z = clientZ();
  document.querySelectorAll(".overlay:not([hidden]) .panel").forEach((p) => {
    needH = Math.max(needH, p.getBoundingClientRect().bottom / z + PAD);
  });
  // folded Radio: the unit and volume pop-ups hang below the short card, so the window keeps room
  // for them (cut away, see shapes(), until they show)
  if (folded()) document.querySelectorAll(".unit-pop, .vol-pop, .menu-wrap > .pill").forEach((p) => {
    needH = Math.max(needH, p.getBoundingClientRect().bottom / z + 6);
  });
  if (!menu.hidden) {
    const r = menu.getBoundingClientRect();
    needW = Math.max(needW, r.right / z + 6); needH = Math.max(needH, r.bottom / z + 6);
  }
  const w = Math.ceil(needW * u), h = Math.ceil(needH * u);
  // where the card was on screen (the window may have been dragged since), and where it goes now
  const g = await api.geom();
  // the saved place is the window's: the card sat its side margin in from there (the margin the
  // widget had then, remembered in S.m: right after opening the card is still short, so its margin is too)
  if (restore) { g.x = restore.x; g.y = restore.y; restore = null; prev = { m: S.m ?? m, u, w: S.w, h: ch }; }
  const p = prev || { m, u, w: S.w, h: ch };
  const was = { x: g.x + p.m * p.u, y: g.y + PAD * p.u, w: p.w * p.u, h: p.h * p.u };
  const nx = right ? was.x + was.w - S.w * u : was.x;
  const ny = bottom ? was.y + was.h - ch * u : was.y;
  prev = { m, u, w: S.w, h: ch };
  margin = m;
  if (S.m !== m) { S.m = m; saveS(); }
  const x = Math.round(nx - m * u), y = Math.round(ny - PAD * u);
  if (w !== g.w || h !== g.h || x !== g.x || y !== g.y) await api.set_bounds(x, y, w, h);
  layoutBars();
}
// anything that changes the card's or a popup's size refits the window
const ro = new ResizeObserver(() => fit());
ro.observe(card);
for (const el of card.children) ro.observe(el);
ro.observe(document.getElementById("radioTitle")); // one line or two: the jacket takes what's left
document.querySelectorAll(".overlay, .overlay .panel").forEach((el) => ro.observe(el));
new MutationObserver(() => fit()).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
// Radio folding away / unfolding (the card goes back to its set height when it's open again)
const radioMO = new MutationObserver(() => fit());
radioMO.observe(document.getElementById("radioView"), { attributes: true, attributeFilter: ["class"] });
// the menu drop-down (narrowest card) may hang below a folded Radio card: the window makes room
new MutationObserver(() => fit()).observe(document.getElementById("menuWrap"), { attributes: true, attributeFilter: ["class"] });

/* ---------- drag to move ---------- */
// anything you'd click, type in or drag inside the game keeps working; everything else moves the window
const CONTROLS = "button, input, select, textarea, a, label, li[data-id], .timebar-wrap, .seek, .radio-seek-wrap, .vol-wrap, .unit-pop, .menu-wrap, .fuse-choice, #fuseGraph, .overlay, .w-menu, .w-rz";
addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || rz || e.target.closest(CONTROLS)) return;
  e.preventDefault(); // no text selection (this also keeps focus where it was, so:)
  document.activeElement?.blur?.(); // close popups held open by focus, like the volume slider
  api.drag_window(); // follows the mouse until the button is let go (widget.pyw)
});

/* ---------- right-click menu (always the same size, whatever the widget's size) ---------- */
const menu = document.createElement("div");
menu.className = "w-menu";
menu.hidden = true;
document.body.appendChild(menu);
function renderMenu() {
  const ver = $("version")?.textContent || "";
  menu.innerHTML = `
    <div class="w-ver">PJSK.<span>fun</span><small>${ver}</small></div>
    <button data-act="resize"><span class="w-ic"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 6V2h4M14 10v4h-4M2 2l5 5M14 14l-5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>${tr("resize")}</button>
    <button data-act="reset"><span class="w-ic"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5v3h3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>${tr("reset")}</button>
    <button data-act="top" class="${S.onTop ? "on" : ""}"><span class="w-check"></span>${tr("top")}</button>
    <button data-act="bars" class="${S.bars ? "on" : ""}"><span class="w-check"></span>${tr("bars")}</button>
    <button data-act="glass" class="${S.glass ? "on" : ""}"><span class="w-check"></span>${tr("glass")}</button>
    <button data-act="cd" class="${S.cd ? "on" : ""}"><span class="w-check"></span>${tr("cd")}</button>
    <button data-act="jp" class="${S.jp ? "on" : ""}"><span class="w-check"></span>${tr("jp")}</button>
    ${$("debugBtn").hidden ? "" : `<button data-act="debug" class="${$("debugRow").hidden ? "" : "on"}"><span class="w-check"></span>${tr("debug")}</button>`}
    <hr />
    <button data-act="close" class="w-close"><span class="w-ic">✕</span>${tr("close")}</button>`;
}
// put the menu's top-left corner at client point (cx, cy), whatever zoom it's under
function menuAt(cx, cy) {
  menu.style.zoom = 1 / S.scale; // cancels the widget's zoom
  menu.style.left = menu.style.top = "0px";
  const r0 = menu.getBoundingClientRect();
  menu.style.left = menu.style.top = "100px";
  const r1 = menu.getBoundingClientRect();
  const fx = (r1.left - r0.left) / 100 || 1, fy = (r1.top - r0.top) / 100 || 1;
  // like Windows' own menus: no room to the right (or below) the pointer, it opens to the left (or
  // above), so the window never has to grow for it (growing flashes black and shakes the widget)
  const { width: mw, height: mh } = menu.getBoundingClientRect();
  if (cx + mw > innerWidth - 4) cx -= mw;
  if (cy + mh > innerHeight - 4) cy = Math.max(4, Math.min(cy - mh, innerHeight - 4 - mh));
  menu.style.left = (Math.max(4, cx) - r0.left) / fx + "px";
  menu.style.top = (Math.max(4, cy) - r0.top) / fy + "px";
}
function openMenu(cx, cy) {
  renderMenu();
  menu.hidden = false;
  menuAt(cx, cy);
  fit();
}
addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (rz) return cancelResize();
  openMenu(e.clientX, e.clientY);
});
// right-click on Glass's see-through middle (that's the backdrop window: widget.pyw); screen px from the window's corner
window.__wMenu = (px, py) => { if (!rz) openMenu(px / devicePixelRatio, py / devicePixelRatio); };
const closeMenu = () => { if (!menu.hidden) { menu.hidden = true; fit(); } };
addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); }, true);
addEventListener("keydown", (e) => { if (e.key === "Escape") { closeMenu(); if (rz) cancelResize(); } });
addEventListener("blur", closeMenu);
menu.onclick = async (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (!act) return;
  closeMenu();
  if (act === "resize") startResize();
  if (act === "reset") { S.scale = DEFAULT_SCALE; S.w = 620; S.h = null; saveS(); await applyZoom(S.scale); await fit(); api.save(); }
  if (act === "top") { S.onTop = !S.onTop; saveS(); api.set_on_top(S.onTop); }
  if (act === "bars") { S.bars = !S.bars; saveS(); fit(); }
  if (act === "glass" || act === "cd") { S[act] = !S[act]; saveS(); applySkin(); }
  if (act === "jp") { S.jp = !S.jp; saveS(); applyTitles(); fit(); }
  if (act === "debug") dispatchEvent(new Event("toggledebug")); // (app.js keeps it)
  if (act === "close") { api.save(); api.close(); }
};

/* ---------- resize: one drag of the purple box, then it's done ---------- */
// edges stretch one way, corners both ways; the opposite side or corner stays put
let rz = null; // { box, drag }
function startResize() {
  const box = document.createElement("div");
  box.className = "w-rz";
  box.innerHTML = `<i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i>` +
    `<i class="l"></i><i class="r"></i><i class="t"></i><i class="b"></i>`;
  card.appendChild(box);
  rz = { box, drag: null };
}
function endResize() { rz?.box.remove(); rz = null; }
let eatClick = false; // the click that cancels resizing must not also press whatever it landed on
function cancelResize() { endResize(); eatClick = true; setTimeout(() => (eatClick = false), 600); }
addEventListener("click", (e) => { if (eatClick) { eatClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
// capture phase: while the box is up, a click anywhere but a handle cancels and does nothing else
addEventListener("pointerdown", async (e) => {
  if (!rz) return;
  const handle = e.target.closest(".w-rz i");
  e.preventDefault(); e.stopPropagation();
  if (!handle || e.button !== 0 || rz.drag) { if (!rz.drag) cancelResize(); return; }
  const c = handle.className; // tl tr bl br (corners) or l r t b (edges)
  document.documentElement.setPointerCapture(e.pointerId);
  const d = (rz.drag = { id: e.pointerId, c, start: null, to: false, busy: false,
    z0: S.scale, w0: S.w, h0: cardH(), minH: minCardH(), right: c.includes("l"), bottom: c.includes("t") });
  d.start = await api.cursor();
}, true);
addEventListener("pointermove", (e) => {
  const d = rz?.drag;
  if (!d || e.pointerId !== d.id) return;
  d.to = true;
  rzPump(d);
}, true);
addEventListener("pointerup", async (e) => {
  const d = rz?.drag;
  if (!d || e.pointerId !== d.id) return;
  e.stopPropagation();
  while (d.busy || !d.start) await new Promise((r) => setTimeout(r, 16));
  d.to = true; await rzPump(d); // the final position
  saveS(); api.save();
  endResize(); // one resize per menu click
}, true);
async function rzPump(d) {
  if (d.busy || !d.start) return;
  d.busy = true;
  while (d.to) {
    d.to = false;
    const [x, y] = await api.cursor();
    const dx = x - d.start[0], dy = y - d.start[1]; // screen px
    const sx = d.c.includes("l") ? -1 : 1, sy = d.c.includes("t") ? -1 : 1;
    if (d.c !== "t" && d.c !== "b") S.w = Math.round(Math.max(MIN_W, d.w0 + (sx * dx) / (d.z0 * k)));
    // (folded Radio: the card is only its top bar, so only the width changes)
    if (d.c !== "l" && d.c !== "r" && !folded()) S.h = Math.round(Math.max(d.minH, d.h0 + (sy * dy) / (d.z0 * k)));
    await fit({ right: d.right, bottom: d.bottom });
  }
  d.busy = false;
}

/* ---------- Ctrl + mouse wheel: zoom (also stops WebView2's own Ctrl+wheel zoom) ---------- */
let zoomBusy = false;
addEventListener("wheel", async (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  if (zoomBusy) return;
  const z = Math.min(MAX_SCALE, Math.max(DEFAULT_SCALE, Math.round((S.scale + (e.deltaY < 0 ? 0.05 : -0.05)) * 100) / 100));
  if (z === S.scale) return;
  zoomBusy = true;
  S.scale = z;
  await applyZoom(z);
  await fit();
  saveS(); api.save();
  zoomBusy = false;
}, { passive: false });

/* ---------- side bars, growing out from the card ---------- */
const strips = ["left", "right"].map((side) => {
  const el = document.createElement("div");
  el.className = "wbars " + side;
  el.hidden = true;
  document.body.appendChild(el);
  return el;
});
let bars = [], L = 0, th = 2, barKey = "", BANDS = 0; // BANDS: bars per half (above/below the middle) on each side
let level = new Float32Array(0), shown = new Float32Array(0);
function layoutBars() {
  const show = barsOn();
  L = barLen();
  const H = cardH(), cy = PAD + H / 2;
  const key = [show, L, H, margin, S.w].join();
  if (key === barKey) return;
  barKey = key;
  // same thickness at any height; the spacing is evened out so they fill the card's height
  const n = Math.max(2, Math.round(H / 2 / BAR_SLOT)), slot = H / (n * 2);
  th = Math.max(2, BAR_SLOT * 0.45);
  if (n !== BANDS) { BANDS = n; level = new Float32Array(n); shown = new Float32Array(n); edges = null; }
  bars = Array.from({ length: BANDS }, () => []);
  strips.forEach((st, i) => {
    if (st.hidden !== !show) st.hidden = !show;
    st.innerHTML = "";
    if (!show) return;
    // left strip ends GAP before the card; right strip starts GAP after it (both mirrored so bars grow outward)
    st.style.cssText = `top:0;height:${PAD * 2 + H}px;width:${L}px;left:${i === 0 ? margin - GAP - L : margin + S.w + GAP}px`;
    for (let b = 0; b < BANDS; b++)
      for (const y of [cy - (b + 0.5) * slot, cy + (b + 0.5) * slot]) {
        const el = document.createElement("i");
        el.style.cssText = `top:${(y - th / 2).toFixed(1)}px;height:${th.toFixed(1)}px;width:${L + th}px;left:${-(L + th)}px;transform:translate3d(0,0,0)`;
        st.appendChild(el);
        bars[b].push(el);
      }
  });
  shown.fill(-1);
}
let bins = null, edges = null, last = -1e9;
function frame(now = performance.now()) {
  requestAnimationFrame(frame);
  const an = globalThis.pjskAnalyser;
  if (!barsOn() || !an || document.hidden || now - last < 1000 / 30 - 2) return; // 30 fps
  last = now;
  if (!bins) bins = new Uint8Array(an.frequencyBinCount);
  if (!edges) { // BANDS frequency bands, 40 Hz to 12 kHz, evenly spread to the ear
    const hz = an.context.sampleRate / an.fftSize;
    edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.max(1, Math.round((40 * (12000 / 40) ** (i / BANDS)) / hz)));
  }
  an.getByteFrequencyData(bins);
  for (let b = 0; b < BANDS; b++) {
    let sum = 0, n = 0;
    for (let j = edges[b]; j < Math.max(edges[b] + 1, edges[b + 1]); j++) { sum += bins[j] ?? 0; n++; }
    const v = Math.pow(sum / n / 255, 1.6) * (1 + (b / BANDS) * 0.8);
    level[b] = v > level[b] ? v : level[b] * 0.9 + v * 0.1;
    let len = Math.round(Math.min(1, level[b]) * L);
    if (len < th / 2) len = 0; // silent: fully hidden, no round stub
    if (len === shown[b]) continue;
    shown[b] = len;
    for (const el of bars[b] || []) el.style.transform = `translate3d(${len}px,0,0)`;
  }
}

/* ---------- window shape ---------- */
// Everything in the window that isn't listed here is cut away (see set_shape in widget.pyw).
// Sent whenever it changes, at most 30 times a second.
function shapes() {
  const out = [], add = (r, rad, grow = 0, ...kind) => {
    if (r.width > 0 && r.height > 0) out.push([r.left - grow, r.top - grow, r.width + 2 * grow, r.height + 2 * grow, rad + grow, ...kind]);
  };
  const cr = card.getBoundingClientRect(), cz = cr.width / card.offsetWidth || 1;
  if (S.glass) { add(cr, 24 * cz, 0, "ring", GLASS_EDGE * cz); glassShapes(out, cz); }
  else add(cr, 24 * cz);
  const toast = $("favToast");
  if (toast && !toast.hidden) add(toast.getBoundingClientRect(), 999);
  document.querySelectorAll(".overlay:not([hidden]) .panel").forEach((p) => add(p.getBoundingClientRect(), 22 * cz));
  if (!menu.hidden) add(menu.getBoundingClientRect(), 14);
  if (rz) {
    if (S.glass) add(cr, 24 * cz, 10, "ring", 7); // only the purple outline, not the card's middle
    else add(cr, 24 * cz, 10); // the purple outline just outside the card
    rz.box.querySelectorAll("i").forEach((h) => add(h.getBoundingClientRect(), 9, 4));
  }
  // pop-ups sticking out below the card (folded Radio)
  for (const p of document.querySelectorAll(".unit-pop, .vol-pop, .menu-wrap > .pill")) {
    const r = p.getBoundingClientRect();
    if (r.bottom > cr.bottom + 0.5 && isShown(p)) add(r, parseFloat(getComputedStyle(p).borderTopLeftRadius) * cz || 0);
  }
  if (barsOn()) strips.forEach((st) => {
    const sr = st.getBoundingClientRect();
    for (const el of st.children) {
      const r = el.getBoundingClientRect();
      const l = Math.max(r.left, sr.left), w = Math.min(r.right, sr.right) - l; // the part not hidden by the strip
      if (w > 0.5) out.push([l, r.top, w, r.height, r.height / 2, ...(S.glass ? ["ring", 2 * cz] : [])]);
    }
  });
  const d = devicePixelRatio; // client px -> screen px (includes the zoom)
  return out.map((v) => v.map((n) => (typeof n === "number" ? Math.round(n * d) : n)));
}

/* ---------- Glass skin ---------- */
// The window shows only the card's edge (a shifting blue-green), the outlines of the side bars, and
// in the card: the letters themselves (textMask), controls and pictures. Everything else is cut
// away, so the desktop shows through a half see-through white backdrop (widget.pyw). Which elements those are is worked out again whenever
// the page changes; where they are is measured every time the shape is sent.
const GLASS_EDGE = 3; // CSS px
const CLEAR = (c) => !c || c === "transparent" || /^rgba\(.*,\s*0\)$/.test(c);
let glass = null; // { solids: [[el, radius, edge]], texts: [el] } (edge: only the outline shows, that thick)
// a light box that isn't a control (empty guess rows, the time bar, the unit menu) shows as its outline;
// controls, text boxes, pictures, coloured fills and anything small stay solid
const CONTROL = /^(BUTTON|INPUT|SELECT|TEXTAREA|IMG|CANVAS|svg)$/;
const light = (cs) => {
  const m = cs.backgroundColor.match(/[\d.]+/g);
  if (cs.backgroundImage !== "none") return false;
  if (!m || (m.length > 3 && +m[3] === 0)) return true; // no fill: a border alone
  return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 > 0.85;
};
const glassMO = new MutationObserver(() => (glass = null));
glassMO.observe(card, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "hidden"] });
function glassParts() {
  const solids = [], texts = [], solid = new Set();
  for (const el of card.querySelectorAll("*")) {
    if (el.closest(".w-rz")) continue;
    if (el.parentElement.closest(".radio-lyrics")) continue; // the strip is one solid piece; its lines move inside it
    // inside something already drawn: shows with it (unless it sticks out, like the seek bar's knob)
    let a = el.parentElement, covered = false;
    for (; a && a !== card; a = a.parentElement) if (solid.has(a)) { covered = true; break; }
    if (covered) {
      const r = el.getBoundingClientRect(), o = a.getBoundingClientRect();
      if (r.left >= o.left - 1 && r.right <= o.right + 1 && r.top >= o.top - 1 && r.bottom <= o.bottom + 1) continue;
    }
    const cs = getComputedStyle(el), tag = el.tagName;
    const sides = ["Top", "Right", "Bottom", "Left"].every((k) => parseFloat(cs[`border${k}Width`]) > 0 && !CLEAR(cs[`border${k}Color`]));
    const painted = tag === "BUTTON" || // a button's round shape also clips what's in it (unit icons)
      (!CLEAR(cs.backgroundColor) || (cs.backgroundImage !== "none" && cs.backgroundClip !== "text") || sides || /^(IMG|INPUT|SELECT|TEXTAREA|CANVAS)$/.test(tag));
    if (painted && !CONTROL.test(tag) && !el.closest("button") && !el.classList.contains("seek-knob") && // the progress bar's knob stays filled
        light(cs) && el.offsetWidth >= 16 && el.offsetHeight >= 16) {
      solids.push([el, cs.borderTopLeftRadius, Math.max(2, parseFloat(cs.borderTopWidth) || 0)]); // its insides are see-through
      continue;
    }
    if (painted) { solid.add(el); solids.push([el, cs.borderTopLeftRadius, 0]); continue; }
    const text = tag === "svg" || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (text) texts.push(el); // letter by letter (textMask)
  }
  return { solids, texts };
}
const isShown = (el) => (el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true);
function glassShapes(out, cz) {
  glass ||= glassParts();
  for (const [el, rad, edge] of glass.solids) {
    if (!el.isConnected || !isShown(el)) continue;
    if (S.cd && el.tagName === "IMG" && el.parentElement?.classList.contains("fav-wrap")) continue; // cdShapes
    const r = el.getBoundingClientRect(), c = radioClip(el);
    if (r.width < 0.5 || r.height < 0.5 || (c && c.height < 0.5)) continue;
    const R = rad.endsWith("%") ? (Math.min(r.width, r.height) * parseFloat(rad)) / 100 : parseFloat(rad) * cz;
    out.push([r.left, r.top, r.width, r.height, Math.min(R, r.width / 2, r.height / 2) || 0, ...(edge ? ["ring", edge * cz] : []), ...clipArgs(c)]);
  }
  cdShapes(out, cz); // (without Glass the whole card shows, and popups' jackets are on their panels)
}
// Text in Glass: the window is cut to the letters' own shapes (with their soft edges),
// with no box behind them. Each text element's letters are drawn again into a small canvas, in the
// same font at the same place, and its pixels become the shape. Redrawn only when it changes.
const maskCache = new Map(); // el -> { key, runs }
const svgImg = new Map(); // svg markup -> Image (null while loading)
const pxRuns = (data, w, h, ox, oy) => {
  // pixels that have ink -> rectangles (rows merged when they line up)
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] >= 24) on[y * w + x] = 1; // the letter plus its soft edge
  }
  const out = [], open = new Map(); // "x0,x1" -> rect, for the row above
  for (let y = 0; y < h; y++) {
    const now = new Map();
    for (let x = 0; x < w; ) {
      if (!on[y * w + x]) { x++; continue; }
      const x0 = x; while (x < w && on[y * w + x]) x++;
      const k = x0 + "," + x, r = open.get(k);
      if (r) { r[3]++; now.set(k, r); } else { const n = [ox + x0, oy + y, x - x0, 1]; out.push(n); now.set(k, n); }
    }
    open.clear(); now.forEach((v, k) => open.set(k, v));
  }
  return out;
};
function maskOf(el, cz, d) {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  const nodes = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
  const isSvg = el.tagName === "svg";
  const key = [r.left, r.top, r.width, r.height].map((n) => n.toFixed(1)).join() + cs.font + cs.textTransform + d + cz +
    (isSvg ? el.innerHTML + cs.color : nodes.map((n) => n.textContent).join("\u0000"));
  const c = maskCache.get(el);
  if (c && c.key === key) return c.runs;
  const P = 4, ox = Math.floor(r.left * d) - P, oy = Math.floor(r.top * d) - P;
  const w = Math.ceil(r.width * d) + 2 * P + 2, h = Math.ceil(r.height * d) + 2 * P + 2;
  if (w > 4000 || h > 4000) return [];
  const cv = new OffscreenCanvas(w, h), ctx = cv.getContext("2d");
  let ready = true;
  if (isSvg) {
    const mk = new XMLSerializer().serializeToString(el).replace(/currentColor/g, cs.color)
      .replace(/^<svg/, `<svg width="${r.width}" height="${r.height}" style="color:${cs.color}"`);
    let img = svgImg.get(mk);
    if (img === undefined) {
      img = new Image();
      svgImg.set(mk, null);
      img.onload = () => { svgImg.set(mk, img); maskCache.delete(el); };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(mk);
    }
    if (img) ctx.drawImage(img, r.left * d - ox, r.top * d - oy, r.width * d, r.height * d);
    else ready = false;
  } else {
    ctx.font = cs.font;
    ctx.textBaseline = "alphabetic";
    const tt = cs.textTransform, range = document.createRange();
    if (cs.overflow !== "visible") { ctx.beginPath(); ctx.rect(r.left * d - ox, r.top * d - oy, r.width * d, r.height * d); ctx.clip(); }
    for (const n of nodes) {
      const t = n.textContent;
      for (let i = 0; i < t.length; ) {
        const cp = t.codePointAt(i), len = cp > 0xffff ? 2 : 1;
        let ch = t.slice(i, i + len);
        range.setStart(n, i); range.setEnd(n, i + len);
        i += len;
        if (!ch.trim()) continue;
        const cr = range.getClientRects()[0];
        if (!cr || cr.width < 0.1) continue;
        if (tt === "uppercase") ch = ch.toUpperCase(); else if (tt === "lowercase") ch = ch.toLowerCase();
        const m = ctx.measureText(ch);
        ctx.setTransform(d * cz, 0, 0, d * cz, cr.left * d - ox, cr.top * d - oy);
        // the char's box is the font's full height: its top plus the font's ascent is the baseline
        ctx.fillText(ch, 0, (m.fontBoundingBoxAscent ?? cr.height * 0.8 / cz) + ((cr.height / cz) - ((m.fontBoundingBoxAscent ?? 0) + (m.fontBoundingBoxDescent ?? 0))) / 2);
      }
    }
  }
  const runs = pxRuns(ctx.getImageData(0, 0, w, h).data, w, h, ox, oy);
  if (ready) maskCache.set(el, { key, runs });
  return runs;
}
let lastMask = "";
function textMask() {
  let flat = [];
  if (S.glass) {
    glass ||= glassParts();
    const cr = card.getBoundingClientRect(), cz = cr.width / card.offsetWidth || 1, d = devicePixelRatio;
    for (const el of glass.texts) {
      if (!el.isConnected || !isShown(el)) continue;
      const c = radioClip(el);
      if (!c) { for (const q of maskOf(el, cz, d)) flat.push(q[0], q[1], q[2], q[3]); continue; }
      const t = Math.round(c.top * d), b = Math.round(c.bottom * d); // folded Radio: only rows inside its box
      for (const q of maskOf(el, cz, d)) {
        const y0 = Math.max(q[1], t), y1 = Math.min(q[1] + q[3], b);
        if (y1 > y0) flat.push(q[0], y0, q[2], y1 - y0);
      }
    }
  }
  const key = flat.join();
  if (key === lastMask) return;
  lastMask = key;
  api.set_text_mask(flat);
}
// CD jacket: the round picture with its hole in the middle (measured from its box: it's spinning)
const CD_INSET = 0.04, CD_HOLE = 0.06; // of the jacket's size; same as widget.css
function cdShapes(out, cz) {
  if (!S.cd) return;
  for (const w of card.querySelectorAll(".fav-wrap")) {
    const img = w.querySelector("img");
    if (!img || !isShown(img) || !img.getAttribute("src")) continue;
    const r = w.getBoundingClientRect(), d = r.width * (1 - 2 * CD_INSET);
    const c = radioClip(w);
    if (d <= 0 || (c && c.height < 0.5)) continue;
    out.push([r.left + r.width * CD_INSET, r.top + r.height * CD_INSET, d, d, 0, "ering", d / 2 - r.width * CD_HOLE, ...clipArgs(c)]);
  }
}
function applySkin() {
  if (!card.querySelector(":scope > .glass-edge")) card.prepend(Object.assign(document.createElement("div"), { className: "glass-edge" }));
  document.documentElement.classList.toggle("glass", !!S.glass);
  document.documentElement.classList.toggle("cd", !!S.cd);
  glass = null;

}

/* ---------- CD jacket: turns with the song; drag to turn it, flick to spin it ---------- */
// Normal turning is a CSS animation (widget.css), which the browser runs without redrawing the page.
// Only while it's held or still coasting after a flick does script turn it, easing back to the
// normal speed over a second or two like a record that's let go (CD_EASE: how quickly); then the
// CSS animation takes over again from that angle. Paused songs settle to a stop.
const CD_SPEED = 45, CD_EASE = 0.7, CD_MAX = 2400; // deg/s (45: one turn in 8 s, as in widget.css), s, deg/s
const cdState = new WeakMap(); // img -> { a: angle, v: speed, drag } while script turns it
const cdPlaying = (img) => {
  const song = img.closest(".res-song");
  return song ? !!song.querySelector(".res-play.playing") : !!$("radioPlay")?.classList.contains("playing");
};
const cdNow = (img) => { // where the CSS animation has it right now
  const m = getComputedStyle(img).transform.match(/matrix\(([^,]+),\s*([^,]+)/);
  return m ? (Math.atan2(+m[2], +m[1]) * 180) / Math.PI : 0;
};
const cdTake = (img) => { // script takes over from the CSS animation
  let st = cdState.get(img);
  if (!st) {
    const a = cdNow(img);
    cdState.set(img, (st = { a, v: cdPlaying(img) ? CD_SPEED : 0, drag: null }));
    img.style.animation = "none";
    img.style.transform = `rotate(${a}deg)`;
    if (!cdRunning) { cdRunning = true; cdLast = performance.now(); requestAnimationFrame(cdFrame); }
  }
  return st;
};
const cdGive = (img, st) => { // back to the CSS animation, starting from where it is
  cdState.delete(img);
  img.style.transform = "";
  img.style.setProperty("--cd-a", `${((st.a % 360) + 360) % 360}deg`);
  img.style.animation = "";
};
let cdRunning = false, cdLast = 0;
function cdFrame(now) {
  const dt = Math.min(0.1, (now - cdLast) / 1000);
  cdLast = now;
  let more = false;
  for (const img of document.querySelectorAll(".fav-wrap > img")) {
    const st = cdState.get(img);
    if (!st) continue;
    more = true;
    if (st.drag) continue;
    const target = cdPlaying(img) ? CD_SPEED : 0;
    st.v = target + (st.v - target) * Math.exp(-dt / CD_EASE);
    st.a += st.v * dt;
    if (Math.abs(st.v - target) < 1 || !S.cd) cdGive(img, st);
    else img.style.transform = `rotate(${st.a.toFixed(2)}deg)`;
  }
  cdRunning = more;
  if (more) requestAnimationFrame(cdFrame);
}
const cdAngle = (img, e) => {
  const r = img.getBoundingClientRect(); // a turning square's box stays centred on the same point
  return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
};
addEventListener("pointerdown", (e) => {
  const img = S.cd && !rz && e.button === 0 && e.target.closest?.(".fav-wrap > img");
  if (!img) return;
  e.preventDefault(); e.stopPropagation(); // turning the CD, not moving the widget
  img.setPointerCapture(e.pointerId);
  const st = cdTake(img), a = cdAngle(img, e);
  st.drag = { id: e.pointerId, last: a, trail: [[e.timeStamp, st.a]] };
}, true);
addEventListener("pointermove", (e) => {
  const img = e.target.closest?.(".fav-wrap > img"), st = img && cdState.get(img), d = st?.drag;
  if (!d || d.id !== e.pointerId) return;
  const a = cdAngle(img, e);
  let delta = a - d.last;
  if (delta > 180) delta -= 360; else if (delta < -180) delta += 360;
  d.last = a;
  st.a += delta;
  d.trail.push([e.timeStamp, st.a]);
  while (d.trail.length > 2 && e.timeStamp - d.trail[0][0] > 90) d.trail.shift(); // the last ~0.1 s
  img.style.transform = `rotate(${st.a.toFixed(2)}deg)`;
}, true);
const cdRelease = (e) => {
  const img = e.target.closest?.(".fav-wrap > img"), st = img && cdState.get(img), d = st?.drag;
  if (!d || d.id !== e.pointerId) return;
  // let go: it keeps the speed it had just now (held still first: no speed, then it picks up again)
  const [t0, a0] = d.trail[0], [t1, a1] = d.trail[d.trail.length - 1];
  const fresh = e.timeStamp - t1 < 60 && t1 > t0;
  st.v = fresh ? Math.max(-CD_MAX, Math.min(CD_MAX, ((a1 - a0) / (t1 - t0)) * 1000)) : 0;
  st.drag = null;
};
addEventListener("pointerup", cdRelease, true);
addEventListener("pointercancel", cdRelease, true);
let lastShape = "", shapeAt = 0, lastBackdrop = "";
function shapeLoop(now = performance.now()) {
  requestAnimationFrame(shapeLoop);
  // 30 a second; every frame while Radio folds, unfolds or a jacket comes out, so the shape keeps up
  if (now - shapeAt < 1000 / 30 - 2 && !document.getElementById("radioView").classList.contains("anim")) return;
  shapeAt = now;
  // Glass: the half see-through fill inside the card's edge (a window of its own, behind this one)
  let bd = null;
  if (S.glass) {
    const r = card.getBoundingClientRect(), cz = r.width / card.offsetWidth || 1, e = GLASS_EDGE * cz, d = devicePixelRatio;
    bd = [r.left + e, r.top + e, r.width - 2 * e, r.height - 2 * e, 24 * cz - e].map((n) => Math.round(n * d));
  }
  const bkey = JSON.stringify(bd);
  if (bkey !== lastBackdrop) { lastBackdrop = bkey; api.set_backdrop(bd); }
  textMask();
  const sh = shapes(), key = JSON.stringify(sh);
  if (key === lastShape) return;
  lastShape = key;
  api.set_shape(sh);
}

/* ---------- start ---------- */
applySkin();
await applyZoom(S.scale);
api.set_on_top(S.onTop);
await fit();
frame();
shapeLoop();
api.to_front();
