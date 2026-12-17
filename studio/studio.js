"use strict";
// REEL STUDIO v0. One file (reels/<project>/edit.json in Pogaldock/clip-fetch) holds the whole edit.
// Claude builds the first cut into it; Rowan changes it here; Render runs the same file on GitHub.
// Times are SOURCE seconds of the take. Every change starts on a word, never inside a pause (Rowan's rule).
// Preview media are small copies on the clip-fetch branch "studio-media"; ?base=<url> loads a plain folder instead (tests).

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const PROJ = Q.get("p") || "attention-capture", BASE = Q.get("base");
// same storage format as the wall (JSON values), so the wall's saved GitHub key works here too
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return localStorage.getItem(k) ?? d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const REPO = () => LS.get("repo", "Pogaldock/clip-fetch");
const W = 540, H = 960, S = W / 1080;
let ED = null, SHA = null, TREE = {}, dirty = false, T = 0, playing = false, SEL = null, PXS = 0;
const UNDO = [], REDO = [];
const msg = t => { $("status").textContent = t; };

// ---------------------------------------------------------------- data: GitHub or a plain folder
const gh = (path, opt = {}) => fetch(`https://api.github.com/repos/${REPO()}/${path}`,
  { ...opt, headers: { Authorization: "Bearer " + LS.get("tok", ""), Accept: "application/vnd.github+json", ...(opt.headers || {}) } });
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), c => c.charCodeAt(0)));
const b64enc = s => { const b = new TextEncoder().encode(s); let r = ""; for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(r); };
const encPath = p => p.split("/").map(encodeURIComponent).join("/");

async function loadEdit() {
  if (BASE) { ED = await (await fetch(BASE + "/edit.json", { cache: "no-store" })).json(); return; }
  const r = await gh(`contents/reels/${PROJ}/edit.json?ref=main`);
  if (r.status === 401 || r.status === 403 || r.status === 404) throw new Error("key");
  const j = await r.json(); SHA = j.sha; ED = JSON.parse(b64dec(j.content));
  const t = await (await gh(`git/trees/${ED.media.branch}?recursive=1`)).json();
  for (const f of t.tree || []) TREE[f.path] = f.sha;
}
async function media(path) {   // object URL for a preview file; cached in the browser by its git hash, so it downloads once
  if (BASE) return BASE + "/media/" + encPath(path);
  const full = ED.media.dir + "/" + path, sha = TREE[full];
  if (!sha) return null;
  const cache = await caches.open("reel-studio"), key = "https://studio.cache/" + sha;
  let res = await cache.match(key);
  if (!res) {
    const r = await gh(`contents/${encPath(full)}?ref=${ED.media.branch}`, { headers: { Accept: "application/vnd.github.raw" } });
    if (!r.ok) return null;
    await cache.put(key, new Response(await r.blob())); res = await cache.match(key);
  }
  return URL.createObjectURL(await res.blob());
}

// ---------------------------------------------------------------- save (same layout as pipeline/studio/to_edit.py: one item per line)
function dump(ed) {
  const L = ["{"], ks = Object.keys(ed);
  ks.forEach((k, i) => {
    const v = ed[k], c = i < ks.length - 1 ? "," : "";
    if (Array.isArray(v) && v.length && typeof v[0] === "object") { L.push(` "${k}": [`); v.forEach((x, j) => L.push("  " + JSON.stringify(x) + (j < v.length - 1 ? "," : ""))); L.push(" ]" + c); }
    else L.push(` "${k}": ` + JSON.stringify(v) + c);
  });
  return L.concat("}").join("\n") + "\n";
}
async function putFile(path, text, sha, message) {
  const r = await gh(`contents/${encPath(path)}`, { method: "PUT", body: JSON.stringify({ message, content: b64enc(text), branch: "main", ...(sha ? { sha } : {}) }) });
  const j = await r.json(); if (!r.ok) throw new Error(j.message || r.status); return j.content.sha;
}
async function save() {
  if (BASE) { LS.set("studio-draft-" + PROJ, JSON.stringify(ED)); dirty = false; msg("Saved in this browser (test mode)"); return true; }
  msg("Saving…");
  try { SHA = await putFile(`reels/${PROJ}/edit.json`, dump(ED), SHA, "Reel Studio: edit " + PROJ); dirty = false; LS.set("studio-draft-" + PROJ, ""); msg("Saved " + new Date().toLocaleTimeString()); return true; }
  catch (e) {
    if (/sha|match/i.test(e.message)) { const j = await (await gh(`contents/reels/${PROJ}/edit.json?ref=main`)).json(); SHA = j.sha; return save(); }
    msg("Save failed: " + e.message); return false;
  }
}

// ---------------------------------------------------------------- time rules
const P = () => ED.pauses, WD = () => ED.words;
const inPause = t => P().find(([a, b]) => a + .02 < t && t < b - .02);
const speech = t => t - P().reduce((s, [a, b]) => s + (a < t ? Math.max(0, Math.min(t, b) - a) : 0), 0);
function speechInv(sp) { let lo = 0, hi = ED.keep.at(-1)[1] + 5; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (speech(m) < sp) lo = m; else hi = m; } return hi; }
const tkEnd = x => speechInv(speech(x.s) + x.dur);
function snapWord(t) {   // nearest word start (words never start in a pause)
  let best = WD()[0].s, d = 1e9; for (const w of WD()) { const e = Math.abs(w.s - t); if (e < d) { d = e; best = w.s; } } return +best.toFixed(3);
}
const keepAt = t => ED.keep.find(([a, b]) => a <= t && t < b);
const END = () => ED.keep.at(-1)[1];
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const find = (lst, t) => lst.find(x => x.s <= t && t < x.e);
const activeTk = t => ED.takeovers.find(x => x.s <= t && speech(t) - speech(x.s) < x.dur);
function wordAt(t) { let wd = null; for (const w of WD()) { if (w.s <= t + .02) wd = w; else break; } return wd; }

// ---------------------------------------------------------------- media elements
const vTake = document.createElement("video"), vAlpha = document.createElement("video");
vTake.preload = vAlpha.preload = "auto"; vAlpha.muted = true; vTake.playsInline = vAlpha.playsInline = true;
const TKV = {}, IMGS = {}, THUMB = {};
const gifHolder = document.createElement("div"); gifHolder.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:.01;pointer-events:none";
document.body.appendChild(gifHolder);   // animated GIF/WebP only animate when they're in the page
async function tkVid(clip) {
  if (TKV[clip]) return TKV[clip];
  const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.playsInline = true; TKV[clip] = v;
  const u = await media("takeovers/" + clip); if (u) v.src = u; v.addEventListener("seeked", () => draw()); return v;
}
function img(name) {
  if (IMGS[name]) return IMGS[name];
  const im = new Image(); IMGS[name] = im; gifHolder.appendChild(im);
  media("imgs/" + name).then(u => { if (u) { im.onload = () => draw(); im.src = u; } });
  return im;
}

// ---------------------------------------------------------------- the picture (same rules as pipeline/compositor/reel.py)
const cv = $("cv"), ctx = cv.getContext("2d");
const mk = (w = W, h = H, o) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", o)]; };
const [youC, yctx] = mk(), [maskC, mctx] = mk(), [smC, sctx] = mk(54, 96, { willReadFrequently: true });
const NOISE = Array.from({ length: 4 }, (_, k) => { const [c, x] = mk(270, 480); const d = x.createImageData(270, 480); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 128 + (Math.random() - .5) * 120; d.data[i + 1] = 128 + (Math.random() - .5) * 120; d.data[i + 2] = 128 + (Math.random() - .5) * 120; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; });
let HIM_BOX = null, CAP_Y = 0;

function cover(iw, ih) { const s = Math.max(W / iw, H / ih); return [iw * s, ih * s]; }
function drawImageItem(it) {
  const im = img(it.src), iw = im.naturalWidth, ih = im.naturalHeight;
  ctx.fillStyle = "#080808"; ctx.fillRect(0, 0, W, H);
  if (!iw) return;
  const mode = it.crop ?? [.5, .5];
  ctx.save(); ctx.filter = "brightness(.74) saturate(.8)";
  if (mode === "tile") {
    const th = ih * W / iw, n = Math.ceil(H / th); let y = -Math.floor((th * n - H) / 2);
    while (y < H) { ctx.drawImage(im, 0, y, W, th); y += th; }
  } else if (mode === "fit") {
    const [sw, sh] = cover(iw, ih); ctx.filter = "blur(15px) brightness(.41) saturate(.8)"; ctx.drawImage(im, (W - sw) / 2, (H - sh) / 2, sw, sh);
    ctx.filter = "brightness(.74) saturate(.8)"; const h2 = ih * W / iw, y0 = Math.max(0, H * .3 - h2 / 2 + 100 * S); ctx.drawImage(im, 0, y0, W, h2);
  } else if (mode === "rot90") {
    const [sw, sh] = cover(ih, iw); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 2); ctx.drawImage(im, -sh / 2, -sw / 2, sh, sw);
  } else {
    const [fx, fy] = mode, [sw, sh] = cover(iw, ih);
    const x = Math.min(Math.max(fx * sw - W / 2, 0), sw - W), y = Math.min(Math.max(fy * sh - H / 2, 0), sh - H);
    ctx.drawImage(im, -x, -y, sw, sh);
  }
  ctx.restore(); ctx.fillStyle = "rgba(60,30,10,.1)"; ctx.fillRect(0, 0, W, H);
}
function drawHim(scale, xc) {
  HIM_BOX = null;
  if (vAlpha.readyState < 2 || vTake.readyState < 2) return;
  sctx.drawImage(vAlpha, 0, 0, 54, 96); const d = sctx.getImageData(0, 0, 54, 96).data;
  let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
  for (let y = 0; y < 96; y++) for (let x = 0; x < 54; x++) if (d[(y * 54 + x) * 4] > 25) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return;
  const bx = x0 * 10, by = y0 * 10, bw = (x1 + 1) * 10 - bx, bh = Math.min(H, (y1 + 1) * 10) - by;
  mctx.clearRect(0, 0, W, H); mctx.filter = "url(#l2a)"; mctx.drawImage(vAlpha, 0, 0, W, H); mctx.filter = "none";
  yctx.globalCompositeOperation = "copy"; yctx.drawImage(vTake, 0, 0, W, H);
  yctx.globalCompositeOperation = "destination-in"; yctx.drawImage(maskC, 0, 0); yctx.globalCompositeOperation = "source-over";
  const nw = bw * scale, nh = bh * scale, px = xc * W - nw / 2, py = H - nh;
  ctx.drawImage(youC, bx, by, bw, bh, px, py, nw, nh);
  HIM_BOX = { px, py, nw, nh };
}
let FI = 0;
function finish(k) {   // preview of the subtle finish: colour speckle + vignette (halation only shows in the render)
  if (k <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = .16 * k; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(NOISE[(FI++ >> 1) % 4], 0, 0, W, H); ctx.restore();
  const g = ctx.createRadialGradient(W / 2, H / 2, H * .2, W / 2, H / 2, H * .62); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${.28 * k})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function drawCaption() {
  const w = wordAt(T); CAP_Y = H * ED.look.caption_y;
  if (!w) return; const age = T - w.s; if (age >= Math.max(1.2, w.e - w.s + .35)) return;
  const txt = w.w.toUpperCase().replace(/[,.?!:;“”"']/g, ""); let size = 150 * S;
  ctx.font = `${size}px Anton`; while (ctx.measureText(txt).width > W * .86 && size > 20) { size -= 3; ctx.font = `${size}px Anton`; }
  const m = ctx.measureText(txt), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, cy = CAP_Y, base = cy + h / 2 - m.actualBoundingBoxDescent;
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.save(); ctx.filter = "blur(5px)"; ctx.lineJoin = "round"; ctx.lineWidth = 9; ctx.strokeStyle = "rgba(0,0,0,.62)"; ctx.fillStyle = "rgba(0,0,0,.62)";
  ctx.strokeText(txt, W / 2, base); ctx.fillText(txt, W / 2, base); ctx.restore();
  const e = .13;
  if (age < e) {
    const k = 1 - age / e, sy = 1 + 2.6 * k * k, bottom = cy + h / 2;
    const put = (dx, dy, col, a) => { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = col; ctx.translate(W / 2 + dx, bottom + dy); ctx.scale(1, sy); ctx.fillText(txt, 0, -m.actualBoundingBoxDescent); ctx.restore(); };
    for (let i = 4; i > 0; i--) { const g = 160 - i * 25; put(0, -i * 22 * S * k, `rgb(${g},${g},${g})`, .55 * k); }
    const sh = 10 * S * k; put(-sh, 0, "rgb(170,60,255)", .7 * k); put(sh, 0, "rgb(80,255,140)", .7 * k); put(0, 0, "#fff", 1);
  } else { ctx.fillStyle = "rgb(255,250,245)"; ctx.fillText(txt, W / 2, base); }
}
function drawCredit(c) {
  if (!c) return; ctx.save(); ctx.font = `${17 * S}px Anton`; ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.fillStyle = "rgba(255,255,255,.53)"; ctx.fillText(c, W - 16 * S, H - 16 * S); ctx.restore();
}
function draw() {
  if (!ED) return;
  const tk = activeTk(T);
  if (tk) {
    const v = TKV[tk.clip]; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    if (v && v.readyState >= 2) ctx.drawImage(v, 0, 0, W, H);
    drawHim(.42, tk.him_x); finish(ED.look.takeover_filter); return;
  }
  const b = find(ED.bg, T), hm = find(ED.him, T) || { mode: "cutout", scale: .6, x: .5 };
  if ((b && b.src === "camera") || hm.mode === "full") { if (vTake.readyState >= 2) ctx.drawImage(vTake, 0, 0, W, H); HIM_BOX = null; finish(ED.look.filter); }
  else {
    if (!b || b.src === "black") { ctx.fillStyle = "#080808"; ctx.fillRect(0, 0, W, H); } else drawImageItem(b);
    drawHim(hm.scale, hm.x); finish(ED.look.filter);
  }
  drawCaption();
  if (b && b.src !== "black" && b.src !== "camera") drawCredit(b.credit);
}

// ---------------------------------------------------------------- playback
async function syncAux() {
  if (Math.abs(vAlpha.currentTime - T) > (playing ? .12 : .02)) vAlpha.currentTime = T;
  if (playing && vAlpha.paused) vAlpha.play().catch(() => {}); if (!playing && !vAlpha.paused) vAlpha.pause();
  const tk = activeTk(T);
  for (const [c, v] of Object.entries(TKV)) if (!tk || tk.clip !== c) { if (!v.paused) v.pause(); }
  if (tk) {
    const v = await tkVid(tk.clip), want = speech(T) - speech(tk.s) + (tk.offset ?? .15), hold = !playing || inPause(T);
    if (hold) { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > .03) v.currentTime = Math.max(0, want); }
    else { if (Math.abs(v.currentTime - want) > .2) v.currentTime = Math.max(0, want); if (v.paused) v.play().catch(() => {}); }
  }
}
function seek(t) { T = Math.max(0, Math.min(END(), t)); vTake.currentTime = T; syncAux(); placePlayhead(); draw(); }
function play() { if (!keepAt(T)) seek(ED.keep[0][0]); playing = true; vTake.play(); syncAux(); $("play").textContent = "Pause"; }
function pause() { playing = false; vTake.pause(); syncAux(); $("play").textContent = "Play"; }
vTake.addEventListener("seeked", () => draw()); vAlpha.addEventListener("seeked", () => draw());
function loop() {
  if (playing) {
    T = vTake.currentTime;
    if (!keepAt(T)) { const nx = ED.keep.find(r => r[0] > T); if (nx) { T = nx[0]; vTake.currentTime = T; } else pause(); }
    syncAux(); placePlayhead(true);
  }
  draw(); requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- edits (every change goes through here: undo, checks, redraw)
function change(fn, label) {
  UNDO.push(JSON.stringify(ED)); if (UNDO.length > 200) UNDO.shift(); REDO.length = 0;
  fn(); dirty = true; LS.set("studio-draft-" + PROJ, JSON.stringify(ED)); if (label) msg(label + " (unsaved)");
  renderTL(); renderInsp(); checks(); draw();
}
function undo() { if (!UNDO.length) return; REDO.push(JSON.stringify(ED)); ED = JSON.parse(UNDO.pop()); dirty = true; renderTL(); renderInsp(); checks(); draw(); msg("Undone"); }
function redo() { if (!REDO.length) return; UNDO.push(JSON.stringify(ED)); ED = JSON.parse(REDO.pop()); dirty = true; renderTL(); renderInsp(); checks(); draw(); msg("Redone"); }
const listOf = kind => kind === "bg" ? ED.bg : kind === "him" ? ED.him : ED.takeovers;
const selItem = () => SEL ? listOf(SEL.kind)[SEL.i] : null;

function splitAt() {
  const t = snapWord(T); let kind = SEL && SEL.kind !== "tk" ? SEL.kind : "bg";
  const lst = listOf(kind), i = lst.findIndex(x => x.s < t && t < x.e);
  if (i < 0 || t - lst[i].s < .15 || lst[i].e - t < .15) { msg("Nothing to split here (move the playhead onto a word inside the block)"); return; }
  change(() => { const a = lst[i], b = { ...JSON.parse(JSON.stringify(a)), s: t }; a.e = t; lst.splice(i + 1, 0, b); SEL = { kind, i: i + 1 }; }, "Split at " + fmt(t));
}
function del() {
  if (!SEL) return; const lst = listOf(SEL.kind), i = SEL.i;
  if (SEL.kind === "tk") change(() => { lst.splice(i, 1); SEL = null; }, "Takeover removed");
  else { if (lst.length < 2) return; change(() => { const x = lst[i]; if (i > 0) lst[i - 1].e = x.e; else lst[1].s = x.s; lst.splice(i, 1); SEL = null; }, "Removed (the block before fills the gap)"); }
}
function addTk() {
  const t = snapWord(T), clips = [...new Set(ED.takeovers.map(x => x.clip))];
  change(() => { ED.takeovers.push({ s: t, dur: 1.8, clip: clips[0] || "", effect: "", text: "", him_x: .78, offset: .15 }); ED.takeovers.sort((a, b) => a.s - b.s); SEL = { kind: "tk", i: ED.takeovers.findIndex(x => x.s === t) }; }, "Takeover added");
}

// ---------------------------------------------------------------- checks: Rowan's rules, live
let ISSUES = [];
function checks() {
  const I = [];
  for (const [k, lst] of [["bg", ED.bg], ["him", ED.him], ["tk", ED.takeovers]]) lst.forEach((x, i) => { if (x.s > 0 && inPause(x.s)) I.push({ k, i, t: x.s, m: "starts inside a pause" }); });
  ED.bg.forEach((x, i) => { if (!["camera", "black"].includes(x.src) && !(x.credit || "").trim()) I.push({ k: "bg", i, t: x.s, m: "image without a credit" }); });
  ED.bg.forEach((x, i) => { if (x.e - x.s < .35) I.push({ k: "bg", i, t: x.s, m: `on screen only ${(x.e - x.s).toFixed(2)} s` }); });
  ED.takeovers.forEach((x, i) => { const n = ED.takeovers[i + 1]; if (n && tkEnd(x) > n.s + .01) I.push({ k: "tk", i, t: x.s, m: "overlaps the next takeover" }); });
  ISSUES = I; const b = $("issues"); b.className = I.length ? "bad" : "ok"; b.textContent = I.length ? `${I.length} rule ${I.length > 1 ? "problems" : "problem"}` : "rules OK";
  document.querySelectorAll(".blk.bad").forEach(e => e.classList.remove("bad"));
  for (const x of I) { const el = document.querySelector(`.blk[data-k="${x.k}"][data-i="${x.i}"]`); if (el) el.classList.add("bad"); }
  $("issuelist").innerHTML = I.map((x, j) => `<div data-j="${j}">${fmt(x.t)} · ${x.k === "bg" ? "background" : x.k === "him" ? "you" : "takeover"}: ${x.m}</div>`).join("") || "<div>No problems.</div>";
  $("issuelist").querySelectorAll("[data-j]").forEach(d => d.onclick = () => { const x = I[+d.dataset.j]; SEL = { kind: x.k, i: x.i }; seek(x.t + .05); renderTL(); renderInsp(); scrollTo(x.t); });
}

// ---------------------------------------------------------------- timeline
const LANES = [["ruler", 20, ""], ["voice", 62, "Voice"], ["cap", 24, "Captions"], ["tk", 34, "Takeovers"], ["bg", 46, "Backgrounds"], ["him", 34, "You"]];
const X = t => t * PXS, TX = x => x / PXS;
let waveC = null, PEAKS = null;
function renderTL() {
  const content = $("content"), dur = END() + 1;
  if (!PXS) PXS = Math.max(6, ($("scroll").clientWidth - 20) / dur);
  content.style.width = X(dur) + "px"; content.innerHTML = "";
  $("labels").innerHTML = LANES.map(([, h, n]) => `<div style="height:${h}px">${n}</div>`).join("");
  const lane = {}; for (const [k, h] of LANES) { const d = document.createElement("div"); d.className = "lane"; d.style.height = h + "px"; d.dataset.lane = k; content.appendChild(d); lane[k] = d; }
  // ruler: cut parts of the take shaded, seconds marks
  const step = PXS > 60 ? 1 : PXS > 20 ? 5 : 10; let rh = "";
  for (let s = 0; s <= dur; s += step) rh += `<div class="wl" style="left:${X(s) + 2}px;top:3px;color:#666">${fmt(s).replace(".0", "")}</div><div style="position:absolute;left:${X(s)}px;top:12px;bottom:0;width:1px;background:#333"></div>`;
  lane.ruler.innerHTML = rh; lane.ruler.style.cursor = "pointer";
  // voice: waveform, pauses hatched, cut parts dark
  waveC = document.createElement("canvas"); waveC.id = "wave"; waveC.width = Math.min(32000, X(dur)); waveC.height = 62; lane.voice.appendChild(waveC); drawWave();
  if (PXS >= 30) for (const w of WD()) { const d = document.createElement("div"); d.className = "wl"; d.style.left = X(w.s) + 1 + "px"; d.textContent = w.w; lane.voice.appendChild(d); }
  // captions = script words
  if (PXS >= 14) WD().forEach((w, i) => { const d = blk("cap", i, w.s, Math.max(w.e, w.s + .1), "capb", w.w); d.title = "Double-click to fix the caption text"; d.ondblclick = () => { const v = prompt("Caption word", w.w); if (v != null && v.trim()) change(() => { WD()[i].w = v.trim(); }, "Caption changed"); }; lane.cap.appendChild(d); });
  // takeovers
  ED.takeovers.forEach((x, i) => { const d = blk("tk", i, x.s, tkEnd(x), "tkb", (x.text || x.clip).replace(/\n/g, " ")); handles(d, "tk", i, false, true); lane.tk.appendChild(d); });
  // backgrounds (chained: dragging an edge moves the cut between two images)
  ED.bg.forEach((x, i) => {
    const d = blk("bg", i, x.s, x.e, "bgb", ""); const name = x.src === "camera" ? "camera" : x.src === "black" ? "black" : (x.src.replace(/^[\d_r-]+/, "").replace(/\.\w+$/, "") || x.src);
    if (THUMB[x.src]) d.innerHTML = `<img src="${THUMB[x.src]}">`; d.insertAdjacentHTML("beforeend", `<span>${name}</span>`);
    handles(d, "bg", i, i > 0, false);
    d.ondragover = e => { e.preventDefault(); d.classList.add("drop"); }; d.ondragleave = () => d.classList.remove("drop");
    d.ondrop = e => { e.preventDefault(); d.classList.remove("drop"); const src = e.dataTransfer.getData("text/studio-img"); if (src) replaceImage(i, src); };
    lane.bg.appendChild(d);
  });
  ED.him.forEach((x, i) => { const d = blk("him", i, x.s, x.e, "youb", x.mode === "full" ? "full frame (camera)" : `size ${x.scale} · x ${x.x}`); handles(d, "him", i, i > 0, false); lane.him.appendChild(d); });
  const ph = document.createElement("div"); ph.id = "ph"; content.appendChild(ph); placePlayhead();
  // click empty lane area / ruler = move playhead
  content.onpointerdown = e => { if (e.target.closest(".blk")) return; const r = content.getBoundingClientRect(); scrub(e, r); };
  libUsed(); checks();
}
function scrub(e, r) {
  const go = ev => seek(TX(ev.clientX - r.left)); go(e);
  const mv = ev => go(ev), up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function drawWave() {
  if (!waveC) return; const g = waveC.getContext("2d"), h = waveC.height; g.clearRect(0, 0, waveC.width, h);
  g.fillStyle = "#000"; let prev = 0; for (const [a, b] of ED.keep) { g.fillRect(X(prev), 0, X(a) - X(prev), h); prev = b; } g.fillRect(X(prev), 0, waveC.width, h);
  g.fillStyle = "rgba(255,90,78,.13)"; for (const [a, b] of P()) g.fillRect(X(a), 0, X(b) - X(a), h);
  g.strokeStyle = "rgba(255,90,78,.25)"; g.lineWidth = 1; for (const [a, b] of P()) for (let x = X(a) - h; x < X(b); x += 7) { g.beginPath(); g.moveTo(Math.max(X(a), x), h - Math.max(0, X(a) - x)); g.lineTo(Math.min(X(b), x + h), Math.max(0, x + h - X(b))); g.stroke(); }
  if (!PEAKS) return; g.fillStyle = "#6f8a3a"; const r = PEAKS.rate;
  for (let x = 0; x < waveC.width; x++) { const a = Math.floor(TX(x) * r), b = Math.max(a + 1, Math.floor(TX(x + 1) * r)); let m = 0; for (let i = a; i < b && i < PEAKS.peaks.length; i++) m = Math.max(m, PEAKS.peaks[i]); const y = Math.min(1, m * 1.6) * (h / 2 - 2); g.fillRect(x, h / 2 - y, 1, y * 2 || 1); }
}
function blk(k, i, s, e, cls, label) {
  const d = document.createElement("div"); d.className = "blk " + cls + (SEL && SEL.kind === k && SEL.i === i ? " sel" : "");
  d.dataset.k = k; d.dataset.i = i; d.style.left = X(s) + "px"; d.style.width = Math.max(3, X(e) - X(s) - 1) + "px"; if (label) d.textContent = label;
  if (k !== "cap") d.onpointerdown = e => { if (e.target.classList.contains("h")) return; e.stopPropagation(); SEL = { kind: k, i }; renderInsp(); document.querySelectorAll(".blk.sel").forEach(b => b.classList.remove("sel")); d.classList.add("sel"); if (!(T >= s && T < e)) seek(s + .03); if (k === "tk") dragTk(e, i); };
  else d.onpointerdown = e => { e.stopPropagation(); seek(s + .01); };
  return d;
}
function handles(d, kind, i, left, right) {
  if (left) { const h = document.createElement("div"); h.className = "h l"; d.appendChild(h); h.onpointerdown = e => dragEdge(e, kind, i); }
  if (right) { const h = document.createElement("div"); h.className = "h r"; d.appendChild(h); h.onpointerdown = e => dragDur(e, i); }
}
function dragEdge(e, kind, i) {   // move the cut between item i-1 and item i; snaps to word starts
  e.preventDefault(); e.stopPropagation(); const lst = listOf(kind), r = $("content").getBoundingClientRect(); let started = false;
  const mv = ev => {
    const t = snapWord(TX(ev.clientX - r.left)); if (t <= lst[i - 1].s + .15 || t >= lst[i].e - .15 || t === lst[i].s) return;
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; }
    lst[i - 1].e = t; lst[i].s = t; dirty = true; seek(t + .02); renderTL(); msg(`Cut moved to ${fmt(t)} ("${wordAt(t + .02)?.w}")`);
  };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); renderInsp(); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function dragTk(e, i) {   // move a takeover: starts on a word
  const x0 = e.clientX, s0 = ED.takeovers[i].s; let started = false;
  const mv = ev => { if (Math.abs(ev.clientX - x0) < 4 && !started) return; const t = snapWord(s0 + TX(ev.clientX - x0)); if (t === ED.takeovers[i].s) return;
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; } ED.takeovers[i].s = t; dirty = true; seek(t + .03); renderTL(); msg(`Takeover starts at ${fmt(t)} ("${wordAt(t + .02)?.w}")`); };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (started) { ED.takeovers.sort((a, b) => a.s - b.s); renderTL(); renderInsp(); } };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function dragDur(e, i) {   // takeover length, in seconds of talking (pauses don't count)
  e.preventDefault(); e.stopPropagation(); const x = ED.takeovers[i], r = $("content").getBoundingClientRect(); let started = false;
  const mv = ev => { const t = TX(ev.clientX - r.left); const d = +Math.max(.3, speech(t) - speech(x.s)).toFixed(2); if (d === x.dur) return;
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; } x.dur = d; dirty = true; seek(Math.max(x.s, tkEnd(x) - .05)); renderTL(); msg(`Takeover lasts ${d}s of talking`); };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); renderInsp(); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function placePlayhead(follow) {
  const ph = $("ph"); if (ph) ph.style.left = X(T) + "px"; $("tc").textContent = fmt(T) + "  " + (wordAt(T)?.w || "");
  if (follow) { const sc = $("scroll"), x = X(T); if (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - 40) sc.scrollLeft = x - 60; }
}
function scrollTo(t) { const sc = $("scroll"); sc.scrollLeft = Math.max(0, X(t) - sc.clientWidth / 3); }
function zoom(f, cx) { const sc = $("scroll"), at = TX(sc.scrollLeft + (cx ?? sc.clientWidth / 2)); PXS = Math.max(4, Math.min(200, PXS * f)); renderTL(); sc.scrollLeft = X(at) - (cx ?? sc.clientWidth / 2); }
$("scroll").addEventListener("wheel", e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.25 : .8, e.clientX - $("scroll").getBoundingClientRect().left); } else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $("scroll").scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

// ---------------------------------------------------------------- inspector
const CREDITS = () => { const m = {}; for (const x of ED.bg) if (x.credit) m[x.src] = x.credit; return m; };
function slider(label, val, min, max, step, on) {
  const id = "s" + Math.random().toString(36).slice(2, 8);
  setTimeout(() => { const el = $(id); if (!el) return; let started = false;
    el.oninput = () => { if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; } on(+el.value); $(id + "v").textContent = (+el.value).toFixed(2); dirty = true; draw(); renderTLSoon(); };
    el.onchange = () => { started = false; checks(); }; el.ondblclick = () => { el.value = el.defaultValue; el.oninput(); }; });
  return `<div class="row"><label>${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="v" id="${id}v">${(+val).toFixed(2)}</span></div>`;
}
let tlTimer = null; const renderTLSoon = () => { clearTimeout(tlTimer); tlTimer = setTimeout(renderTL, 250); };
function renderInsp() {
  const box = $("insp"), it = selItem();
  if (!it) {
    box.innerHTML = `<h3>Whole reel</h3>` + slider("caption height", ED.look.caption_y, .08, .9, .01, v => ED.look.caption_y = +v.toFixed(3)) +
      slider("finish", ED.look.filter, 0, 1.5, .05, v => ED.look.filter = v) + slider("finish on takeovers", ED.look.takeover_filter, 0, 1.5, .05, v => ED.look.takeover_filter = v) +
      `<div class="note">Click any block on the timeline to change it. Drag the caption up or down on the picture to move it.</div>
       <div class="note">The red hatched parts of the voice are your pauses: nothing can start inside them, so every edge snaps to a word.</div>
       <div class="note">Dark parts of the voice are cut from the reel (your first ending attempt).</div>`;
    return;
  }
  if (SEL.kind === "bg") {
    const m = it.crop ?? [.5, .5], focus = Array.isArray(m);
    box.innerHTML = `<h3>Background · ${fmt(it.s)} to ${fmt(it.e)}</h3>` +
      (["camera", "black"].includes(it.src) ? `<div class="note">${it.src === "camera" ? "Your camera, full frame." : "Black."}</div>` :
        `<img class="pv" src="${THUMB[it.src] || ""}"><div class="note" style="word-break:break-all">${it.src}</div>
        <div class="row"><label>crop</label><div class="seg">${["focus", "fit", "tile", "rot90"].map(k => `<button data-m="${k}" class="${(focus ? "focus" : m) === k ? "on" : ""}">${k === "fit" ? "whole + blur" : k === "rot90" ? "rotate" : k}</button>`).join("")}</div></div>` +
        (focus ? slider("focus left–right", m[0], 0, 1, .01, v => it.crop = [+v.toFixed(3), it.crop[1]]) + slider("focus up–down", m[1], 0, 1, .01, v => it.crop = [it.crop[0], +v.toFixed(3)]) + `<div class="note">Or drag the picture.</div>` : "") +
        `<div class="row"><label>credit</label><input type="text" id="cred" value="${(it.credit || "").replace(/"/g, "&quot;")}" placeholder="who made it · where"></div>` +
        (!(it.credit || "").trim() ? `<div class="warn">Every outside image needs a credit.</div>` : "")) +
      `<div class="row"><label>show</label><div class="seg"><button id="toCam">camera</button><button id="toBlack">black</button></div></div>
       <div class="note">Drag an image from the left onto this block to swap it.</div>`;
    box.querySelectorAll("[data-m]").forEach(b => b.onclick = () => change(() => { it.crop = b.dataset.m === "focus" ? [.5, .5] : b.dataset.m; }, "Crop: " + b.textContent));
    const c = $("cred"); if (c) c.onchange = () => change(() => { it.credit = c.value.trim(); }, "Credit changed");
    $("toCam").onclick = () => change(() => { it.src = "camera"; delete it.crop; delete it.credit; }, "Camera");
    $("toBlack").onclick = () => change(() => { it.src = "black"; delete it.crop; delete it.credit; }, "Black");
  } else if (SEL.kind === "him") {
    box.innerHTML = `<h3>You · ${fmt(it.s)} to ${fmt(it.e)}</h3>
      <div class="row"><label>look</label><div class="seg"><button id="mFull" class="${it.mode === "full" ? "on" : ""}">full frame</button><button id="mCut" class="${it.mode !== "full" ? "on" : ""}">cut out</button></div></div>` +
      (it.mode !== "full" ? slider("size", it.scale, .2, 1.2, .01, v => it.scale = +v.toFixed(3)) + slider("left–right", it.x, 0, 1, .01, v => it.x = +v.toFixed(3)) + `<div class="note">Or drag yourself on the picture; scroll on yourself to resize.</div>` : "");
    $("mFull").onclick = () => change(() => { it.mode = "full"; }, "Full frame"); $("mCut").onclick = () => change(() => { it.mode = "cutout"; it.scale ??= .55; it.x ??= .5; }, "Cut out");
  } else {
    const clips = [...new Set(ED.takeovers.map(x => x.clip))];
    const link = it.effect ? `../index.html#view=1&fx=${encodeURIComponent(it.effect)}&t=${encodeURIComponent(it.text || "")}&a=9:16&fin=${encodeURIComponent("Rowan glow scatter (readable)")}&smooth=1` : "";
    box.innerHTML = `<h3>Takeover · ${fmt(it.s)} ("${wordAt(it.s + .02)?.w || ""}")</h3>
      <div class="row"><label>clip</label><select id="clip">${clips.map(c => `<option ${c === it.clip ? "selected" : ""}>${c}</option>`).join("")}</select></div>` +
      slider("length (s of talk)", it.dur, .3, 6, .05, v => it.dur = +v.toFixed(2)) + slider("start into clip", it.offset ?? .15, 0, 4, .05, v => it.offset = +v.toFixed(2)) + slider("you left–right", it.him_x, 0, 1, .01, v => it.him_x = +v.toFixed(3)) +
      `<div class="note">Effect: ${it.effect || "?"} · text: ${(it.text || "").replace(/\n/g, " / ")}</div>` +
      (link ? `<div class="note"><a href="${link}" target="_blank" style="color:var(--acc)">Open this effect on its own</a> (changing the effect itself still goes through Claude in v0)</div>` : "");
    $("clip").onchange = e => change(() => { it.clip = e.target.value; const o = ED.takeovers.find(x => x.clip === it.clip && x !== it); if (o) { it.effect = o.effect; it.text = o.text; } }, "Clip changed");
  }
}

// ---------------------------------------------------------------- preview handles: drag the crop, drag/scroll yourself, drag the caption
let drag = null;
const cvPt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
cv.addEventListener("pointerdown", e => {
  const [x, y] = cvPt(e), tk = activeTk(T), b = find(ED.bg, T), hm = find(ED.him, T), hi = HIM_BOX && x > HIM_BOX.px && x < HIM_BOX.px + HIM_BOX.nw && y > HIM_BOX.py;
  UNDO.push(JSON.stringify(ED)); REDO.length = 0; cv.setPointerCapture(e.pointerId);
  if (Math.abs(y - CAP_Y) < 45 && !tk) drag = { k: "cap", y0: y, v0: ED.look.caption_y };
  else if (hi && tk) { drag = { k: "tkx", x0: x, v0: tk.him_x, it: tk }; SEL = { kind: "tk", i: ED.takeovers.indexOf(tk) }; }
  else if (hi && hm && hm.mode !== "full") { drag = { k: "him", x0: x, v0: hm.x, it: hm }; SEL = { kind: "him", i: ED.him.indexOf(hm) }; }
  else if (b && Array.isArray(b.crop ?? [.5, .5]) && !["camera", "black"].includes(b.src) && !tk) { b.crop = b.crop ?? [.5, .5]; drag = { k: "crop", x0: x, y0: y, v0: [...b.crop], it: b }; SEL = { kind: "bg", i: ED.bg.indexOf(b) }; }
  else { UNDO.pop(); drag = null; return; }
  renderInsp(); document.querySelectorAll(".blk.sel").forEach(el => el.classList.remove("sel"));
});
cv.addEventListener("pointermove", e => {
  if (!drag) { const [x, y] = cvPt(e); cv.style.cursor = Math.abs(y - CAP_Y) < 45 ? "ns-resize" : HIM_BOX && x > HIM_BOX.px && x < HIM_BOX.px + HIM_BOX.nw && y > HIM_BOX.py ? "ew-resize" : "grab"; return; }
  const [x, y] = cvPt(e); dirty = true;
  if (drag.k === "cap") ED.look.caption_y = +Math.min(.9, Math.max(.06, drag.v0 + (y - drag.y0) / H)).toFixed(3);
  if (drag.k === "him") drag.it.x = +Math.min(1, Math.max(0, drag.v0 + (x - drag.x0) / W)).toFixed(3);
  if (drag.k === "tkx") drag.it.him_x = +Math.min(1, Math.max(0, drag.v0 + (x - drag.x0) / W)).toFixed(3);
  if (drag.k === "crop") {   // the picture follows the hand
    const im = img(drag.it.src), [sw, sh] = cover(im.naturalWidth || W, im.naturalHeight || H);
    drag.it.crop = [+Math.min(1, Math.max(0, drag.v0[0] - (x - drag.x0) / sw)).toFixed(3), +Math.min(1, Math.max(0, drag.v0[1] - (y - drag.y0) / sh)).toFixed(3)];
  }
  draw();
});
cv.addEventListener("pointerup", () => { if (drag) { drag = null; renderInsp(); renderTL(); msg("Changed (unsaved)"); } });
cv.addEventListener("wheel", e => {
  const [x, y] = cvPt(e), hm = find(ED.him, T);
  if (!(HIM_BOX && x > HIM_BOX.px && x < HIM_BOX.px + HIM_BOX.nw && y > HIM_BOX.py) || !hm || hm.mode === "full" || activeTk(T)) return;
  e.preventDefault(); UNDO.push(JSON.stringify(ED)); hm.scale = +Math.min(1.2, Math.max(.2, hm.scale * (e.deltaY < 0 ? 1.03 : .97))).toFixed(3); dirty = true; SEL = { kind: "him", i: ED.him.indexOf(hm) }; draw(); renderInsp(); renderTLSoon();
}, { passive: false });

// ---------------------------------------------------------------- library
function replaceImage(i, src) {
  const known = CREDITS()[src];
  change(() => { const it = ED.bg[i]; it.src = src; it.crop = [.5, .5]; if (known) it.credit = known; else delete it.credit; SEL = { kind: "bg", i }; }, known ? "Image swapped" : "Image swapped: add its credit");
}
async function buildLib() {
  const names = BASE ? (await (await fetch(BASE + "/media/list.json")).json()) : Object.keys(TREE).filter(p => p.startsWith(ED.media.dir + "/imgs/")).map(p => p.slice(ED.media.dir.length + 6));
  const g = $("libgrid"); g.innerHTML = "";
  for (const n of names.sort().reverse()) {
    const im = document.createElement("img"); im.draggable = true; im.title = n; im.dataset.n = n; g.appendChild(im);
    media("thumbs/" + n + ".jpg").then(u => { if (u) { im.src = u; THUMB[n] = u; document.querySelectorAll(`.bgb`).forEach(() => {}); } });
    im.ondragstart = e => e.dataTransfer.setData("text/studio-img", n);
    im.onclick = () => { if (SEL && SEL.kind === "bg") replaceImage(SEL.i, n); else msg("Select a background block first, or drag the image onto one"); };
  }
  setTimeout(renderTL, 1500);
}
function libUsed() { const u = new Set(ED.bg.map(x => x.src)); document.querySelectorAll("#libgrid img").forEach(i => i.classList.toggle("used", u.has(i.dataset.n))); }

// ---------------------------------------------------------------- render: saves, then asks GitHub to render (reel-cloud.yml runs on render-request.json)
async function render() {
  if (BASE) { msg("Render needs the real project (test mode)"); return; }
  if (ISSUES.some(x => x.m !== "image without a credit" && !x.m.startsWith("on screen only")) && !confirm(`${ISSUES.length} rule problems. Render anyway?`)) return;
  if (!(await save())) return;
  msg("Starting the render on GitHub…");
  let sha = null; const r0 = await gh(`contents/reels/${PROJ}/render-request.json?ref=main`); if (r0.ok) sha = (await r0.json()).sha;
  try { await putFile(`reels/${PROJ}/render-request.json`, JSON.stringify({ project: PROJ, at: new Date().toISOString(), from: "reel studio" }, null, 1) + "\n", sha, "Reel Studio: render " + PROJ); }
  catch (e) { msg("Render request failed: " + e.message); return; }
  msg("Render started: about 6 min on 8 GitHub machines. Claude can send it to you when it's done."); pollRuns(Date.now());
}
async function pollRuns(since) {
  const r = await gh("actions/workflows/reel-cloud.yml/runs?per_page=1"); if (!r.ok) return;
  const run = (await r.json()).workflow_runs?.[0]; if (!run || new Date(run.created_at) < since - 60000) { setTimeout(() => pollRuns(since), 15000); return; }
  if (run.status !== "completed") { msg(`Rendering on GitHub (${run.status})… started ${new Date(run.created_at).toLocaleTimeString()}`); setTimeout(() => pollRuns(since), 20000); }
  else msg(run.conclusion === "success" ? "Render done. Download it from the GitHub run, or ask Claude to send it." : "Render failed: tell Claude.");
}

// ---------------------------------------------------------------- keys + buttons
$("play").onclick = () => playing ? pause() : play();
$("undo").onclick = undo; $("redo").onclick = redo; $("save").onclick = save; $("render").onclick = render;
$("split").onclick = splitAt; $("del").onclick = del; $("addtk").onclick = addTk;
$("zin").onclick = () => zoom(1.5); $("zout").onclick = () => zoom(1 / 1.5);
$("issues").onclick = () => $("issuelist").classList.toggle("on");
$("key").onclick = () => { $("tok").value = LS.get("tok", ""); $("login").classList.add("on"); };
$("tokok").onclick = () => { LS.set("tok", $("tok").value.trim()); $("login").classList.remove("on"); boot(); };
addEventListener("keydown", e => {
  if (e.target.matches("input, select, textarea")) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === "s") { e.preventDefault(); save(); return; }
  if (k === " ") { e.preventDefault(); playing ? pause() : play(); }
  else if (k === "s") splitAt();
  else if (k === "delete" || k === "backspace") del();
  else if (k === "escape") { SEL = null; renderTL(); renderInsp(); }
  else if (k === "arrowright" || k === "arrowleft") { e.preventDefault(); const ws = WD(), i = ws.findIndex(w => w.s > T + .01); const j = k === "arrowright" ? i : Math.max(0, (i < 0 ? ws.length : i) - 2); if (ws[j]) { seek(ws[j].s + .01); placePlayhead(true); } }
});
addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

// ---------------------------------------------------------------- boot
async function boot() {
  $("proj").textContent = PROJ;
  if (!BASE && !LS.get("tok", "")) { $("login").classList.add("on"); msg("Add your GitHub key"); return; }
  try { await loadEdit(); } catch (e) { if (e.message === "key") { $("login").classList.add("on"); msg("That key can't open the project"); } else msg("Couldn't load: " + e.message); return; }
  const draft = LS.get("studio-draft-" + PROJ, "");
  if (draft && draft !== JSON.stringify(ED) && confirm("You have unsaved changes from last time on this computer. Bring them back?")) { UNDO.push(JSON.stringify(ED)); ED = JSON.parse(draft); dirty = true; }
  await document.fonts.load("75px Anton");
  msg("Loading your take (first time only: about 30 MB)…");
  const [tu, au] = await Promise.all([media("take.mp4"), media("alpha.mp4")]);
  vTake.src = tu; vAlpha.src = au;
  media("peaks.json").then(u => u && fetch(u).then(r => r.json()).then(p => { PEAKS = p; drawWave(); }));
  for (const x of ED.takeovers) tkVid(x.clip);
  for (const x of ED.bg) if (!["camera", "black"].includes(x.src)) img(x.src);
  await buildLib(); renderTL(); renderInsp();
  vTake.addEventListener("loadeddata", () => { seek(T); msg(dirty ? "Restored your unsaved changes" : "Ready"); }, { once: true });
  requestAnimationFrame(loop);
}
window.studio = { get ED() { return ED; }, seek, draw, get T() { return T; } };   // for tests and the headless renderer
boot();
