// UI, state, playback and export. All settings live in one JSON "state" so a look can be shared as a link
// or pasted to Claude, and the headless renderer (tools/render.py) reproduces it exactly.
"use strict";
const $ = id => document.getElementById(id);
const FONTS = ["Anton", "Antonio", "Archivo Black", "Inter", "Space Grotesk", "Space Mono", "Instrument Serif", "Unbounded", "Syne", "DM Serif Display", "Bebas Neue", "Oswald", "Barlow Condensed", "Source Sans 3", "Rubik Mono One", "Major Mono Display", "Pinyon Script", "Pacifico", "Fredoka", "UnifrakturMaguntia", "Grenze Gotisch", "Jacquard 24", "IBM Plex Mono"];
const ASPECTS = { "9:16": [9, 16], "1:1": [1, 1], "4:5": [4, 5], "4:3": [4, 3], "16:9": [16, 9] };
const DEF = { effect: "", text: "ETERNAL\nHUNGER", font: "Anton", weight: 400, italic: false, size: 0.16, leading: 0.95, tracking: 0, upper: true, margin: 0.88, offsetY: 0,
  ink: "#ffffff", bg: "#000000", transparent: false, aspect: "9:16", preview: 720, exportRes: 1080, fps: 30, speed: 1, loops: 1, seed: 7, params: {}, stepFps: 0, wrap: false };
let S = JSON.parse(JSON.stringify(DEF));
const mix3 = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const hex3 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const defaults = fx => Object.fromEntries(Object.entries(fx.params || {}).map(([k, v]) => [k, Array.isArray(v) ? (typeof v[0] === "number" ? v[2] : v[0]) : v]));
const P = () => ({ ...defaults(FX.byId[S.effect]), ...(S.params[S.effect] || {}) });

// ---------- share: state <-> link ----------
const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, "");
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s))));
function shareState() { const fx = FX.byId[S.effect]; return { ...S, params: { [S.effect]: P() }, look: fx.look || undefined, fin: FIN }; }
function loadFromHash() { const m = location.hash.match(/#s=([^&]+)/); if (!m) return false; try { const o = dec(m[1]); if (o.fin) FIN = { ...FINISH_DEF, ...o.fin }; delete o.fin; S = { ...DEF, ...o, params: { ...o.params } }; return true; } catch (e) { return false; } }
let hashTimer, VER = 0; ["input", "change", "click", "keyup", "pointerup"].forEach(ev => addEventListener(ev, () => VER++, true));   // any user action = maybe a change
function writeHash() { VER++; clearTimeout(hashTimer); hashTimer = setTimeout(() => { history.replaceState(null, "", "#s=" + enc(shareState())); pushHist(); }, 300); }
// undo / redo (Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y): snapshots of every setting, the finish included
const HIST = []; let hIdx = -1, restoring = false;
function snap() { return JSON.stringify({ S, FIN }); }
function pushHist() { if (restoring) return; const s = snap(); if (HIST[hIdx] === s) return; HIST.splice(hIdx + 1); HIST.push(s); if (HIST.length > 200) HIST.shift(); hIdx = HIST.length - 1; }
function restore(i) { if (i < 0 || i >= HIST.length) return; restoring = true; hIdx = i; const o = JSON.parse(HIST[i]); S = o.S; FIN = o.FIN; saveFin();
  $("txt").value = S.text; selectFx(S.effect, true); renderFinish(); dirtyLayout = true; history.replaceState(null, "", "#s=" + enc(shareState())); restoring = false; msg(i < HIST.length - 1 ? "Undo" : "Redo"); }
addEventListener("keydown", e => { if (!(e.ctrlKey || e.metaKey)) return; if (e.target && e.target.id === "txt") return;
  const k = e.key.toLowerCase(); if (k === "z" && !e.shiftKey) { e.preventDefault(); restore(hIdx - 1); } else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); restore(hIdx + 1); } });

// ---------- engine ----------
const E = new Engine($("cv"));
window.E = E; window.FX = FX;
let dirtyLayout = true;
function size(short) { const [a, b] = ASPECTS[S.aspect]; return a < b ? [short, Math.round(short * b / a)] : [Math.round(short * a / b), short]; }
function apply(short) {
  const [w, h] = size(short); E.setSize(w, h);
  E.ink = hex3(S.ink); E.inkHex = S.ink; E.atlasScale = (FX.byId[S.effect] || {}).atlasScale || 1; E.bg = hex3(S.bg); E.transparent = S.transparent; E.seed = S.seed; E.scale = Math.min(w, h) / 1080;
  E.finish = FIN;
  E.layout({ text: S.text || " ", font: S.font, weight: S.weight, italic: S.italic, size: S.size, leading: S.leading, tracking: S.tracking, upper: S.upper, margin: S.margin, offsetY: S.offsetY, wrap: !!S.wrap });
  E.clearPrev();
}
const fxDur = () => { const fx = FX.byId[S.effect]; const D = fx.phases ? TL(fx, P()).D * (fx.perLine ? Math.max(1, E.wordCount || 1) : 1) : (fx.duration || 3); return D / S.speed; };
// Reel Studio "Design caption effect": play the reel's real captions one after another with their real lengths, each word
// starting at "start into effect" and held after "freeze", exactly as the studio and the render will show them.
let CP = null;
function capTime(t) {
  if (CP.spans) { const x = capAtTime(CP.spans, CP.cap, ((t % CP.total) + CP.total) % CP.total); CP.show = x ? (x.plain ? "plain" : "") : "none"; if (!x) return CP.cap.h0; const w = CP.spans[x.i].text; if (w !== S.text) { S.text = w; apply(S.preview); } return x.t; }
  const tt = ((t % CP.total) + CP.total) % CP.total; let w = CP.words[CP.words.length - 1];
  for (const x of CP.words) if (x[1] <= tt && tt < x[2]) { w = x; break; }
  if (w[0] !== S.text) { S.text = w[0]; apply(S.preview); }
  let age = tt - w[1]; if (CP.freeze > 0) age = Math.min(age, CP.freeze); return age + (CP.start || 0);
}
const JUST = op => ({ id: "@plain", params: {}, render(E) { return F.out(E, E.letters(() => ({ op }), 0, null)); } });   // just the word (1) or nothing (0)
function renderAt(t) { if (CP && !busy) { t = capTime(t); if (CP.spans && CP.show) { E.finish = FIN; E.frame(JUST(CP.show === "plain" ? 1 : 0), {}, 0, 0); return; } } E.finish = FIN; if (FIN.on && FIN.handFps > 0) t = handTime(t, FIN); else if (S.stepFps > 0) t = Math.floor(t * S.stepFps + 1e-6) / S.stepFps; const fx = FX.byId[S.effect], D = fxDur(), p = ((t % D) + D) % D / D; E.frame(fx, P(), t * S.speed, p); }

// ---------- UI ----------
const NICE = { size: "text size", leading: "line spacing", tracking: "letter spacing", margin: "max width", offsetY: "move up/down", upper: "UPPERCASE", wrap: "wrap into a paragraph",
  ink: "text colour", bg: "background", transparent: "transparent background", aspect: "frame shape", speed: "speed", seed: "variation", weight: "weight", italic: "italic", stepFps: "hand-animated fps" };
const nice = k => NICE[k] || k.replace(/([A-Z])/g, " $1").toLowerCase();
function ctl(id, spec, val, label) {
  const key = id.replace(/^(p|g|f)_/, ""), lab = `<label for="${id}">${label || nice(key)}</label>`;
  const tip = Array.isArray(spec) && typeof spec[4] === "string" ? `<span class="tip">${spec[4]}</span>` : "";
  if (typeof spec === "string" && spec[0] === "#") return `<div class="row">${lab}<input type="color" id="${id}" value="${val}"><output></output></div>`;
  if (spec === "bool") return `<div class="row">${lab}<input type="checkbox" id="${id}"${val ? " checked" : ""}><output></output></div>`;
  if (typeof spec[0] === "string") return `<div class="row">${lab}<select id="${id}">${spec.map(o => `<option${o == val ? " selected" : ""}>${o}</option>`).join("")}</select><output></output>${tip}</div>`;
  return `<div class="row">${lab}<input type="range" id="${id}" data-def="${spec[2]}" title="double-click: back to default" min="${spec[0]}" max="${spec[1]}" step="${spec[3] || (spec[1] - spec[0]) / 200}" value="${val}"><output>${fmt(val)}</output>${tip}</div>`;
}
const fmt = v => typeof v === "number" ? (Number.isInteger(v) ? v : (+v).toFixed(Math.abs(v) < 1 ? 3 : 2)) : "";
function bindInputs(root, get, set) {
  root.querySelectorAll("input,select").forEach(e => {
    const fn = () => { const v = e.type === "range" ? +e.value : e.type === "checkbox" ? e.checked : e.value; set(e.id.slice(2), v);
      const o = e.parentNode.querySelector("output"); if (o && e.type === "range") o.textContent = fmt(+e.value); writeHash(); };
    e.addEventListener("input", fn); e.addEventListener("change", fn);
    if (e.type === "range") e.addEventListener("dblclick", () => { const d = e.dataset.def; if (d === undefined || d === "undefined") return; e.value = d; fn(); msg("Back to default"); });
  });
}
const FX_CATS = { "Type moves": ["stretch-echo", "flip-echo", "stutter-spin", "giant-crops", "wave-capsule", "stencil-build", "scanline-swap", "slice-morph", "extrude-fly"],
  "Melt & liquid": ["liquid-pulse", "drip-melt", "ink-erosion", "outline-blob", "gel-stroke", "puff-burst", "oil-chrome"],
  "Light & lens": ["ember-streak", "lens-window", "ring-lens", "glass-orb", "light-streaks", "ghost-accumulate", "neon-caustic", "plasma-flow"],
  "Texture & 3D": ["point-scan", "sphere-wrap", "lava-relief", "thermal", "gaze-heatmap", "vhs-tape", "grid-ink", "colour-redact", "squash-scan"] };
let fxCat = "All";
function renderList() {
  $("fxcats").innerHTML = ["All", ...Object.keys(FX_CATS)].map(c => `<button data-c="${c}" class="${c === fxCat ? "on" : ""}">${c}</button>`).join("");
  $("fxcats").querySelectorAll("button").forEach(b => b.onclick = () => { fxCat = b.dataset.c; renderList(); });
  const shown = FX.list.filter(f => fxCat === "All" || (FX_CATS[fxCat] || []).includes(f.id) || (fxCat === "Texture & 3D" && !Object.values(FX_CATS).flat().includes(f.id)));
  $("fxlist").innerHTML = shown.map(f => `<button data-id="${f.id}" class="${f.id === S.effect ? "on" : ""}" title="${(f.name + " — " + (f.desc || "")).replace(/"/g, "&quot;")}"><video muted loop playsinline preload="none" data-src="thumbs/${f.id}.mp4"></video><b>${f.name}</b></button>`).join("");
  $("fxlist").querySelectorAll("button").forEach(b => b.onclick = () => selectFx(b.dataset.id));
  // previews play only while they're on screen
  // ...and only a few at once: dozens of videos decoding together made the whole page lag (97 thumbnails now). The ones shown most
  // recently play; older ones pause on their current frame. Hovering a thumbnail always plays it.
  const MAXPLAY = matchMedia("(max-width:760px)").matches ? 4 : 8, live = [];
  const play = v => { if (!v.src) v.src = v.dataset.src; const i = live.indexOf(v); if (i >= 0) live.splice(i, 1); live.push(v); v.play().catch(() => {}); while (live.length > MAXPLAY) live.shift().pause(); };
  const stop = v => { v.pause(); const i = live.indexOf(v); if (i >= 0) live.splice(i, 1); };
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? play(e.target) : stop(e.target)), { root: $("fxlist"), rootMargin: "0px" });
  $("fxlist").querySelectorAll("button").forEach(b => b.addEventListener("pointerenter", () => { const v = b.querySelector("video"); if (v) play(v); }));
  $("fxlist").querySelectorAll("video").forEach(v => { v.onerror = () => v.classList.add("none"); io.observe(v); });
}
function selectFx(id, keepLook) {
  S.effect = id; const fx = FX.byId[id];
  if (!keepLook) S.stepFps = 0;
  // each effect starts from clean typography (so letter spacing etc. from the last effect doesn't leak), then its own look
  if (!keepLook) for (const k of ["size", "tracking", "leading", "margin", "weight", "italic", "upper", "offsetY", "wrap"]) S[k] = DEF[k];
  if (!keepLook && fx.look) { const { text, ...rest } = fx.look; if (S.userAspect) delete rest.aspect; Object.assign(S, rest); if (!S.ownText && text) S.text = text; $("txt").value = S.text; } // the GIF's colours/font; your text stays once you've typed
  renderList(); renderParams(); renderGlobals(); renderAspects(); renderTransport(); summaries(); dirtyLayout = true; t0 = performance.now(); E.clearPrev?.(); writeHash();
  $("fxname").textContent = fx.name; $("fxdesc").textContent = fx.desc || ""; tlSel = null; renderTimeline();
}
function renderParams() {
  const fx = FX.byId[S.effect], cur = P();
  $("params").innerHTML = Object.entries(fx.params || {}).map(([k, s]) => ctl("p_" + k, s, cur[k])).join("") || `<p class="note">No extra controls.</p>`;
  bindInputs($("params"), k => P()[k], (k, v) => { (S.params[S.effect] = S.params[S.effect] || {})[k] = v; });
}
const TYPE = { weight: [100, 900, 400, 100], size: [0.03, 0.45, 0.16, 0.005], tracking: [-0.1, 0.4, 0, 0.005], leading: [0.6, 1.6, 0.95, 0.01], margin: [0.3, 1, 0.88, 0.01], offsetY: [-0.4, 0.4, 0, 0.005], upper: "bool", italic: "bool", wrap: "bool" };
const LOOK = { ink: "#", bg: "#", transparent: "bool", seed: [1, 999, 7, 1] };
// the finish is global: kept across effects and sessions (in this browser), and travels in share links
let FIN = { ...FINISH_DEF }; try { Object.assign(FIN, JSON.parse(localStorage.getItem("finish") || "{}")); } catch (e) {}
const saveFin = () => { try { localStorage.setItem("finish", JSON.stringify(FIN)); } catch (e) {} };
function renderFinish() {
  $("finOn").onchange = e => { FIN.on = e.target.checked; FIN.preset = FIN.on ? FIN.preset : "Off"; saveFin(); renderFinish(); writeHash(); };
  $("finOn").checked = !!FIN.on;
  $("finPick").innerHTML = Object.keys(FINISH_PRESETS).filter(k => k !== "Off").map(k => `<option${FIN.preset === k ? " selected" : ""}>${k}</option>`).join("") + (FIN.preset && FINISH_PRESETS[FIN.preset] ? "" : `<option selected>custom</option>`);
  $("finPick").onchange = e => { const k = e.target.value; if (!FINISH_PRESETS[k]) return; FIN = { ...FINISH_DEF, ...FINISH_PRESETS[k], on: true, preset: k }; saveFin(); renderFinish(); writeHash(); };
  try { summaries(); } catch (e) {}
  $("finPresets").innerHTML = Object.keys(FINISH_PRESETS).map(k => `<button data-p="${k}" class="${FIN.preset === k ? "on" : ""}">${k}</button>`).join("");
  $("finPresets").querySelectorAll("button").forEach(b => b.onclick = () => { const pr = FINISH_PRESETS[b.dataset.p]; FIN = { ...FIN, ...FINISH_DEF, ...pr, on: pr.on !== false, preset: b.dataset.p }; saveFin(); renderFinish(); writeHash(); });
  $("finCtl").innerHTML = Object.entries(FINISH_UI).map(([k, sp]) => ctl("f_" + k, sp, FIN[k], FINISH_NICE[k])).join("");
  $("finCtl").style.opacity = FIN.on ? 1 : .45;
  bindInputs($("finCtl"), k => FIN[k], (k, v) => { FIN[k] = v; FIN.preset = ""; saveFin(); $("finPresets").querySelectorAll("button").forEach(b => b.classList.remove("on")); });
}
function renderGlobals() {
  const q = ($("fontq").value || "").toLowerCase();
  const mine = fontCat === "Mine", cats = FONT_CATS.filter(c => fontCat === "All" || mine || c === fontCat);
  $("fontcats").innerHTML = ["All", "Mine", ...FONT_CATS].map(c => { const n = c === "All" ? FONTS.length : c === "Mine" ? USER_FONTS.size : FONTS.filter(f => catOf(f) === c).length;
    return n ? `<button data-c="${c}" class="${c === fontCat ? "on" : ""}">${c} <i>${n}</i></button>` : ""; }).join("");
  $("fontcats").querySelectorAll("button").forEach(b => b.onclick = () => { fontCat = b.dataset.c; renderGlobals(); });
  $("fonts").innerHTML = cats.map(c => { const fs = FONTS.filter(f => catOf(f) === c && (!mine || USER_FONTS.has(f)) && (!q || f.toLowerCase().includes(q))).sort((a, b) => a.localeCompare(b));
    return fs.length ? `<h4>${c}</h4>` + fs.map(f => `<button data-f="${f.replace(/"/g, "&quot;")}" class="${f === S.font ? "on" : ""}" style="font-family:'${f.replace(/'/g, "\\'")}'">${f}</button>`).join("") : ""; }).join("")
    || `<p class="hint">No font matches.</p>`;
  $("fonts").querySelectorAll("button").forEach(b => b.onclick = () => { S.font = b.dataset.f; renderGlobals(); dirtyLayout = true; writeHash(); msg("Font: " + S.font); });
  $("typeCtl").innerHTML = Object.entries(TYPE).map(([k, s]) => ctl("g_" + k, s, S[k])).join("");
  $("lookCtl").innerHTML = Object.entries(LOOK).map(([k, s]) => ctl("g_" + k, s, S[k])).join("");
  const set = (k, v) => { S[k] = k === "weight" ? +v : v; if (!["speed", "seed"].includes(k)) dirtyLayout = true; else E.seed = S.seed; };
  bindInputs($("typeCtl"), k => S[k], set); bindInputs($("lookCtl"), k => S[k], set);
  try { summaries(); } catch (e) {}
}
// inspector sections: one open at a time, so the panel always fits without scrolling
document.querySelectorAll(".acc>h3").forEach(h => h.onclick = () => { const a = h.parentNode, was = a.classList.contains("open");
  document.querySelectorAll(".acc").forEach(x => x.classList.remove("open")); if (!was) a.classList.add("open"); });
// speed and view size, always under the picture
let VIEW = "Fit"; try { VIEW = localStorage.getItem("view") || "Fit"; } catch (e) {}
function renderTransport() {
  const sp = [0.25, 0.5, 0.75, 1, 1.5, 2];
  $("speeds").innerHTML = sp.map(v => `<button data-v="${v}" class="${Math.abs(S.speed - v) < 1e-3 ? "on" : ""}">${v}×</button>`).join("");
  $("speeds").querySelectorAll("button").forEach(b => b.onclick = () => { S.speed = +b.dataset.v; renderTransport(); writeHash(); });
  const vs = { "50%": .5, "75%": .75, "Fit": 1, "HQ": 1 };
  $("views").innerHTML = Object.keys(vs).map(k => `<button data-k="${k}" class="${k === VIEW ? "on" : ""}" title="${k === "HQ" ? "fit, rendered sharper (slower)" : k}">${k}</button>`).join("");
  $("views").querySelectorAll("button").forEach(b => b.onclick = () => { VIEW = b.dataset.k; try { localStorage.setItem("view", VIEW); } catch (e) {} applyView(); renderTransport(); });
  applyView();
}
function applyView() { const z = { "50%": .5, "75%": .75, "Fit": 1, "HQ": 1 }[VIEW] || 1; $("cv").style.setProperty("--zoom", z); const q = VIEW === "HQ" ? 1080 : 720; if (S.preview !== q) { S.preview = q; dirtyLayout = true; } }
// frame shape, always visible in the top bar
function renderAspects() {
  $("aspects").innerHTML = Object.entries(ASPECTS).map(([k, [a, b]]) => { const m = 14 / Math.max(a, b); return `<button data-a="${k}" class="${k === S.aspect ? "on" : ""}" title="${k}"><i style="width:${Math.round(a * m)}px;height:${Math.round(b * m)}px"></i>${k}</button>`; }).join("");
  $("aspects").querySelectorAll("button").forEach(b => b.onclick = () => { S.aspect = b.dataset.a; S.userAspect = true; dirtyLayout = true; renderAspects(); writeHash(); });
}
$("saveBtn").onclick = e => { e.stopPropagation(); $("saveMenu").classList.toggle("open"); };
document.addEventListener("click", e => { if (!$("saveMenu").contains(e.target)) $("saveMenu").classList.remove("open"); });
// hover help for every control label (keeps the panel short: no hint lines)
document.addEventListener("mouseover", e => { const l = e.target.closest && e.target.closest(".row"); const tp = l && l.querySelector(".tip");
  if (tp && tp.textContent) { $("tip").textContent = tp.textContent; $("tip").style.display = "block"; } else $("tip").style.display = "none"; });
document.addEventListener("mousemove", e => { $("tip").style.left = Math.min(innerWidth - 270, e.clientX + 14) + "px"; $("tip").style.top = (e.clientY + 16) + "px"; });
function summaries() {
  const fx = FX.byId[S.effect] || {};
  $("sumFx").textContent = fx.name || ""; $("sumFont").textContent = S.font + " " + S.weight; $("sumType").textContent = "size " + (+S.size).toFixed(2);
  $("sumLook").textContent = S.transparent ? "transparent" : S.bg; $("sumFin").textContent = FIN.on ? (FIN.preset || "custom") : "off";
}
$("gifText").onclick = () => { const lk = FX.byId[S.effect].look || {}; if (lk.text) { S.text = lk.text; S.ownText = false; $("txt").value = S.text; dirtyLayout = true; writeHash(); } };
$("txt").addEventListener("input", () => { S.text = $("txt").value; S.ownText = true; dirtyLayout = true; writeHash(); });
$("fontfile").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return; const name = f.name.replace(/\.[^.]+$/, "");
  const face = new FontFace(name, await f.arrayBuffer()); await face.load(); document.fonts.add(face);
  USER_FONTS.add(name); if (!FONTS.includes(name)) FONTS.unshift(name); S.font = name; renderGlobals(); dirtyLayout = true; msg(`Using your font "${name}" (only in this browser; tell Claude the file name to use it headless).`);
});

// ---------- more fonts: your computer's (Chrome's Local Font Access) and any Google Font ----------
$("fontq").addEventListener("input", () => renderGlobals());
// Categories. Bundled fonts are labelled by hand; fonts from your computer are sorted by reading the font file's own
// classification (OS/2 family class + PANOSE, the fields type designers fill in), with the name as a fallback.
const FONT_CATS = ["Sans", "Serif", "Display", "Mono", "Script", "Gothic", "Symbols"];
const CAT = { "Anton": "Display", "Antonio": "Sans", "Archivo Black": "Display", "Inter": "Sans", "Space Grotesk": "Sans", "Space Mono": "Mono", "Instrument Serif": "Serif",
  "Unbounded": "Display", "Syne": "Display", "DM Serif Display": "Serif", "Bebas Neue": "Display", "Oswald": "Sans", "Barlow Condensed": "Sans", "Source Sans 3": "Sans",
  "Rubik Mono One": "Display", "Major Mono Display": "Mono", "Pinyon Script": "Script", "Pacifico": "Script", "Fredoka": "Display", "UnifrakturMaguntia": "Gothic", "Grenze Gotisch": "Gothic", "Jacquard 24": "Gothic", "IBM Plex Mono": "Mono" };
let fontCat = "All"; const USER_FONTS = new Set();
try { Object.assign(CAT, JSON.parse(localStorage.getItem("fontCats") || "{}")); } catch (e) {}
const catOf = f => CAT[f] || guessByName(f);
function guessByName(n) { const s = n.toLowerCase();
  if (/mono|code|consol|courier|typewriter|terminal/.test(s)) return "Mono";
  if (/fraktur|blackletter|gotisch|textura|old english|unifraktur|jacquard|cloister|goth(?!ic a)/.test(s) && !/century gothic|gothic a1|ms gothic|yu gothic|franklin/.test(s)) return "Gothic";
  if (/script|hand|brush|marker|signature|calligraph|cursive|pen\b|ink|marker|felt/.test(s)) return "Script";
  if (/symbol|wingding|webding|dingbat|emoji|icons?\b|marlett|holomdl|segoe (mdl|fluent)/.test(s)) return "Symbols";
  if (/serif|roman|times|garamond|georgia|bodoni|didot|caslon|baskerville|book|cambria|palatino|minion/.test(s) && !/sans/.test(s)) return "Serif";
  if (/display|poster|stencil|impact|black|heavy|ultra|fat|bold/.test(s)) return "Display";
  return "Sans"; }
async function classify(fd) {   // read the font file's own OS/2 table
  try { const b = new DataView(await (await fd.blob()).slice(0, 65536).arrayBuffer()); let o = 0;
    if (b.getUint32(0) === 0x74746366) o = b.getUint32(12);            // .ttc: first font
    const n = b.getUint16(o + 4); for (let i = 0; i < n; i++) { const r = o + 12 + i * 16; if (b.getUint32(r) === 0x4F532F32) { const t = b.getUint32(r + 8);
      const cls = b.getUint8(t + 30), pan = b.getUint8(t + 32), prop = b.getUint8(t + 32 + 3);
      if (pan === 3 || cls === 10) return "Script"; if (pan === 5 || cls === 12) return "Symbols"; if (prop === 9 && pan === 2) return "Mono";
      if (pan === 4 || cls === 9) return "Display"; if (cls === 8) return "Sans"; if (cls >= 1 && cls <= 7) return "Serif"; break; } }
  } catch (e) {}
  return null; }
async function loadLocalFonts(quiet) {
  if (!window.queryLocalFonts) { if (!quiet) msg("This browser can't list your fonts (use Chrome or Edge on a computer). Use 'Add a folder of fonts' instead."); return; }
  try { const list = await window.queryLocalFonts(); const byFam = new Map(); list.forEach(f => { if (!byFam.has(f.family) || /regular/i.test(f.style)) byFam.set(f.family, f); });
    const before = FONTS.length; for (const f of byFam.keys()) { USER_FONTS.add(f); if (!FONTS.includes(f)) FONTS.push(f); } LOCAL_FONTS = [...byFam.keys()];
    fontCat = fontCat === "All" ? "All" : fontCat; renderGlobals(); if (!quiet) msg(`Found ${byFam.size} font families on this computer (${FONTS.length - before} new). Sorting them by type…`);
    const learned = {}; let k = 0;
    for (const [fam, fd] of byFam) { if (CAT[fam]) continue; CAT[fam] = learned[fam] = (await classify(fd)) || guessByName(fam); if (++k % 40 === 0) renderGlobals(); }
    try { localStorage.setItem("fontCats", JSON.stringify({ ...JSON.parse(localStorage.getItem("fontCats") || "{}"), ...learned })); } catch (e) {}
    renderGlobals(); if (!quiet) msg(`Your computer's ${byFam.size} fonts are in the list, sorted by type. Use the chips above the list to filter.`);
  } catch (e) { if (!quiet) msg("Chrome didn't allow it: click the button again and choose Allow."); }
}
$("localfonts").onclick = () => loadLocalFonts(false);
// already allowed once? list them straight away next time
try { navigator.permissions.query({ name: "local-fonts" }).then(p => { if (p.state === "granted") loadLocalFonts(true); }).catch(() => {}); } catch (e) {}
let LOCAL_FONTS = [];
// Fonts from a folder (catches fonts Chrome doesn't list, e.g. ones installed only for your Windows user): kept in this browser
const fdb = () => new Promise((r, j) => { const q = indexedDB.open("te-fonts", 1); q.onupgradeneeded = () => q.result.createObjectStore("f"); q.onsuccess = () => r(q.result); q.onerror = j; });
async function addFontFile(file, save) {
  const name = file.name.replace(/\.[^.]+$/, "").replace(/[-_](regular|normal|book)$/i, "").replace(/[-_]/g, " ");
  try { const buf = await file.arrayBuffer(); const face = new FontFace(name, buf); await face.load(); document.fonts.add(face);
    USER_FONTS.add(name); if (!FONTS.includes(name)) FONTS.push(name);
    if (!CAT[name]) CAT[name] = (await classify({ blob: async () => new Blob([buf]) })) || guessByName(name);
    if (save) { const db = await fdb(); db.transaction("f", "readwrite").objectStore("f").put(new Blob([buf]), file.name); }
    return name; } catch (e) { return null; } }
$("fontdir").addEventListener("change", async e => {
  const files = [...e.target.files].filter(f => /\.(ttf|otf|woff2?|ttc)$/i.test(f.name)); let n = 0;
  msg(`Loading ${files.length} font files…`); for (const f of files) if (await addFontFile(f, true)) n++;
  fontCat = "All"; renderGlobals(); msg(`Added ${n} fonts. They stay in this browser for next time.`); });
(async () => { try { const db = await fdb(); const st = db.transaction("f").objectStore("f"); const keys = await new Promise(r => { const q = st.getAllKeys(); q.onsuccess = () => r(q.result); });
  for (const k of keys) { const blob = await new Promise(r => { const q = db.transaction("f").objectStore("f").get(k); q.onsuccess = () => r(q.result); });
    await addFontFile(new File([blob], k), false); } if (keys.length) renderGlobals(); } catch (e) {} })();
$("gfontadd").onclick = async () => {
  const name = $("gfont").value.trim(); if (!name) return;
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=" + encodeURIComponent(name).replace(/%20/g, "+") + ":wght@100..900&display=block";
  l.onerror = () => { l.href = "https://fonts.googleapis.com/css2?family=" + encodeURIComponent(name).replace(/%20/g, "+") + "&display=block"; };
  document.head.appendChild(l);
  try { await new Promise(r => setTimeout(r, 600)); await document.fonts.load(`400 40px "${name}"`); } catch (e) {}
  if (!document.fonts.check(`400 40px "${name}"`)) { msg(`Couldn't find "${name}" on Google Fonts (check the spelling).`); return; }
  if (!FONTS.includes(name)) FONTS.unshift(name); (S.gfonts = S.gfonts || []).includes(name) || S.gfonts.push(name);
  S.font = name; renderGlobals(); dirtyLayout = true; writeHash(); msg(`Added Google Font "${name}".`);
};
function loadGFonts(list) { (list || []).forEach(n => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=" + encodeURIComponent(n).replace(/%20/g, "+") + "&display=block"; document.head.appendChild(l); if (!FONTS.includes(n)) FONTS.unshift(n); }); }

// ---------- image instead of text ----------
function setImage(img, name) { E.image = img; S.imageName = name || null; $("imgoff").style.display = img ? "" : "none"; $("imgnote").style.display = img ? "" : "none"; dirtyLayout = true; writeHash(); }
$("imgfile").addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; const im = new Image(); im.onload = () => { setImage(im, f.name); msg(`Effects now run on "${f.name}". Tell Claude the file name to use it headless.`); }; im.src = URL.createObjectURL(f); });
$("imgoff").onclick = () => setImage(null);
// one-click logo: images/symbioze-logo.png (white on transparent), usable with every effect like any image
$("logoBtn").onclick = () => { const im = new Image(); im.onload = () => { setImage(im, "symbioze-logo.png"); msg("Effects now run on the SYMBIOZE logo."); }; im.src = "images/symbioze-logo.png"; };

// ---------- playback ----------
// REPLAY + DRAFT (Rowan: "once it's rendered a few loops it should keep playing the same; only re-render when settings change;
// low quality while changing"). After a setting changes, the preview renders at half size (draft) until nothing has changed for
// 0.5 s. Then it renders one full-quality loop, keeping each frame as an ImageBitmap, and from the second loop on just shows the
// kept frames (no effect work at all). Any change throws the kept frames away. Frames are kept at up to 30 fps within a memory budget.
const LC = { key: "", frames: [], n: 0, lastChange: 0, draft: false, budget: 360e6 }, cvc = $("cvc"), cx2 = cvc.getContext("2d");
function showCached(on) { cvc.style.display = on ? "" : "none"; $("cv").style.visibility = on ? "hidden" : ""; }
function clearLC() { LC.frames.forEach(b => b && b.close && b.close()); LC.frames = []; }
function drawFrame(now) {
  const key = [S.effect, VER, S.speed, S.preview, CP ? 1 : 0, E.imageMode ? 1 : 0, S.text].join("|");
  if (key !== LC.key) { LC.key = key; LC.lastChange = now; clearLC(); }
  const settling = now - LC.lastChange < 500, D = fxDur();
  // draft: half size while things are changing
  const want = settling ? Math.max(240, Math.round(S.preview / 2)) : S.preview;
  if (want !== LC.res) { LC.res = want; apply(want); }
  if (settling || CP || !playing || D > 30) { showCached(false); renderAt(tNow); return; }
  const fps = Math.max(8, Math.min(30, LC.budget / (E.w * E.h * 4) / D)), n = Math.max(1, Math.round(D * fps));
  if (LC.n !== n) { clearLC(); LC.n = n; }
  const i = Math.floor((((tNow % D) + D) % D) / D * n) % n, bm = LC.frames[i];
  if (bm) { if (cvc.width !== bm.width || cvc.height !== bm.height) { cvc.width = bm.width; cvc.height = bm.height; } cx2.drawImage(bm, 0, 0); showCached(true); return; }
  showCached(false); renderAt(i / n * D + 1e-4);            // render exactly the kept frame's moment
  if (!LC.pending) { LC.pending = true; const k = LC.key; createImageBitmap(E.cv).then(b => { LC.pending = false; if (k === LC.key && LC.n === n) LC.frames[i] = b; else b.close(); }).catch(() => LC.pending = false); }
}
let playing = true, t0 = performance.now(), tNow = 0, busy = false;
function loop(now) {
  if (!busy) {
    if (dirtyLayout) { VER++; try { apply(LC.res || S.preview); } catch (e) { msg(e.message); } dirtyLayout = false; }   // layout changed (text, font loaded, image): kept frames are stale
    if (playing) tNow = (now - t0) / 1000;
    // paused and nothing changed since the last frame: don't redraw (it used to re-render every screen refresh while paused)
    const stamp = playing ? -1 : tNow + "|" + VER + "|" + E.layoutId;
    if (stamp === -1 || stamp !== loop.last) { try { drawFrame(now); } catch (e) { console.error(e); msg(e.message); playing = false; } }
    loop.last = stamp;
    const D = fxDur(); $("scrub").value = Math.round(((tNow % D) / D) * 1000); $("tc").textContent = (tNow % D).toFixed(2) + " / " + D.toFixed(2) + "s"; playhead();
  }
  requestAnimationFrame(loop);
}
$("play").onclick = () => { playing = !playing; $("play").textContent = playing ? "Pause" : "Play"; if (playing) t0 = performance.now() - tNow * 1000; };
$("scrub").oninput = e => { playing = false; $("play").textContent = "Play"; tNow = e.target.value / 1000 * fxDur(); };
document.addEventListener("keydown", e => { if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return; if (e.code === "Space") { e.preventDefault(); $("play").click(); } });

// ---------- share ----------
const msg = t => $("msg").textContent = t;
$("copylink").onclick = async () => { writeHash(); clearTimeout(hashTimer); history.replaceState(null, "", "#s=" + enc(shareState()));
  try { await navigator.clipboard.writeText(location.href); msg("Link copied. Paste it to Claude and it renders exactly this."); } catch (e) { msg("Copy failed: the link is in the address bar."); } };
$("copyjson").onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(shareState())); msg("Settings copied as JSON."); } catch (e) { msg("Copy failed."); } };
$("rand").onclick = () => { const fx = FX.byId[S.effect], cur = {}; for (const [k, s] of Object.entries(fx.params || {})) if (Array.isArray(s) && typeof s[0] === "number") cur[k] = +(s[0] + Math.random() * (s[1] - s[0])).toFixed(3); S.params[S.effect] = { ...P(), ...cur }; renderParams(); writeHash(); };
$("reset").onclick = () => { delete S.params[S.effect]; selectFx(S.effect); renderTimeline(); };

// ---------- export ----------
function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const fileBase = () => (S.text.trim().split(/\s+/).slice(0, 3).join("-") || "text").toLowerCase().replace(/[^a-z0-9-]/g, "") + "_" + S.effect;
async function exportFrames(onFrame, resOverride) {
  busy = true; const res = resOverride || +$("exres").value, fps = +$("exfps").value, n = Math.max(1, Math.round(fxDur() * fps * +$("exloops").value));
  apply(res);
  const st0 = performance.now();
  for (let i = 0; i < n; i++) { renderAt(i / fps); await onFrame(i, n, fps); if (i % 3 === 0) { const pc = Math.round((i + 1) / n * 100), el = (performance.now() - st0) / 1000, eta = Math.max(0, el / (i + 1) * (n - i - 1));
      msg(`Saving: ${pc}%`); $("busy").innerHTML = `<div class="pbar"><i style="width:${pc}%"></i></div>Saving ${pc}% · frame ${i + 1} of ${n} · ${eta < 1 ? "almost done" : "about " + Math.ceil(eta) + " s left"}`; await new Promise(r => setTimeout(r)); } }
  busy = false; dirtyLayout = true; $("busy").innerHTML = ""; return { n, fps };
}
$("expng").onclick = () => { busy = true; apply(+$("exres").value); renderAt(tNow); $("cv").toBlob(b => { download(b, fileBase() + ".png"); busy = false; dirtyLayout = true; }, "image/png"); };
$("exmp4").onclick = async () => {
  if (!window.VideoEncoder) { msg("This browser can't encode MP4 (use Chrome or Edge), or export a PNG sequence."); return; }
  // phones: memory is tight, so cap the size and bitrate and keep the encoder queue short (a 1080p float pipeline + a big
  // encoder queue was crashing mobile browsers)
  const phone = matchMedia("(max-width: 760px)").matches || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  const res = phone ? Math.min(720, +$("exres").value) : +$("exres").value; if (phone && res < +$("exres").value) msg("Phone: saving at 720 px to stay within memory.");
  const [w, h] = size(res), fps = +$("exfps").value, br = phone ? 8e6 : 24e6;
  const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: w, height: h }, fastStart: "in-memory" });
  let codec = null; for (const c of ["avc1.640034", "avc1.640033", "avc1.4d0034", "avc1.42003e"]) { const s = await VideoEncoder.isConfigSupported({ codec: c, width: w, height: h, bitrate: br, framerate: fps }); if (s.supported) { codec = c; break; } }
  if (!codec) { msg("No H.264 encoder for this size here: try PNG sequence."); return; }
  const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: e => msg(e.message) });
  enc.configure({ codec, width: w, height: h, bitrate: br, framerate: fps, bitrateMode: "variable" });
  await exportFrames(async (i, n, fps) => { const fr = new VideoFrame($("cv"), { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(fr, { keyFrame: i % (fps * 2) === 0 }); fr.close(); while (enc.encodeQueueSize > (phone ? 1 : 4)) await new Promise(r => setTimeout(r, 8)); }, phone ? res : null);
  await enc.flush(); muxer.finalize(); download(new Blob([muxer.target.buffer], { type: "video/mp4" }), fileBase() + ".mp4"); msg("MP4 saved.");
};
$("exseq").onclick = async () => {
  const zip = new JSZip();
  await exportFrames(async i => { const b = await new Promise(r => $("cv").toBlob(r, "image/png")); zip.file(`${fileBase()}_${String(i).padStart(4, "0")}.png`, b); });
  msg("Zipping…"); download(await zip.generateAsync({ type: "blob" }), fileBase() + "_png.zip"); msg("PNG sequence saved (keeps transparency).");
};

// ---------- headless hook (tools/render.py drives this) ----------
window.headless = {
  loadImage(dataUrl) { return new Promise(r => { const im = new Image(); im.onload = () => { E.image = im; r(true); }; im.src = dataUrl; }); },
  load(state) { loadGFonts(state.gfonts); const lk = (FX.byId[state.effect] || {}).look || {}; FIN = { ...FINISH_DEF, ...(state.fin || {}) }; const st2 = { ...state }; delete st2.fin; S = { ...DEF, ...lk, ...st2, params: { ...state.params } }; if (!FX.byId[S.effect]) throw new Error("unknown effect " + S.effect); busy = true; return new Promise(r => setTimeout(r, (state.gfonts || []).length ? 1500 : 0)).then(() => document.fonts.load(`${S.weight} 80px "${S.font}"`)).then(() => { apply(S.exportRes); return { w: E.w, h: E.h, duration: fxDur() }; }); },
  frame(t) { renderAt(t); return true; },
  capPlay(o) { CP = o && o.words && o.words.length ? { ...o, total: o.words[o.words.length - 1][2], spans: o.cap ? capSpans(o.words, o.cap) : null } : null; if (!CP) dirtyLayout = true; },
  plain() { E.finish = FIN; E.frame(JUST(1), {}, 0, 0); return true; },   // what "clean" looks like
  duration: () => fxDur(),
  // Reel Studio captions: swap the words without reloading the effect (fast), and read the current design back
  setText(t) { if (S.text === t) return; S.text = t; apply(S.exportRes); },
  state() { const o = shareState(); delete o.text; return JSON.parse(JSON.stringify(o)); },
  // Reel Studio "filter on you": run a finish preset on any picture (canvas or video frame), no effect.
  // fin = finish settings (or {preset, amount}); straight = opaque output with plain colours (for encoding).
  presets() { return Object.keys(FINISH_PRESETS); },
  finFor(preset, amount = 1) {
    const base = { ...FINISH_DEF, ...(FINISH_PRESETS[preset] || {}), on: preset !== "Off" && amount > 0, textOnly: 0 };
    for (const k of ["focus", "cnoise", "scatter", "stipple", "tv", "grain", "halation", "bloom", "warmth", "fade", "tape", "round", "dither", "soft", "vignette", "weave", "flicker", "boil"]) if (typeof base[k] === "number") base[k] *= amount;
    return base;
  },
  filterFrame(src, fin, t, w, h, straight) {
    busy = true; E.setSize(w, h); E.transparent = !straight; E.scale = Math.min(w, h) / 1080; E.finish = fin; E.time = t; E.freeAll();
    const gl = E.gl, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); E.params(gl.TEXTURE_2D, true);
    let res = E.run(`void main(){ vec4 c=texture(uA,vUv); o=vec4(c.rgb*c.a,c.a); }`, { uA: tex });
    if (fin && fin.on) res = F.finish(E, res, fin, t);
    E.run(straight ? `void main(){ vec4 c=texture(uA,vUv); o=vec4(c.a>.004?c.rgb/c.a:vec3(0),1.); }` : `void main(){ o=texture(uA,vUv); }`, { uA: res }, null);
    gl.deleteTexture(tex); return true;
  },
  effects() { return FX.list.map(f => ({ id: f.id, name: f.name, from: f.from, desc: f.desc, duration: f.duration, params: f.params, look: f.look })); },
};

// ---------- boot ----------
(async () => {
  const fromHash = loadFromHash(); loadGFonts(S.gfonts);
  if (!S.effect || !FX.byId[S.effect]) S.effect = FX.list[0].id;
  $("txt").value = S.text;
  await Promise.all(FONTS.map(f => document.fonts.load(`400 60px "${f}"`).catch(() => {})));
  // view-only mode for option pages: index.html#view=1&fx=<id>&t=<text>[&a=9:16] shows just the playing effect, full frame
  const vq = new URLSearchParams(location.hash.slice(1));
  if (vq.get("view") === "1") {
    document.body.classList.add("viewonly"); const fx = vq.get("fx");
    if (fx && FX.byId[fx]) { S.effect = fx; selectFx(fx, false); }
    if (vq.get("t")) { S.text = vq.get("t"); S.ownText = true; $("txt").value = S.text; }
    S.aspect = vq.get("a") || "9:16"; S.userAspect = true; S.preview = 540; dirtyLayout = true;
    if (vq.get("smooth") === "1") { S.params[S.effect] = { ...(S.params[S.effect] || {}), stepFps: 0 }; }   // smooth motion (no choppy frame holds)
    const fp = vq.get("fin"); if (fp && FINISH_PRESETS[fp]) FIN = { ...FINISH_DEF, ...FINISH_PRESETS[fp], on: FINISH_PRESETS[fp].on !== false, preset: fp };
  } else selectFx(S.effect, fromHash);
  // handoff from Sigilware's shirt studio: the design arrives as the image every effect runs on
  if (new URLSearchParams(location.search).get("handoff") === "1") {
    try { const d = localStorage.getItem("symbioze.handoff.image"); if (d) { const im = new Image(); im.onload = () => { setImage(im, "sigilware-design.png"); msg("Effects now run on your Sigilware design."); }; im.src = d; } } catch (e) {}
  }
  renderFinish();
  requestAnimationFrame(loop);
})();

// ---------- phase timeline strip ----------
const PH_COL = ["#3b3b44", "#b8321f", "#7a3fd1", "#1f7a6b", "#a5781a", "#2e5fb8", "#8a2f63", "#4b6b1f"];
let tlSel = null;
function curveSVG(name) { const f = EASES[name]; let d = ""; for (let i = 0; i <= 24; i++) { const x = i / 24, y = Math.max(-.2, Math.min(1.25, f(x))); d += (i ? "L" : "M") + (2 + x * 24).toFixed(1) + " " + (16 - y * 13).toFixed(1); }
  return `<svg viewBox="0 0 28 18"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`; }
function renderTimeline() {
  const fx = FX.byId[S.effect], wrap = $("tlwrap");
  if (!fx.phases) { wrap.style.display = "none"; return; } wrap.style.display = "";
  const tl = TL(fx, P()); const box = $("tl");
  box.innerHTML = tl.ph.map((p, i) => `<div class="seg${tlSel === p.id ? " sel" : ""}" data-id="${p.id}" style="width:${p.dur / tl.D * 100}%;background:${PH_COL[i % PH_COL.length]}"><b>${p.label}</b><span>${p.dur.toFixed(2)}s · ${p.ease}</span>${i < tl.ph.length - 1 || true ? '<div class="grip" data-id="' + p.id + '"></div>' : ""}</div>`).join("") + '<div id="ph"></div>';
  $("tlTotal").textContent = (fx.perLine ? `${tl.D.toFixed(2)}s per line × ${E.wordCount || 1} lines` : `loop ${tl.D.toFixed(2)}s`);
  box.querySelectorAll(".seg").forEach(el => el.onclick = e => { if (e.target.classList.contains("grip")) return; tlSel = tlSel === el.dataset.id ? null : el.dataset.id; renderTimeline(); });
  box.querySelectorAll(".grip").forEach(g => g.onpointerdown = e => {
    e.preventDefault(); e.stopPropagation(); const id = g.dataset.id, start = e.clientX, d0 = tl.by[id].dur, pxPerSec = box.clientWidth / tl.D;
    g.setPointerCapture(e.pointerId);
    g.onpointermove = ev => { const v = Math.max(0.02, d0 + (ev.clientX - start) / pxPerSec); setPh("t:" + id, +v.toFixed(3)); };
    g.onpointerup = () => { g.onpointermove = null; renderTimeline(); };
  });
  const ed = $("tlEdit");
  if (!tlSel || !tl.by[tlSel]) { ed.innerHTML = `<span>Tip: the loop flows best when it starts and ends on the same calm part.</span>`; return; }
  const p = tl.by[tlSel];
  ed.innerHTML = `<b style="color:#fff">${p.label}:</b> speed curve ` + Object.keys(EASES).map(n => `<button data-e="${n}" class="${n === p.ease ? "on" : ""}" title="${n}">${curveSVG(n)}${n}</button>`).join("") +
    ` <label style="margin-left:6px">length <input type="number" id="phLen" step="0.05" min="0.02" value="${p.dur.toFixed(2)}" style="width:64px;background:#0b0b0d;border:1px solid var(--line);border-radius:6px;padding:3px 5px"> s</label>`;
  ed.querySelectorAll("button").forEach(b => b.onclick = () => { setPh("e:" + p.id, b.dataset.e); renderTimeline(); });
  $("phLen").onchange = e => { setPh("t:" + p.id, Math.max(0.02, +e.target.value)); renderTimeline(); };
}
function setPh(k, v) { (S.params[S.effect] = S.params[S.effect] || {})[k] = v; writeHash(); const tl = TL(FX.byId[S.effect], P());
  // live-resize without rebuilding the DOM
  const box = $("tl"); tl.ph.forEach(p => { const el = box.querySelector(`.seg[data-id="${p.id}"]`); if (el) { el.style.width = p.dur / tl.D * 100 + "%"; el.querySelector("span").textContent = `${p.dur.toFixed(2)}s · ${p.ease}`; } });
  $("tlTotal").textContent = `loop ${tl.D.toFixed(2)}s`; }
function playhead() { const fx = FX.byId[S.effect]; if (!fx.phases) return; const ph = $("ph"); if (!ph) return;
  const D = fxDur(), N = fx.perLine ? Math.max(1, E.wordCount || 1) : 1, x = ((tNow % D) / D * N) % 1; ph.style.left = (x * 100) + "%"; }

// ---------- resets (Ctrl+Z undoes any of them) ----------
const TYPO = ["size", "tracking", "leading", "margin", "weight", "italic", "upper", "offsetY", "wrap", "font"];
$("resetType").onclick = () => { const lk = FX.byId[S.effect].look || {}; for (const k of TYPO) if (k !== "font") S[k] = k in lk ? lk[k] : DEF[k]; dirtyLayout = true; renderGlobals(); writeHash(); msg("Size & spacing reset"); };
$("resetLook").onclick = () => { const lk = FX.byId[S.effect].look || {}; for (const k of ["ink", "bg", "transparent", "seed"]) S[k] = k in lk ? lk[k] : DEF[k]; dirtyLayout = true; renderGlobals(); writeHash(); msg("Colours reset"); };
$("resetFin").onclick = () => { const k = FINISH_PRESETS[FIN.preset] ? FIN.preset : "Soft colour grain"; FIN = { ...FINISH_DEF, ...FINISH_PRESETS[k], on: true, preset: k }; saveFin(); renderFinish(); writeHash(); msg("Finish back to " + k); };
$("resetAll").onclick = () => { delete S.params[S.effect]; const keep = { text: S.text, ownText: S.ownText }; S = { ...DEF, ...keep, effect: S.effect }; FIN = { ...FINISH_DEF }; saveFin(); selectFx(S.effect); renderFinish(); renderTimeline(); msg("Everything back to defaults (Ctrl+Z to undo)"); };
