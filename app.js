// UI, state, playback and export. All settings live in one JSON "state" so a look can be shared as a link
// or pasted to Claude, and the headless renderer (tools/render.py) reproduces it exactly.
"use strict";
const $ = id => document.getElementById(id);
const FONTS = ["Anton", "Antonio", "Archivo Black", "Inter", "Space Grotesk", "Space Mono", "Instrument Serif", "Unbounded", "Syne", "DM Serif Display", "Bebas Neue", "Oswald", "Barlow Condensed", "Source Sans 3", "Rubik Mono One", "Major Mono Display", "Pinyon Script", "UnifrakturMaguntia", "Grenze Gotisch", "Jacquard 24", "IBM Plex Mono"];
const ASPECTS = { "9:16": [9, 16], "1:1": [1, 1], "4:5": [4, 5], "16:9": [16, 9] };
const DEF = { effect: "", text: "ETERNAL\nHUNGER", font: "Anton", weight: 400, italic: false, size: 0.16, leading: 0.95, tracking: 0, upper: true, margin: 0.88, offsetY: 0,
  ink: "#ffffff", bg: "#000000", transparent: false, aspect: "9:16", preview: 720, exportRes: 1080, fps: 30, speed: 1, loops: 1, seed: 7, params: {} };
let S = JSON.parse(JSON.stringify(DEF));
const mix3 = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const hex3 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const defaults = fx => Object.fromEntries(Object.entries(fx.params || {}).map(([k, v]) => [k, Array.isArray(v) ? (typeof v[0] === "number" ? v[2] : v[0]) : v]));
const P = () => ({ ...defaults(FX.byId[S.effect]), ...(S.params[S.effect] || {}) });

// ---------- share: state <-> link ----------
const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, "");
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s))));
function shareState() { const fx = FX.byId[S.effect]; return { ...S, params: { [S.effect]: P() }, look: fx.look || undefined }; }
function loadFromHash() { const m = location.hash.match(/#s=([^&]+)/); if (!m) return false; try { const o = dec(m[1]); S = { ...DEF, ...o, params: { ...o.params } }; return true; } catch (e) { return false; } }
let hashTimer; function writeHash() { clearTimeout(hashTimer); hashTimer = setTimeout(() => history.replaceState(null, "", "#s=" + enc(shareState())), 300); }

// ---------- engine ----------
const E = new Engine($("cv"));
window.E = E; window.FX = FX;
let dirtyLayout = true;
function size(short) { const [a, b] = ASPECTS[S.aspect]; return a < b ? [short, Math.round(short * b / a)] : [Math.round(short * a / b), short]; }
function apply(short) {
  const [w, h] = size(short); E.setSize(w, h);
  E.ink = hex3(S.ink); E.inkHex = S.ink; E.atlasScale = (FX.byId[S.effect] || {}).atlasScale || 1; E.bg = hex3(S.bg); E.transparent = S.transparent; E.seed = S.seed; E.scale = Math.min(w, h) / 1080;
  E.layout({ text: S.text || " ", font: S.font, weight: S.weight, italic: S.italic, size: S.size, leading: S.leading, tracking: S.tracking, upper: S.upper, margin: S.margin, offsetY: S.offsetY });
  E.clearPrev();
}
const fxDur = () => { const fx = FX.byId[S.effect]; const D = fx.phases ? TL(fx, P()).D * (fx.perLine ? Math.max(1, E.wordCount || 1) : 1) : (fx.duration || 3); return D / S.speed; };
function renderAt(t) { const fx = FX.byId[S.effect], D = fxDur(), p = ((t % D) + D) % D / D; E.frame(fx, P(), t * S.speed, p); }

// ---------- UI ----------
const NICE = { size: "text size", leading: "line spacing", tracking: "letter spacing", margin: "max width", offsetY: "move up/down", upper: "UPPERCASE",
  ink: "text colour", bg: "background", transparent: "transparent background", aspect: "frame shape", speed: "speed", seed: "variation", weight: "weight", italic: "italic", stepFps: "choppiness (fps)" };
const nice = k => NICE[k] || k.replace(/([A-Z])/g, " $1").toLowerCase();
function ctl(id, spec, val, label) {
  const key = id.replace(/^(p|g)_/, ""), lab = `<label for="${id}">${label || nice(key)}</label>`;
  const tip = Array.isArray(spec) && typeof spec[4] === "string" ? `<span class="tip">${spec[4]}</span>` : "";
  if (typeof spec === "string" && spec[0] === "#") return `<div class="row">${lab}<input type="color" id="${id}" value="${val}"><output></output></div>`;
  if (spec === "bool") return `<div class="row">${lab}<input type="checkbox" id="${id}"${val ? " checked" : ""}><output></output></div>`;
  if (typeof spec[0] === "string") return `<div class="row">${lab}<select id="${id}">${spec.map(o => `<option${o == val ? " selected" : ""}>${o}</option>`).join("")}</select><output></output>${tip}</div>`;
  return `<div class="row">${lab}<input type="range" id="${id}" min="${spec[0]}" max="${spec[1]}" step="${spec[3] || (spec[1] - spec[0]) / 200}" value="${val}"><output>${fmt(val)}</output>${tip}</div>`;
}
const fmt = v => typeof v === "number" ? (Number.isInteger(v) ? v : (+v).toFixed(Math.abs(v) < 1 ? 3 : 2)) : "";
function bindInputs(root, get, set) {
  root.querySelectorAll("input,select").forEach(e => {
    const fn = () => { const v = e.type === "range" ? +e.value : e.type === "checkbox" ? e.checked : e.value; set(e.id.slice(2), v);
      const o = e.parentNode.querySelector("output"); if (o && e.type === "range") o.textContent = fmt(+e.value); writeHash(); };
    e.addEventListener("input", fn); e.addEventListener("change", fn);
  });
}
function renderList() {
  $("fxlist").innerHTML = FX.list.map(f => `<button data-id="${f.id}" class="${f.id === S.effect ? "on" : ""}" title="${(f.desc || "").replace(/"/g, "&quot;")}"><video muted loop playsinline preload="none" data-src="thumbs/${f.id}.mp4"></video><div><b>${f.name}</b><span>${f.from || ""}</span></div></button>`).join("");
  $("fxlist").querySelectorAll("button").forEach(b => b.onclick = () => selectFx(b.dataset.id));
  // previews play only while they're on screen
  const io = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); }), { root: $("fxlist"), rootMargin: "200px" });
  $("fxlist").querySelectorAll("video").forEach(v => { v.onerror = () => v.classList.add("none"); io.observe(v); });
}
function selectFx(id, keepLook) {
  S.effect = id; const fx = FX.byId[id];
  if (!keepLook && fx.look) { const { text, ...rest } = fx.look; Object.assign(S, rest); if (!S.ownText && text) S.text = text; $("txt").value = S.text; } // the GIF's colours/font; your text stays once you've typed
  renderList(); renderParams(); renderGlobals(); dirtyLayout = true; t0 = performance.now(); E.clearPrev?.(); writeHash();
  $("fxname").textContent = fx.name; $("fxdesc").textContent = fx.desc || ""; tlSel = null; renderTimeline();
}
function renderParams() {
  const fx = FX.byId[S.effect], cur = P();
  $("params").innerHTML = Object.entries(fx.params || {}).map(([k, s]) => ctl("p_" + k, s, cur[k])).join("") || `<p class="note">No extra controls.</p>`;
  bindInputs($("params"), k => P()[k], (k, v) => { (S.params[S.effect] = S.params[S.effect] || {})[k] = v; });
}
const TYPE = { weight: [100, 900, 400, 100], size: [0.03, 0.45, 0.16, 0.005], tracking: [-0.1, 0.4, 0, 0.005], leading: [0.6, 1.6, 0.95, 0.01], margin: [0.3, 1, 0.88, 0.01], offsetY: [-0.4, 0.4, 0, 0.005], upper: "bool", italic: "bool" };
const LOOK = { ink: "#", bg: "#", transparent: "bool", aspect: Object.keys(ASPECTS), speed: [0.1, 3, 1, 0.05], seed: [1, 999, 7, 1] };
function renderGlobals() {
  const q = ($("fontq").value || "").toLowerCase();
  $("fonts").innerHTML = FONTS.filter(f => !q || f.toLowerCase().includes(q)).slice(0, 400).map(f => `<button data-f="${f}" class="${f === S.font ? "on" : ""}" style="font-family:'${f}'">${f}</button>`).join("");
  $("fonts").querySelectorAll("button").forEach(b => b.onclick = () => { S.font = b.dataset.f; renderGlobals(); dirtyLayout = true; writeHash(); msg("Font: " + S.font); });
  $("typeCtl").innerHTML = Object.entries(TYPE).map(([k, s]) => ctl("g_" + k, s, S[k])).join("");
  $("lookCtl").innerHTML = Object.entries(LOOK).map(([k, s]) => ctl("g_" + k, s, S[k])).join("");
  const set = (k, v) => { S[k] = k === "weight" ? +v : v; if (!["speed", "seed"].includes(k)) dirtyLayout = true; else E.seed = S.seed; };
  bindInputs($("typeCtl"), k => S[k], set); bindInputs($("lookCtl"), k => S[k], set);
}
document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tabs button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".pane").forEach(p => p.classList.toggle("on", p.id === b.dataset.tab)); });
$("gifText").onclick = () => { const lk = FX.byId[S.effect].look || {}; if (lk.text) { S.text = lk.text; S.ownText = false; $("txt").value = S.text; dirtyLayout = true; writeHash(); } };
$("txt").addEventListener("input", () => { S.text = $("txt").value; S.ownText = true; dirtyLayout = true; writeHash(); });
$("fontfile").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return; const name = f.name.replace(/\.[^.]+$/, "");
  const face = new FontFace(name, await f.arrayBuffer()); await face.load(); document.fonts.add(face);
  if (!FONTS.includes(name)) FONTS.unshift(name); S.font = name; renderGlobals(); dirtyLayout = true; msg(`Using your font "${name}" (only in this browser; tell Claude the file name to use it headless).`);
});

// ---------- more fonts: your computer's (Chrome's Local Font Access) and any Google Font ----------
$("fontq").addEventListener("input", () => renderGlobals());
$("localfonts").onclick = async () => {
  if (!window.queryLocalFonts) { msg("This browser can't list your fonts (use Chrome or Edge on a computer), or use 'Use my own font file'."); return; }
  try { const list = await window.queryLocalFonts(); const fams = [...new Set(list.map(f => f.family))].sort();
    const before = FONTS.length; fams.forEach(f => { if (!FONTS.includes(f)) FONTS.push(f); }); LOCAL_FONTS = fams;
    renderGlobals(); msg(`Added ${FONTS.length - before} fonts from this computer. Type in the search box to find one.`);
  } catch (e) { msg("Chrome didn't allow it: click the button again and choose Allow."); }
};
let LOCAL_FONTS = [];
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

// ---------- playback ----------
let playing = true, t0 = performance.now(), tNow = 0, busy = false;
function loop(now) {
  if (!busy) {
    if (dirtyLayout) { try { apply(S.preview); } catch (e) { msg(e.message); } dirtyLayout = false; }
    if (playing) tNow = (now - t0) / 1000;
    try { renderAt(tNow); } catch (e) { console.error(e); msg(e.message); playing = false; }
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
async function exportFrames(onFrame) {
  busy = true; const res = +$("exres").value, fps = +$("exfps").value, n = Math.max(1, Math.round(fxDur() * fps * +$("exloops").value));
  apply(res);
  for (let i = 0; i < n; i++) { renderAt(i / fps); await onFrame(i, n, fps); if (i % 5 === 0) { msg(`Rendering frame ${i + 1} of ${n}…`); $("busy").textContent = `Saving: frame ${i + 1} of ${n}`; await new Promise(r => setTimeout(r)); } }
  busy = false; dirtyLayout = true; $("busy").textContent = ""; return { n, fps };
}
$("expng").onclick = () => { busy = true; apply(+$("exres").value); renderAt(tNow); $("cv").toBlob(b => { download(b, fileBase() + ".png"); busy = false; dirtyLayout = true; }, "image/png"); };
$("exmp4").onclick = async () => {
  if (!window.VideoEncoder) { msg("This browser can't encode MP4 (use Chrome or Edge), or export a PNG sequence."); return; }
  const [w, h] = size(+$("exres").value), fps = +$("exfps").value;
  const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: w, height: h }, fastStart: "in-memory" });
  let codec = null; for (const c of ["avc1.640034", "avc1.640033", "avc1.4d0034", "avc1.42003e"]) { const s = await VideoEncoder.isConfigSupported({ codec: c, width: w, height: h, bitrate: 24e6, framerate: fps }); if (s.supported) { codec = c; break; } }
  if (!codec) { msg("No H.264 encoder for this size here: try PNG sequence."); return; }
  const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: e => msg(e.message) });
  enc.configure({ codec, width: w, height: h, bitrate: 24e6, framerate: fps, bitrateMode: "variable" });
  await exportFrames(async (i, n, fps) => { const fr = new VideoFrame($("cv"), { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(fr, { keyFrame: i % (fps * 2) === 0 }); fr.close(); if (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 10)); });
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
  load(state) { loadGFonts(state.gfonts); const lk = (FX.byId[state.effect] || {}).look || {}; S = { ...DEF, ...lk, ...state, params: { ...state.params } }; if (!FX.byId[S.effect]) throw new Error("unknown effect " + S.effect); busy = true; return new Promise(r => setTimeout(r, (state.gfonts || []).length ? 1500 : 0)).then(() => document.fonts.load(`${S.weight} 80px "${S.font}"`)).then(() => { apply(S.exportRes); return { w: E.w, h: E.h, duration: fxDur() }; }); },
  frame(t) { renderAt(t); return true; },
  effects() { return FX.list.map(f => ({ id: f.id, name: f.name, from: f.from, desc: f.desc, duration: f.duration, params: f.params, look: f.look })); },
};

// ---------- boot ----------
(async () => {
  const fromHash = loadFromHash(); loadGFonts(S.gfonts);
  if (!S.effect || !FX.byId[S.effect]) S.effect = FX.list[0].id;
  $("txt").value = S.text;
  await Promise.all(FONTS.map(f => document.fonts.load(`400 60px "${f}"`).catch(() => {})));
  selectFx(S.effect, fromHash);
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
