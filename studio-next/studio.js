"use strict";
// REEL STUDIO v1 (elements, keyframes, effects, transitions, ramps: elements.js, motion.js, gl.js, effects.glsl). One file (reels/<project>/edit.json in Pogaldock/clip-fetch) holds the whole edit.
// Claude builds the first cut into it; Rowan changes it here; Render runs the same file on GitHub.
// Times are SOURCE seconds of the take. Rowan slides everything himself: no automatic cutting, no pause rules.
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
  const j = await r.json(); SHA = j.sha; ED = JSON.parse(b64dec(j.content)); SHARED = JSON.stringify(ED);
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
  try { const snap = JSON.stringify(ED); SHA = await putFile(`reels/${PROJ}/edit.json`, dump(ED), SHA, "Reel Studio: Rowan's edit"); SHARED = snap; LS.set("studio-base-" + PROJ, SHARED); dirty = JSON.stringify(ED) !== snap; LS.set("studio-draft-" + PROJ, dirty ? JSON.stringify(ED) : ""); msg("Saved " + new Date().toLocaleTimeString()); return true; }
  catch (e) {
    if (/sha|match|conflict/i.test(e.message)) { if ((save.again = (save.again || 0) + 1) > 4) { save.again = 0; msg("Couldn't save just now, trying again shortly"); return false; } try { const m = await togetherNow(); const ok = !dirty || await save(); save.again = 0; if (m) msg(m); return ok; } catch (x) { save.again = 0; msg("Save failed: " + x.message); return false; } }
    msg("Save failed: " + e.message); return false;
  }
}

// ---------------------------------------------------------------- time rules
const P = () => ED.pauses, WD = () => ED.words;
const inPause = t => P().find(([a, b]) => a + .02 < t && t < b - .02);
const speech = t => t - P().reduce((s, [a, b]) => s + (a < t ? Math.max(0, Math.min(t, b) - a) : 0), 0);
function speechInv(sp) { let lo = 0, hi = ED.keep.at(-1)[1] + 5; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (speech(m) < sp) lo = m; else hi = m; } return hi; }
const tkEnd = x => x.s + x.dur;
let ALT = false; addEventListener("keydown", e => { ALT = e.altKey; }); addEventListener("keyup", e => { ALT = e.altKey; });
function snapWord(t) {   // sticks to a word start only when it's within a few pixels (hold Alt to never stick)
  return snapT(t, PRESSED?.k);   // elements.js: every edge, word, beat and the playhead pull within 8 px
}
const keepAt = t => ED.keep.find(([a, b]) => a <= t && t < b);
const END = () => Math.max(...ED.keep.map(k => k[1]));
const segOf = t => ED.keep.findIndex(([a, b]) => a <= t && t < b);
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const find = (lst, t) => lst.find(x => x.s <= t && t < x.e);
const activeTk = t => ED.takeovers.find(x => x.s <= t && t < x.s + x.dur);
const capAt = t => ED.captions.find(c => !c.stk && c.s <= t && t < c.e);   // words of a building opening line are drawn by stack.js
const underTk = c => ED.takeovers.some(x => !x.caps && x.s < c.e && c.s < x.s + x.dur);   // captions are switched off while a takeover is on screen
function wordAt(t) { let wd = null; for (const w of WD()) { if (w.s <= t + .02) wd = w; else break; } return wd; }

// ---------------------------------------------------------------- media elements
const vTake = document.createElement("video"), vAlpha = document.createElement("video");
vTake.preload = vAlpha.preload = "auto"; vAlpha.muted = true; vTake.playsInline = vAlpha.playsInline = true;
const PHONE = Q.get("phone") ? Q.get("phone") !== "0" : LS.get("studio-view", "") ? LS.get("studio-view", "") === "phone" : Math.min(innerWidth, screen.width || 1e4) < 700 || (matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600);   // phone.js draws the phone layout
// while paused, a video gets one seek at a time and then straight the newest one: a finger drags faster than a phone can jump
function vGo(v, t) { if (!playing && v.seeking) { v._w = t; return; } v._w = null; v.currentTime = t; }
const vNext = v => v.addEventListener("seeked", () => { if (v._w != null) { const t = v._w; v._w = null; v.currentTime = t; } });
vNext(vTake); vNext(vAlpha);
const TKV = {}, IMGS = {}, THUMB = {}, VDUR = {};
const gifHolder = document.createElement("div"); gifHolder.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:.01;pointer-events:none";
document.body.appendChild(gifHolder);   // animated GIF/WebP only animate when they're in the page
async function tkVid(clip) {
  if (TKV[clip]) return TKV[clip];
  const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.playsInline = true; TKV[clip] = v; vNext(v); v.addEventListener("loadedmetadata", () => { VDUR["tk:" + clip] = v.duration; });
  const u = await media("takeovers/" + clip); if (u) v.src = u; v.addEventListener("seeked", () => { REDRAW = 1; }); return v;
}
// Animated GIF/WebP are decoded frame by frame (ImageDecoder) and drawn at the frame for the playhead time,
// so they move when you play AND when you scrub, timed like the render (from the start of their block).
const ANIM = {};
const URLS = {};   // images that live on the web (from your library or a search): name -> address; the render downloads them
let EXP = null;   // export.js: making the finished video right here
const YOU = i => EXP ? EXP.you[i] : (i ? vAlpha : vTake).readyState >= 2 ? (i ? vAlpha : vTake) : null;   // the frame of you, and of your cut-out
let CLEAN = 0;   // tools.js: 1 = the picture without elements, captions, credit and filter; 2 = without you either
let URLHOOK = null;   // bring.js: files made in this session
const imgURL = async name => { const l = URLHOOK && URLHOOK(name); if (l) return l; const u = await media("imgs/" + name); if (u) return u; const x = URLS[name] || ([...ED.bg, ...(ED.over || [])].find(b => b.src === name && b.url) || (ED.bin || []).find(b => b.name === name))?.url; return x || null; };
function img(name) {
  if (isVid(name)) return { naturalWidth: 0 };   // clips open when the playhead gets near them (pool below)
  if (IMGS[name]) return IMGS[name];
  const im = new Image(); IMGS[name] = im; gifHolder.appendChild(im);
  imgURL(name).then(async u => {
    if (!u) return; im.onload = () => draw(); im.crossOrigin = "anonymous"; im.onerror = () => { if (im.crossOrigin) { im.removeAttribute("crossorigin"); im.src = u; } }; im.src = u;   // readable copy first (effects need it), plain copy if the site refuses
    if (/\.(gif|webp|png)$/i.test(name) && "ImageDecoder" in window && !PHONE) animLoad(name, u);
  });
  return im;
}
async function animLoad(name, u) {   // every frame of a moving picture, ready to draw. On a phone smaller, only near the playhead, and thrown away after
  if (ANIM[name] || animLoad.on[name]) return; animLoad.on[name] = 1;
    try { u = u || await imgURL(name); if (!u) return;
      const buf = await (await fetch(u, { mode: "cors" })).arrayBuffer(), b = new Uint8Array(buf, 0, 12);
      const type = b[0] === 0x47 && b[1] === 0x49 ? "image/gif" : b[8] === 0x57 && b[9] === 0x45 ? "image/webp" : b[1] === 0x50 && b[2] === 0x4e ? "image/png" : null;
      if (!type || !(await ImageDecoder.isTypeSupported(type))) { STILL.add(name); return; }
      const dec = new ImageDecoder({ data: buf, type }); await dec.tracks.ready;
      const n = Math.min(160, dec.tracks.selectedTrack.frameCount); if (n < 2) { STILL.add(name); dec.close(); return; }
      const frames = [], cum = [], big = PHONE ? Math.min(400, Math.sqrt(48e6 / 4 / n)) : 720; let tot = 0;
      for (let i = 0; i < n; i++) {
        const { image } = await dec.decode({ frameIndex: i }); const sc = Math.min(1, big / Math.max(1, PHONE ? Math.sqrt(image.displayWidth * image.displayHeight) : image.displayWidth));
        frames.push(await createImageBitmap(image, { resizeWidth: Math.round(image.displayWidth * sc), resizeHeight: Math.round(image.displayHeight * sc) }));
        tot += Math.max(.02, (image.duration || 1e5) / 1e6); cum.push(tot); image.close();
      }
      dec.close(); ANIM[name] = { frames, cum, w: frames[0].width, h: frames[0].height }; draw();
    } catch (e) { STILL.add(name); console.warn("animation decode", name, e); } finally { delete animLoad.on[name]; }
}
animLoad.on = {}; const STILL = new Set();
let PHWHAT = null, PDRAG = false;   // phone.js: a finger is dragging something on the timeline
const VIDS = {}; let VIDNOW = new Set(), SLOT = "";
function vid(name, key = name) {   // a background that is a video clip (YouTube clips, dropped .mp4): plays in step with the playhead
  if (VIDS[key]) return VIDS[key];
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.crossOrigin = "anonymous"; VIDS[key] = v; vNext(v); v.addEventListener("loadedmetadata", () => { VDUR[name] = v.duration; });
  v.addEventListener("seeked", () => { REDRAW = 1; }); imgURL(name).then(u => { if (u && VIDS[key] === v) v.src = u; }); return v;
}
// ---- the pool: a phone can only play a handful of videos at once, and even a laptop wastes memory on 33. Only the clips on screen and the next ones stay open
const shut = v => { v.pause(); if (v.src.startsWith("blob:")) URL.revokeObjectURL(v.src); v.removeAttribute("src"); v.load(); };
let POOLAT = 0; const VMAX = PHONE ? 3 : 8;
function pool() {
  const o = OUT(T), want = [...VIDNOW], L = [...ED.bg, ...(ED.over || [])], near = [];
  for (const x of L) { if (!x.src || x.src === "camera" || x.src === "black" || x.src[0] === "@") continue; const a = OUT(x.s), b = OUT(x.e), d = a > o ? a - o : b < o ? (o - b) * (playing ? 9 : 1.5) : 0; if (d < (PHONE ? 5 : 12)) near.push([d, x.src, x]); }
  near.sort((p, q) => p[0] - q[0]);
  for (const [, n, x] of near) if (isVid(n)) { const k = L.indexOf(x) < ED.bg.length ? n : n + "@" + x.id; if (!want.includes(k)) want.push(k); }
  const keep = new Set(want.slice(0, Math.max(VMAX, VIDNOW.size)));
  for (const k of Object.keys(VIDS)) if (!keep.has(k)) { shut(VIDS[k]); delete VIDS[k]; }
  for (const k of keep) if (!VIDS[k]) { const n = k.includes("@") ? k.slice(0, k.lastIndexOf("@")) : k, v = vid(n, k), x = near.find(q => q[1] === n); if (x && x[0] > 0) v.addEventListener("loadeddata", () => { if (!VIDNOW.has(k)) vGo(v, Math.min(v.duration - .05, x[2].in || 0)); }, { once: true }); }   // waiting at its first frame
  const tks = ED.takeovers.filter(k => !k.fx).map(k => { const a = OUT(k.s); return [a > o ? a - o : o > a + k.dur ? o - a - k.dur : 0, k.clip]; }).filter(k => k[1] && k[0] < (PHONE ? 4 : 1e9)).sort((p, q) => p[0] - q[0]).slice(0, PHONE ? 2 : 40).map(k => k[1]);
  for (const c of Object.keys(TKV)) if (!tks.includes(c)) { shut(TKV[c]); delete TKV[c]; } for (const c of tks) if (!TKV[c]) tkVid(c);
  if (PHONE) { const g = new Set(near.filter(q => q[0] < 4 && /\.(gif|webp|png)$/i.test(q[1])).map(q => q[1]).slice(0, 4)); for (const n of Object.keys(ANIM)) if (!g.has(n)) { ANIM[n].frames.forEach(f => f.close()); delete ANIM[n]; } if ("ImageDecoder" in window) for (const n of g) if (!STILL.has(n) && !ANIM[n]) animLoad(n); }
}
const POST = {};   // a still of the clip while it opens, instead of black
function poster(name) { const u = THUMB[name]; if (!u) return null; let p = POST[name]; if (!p) { p = POST[name] = new Image(); p.crossOrigin = "anonymous"; p.onload = () => { REDRAW = 1; }; p.src = u; } return p.naturalWidth ? { d: p, w: p.naturalWidth, h: p.naturalHeight } : null; }
function vidFrame(name, t, slot = SLOT, rate = 1) {
  const key = slot ? name + "@" + slot : name, v = vid(name, key); VIDNOW.add(key);
  if (playing && Math.abs(v.playbackRate - rate) > .02) v.playbackRate = Math.max(.0625, Math.min(16, rate));
  if (v.duration) { const D = v.duration, want = ((t % D) + D) % D, off = Math.abs(v.currentTime - want), gap = Math.min(off, D - off); v.loop = true;   // gap: distance round the loop
    if (playing) { if (v.paused) v.play().catch(() => {}); if (gap > Math.min(.25 * Math.max(1, rate), D / 4)) v.currentTime = want; }
    else { if (!v.paused) v.pause(); if (off > .02) vGo(v, Math.min(want, D - .01)); } }
  if (v.readyState < 2) return null; if (isCut(name)) { const w = v.videoWidth >> 1, h = v.videoHeight; return { d: unpack(v, w, h), w, h }; }
  return { d: v, w: v.videoWidth, h: v.videoHeight };
}
const isVid = n => /\.(mp4|webm|mov)$/i.test(n);
let FIXF = null;   // one exact picture of a clip, handed in by whoever is reading the clip straight through (live.js)
function imgFrame(name, t, slot, rate) {   // what to draw for an image at t seconds into its block
  if (FIXF && FIXF.name === name) return FIXF;
  if (isVid(name)) return vidFrame(name, t, slot, rate);
  const a = ANIM[name];
  if (a) { const tt = ((t % a.cum.at(-1)) + a.cum.at(-1)) % a.cum.at(-1); let i = 0; while (i < a.cum.length - 1 && a.cum[i] <= tt) i++; return { d: a.frames[i], w: a.w, h: a.h }; }
  const im = img(name); return im.naturalWidth ? { d: im, w: im.naturalWidth, h: im.naturalHeight } : null;
}

// ---------------------------------------------------------------- the picture (same rules as pipeline/compositor/reel.py)
const cv = $("cv"), ctx = cv.getContext("2d");
const mk = (w = W, h = H, o) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", o)]; };
const [youC, yctx] = mk(), [maskC, mctx] = mk(), [smC, sctx] = mk(54, 96, { willReadFrequently: true });
const NOISE = Array.from({ length: 4 }, (_, k) => { const [c, x] = mk(270, 480); const d = x.createImageData(270, 480); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 128 + (Math.random() - .5) * 120; d.data[i + 1] = 128 + (Math.random() - .5) * 120; d.data[i + 2] = 128 + (Math.random() - .5) * 120; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; });
let HIM_BOX = null, CAP_Y = 0;
// while playing, the picture can be drawn smaller when the phone or laptop can't keep up; paused it is always full size
let QK = 1, QPLAY = 1; function setQ(q) { if (q === QK) return; QK = q; cv.width = Math.round(W * q); cv.height = Math.round(H * q); ctx.setTransform(q, 0, 0, q, 0, 0); REDRAW = 1; }

function cover(iw, ih) { const s = Math.max(W / iw, H / ih); return [iw * s, ih * s]; }
function drawImageItem(it) {
  const f = (it.ramp || it.rate ? imgFrame(it.src, (it.in || 0) + rampT(it, CLK(it.s, T), elLen(it)), SLOT, rampSpeed(it, CLK(it.s, T), elLen(it))) : imgFrame(it.src, bgClock(it, T))) || (CLEAN || !isVid(it.src) || isCut(it.src) ? null : poster(it.src));
  ctx.fillStyle = "#080808"; ctx.fillRect(0, 0, W, H);
  if (!f) return; const im = f.d, iw = f.w, ih = f.h;
  const mode = it.crop ?? [.5, .5];
  const TN = ED.look.tone ?? 1, SAT = 1 - .2 * TN, BR = (1 - .26 * TN) * (it.bright || 1); ctx.save(); ctx.filter = `brightness(${BR}) saturate(${SAT})`;
  if (mode === "tile") {
    const th = ih * W / iw, n = Math.ceil(H / th); let y = -Math.floor((th * n - H) / 2);
    while (y < H) { ctx.drawImage(im, 0, y, W, th); y += th; }
  } else if (mode === "fit") {
    const [sw, sh] = cover(iw, ih); ctx.filter = `blur(${15 * QK}px) brightness(${.55 * BR}) saturate(${SAT})`; ctx.drawImage(im, (W - sw) / 2, (H - sh) / 2, sw, sh);
    ctx.filter = `brightness(${BR}) saturate(${SAT})`; const h2 = ih * W / iw, y0 = Math.max(0, H * .3 - h2 / 2 + 100 * S); ctx.drawImage(im, 0, y0, W, h2);
  } else if (mode === "rot90") {
    const [sw, sh] = cover(ih, iw); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 2); ctx.drawImage(im, -sh / 2, -sw / 2, sh, sw);
  } else {
    const [fx, fy] = mode, [sw, sh] = cover(iw, ih);
    const x = Math.min(Math.max(fx * sw - W / 2, 0), sw - W), y = Math.min(Math.max(fy * sh - H / 2, 0), sh - H);
    ctx.drawImage(im, -x, -y, sw, sh);
  }
  ctx.restore(); ctx.fillStyle = `rgba(60,30,10,${.1 * TN})`; ctx.fillRect(0, 0, W, H);
}
const HIMLOOK = () => ({ move: 0, ...(ED.look.him || {}) });
function himAt(t) {   // size/position of the cut-out at t, gliding from the previous block over "move" seconds (same maths as reel.py him_at)
  const i = ED.him.findIndex(x => x.s <= t && t < x.e), h = ED.him[i] || { scale: .6, x: .5 }, mv = HIMLOOK().move, p = ED.him[i - 1];
  const cur = { scale: h.scale ?? .56, x: h.x ?? .5, y: h.y || 0 };
  if (!(mv > 0) || !p || p.mode === "full" || h.mode === "full" || CLK(h.s, t) >= mv) return cur;
  const k = CLK(h.s, t) / mv, e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  return { scale: p.scale + (cur.scale - p.scale) * e, x: p.x + (cur.x - p.x) * e, y: (p.y || 0) + (cur.y - (p.y || 0)) * e };
}
// your cut-out in one pass on the graphics chip: same edge as the render's (light = solid, 1 px in, slight blur). Falls back to canvas filters without one
const MATTE_FS = `float L(vec2 q){ return dot(texture(uA, q).rgb, vec3(.2125,.7154,.0721)); }
void main(){ float s[25]; for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) s[y * 5 + x] = L(v + uPx * vec2(x - 2, y - 2)); float a = 0.;
  for (int y = 1; y < 4; y++) for (int x = 1; x < 4; x++) { float m = 1.; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) m = min(m, s[(y + j) * 5 + x + i]); a += m * ((x == 2 && y == 2) ? .6187 : (x == 2 || y == 2) ? .0838 : .0114); }
  o = vec4(texture(uT, v).rgb * a, a); }`;
let GPU_ = null; const GPUNAME = () => { if (GPU_ == null) try { const g = document.createElement("canvas").getContext("webgl2"), x = g.getExtension("WEBGL_debug_renderer_info"); GPU_ = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension("WEBGL_lose_context")?.loseContext(); } catch (e) { GPU_ = "none"; } return GPU_; };   // without a real graphics chip the canvas filters are quicker
let MAT = null; function matte() { if (MAT == null && !EXP && !Q.get("gl") && /swiftshader|llvmpipe|software|none/i.test(GPUNAME())) MAT = 0; if (MAT === 0) return null; try { if (!MAT) { MAT = glPass(PXW(), PXH(), MATTE_FS); MAT.c.addEventListener("webglcontextlost", () => { MAT = 0; REDRAW = 1; setTimeout(() => MAT = null, 3000); }); } MAT.run(YOU(0), YOU(1)); return MAT.c; } catch (e) { console.warn("cut-out", e); MAT = 0; return null; } }
function drawHim(scale, xc, lift = 0) {   // your own ready-made animation (ani) sits on top of the size and place
  const hb = find(ED.him, T), an = hb?.ani && !CLEAN ? aniAt(hb, CLK(hb.s, T), Math.max(.01, CLK(hb.s, hb.e))) : null; if (an) { scale *= an.s; xc += an.x; lift -= an.y; if (an.o <= 0 || scale < .01) { HIM_BOX = null; return; } }
  const put = (a, px, py, nw, nh) => { if (!an) { ctx.drawImage(...a, px, py, nw, nh); return; } ctx.save(); ctx.globalAlpha = Math.min(1, an.o); ctx.translate(px + nw / 2, py + nh / 2); ctx.rotate(an.r * Math.PI / 180); ctx.drawImage(...a, -nw / 2, -nh / 2, nw, nh); ctx.restore(); };
  HIM_BOX = null; if (CLEAN & 2) return;
  const vT = YOU(0), vA = YOU(1), N = smC.width, U = W / N; if (!vT || !vA) return;
  let x0 = 999, x1 = -1, y0 = 999, y1 = -1; if (EXP?.box) [x0, y0, x1, y1] = EXP.box; else {
  sctx.drawImage(vA, 0, 0, N, smC.height); const d = sctx.getImageData(0, 0, N, smC.height).data;
  for (let y = 0; y < smC.height; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4] > 25) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return;
  const bx = x0 * U, by = y0 * U, bw = (x1 + 1) * U - bx, bh = Math.min(H, (y1 + 1) * U) - by, from = c => { const k = c.width / W; return [c, bx * k, by * k, bw * k, bh * k]; };
  const nw = bw * scale, nh = bh * scale, px = xc * W - nw / 2, py = H - nh - lift * H, M = matte();
  if (M) { put(from(himFx(M)), px, py, nw, nh); HIM_BOX = { px, py, nw, nh }; return; }
  mctx.clearRect(0, 0, W, H); mctx.filter = "url(#l2a)"; mctx.drawImage(vA, 0, 0, W, H); mctx.filter = "none";
  yctx.globalCompositeOperation = "copy"; yctx.drawImage(vT, 0, 0, W, H);
  yctx.globalCompositeOperation = "destination-in"; yctx.drawImage(maskC, 0, 0); yctx.globalCompositeOperation = "source-over";
  put(from(himFx(youC)), px, py, nw, nh);
  HIM_BOX = { px, py, nw, nh };
}
// ---- the filter on you: a finish preset from the effects site, run by a hidden copy of it (same shaders as the site).
// look.himfx = {preset, amount}. The render does the same on the laptop's graphics chip (pipeline/studio/him_fx.py).
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// ---- brightness check: pictures much darker/brighter than the reel's usual level, each with a suggested fix (never automatic)
function picLevel(it) {   // average brightness (0..1) of what the block shows, after the usual grade
  const f = imgFrame(it.src, bgClock(it, it.s)); if (!f) return null;
  const c = document.createElement("canvas"); c.width = 27; c.height = 48; const g = c.getContext("2d", { willReadFrequently: true });
  try { g.drawImage(f.d, 0, 0, 27, 48); const d = g.getImageData(0, 0, 27, 48).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; return m / (d.length / 4) / 255 * (1 - .26 * (ED.look.tone ?? 1)) * (it.bright || 1); } catch (e) { return null; }
}
function brightnessCheck() {
  const items = ED.bg.map((b, i) => ({ b, i })).filter(({ b }) => !["camera", "black"].includes(b.src) && ED.keep.some(([a, e]) => Math.min(e, b.e) - Math.max(a, b.s) > .1));
  const lv = items.map(x => ({ ...x, L: picLevel(x.b) })).filter(x => x.L != null); if (!lv.length) { $("brList").innerHTML = `<div class="note">Pictures still loading: try again in a few seconds.</div>`; return; }
  const sorted = lv.map(x => x.L).sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)];
  const out = lv.filter(x => x.L < med * .6 || x.L > med * 1.7).map(x => ({ ...x, fix: +Math.max(.5, Math.min(2.4, (x.b.bright || 1) * Math.pow(med / x.L, .7))).toFixed(2) }));
  $("brList").innerHTML = out.length ? out.map((x, k) => `<div class="row" style="gap:6px;align-items:center"><img src="${THUMB[x.b.src] || ""}" style="width:28px;height:40px;object-fit:cover;border-radius:3px">
      <span style="flex:1;font-size:11px">${fmt(OUT(x.b.s))} · ${x.L < med ? "dark" : "bright"} (${Math.round(x.L / med * 100)}% of usual)<br>suggest ${x.b.bright || 1} → <b>${x.fix}</b></span>
      <button data-go="${k}">See</button><button data-ok="${k}">Apply</button></div>`).join("") + `<div class="note">Usual level = the middle of all your pictures. Leave anything that's meant to be dark.</div>`
    : `<div class="note">Everything sits within a normal range of the usual level.</div>`;
  $("brList").querySelectorAll("[data-go]").forEach(b => b.onclick = () => { const x = out[+b.dataset.go]; seek(x.b.s + .05); });
  $("brList").querySelectorAll("[data-ok]").forEach(b => b.onclick = () => { const x = out[+b.dataset.ok]; change(() => { for (const y of ED.bg) if (y.src === x.b.src) y.bright = x.fix; }, `Brightness ${x.fix} on that picture`); });
}
const HIMFX = () => ({ preset: "Off", amount: 1, ...(ED.look.himfx || {}) });
const himrun = document.createElement("iframe"); himrun.style.cssText = "position:fixed;left:-3000px;top:0;width:600px;height:1000px;border:0"; document.body.appendChild(himrun);
let HW = null, HE = null, HFIN = null, HKEY = "", HLOADING = false, HPRESETS = null;
function himWin() { if (HW || HLOADING) return; HLOADING = true; himrun.src = "../index.html#view=1";
  const chk = () => { const w = himrun.contentWindow; if (w && w.headless && w.headless.filterFrame && w.FX && w.FX.list.length) { HW = w; HE = w.eval("E"); HPRESETS = w.headless.presets(); HLOADING = false; if (!selItem() || SEL.kind === "him") renderInsp(); draw(); } else setTimeout(chk, 150); };
  himrun.onload = chk; }
function himFx(src) {   // returns the filtered picture of you (or src untouched when the filter is off / not loaded yet)
  const f = HIMFX(); if (f.preset === "Off" || !(f.amount > 0)) return src;
  if (!HW) { himWin(); return src; }
  const key = f.preset + "|" + f.amount; if (key !== HKEY) { HKEY = key; HFIN = HW.headless.finFor(f.preset, f.amount); }
  try { HW.headless.filterFrame(src, HFIN, T, PXW(), PXH(), false); return HE.cv; } catch (e) { console.warn("him filter", e); return src; }
}
let FI = 0;
function finish(k) { if (CLEAN) return;   // preview of the subtle finish: colour speckle + vignette (halation only shows in the render)
  if (k <= 0) return; if (EXP) return exFinish(k);
  ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = .16 * k; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(NOISE[(FI++ >> 1) % 4], 0, 0, W, H); ctx.restore();
  const g = ctx.createRadialGradient(W / 2, H / 2, H * .2, W / 2, H / 2, H * .62); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${.28 * k})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
const CAP_DEF = { font: "Anton", size: 150, y: .25, color: "#fff5f0", halo: .62, outline: 0, upper: true,
  inFx: "stretch-echo", inDur: .13, stretch: 2.6, echoes: 4, echoGap: 22, split: 10, blur: 14, grow: .5, outFx: "cut", outDur: .1 };
const CS = () => (ED.look.caption = { ...CAP_DEF, ...(ED.look.caption || {}) });
const capText = (c, st) => { let t = c.text.replace(/[,.?!:;“”"]/g, "").replace(/^'|'$/g, ""); return st.upper ? t.toUpperCase() : t; };
// how a caption arrives and leaves; pipeline/compositor/reel.py draw_caption does the same maths, keep them in step
// ---- captions through the real Text Effects engine (look.capfx = a Text Effects design). A hidden copy of the effects site draws
// each word; tools/caption_track.py does the same for the render, so the preview and the reel match.
const fxrun = document.createElement("iframe"); fxrun.style.cssText = "position:fixed;left:-3000px;top:0;width:600px;height:1000px;border:0";
document.body.appendChild(fxrun); let RUN = null, RUNKEY = "", RUNTXT = null;
const encState = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, "");
let RUNW = null, TKW = null;   // one start each: two at once would reload the page under the first, which then waits forever
function runnerWin() { return RUNW ||= new Promise(res => { if (fxrun.dataset.ok) return res(fxrun.contentWindow); fxrun.src = "../index.html#view=1";
  const chk = () => { const w = fxrun.contentWindow; if (w && w.headless && w.FX && w.FX.list.length) { fxrun.dataset.ok = 1; res(w); } else setTimeout(chk, 100); }; fxrun.onload = chk; }); }
// live takeovers (tk.fx = a Text Effects design incl. its text) get their own hidden copy of the effects site
const tkrun = document.createElement("iframe"); tkrun.style.cssText = "position:fixed;left:-3000px;top:0;width:600px;height:1000px;border:0"; document.body.appendChild(tkrun);
let TKRUN = { key: "", w: null, D: 1, loading: "" };
function tkWin() { return TKW ||= new Promise(res => { if (tkrun.dataset.ok) return res(tkrun.contentWindow); tkrun.src = "../index.html#view=1";
  const chk = () => { const w = tkrun.contentWindow; if (w && w.headless && w.FX && w.FX.list.length) { tkrun.dataset.ok = 1; res(w); } else setTimeout(chk, 100); }; tkrun.onload = chk; }); }
function fxState(fx, res, transparent) { const st = { ...fx, exportRes: res, aspect: "9:16", transparent: !!transparent }; delete st.start; delete st.freeze; delete st.cap; return st; }
async function resolveFin(w, st) { if (st.fin && st.fin.preset) { const FP = w.eval("FINISH_PRESETS"); if (FP[st.fin.preset]) st.fin = { ...FP[st.fin.preset], ...st.fin, on: true }; } return st; }
async function loadTk(tk) {
  const key = JSON.stringify(tk.fx); if (TKRUN.key === key || TKRUN.loading === key) return; TKRUN.loading = key;
  const w = await tkWin(); try { const info = await w.headless.load(await resolveFin(w, fxState(tk.fx, 540, false))); TKRUN = { key, w, D: info.duration || 1, loading: "" }; draw(); } catch (e) { TKRUN.loading = ""; msg("Takeover effect didn't load: " + e.message); }
}
const tkSpan = (tk, D) => tk.span ?? (tk.fx ? D : tk.dur);   // seconds of the clip/effect shown across the block: resizing the block stretches it
async function loadRunner() {
  const fx = ED.look.capfx; if (!fx) { RUN = null; return; }
  const key = JSON.stringify(fx); if (key === RUNKEY && RUN) return; RUNKEY = key; RUN = null;
  if (!fx.cap && !fx.start && !fx.freeze) { const r = await capLearn(fx); if (!r || ED.look.capfx !== fx) return; fx.cap = r.cap; renderInsp(); return loadRunner(); }   // a new design: find its clean word once
  const w = await runnerWin(); const st = { ...fx, text: "WORD", transparent: true, exportRes: 540, aspect: "9:16" }; delete st.start; delete st.freeze; delete st.cap;
  if (st.fin && st.fin.preset) { const FP = w.eval("FINISH_PRESETS"); if (FP[st.fin.preset]) st.fin = { ...FP[st.fin.preset], ...st.fin, on: true }; }
  try { await w.headless.load(st); RUN = w; RUNTXT = "WORD"; draw(); } catch (e) { msg("Caption effect didn't load: " + e.message); }
}
// ---- timing (../capclock.js): the word holds, the effect is the change between two words
const capClean = t => t.replace(/[,.?!:;“”"]/g, "").replace(/^'|'$/g, "") || " ";
const capWords = () => ED.captions.filter(c => !c.stk && (keepAt(c.s + .01) || keepAt(c.e - .01))).map(c => [capClean(c.text), OUT(c.s), OUT(c.e), c]).sort((a, b) => a[1] - b[1]);
const capNew = f => ({ ...f, len: +Math.max(.12, Math.min(.4, (f.sw - f.h1) + (f.h0 - f.sw - f.skip + f.D))).toFixed(2), at: "swap", ...(f.score < .45 ? { plain: true } : {}) });
let LEARN = 0; async function capLearn(design, words = ["operations", "through"], cells = 0, known = null) {   // plays the effect once, small and hidden, and finds where its word is clean. cells = also pictures for the strip
  const me = ++LEARN, w = await runnerWin(); RUN = null; RUNKEY = ""; const st = { ...fxState(design, 270, true), text: words[0] }; delete st.cap; const D = (await w.headless.load(await resolveFin(w, st))).duration || 1, n = Math.max(20, Math.min(60, Math.round(D * 24))), c = w.E.cv;
  const [s, g] = mk(54, 96, { willReadFrequently: true }), grab = () => { g.fillStyle = "#000"; g.fillRect(0, 0, 54, 96); g.drawImage(c, 0, 0, 54, 96); const d = g.getImageData(0, 0, 54, 96).data, o = new Float32Array(5184); for (let i = 0; i < 5184; i++) o[i] = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255; return o; };
  w.headless.plain(); let P = grab(); const F = []; if (Math.max(...P) < .15) P = null;   // dark ink on nothing: judged by its shape instead
  const shape = () => { g.globalCompositeOperation = "copy"; g.drawImage(c, 0, 0, 54, 96); g.globalCompositeOperation = "source-over"; const d = g.getImageData(0, 0, 54, 96).data; return Float32Array.from({ length: 5184 }, (_, i) => d[i * 4 + 3] / 255); }, look = P ? grab : shape; if (!P) { w.headless.plain(); P = shape(); }
  if (!known) for (let i = 0; i < n; i++) { w.headless.frame(i / n * D); F.push(look()); if (i % 4 === 3) { await new Promise(r => setTimeout(r)); if (me !== LEARN) return null; } }
  const cap = known || capNew(capFind(F, P, D)), gapped = t => t >= cap.sw ? t + (cap.skip || 0) : t; let pics = null;
  if (cells) { let y0 = 96, y1 = 0; P.forEach((v, i) => { if (v > .12) { const y = Math.floor(i / 54); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } }); const mid = (y0 + y1) / 192, hh = Math.max(.05, (y1 - y0) / 96 * .95), H = c.height, base = (cap.h0 + cap.h1) / 2; pics = [];
    for (const word of words) { w.headless.setText(word); const [q, x] = mk(cells * 120, 60); x.fillStyle = "#000"; x.fillRect(0, 0, q.width, 60); const put = k => { const sh = Math.min(H, Math.max(c.width / 2, H * hh * 2)), sw = Math.min(c.width, sh * 2); x.drawImage(c, (c.width - sw) / 2, Math.max(0, Math.min(H - sh, mid * H - sh / 2)), sw, sh, k * 120, 0, 119, 60); }; for (let k = 0; k < cells; k++) { w.headless.frame(gapped(base + (k + .5) / cells * (D - (cap.skip || 0))) % D); put(k); } const [p2, x2] = mk(120, 60); w.headless.plain(); { const sh = Math.min(H, Math.max(c.width / 2, H * hh * 2)), sw = Math.min(c.width, sh * 2); x2.fillStyle = "#000"; x2.fillRect(0, 0, 120, 60); x2.drawImage(c, (c.width - sw) / 2, Math.max(0, Math.min(H - sh, mid * H - sh / 2)), sw, sh, 0, 0, 119, 60); } pics.push([q, p2]); await new Promise(r => setTimeout(r)); if (me !== LEARN) return null; } }
  return { cap, pics };
}
function capShow(w, words, spans, cap, o, last) {   // draws the right moment for reel time o into the engine's canvas. Gives the word on screen ("" = nothing), and whether it's a still
  const x = capAtTime(spans, cap, o); if (!x) return null; const txt = words[x.i][0]; if (txt !== last) w.headless.setText(txt); if (x.plain) w.headless.plain(); else w.headless.frame(x.t); return { txt, still: x.plain ? x.i : null };
}
function drawCaptionFx(c, st) {
  const fx = ED.look.capfx, txt = c.text.replace(/[,.?!:;“”"]/g, "").replace(/^'|'$/g, "") || " ";
  if (RUNTXT !== txt) { RUN.headless.setText(txt); RUNTXT = txt; }
  let age = T - c.s; if (fx.freeze > 0) age = Math.min(age, fx.freeze);
  RUN.headless.frame(age + (fx.start || 0));
  ctx.drawImage(RUN.E.cv, 0, (st.y - .5) * H, W, H);
}
function drawCaption() { if (CLEAN) return; drawStacks(ctx, W, T);
  const st = CS(), c = capAt(T); CAP_Y = H * st.y;
  { const cap = ED.look.capfx?.cap; if (cap) { if (!RUN) return; const W_ = capWords(), x = capShow(RUN, W_, capSpans(W_, cap), cap, OUT(T), RUNTXT); if (x) { RUNTXT = x.txt; ctx.drawImage(RUN.E.cv, 0, (st.y - .5) * H, W, H); } return; } }
  if (!c) return;
  if (ED.look.capfx) { if (RUN) drawCaptionFx(c, st); return; } const age = T - c.s, left = c.e - T, txt = capText(c, st); let size = st.size * S;
  const F = sz => `${sz}px "${st.font}"`;
  ctx.font = F(size); while (ctx.measureText(txt).width > W * .86 && size > 12) { size -= 2; ctx.font = F(size); }
  const m = ctx.measureText(txt), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, cy = CAP_Y, base = cy + h / 2 - m.actualBoundingBoxDescent, bottom = cy + h / 2;
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  const ki = st.inFx !== "cut" && age < st.inDur ? 1 - age / st.inDur : 0, ko = st.outFx !== "cut" && left < st.outDur ? 1 - left / st.outDur : 0;
  let alpha = 1, blur = 0, sc = 1;
  if (st.inFx === "fade") alpha *= 1 - ki; if (st.inFx === "blur") { blur += st.blur * ki; alpha *= 1 - ki * .7; } if (st.inFx === "scale") { sc *= 1 + st.grow * ki; alpha *= 1 - ki * .5; }
  if (st.outFx === "fade") alpha *= 1 - ko; if (st.outFx === "blur") { blur += st.blur * ko; alpha *= 1 - ko; } if (st.outFx === "scale") { sc *= 1 - .4 * ko; alpha *= 1 - ko; }
  const word = (col, a, dx = 0, dy = 0, sy = 1, extraBlur = 0) => { ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, a)); ctx.fillStyle = col; const b = (blur + extraBlur) * S; if (b > .2) ctx.filter = `blur(${b * QK}px)`;
    ctx.translate(W / 2 + dx, bottom + dy); ctx.scale(sc, sc * sy); ctx.fillText(txt, 0, -m.actualBoundingBoxDescent); ctx.restore(); };
  if (st.halo > 0) { ctx.save(); ctx.globalAlpha = alpha; ctx.filter = `blur(${(5 + blur * S) * QK}px)`; ctx.lineWidth = 9; ctx.strokeStyle = ctx.fillStyle = `rgba(0,0,0,${st.halo})`; ctx.translate(W / 2, bottom); ctx.scale(sc, sc); ctx.translate(-W / 2, -bottom); ctx.strokeText(txt, W / 2, base); ctx.fillText(txt, W / 2, base); ctx.restore(); }
  if (st.outline > 0) { ctx.save(); ctx.globalAlpha = alpha; ctx.lineWidth = st.outline * S * 2; ctx.strokeStyle = "#000"; ctx.translate(W / 2, bottom); ctx.scale(sc, sc); ctx.translate(-W / 2, -bottom); ctx.strokeText(txt, W / 2, base); ctx.restore(); }
  if (st.inFx === "stretch-echo" && ki > 0) {
    const k = ki, sy = 1 + st.stretch * k * k;
    for (let i = st.echoes; i > 0; i--) { const g = Math.max(40, 160 - i * 25); word(`rgb(${g},${g},${g})`, .55 * k * alpha, 0, -i * st.echoGap * S * k, sy); }
    const sh = st.split * S * k; word("rgb(170,60,255)", Math.min(1, .7 * k) * alpha, -sh, 0, sy); word("rgb(80,255,140)", Math.min(1, .7 * k) * alpha, sh, 0, sy); word(st.color, alpha, 0, 0, sy);
  } else word(st.color, alpha);
}
const CRED = () => ({ pos: "top-left", size: 28, ...(ED.look.credit || {}) });
const credUI = () => `<h3 style="margin-top:14px">Credits (all images)</h3><div class="row"><label>where</label><select id="credpos">${["top-left", "top-right", "bottom-left", "bottom-right"].map(o => `<option ${o === CRED().pos ? "selected" : ""}>${o}</option>`).join("")}</select></div>` +
  slider("credit size", CRED().size, 10, 60, 1, v => ED.look.credit = { ...CRED(), size: v });
const wireCred = () => { if ($("credpos")) $("credpos").onchange = e => change(() => { ED.look.credit = { ...CRED(), pos: e.target.value }; }, "Credits: " + e.target.value); };
function drawCredit(c) { if (CLEAN) return;   // same placement maths as reel.py credit()
  if (!c) return; const k = CRED(), top = k.pos.startsWith("top"), left = k.pos.endsWith("left");
  ctx.save(); ctx.font = `${k.size * S}px Anton`; ctx.textAlign = left ? "left" : "right"; ctx.textBaseline = top ? "top" : "bottom"; ctx.fillStyle = "rgba(255,255,255,.53)";
  ctx.fillText(c, left ? 16 * S : W - 16 * S, top ? 16 * S : H - 16 * S); ctx.restore();
}
function draw() {
  if (!ED || (EXP && !EXP.on)) return; VIDNOW.clear();
  const tk = activeTk(T);
  if (tk) {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    if (tk.fx) { if (TKRUN.key === JSON.stringify(tk.fx) && TKRUN.w) { TKRUN.w.headless.frame(CLK(tk.s, T) / tk.dur * tkSpan(tk, TKRUN.D) + (tk.offset || 0)); ctx.drawImage(TKRUN.w.E.cv, 0, 0, W, H); } else loadTk(tk); }
    else { const v = EXP ? EXP.tkf : TKV[tk.clip]; if (v && (EXP || v.readyState >= 2)) ctx.drawImage(v, 0, 0, W, H); }
    { const g = himAt(T); drawHim(g.scale, g.x, g.y); } finish(ED.look.takeover_filter); drawElements(false); if (tk.caps) drawCaption(); return;
  }
  const b = find(ED.bg, T), hm = find(ED.him, T) || { mode: "cutout", scale: .6, x: .5 };
  if ((b && b.src === "camera") || hm.mode === "full") { if (YOU(0)) { yctx.globalCompositeOperation = "copy"; yctx.drawImage(YOU(0), 0, 0, W, H); yctx.globalCompositeOperation = "source-over"; ctx.drawImage(himFx(youC), 0, 0, W, H); } HIM_BOX = null; finish(ED.look.filter); }
  else {
    drawBackground(b); drawElements(true);
    const g = himAt(T); drawHim(g.scale, g.x, g.y); finish(ED.look.filter);
  }
  drawElements(false);
  drawCaption();
  if (b && b.src !== "black" && b.src !== "camera") drawCredit(b.credit);
  for (const [n, v] of Object.entries(VIDS)) if (!VIDNOW.has(n) && !v.paused) v.pause();
}

// ---------------------------------------------------------------- playback
async function syncAux() {
  if (Math.abs(vAlpha.currentTime - T) > (playing ? .12 : .02)) vGo(vAlpha, T);
  if (playing && vAlpha.paused) vAlpha.play().catch(() => {}); if (!playing && !vAlpha.paused) vAlpha.pause();
  const tk = activeTk(T);
  for (const [c, v] of Object.entries(TKV)) if (!tk || tk.fx || tk.clip !== c) { if (!v.paused) v.pause(); }
  if (tk && !tk.fx) {
    const v = await tkVid(tk.clip), rate = tkSpan(tk) / tk.dur, want = (tk.offset ?? .15) + CLK(tk.s, T) * rate, hold = !playing;
    if (Math.abs(v.playbackRate - rate) > .01) v.playbackRate = Math.min(16, Math.max(.0625, rate));
    if (hold) { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > .03) vGo(v, Math.max(0, want)); }
    else { if (Math.abs(v.currentTime - want) > .2) v.currentTime = Math.max(0, want); if (v.paused) v.play().catch(() => {}); }
  }
}
let PLAYSEG = 0, REDRAW = 1, LASTDRAW = 0, DRAWMS = 0;
function seek(t) { T = Math.max(0, Math.min(END(), t)); if (!keepAt(T)) T = SRC(OUT(T)); PLAYSEG = Math.max(0, segOf(T)); vGo(vTake, T); syncAux(); placePlayhead(); draw(); drawBox(); if (playing && typeof sndPlay === "function") sndPlay(); }
function play() { if (!keepAt(T)) seek(ED.keep[0][0]); PLAYSEG = Math.max(0, segOf(T)); playing = true; setQ(QPLAY); SPD.t = 0; vTake.play(); syncAux(); $("play").textContent = "Pause"; if (typeof sndPlay === "function") sndPlay(); }
function pause() { playing = false; setQ(1); vTake.pause(); syncAux(); $("play").textContent = "Play"; if (typeof sndStop === "function") sndStop(); }
vTake.addEventListener("seeked", () => { REDRAW = 1; }); vAlpha.addEventListener("seeked", () => { REDRAW = 1; });
// how well it keeps up while playing: pictures drawn each second. Under 24 for two seconds = a smaller picture while playing
const SPD = { t: 0, dr: 0, fps: 0, bad: 0 };
function speed(now) {
  if (now - (SPD.last || 0) > 400) SPD.t = 0; SPD.last = now;
  if (!SPD.t) { SPD.t = now; SPD.dr = 0; return; } if (now - SPD.t < 1000) return;
  SPD.fps = Math.round(SPD.dr * 1000 / (now - SPD.t)); SPD.bad = SPD.fps < 24 ? SPD.bad + 1 : Math.max(0, SPD.bad - .5); SPD.t = now; SPD.dr = 0;
  if (SPD.bad >= 2 && QPLAY > .5) { QPLAY = QPLAY > .8 ? .72 : .5; SPD.bad = 0; setQ(QPLAY); }
}
function loop() {
  if (EXP) { requestAnimationFrame(loop); return; }
  if (playing) { speed(performance.now());
    T = vTake.currentTime;
    const seg = ED.keep[PLAYSEG];   // at the end of a section, jump to the next section in the reel's order
    if (!seg || T >= seg[1] - .005 || T < seg[0] - .5) { PLAYSEG++; const nx = ED.keep[PLAYSEG]; if (nx) { T = nx[0]; vTake.currentTime = T; } else { pause(); PLAYSEG = 0; } }
    syncAux(); placePlayhead(true);
  }
  const now = performance.now();   // paused and nothing changed: don't redraw 60 times a second (a slow heartbeat catches late loads)
  if (now - POOLAT > 200) { POOLAT = now; pool(); }
  // the reel is 30 pictures a second: a 120 Hz screen doesn't need each one drawn four times
  if (playing ? now - LASTDRAW > 28 : REDRAW || now - LASTDRAW > 400) { REDRAW = 0; LASTDRAW = now; const a = performance.now(); SPD.dr++; draw(); drawBox(); DRAWMS = DRAWMS * .95 + (performance.now() - a) * .05; }
  requestAnimationFrame(loop);
}

// ---- while dragging anything on the timeline, scroll it when the pointer reaches the left or right edge
(() => { let down = false, last = null, timer = null;
  addEventListener("pointerdown", e => { if (e.target.closest && e.target.closest("#scroll")) { down = true; last = e; } }, true);
  addEventListener("pointermove", e => { if (!down) return; last = e; if (!timer) timer = setInterval(edge, 30); }, true);
  addEventListener("pointerup", () => { down = false; clearInterval(timer); timer = null; }, true);
  function edge() { const sc = $("scroll"); if (!down || !last || !sc || (PHONE && !PDRAG)) return; const r = sc.getBoundingClientRect(), z = PHONE ? 26 : 50;
    const d = last.clientX < r.left + z ? -(r.left + z - last.clientX) : last.clientX > r.right - z ? last.clientX - (r.right - z) : 0;
    if (!d) return; const before = sc.scrollLeft; sc.scrollLeft += Math.sign(d) * Math.min(40, 4 + Math.abs(d) * .6);
    if (sc.scrollLeft !== before) dispatchEvent(new PointerEvent("pointermove", { clientX: last.clientX, clientY: last.clientY, buttons: 1, bubbles: true })); }
})();
// ---------------------------------------------------------------- edits (every change goes through here: undo, checks, redraw)
// ---------------------------------------------------------------- live sync with Claude: autosave a few seconds after each change,
// and pick up Claude's commits to edit.json (checked every 15 s) without a button press
let saveTimer = null, syncing = false;
function autosave() { if (BASE) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (dirty && !drag) save(); }, 4000); }
setInterval(() => { if (dirty && !drag && !BASE) autosave(); }, 5000);
async function pullRemote(force) {
  if (BASE || syncing || !SHA) return; syncing = true;
  try {
    const r = await gh(`contents/reels/${PROJ}/edit.json?ref=main`, { cache: "no-store" }); if (!r.ok) return;
    const j = await r.json(); if (j.sha === SHA && !force) return;
    if (drag) return; if (dirty && !force) { const m = await togetherNow(); if (m) msg(m); if (dirty) autosave(); return; }
    const c = await (await gh(`commits?path=reels/${PROJ}/edit.json&per_page=1`)).json();
    { const was = JSON.parse(SHARED || JSON.stringify(ED)), now = JSON.parse(b64dec(j.content)); carry(was, now); ED = now; } SHA = j.sha; SHARED = JSON.stringify(ED); LS.set("studio-base-" + PROJ, SHARED); dirty = false;
    if (SEL && !listOf(SEL.kind)[SEL.i]) SEL = null;
    for (const x of ED.bg) if (!["camera", "black"].includes(x.src)) img(x.src);
    renderTL(); renderInsp(); checks(); draw(); renderCapPanel(); loadRunner();
    msg("Updated by Claude: " + ((c[0]?.commit?.message || "").replace(/^Reel Studio: /, "")));
  } finally { syncing = false; }
}
setInterval(() => pullRemote(), 15000);
function change(fn, label) {
  UNDO.push(JSON.stringify(ED)); if (UNDO.length > 200) UNDO.shift(); REDO.length = 0;
  fn(); dirty = true; autosave(); setTimeout(() => { renderCapPanel(); loadRunner(); }, 0); LS.set("studio-draft-" + PROJ, JSON.stringify(ED)); if (label) msg(label + " (unsaved)");
  renderTL(); renderInsp(); checks(); draw();
}
function undo() { if (!UNDO.length) return; REDO.push(JSON.stringify(ED)); ED = JSON.parse(UNDO.pop()); dirty = true; autosave(); renderCapPanel(true); loadRunner(); renderTL(); renderInsp(); checks(); draw(); msg("Undone"); }
function redo() { if (!REDO.length) return; UNDO.push(JSON.stringify(ED)); ED = JSON.parse(REDO.pop()); dirty = true; autosave(); renderCapPanel(true); renderTL(); renderInsp(); checks(); draw(); msg("Redone"); }
const listOf = kind => kind === "el" ? OVER() : kind === "bg" ? ED.bg : kind === "him" ? ED.him : kind === "cap" ? ED.captions : kind === "mus" ? (ED.music = ED.music || []) : kind === "sfx" ? (ED.sfx = ED.sfx || []) : ED.takeovers;
const selItem = () => SEL ? listOf(SEL.kind)[SEL.i] : null;

function splitAt() {
  if (SEL && SEL.kind === "el") return splitEl(); if (SEL && (SEL.kind === "mus" || SEL.kind === "sfx")) return splitSound();
  const t = +T.toFixed(3); let kind = SEL && SEL.kind !== "tk" ? SEL.kind : "bg";
  if (kind === "cap") { const C = ED.captions, i = SEL.i, c = C[i], ws = c.text.split(/\s+/); if (ws.length < 2 || !(c.s < t && t < c.e)) { msg("Split a caption with 2+ words, playhead inside it"); return; }
    const k = Math.ceil(ws.length / 2); change(() => { C.splice(i + 1, 0, { ...c, s: t, text: ws.slice(k).join(" ") }); c.text = ws.slice(0, k).join(" "); c.e = t; }, "Caption split"); return; }
  const lst = listOf(kind), i = lst.findIndex(x => x.s < t && t < x.e);
  if (i < 0 || t - lst[i].s < .05 || lst[i].e - t < .05) { msg("Put the playhead inside the block you want to split"); return; }
  change(() => { const [a, b] = cutBlock(lst[i], t); lst.splice(i, 1, a, b); SEL = { kind, i: i + 1 }; }, "Split at " + fmt(t));
}
function del() {
  if (!SEL) return; const lst = listOf(SEL.kind), i = SEL.i;
  if (["tk", "cap", "el", "mus", "sfx"].includes(SEL.kind)) change(() => { lst.splice(i, 1); SEL = null; }, "Removed");
  else { if (lst.length < 2) return; change(() => { const x = lst[i]; if (i > 0) lst[i - 1].e = x.e; else lst[1].s = x.s; lst.splice(i, 1); SEL = null; }, "Removed (the block before fills the gap)"); }
}
function addTk() {
  const t = +T.toFixed(3), clips = [...new Set(ED.takeovers.map(x => x.clip))];
  change(() => { ED.takeovers.push({ s: t, dur: 1.8, clip: clips[0] || "", effect: "", text: "", him_x: .78, offset: .15 }); ED.takeovers.sort((a, b) => a.s - b.s); SEL = { kind: "tk", i: ED.takeovers.findIndex(x => x.s === t) }; }, "Takeover added");
}

// ---------------------------------------------------------------- checks: Rowan's rules, live
let ISSUES = [];
function checks() {
  const I = [];
  ED.bg.forEach((x, i) => { if (!["camera", "black"].includes(x.src) && !(x.credit || "").trim()) I.push({ k: "bg", i, t: x.s, m: "image without a credit" });
    else if (x.creditCheck) I.push({ k: "bg", i, t: x.s, m: `credit "${x.credit}" is only the website: who made it?` }); });
  OVER().forEach((x, i) => { if (x.src[0] !== "@" && !(x.credit || "").trim()) I.push({ k: "el", i, t: x.s, m: "image without a credit" }); });
  ED.bg.forEach((x, i) => { if (x.e - x.s < .2) I.push({ k: "bg", i, t: x.s, m: `on screen only ${(x.e - x.s).toFixed(2)} s` }); });
  const nchk = ED.captions.filter(c => c.check).length;
  ED.takeovers.forEach((x, i) => { const n = ED.takeovers[i + 1]; if (n && tkEnd(x) > n.s + .01) I.push({ k: "tk", i, t: x.s, m: "overlaps the next takeover" }); });
  ISSUES = I; const b = $("issues"); b.className = I.length ? "bad" : "ok"; b.textContent = (I.length ? `${I.length} ${I.length > 1 ? "problems" : "problem"}` : "OK") + (nchk ? ` · ${nchk} captions to check` : "");
  document.querySelectorAll(".blk.bad").forEach(e => e.classList.remove("bad"));
  for (const x of I) { const el = document.querySelector(`.blk[data-k="${x.k}"][data-i="${x.i}"]`); if (el) el.classList.add("bad"); }
  $("issuelist").innerHTML = (I.map((x, j) => `<div data-j="${j}">${fmt(x.t)} · ${x.k === "el" ? "element" : x.k === "bg" ? "background" : x.k === "him" ? "you" : "takeover"}: ${x.m}</div>`).join("") || "<div>No problems.</div>") +
    (nchk ? `<div style="color:#f5a04a;cursor:default">Orange captions = where your words differ from the script (or I'm unsure): check them, double-click to retype.</div>` : "");
  $("issuelist").querySelectorAll("[data-j]").forEach(d => d.onclick = () => { const x = I[+d.dataset.j]; SEL = { kind: x.k, i: x.i }; seek(x.t + .05); renderTL(); renderInsp(); scrollTo(x.t); });
}

// ---------------------------------------------------------------- timeline
const LANES = [["ruler", 20, ""], ["voice", 54, "Voice"], ["cap", 32, "Captions"], ["tk", 28, "Takeovers"], ["el", 25, "Elements"], ["bg", 46, "Backgrounds"], ["him", 34, "You"], ["mus", 20, "Music"], ["sfx", 18, "SFX"]];   // sound.js setLanes() resizes these
// The timeline shows the reel as it will play: parts of the take that were ripple-deleted are gone and everything after slides left.
// Items keep SOURCE times (seconds of the take); OUT/SRC convert. ED.keep = the parts of the take that stay.
// sections of the take play in ED.keep's order (they can be moved around); a time inside a cut maps to where the next part (by take time) starts
const OUT = t => { let o = 0; for (const [a, b] of ED.keep) { if (a <= t && t < b) return o + t - a; o += b - a; }
  let best = null, ob = 0, o2 = 0; for (const [a, b] of ED.keep) { if (a >= t && (best === null || a < best)) { best = a; ob = o2; } o2 += b - a; } return best === null ? OUTLEN() : ob; };
const SRC = o => { for (const [a, b] of ED.keep) { if (o < b - a) return a + o; o -= b - a; } return ED.keep.at(-1)[1]; };
// Clocks inside blocks run on REEL time: a clip/GIF/takeover starts from its beginning where it first shows, and plays on
// smoothly across your cuts instead of skipping what was cut. A block split from the same clip (same picture, touching)
// carries on from the first part. pipeline/compositor/reel.py does the same (clock / bg_clock): keep them in step.
const CLK = (s, t) => Math.max(0, OUT(t) - OUT(s));
function bgClock(it, t) {
  let i = ED.bg.indexOf(it), h = it;
  while (i > 0 && ED.bg[i - 1].src === h.src && Math.abs(ED.bg[i - 1].e - h.s) < 1e-3) { i--; h = ED.bg[i]; }
  return CLK(h.s, t) + (h.in || 0);
}
const OUTLEN = () => ED.keep.reduce((n, [a, b]) => n + b - a, 0);
const TAKELEN = () => ED.len || vTake.duration || ED.keep.at(-1)[1];
const X = t => OUT(t) * PXS, TX = x => SRC(Math.max(0, x) / PXS);
let RANGE = null;   // selected stretch of time [a, b] in source seconds (all layers)
function rippleDelete(a, b, label) {
  if (b - a < .01) return;
  change(() => {
    const k = [];
    for (const [x, y] of ED.keep) { if (y <= a || x >= b) k.push([x, y]); else { if (a - x > .01) k.push([x, +a.toFixed(3)]); if (y - b > .01) k.push([+b.toFixed(3), y]); } }
    if (k.length) ED.keep = k; RANGE = null;
  }, label || `Removed ${(OUT(b) - OUT(a)).toFixed(2)} s from every layer`);
  seek(SRC(OUT(a)) + .001);
}
function dragCut(e, i, which) {   // i: the cut before keep part i. "start" moves keep[i][0], "end" moves keep[i-1][1]. Everything follows the audio.
  e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, K = ED.keep, v0 = which === "start" ? K[i][0] : K[i - 1][1]; let started = false;
  const mv = ev => {
    const d = (ev.clientX - x0) / PXS; if (!started && Math.abs(ev.clientX - x0) < 2) return;
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; }
    if (which === "start") { const lo = i > 0 ? K[i - 1][1] : 0; K[i][0] = +Math.min(K[i][1] - .05, Math.max(lo, v0 + d)).toFixed(3); T = K[i][0] + .001; }
    else { const hi = i < K.length ? K[i][0] : TAKELEN(); K[i - 1][1] = +Math.max(K[i - 1][0] + .05, Math.min(hi, v0 + d)).toFixed(3); T = Math.max(K[i - 1][0], K[i - 1][1] - .25); }
    dirty = true; vTake.currentTime = T; syncAux(); renderTL(); msg(which === "start" ? `Next part starts ${(K[i][0] - v0 >= 0 ? "+" : "") + (K[i][0] - v0).toFixed(2)} s` : `Part before ends ${(K[i - 1][1] - v0 >= 0 ? "+" : "") + (K[i - 1][1] - v0).toFixed(2)} s`);
  };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (!started) return;
    // parts that now touch become one again
    for (let j = ED.keep.length - 1; j > 0; j--) if (ED.keep[j][0] - ED.keep[j - 1][1] < .005) { ED.keep[j - 1][1] = ED.keep[j][1]; ED.keep.splice(j, 1); }
    autosave(); renderTL(); checks(); previewCut(); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function previewCut() {   // play 1 s either side of the playhead so you hear the cut
  const o = OUT(T); seek(SRC(Math.max(0, o - 1))); play(); const stopAt = o + 1;
  const chk = () => { if (!playing) return; if (OUT(T) >= stopAt) pause(); else requestAnimationFrame(chk); }; requestAnimationFrame(chk);
}
function restoreCut(i) {   // bring back what was cut between keep part i-1 and i (i = 0: the start, i = keep.length: the end)
  const K0 = ED.keep; if (i > 0 && i < K0.length && K0[i][0] < K0[i - 1][1]) { msg("These two sections were moved around: drag them back to undo, or Ctrl+Z"); return; }
  change(() => { const K = ED.keep; if (i === 0) K[0][0] = 0; else if (i === K.length) K[K.length - 1][1] = +TAKELEN().toFixed(3); else { K[i - 1][1] = K[i][1]; K.splice(i, 1); } }, "Cut brought back");
}
function nudgeRange(side, dir, big) {   // Ctrl+arrows move the start of the selection, Alt+arrows its end (Shift = bigger steps)
  if (!RANGE) { msg("Select a silence first (N)"); return; }
  const st = (big ? .1 : .02) * dir, i = side === "start" ? 0 : 1, o = OUT(RANGE[i]) + st, lim = OUTLEN();
  let v = SRC(Math.max(0, Math.min(lim, o)));
  if (i === 0) v = Math.min(v, SRC(OUT(RANGE[1]) - .02)); else v = Math.max(v, SRC(OUT(RANGE[0]) + .02));
  RANGE[i] = +v.toFixed(3); drawRange(); seek(i === 0 ? RANGE[0] : SRC(Math.max(0, OUT(RANGE[1]) - .3)));
  msg(`Selection ${(OUT(RANGE[1]) - OUT(RANGE[0])).toFixed(2)} s: Delete removes it`);
}
function drawRange() {   // the red selection, with both edges draggable
  let d = $("rng"); if (!RANGE) { d?.remove(); return; }
  if (!d) { d = document.createElement("div"); d.id = "rng"; $("content").appendChild(d); }
  d.style.left = X(RANGE[0]) + "px"; d.style.width = Math.max(2, X(RANGE[1]) - X(RANGE[0])) + "px";
  d.innerHTML = `<span>${(OUT(RANGE[1]) - OUT(RANGE[0])).toFixed(2)} s · <b class="rdel">Delete</b></span><i class="re l"></i><i class="re r"></i>`;
  d.querySelector(".rdel").onpointerdown = e => { e.stopPropagation(); e.preventDefault(); rippleDelete(RANGE[0], RANGE[1]); };
  d.querySelectorAll(".re").forEach((h, k) => h.onpointerdown = e => {
    e.preventDefault(); e.stopPropagation(); const r = liveRect();
    const mv = ev => { const v = TX(ev.clientX - r.left); if (k === 0) RANGE[0] = +Math.min(v, SRC(OUT(RANGE[1]) - .02)).toFixed(3); else RANGE[1] = +Math.max(v, SRC(OUT(RANGE[0]) + .02)).toFixed(3); drawRange(); seek(k === 0 ? RANGE[0] : SRC(Math.max(0, OUT(RANGE[1]) - .3))); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  });
}
function gaps() {   // every silence still in the reel: before the first word, between words, after the last word (source seconds)
  const ws = WD().filter(w => keepAt(w.s + .01)), G = [], P = .04;
  if (ws.length) G.push([ED.keep[0][0], ws[0].s - P]);
  for (let i = 0; i < ws.length - 1; i++) G.push([ws[i].e + P, ws[i + 1].s - P]);
  if (ws.length) G.push([ws.at(-1).e + P, ED.keep.at(-1)[1]]);
  return G.filter(([a, b]) => OUT(b) - OUT(a) > .12);
}
function nextGap(back) {   // select the next (or previous) silence; pressing again moves on even if you didn't delete it
  const G = gaps(), from = RANGE ? OUT(RANGE[0]) : OUT(T) - .01;
  const g = back ? G.filter(([a]) => OUT(a) < from - .01).at(-1) : G.find(([a]) => OUT(a) > from + (RANGE ? .01 : 0));
  if (!g) { msg(back ? "No silence before this" : "No more silences after this"); return; }
  RANGE = g; seek(g[0]); renderTL(); scrollTo(g[0]);
  msg(`Silence of ${(OUT(g[1]) - OUT(g[0])).toFixed(2)} s selected: Delete removes it, N next, Shift+N back`);
}
function splitAt2(t) { for (const lst of [ED.bg, ED.him]) { const i = lst.findIndex(x => x.s + .03 < t && t < x.e - .03); if (i >= 0) lst.splice(i, 1, ...cutBlock(lst[i], t)); } }
function moveSection(k, to) {   // reorder the take: section k goes before section "to" (in reel order). Everything tied to it follows.
  if (to === k || to === k + 1) return;
  change(() => { const [a, b] = ED.keep[k]; splitAt2(a); splitAt2(b); const seg = ED.keep.splice(k, 1)[0]; ED.keep.splice(to > k ? to - 1 : to, 0, seg); RANGE = null; }, "Moved a section");
}
function bladeAll() {   // cut every layer at the playhead
  const t = +T.toFixed(3);
  change(() => { splitAt2(t); const k = segOf(t); if (k >= 0 && t - ED.keep[k][0] > .03 && ED.keep[k][1] - t > .03) ED.keep.splice(k, 1, [ED.keep[k][0], t], [t, ED.keep[k][1]]); }, "Cut all layers (and the audio) at " + fmt(OUT(t)));
}
let waveC = null, PEAKS = null; const WLC = document.createElement("canvas").getContext("2d");
const liveRect = () => ({ get left() { return $("content").getBoundingClientRect().left; }, get width() { return $("content").offsetWidth; } });   // where the timeline is now, not where it was when the drag began
const scrolled = () => { const x = $("scroll").scrollLeft; return () => $("scroll").scrollLeft - x; };
function renderTL() {
  const content = $("content"), dur = OUTLEN() + 1;
  if (!PXS) PXS = Math.max(6, ($("scroll").clientWidth - 20) / 12);   // opens showing ~12 s, so caption words are readable and easy to grab; − / Ctrl+wheel to see more
  content.style.width = dur * PXS + "px"; content.innerHTML = "";
  { const L = LANES.find(l => l[0] === "el"); if (L) L[1] = elRows() * ELH + 4; $("app").style.gridTemplateRows = `44px 1fr ${LANES.reduce((n, l) => n + l[1], 0) + 44}px`; BOXKEY = ""; }
  $("labels").innerHTML = LANES.map(([, h, n]) => `<div style="height:${h}px">${n}</div>`).join("");
  const lane = {}; for (const [k, h] of LANES) { const d = document.createElement("div"); d.className = "lane"; d.style.height = h + "px"; d.dataset.lane = k; content.appendChild(d); lane[k] = d; }
  // ruler: cut parts of the take shaded, seconds marks
  const step = PXS > 60 ? 1 : PXS > 20 ? 5 : 10; let rh = "";
  for (let s = 0; s <= dur; s += step) rh += `<div class="wl" style="left:${s * PXS + 2}px;top:3px;color:#666">${fmt(s).replace(".0", "")}</div><div style="position:absolute;left:${s * PXS}px;top:12px;bottom:0;width:1px;background:#333"></div>`;
  lane.ruler.innerHTML = rh; lane.ruler.style.cursor = "pointer";
  // a red mark where something was cut: double-click it to bring the cut bit back
  const K = ED.keep, marks = [];
  if (K[0][0] > .01) marks.push([0, 0]); for (let i = 1; i < K.length; i++) marks.push([i, OUT(K[i][0])]); if (TAKELEN() - K.at(-1)[1] > .05) marks.push([K.length, OUTLEN()]);
  for (const [i, o] of marks) {
    const m = document.createElement("div"); m.className = "cutm"; m.style.left = o * PXS - 4 + "px"; m.title = "Cut here. Double-click to bring it all back"; m.ondblclick = ev => { ev.stopPropagation(); restoreCut(i); }; m.onpointerdown = ev => ev.stopPropagation(); lane.ruler.appendChild(m);
    // two handles under the mark, on the voice row: left = end of the part before the cut, right = start of the part after it
    if (i > 0) { const h = document.createElement("div"); h.className = "cuth l"; h.style.left = o * PXS - 13 + "px"; h.title = "Drag: more or less of the end before this cut"; h.onpointerdown = ev => dragCut(ev, i, "end"); lane.voice.appendChild(h); }
    if (i < K.length) { const h = document.createElement("div"); h.className = "cuth r"; h.style.left = o * PXS + 1 + "px"; h.title = "Drag left to bring back the start of the next word, right to trim more"; h.onpointerdown = ev => dragCut(ev, i, "start"); lane.voice.appendChild(h); }
  }
  // voice: waveform, pauses hatched, cut parts dark
  { const key = PXS + JSON.stringify(ED.keep) + !!PEAKS; if (!waveC || waveC._k !== key) { waveC = document.createElement("canvas"); waveC.id = "wave"; waveC.width = Math.min(32000, dur * PXS); waveC.height = 62; waveC._k = key; drawWave(); } lane.voice.appendChild(waveC); }   // the voice is only drawn again when the zoom or a cut changed
  let wlEnd = -1; if (PXS >= (PHONE ? 130 : 30)) for (const w of WD()) { if (!keepAt(w.s + .01)) continue; const d = document.createElement("div"); const x = X(w.s) + 1; if (x < wlEnd) continue; WLC.font = "10px Inter"; wlEnd = x + WLC.measureText(w.w).width + 3; d.className = "wl"; d.style.left = x + "px"; d.textContent = w.w; lane.voice.appendChild(d); }   // a word that would land on the one before is left out until you zoom in
  // captions = script words
  ED.captions.forEach((c, i) => { const hid = underTk(c), d = blk("cap", i, c.s, c.e, "capb" + (c.check ? " chk" : "") + (hid ? " hid" : ""), c.text); d.title = hid ? "Hidden: a takeover is on screen here (the takeover's own text replaces captions)" : "Drag to move · drag the ends to resize · double-click to retype · M merges with the next"; d.ondblclick = () => editCap(i); handles(d, "cap", i, true, true); lane.cap.appendChild(d); });
  // takeovers
  ED.takeovers.forEach((x, i) => { const d = blk("tk", i, x.s, tkEnd(x), "tkb", (x.text || x.clip).replace(/\n/g, " ")); handles(d, "tk", i, false, true); lane.tk.appendChild(d); });
  // backgrounds (chained: dragging an edge moves the cut between two images)
  ED.bg.forEach((x, i) => {
    const d = blk("bg", i, x.s, x.e, "bgb", ""); const name = x.src === "camera" ? "camera" : x.src === "black" ? "black" : (x.src.replace(/^[\d_r-]+/, "").replace(/\.\w+$/, "") || x.src);
    const th = THUMB[x.src] || (x.url ? (/cloudfront/.test(x.url) ? arenaStill(x.url) : x.url) : null); if (th) d.innerHTML = `<img src="${th}">`; d.insertAdjacentHTML("beforeend", `<span>${name}</span>`);
    handles(d, "bg", i, i > 0, false);
    // drop in the middle = replace; in the left/right quarter = insert (the block is halved, the new image takes that half)
    const zone = e => { const r = d.getBoundingClientRect(), f = (e.clientX - r.left) / r.width, edge = Math.max(.25, Math.min(.45, 14 / r.width)); return f < edge ? "l" : f > 1 - edge ? "r" : "m"; };
    d.ondragover = e => { e.preventDefault(); const z = zone(e); d.classList.remove("drop", "insl", "insr"); d.classList.add(z === "m" ? "drop" : z === "l" ? "insl" : "insr"); d.dataset.hint = z === "m" ? "replace" : "insert here"; };
    d.ondragleave = () => d.classList.remove("drop", "insl", "insr");
    d.ondrop = e => { e.preventDefault(); const z = zone(e); d.classList.remove("drop", "insl", "insr"); const src = e.dataTransfer.getData("text/studio-img");
      if (z === "m") { if (src) replaceImage(i, src); else if (e.dataTransfer.files.length) dropFiles(e.dataTransfer.files, i); }
      else { if (src) insertImage(i, z, src); else if (e.dataTransfer.files.length) dropFiles(e.dataTransfer.files, i, z); } };
    lane.bg.appendChild(d);
  });
  if (lane.el) renderElLane(lane.el);
  for (const o of beatsReel()) { const m = document.createElement("div"); m.className = "beat"; m.style.left = o * PXS + "px"; (lane.mus || lane.ruler).appendChild(m); }
  if (typeof renderSoundLanes === "function") renderSoundLanes(lane);
  ED.him.forEach((x, i) => { const d = blk("him", i, x.s, x.e, "youb", x.mode === "full" ? "full frame (camera)" : `size ${x.scale} · x ${x.x}`); handles(d, "him", i, i > 0, false); lane.him.appendChild(d); });
  const ph = document.createElement("div"); ph.id = "ph"; content.appendChild(ph); placePlayhead();
  drawRange();
  // ruler: click/drag = move playhead. Voice row (or Shift+drag anywhere empty) = select a stretch of time across all layers
  content.onpointerdown = e => {
    if (e.target.closest(".blk")) return; const r = liveRect(), lane = e.target.closest(".lane")?.dataset.lane;
    if (lane === "voice" || e.shiftKey) selectRange(e, r); else { RANGE = null; document.getElementById("rng")?.remove(); scrub(e, r); }
  };
  libUsed(); checks();
}
function selectRange(e, r) {
  if (document.activeElement && document.activeElement.matches("input, select, textarea")) document.activeElement.blur();
  const x0 = e.clientX - r.left; let moved = false;
  const t0 = TX(x0), k0 = segOf(t0), whole = k0 >= 0 && RANGE && Math.abs(RANGE[0] - ED.keep[k0][0]) < .002 && Math.abs(RANGE[1] - ED.keep[k0][1]) < .002;
  if (whole && !e.shiftKey) return moveSectionDrag(e, r, k0);
  const mv = ev => { const x = ev.clientX - r.left; if (!moved && Math.abs(x - x0) < 4) return; moved = true; const a = TX(Math.min(x0, x)), b = TX(Math.max(x0, x));
    RANGE = [a, b]; drawRange(); seek(a); };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up);
    if (!moved) { const k = segOf(TX(x0)); seek(TX(x0)); if (k >= 0) { RANGE = [...ED.keep[k]]; drawRange(); msg(`Section selected (${(ED.keep[k][1] - ED.keep[k][0]).toFixed(2)} s): Delete removes it · drag it to move it · B cuts at the playhead`); } }
    else msg("Delete removes the selected time from every layer (Esc to cancel)"); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function moveSectionDrag(e, r, k) {   // drag a selected section along the voice row; drop where the green line is
  const x0 = e.clientX; let mark = null, to = null;
  const bounds = () => { const out = [0]; let o = 0; for (const [a, b] of ED.keep) { o += b - a; out.push(o); } return out; };
  const B = bounds();
  const mv = ev => { if (!mark && Math.abs(ev.clientX - x0) < 6) return;
    if (!mark) { mark = document.createElement("div"); mark.style.cssText = "position:absolute;top:0;bottom:0;width:3px;background:var(--acc);z-index:7;pointer-events:none"; $("content").appendChild(mark); }
    const o = (ev.clientX - r.left) / PXS; let bi = 0; B.forEach((v, j) => { if (Math.abs(v - o) < Math.abs(B[bi] - o)) bi = j; }); to = bi; mark.style.left = B[bi] * PXS - 1 + "px"; };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); mark?.remove(); if (to == null) return; moveSection(k, to); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function scrub(e, r) {
  const go = ev => seek(TX(ev.clientX - r.left)); go(e);
  const mv = ev => go(ev), up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function drawWave() {
  if (!waveC) return; const g = waveC.getContext("2d"), h = waveC.height; g.clearRect(0, 0, waveC.width, h);
  if (!PEAKS) return; g.fillStyle = "#6f8a3a"; const r = PEAKS.rate;
  for (let x = 0; x < waveC.width; x++) { const s0 = TX(x), s1 = TX(x + 1), a = Math.floor(s0 * r), b = Math.max(a + 1, Math.floor((s1 > s0 ? s1 : s0 + 1 / PXS) * r)); let m = 0; for (let i = a; i < b && i < PEAKS.peaks.length; i++) m = Math.max(m, PEAKS.peaks[i]); const y = Math.min(1, m * 1.6) * (h / 2 - 2); g.fillRect(x, h / 2 - y, 1, y * 2 || 1); }
}
function blk(k, i, s, e, cls, label) {
  const d = document.createElement("div"); d.className = "blk " + cls + (SEL && SEL.kind === k && SEL.i === i ? " sel" : "");
  d.dataset.k = k; d.dataset.i = i; d.style.left = X(s) + "px"; d.style.width = Math.max(3, X(e) - X(s) - 1) + "px"; if (X(e) - X(s) < .5) d.style.display = "none"; if (label) d.textContent = label;
  d.onpointerdown = ev => { if (ev.target.classList.contains("h")) return; ev.stopPropagation(); if (manyClick(ev, k, i, d)) return; SEL = { kind: k, i }; renderInsp(); document.querySelectorAll(".blk.sel, .blk.many").forEach(b => b.classList.remove("sel", "many")); d.classList.add("sel"); if (!(T >= s && T < e)) seek(s + .01); if (k === "tk" || k === "cap") dragMove(ev, k, i); if (k === "bg") (ev.shiftKey ? slipClip(ev, i) : dragSwap(ev, i, d)); };
  return d;
}
function handles(d, kind, i, left, right) {
  if (left) { const h = document.createElement("div"); h.className = "h l"; d.appendChild(h); h.onpointerdown = e => kind === "cap" ? dragCapEdge(e, i, "s") : dragEdge(e, kind, i); }
  if (right) { const h = document.createElement("div"); h.className = "h r"; d.appendChild(h); h.onpointerdown = e => kind === "cap" ? dragCapEdge(e, i, "e") : dragDur(e, i); }
}
function dragCapEdge(e, i, side) {   // resize one caption; a neighbour it runs into gets trimmed
  e.preventDefault(); e.stopPropagation(); const C = ED.captions, c = C[i], r = liveRect(); let started = false;
  const mv = ev => {
    let t = snapWord(TX(ev.clientX - r.left));
    if (side === "s") { t = Math.min(t, c.e - .08); if (C[i - 1]) t = Math.max(t, C[i - 1].s + .08); } else { t = Math.max(t, c.s + .08); if (C[i + 1]) t = Math.min(t, C[i + 1].e - .08); }
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; }
    c[side] = +t.toFixed(3);
    if (side === "s" && C[i - 1] && C[i - 1].e > c.s) C[i - 1].e = c.s; if (side === "e" && C[i + 1] && C[i + 1].s < c.e) C[i + 1].s = c.e;
    dirty = true; seek(side === "s" ? c.s + .01 : c.e - .03); renderTL(); msg(`"${c.text}" ${fmt(c.s)} to ${fmt(c.e)}`);
  };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); renderInsp(); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function editCap(i) { const c = ED.captions[i], v = prompt("Caption", c.text); if (v != null && v.trim()) change(() => { c.text = v.trim(); delete c.check; }, "Caption changed"); }
function mergeCap() { if (!SEL || SEL.kind !== "cap") return; const C = ED.captions, i = SEL.i; if (!C[i + 1]) return; change(() => { C[i].text += " " + C[i + 1].text; C[i].e = C[i + 1].e; if (C[i + 1].check) C[i].check = true; C.splice(i + 1, 1); }, "Captions merged"); }
function dragEdge(e, kind, i) {   // move the cut between item i-1 and item i
  e.preventDefault(); e.stopPropagation(); const lst = listOf(kind), r = liveRect(), hook = kind === "bg" ? hooked(lst[i].s) : null; let started = false;
  const mv = ev => {
    const t = snapWord(TX(ev.clientX - r.left)); if (t <= lst[i - 1].s + .05 || t >= lst[i].e - .05 || t === lst[i].s) return;
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; }
    lst[i - 1].e = t; lst[i].s = t; hook?.(t); dirty = true; seek(t + .02); renderTL(); msg(`Cut moved to ${fmt(t)}`);
  };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); renderInsp(); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
const CONTENT = ["src", "crop", "credit", "url", "in", "bright", "fx", "k", "ramp", "rate", "mv"];   // what moves with a background when blocks swap (the time slot stays, and so does the transition into it)
function dragSwap(e, i, el) {   // drag a background onto another: they trade places
  const x0 = e.clientX; let ghost = null, target = null;
  const mv = ev => {
    if (!ghost && Math.abs(ev.clientX - x0) < 6) return;
    if (!ghost) { ghost = el.cloneNode(true); ghost.style.cssText += `;position:fixed;top:${el.getBoundingClientRect().top}px;width:${Math.min(160, el.offsetWidth)}px;opacity:.75;pointer-events:none;z-index:50`; document.body.appendChild(ghost); }
    ghost.style.left = ev.clientX - 20 + "px";
    const over = document.elementFromPoint(ev.clientX, el.getBoundingClientRect().top + 10)?.closest(".bgb");
    if (target && target !== over) target.classList.remove("drop"); target = over && over !== el ? over : null; if (target) target.classList.add("drop");
  };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); ghost?.remove(); if (!target) return; target.classList.remove("drop");
    const j = +target.dataset.i, A = ED.bg[i], B = ED.bg[j];
    change(() => { const a = {}, b = {}; for (const k of CONTENT) { a[k] = A[k]; b[k] = B[k]; } for (const k of CONTENT) { if (b[k] === undefined) delete A[k]; else A[k] = b[k]; if (a[k] === undefined) delete B[k]; else B[k] = a[k]; } ridersSwap(A, B); SEL = { kind: "bg", i: j }; }, "Swapped, with everything on them");
  };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function slipClip(e, i) {   // Shift+drag a video background: slide which part of the clip plays (the block stays put)
  const it = ED.bg[i]; if (!isVid(it.src)) { msg("Shift+drag slides a clip's start: this background is a still image"); return; }
  const x0 = e.clientX, v0 = it.in || 0, dur = VDUR[it.src] || 999; let started = false;
  const mv = ev => { const d = (x0 - ev.clientX) / PXS; if (!started && Math.abs(d) < .01) return; if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; }
    it.in = +Math.max(0, Math.min(dur - .1, v0 + d)).toFixed(2); dirty = true; draw(); msg(`Clip starts ${it.in.toFixed(2)} s in`); };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (started) { autosave(); renderInsp(); } };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function dragMove(e, k, i) {   // slide a takeover or a caption (keeps its length)
  const x0 = e.clientX, sc = scrolled(), it = listOf(k)[i], s0 = it.s, L = k === "cap" ? it.e - it.s : 0; let started = false;
  const mv = ev => { if (Math.abs(ev.clientX - x0) < 4 && !started) return; let t = snapWord(SRC(Math.max(0, OUT(s0) + (ev.clientX - x0 + sc()) / PXS)));
    if (k === "cap") { const C = ED.captions; if (C[i - 1]) t = Math.max(t, C[i - 1].e); if (C[i + 1]) t = Math.min(t, C[i + 1].s - L); t = +Math.max(0, t).toFixed(3); }
    if (t === it.s) return;
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; } it.s = t; if (k === "cap") it.e = +(t + L).toFixed(3); dirty = true; seek(t + .02); renderTL(); msg(`Starts at ${fmt(t)}`); };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (started) { ED.takeovers.sort((a, b) => a.s - b.s); renderTL(); renderInsp(); renderCapPanel(true); autosave(); } };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function dragDur(e, i) {   // takeover length, in seconds of talking (pauses don't count)
  e.preventDefault(); e.stopPropagation(); const x = ED.takeovers[i], r = liveRect(); let started = false;
  const mv = ev => { const t = snapWord(TX(ev.clientX - r.left)); const d = +Math.max(.2, t - x.s).toFixed(2); if (d === x.dur) return;
    if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; if (x.span == null && !x.fx) x.span = x.dur; } x.dur = d; dirty = true; seek(Math.max(x.s, tkEnd(x) - .05)); renderTL(); msg(`Takeover lasts ${d}s`); };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); renderInsp(); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function placePlayhead(follow) {
  if (ED && ED.captions) markNow();
  const ph = $("ph"); if (ph) ph.style.left = X(T) + "px"; $("tc").textContent = fmt(OUT(T)) + " / " + fmt(OUTLEN()) + "  " + (capAt(T)?.text || "");
  if (follow) { const sc = $("scroll"), x = X(T); if (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - 40) sc.scrollLeft = x - 60; }
}
function scrollTo(t) { const sc = $("scroll"); sc.scrollLeft = Math.max(0, X(t) - sc.clientWidth / 3); }
function zoom(f, cx) { const sc = $("scroll"), at = TX(sc.scrollLeft + (cx ?? sc.clientWidth / 2)); PXS = Math.max(4, Math.min(200, PXS * f)); renderTL(); sc.scrollLeft = X(at) - (cx ?? sc.clientWidth / 2); }
// Timeline wheel: sideways = scroll along, up/down (or Ctrl/pinch) = zoom around the pointer, Shift+wheel = scroll along.
// Zoom follows how far you scroll (touchpads send many small steps) and redraws at most once a frame.
let zoomAcc = 0, zoomX = 0, zoomRAF = 0;
$("scroll").addEventListener("wheel", e => {
  const sc = $("scroll"), dx = e.deltaX, dy = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
  if (e.shiftKey && !e.ctrlKey) { e.preventDefault(); sc.scrollLeft += dy || dx; return; }
  if (!e.ctrlKey && !e.metaKey && Math.abs(dx) > Math.abs(dy)) return;   // sideways swipe: the browser scrolls
  e.preventDefault(); zoomAcc += dy * (e.ctrlKey ? 2.5 : 1); zoomX = e.clientX - sc.getBoundingClientRect().left;
  if (!zoomRAF) zoomRAF = requestAnimationFrame(() => { zoomRAF = 0; const f = Math.exp(-zoomAcc * .0025); zoomAcc = 0; if (Math.abs(f - 1) > .002) zoom(f, zoomX); });
}, { passive: false });

// ---------------------------------------------------------------- inspector
const CREDITS = () => { const m = {}; for (const x of ED.bg) if (x.credit) m[x.src] = x.credit; return m; };
function slider(label, val, min, max, step, on) {
  const id = "s" + Math.random().toString(36).slice(2, 8);
  setTimeout(() => { const el = $(id); if (!el) return; let started = false;
    el.oninput = () => { if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; } on(+el.value); $(id + "v").textContent = (+el.value).toFixed(2); dirty = true; draw(); renderTLSoon(); };
    el.onchange = () => { started = false; checks(); autosave(); }; el.ondblclick = () => { el.value = el.defaultValue; el.oninput(); }; });
  return `<div class="row"><label>${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="v" id="${id}v">${(+val).toFixed(2)}</span></div>`;
}
let tlTimer = null; const renderTLSoon = () => { clearTimeout(tlTimer); tlTimer = setTimeout(renderTL, 250); };
function renderInsp() {
  const box = $("insp"), it = selItem();
  if (it && (SEL.kind === "mus" || SEL.kind === "sfx")) { soundInsp(box, it); return; }
  if (!it) {
    box.innerHTML = capStyleUI() + youUI(null) + credUI() + `<h3 style="margin-top:16px">Finish</h3>` +
      slider("finish", ED.look.filter, 0, 1.5, .05, v => ED.look.filter = v) + slider("finish on takeovers", ED.look.takeover_filter, 0, 1.5, .05, v => ED.look.takeover_filter = v) +
      slider("tone pictures down for captions (0 = full colour)", ED.look.tone ?? 1, 0, 1, .05, v => ED.look.tone = v) +
      `<h3 style="margin-top:16px">Brightness</h3><div class="row"><button id="brCheck">Check picture brightness</button></div><div id="brList"></div>` +
      `<div class="note">Click any block on the timeline to change it. Everything slides freely; edges stick to a word only when you're right next to one (hold Alt to stop that).</div>`;
    wireCapStyle(); wireCred(); wireYou(); $("brCheck").onclick = brightnessCheck; return;
  }
  if (SEL.kind === "el") { elInsp(box, it); return; }
  if (SEL.kind === "cap") {
    box.innerHTML = `<h3>Caption · ${fmt(it.s)} to ${fmt(it.e)}</h3>
      <div class="row"><label>text</label><input type="text" id="capt" value="${it.text.replace(/"/g, "&quot;")}"></div>` +
      (it.check ? `<div class="warn">Differs from the script, or I'm not sure of the word. <button id="capok">It's right</button></div>` : "") +
      (underTk(it) ? `<div class="note" style="color:#c9a0ff">Not shown: a takeover is on screen here, and its own text replaces the captions. Move the takeover or this caption if you want it seen.</div>` : "") +
      `<div class="note">Drag the block to move it, its ends to change when it shows. S splits it at the playhead (2+ words), M merges it with the next one, Delete removes it.</div>` + stackUI(it) + capStyleUI() + `<div class="note">The style applies to all captions.</div>`; wireStack(it);
    $("capt").onchange = e => change(() => { it.text = e.target.value.trim() || it.text; delete it.check; }, "Caption changed");
    if ($("capok")) $("capok").onclick = () => change(() => { delete it.check; }, "Caption checked");
    wireCapStyle(); return;
  }
  if (SEL.kind === "bg") {
    const m = it.crop ?? [.5, .5], focus = Array.isArray(m);
    box.innerHTML = `<h3>Background · ${fmt(it.s)} to ${fmt(it.e)}</h3>` +
      (["camera", "black"].includes(it.src) ? `<div class="note">${it.src === "camera" ? "Your camera, full frame." : "Black."}</div>` :
        `<img class="pv pvs" src="${THUMB[it.src] || (it.url ? (/cloudfront/.test(it.url) ? arenaStill(it.url) : it.url) : "")}"><div class="note" style="word-break:break-all">${it.src}</div>
        <div class="row"><label>crop</label><div class="seg">${["focus", "fit", "tile", "rot90"].map(k => `<button data-m="${k}" class="${(focus ? "focus" : m) === k ? "on" : ""}">${k === "fit" ? "whole + blur" : k === "rot90" ? "rotate" : k}</button>`).join("")}</div></div>` +
        (isVid(it.src) ? slider("start into clip (s)", it.in || 0, 0, Math.max(1, (VDUR[it.src] || 10) - .1), .05, v => it.in = +v.toFixed(2)) + `<div class="note">Or Shift+drag the block to slide the clip.</div>` : "") +
        slider("brightness", it.bright || 1, .4, 2.5, .05, v => it.bright = +v.toFixed(2)) +
        (focus ? slider("focus left–right", m[0], 0, 1, .01, v => it.crop = [+v.toFixed(3), it.crop[1]]) + slider("focus up–down", m[1], 0, 1, .01, v => it.crop = [it.crop[0], +v.toFixed(3)]) + `<div class="note">Or drag the picture.</div>` : "") +
        `<div class="row"><label>credit</label><input type="text" id="cred" value="${(it.credit || "").replace(/"/g, "&quot;")}" placeholder="who made it · where"></div>` +
        (!(it.credit || "").trim() ? `<div class="warn">Every outside image needs a credit.</div>` : "")) +
      `<div class="row"><label>show</label><div class="seg"><button id="toCam">camera</button><button id="toBlack">black</button></div></div>
       <div class="note">Drag an image from the left onto this block to swap it.</div>` + credUI();
    wireCred();
    box.querySelectorAll("[data-m]").forEach(b => b.onclick = () => change(() => { it.crop = b.dataset.m === "focus" ? [.5, .5] : b.dataset.m; }, "Crop: " + b.textContent));
    const c = $("cred"); if (c) c.onchange = () => change(() => { it.credit = c.value.trim(); delete it.creditCheck; }, "Credit changed");
    $("toCam").onclick = () => change(() => { it.src = "camera"; delete it.crop; delete it.credit; }, "Camera");
    $("toBlack").onclick = () => change(() => { it.src = "black"; delete it.crop; delete it.credit; }, "Black");
    bgExtras(box, it, SEL.i);
  } else if (SEL.kind === "him") {
    box.innerHTML = `<h3>You · ${fmt(it.s)} to ${fmt(it.e)}</h3>
      <div class="row"><label>look</label><div class="seg"><button id="mFull" class="${it.mode === "full" ? "on" : ""}">full frame</button><button id="mCut" class="${it.mode !== "full" ? "on" : ""}">cut out</button></div></div>` +
      (it.mode !== "full" ? youUI(it) : "");
    $("mFull").onclick = () => change(() => { it.mode = "full"; }, "Full frame"); $("mCut").onclick = () => change(() => { it.mode = "cutout"; it.scale ??= .55; it.x ??= .5; }, "Cut out"); wireYou();
    if (it.mode !== "full") { const d = document.createElement("div"); d.innerHTML = `<h3 style="margin-top:14px">Animate you</h3><div class="note">For this block of you. The way in plays at its start, the way out at its end.</div>` + aniUI(it); box.append(d); wireAni(it, d); }
  } else {
    const clips = [...new Set(ED.takeovers.map(x => x.clip).filter(Boolean))], live = !!it.fx;
    const full = live ? TKRUN.D : (VDUR["tk:" + it.clip] || 0) - (it.offset ?? .15), span = tkSpan(it, TKRUN.D);
    box.innerHTML = `<h3>Takeover · ${fmt(OUT(it.s))} ("${wordAt(it.s + .02)?.w || ""}")</h3>
      <div class="row"><button id="tkEdit" class="big" style="flex:1">Edit this effect…</button></div>` +
      (live ? `<div class="row"><label>text</label><textarea id="tkText" rows="2" style="flex:1;background:var(--bg);border:1px solid var(--line);border-radius:6px;color:inherit;padding:4px 6px">${it.fx.text || ""}</textarea></div>
        <div class="note">Live effect: <b>${it.fx.effect}</b>. <a href="#" id="tkClip" style="color:var(--dim)">use the rendered clip instead</a></div>`
        : `<div class="row"><label>clip</label><select id="clip">${clips.map(c => `<option ${c === it.clip ? "selected" : ""}>${c}</option>`).join("")}</select></div>
        <div class="note">Rendered clip of <b>${it.effect || "?"}</b> "${(it.text || "").replace(/\n/g, " / ")}". Edit it to make it a live effect you can change here.</div>`) +
      slider("length on screen (s)", it.dur, .2, 8, .05, v => { if (it.span == null && !it.fx) it.span = it.dur; it.dur = +v.toFixed(2); }) +
      `<div class="note">Resizing stretches what's shown (now ${span.toFixed(2)} s of the ${live ? "effect" : "clip"}, ${(span / it.dur).toFixed(2)}× speed).</div>
      <div class="row"><div class="seg"><button id="tkWhole">play the whole ${live ? "effect" : "clip"}</button><button id="tkReal">normal speed</button></div></div>` +
      `<div class="row"><label>captions</label><div class="seg"><button id="tkCaps" class="${it.caps ? "on" : ""}">${it.caps ? "on top of it" : "hidden by it"}</button></div></div>` +
      slider(`start into ${live ? "effect" : "clip"} (s)`, it.offset ?? (live ? 0 : .15), 0, 4, .05, v => it.offset = +v.toFixed(2)) + `<div class="note">You keep your size and place from the You panel here too.</div>`;
    if ($("clip")) $("clip").onchange = e => change(() => { it.clip = e.target.value; const o = ED.takeovers.find(x => x.clip === it.clip && x !== it); if (o) { it.effect = o.effect; it.text = o.text; } }, "Clip changed");
    if ($("tkText")) $("tkText").onchange = e => change(() => { it.fx = { ...it.fx, text: e.target.value }; }, "Takeover text changed");
    if ($("tkClip")) $("tkClip").onclick = e => { e.preventDefault(); change(() => { delete it.fx; delete it.span; it.offset = .15; }, "Back to the rendered clip"); };
    $("tkWhole").onclick = () => change(() => { if (live) delete it.span; else it.span = +Math.max(.1, full).toFixed(2); }, "Plays the whole thing across the block");
    $("tkReal").onclick = () => change(() => { it.span = it.dur; }, "Normal speed");
    $("tkCaps").onclick = () => change(() => { if (it.caps) delete it.caps; else it.caps = true; }, it.caps ? "Captions hidden by this takeover" : "Captions play over this takeover");
    $("tkEdit").onclick = () => {
      const st = it.fx ? { ...it.fx } : { effect: it.effect || "stretch-echo", text: it.text || "TEXT", fin: { preset: "Rowan glow scatter (readable)" } };
      designFx(st, "this takeover", d => change(() => { const was = it.fx; it.fx = d; if (!was) { delete it.span; it.offset = 0; } }, "Takeover effect: " + d.effect));
    };
  }
}

let YOUALL = true;   // the You sliders change every cut-out block, or just the one selected
function youUI(it) {
  if (!it) it = ED.him.find(h => h.s <= T && T < h.e && h.mode !== "full") || null;   // whole-reel panel: "this block" = the one under the playhead
  const ref = it || ED.him.find(h => h.mode !== "full") || { scale: .56, x: .5 }, set = (k, v) => { for (const h of (YOUALL || !it ? ED.him.filter(h => h.mode !== "full") : [it])) h[k] = v; };
  return `<h3 style="margin-top:12px">You${it ? "" : " (all clips)"}</h3>` +
    (true ? `<div class="row"><label>change</label><div class="seg"><button id="youAll" class="${YOUALL ? "on" : ""}">all cut-outs</button><button id="youOne" class="${YOUALL ? "" : "on"}">this block</button></div></div>` : "") +
    slider("size", ref.scale ?? .56, .2, 1.2, .01, v => set("scale", +v.toFixed(3))) + slider("left–right", ref.x ?? .5, 0, 1, .01, v => set("x", +v.toFixed(3))) +
    slider("height (lift)", ref.y || 0, -.3, .6, .01, v => set("y", +v.toFixed(3))) +
    slider("move speed (s, 0 = cut)", HIMLOOK().move, 0, 2, .05, v => ED.look.him = { ...HIMLOOK(), move: +v.toFixed(2) }) +
    himFxUI() + `<div class="note">Move speed = how long you glide from one block's size/place to the next (all blocks). Or drag yourself on the picture; scroll on yourself to resize.</div>`;
}
function himFxUI() {
  const f = HIMFX(), list = HPRESETS || [f.preset];
  if (!HW && f.preset !== "Off") himWin();
  return `<div class="row"><label>filter on you</label><select id="hfxP"><option${f.preset === "Off" ? " selected" : ""}>Off</option>${list.filter(k => k !== "Off").map(k => `<option${k === f.preset ? " selected" : ""}>${esc(k)}</option>`).join("")}</select></div>` +
    (HPRESETS ? "" : `<div class="note"><a href="#" id="hfxLoad">Load the effects-site filters</a></div>`) +
    slider("filter amount", f.amount, 0, 2, .05, v => ED.look.himfx = { ...HIMFX(), amount: +v.toFixed(2) });
}
function wireYou() {
  if ($("hfxP")) $("hfxP").onchange = e => change(() => { ED.look.himfx = { ...HIMFX(), preset: e.target.value }; }, "Filter on you: " + e.target.value);
  if ($("hfxLoad")) $("hfxLoad").onclick = e => { e.preventDefault(); himWin(); }; if ($("youAll")) { $("youAll").onclick = () => { YOUALL = true; renderInsp(); }; $("youOne").onclick = () => { YOUALL = false; renderInsp(); }; } }
const CAP_FONTS = ["Anton", "Bebas Neue", "Oswald", "Archivo Black", "Antonio", "Barlow Condensed", "Unbounded", "Syne", "Space Grotesk", "Rubik Mono One", "DM Serif Display", "Instrument Serif", "Grenze Gotisch", "IBM Plex Mono"];
// ---- the tap-to-apply caption effects (caps/list.json + a small clip each): the ones that hold the word clean and change nicely. Made and measured with capLearn on every effect; add one = a line in the list + caps/<id>.mp4
let CAPL = null; const capList = async () => { if (!CAPL) try { CAPL = await (await fetch("caps/list.json", { cache: "no-cache" })).json(); } catch (e) { CAPL = []; } return CAPL; };
const capTiles = () => `<div class="capt">${(CAPL || []).map(x => `<button data-cap="${x.id}" class="${ED.look.capfx?.effect === x.id ? "on" : ""}" title="${x.name}"><video src="caps/${x.id}.mp4" muted loop autoplay playsinline></video><span>${x.name}</span></button>`).join("")}</div>`;
async function capPick(x) {   // keeps your font, size, colour and finish; only the effect changes. Then plays the words you're on
  const st = CS(), cur = ED.look.capfx, own = cur?.params?.[x.id], cap = cur?.effect === x.id && cur.cap ? cur.cap : { ...x.cap, ...(cur?.cap?.at ? { at: cur.cap.at } : {}) };
  const d = { font: st.font, weight: 400, upper: !!st.upper, size: +Math.max(.05, Math.min(.2, st.size / 1080)).toFixed(3), ink: st.color, fin: { on: true, preset: "Rowan glow scatter (readable)" }, ...(cur || {}), effect: x.id, speed: 1, loops: 1, transparent: true, aspect: "9:16", params: cur?.params || {}, cap }; for (const k of ["start", "freeze", "look", "preview"]) delete d[k]; if (own && cur.effect !== x.id) delete d.cap;   // you tuned this one before: find its clean word again
  change(() => { ED.look.capfx = d; }, "Captions: " + x.name); await loadRunner(); capTry(); }
let CAPTRY = 0; function capTry() { if (playing) return; const W_ = capWords(), i = W_.findIndex(w => w[2] > OUT(T) + .02); if (i < 0) return; const me = ++CAPTRY, a = W_[i][1], b = Math.min(OUTLEN(), W_[Math.min(W_.length - 1, i + 3)][2]), back = T; seek(SRC(a)); play(); const tk = setInterval(() => { if (me !== CAPTRY || !playing) { clearInterval(tk); return; } if (OUT(T) >= b - .03) { clearInterval(tk); pause(); seek(back); } }, 40); }
const CAPAT = [["swap", "words swap"], ["ready", "already there"], ["start", "change starts"]];
function capStyleUI() {
  const st = CS(), sel = (id, v, opts) => `<select id="${id}">${opts.map(o => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("")}</select>`;
  const fx = ED.look.capfx;
  const head = `<h3>Captions (all)</h3>
    <div class="row"><label>look</label><div class="seg"><button id="cEng" class="${fx ? "on" : ""}">Text effects engine</button><button id="cSimple" class="${fx ? "" : "on"}">simple</button></div></div>` + capTiles();
  if (fx) return head + `<div class="row"><label>font</label><select id="xfont">${[...new Set([fx.font, ...CAP_FONTS, "Inter"])].map(f => `<option ${f === fx.font ? "selected" : ""} style="font-family:'${f}'">${f}</option>`).join("")}</select></div>
    <div class="row"><label>colour</label><input type="color" id="xcol" value="${fx.ink || "#ffffff"}" style="flex:none;width:44px;height:26px;background:none;border:0"><button id="xup" class="${fx.upper ? "on" : ""}">CAPITALS</button></div>` + slider("size", fx.size ?? .1, .04, .3, .005, v => { ED.look.capfx.size = +v.toFixed(3); clearTimeout(slider.x); slider.x = setTimeout(loadRunner, 160); }) +
    slider("height on screen", st.y, .06, .92, .005, v => CS().y = +v.toFixed(3)) +
    (fx.cap ? slider("the change takes (s)", fx.cap.len, .04, 1, .01, v => ED.look.capfx.cap.len = +v.toFixed(2)) + `<div class="row"><label>when it's said</label><div class="seg">${CAPAT.map(([k, l]) => `<button data-cat="${k}" class="${fx.cap.at === k ? "on" : ""}">${l}</button>`).join("")}</div></div><div class="note">The word holds still, the effect is the change to the next word.</div><div class="row"><button id="cDesign" style="flex:1">All effects, sliders and finishes…</button></div>`
      : fx.start || fx.freeze ? `<div class="row"><button id="cWords" class="big" style="flex:1">Hold each word, effect only between words</button></div><div class="note">This design still uses the old timing.</div><div class="row"><button id="cDesign" style="flex:1">All effects, sliders and finishes…</button></div>` : `<div class="note">Finding where this effect shows the word clean…</div><div class="row"><button id="cDesign" style="flex:1">All effects, sliders and finishes…</button></div>`);
  return head + `
    <div class="row"><label>font</label><select id="cfont">${CAP_FONTS.map(f => `<option ${f === st.font ? "selected" : ""} style="font-family:'${f}'">${f}</option>`).join("")}</select></div>
    <div class="row"><label>colour</label><input type="color" id="ccol" value="${st.color}" style="flex:none;width:44px;height:26px;background:none;border:0"><button id="cupper" class="${st.upper ? "on" : ""}">CAPITALS</button></div>` +
    slider("size", st.size, 40, 260, 2, v => CS().size = v) + slider("height on screen", st.y, .06, .92, .005, v => CS().y = +v.toFixed(3)) +
    slider("dark glow behind", st.halo, 0, 1, .01, v => CS().halo = +v.toFixed(2)) + slider("black outline", st.outline, 0, 12, .5, v => CS().outline = v) +
    `<h3 style="margin-top:14px">How each word comes in</h3><div class="row"><label>effect</label>${sel("cin", st.inFx, ["stretch-echo", "blur", "scale", "fade", "cut"])}</div>` +
    (st.inFx !== "cut" ? slider("in time (s)", st.inDur, .02, .6, .01, v => CS().inDur = +v.toFixed(2)) : "") +
    (st.inFx === "stretch-echo" ? slider("stretch", st.stretch, 0, 6, .1, v => CS().stretch = +v.toFixed(1)) + slider("echoes", st.echoes, 0, 8, 1, v => CS().echoes = v) + slider("echo spacing", st.echoGap, 0, 80, 1, v => CS().echoGap = v) + slider("colour split", st.split, 0, 40, 1, v => CS().split = v) : "") +
    (st.inFx === "blur" || st.outFx === "blur" ? slider("blur amount", st.blur, 0, 60, 1, v => CS().blur = v) : "") +
    (st.inFx === "scale" ? slider("starts bigger by", st.grow, -.8, 2, .05, v => CS().grow = +v.toFixed(2)) : "") +
    `<h3 style="margin-top:14px">How it leaves</h3><div class="row"><label>effect</label>${sel("cout", st.outFx, ["cut", "fade", "blur", "scale"])}</div>` +
    (st.outFx !== "cut" ? slider("out time (s)", st.outDur, .02, .6, .01, v => CS().outDur = +v.toFixed(2)) : "") +
    `<div class="note">Scrub across a word (or press ←/→) to see the in and out. Double-click a slider to reset it.</div>`;
}
function wireCapStyle() {
  $("cEng").onclick = () => { if (!ED.look.capfx) change(() => { ED.look.capfx = { effect: "stretch-echo", font: "Anton", upper: true, size: .16, ink: "#ffffff", fin: { preset: "Rowan glow scatter (readable)" } }; }, "Captions use the Text Effects engine"); loadRunner(); };
  if (!CAPL) capList().then(() => { if ($("cEng")) renderInsp(); }); document.querySelectorAll("[data-cap]").forEach(b => { b.onclick = () => capPick(CAPL.find(x => x.id === b.dataset.cap)); b.querySelector("video")?.play?.().catch(() => {}); });
  $("cSimple").onclick = () => change(() => { delete ED.look.capfx; }, "Simple captions");
  if (ED.look.capfx) { $("cDesign").onclick = designCaption; const re = (m, f) => { change(() => f(ED.look.capfx), m); loadRunner(); }; $("xfont").onchange = e => { const f = e.target.value; re("Caption font: " + f, c => { c.font = f; c.weight = /^(Inter|Space Grotesk|Barlow Condensed|Oswald|Antonio|Syne|Unbounded)$/.test(f) ? 700 : 400; }); }; $("xcol").onchange = e => { const v = e.target.value; re("Caption colour", c => c.ink = v); }; $("xup").onclick = () => re("Caption case", c => c.upper = !c.upper); document.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => change(() => { ED.look.capfx.cap.at = b.dataset.cat; }, "When the word is said: " + b.textContent)); if ($("cWords")) $("cWords").onclick = () => change(() => { delete ED.look.capfx.start; delete ED.look.capfx.freeze; }, "Each word holds, the effect is the change"); return; }
  $("cfont").onchange = async e => { await document.fonts.load(`60px "${e.target.value}"`); change(() => { CS().font = e.target.value; }, "Caption font"); };
  $("ccol").oninput = e => { CS().color = e.target.value; dirty = true; draw(); }; $("ccol").onchange = () => change(() => {}, "Caption colour");
  $("cupper").onclick = () => change(() => { CS().upper = !CS().upper; }, "Caption case");
  $("cin").onchange = e => change(() => { CS().inFx = e.target.value; }, "Captions come in: " + e.target.value);
  $("cout").onchange = e => change(() => { CS().outFx = e.target.value; }, "Captions leave: " + e.target.value);
}

function designFx(state, what, onUse) {   // the full Text Effects app over the studio; Use returns its design (text included)
  const st = { ...state, aspect: "9:16" }; delete st.start; delete st.freeze;
  const ov = document.createElement("div"); ov.id = "designov";
  ov.innerHTML = `<div class="dbar"><b>Design ${what}</b><span>Change the effect, the words, any slider or the finish.</span><span class="sp"></span><button id="dCancel">Cancel</button><button id="dUse" class="big">Use</button></div><iframe src="../index.html#s=${encState(st)}"></iframe>`;
  document.body.appendChild(ov); const fr = ov.querySelector("iframe");
  $("dCancel").onclick = () => ov.remove();
  $("dUse").onclick = () => { try { const d = fr.contentWindow.headless.state(); d.text = fr.contentWindow.eval("S.text"); delete d.preview; ov.remove(); onUse(d); } catch (e) { msg("Couldn't read the design: " + e.message); } };
}
function designCaption() {   // the full Text Effects app over the studio, playing your real captions with their real timing, and a strip that shows the change between two words
  const fx = ED.look.capfx || {}, all = capWords(); if (!all.length) { msg("No captions yet"); return; } let k = all.findIndex(x => x[2] > OUT(T)); if (k < 0) k = 0; const run = all.slice(k, k + 14), o0 = run[0][1], words = run.map(w => [w[0], w[1] - o0, w[2] - o0]);
  const pair = run.length > 1 ? [run[0][0], run[1][0]] : [run[0][0], run[0][0]], N = PHONE ? 6 : 10; const st = { ...fx, text: pair[0], aspect: "9:16" }; delete st.start; delete st.freeze; delete st.cap;
  let cap = fx.cap ? { ...fx.cap } : null, pics = null, mine = !!fx.cap, was = "", eff = fx.effect, busy = false, shut_ = false;
  const ov = document.createElement("div"); ov.id = "designov";
  ov.innerHTML = `<div class="dbar"><b>Design the captions</b><span>Playing your next ${words.length} captions with their real timing</span><span class="sp"></span><button id="dCancel">Cancel</button><button id="dUse" class="big">${PHONE ? "Use" : "Use for captions"}</button></div>
    <div id="ctw"><canvas id="ctS"></canvas><div class="ctr"><label>the change takes <input type="range" id="ctL" min=".04" max="1" step=".01"><i id="ctLv"></i></label><button id="ctA" title="Find the clean word again">Auto</button><button id="ctM">More</button></div>
    <div class="ctr ctx"><span>when a word is said</span><div class="seg" id="ctAt">${CAPAT.map(([q, l]) => `<button data-q="${q}">${l}</button>`).join("")}</div></div><div class="ctr ctx"><span>while it holds</span><div class="seg" id="ctP"><button data-q="1">just the word</button><button data-q="">the effect's look</button></div></div></div><iframe src="../index.html#s=${encState(st)}"></iframe>`;
  document.body.appendChild(ov); const fr = ov.querySelector("iframe"), cs = $("ctS"), g = cs.getContext("2d"), w_ = () => fr.contentWindow;
  const push = () => { try { w_().headless.capPlay({ words, cap }); } catch (e) {} };
  const view = () => { if (!cap) return null; const b = cap._b ?? (cap.h0 + cap.h1) / 2; const V = cap.D - (cap.skip || 0); return { b, V, a: (cap.h1 - b) / V, m: (cap.sw - b) / V, z: (cap.h0 + V - b) / V }; };   // the strip: one loop of the effect, from the middle of a hold to the middle of the next
  const paint = () => { const r = cs.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), Wd = Math.max(200, r.width), Hd = 74; if (cs.width !== Math.round(Wd * d)) { cs.width = Math.round(Wd * d); cs.height = Hd * d; } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, Wd, Hd); g.font = "11.5px Inter, sans-serif"; g.textBaseline = "middle"; const v = view(); if (!v || !pics) { g.fillStyle = "#8b8a90"; g.fillText("Finding the clean word in this effect…", 8, 28); return; }
    const X_ = q => 8 + q * (Wd - 16), cw = (Wd - 16) / N, hold = [[0, v.a, 0], [v.z, 1, 1]]; for (let i = 0; i < N; i++) { const q = (i + .5) / N, z = q < v.m ? 0 : 1; g.drawImage(pics[z][0], i * 120, 0, 119, 60, X_(i / N), 0, cw - 1, 50); }
    for (const [p, q, z] of hold) { const x = X_(p), w = X_(q) - x; if (cap.plain) { g.save(); g.beginPath(); g.rect(x, 0, w, 50); g.clip(); g.fillStyle = "#000"; g.fillRect(x, 0, w, 50); const pw = Math.max(cw, 60); g.drawImage(pics[z][1], z ? x + w - pw : x, 0, pw, 50); g.restore(); } g.fillStyle = "rgba(201,255,90,.16)"; g.fillRect(x, 0, w, 50); }
    g.strokeStyle = "#c9ff5a"; g.lineWidth = 2; for (const q of [v.a, v.z]) { const x = X_(q); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 50); g.stroke(); g.fillStyle = "#c9ff5a"; g.beginPath(); g.roundRect(x - 6, 15, 12, 20, 4); g.fill(); } const xm = X_(v.m); g.strokeStyle = "#fff"; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(xm, 0); g.lineTo(xm, 50); g.stroke(); g.setLineDash([]); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(xm - 7, 54); g.lineTo(xm + 7, 54); g.lineTo(xm, 45); g.fill();
    const lab = (t, a, b, c) => { g.fillStyle = c; const m = g.measureText(t).width; g.fillText(t, Math.max(8, Math.min(Wd - 8 - m, (X_(a) + X_(b)) / 2 - m / 2)), 64); }, room = (a, b) => X_(b) - X_(a); if (room(0, v.a) > 44) lab("holds", 0, v.a, "#c9ff5a"); if (room(v.a, v.z) > 60) lab("the change", v.a, v.z, "#e8e6e1"); if (room(v.z, 1) > 44) lab("holds", v.z, 1, "#c9ff5a"); };
  const sync = () => { paint(); if (!cap) return; $("ctL").value = cap.len; $("ctLv").textContent = cap.len.toFixed(2) + " s"; $("ctAt").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.q === cap.at)); $("ctP").querySelectorAll("button").forEach(b => b.classList.toggle("on", !!b.dataset.q === !!cap.plain)); push(); };
  const learn = async auto => { busy = true; const d = w_().headless.state(), r = await capLearn(d, pair, N).catch(e => { console.warn("caption timing", e); return null; }); if (!r || shut_) return; busy = false; pics = r.pics; if (auto || !mine || !cap || d.effect !== eff || Math.abs(cap.D - r.cap.D) > .02) { const keep = cap && d.effect === eff && !auto ? { len: cap.len, at: cap.at } : cap && !auto ? { at: cap.at } : {}; cap = { ...r.cap, ...keep }; mine = false; } eff = d.effect; sync(); };
  const seen = () => { try { const s = w_().headless.state(); return JSON.stringify(s); } catch (e) { return ""; } }; let pend = "";
  const watch = setInterval(() => { if (!ov.isConnected) { clearInterval(watch); shut_ = true; LEARN++; RUNKEY = ""; loadRunner(); return; } const n = seen(); if (!n || n === was) return; if (n !== pend) { pend = n; pics = null; paint(); return; } was = n; learn(); }, 350);   // you changed the effect or a slider: look at it again once you stop
  const ready = () => { const w = w_(); if (w && w.headless && w.headless.capPlay && w.FX && w.FX.list.length) { sync(); } else setTimeout(ready, 150); }; fr.onload = ready;
  cs.onpointerdown = e => { const v = view(); if (!v || !pics) return; e.preventDefault(); cs.setPointerCapture(e.pointerId); cap._b = v.b; const r = cs.getBoundingClientRect(), at = ev => Math.max(0, Math.min(1, (ev.clientX - r.left - 8) / (r.width - 16))), q0 = at(e), which = [["a", v.a], ["m", v.m], ["z", v.z]].sort((p, q) => Math.abs(p[1] - q0) - Math.abs(q[1] - q0) || (q0 > p[1] ? 1 : -1))[0][0]; let last = 0;
    const mv = ev => { const q = at(ev), V = view(), D = V.V; mine = true; if (which === "a") cap.h1 = V.b + Math.min(q, V.m) * D; else if (which === "z") cap.h0 = V.b + (Math.max(q, V.m) - 1) * D; else cap.sw = V.b + Math.max(V.a, Math.min(V.z, q)) * D; cap._b = V.b; live(); };
    const live = () => { paint(); if (performance.now() - last > 120) { last = performance.now(); push(); } }; cs.onpointermove = mv; cs.onpointerup = cs.onpointercancel = () => { cs.onpointermove = cs.onpointerup = null; delete cap._b; sync(); capLearn(w_().headless.state(), pair, N, { ...cap }).then(r => { if (r && !shut_) { pics = r.pics; paint(); } }).catch(() => {}); }; mv(e); };
  $("ctL").oninput = e => { if (!cap) return; cap.len = +e.target.value; $("ctLv").textContent = cap.len.toFixed(2) + " s"; push(); }; $("ctA").onclick = () => { if (!busy) learn(true); };
  $("ctM").onclick = () => $("ctM").classList.toggle("on", $("ctw").classList.toggle("more"));
  $("ctAt").onclick = e => { const q = e.target.dataset.q; if (q && cap) { cap.at = q; sync(); } }; $("ctP").onclick = e => { const q = e.target.dataset.q; if (q != null && cap) { if (q) cap.plain = true; else delete cap.plain; mine = true; sync(); } };
  $("dCancel").onclick = () => ov.remove();
  $("dUse").onclick = async () => { $("dUse").disabled = true; try { const w = w_(); if (busy || !cap) { $("dUse").textContent = "…"; for (let i = 0; i < 100 && (busy || !cap); i++) await new Promise(r => setTimeout(r, 100)); } w.headless.capPlay(null); const d = w.headless.state(); change(() => { ED.look.capfx = { ...d, cap }; delete ED.look.capfx.preview; }, "Caption effect: " + d.effect); ov.remove(); } catch (e) { $("dUse").disabled = false; msg("Couldn't read the design: " + e.message); } };
}

// ---------------------------------------------------------------- preview handles: drag the crop, drag/scroll yourself, drag the caption
let drag = null;
const cvPt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
cv.addEventListener("pointerdown", e => {
  const [x, y] = cvPt(e), tk = activeTk(T), b = find(ED.bg, T), hm = find(ED.him, T), hi = HIM_BOX && x > HIM_BOX.px && x < HIM_BOX.px + HIM_BOX.nw && y > HIM_BOX.py;
  UNDO.push(JSON.stringify(ED)); REDO.length = 0; cv.setPointerCapture(e.pointerId);
  if (PHWHAT ? PHWHAT === "cap" : Math.abs(y - CAP_Y) < 45 && !tk) drag = { k: "cap", y0: y, v0: CS().y };
  else if (hi && tk) { const h2 = ED.him.find(h => h.s <= T && T < h.e); if (h2) { drag = { k: "him", x0: x, v0: h2.x ?? .5, it: h2 }; SEL = { kind: "him", i: ED.him.indexOf(h2) }; } }
  else if (hi && hm && hm.mode !== "full") { drag = { k: "him", x0: x, v0: hm.x, it: hm }; SEL = { kind: "him", i: ED.him.indexOf(hm) }; }
  else if (b && Array.isArray(b.crop ?? [.5, .5]) && !["camera", "black"].includes(b.src) && !tk) { b.crop = b.crop ?? [.5, .5]; drag = { k: "crop", x0: x, y0: y, v0: [...b.crop], it: b }; SEL = { kind: "bg", i: ED.bg.indexOf(b) }; }
  else { UNDO.pop(); drag = null; return; }
  renderInsp(); document.querySelectorAll(".blk.sel").forEach(el => el.classList.remove("sel"));
});
cv.addEventListener("pointermove", e => {
  if (!drag) { const [x, y] = cvPt(e); cv.style.cursor = Math.abs(y - CAP_Y) < 45 ? "ns-resize" : HIM_BOX && x > HIM_BOX.px && x < HIM_BOX.px + HIM_BOX.nw && y > HIM_BOX.py ? "ew-resize" : "grab"; return; }
  const [x, y] = cvPt(e); dirty = true;
  if (drag.k === "cap") CS().y = +Math.min(.92, Math.max(.06, drag.v0 + (y - drag.y0) / H)).toFixed(3);
  if (drag.k === "him") { const v = +Math.min(1, Math.max(0, drag.v0 + (x - drag.x0) / W)).toFixed(3); for (const h of (YOUALL ? ED.him.filter(h => h.mode !== "full") : [drag.it])) h.x = v; }
  if (drag.k === "tkx") drag.it.him_x = +Math.min(1, Math.max(0, drag.v0 + (x - drag.x0) / W)).toFixed(3);
  if (drag.k === "crop") {   // the picture follows the hand
    const f = imgFrame(drag.it.src, 0), [sw, sh] = cover(f ? f.w : W, f ? f.h : H);
    drag.it.crop = [+Math.min(1, Math.max(0, drag.v0[0] - (x - drag.x0) / sw)).toFixed(3), +Math.min(1, Math.max(0, drag.v0[1] - (y - drag.y0) / sh)).toFixed(3)];
  }
  draw();
});
cv.addEventListener("pointerup", () => { if (drag) { drag = null; renderInsp(); renderTL(); msg("Changed (unsaved)"); } });
cv.addEventListener("dragover", e => e.preventDefault());
cv.addEventListener("drop", e => { e.preventDefault(); const i = ED.bg.findIndex(x => x.s <= T && T < x.e); if (i < 0) return; const src = e.dataTransfer.getData("text/studio-img"); if (src) replaceImage(i, src); else if (e.dataTransfer.files.length) dropFiles(e.dataTransfer.files, i); });
cv.addEventListener("wheel", e => {
  const [x, y] = cvPt(e), hm = find(ED.him, T);
  if (!(HIM_BOX && x > HIM_BOX.px && x < HIM_BOX.px + HIM_BOX.nw && y > HIM_BOX.py) || !hm || hm.mode === "full" || activeTk(T)) return;
  e.preventDefault(); UNDO.push(JSON.stringify(ED)); const ns = +Math.min(1.2, Math.max(.2, hm.scale * (e.deltaY < 0 ? 1.03 : .97))).toFixed(3); for (const h of (YOUALL ? ED.him.filter(h => h.mode !== "full") : [hm])) h.scale = ns; dirty = true; SEL = { kind: "him", i: ED.him.indexOf(hm) }; draw(); renderInsp(); renderTLSoon();
}, { passive: false });

// ---------------------------------------------------------------- captions panel: all words in a row to read and type into
let CAPTAB = true, NOWCAP = -1;
const capInputs = () => document.querySelectorAll("#capflow input");
function renderCapPanel(force) {
  const flow = $("capflow"); if (!flow || (!force && flow.contains(document.activeElement))) return;
  flow.innerHTML = "";
  ED.captions.forEach((c, i) => {
    const inp = document.createElement("input"); inp.value = c.text; inp.size = Math.max(1, c.text.length); inp.dataset.i = i; inp.spellcheck = false;
    if (c.check) inp.classList.add("chk"); if (underTk(c)) { inp.classList.add("hid"); inp.title = "Hidden: a takeover is on screen here"; } if (SEL && SEL.kind === "cap" && SEL.i === i) inp.classList.add("sel");
    if (!keepAt(c.s + .01) && !keepAt(c.e - .01)) { inp.classList.add("cut"); inp.title = "In a part you cut. Select it and tap T (or press [) at the playhead to bring it back there"; }
    inp.onfocus = () => { SEL = { kind: "cap", i }; capInputs().forEach(x => x.classList.toggle("sel", x === inp)); if (!playing && !inp.classList.contains("cut")) seek(Math.max(c.s, SRC(OUT(c.s))) + .001); renderInsp(); markSelBlock(); };
    inp.oninput = () => { if (!inp.dataset.u) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; inp.dataset.u = 1; }
      c.text = inp.value; delete c.check; inp.classList.remove("chk"); inp.size = Math.max(1, inp.value.length); dirty = true; autosave(); draw();
      const b = document.querySelector(`.blk[data-k="cap"][data-i="${i}"]`); if (b) b.firstChild.textContent = inp.value; };
    inp.onblur = () => { delete inp.dataset.u; if (!c.text.trim()) { c.text = inp.value = "…"; } checks(); };
    inp.onkeydown = e => {
      if (e.key === "Enter") { e.preventDefault(); const all = [...capInputs()].filter(x => x.style.display !== "none"), j = all.indexOf(inp); (all[j + 1] || inp).focus(); all[j + 1]?.select(); }
      else if (e.key === "Escape") { e.preventDefault(); inp.blur(); }
    };
    flow.appendChild(inp);
  });
  NOWCAP = -1; markNow();
}
function markNow() {   // light up the word being said and keep it in view
  const i = ED.captions.findIndex(c => c.s <= T && T < c.e); if (i === NOWCAP) return;
  const ins = capInputs(); ins[NOWCAP]?.classList.remove("now"); NOWCAP = i; const el = ins[i];
  if (el) { el.classList.add("now"); if (CAPTAB) { const f = $("lib"), r = el.getBoundingClientRect(), fr = f.getBoundingClientRect(); if (r.top < fr.top + 60 || r.bottom > fr.bottom - 30) f.scrollTop += r.top - fr.top - fr.height / 3; } }
}
function markSelBlock() { document.querySelectorAll(".blk.sel").forEach(b => b.classList.remove("sel")); if (SEL) document.querySelector(`.blk[data-k="${SEL.kind}"][data-i="${SEL.i}"]`)?.classList.add("sel"); }
function tapCaption() {   // T while it plays: the selected caption starts now, the one before ends now, then on to the next word
  if (!SEL || SEL.kind !== "cap") { msg("Click a caption in the list first (Esc, then Space to play, then T on each word)"); return; }
  const C = ED.captions, i = SEL.i, c = C[i], t = +T.toFixed(3);
  UNDO.push(JSON.stringify(ED)); REDO.length = 0;
  const len = Math.max(.15, Math.min(1.2, c.e - c.s));
  c.s = t; c.e = +(t + len).toFixed(3); delete c.check;
  if (C[i - 1] && C[i - 1].s < t && (C[i - 1].e > t || t - C[i - 1].e < .6)) C[i - 1].e = t;   // close the previous word at this tap
  if (C[i + 1] && C[i + 1].s < c.e && C[i + 1].s > t) c.e = C[i + 1].s;
  dirty = true; autosave();
  SEL = { kind: "cap", i: Math.min(C.length - 1, i + 1) }; renderTL(); renderCapPanel(true);
  const nx = capInputs()[SEL.i]; nx?.classList.add("sel"); nx?.scrollIntoView({ block: "nearest" });
  msg(`"${c.text}" at ${fmt(OUT(t))} · next: "${C[SEL.i].text}" (T again)`);
}
function setCapEdge(side) {   // [ = selected caption starts at the playhead, ] = it ends there
  if (!SEL || SEL.kind !== "cap") { msg("Click a caption word first"); return; }
  const C = ED.captions, i = SEL.i, c = C[i], t = +T.toFixed(3);
  change(() => {
    if (side === "s") { c.s = t; if (c.e <= t + .05) c.e = +Math.min(C[i + 1] ? C[i + 1].s : t + .5, t + .5).toFixed(3); if (C[i - 1] && C[i - 1].e > t) C[i - 1].e = t; }
    else { c.e = Math.max(t, c.s + .05); if (C[i + 1] && C[i + 1].s < c.e) C[i + 1].s = c.e; }
  }, `"${c.text}" ${side === "s" ? "starts" : "ends"} at ${fmt(OUT(t))}`);
}
document.querySelectorAll("#libtabs button").forEach(b => b.onclick = () => {
  CAPTAB = b.dataset.t === "cap"; document.querySelectorAll("#libtabs button").forEach(x => x.classList.toggle("on", x === b));
  $("cappane").style.display = CAPTAB ? "" : "none"; $("imgpane").style.display = CAPTAB ? "none" : "";
});

// ---------------------------------------------------------------- library
function insertImage(i, side, src) {   // halve background i; the new image takes the left or right half
  const it = ED.bg[i]; if (it.e - it.s < .3) { msg("That block is too short to split: replacing instead"); return replaceImage(i, src); }
  const mid = +SRC((OUT(it.s) + OUT(it.e)) / 2).toFixed(3);
  change(() => { const nb = { ...JSON.parse(JSON.stringify(it)) }; if (side === "l") { nb.e = mid; it.s = mid; ED.bg.splice(i, 0, nb); SEL = { kind: "bg", i }; } else { nb.s = mid; it.e = mid; ED.bg.splice(i + 1, 0, nb); SEL = { kind: "bg", i: i + 1 }; } });
  replaceImage(SEL.i, src); UNDO.pop();   // split + swap = one undo step
  msg("Image inserted: drag its edges to set the length");
}
// ---- credits are automatic: every outside picture gets its author (or, when no author is known, who shared it and where)
const junkCredit = (c, e) => !c || /\.(jpe?g|png|gif|webp)$/i.test(c.trim()) || (e && c === e.title && !/·|via /.test(c));
let CREDJSON = null;
async function creditsJson() { if (CREDJSON) return CREDJSON; try { const r = await gh(`contents/reels/${PROJ}/credits.json?ref=main`, { headers: { Accept: "application/vnd.github.raw" } }); CREDJSON = r.ok ? await r.json() : {}; } catch (e) { CREDJSON = {}; } return CREDJSON; }
async function findCredit(name, url) {   // known credit for a picture, from everything the studio knows, then the source sites themselves
  if (ED.clips?.[name]?.credit) return ED.clips[name].credit;
  const used = CREDITS()[name]; if (used) return used;
  const cj = await creditsJson(); if (cj[name]) return cj[name];
  const lib = await loadLib().catch(() => []), e = lib.find(x => x.file === name || (url && x.img === url)) || {};
  if (!junkCredit(e.credit, e)) return e.credit;
  const where = [e.page, e.img, url].filter(Boolean).join(" ");
  let m = /are\.na\/block\/(\d+)/.exec(where) || /cloudfront\.net\/(\d+)\//.exec(where) || /^arena_(\d+)/.exec(name);
  if (m) try { const b = await (await arenaF("https://api.are.na/v2/blocks/" + m[1])).json(), who = b.user?.full_name;
    if (who) return `via ${who} on Are.na`; } catch (er) {}
  m = /flickr\.com\/photos\/[^/]+\/(\d+)/.exec(where) || /staticflickr\.com\/\d+\/(\d+)_/.exec(where);
  if (m) try { const j = await (await fetch("https://noembed.com/embed?url=" + encodeURIComponent((/flickr\.com\/photos\/[^ ]+/.exec(where) || ["https://www.flickr.com/photos/x/" + m[1]])[0]))).json();
    if (j.author_name) return `${j.author_name} · Flickr`; } catch (er) {}
  return "";
}
async function autoCredit(it) {   // fills it.credit in place; only says something when nothing at all could be found
  if (!it || ["camera", "black"].includes(it.src) || ((it.credit || "").trim() && !it.creditCheck)) return;
  const c = await findCredit(it.src, it.url); if (!c) return;
  it.credit = c; delete it.creditCheck; dirty = true; checks(); renderTLSoon(); if (selItem() === it) renderInsp(); autosave();
}
async function fixAllCredits() { for (const b of [...ED.bg, ...OVER().filter(x => !isFxLayer(x))]) await autoCredit(b); }
function replaceImage(i, src) {
  let o = typeof src === "string" && src.startsWith("{") ? JSON.parse(src) : { name: src };
  const known = o.credit || CREDITS()[o.name];
  if (o.url) URLS[o.name] = o.url; NEWCLIP.delete(o.name); if (ED.clips?.[o.name]) delete ED.clips[o.name].new;
  change(() => { const it = ED.bg[i]; it.src = o.name; it.crop = [.5, .5]; delete it.in; delete it.bright; if (o.url) it.url = o.url; else delete it.url; if (o.check) it.creditCheck = true; else delete it.creditCheck; if (known && !junkCredit(known)) it.credit = known; else delete it.credit; SEL = { kind: "bg", i }; }, "Image swapped");
  autoCredit(ED.bg[i]);
}
// ---- library (your wall's phone-picks/library.jsonl) and Are.na search
const safeName = s => s.replace(/[^\w.-]+/g, "_").slice(-80);
const arenaStill = u => { const m = /cloudfront\.net\/(\d+)\/(original_[^?]+)/.exec(u || ""); if (!m) return u;
  return "https://images.are.na/" + btoa(JSON.stringify({ bucket: "arena_images", key: m[1] + "/" + m[2], edits: { resize: { width: 240, fit: "inside" }, toFormat: "jpeg" } })); };
const arenaSmall = u => { const m = /cloudfront\.net\/(\d+)\/(original_[^?]+)/.exec(u || ""); if (!m) return u;
  return "https://images.are.na/" + btoa(JSON.stringify({ bucket: "arena_images", key: m[1] + "/" + m[2], edits: { resize: { width: 240, fit: "inside", withoutEnlargement: true } } })); };
let LIB = null, LIBN = 60, SRCMODE = "reel", SRCH = [], GIFONLY = false, LASTQ = "";
const isGif = e => /\.gif(\?|$)/i.test(e.img || "") || /\.gif$/i.test(e.file || "");
async function loadLib() {
  if (LIB) return LIB;
  const r = await gh("contents/phone-picks/library.jsonl?ref=main", { headers: { Accept: "application/vnd.github.raw" } });
  LIB = r.ok ? (await r.text()).split("\n").filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(e => e && e.img).reverse() : [];
  return LIB;
}
const arenaF = u => { const k = LS.get("arenaKey", ""); return fetch(u, k ? { headers: { Authorization: "Bearer " + k } } : {}); };
async function searchArena(q) {   // Are.na only returns boards to anonymous visitors: take the best boards, show their images
  const j = await (await arenaF(`https://api.are.na/v2/search?per=20&q=${encodeURIComponent(q)}`)).json();
  const bs = (j.channels || []).filter(c => c.length >= 6).sort((a, b) => b.length - a.length).slice(0, GIFONLY ? 10 : 5), out = [];
  for (const ch of bs) { const c = await (await arenaF(`https://api.are.na/v2/channels/${ch.slug}/contents?per=${GIFONLY ? 100 : 30}`)).json();
    for (const b of c.contents || []) if (b.class === "Image" && b.image) out.push({ img: b.image.original?.url || b.image.display?.url, credit: `${b.title ? `"${b.title}" · ` : ""}via ${b.user?.full_name || ch.user?.full_name || "Are.na"} on Are.na`, file: "arena_" + b.id + (/(\.gif)/i.test(b.image.original?.url || "") ? ".gif" : ".jpg"), page: "https://www.are.na/block/" + b.id }); }
  return out;
}
function tile(e) {   // one library/search image you can drag in
  const im = document.createElement("img"), gif = /\.gif(\?|$)/i.test(e.img), still = /cloudfront/.test(e.img) ? arenaStill(e.img) : e.img;
  im.src = still; im.loading = "lazy"; im.draggable = true; const name = safeName(e.file || e.img.split("/").pop().split("?")[0]);
  im.title = (e.credit || e.title || name) + (gif ? " (GIF: hover to play)" : "");
  let host = ""; try { host = new URL(e.page || e.img).hostname.replace(/^www\./, ""); } catch (er) {}
  const auto = !e.credit && host && !/cloudfront|ytimg|googleusercontent/.test(host);   // nothing saved: say where it came from, and flag it to check
  const payload = JSON.stringify({ name, url: e.img, credit: junkCredit(e.credit, e) ? "" : e.credit });
  im.ondragstart = ev => ev.dataTransfer.setData("text/studio-img", payload);
  im.onclick = () => { if (SEL && SEL.kind === "bg") replaceImage(SEL.i, payload); else addElement(payload, T); };
  if (gif) { im.onmouseenter = () => im.src = /cloudfront/.test(e.img) ? arenaSmall(e.img) : e.img; im.onmouseleave = () => im.src = still; }
  return im;
}
async function showSource() {
  const g = $("libgrid"), more = $("libmore"); $("srchrow").style.display = SRCMODE === "search" ? "" : "none";
  $("ytshorts").style.display = SRCMODE === "yt" ? "" : "none"; $("srchrow").style.display = SRCMODE === "search" || SRCMODE === "yt" ? "" : "none";
  if (SRCMODE === "reel") { more.innerHTML = ""; return buildLib(); }
  if (SRCMODE === "snd") { $("srchrow").style.display = "none"; return showSounds(); }
  g.innerHTML = ""; more.innerHTML = "";
  if (SRCMODE === "yt") { YTR.forEach(e => g.appendChild(ytTile(e))); if (!YTR.length) more.innerHTML = `<span class="src">Type keywords and press Enter: your laptop searches YouTube (20-40 s). Click a result to pick the part you want.</span>`; return; }
  let list = SRCMODE === "lib" ? await loadLib() : SRCH; if (GIFONLY) list = list.filter(isGif);
  if (GIFONLY && SRCMODE !== "reel" && !list.length && (SRCMODE === "lib" || LASTQ)) { more.innerHTML = `<span class="src">No GIFs here${SRCMODE === "search" ? ": try other keywords" : ""}</span>`; return; }
  list.slice(0, LIBN).forEach(e => g.appendChild(tile(e)));
  if (list.length > LIBN) { const b = document.createElement("button"); b.textContent = `more (${list.length - LIBN} left)`; b.onclick = () => { LIBN += 60; showSource(); }; more.appendChild(b); }
  if (SRCMODE === "search" && !list.length) more.innerHTML = `<span class="src">Type keywords and press Enter</span>`;
}
document.querySelectorAll("#imgsrc button[data-s]").forEach(b => b.onclick = () => { SRCMODE = b.dataset.s; LIBN = 60; document.querySelectorAll("#imgsrc button[data-s]").forEach(x => x.classList.toggle("on", x === b)); showSource(); });
$("gifonly").onclick = async () => { GIFONLY = !GIFONLY; $("gifonly").classList.toggle("on", GIFONLY); LIBN = 60;
  if (SRCMODE === "reel") { SRCMODE = "lib"; document.querySelectorAll("#imgsrc button[data-s]").forEach(x => x.classList.toggle("on", x.dataset.s === "lib")); }
  if (SRCMODE === "search" && LASTQ) { $("libmore").textContent = "searching Are.na…"; try { SRCH = await searchArena(LASTQ); } catch (er) { SRCH = []; } }
  showSource(); };
$("ytshorts").onclick = () => { YTSHORT = !YTSHORT; $("ytshorts").classList.toggle("on", YTSHORT); };
$("srch").onkeydown = async e => { if (e.key !== "Enter") return; LASTQ = e.target.value.trim();
  if (SRCMODE === "yt") { $("libmore").textContent = "your laptop is searching YouTube…"; try { YTR = await searchYT(LASTQ); } catch (er) { YTR = []; msg("YouTube search failed: " + er.message); } showSource(); return; } $("libmore").textContent = "searching Are.na…"; try { SRCH = await searchArena(e.target.value.trim()); } catch (er) { SRCH = []; msg("Search failed: " + er.message); } LIBN = 60; showSource(); };
// ---- YouTube: search and section downloads run on Rowan's laptop (studio-yt.yml). Requests = req.json on branch studio-requests.
let YTSHORT = false, YTR = [];
function dlCard(label) {   // a little progress card, bottom left
  let box = $("dl"); if (!box) { box = document.createElement("div"); box.id = "dl"; document.body.appendChild(box); }
  const c = document.createElement("div"); c.innerHTML = `<span style="float:right;cursor:pointer;color:var(--dim)" title="hide">×</span><b></b><div class="t" style="color:var(--dim)"></div><div class="pbar"><i style="width:3%"></i></div>`; c.querySelector("b").textContent = label; box.appendChild(c);
  c.firstChild.onclick = () => c.remove(); setTimeout(() => c.remove(), 15 * 60 * 1000);
  return { gone: () => !c.isConnected, set(pc, t) { c.querySelector("i").style.width = Math.max(3, pc) + "%"; c.querySelector(".t").textContent = t; },
    done(ok, t) { c.className = ok ? "ok" : "bad"; this.set(100, t); setTimeout(() => c.remove(), ok ? (PHONE ? (/^(ready|done|)$/.test(t || "") ? 900 : 4000) : 8000) : 20000); } };
}
function notify(title, body) {   // a message in the studio + a desktop notification (if allowed)
  msg(title + (body ? ": " + body : ""));
  try { if ("Notification" in window) { if (Notification.permission === "granted") new Notification(title, { body }); else if (Notification.permission !== "denied") Notification.requestPermission(); } } catch (e) {}
}
async function laptopJob(req, label, card) {
  req.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  card?.set(3, "sending to your laptop…");
  await uploadToBranch("studio-requests", "req.json", new TextEncoder().encode(JSON.stringify(req)), "studio request " + req.id + ": " + label);
  const t0 = Date.now(); let last = 5;
  for (;;) {
    await new Promise(r => setTimeout(r, 3000));
    const r = await gh(`contents/results/${req.id}.json?ref=studio-results`, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" });
    if (r.ok) { const j = await r.json(); if (!j.ok) throw new Error(j.error || "failed"); return j; }
    const s = Math.round((Date.now() - t0) / 1000);
    if (card) { const p = await gh(`contents/results/${req.id}.progress.json?ref=studio-results`, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" });
      if (p.ok) { const q = await p.json(); last = q.pc; card.set(q.pc, q.text); } else card.set(Math.min(8, last + 1), s > 75 ? "waiting… is the laptop on, its runner open?" : `waiting for your laptop (${s} s)`); }
    else msg(`${label}: your laptop is on it (${s} s)` + (s > 75 ? " · is the laptop on and its runner open?" : ""));
    if (s > (req.kind === "himfx" ? 2400 : 600)) throw new Error(`no answer from the laptop after ${req.kind === "himfx" ? 40 : 10} min`);
  }
}
async function searchYT(q) { const j = await laptopJob({ kind: "search", q, shorts: YTSHORT }, `Searching YouTube for "${q}"`); msg(`${j.items.length} YouTube results`); return j.items; }
function ytTile(e) {
  const w = document.createElement("div"); w.className = "ytt";
  w.innerHTML = `<img src="https://i.ytimg.com/vi/${e.id}/mqdefault.jpg" loading="lazy" title="${(e.title || "").replace(/"/g, "&quot;")} · ${e.channel}"><b>${e.duration ? fmt(e.duration).replace(/\.\d$/, "") : ""}</b>${e.short ? "<i>short</i>" : ""}`;
  w.onclick = () => clipPicker(e); return w;
}
function clipPicker(e) {   // watch it, set In/Out, Get clip (no In/Out set = the whole thing)
  const ov = document.createElement("div"); ov.id = "ytov"; let A = 0, B = e.duration || 5, player = null;
  ov.innerHTML = `<div><div class="row" style="justify-content:space-between"><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${e.title}</b><button id="ytX">Close</button></div>
    <div id="ytp" class="pl${e.short ? " short" : ""}"></div>
    <div class="row" style="margin-top:8px"><button id="ytIn">Set In</button><span class="t" id="ytA">0:00.0</span><button id="ytOut">Set Out</button><span class="t" id="ytB"></span><span class="t" id="ytL"></span>
      <button id="ytPrev">Play In→Out</button><span style="flex:1"></span><button id="ytSnd" title="Audio only, into Sounds">Get as sound</button><button id="ytGet" class="big">Get clip</button></div>
    <div class="note">No In/Out set = the whole video. ${e.channel} · the clip goes into your reel as a background (credited "${e.channel} · YouTube"). Keep it short: under ~20 s.</div></div>`;
  document.body.appendChild(ov);
  const show = () => { $("ytA").textContent = fmt(A); $("ytB").textContent = fmt(B); $("ytL").textContent = `= ${(B - A).toFixed(1)} s`; }; show();
  const mk = () => { player = new window.YT.Player("ytp", { videoId: e.id, playerVars: { playsinline: 1, rel: 0, modestbranding: 1 } }); };
  if (window.YT && window.YT.Player) mk(); else { window.onYouTubeIframeAPIReady = mk; const sc = document.createElement("script"); sc.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(sc); }
  $("ytX").onclick = () => ov.remove();
  $("ytIn").onclick = () => { A = player.getCurrentTime(); if (B <= A) B = A + 3; show(); };
  $("ytOut").onclick = () => { B = player.getCurrentTime(); if (B <= A) A = Math.max(0, B - 3); show(); };
  $("ytPrev").onclick = () => { player.seekTo(A, true); player.playVideo(); const chk = setInterval(() => { if (!document.body.contains(ov)) return clearInterval(chk); if (player.getCurrentTime() >= B) { player.pauseVideo(); clearInterval(chk); } }, 100); };
  $("ytGet").onclick = async () => {
    { const d = player.getDuration ? player.getDuration() : 0; if (d && B === (e.duration || 5)) B = d; }
    if (B - A > 60 && !confirm(`${(B - A).toFixed(0)} s is long for a background. Get it anyway?`)) return;
    player.pauseVideo(); ov.remove(); getClip(e, A, B);
  };
  $("ytSnd").onclick = () => { const d = player.getDuration ? player.getDuration() : 0; if (d && B === (e.duration || 5)) B = d; player.pauseVideo(); ov.remove(); getSound(e, A, B); };
}
// one clip: the laptop downloads only A..B, it lands in Clips & images (+ Drive), with a progress card and a notification.
// Also called by the SYMBIOZE picker extension from youtube.com (window.studio.fetchClip).
async function getClip(e, A, B) {
    const name = `yt_${e.id}_${Math.round(A * 10)}.mp4`;
    const card = dlCard(`${(B - A).toFixed(1)} s · ${(e.title || "").slice(0, 40)}`);
    try {
      await laptopJob({ kind: "clip", vid: e.id, a: +A.toFixed(2), b: +B.toFixed(2), project: PROJ, name, title: e.title, channel: e.channel }, `Downloading ${(B - A).toFixed(1)} s from YouTube`, card);
      const t = await (await gh(`git/trees/${ED.media.branch}?recursive=1`)).json(); for (const x of t.tree || []) TREE[x.path] = x.sha;
      change(() => { (ED.clips = ED.clips || {})[name] = { credit: `${e.channel} · YouTube`, title: e.title, url: `https://www.youtube.com/watch?v=${e.id}&t=${Math.floor(A)}`, a: +A.toFixed(2), b: +B.toFixed(2), new: true }; });
      NEWCLIP.add(name); if (SRCMODE === "reel") buildLib();
      card.done(true, "in Clips & images (and your Drive library)"); notify("Clip arrived", `${(e.title || "").slice(0, 60)} is in Clips & images`);
    } catch (er) { card.done(false, er.message); notify("Clip failed", er.message); }
}
function placeVideoAt(i, payload, len) {   // new background block from the playhead, as long as the clip (cut into what's there)
  const it = ED.bg[i], t0 = +T.toFixed(3), t1 = +Math.min(it.e, SRC(OUT(t0) + len)).toFixed(3);
  if (t0 - it.s < .1) { replaceImage(i, payload); return; }
  change(() => { const tail = { ...JSON.parse(JSON.stringify(it)), s: t1 }; const nb = { ...JSON.parse(JSON.stringify(it)), s: t0, e: t1 }; it.e = t0; ED.bg.splice(i + 1, 0, nb); if (t1 < tail.e - .05) ED.bg.splice(i + 2, 0, tail); SEL = { kind: "bg", i: i + 1 }; });
  replaceImage(i + 1, payload); UNDO.pop();
}
// ---- files dropped from the computer: uploaded to your private repo (studio-media), full size for the render + a small copy for here
async function shrink(file, max) { const bm = await createImageBitmap(file); const sc = Math.min(1, max / Math.max(bm.width, bm.height)); const c = document.createElement("canvas"); c.width = Math.round(bm.width * sc); c.height = Math.round(bm.height * sc); c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height); return new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/jpeg", .86))).arrayBuffer()); }
async function videoThumb(f) { const v = document.createElement("video"); v.muted = true; v.src = URL.createObjectURL(f); await new Promise(r => v.onloadeddata = r); v.currentTime = Math.min(.3, v.duration / 2); await new Promise(r => v.onseeked = r);
  const c = document.createElement("canvas"); c.width = 160; c.height = Math.round(160 * v.videoHeight / v.videoWidth); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); return new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/jpeg", .8))).arrayBuffer()); }
async function dropFiles(files, i, side) {
  const f = [...files].find(x => /^(image|video)\//.test(x.type)); if (!f) { msg("Drop an image or video file"); return; }
  if (/^video\//.test(f.type)) { if (f.size > 90e6) { msg("Videos over 90 MB: trim it first (or use YouTube > Get clip)"); return; } }
  if (BASE) { msg("Uploads need the real project"); return; }
  const name = "up_" + Date.now().toString(36) + "_" + safeName(f.name), gif = /gif|webp/.test(f.type);
  if (f.size > 40e6) { msg("That file is over 40 MB"); return; }
  msg(`Uploading ${f.name}…`);
  const isV = /^video\//.test(f.type), orig = new Uint8Array(await f.arrayBuffer());
  const prev = isV || gif || f.size < 1.5e6 ? orig : await shrink(f, 1400), th = isV ? await videoThumb(f) : await shrink(f, 160);
  const d = ED.media.dir;
  try {
    await uploadToBranch(ED.media.branch, [[`${d}/full/${name}`, orig], [`${d}/imgs/${name}`, prev], [`${d}/thumbs/${name}.jpg`, th]], "Reel Studio: image " + name);
    const t = await (await gh(`git/trees/${ED.media.branch}?recursive=1`)).json(); for (const x of t.tree || []) TREE[x.path] = x.sha;
    THUMB[name] = URL.createObjectURL(new Blob([th], { type: "image/jpeg" }));
    if (side === "el") addElement(name); else if (side) insertImage(i, side, name); else replaceImage(i, name);
  } catch (e) { msg("Upload failed: " + e.message); }
}
const NEWCLIP = new Set();
async function buildLib() {
  const names = BASE ? (await (await fetch(BASE + "/media/list.json")).json()) : Object.keys(TREE).filter(p => p.startsWith(ED.media.dir + "/imgs/")).map(p => p.slice(ED.media.dir.length + 6));
  const g = $("libgrid"); g.innerHTML = ""; const clips = ED.clips || {};
  const order = names.sort().reverse().sort((a, b) => (isVid(b) - isVid(a)) || ((NEWCLIP.has(b) || clips[b]?.new) - (NEWCLIP.has(a) || clips[a]?.new)));
  for (const n of order) {
    if (/^yt_test_/.test(n)) continue;
    const im = document.createElement("img"); im.draggable = true; im.title = n; im.dataset.n = n;
    if (isVid(n)) {   // clips: thumbnail, plays when you hover, "new" until used
      const w = document.createElement("div"); w.className = "libv"; w.appendChild(im); g.appendChild(w); const c = clips[n] || {};
      im.title = (c.title || n) + (c.credit ? " · " + c.credit : "") + " (hover to play)";
      w.insertAdjacentHTML("beforeend", `<b>${c.a != null ? (c.b - c.a).toFixed(1) + " s" : "clip"}</b>${NEWCLIP.has(n) || c.new ? "<i>new</i>" : ""}`);
      w.onmouseenter = () => imgURL(n).then(u => { if (!u || !w.matches(":hover")) return; const v = document.createElement("video"); v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.src = u; w.appendChild(v); });
      w.onmouseleave = () => w.querySelector("video")?.remove();
    } else g.appendChild(im);
    media("thumbs/" + n + ".jpg").then(u => { if (u) { im.src = u; THUMB[n] = u; document.querySelectorAll(`.bgb`).forEach(() => {}); } });
    im.ondragstart = e => e.dataTransfer.setData("text/studio-img", clips[n] ? JSON.stringify({ name: n, credit: clips[n].credit }) : n);
    if (/\.gif$/i.test(n)) { im.title = n + " (GIF: hover to play)"; im.onmouseenter = () => media("imgs/" + n).then(u => { if (u && im.matches(":hover")) im.src = u; }); im.onmouseleave = () => { if (THUMB[n]) im.src = THUMB[n]; }; }
    im.onclick = () => { if (SEL && SEL.kind === "bg") replaceImage(SEL.i, clips[n] ? JSON.stringify({ name: n, credit: clips[n].credit }) : n); else msg("Select a background block first, or drag the image onto one"); };
  }
  setTimeout(renderTL, 1500);
}
function libUsed() { const u = new Set(ED.bg.map(x => x.src)); document.querySelectorAll("#libgrid img").forEach(i => i.classList.toggle("used", u.has(i.dataset.n))); }

// ---------------------------------------------------------------- render: saves, then asks GitHub to render (reel-cloud.yml runs on render-request.json)
// ---- caption layer drawn here by the real engine on Rowan's graphics chip (GitHub machines have none: ~7 s a frame there).
// Packed video, 2160x1920: left = caption colour over black, right = its alpha as grey. reel.py lays it over the reel.
// ---- the effects layer, drawn here by the real engine on Rowan's graphics chip (GitHub machines have none: ~7 s a frame there):
// engine captions and live takeovers. Packed video 2160x1920: left = colour over black, right = its alpha as grey. reel.py lays it over the reel.
const needsLayer = () => !!ED.look.capfx || ED.takeovers.some(x => x.fx);
// Effects layer, 3 panels side by side (3240x1920): [live takeover colour | caption colour over black | caption alpha as grey].
// Takeovers come from a second hidden engine so they and captions can share a frame (captions on top of a takeover).
async function renderCaptionLayer() {
  if (!needsLayer()) return true;
  const fx = ED.look.capfx, w = await runnerWin(), w2 = await tkWin(), FPS = 30, NF = Math.floor(OUTLEN() * FPS), CW = 1080, CH = 1920, dy = (CS().y - .5) * CH;
  let capLoaded = false, tkLoaded = "", D = 1, last = null; RUNKEY = ""; RUN = null; TKRUN = { key: "", w: null, D: 1, loading: "" };   // previews reload small afterwards
  const pk = document.createElement("canvas"); pk.width = CW * 3; pk.height = CH; const g = pk.getContext("2d");
  const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: CW * 3, height: CH }, fastStart: "in-memory" });
  let codec = null; for (const c of ["avc1.640033", "avc1.640034", "avc1.4d0033"]) { for (const hw of ["prefer-hardware", "no-preference"]) { const ok = await VideoEncoder.isConfigSupported({ codec: c, width: CW * 3, height: CH, bitrate: 3e6, framerate: FPS, hardwareAcceleration: hw }); if (ok.supported) { codec = c; HWACC = hw; break; } } if (codec) break; }
  if (!codec) { msg("This browser can't encode the effects layer"); return false; }
  const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: e => msg("Layer encode error: " + e.message) });
  enc.configure({ codec, width: CW * 3, height: CH, bitrate: 3e6, framerate: FPS, bitrateMode: "variable", hardwareAcceleration: HWACC });
  const ov = document.createElement("div"); ov.id = "renderov"; ov.innerHTML = `<div><b>Drawing captions and live takeovers with the Text Effects engine</b><div class="pbar"><i></i></div><span></span></div>`; document.body.appendChild(ov);
  const bar = ov.querySelector("i"), lab = ov.querySelector("span"), t0 = performance.now();
  const cap = fx?.cap, CWS = cap ? capWords() : [], SPN = cap ? capSpans(CWS, cap) : [];
  let lastKey = null;
  for (let fi = 0; fi < NF; fi++) {
    const t = SRC(fi / FPS), tk = activeTk(t);
    // frames that look exactly like the previous one (no caption, or a word held after "freeze", no live takeover): reuse the last picture
    const c0 = fx && !cap && (!tk || tk.caps) ? capAt(t) : null, age0 = c0 ? (fx.freeze > 0 ? Math.min(t - c0.s, fx.freeze) : null) : -1;
    const x0 = cap && (!tk || tk.caps) ? capAtTime(SPN, cap, fi / FPS) : null, sameKey = (tk && tk.fx) ? null : x0 ? (x0.plain ? "plain" + x0.i : null) : (c0 ? (age0 !== null ? c0.s + "|" + age0 : null) : "blank");
    if (sameKey && sameKey === lastKey) { const vf = new VideoFrame(pk, { timestamp: Math.round(fi * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(vf, { keyFrame: fi % 60 === 0 }); vf.close(); if (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 5)); if (fi % 60 === 0) { bar.style.width = (fi / NF * 100) + "%"; lab.textContent = `frame ${fi} of ${NF}`; await new Promise(r => setTimeout(r)); } continue; }
    lastKey = sameKey; g.fillStyle = "#000"; g.fillRect(0, 0, CW * 3, CH);
    if (tk && tk.fx) { const key = JSON.stringify(tk.fx); if (tkLoaded !== key) { D = (await w2.headless.load(await resolveFin(w2, fxState(tk.fx, CW, false)))).duration || 1; tkLoaded = key; }
      w2.headless.frame(CLK(tk.s, t) / tk.dur * tkSpan(tk, D) + (tk.offset || 0)); g.drawImage(w2.E.cv, 0, 0, CW, CH); }
    const c = cap ? x0 : fx && (!tk || tk.caps) ? capAt(t) : null;
    if (c) {
      if (!capLoaded) { await w.headless.load(await resolveFin(w, { ...fxState(fx, CW, true), text: "WORD" })); capLoaded = true; last = null; }
      if (cap) last = capShow(w, CWS, SPN, cap, fi / FPS, last).txt;
      else { const txt = capClean(c.text); if (txt !== last) { w.headless.setText(txt); last = txt; } let age = t - c.s; if (fx.freeze > 0) age = Math.min(age, fx.freeze); w.headless.frame(age + (fx.start || 0)); }
      g.drawImage(w.E.cv, CW, dy, CW, CH); g.save(); g.filter = "brightness(0) invert(1)"; g.drawImage(w.E.cv, CW * 2, dy, CW, CH); g.restore();
    }
    const vf = new VideoFrame(pk, { timestamp: Math.round(fi * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(vf, { keyFrame: fi % 60 === 0 }); vf.close();
    if (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 5));
    if (fi % 15 === 0) { const el = (performance.now() - t0) / 1000, eta = el / (fi + 1) * (NF - fi - 1); bar.style.width = (fi / NF * 100) + "%"; lab.textContent = `frame ${fi} of ${NF} · about ${Math.ceil(eta)} s left`; await new Promise(r => setTimeout(r)); }
  }
  await enc.flush(); muxer.finalize(); const buf = muxer.target.buffer;
  lab.textContent = `uploading the effects layer (${(buf.byteLength / 1e6).toFixed(1)} MB)…`; bar.style.width = "100%";
  try { await uploadToBranch("captions", `${PROJ}/captions.mp4`, new Uint8Array(buf), "Reel Studio: effects layer " + PROJ); }
  catch (e) { ov.remove(); msg("Layer upload failed: " + e.message); return false; }
  ov.remove(); loadRunner(); return true;
}
// ---- the filter on you, at full size, in this browser (your graphics chip): no laptop job, no background render.
// Decodes the full-size take + alpha with the browser's video decoder (WebCodecs, every frame, no seeking), masks you
// exactly like the preview, runs the effects-site filter (himrun), encodes a 2*1080 x 1920 layer (left colour, right
// alpha) in reel order and puts it on branch him-layer. pipeline/compositor/reel.py --himvid uses it for you.
const himDeps = () => ({ keep: ED.keep, himfx: HIMFX(), him: ED.him.map(h => [h.s, h.e, h.mode || "cutout"]),
  cam: ED.bg.filter(b => b.src === "camera").map(b => [b.s, b.e]), tk: ED.takeovers.map(t => [t.s, t.dur]) });
async function bigBlob(path, onp, type) {   // a big file from the project's media: in pieces, a few at a time, each one tried again by itself (GitHub cuts long downloads off after ~40 s). Kept in this browser by its hash
  const sha = TREE[path], c = await caches.open("reel-studio"), key = "https://studio.cache/" + sha; let r = await c.match(key); if (r) { onp?.(1); return r.blob(); }
  const Z = 8 << 20, link = async () => { const q = await gh(`contents/${encPath(path)}?ref=${ED.media.branch}`, { headers: { Accept: "application/vnd.github.object" }, cache: "no-store" }); if (!q.ok) throw new Error("GitHub said " + q.status); return q.json(); }; let info = await link(); const size = info.size, n = Math.ceil(size / Z), out = [], got = new Array(n).fill(0); let next = 0;
  const one = async k => { const a = k * Z, b = Math.min(size, a + Z) - 1, pk = key + "/" + k, had = await c.match(pk); if (had) { out[k] = await had.blob(); got[k] = b - a + 1; return; }
    for (let go = 0; ; go++) try { const ab = new AbortController(); let idle = setTimeout(() => ab.abort(), 20000); const q = await fetch(info.download_url, { headers: { Range: `bytes=${a}-${b}` }, signal: ab.signal, cache: "no-store" }); if (q.status !== 206) throw new Error("status " + q.status); const rd = q.body.getReader(), P = []; got[k] = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; clearTimeout(idle); idle = setTimeout(() => ab.abort(), 20000); P.push(value); got[k] += value.length; onp?.(got.reduce((x, y) => x + y, 0) / size); } clearTimeout(idle); if (got[k] !== b - a + 1) throw new Error("cut short"); out[k] = new Blob(P); await c.put(pk, new Response(out[k])).catch(() => {}); return; }
      catch (e) { if (go >= 5) throw new Error("the download keeps stopping (" + e.message + ")"); await new Promise(r => setTimeout(r, 800 * (go + 1))); if (go) info = await link().catch(() => info); } };
  await Promise.all([0, 1, 2].map(async () => { while (next < n) await one(next++); })); const all = new Blob(out, { type: type || "" }); await c.put(key, new Response(all)).catch(() => {}); for (let k = 0; k < n; k++) c.delete(key + "/" + k); return all; }
const hiresHas = name => Object.keys(TREE).some(k => k.startsWith(ED.media.dir + "/hires/" + name + ".part")) || !!TREE[ED.media.dir + "/render/" + name];
async function hiresBlob(name, onp) {   // full-size file: stored in pieces on studio-media <project>/hires/, or as one file in <project>/render/ (what the cloud uses)
  const pre = ED.media.dir + "/hires/" + name + ".part", one = ED.media.dir + "/render/" + name, parts = Object.keys(TREE).filter(k => k.startsWith(pre)).sort(), out = [];
  if (!parts.length && TREE[one]) return new Blob([await bigBlob(one, onp)], { type: "video/mp4" });
  if (!parts.length) throw new Error("the full-size " + name + " isn't uploaded for this project yet (ask Claude)");
  for (let i = 0; i < parts.length; i++) out.push(await bigBlob(parts[i], f => onp && onp((i + f) / parts.length)));
  return new Blob(out, { type: "video/mp4" });
}
async function loadScript(src) { if ([...document.scripts].some(x => x.src.endsWith(src))) return; await new Promise((r, j) => { const sc = document.createElement("script"); sc.src = src; sc.onload = r; sc.onerror = j; document.head.appendChild(sc); }); }
async function demux(blob) {   // mp4 -> {config, samples} with mp4box.js
  await loadScript("../lib/mp4box.all.min.js");
  const buf = await blob.arrayBuffer(); buf.fileStart = 0;
  return await new Promise((res, rej) => {
    const f = MP4Box.createFile(), samples = []; let tr = null;
    f.onError = rej;
    f.onReady = info => { tr = info.videoTracks[0]; f.setExtractionOptions(tr.id, null, { nbSamples: 1e9 }); f.start(); };
    f.onSamples = (id, u, ss) => { for (const x of ss) samples.push(x);
      if (samples.length >= tr.nb_samples) {
        const trak = f.getTrackById(tr.id); let desc = null;
        for (const e of trak.mdia.minf.stbl.stsd.entries) { const b = e.avcC || e.hvcC; if (b) { const ds = new DataStream(undefined, 0, DataStream.BIG_ENDIAN); b.write(ds); desc = new Uint8Array(ds.buffer, 8); break; } }
        res({ config: { codec: tr.codec, codedWidth: tr.video.width, codedHeight: tr.video.height, description: desc }, samples, ts: tr.timescale, turned: !!(tr.matrix && (tr.matrix[1] || tr.matrix[3] || tr.matrix[0] < 0)) });
      } };
    f.appendBuffer(buf); f.flush();
  });
}
let HWACC = "no-preference";   // video encoder: the graphics chip's when it has one (2-3x faster)
// tiny WebGL helpers for the layer: everything stays on the graphics chip (the canvas 2D masking was the slow part)
function glPass(w, h, frag) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const gl = c.getContext("webgl2", { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true, antialias: false });
  const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 p; out vec2 v; void main(){ v = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0,1); }"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float; in vec2 v; out vec4 o; uniform sampler2D uT; uniform sampler2D uA; uniform float uFull; uniform vec2 uPx;\n" + frag)); gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = [0, 1].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; });
  gl.uniform1i(gl.getUniformLocation(pr, "uT"), 0); gl.uniform1i(gl.getUniformLocation(pr, "uA"), 1); const uF = gl.getUniformLocation(pr, "uFull"); gl.uniform2f(gl.getUniformLocation(pr, "uPx"), 1 / w, 1 / h);
  return { c, run(a, b2, full = 0) { gl.viewport(0, 0, w, h); for (const [i, src] of [[0, a], [1, b2]]) if (src) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
    gl.uniform1f(uF, full); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } };
}
// same matte as the preview's #l2a (luminance to alpha, 1 px erode, slight blur), straight colour out
const MASK_FS = `float L(vec2 q){ return dot(texture(uA, q).rgb, vec3(.2125,.7154,.0721)); }
void main(){ vec3 c = texture(uT, v).rgb; if (uFull > .5) { o = vec4(c, 1.); return; }
  float a = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float m = 1.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) m = min(m, L(v + uPx * vec2(x + i, y + j))); a += m * ((x == 0 && y == 0) ? .36 : (x == 0 || y == 0) ? .12 : .04); }
  o = vec4(c * a, a); }`;
// layer: left half = your colour over black (premultiplied), right half = alpha as grey
const PACK_FS = `void main(){ bool r = v.x >= .5; vec4 c = texture(uT, vec2(fract(v.x * 2.), v.y)); o = vec4(r ? vec3(c.a) : c.rgb, 1.); }`;
const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });   // a yield that hidden tabs don't slow down (setTimeout drops to 1/s there)
async function renderHimLayer(test) {   // test = {frames: N}: only N frames, no upload (checks)
  const deps = JSON.stringify(himDeps());
  if (!test) try { const r = await gh(`contents/${PROJ}/meta.json?ref=him-layer`, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" });
    if (r.ok && JSON.stringify((await r.json()).deps) === deps) { msg("Filter on you: already up to date"); return true; } } catch (e) {}
  const ov = document.createElement("div"); ov.id = "renderov"; ov.innerHTML = `<div><b>Filter on you: ${esc(HIMFX().preset)} (${HIMFX().amount}), full size, on your graphics chip</b><div class="pbar"><i></i></div><span></span></div>`; document.body.appendChild(ov);
  const bar = ov.querySelector("i"), lab = ov.querySelector("span"), say = (pc, t) => { bar.style.width = pc + "%"; lab.textContent = t; };
  try {
    const CW = 1080, CH = 1920, FPS = 30, NF = test ? test.frames : Math.floor(OUTLEN() * FPS);
    say(1, "getting your full-size video (first time only: about 270 MB, then it stays in this browser)…");
    const takeB = await hiresBlob("take.mp4", f => say(1 + f * 12, `getting your full-size video: ${Math.round(f * 100)}%`));
    const alphaB = await hiresBlob("alpha.mp4", f => say(13 + f * 4, `getting the cut-out mask: ${Math.round(f * 100)}%`));
    say(18, "reading the video…"); const [TV, AV] = [await demux(takeB), await demux(alphaB)];
    if (!HW) { himWin(); while (!HW) await new Promise(r => setTimeout(r, 200)); }
    const fin = HW.headless.finFor(HIMFX().preset, HIMFX().amount);
    const mk2 = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
    const MG = glPass(CW, CH, MASK_FS), PK = glPass(CW * 2, CH, PACK_FS), pk = PK.c;
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: CW * 2, height: CH }, fastStart: "in-memory" });
    let codec = null; for (const c of ["avc1.640033", "avc1.640034", "avc1.4d0033"]) { for (const hw of ["prefer-hardware", "no-preference"]) { const ok = await VideoEncoder.isConfigSupported({ codec: c, width: CW * 2, height: CH, bitrate: 10e6, framerate: FPS, hardwareAcceleration: hw }); if (ok.supported) { codec = c; HWACC = hw; break; } } if (codec) break; }
    if (!codec) throw new Error("this browser can't encode the layer");
    let encErr = null; const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: e => encErr = e });
    enc.configure({ codec, width: CW * 2, height: CH, bitrate: 10e6, framerate: FPS, bitrateMode: "variable", hardwareAcceleration: HWACC });
    const isFull = t => { if (activeTk(t)) return false; const b = ED.bg.find(x => x.s <= t && t < x.e), h = ED.him.find(x => x.s <= t && t < x.e); return !!((b && b.src === "camera") || (h && h.mode === "full")); };
    // reel frames grouped by kept piece (in reel order); each piece is decoded from the keyframe before it
    const frameOf = (V, k) => { const t = k / FPS; let i = V.samples.findIndex(x => x.cts / x.timescale >= t - 1e-4); return i < 0 ? V.samples.length - 1 : i; };
    let fi = 0; const t0 = performance.now();
    for (const [a, b] of ED.keep) {
      const ks = []; while (fi < NF && ks.length < Math.round((b - a) * FPS) + 1) { const t = SRC(fi / FPS); if (t < a - 1e-6 || t >= b) break; ks.push([fi, Math.round(t * FPS), t]); fi++; }
      if (!ks.length) continue;
      const want = new Map(ks.map(([f, k, t]) => [k, { f, t }])), kmin = ks[0][1], kmax = ks.at(-1)[1];
      const got = { T: new Map(), A: new Map() }; let next = 0;
      const mkDec = (V, tag) => { const d = new VideoDecoder({ output: fr => { const k = Math.round(fr.timestamp / 1e6 * FPS); if (want.has(k) && !got[tag].has(k)) got[tag].set(k, fr); else fr.close(); }, error: e => encErr = e }); d.configure(V.config); return d; };
      const dT = mkDec(TV, "T"), dA = mkDec(AV, "A");
      const feed = (d, V) => { let i = frameOf(V, kmin); while (i > 0 && !V.samples[i].is_sync) i--; const end = Math.min(V.samples.length - 1, frameOf(V, kmax) + 4); return { d, V, i, end, tag: d === dT ? "T" : "A" }; };
      const fT = feed(dT, TV), fA = feed(dA, AV);
      const pump = F => { while (F.i <= F.end && F.d.decodeQueueSize < 8 && got[F.tag].size < 6) { const x = F.V.samples[F.i++]; F.d.decode(new EncodedVideoChunk({ type: x.is_sync ? "key" : "delta", timestamp: Math.round(x.cts / x.timescale * 1e6), duration: Math.round(x.duration / x.timescale * 1e6), data: x.data })); } if (F.i > F.end && !F.flushed) { F.flushed = true; F.p = F.d.flush(); } };
      while (next < ks.length) {
        pump(fT); pump(fA); if (encErr) throw encErr;
        // phone video has uneven frame times: use the decoded frame nearest to this reel frame (like ffmpeg does for the render)
        const [f, k, t] = ks[next], pick = (M, F) => { let best = null, bd = 1e9, past = false; for (const kk of M.keys()) { if (kk >= k) past = true; const d = Math.abs(kk - k); if (d < bd) { bd = d; best = kk; } } return (past || F.flushed) && best !== null ? M.get(best) : null; };
        for (const M of [got.T, got.A]) { const below = [...M.keys()].filter(x => x < k).sort((x, y) => x - y); for (const kk of below.slice(0, -1)) { M.get(kk).close(); M.delete(kk); } }   // only the nearest earlier frame is worth keeping
        if (fT.flushed && fA.flushed) await Promise.all([fT.p, fA.p]);
        const ft = pick(got.T, fT), fa = pick(got.A, fA);
        if (!(ft && fa)) { if (fT.flushed && fA.flushed && !got.T.size && !got.A.size) throw new Error("no video frames near " + k); await tick(); continue; }
        MG.run(ft, fa, isFull(t) ? 1 : 0);
        HW.headless.filterFrame(MG.c, fin, t, CW, CH, false);
        PK.run(HE.cv, null);
        const vf = new VideoFrame(pk, { timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(vf, { keyFrame: f % 30 === 0 }); vf.close();
        const keepT = ft, keepA = fa; for (const M of [got.T, got.A]) for (const [kk, fr] of M) if (kk < k && fr !== keepT && fr !== keepA) { fr.close(); M.delete(kk); }
        next++; while (enc.encodeQueueSize > 6) await tick();
        if (f % 15 === 0) { const el = (performance.now() - t0) / 1000, eta = el / (f + 1) * (NF - f - 1); say(20 + 70 * f / NF, `frame ${f} of ${NF} · about ${Math.ceil(eta)} s left`); await tick(); }
      }
      for (const M of [got.T, got.A]) for (const fr of M.values()) fr.close();
      try { dT.close(); dA.close(); } catch (e) {}
    }
    await enc.flush(); muxer.finalize(); const buf = new Uint8Array(muxer.target.buffer), P = 20 * 1024 * 1024, files = [];
    if (test) { ov.remove(); const r = { frames: NF, seconds: +((performance.now() - t0) / 1000).toFixed(1), mb: +(buf.length / 1e6).toFixed(2) }; window.__himTest = { ...r, url: URL.createObjectURL(new Blob([buf], { type: "video/mp4" })) }; return r; }
    for (let i = 0; i * P < buf.length; i++) files.push([`${PROJ}/him.mp4.part${String(i).padStart(2, "0")}`, buf.subarray(i * P, (i + 1) * P)]);
    files.push([`${PROJ}/meta.json`, new TextEncoder().encode(JSON.stringify({ deps: JSON.parse(deps), parts: files.length }))]);
    say(92, `uploading the layer (${(buf.length / 1e6).toFixed(0)} MB)…`);
    await uploadToBranch("him-layer", files, `Reel Studio: filter on you (${HIMFX().preset}) ${PROJ}`);
    ov.remove(); msg(`Filter on you ready (${Math.round((performance.now() - t0) / 1000)} s)`); return true;
  } catch (e) { ov.remove(); msg("Filter on you failed: " + (e.message || e) + ". Render stopped."); console.error(e); return false; }
}
async function uploadToBranch(branch, path, bytes, message) {   // git data API: file(s) onto a branch in one commit (keeps main small). path may be a list of [path, bytes]
  const files = Array.isArray(path) ? path : [[path, bytes]]; if (Array.isArray(path)) message = message || bytes;   // a list comes as (branch, list, message): without this GitHub refuses the save
  const j = async (u, o) => { const x = await gh(u, o); const d = await x.json(); if (!x.ok) throw new Error(d.message || x.status); return d; };
  const items = [];
  for (const [p2, by] of files) { let r = ""; for (let i = 0; i < by.length; i += 0x8000) r += String.fromCharCode(...by.subarray(i, i + 0x8000));
    let blob = null; for (let k = 0; ; k++) { try { blob = await j("git/blobs", { method: "POST", body: JSON.stringify({ content: btoa(r), encoding: "base64" }) }); break; } catch (e) { if (k >= 2) throw e; await new Promise(q => setTimeout(q, 2000 * (k + 1))); } } items.push({ path: p2, mode: "100644", type: "blob", sha: blob.sha }); }
  for (let go = 0; ; go++) {   // someone else may save to the branch at the same moment: never overwrite, look again and add on top
  let parent = null, base = null; const ref = await gh(`git/ref/heads/${branch}`, { cache: "no-store" });
  if (ref.ok) { parent = (await ref.json()).object.sha; base = (await j(`git/commits/${parent}`)).tree.sha; }
  const tree = await j("git/trees", { method: "POST", body: JSON.stringify({ ...(base ? { base_tree: base } : {}), tree: items }) });
  const cm = await j("git/commits", { method: "POST", body: JSON.stringify({ message, tree: tree.sha, parents: parent ? [parent] : [] }) });
  try { if (parent) await j(`git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: cm.sha, force: false }) });
  else await j("git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: cm.sha }) }); return cm.sha; }
  catch (e) { if (go >= 5) throw e; await new Promise(q => setTimeout(q, 400 + Math.random() * 900 * (go + 1))); } }
}
async function render() {
  if (BASE) { msg("Render needs the real project (test mode)"); return; }
  if (ISSUES.some(x => x.m !== "image without a credit" && !x.m.startsWith("on screen only")) && !confirm(`${ISSUES.length} rule problems. Render anyway?`)) return;
  if (!(await save())) return;
  if (needsLayer() && !(await renderCaptionLayer())) return;
  // the filter on you is applied by the render itself (pipeline/compositor/himfx.py): nothing to prepare here
  let sound = null; try { sound = await sendMix(); } catch (e) { console.error(e); msg("Couldn't put the sound together: " + e.message + ". Nothing was rendered"); return; }   // result.js
  msg("Starting the render on GitHub…"); const at = new Date().toISOString();
  let sha = null; const r0 = await gh(`contents/reels/${PROJ}/render-request.json?ref=main`, { cache: "no-store" }); if (r0.ok) sha = (await r0.json()).sha;
  try { await putFile(`reels/${PROJ}/render-request.json`, JSON.stringify({ project: PROJ, at, from: "reel studio", captions: needsLayer() ? `captions:${PROJ}/captions.mp4` : null, ...(sound || {}) }, null, 1) + "\n", sha, "Reel Studio: render " + PROJ); }
  catch (e) { msg("Render request failed: " + e.message); return; }
  followRender(Date.now());
}

// ---------------------------------------------------------------- keys + buttons
$("play").onclick = () => playing ? pause() : play();
$("undo").onclick = undo; $("redo").onclick = redo; $("save").onclick = save; $("render").onclick = render;
$("split").onclick = splitAt; $("gap").onclick = nextGap; $("blade").onclick = bladeAll; $("ripple").onclick = () => RANGE ? rippleDelete(RANGE[0], RANGE[1]) : msg("Drag across the voice row to select time first (or press N)"); $("del").onclick = del; $("addtk").onclick = addTk;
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
  else if (k === "m") mergeCap();
  else if ((k === "delete" || k === "backspace") && RANGE) rippleDelete(RANGE[0], RANGE[1]);
  else if ((k === "delete" || k === "backspace") && e.shiftKey && SEL) { const it = selItem(); rippleDelete(it.s, SEL.kind === "tk" ? tkEnd(it) : it.e, "Block and its time removed from every layer"); }
  else if (k === "delete" || k === "backspace") del();
  else if (k === "n") nextGap(e.shiftKey);
  else if (k === "b") bladeAll();
  else if (k === "p") previewCut();
  else if (k === "escape") { SEL = null; RANGE = null; renderTL(); renderInsp(); }
  else if ((k === "arrowright" || k === "arrowleft") && (e.ctrlKey || e.metaKey) && RANGE) { e.preventDefault(); nudgeRange("start", k === "arrowright" ? 1 : -1, e.shiftKey); }
  else if ((k === "arrowright" || k === "arrowleft") && e.altKey && RANGE) { e.preventDefault(); nudgeRange("end", k === "arrowright" ? 1 : -1, e.shiftKey); }
  else if (k === "[" || k === "]") setCapEdge(k === "[" ? "s" : "e");
  else if (k === "t") tapCaption();
  else if ((k === "arrowright" || k === "arrowleft") && CAPTAB && SEL && SEL.kind === "cap") { e.preventDefault(); const st = (e.shiftKey ? .2 : 1 / 30) * (k === "arrowright" ? 1 : -1); seek(SRC(Math.max(0, OUT(T) + st))); placePlayhead(true); }
  else if (k === "arrowright" || k === "arrowleft") { e.preventDefault(); const ws = WD(), i = ws.findIndex(w => w.s > T + .01); const j = k === "arrowright" ? i : Math.max(0, (i < 0 ? ws.length : i) - 2); if (ws[j]) { seek(ws[j].s + .01); placePlayhead(true); } }
});
// Alt+←/→ is also the browser's back/forward: keep the editor on screen if it slips through
history.pushState({ studio: 1 }, ""); addEventListener("popstate", () => history.pushState({ studio: 1 }, ""));
addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

// ---------------------------------------------------------------- boot
async function boot() {
  $("proj").textContent = PROJ;
  if (!BASE && !LS.get("tok", "")) { $("login").classList.add("on"); msg("Add your GitHub key"); return; }
  try { await loadEdit(); } catch (e) { if (e.message === "key") { $("login").classList.add("on"); msg("That key can't open the project"); } else msg("Couldn't load: " + e.message); return; }
  setTimeout(() => { if (typeof holdResume === "function") holdResume(); }, 2500);
  const draft = LS.get("studio-draft-" + PROJ, "");
  if (draft && draft !== JSON.stringify(ED) && confirm("You have unsaved changes from last time on this computer. Bring them back?")) { UNDO.push(JSON.stringify(ED)); const base = LS.get("studio-base-" + PROJ, ""); ED = base && base !== SHARED && !BASE ? merge3(JSON.parse(base), JSON.parse(draft), JSON.parse(SHARED), "", []) : JSON.parse(draft); dirty = true; }   // what Claude changed since then stays too
  LS.set("studio-base-" + PROJ, SHARED || "");
  if (!ED.captions) ED.captions = WD().map((w, i, a) => ({ s: w.s, e: Math.min(a[i + 1]?.s ?? w.e + 1, w.e + .8), text: w.w }));
  await loadFx("effects.glsl?v=" + Date.now());
  await document.fonts.load(`75px "${CS().font}"`);
  msg("Loading your take (first time only: about 30 MB)…");
  const [tu, au] = await Promise.all([media("take.mp4"), media("alpha.mp4")]);
  vTake.src = tu; vAlpha.src = au;
  media("peaks.json").then(u => u && fetch(u).then(r => r.ok ? r.json() : null).then(p => { if (p) { PEAKS = p; drawWave(); } }));
  for (const x of [...ED.bg, ...OVER().filter(x => x.src[0] !== "@")]) { if (x.url) URLS[x.src] = x.url; if (!["camera", "black"].includes(x.src)) img(x.src); }
  await buildLib(); renderTL(); renderInsp(); renderCapPanel(true); loadRunner();
  vTake.addEventListener("loadeddata", () => { seek(T); msg(dirty ? "Restored your unsaved changes" : "Ready"); }, { once: true });
  setTimeout(() => fixAllCredits().catch(e => console.warn("credits", e)), 3000);   // any picture still without its credit gets it now
  requestAnimationFrame(loop);
  // the clips you haven't reached yet are fetched quietly, one by one, so nothing waits later. Not on mobile data
  if (!BASE && !(navigator.connection && (navigator.connection.saveData || navigator.connection.type === "cellular"))) setTimeout(async () => { for (const n of new Set([...ED.bg, ...OVER()].map(x => x.src).filter(n => n && isVid(n) && TREE[ED.media.dir + "/imgs/" + n]))) { try { const u = await media("imgs/" + n); if (u) URL.revokeObjectURL(u); } catch (e) {} } }, 5000);
}
window.studio = { renderHimLayer, get ED() { return ED; }, seek, draw, get T() { return T; }, get ms() { return DRAWMS; }, get SEL() { return SEL; }, set SEL(v) { SEL = v; renderTL(); renderInsp(); BOXKEY = ""; drawBox(); }, addElement: (...a) => addElement(...a), ANIM, IMGS,
  get ready() { return !!(ED && SHA); }, project: PROJ,
  fetchClip(r) { (r.audio ? getSound : getClip)({ id: r.vid, title: r.title, channel: r.channel }, +r.a, +r.b); return true; } };   // for tests and the headless renderer
addEventListener("load", boot);
