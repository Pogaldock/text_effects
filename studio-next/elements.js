"use strict";
// ELEMENTS: pictures, GIFs, clips and effect layers you put anywhere on the picture, move, resize, crop, turn and animate.
// Shares studio.js globals (classic scripts, same page). The final render draws the same thing: clip-fetch pipeline/compositor/elements.py.
//
// ED.over = [{ id, s, e, row, src, x, y, w, rot, op, ... }]
//   s, e  take seconds (like every block)          row   0 = lowest; higher rows draw on top
//   src   a file name, or "@fx" = an effect layer over the whole picture
//   x, y  centre, 0..1 of the frame                w     width of what you see, 1 = frame width
//   rot   degrees        op  0..1                  crop  [left, top, right, bottom] cut off, 0..1 of the source
//   flip  mirrored       under  true = behind you  blend normal | screen | multiply | overlay | add
//   in    seconds into the clip    rate / ramp     speed (motion.js)      k   keyframes (motion.js)      step  hand-made steps a second
//   fx    [{ id, v: { slider: value } }]  effects.glsl; slider n of effect i can be keyed as k["fx<i>.<slider>"]
// Backgrounds can also carry: fx, rate/ramp, tr = { id, d, v } (transition into this picture, centred on the cut)

const OVER = () => (ED.over = ED.over || []);
const newId = () => Math.random().toString(36).slice(2, 7);
const elLen = it => Math.max(.01, CLK(it.s, it.e));
const elT = it => CLK(it.s, T);
const isFxLayer = it => it.src === "@fx";
const PROPS = { x: .5, y: .5, w: .6, rot: 0, op: 1 };
const ov = document.createElement("canvas"); const ovx = ov.getContext("2d");
const TA = mk(), TB = mk();   // the two pictures of a transition

// ---------------------------------------------------------------- drawing
function fxSteps(it, t, len) {
  if ((it.fx || []).some(f => /^(cam|fin):/.test(f.id))) lookHost();
  return (it.fx || []).filter(f => !f.off && FX.by[f.id]).map((f, i0) => { const i = it.fx.indexOf(f), F = FX.by[f.id], v = {};
    for (const q of F.params) v[q.key] = keyAt(it.k && it.k[`fx${i}.${q.key}`], t, f.v?.[q.key] ?? q.def);
    if (F.id === "beatpulse" && ED.bpm && f.v?.bpm == null) v.bpm = ED.bpm; return { f: F, v, t, L: len }; });
}
function elFrame(it) {   // the element's picture now, and its shape after the crop
  const len = elLen(it), u = elT(it), f = imgFrame(it.src, (it.in || 0) + (isVid(it.src) ? rampT(it, u, len) : u * (it.rate || 1)), it.id, isVid(it.src) ? rampSpeed(it, u, len) : 1);
  if (!f) return null; const c = it.crop || [0, 0, 0, 0], sw = f.w * (1 - c[0] - c[2]), sh = f.h * (1 - c[1] - c[3]);
  return { d: f.d, sx: f.w * c[0], sy: f.h * c[1], sw, sh, ar: sw / sh };
}
const AR = {};   // last known shape per element, so handles work while a clip loads
const hideI = it => isFxLayer(it) ? (it.fx || []).findIndex(f => f.id === "hide" && !f.off) : -1;
const hideV = (it, p, t = elT(it)) => { const i = hideI(it); return keyAt(it.k?.[`fx${i}.${p}`], t, it.fx[i].v?.[p] ?? FX.by.hide.params.find(q => q.key === p).def); };
function elBox(it, t = elT(it)) { if (hideI(it) >= 0) return { x: hideV(it, "x", t) * W, y: hideV(it, "y", t) * H, w: hideV(it, "w", t) * W, h: hideV(it, "h", t) * H, r: 0, op: 1 }; return elBox0(it, t); }
function elBox0(it, t) { const ar = AR[it.id] || 1, w = val(it, "w", t, PROPS.w) * W; return { x: val(it, "x", t, .5) * W, y: val(it, "y", t, .5) * H, w, h: w / ar, r: val(it, "rot", t, 0) * Math.PI / 180, op: val(it, "op", t, 1) }; }
const BLEND = { screen: "screen", multiply: "multiply", overlay: "overlay", add: "lighter" };
function drawEl(it) {
  const f = elFrame(it); if (!f) return; AR[it.id] = f.ar; const b = elBox(it); if (b.op <= 0 || b.w < 1) return;
  let src = f.d, sx = f.sx, sy = f.sy, sw = f.sw, sh = f.sh; const st = fxSteps(it, elT(it), elLen(it));
  if (st.length) { const w = Math.max(2, Math.min(EXP ? 2160 : 1080, Math.round(b.w * (EXP ? 2 : 1)))), h = Math.max(2, Math.min(EXP ? 3840 : 1920, Math.round(w / f.ar))); if (ov.width !== w || ov.height !== h) { ov.width = w; ov.height = h; } ovx.clearRect(0, 0, w, h); ovx.drawImage(f.d, sx, sy, sw, sh, 0, 0, w, h);
    try { src = runChain(st, ov, null, w, h, st.some(q => needsMap(q.f)) ? mapEl(it, w, h) : null); } catch (e) { src = ov; fxTaint(it); } sx = sy = 0; sw = w; sh = h; }
  ctx.save(); ctx.globalAlpha = Math.min(1, b.op); ctx.globalCompositeOperation = BLEND[it.blend] || "source-over"; const sway = it.sway ?? (it.src === "@shape" ? 1 : 0); ctx.translate(b.x + (sway ? swayAt(b.x / W, b.y / H) * W * sway : 0), b.y); ctx.rotate(b.r); if (it.flip) ctx.scale(-1, 1);
  ctx.imageSmoothingQuality = "high"; ctx.drawImage(src, sx, sy, sw, sh, -b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
}
let TAINTED = false; function fxTaint(it) { if (TAINTED) return; TAINTED = true; msg("A web picture here can't show effects in the preview (its site blocks it). The render still applies them."); }
const elsNow = () => OVER().filter(it => it.s <= T && T < it.e).sort((a, b) => (a.row || 0) - (b.row || 0));
function drawElements(under) { if (CLEAN) return;
  for (const it of elsNow()) if (!!it.under === under) {
    if (!isFxLayer(it)) { drawEl(it); continue; }
    const st = fxSteps(it, elT(it), elLen(it)); if (st.length) try { const o = runChain(st, cv, null, PXW(), PXH()); if (o !== cv) { ctx.globalCompositeOperation = "copy"; ctx.drawImage(o, 0, 0, W, H); ctx.globalCompositeOperation = "source-over"; } } catch (e) { fxTaint(it); }
  }
}
// what a background that never changes looks like, as a name: lets gl.js keep its wiggle views instead of drawing them again. null = it moves (clip, GIF)
const stillSig = b => isVid(b.src) || (EXP ? !EXP.pics.get(b.src)?.im : ANIM[b.src] || !img(b.src).naturalWidth) ? null : [b.src, JSON.stringify(b.crop), b.bright, ED.look.tone, cv.width, W0SIG(b)].join("|");
const W0SIG = b => EXP ? "x" : img(b.src).naturalWidth;
// backgrounds: their own effects and speed, and the transition into the next one
function bgPicture(b) { if (!b || b.src === "black") { ctx.fillStyle = "#080808"; ctx.fillRect(0, 0, W, H); } else if (b.src === "camera") { if (YOU(0)) ctx.drawImage(YOU(0), 0, 0, W, H); } else drawImageItem(b);
  const st = b && b.fx ? fxSteps(b, CLK(b.s, T), elLen(b)) : []; if (st.length) try { const o = ((m) => runChain(starsWith(st, m), cv, null, PXW(), PXH(), m, stillSig(b)))(st.some(q => needsMap(q.f)) ? mapBg(b) : null); ctx.globalCompositeOperation = "copy"; ctx.drawImage(o, 0, 0, W, H); ctx.globalCompositeOperation = "source-over"; } catch (e) { fxTaint(b); } }
function transNow() {   // the transition the playhead is in: {from, to, p, f, v}
  const o = OUT(T); for (let i = 1; i < ED.bg.length; i++) { const b = ED.bg[i]; if (!b.tr || !FX.by[b.tr.id]) continue; const d = b.tr.d || .4, x = (o - OUT(b.s)) / d + .5; if (x >= 0 && x < 1) return { from: ED.bg[i - 1], to: b, p: x, f: FX.by[b.tr.id], v: b.tr.v, d }; } return null;
}
function drawBackground(b) {
  const tr = transNow(); if (!tr) return bgPicture(b);
  SLOT = tr.from.src === tr.to.src ? "out" : ""; bgPicture(tr.from); TA[1].drawImage(cv, 0, 0, W, H); const mp = needsMap(tr.f) && (tr.v?.room ?? .5) > .01 ? mapBg(tr.from) : null; SLOT = ""; bgPicture(tr.to); TB[1].drawImage(cv, 0, 0, W, H);
  try { const o = runFx([{ f: tr.f, v: tr.v, t: tr.p * tr.d, L: tr.d, p: tr.p }], TA[0], TB[0], PXW(), PXH(), mp); ctx.globalCompositeOperation = "copy"; ctx.drawImage(o, 0, 0, W, H); ctx.globalCompositeOperation = "source-over"; } catch (e) { fxTaint(tr.to); }
}

// ---------------------------------------------------------------- snapping (whole timeline). Everything pulls within 8 px, the same row first; Alt or the magnet turns it off
let MAGNET = LS.get("studio-magnet", true), TARGETS = null, PRESSED = null;
function snapTargets() {
  const G = [[0, "start"], [OUTLEN(), "end"], [OUT(T), "playhead"]], add = (k, i, a, b) => { if (PRESSED && PRESSED.k === k && (PRESSED.i === i || ((k === "bg" || k === "him") && Math.abs(PRESSED.i - i) === 1))) return; G.push([a, k], [b, k]); };
  ED.bg.forEach((x, i) => add("bg", i, OUT(x.s), OUT(x.e))); ED.him.forEach((x, i) => add("him", i, OUT(x.s), OUT(x.e))); ED.takeovers.forEach((x, i) => add("tk", i, OUT(x.s), OUT(tkEnd(x)))); ED.captions.forEach((x, i) => add("cap", i, OUT(x.s), OUT(x.e)));
  OVER().forEach((x, i) => add("el", i, OUT(x.s), OUT(x.e))); for (const k of ["music", "sfx"]) (ED[k] || []).forEach((x, i) => { const a = sndStart(x); add(k === "music" ? "mus" : "sfx", i, a, a + x.len); });
  { let o = 0; for (const [a, b] of ED.keep) { o += b - a; G.push([o, "voice"]); } }   // where you cut the take
  for (const w of WD()) if (keepAt(w.s + .001)) G.push([OUT(w.s), "word"]); for (const b of beatsReel()) G.push([b, "beat"]); return G;
}
const beatsReel = () => (ED.beats || []).flatMap(b => { const m = (ED.music || []).find(x => x.src === b.src); return m ? b.t.filter(x => x >= (m.in || 0) && x <= (m.in || 0) + m.len).map(x => m.o + x - (m.in || 0)) : []; });
function snapO(edges, lane) {   // edges = reel seconds being moved; returns the shift that lands the nearest one, and shows the line
  if (ALT || !MAGNET) { guide(null); return 0; } const G = TARGETS || snapTargets(), pull = 8 / Math.max(PXS, 1); let best = null;
  for (const same of [true, false]) { for (const e of edges) for (const [g, k] of G) { if (same && k !== lane) continue; const d = g - e; if (Math.abs(d) < pull && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, g, k }; } if (best) break; }
  guide(best); return best ? best.d : 0;
}
function guide(b) { let g = $("snapg"); if (!b) { g?.remove(); return; } if (!g) { g = document.createElement("div"); g.id = "snapg"; } if (!g.isConnected) $("content").appendChild(g); g.style.left = b.g * PXS + "px"; g.dataset.k = b.k === "word" ? "word" : b.k === "beat" ? "beat" : ""; }
addEventListener("pointerdown", e => { const b = e.target.closest && e.target.closest("#content .blk"); PRESSED = b ? { k: b.dataset.k, i: +b.dataset.i } : null; TARGETS = e.target.closest && e.target.closest("#content") ? snapTargets() : null; }, true);
addEventListener("pointerup", () => { TARGETS = PRESSED = null; guide(null); }, true);
const snapT = (t, lane) => { const o = OUT(t), d = snapO([o], lane); return +(d ? SRC(o + d) : t).toFixed(3); };

// ---------------------------------------------------------------- the Elements row
const elRows = () => Math.max(1, ...OVER().map(x => (x.row || 0) + 1));
let ELH = 21; const ELPX = n => { ELH = n; };
function freeRow(it) { let r = it.row || 0; while (OVER().some(o => o !== it && (o.row || 0) === r && o.s < it.e - .001 && o.e > it.s + .001)) r++; it.row = r; }
const elName = it => it.src === "@shape" ? shapeName(it) : hideI(it) >= 0 && it.fx.length === 1 ? "hidden" + (it.trk ? ": follows" : "") : isFxLayer(it) ? "fx: " + ((it.fx || []).map(f => FX.by[f.id]?.name || f.id).join(" + ") || "none") : it.src.replace(/^[\d_r-]+/, "").replace(/\.\w+$/, "") || it.src;
function renderElLane(lane) {
  const R = elRows(); lane.style.height = R * ELH + 4 + "px";
  lane.ondragover = e => { e.preventDefault(); lane.classList.add("drop"); }; lane.ondragleave = () => lane.classList.remove("drop");
  lane.ondrop = e => { e.preventDefault(); lane.classList.remove("drop"); const r = $("content").getBoundingClientRect(), t = snapT(TX(e.clientX - r.left), "el"), src = e.dataTransfer.getData("text/studio-img"); if (src) addElement(src, t); else if (e.dataTransfer.files.length) dropFiles(e.dataTransfer.files, -1, "el"); };
  OVER().forEach((it, i) => {
    const d = blk("el", i, it.s, it.e, "elb" + (isFxLayer(it) ? " fxl" : ""), ""); d.style.top = 2 + (R - 1 - (it.row || 0)) * ELH + "px"; d.style.height = ELH - 2 + "px"; d.style.bottom = "auto";
    d.innerHTML = `<span>${esc(elName(it))}</span>`; d.title = "Drag to move, up or down to change what's on top. Drag the ends to trim.";
    const ks = new Set(Object.values(it.k || {}).flatMap(K => K.map(k => k[0]))); if (!it.trk) for (const t of ks) { const m = document.createElement("i"); m.className = "kd"; m.style.left = t * PXS - 4 + "px"; m.title = "Keyframe: drag to retime, click to go there"; m.onpointerdown = e => dragKeys(e, it, t); d.appendChild(m); }
    for (const side of ["l", "r"]) { const h = document.createElement("div"); h.className = "h " + side; h.onpointerdown = e => trimEl(e, it, side, d); d.appendChild(h); }
    const down = d.onpointerdown; d.onpointerdown = e => { if (e.target.classList.contains("kd") || e.target.classList.contains("h")) return; down(e); moveEl(e, it, d); };
    d.onmouseenter = () => hoverThumb(d, it.src); d.onmouseleave = () => hoverThumb(null); lane.appendChild(d);
  });
}
function hoverThumb(d, src) { let h = $("hth"); if (!d || src[0] === "@" || drag) { h?.remove(); return; } const u = THUMB[src] || URLS[src]; if (!u) return; if (!h) { h = document.createElement("img"); h.id = "hth"; document.body.appendChild(h); } h.src = u; const r = d.getBoundingClientRect(); h.style.left = Math.max(4, r.left) + "px"; h.style.top = r.top - 128 + "px"; }
function gesture(e, onMove, onEnd) {   // one drag = one undo step; the first 4 px don't count, so a click never nudges anything
  e.stopPropagation(); e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, before = JSON.stringify(ED), sc = e.target.closest?.("#scroll") ? scrolled() : () => 0; let on = false, raf = 0, last = null;
  const mv = ev => { if (!on && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; on = true; drag = drag || { el: 1 }; last = ev; if (!raf) raf = requestAnimationFrame(() => { raf = 0; onMove(last.clientX - x0 + sc(), last.clientY - y0, last); }); };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (raf) { cancelAnimationFrame(raf); if (last) onMove(last.clientX - x0 + sc(), last.clientY - y0, last); } drag = null; if (on) { UNDO.push(before); if (UNDO.length > 200) UNDO.shift(); REDO.length = 0; dirty = true; autosave(); LS.set("studio-draft-" + PROJ, JSON.stringify(ED)); renderTL(); renderInsp(); checks(); } if (onEnd) onEnd(on); REDRAW = 1; };
  addEventListener("pointermove", mv); addEventListener("pointerup", up);
}
function moveEl(e, it, d) {
  const o0 = OUT(it.s), len = elLen(it), r0 = it.row || 0;
  gesture(e, (dx, dy) => { let o = Math.max(0, o0 + dx / PXS); o = Math.max(0, o + snapO([o, o + len], "el")); it.s = +SRC(o).toFixed(3); it.e = +SRC(Math.min(o + len, OUTLEN() - .001)).toFixed(3);
    it.row = Math.max(0, r0 - Math.round(dy / ELH)); d.style.left = X(it.s) + "px"; d.style.top = 2 + (elRows() - 1 - it.row) * ELH + "px"; REDRAW = 1; msg(`Starts at ${fmt(OUT(it.s))}`); }, on => { if (on) { freeRow(it); renderTL(); } });
}
function trimEl(e, it, side, d) {
  const s0 = it.s, e0 = it.e, o0 = OUT(s0), o1 = OUT(e0), len0 = elLen(it), was = JSON.parse(JSON.stringify(it));
  gesture(e, dx => { if (side === "l") { let o = o0 + dx / PXS; o = Math.max(0, Math.min(o1 - .05, o + snapO([o], "el"))); if (isVid(it.src)) o = Math.max(o, o0 - (was.in || 0) / (was.rate || 1)); it.s = +SRC(o).toFixed(3); const cut = o - o0;
      it.in = isVid(it.src) ? +Math.max(0, (was.in || 0) + (cut > 0 ? rampT(was, cut, len0) : cut * (was.rate || 1))).toFixed(3) : was.in; if (it.in == null) delete it.in; if (was.k) { it.k = JSON.parse(JSON.stringify(was.k)); for (const p in it.k) for (const k of it.k[p]) k[0] = +(k[0] - cut).toFixed(3); }
      d.style.left = o * PXS + "px"; d.style.width = (o1 - o) * PXS - 1 + "px"; }
    else { let o = o1 + dx / PXS; o = Math.min(OUTLEN(), Math.max(o0 + .05, o + snapO([o], "el"))); it.e = +SRC(o - 1e-4).toFixed(3); d.style.width = (o - o0) * PXS - 1 + "px"; } msg(`${elLen(it).toFixed(2)} s long`); REDRAW = 1; }, on => { if (on) { freeRow(it); renderTL(); } });
}
function dragKeys(e, it, t) {   // every key at that moment moves together
  const list = Object.values(it.k).flatMap(K => K.filter(k => Math.abs(k[0] - t) < .001)), m = e.target;
  gesture(e, dx => { let o = OUT(it.s) + t + dx / PXS; o += snapO([o], "beat"); const n = +Math.max(0, Math.min(elLen(it), o - OUT(it.s))).toFixed(3); for (const k of list) k[0] = n; m.style.left = n * PXS - 4 + "px"; REDRAW = 1; msg(`Key at ${n.toFixed(2)} s`); },
    on => { if (on) for (const p in it.k) it.k[p].sort((a, b) => a[0] - b[0]); else { SEL = { kind: "el", i: OVER().indexOf(it) }; seek(SRC(OUT(it.s) + t)); renderTL(); renderInsp(); } });
}
function addElement(src, t, extra) {
  const o = typeof src === "string" && src.startsWith("{") ? JSON.parse(src) : { name: src }; if (o.url) URLS[o.name] = o.url; if (t == null) t = T; const len = o.name === "@fx" ? 1 : 2.5;
  const it = { id: newId(), s: +t.toFixed(3), e: +SRC(Math.min(OUTLEN() - .001, OUT(t) + len)).toFixed(3), row: 0, src: o.name, ...(o.url ? { url: o.url } : {}), ...(o.credit ? { credit: o.credit } : {}), ...(o.name === "@fx" ? { fx: [] } : { x: .5, y: .4, w: .6 }), ...extra };
  change(() => { OVER().push(it); freeRow(it); SEL = { kind: "el", i: OVER().length - 1 }; }, o.name === "@fx" ? "Effect layer added" : "Added: drag it on the picture"); if (o.name[0] !== "@") autoCredit(it); return it;
}
function splitEl() { const i = SEL.i, it = OVER()[i], at = CLK(it.s, T); if (!(T > it.s && T < it.e) || at < .05 || elLen(it) - at < .05) { msg("Put the playhead inside the element"); return; } change(() => { const [a, b] = splitItem(it, at, elLen(it)); a.e = b.s = +T.toFixed(3); b.id = newId(); OVER().splice(i, 1, a, b); SEL = { kind: "el", i: i + 1 }; }, "Split"); }

// ---------------------------------------------------------------- on the picture: drag = move, corners = resize, sides = crop, knob = turn, wheel = size
const box = document.createElementNS("http://www.w3.org/2000/svg", "svg"); box.id = "elbox"; $("stage").appendChild(box);
const selEl = () => SEL && SEL.kind === "el" ? OVER()[SEL.i] : null;
function setProp(it, p, v) {
  const h = hideI(it); if (h >= 0) { const key = `fx${h}.${p}`, V = it.fx[h].v = it.fx[h].v || {}, d = v - hideV(it, p), m = v / Math.max(1e-6, hideV(it, p)); if (it.k?.[key]) { if (it.trk) for (const k of it.k[key]) k[1] = +(p === "w" || p === "h" ? k[1] * m : k[1] + d).toFixed(4); else setKey(it, key, elT(it), v); } else V[p] = +(+v).toFixed(4); return; }
  if (it.trk && it.k?.[p]) { const now = val(it, p, elT(it), PROPS[p]); for (const k of it.k[p]) k[1] = +(p === "w" ? k[1] * v / Math.max(1e-6, now) : k[1] + v - now).toFixed(4); return; }
  if (it.k && it.k[p]) setKey(it, p, elT(it), v); else it[p] = +(+v).toFixed(4); }   // animated: writes a key here. Not animated: just changes it
let BOXKEY = "";
function drawBox() {
  const it = selEl(), show = it && (!isFxLayer(it) || hideI(it) >= 0) && it.s <= T && T < it.e; if (!show) { if (BOXKEY) { box.innerHTML = ""; BOXKEY = ""; } return; }
  const c = cv.getBoundingClientRect(), s = $("stage").getBoundingClientRect(), k = c.width / W, b = elBox(it), key = [c.left, c.top, c.width, b.x, b.y, b.w, b.h, b.r, JSON.stringify(it.k || 0).length, SEL.i, hideI(it)].join(); if (key === BOXKEY) return; BOXKEY = key;
  box.style.cssText = `left:${c.left - s.left}px;top:${c.top - s.top}px;width:${c.width}px;height:${c.height}px`; const w = b.w * k / 2, h = b.h * k / 2, g = [];
  let path = ""; if (it.k && (it.k.x || it.k.y)) { const L = elLen(it), n = 40; path = `<polyline class="mp" points="${Array.from({ length: n + 1 }, (_, i) => { const t = L * i / n; return (val(it, "x", t, .5) * W * k).toFixed(1) + "," + (val(it, "y", t, .5) * H * k).toFixed(1); }).join(" ")}"/>`; for (const t of new Set([...(it.k.x || []), ...(it.k.y || [])].map(q => q[0]))) path += `<circle class="mk" r="4" cx="${val(it, "x", t, .5) * W * k}" cy="${val(it, "y", t, .5) * H * k}"/>`; }
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.push(`<rect class="gr" data-g="c" x="${x * w - 6}" y="${y * h - 6}" width="12" height="12" rx="2"/>`);
  for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.push(`<rect class="gs" data-g="s" data-x="${x}" data-y="${y}" x="${x * w - (x ? 4 : 11)}" y="${y * h - (y ? 4 : 11)}" width="${x ? 8 : 22}" height="${y ? 8 : 22}" rx="4"/>`);
  box.innerHTML = path + `<g transform="translate(${b.x * k} ${b.y * k}) rotate(${b.r * 180 / Math.PI})"><rect class="bd" data-g="m" x="${-w}" y="${-h}" width="${w * 2}" height="${h * 2}"/>${hideI(it) >= 0 ? "" : `<line class="st" x1="0" y1="${-h}" x2="0" y2="${-h - 22}"/><circle class="rk" data-g="r" cx="0" cy="${-h - 26}" r="7"/>`}${g.join("")}</g><line id="gx" class="gl"/><line id="gy" class="gl"/>`;
}
function stageGuide(ax, pos) { const l = $(ax === "x" ? "gx" : "gy"); if (!l) return; if (pos == null) { l.style.display = "none"; return; } l.style.display = ""; const c = cv.getBoundingClientRect(); for (const [a, v] of Object.entries(ax === "x" ? { x1: pos * c.width, x2: pos * c.width, y1: 0, y2: c.height } : { x1: 0, x2: c.width, y1: pos * c.height, y2: pos * c.height })) l.setAttribute(a, v); }
const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function hitEl(e) { const [px, py] = at(e); return elsNow().filter(x => (!isFxLayer(x) || hideI(x) >= 0) && !x.lock).sort((a, b) => isFxLayer(b) - isFxLayer(a)).reverse().find(it => { const b = elBox(it), dx = px * W - b.x, dy = py * H - b.y, c = Math.cos(-b.r), s = Math.sin(-b.r); return Math.abs(dx * c - dy * s) <= b.w / 2 && Math.abs(dx * s + dy * c) <= b.h / 2; }); }
function pickEl(it) { SEL = { kind: "el", i: OVER().indexOf(it) }; renderInsp(); document.querySelectorAll(".blk.sel").forEach(b => b.classList.remove("sel")); document.querySelector(`.blk[data-k="el"][data-i="${SEL.i}"]`)?.classList.add("sel"); BOXKEY = ""; drawBox(); }
function stageMove(e, it) {
  const b = elBox(it), x0 = b.x / W, y0 = b.y / H, cw = cv.getBoundingClientRect().width, hw = (Math.abs(b.w * Math.cos(b.r)) + Math.abs(b.h * Math.sin(b.r))) / 2 / W, hh = (Math.abs(b.w * Math.sin(b.r)) + Math.abs(b.h * Math.cos(b.r))) / 2 / H;
  const others = elsNow().filter(o => o !== it && !isFxLayer(o)).map(o => elBox(o)), gx = [0, .5, 1, ...others.map(o => o.x / W)], gy = [0, .5, 1, ...others.map(o => o.y / H)];
  const pull = (c, half, G, tol) => { let m = null; for (const f of [0, -half, half]) for (const g of G) { const d = g - (c + f); if (Math.abs(d) < tol && (!m || Math.abs(d) < Math.abs(m.d))) m = { d, g }; } return m; };
  gesture(e, (dx, dy, ev) => { let x = x0 + dx / cw, y = y0 + dy / (cw * H / W); if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? y = y0 : x = x0; const free = ev.altKey || !MAGNET, sx = free ? null : pull(x, hw, gx, 7 / cw), sy = free ? null : pull(y, hh, gy, 7 / (cw * H / W)); if (sx) x += sx.d; if (sy) y += sy.d;
    setProp(it, "x", x); setProp(it, "y", y); REDRAW = 1; draw(); BOXKEY = ""; drawBox(); stageGuide("x", sx?.g); stageGuide("y", sy?.g); });
}
function stageScale(e, it) { const b = elBox(it), r = cv.getBoundingClientRect(), k = r.width / W, cx = r.left + b.x * k, cy = r.top + b.y * k, d0 = Math.hypot(e.clientX - cx, e.clientY - cy), w0 = b.w / W, h0 = b.h / H, hd = hideI(it) >= 0; gesture(e, (dx, dy, ev) => { const f = Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0; setProp(it, "w", Math.max(.02, w0 * f)); if (hd) setProp(it, "h", Math.max(.02, h0 * f)); REDRAW = 1; draw(); msg(`Size ${Math.round(elBox(it).w / W * 100)}%`); }); }
function stageTurn(e, it) { const b = elBox(it), r = cv.getBoundingClientRect(), k = r.width / W, cx = r.left + b.x * k, cy = r.top + b.y * k, a0 = Math.atan2(e.clientY - cy, e.clientX - cx), r0 = b.r * 180 / Math.PI; gesture(e, (dx, dy, ev) => { let d = (Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180 / Math.PI; d = ((d + 540) % 360) - 180; let v = r0 + d; const n = Math.round(v / 45) * 45; if (!ev.altKey && Math.abs(v - n) < 4) v = n; setProp(it, "rot", v); REDRAW = 1; draw(); msg(`${Math.round(v)}°`); }); }
function stageCrop(e, it, sx, sy) { if (hideI(it) >= 0) { const b = elBox(it), k = cv.getBoundingClientRect().width / W; gesture(e, (dx, dy) => { if (sx) { const g = sx * dx / k; setProp(it, "w", Math.max(.02, (b.w + g) / W)); setProp(it, "x", (b.x + sx * g / 2) / W); } else { const g = sy * dy / k; setProp(it, "h", Math.max(.02, (b.h + g) / H)); setProp(it, "y", (b.y + sy * g / 2) / H); } REDRAW = 1; draw(); BOXKEY = ""; drawBox(); }); return; }   // pulls one side in; every pixel you keep stays exactly where it was
  const b = elBox(it), k = cv.getBoundingClientRect().width / W, c0 = [...(it.crop || [0, 0, 0, 0])], fw = b.w / (1 - c0[0] - c0[2]), fh = b.h / (1 - c0[1] - c0[3]), cs = Math.cos(b.r), sn = Math.sin(b.r), was = JSON.parse(JSON.stringify(it));
  gesture(e, (dx, dy) => { const lx = (dx * cs + dy * sn) / k, ly = (-dx * sn + dy * cs) / k, c = [...c0], fl = it.flip ? -1 : 1, side = sx ? (sx * fl < 0 ? 0 : 2) : (sy < 0 ? 1 : 3), opp = (side + 2) % 4, d = sx ? -sx * lx / fw : -sy * ly / fh; c[side] = Math.max(0, Math.min(.97 - c0[opp], c0[side] + d)); const got = c[side] - c0[side];
    it.crop = c.map(v => +v.toFixed(4)); if (was.k) it.k = JSON.parse(JSON.stringify(was.k)); const kw = (1 - c[0] - c[2]) / (1 - c0[0] - c0[2]), mx = sx ? -sx * got * fw / 2 : 0, my = sy ? -sy * got * fh / 2 : 0, ox = (mx * cs - my * sn) / W, oy = (mx * sn + my * cs) / H;
    for (const [p, f] of [["w", v => v * kw], ["x", v => v + ox], ["y", v => v + oy]]) if (it.k && it.k[p]) it.k[p].forEach(q => q[1] = +f(q[1]).toFixed(4)); else it[p] = +f(was[p] ?? PROPS[p]).toFixed(4);
    REDRAW = 1; draw(); msg("Crop: double-click the picture to undo it"); });
}
box.addEventListener("pointerdown", e => { const g = e.target.dataset.g, it = selEl(); if (!g || !it) return; const top = g === "m" ? hitEl(e) || it : it; if (top !== it) pickEl(top); ({ m: () => stageMove(e, top), c: () => stageScale(e, it), r: () => stageTurn(e, it), s: () => stageCrop(e, it, +e.target.dataset.x, +e.target.dataset.y) })[g](); });
box.addEventListener("dblclick", () => { const it = selEl(); if (it?.crop) change(() => { const c = it.crop, kw = 1 / (1 - c[0] - c[2]); if (it.k?.w) it.k.w.forEach(q => q[1] *= kw); else it.w = +(it.w * kw).toFixed(4); delete it.crop; }, "Crop removed"); });
cv.addEventListener("pointerdown", e => { const it = hitEl(e); if (!it) { if (selEl()) { SEL = null; renderInsp(); BOXKEY = "x"; drawBox(); } return; } e.stopImmediatePropagation(); pickEl(it); stageMove(e, it); }, true);
const wheelEl = e => { const it = selEl(); if (!it || (isFxLayer(it) && hideI(it) < 0) || !hitEl(e)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!wheelEl.b) UNDO.push(JSON.stringify(ED)); clearTimeout(wheelEl.b); wheelEl.b = setTimeout(() => { wheelEl.b = 0; dirty = true; autosave(); renderInsp(); }, 400); { const f = Math.exp(-e.deltaY * .0012), b = elBox(it); setProp(it, "w", Math.max(.02, b.w / W * f)); if (hideI(it) >= 0) setProp(it, "h", Math.max(.02, b.h / H * f)); } REDRAW = 1; };
box.addEventListener("wheel", wheelEl, { passive: false }); cv.addEventListener("wheel", wheelEl, { passive: false, capture: true });
cv.addEventListener("drop", e => { const src = e.dataTransfer.getData("text/studio-img"); if (!src || e.shiftKey) return; e.preventDefault(); e.stopImmediatePropagation(); const [x, y] = at(e); addElement(src, T, { x: +x.toFixed(3), y: +y.toFixed(3) }); }, true);   // dropped on the picture = an element there. Shift = swap the background, as before

// ---------------------------------------------------------------- the panel
const QUICK = {   // one-click moves. They only write keyframes, so you can change them after
  "Pop in": (i, L) => [["w", 0, i.w * .3, 0], ["w", .16, i.w * 1.12, "out"], ["w", .28, i.w, "smooth"], ["op", 0, 0], ["op", .06, 1, "linear"]], "Fade in": () => [["op", 0, 0], ["op", .35, 1, "smooth"]], "Fade out": (i, L) => [["op", L - .35, 1], ["op", L, 0, "smooth"]],
  "From left": i => [["x", 0, -.5 * i.w - .05], ["x", .4, i.x, "snap"]], "From right": i => [["x", 0, 1.05 + .5 * i.w], ["x", .4, i.x, "snap"]], "From below": i => [["y", 0, 1.4], ["y", .4, i.y, "snap"]], "Drop in": i => [["y", 0, -.4], ["y", .3, i.y, "in"], ["y", .4, i.y - .03, "out"], ["y", .5, i.y, "in"]],
  "Out left": (i, L) => [["x", L - .35, i.x], ["x", L, -.5 * i.w - .05, "in"]], "Out right": (i, L) => [["x", L - .35, i.x], ["x", L, 1.05 + .5 * i.w, "in"]], "Slow zoom": (i, L) => [["w", 0, i.w], ["w", L, i.w * 1.25, "linear"]], "Spin in": i => [["rot", 0, (i.rot || 0) - 200], ["rot", .45, i.rot || 0, "out"], ["w", 0, .02], ["w", .45, i.w, "out"]], "Across": (i, L) => [["x", 0, -.5 * i.w], ["x", L, 1 + .5 * i.w, "linear"]] };
function keyRow(it) { const t = elT(it), all = [...new Set(Object.values(it.k || {}).flatMap(K => K.map(k => k[0])))].sort((a, b) => a - b), here = all.find(x => Math.abs(x - t) < .02), E = here != null && Object.values(it.k).flatMap(K => K.filter(k => Math.abs(k[0] - here) < .02))[0]?.[2];
  return `<h3 style="margin-top:14px">Animate</h3><div class="row"><button id="kPrev" title="Previous key">◂</button><button id="kAdd" class="${here != null ? "on" : "big"}" style="flex:1">${here != null ? "◆ Key here (click to remove)" : all.length ? "◇ Add key here" : "◇ Start animating"}</button><button id="kNext" title="Next key">▸</button></div>` +
    (all.length ? `<div class="note">Go to another moment and move it: the key is added for you.</div>` : "") + (here != null && here > 0 ? `<div class="row"><label>arrives</label><select id="kEase">${Object.keys(EASES).map(x => `<option ${x === E ? "selected" : ""}>${x}</option>`).join("")}${Array.isArray(E) ? "<option selected>custom</option>" : ""}</select></div><canvas id="kCurve" width="270" height="110" style="width:100%;background:var(--bg);border-radius:6px;touch-action:none"></canvas>` : "") +
    `<div class="seg" id="kQuick">${Object.keys(QUICK).map(q => `<button data-q="${q}">${q}</button>`).join("")}</div><div class="row"><label>motion</label><div class="seg">${[[0, "smooth"], [12, "on 2s"], [8, "on 3s"]].map(([n, l]) => `<button data-step="${n}" class="${(it.step || 0) === n ? "on" : ""}">${l}</button>`).join("")}</div></div>` + (all.length ? `<div class="row"><button id="kClear">Remove all animation</button></div>` : ""); }
function wireKeys(it, box) {
  const t = elT(it), P = isFxLayer(it) ? [] : ["x", "y", "w", "rot", "op"], all = [...new Set(Object.values(it.k || {}).flatMap(K => K.map(k => k[0])))].sort((a, b) => a - b), here = all.find(x => Math.abs(x - t) < .02), go = x => { seek(SRC(OUT(it.s) + x)); renderInsp(); };
  $("kPrev").onclick = () => { const k = all.filter(x => x < t - .02).at(-1); if (k != null) go(k); }; $("kNext").onclick = () => { const k = all.find(x => x > t + .02); if (k != null) go(k); };
  $("kAdd").onclick = () => change(() => { if (here != null) { for (const p in it.k) { const last = it.k[p][0]; it.k[p] = it.k[p].filter(k => Math.abs(k[0] - here) >= .02); if (!it.k[p].length) { if (!p.includes(".")) it[p] = last[1]; delete it.k[p]; } } if (!Object.keys(it.k).length) delete it.k; } else { const now = P.map(p => [p, val(it, p, t, PROPS[p])]); for (const [p, v] of now) setKey(it, p, t, v); for (const p in it.k) if (p.includes(".")) setKey(it, p, t, keyAt(it.k[p], t)); } }, here != null ? "Key removed" : "Key added");
  box.querySelectorAll("[data-q]").forEach(b => b.onclick = () => { change(() => { const base = Object.fromEntries(P.map(p => [p, val(it, p, t, PROPS[p])])); for (const [p, tt, v, e] of QUICK[b.dataset.q]({ ...it, ...base }, elLen(it))) setKey(it, p, Math.max(0, Math.min(elLen(it), tt)), v, e); }, b.dataset.q); seek(it.s + .001); play(); });
  box.querySelectorAll("[data-step]").forEach(b => b.onclick = () => change(() => { if (+b.dataset.step) it.step = +b.dataset.step; else delete it.step; }, "Motion: " + b.textContent));
  if ($("kClear")) $("kClear").onclick = () => change(() => { for (const p of P) it[p] = +val(it, p, t, PROPS[p]).toFixed(4); delete it.k; }, "Animation removed");
  const setE = e => { for (const p in it.k) for (const k of it.k[p]) if (Math.abs(k[0] - here) < .02) k[2] = e; };
  if ($("kEase")) { $("kEase").onchange = e => { if (e.target.value !== "custom") change(() => setE(e.target.value), "Arrives: " + e.target.value); }; const cur = Object.values(it.k).flatMap(K => K.filter(k => Math.abs(k[0] - here) < .02))[0]?.[2], c = Array.isArray(cur) ? cur : EASES[cur || "smooth"]; if (c !== "hold") curveEditor($("kCurve"), [...c], v => setE(v)); else $("kCurve").remove(); }
}
function curveEditor(cn, c, set) {   // drag the two dots, like CapCut's custom curve
  const g = cn.getContext("2d"), w = cn.width, h = cn.height, PX = x => 20 + x * (w - 40), PY = y => h - 28 - y * (h - 56), dr = () => { g.clearRect(0, 0, w, h); g.strokeStyle = "#333"; g.strokeRect(PX(0), PY(1), PX(1) - PX(0), PY(0) - PY(1)); g.strokeStyle = "#667"; g.beginPath(); g.moveTo(PX(0), PY(0)); g.lineTo(PX(c[0]), PY(c[1])); g.moveTo(PX(1), PY(1)); g.lineTo(PX(c[2]), PY(c[3])); g.stroke(); g.strokeStyle = "#c9ff5a"; g.lineWidth = 2; g.beginPath(); g.moveTo(PX(0), PY(0)); g.bezierCurveTo(PX(c[0]), PY(c[1]), PX(c[2]), PY(c[3]), PX(1), PY(1)); g.stroke(); g.lineWidth = 1; g.fillStyle = "#fff"; for (const i of [0, 2]) { g.beginPath(); g.arc(PX(c[i]), PY(c[i + 1]), 6, 0, 7); g.fill(); } }; dr();
  cn.onpointerdown = e => { const r = cn.getBoundingClientRect(), xy = ev => [(ev.clientX - r.left) * w / r.width, (ev.clientY - r.top) * h / r.height], [x, y] = xy(e), i = Math.hypot(x - PX(c[0]), y - PY(c[1])) < Math.hypot(x - PX(c[2]), y - PY(c[3])) ? 0 : 2; gesture(e, (dx, dy, ev) => { const [a, b] = xy(ev); c[i] = +Math.max(0, Math.min(1, (a - 20) / (w - 40))).toFixed(3); c[i + 1] = +Math.max(-.5, Math.min(1.5, (h - 28 - b) / (h - 56))).toFixed(3); set([...c]); dr(); REDRAW = 1; }); };
}
// ---- effects list on anything (an element, an effect layer, a background)
function fxUI(it) { const t = CLK(it.s, T); return `<h3 style="margin-top:14px">Effects</h3>` + (it.fx || []).map((f, i) => { const F = FX.by[f.id]; if (!F || (f.id === "hide" && isFxLayer(it))) return ""; return `<div class="fxc"><div class="row"><b style="flex:1">${F.name}</b><button data-fxoff="${i}">${f.off ? "off" : "on"}</button><button data-fxdel="${i}">✕</button></div>` + F.params.filter(q => q.label !== "-").map(q => { const p = `fx${i}.${q.key}`, K = it.k?.[p], v = keyAt(K, t, f.v?.[q.key] ?? q.def); return `<div class="row"><label>${q.label}</label><input type="range" data-fxp="${i}|${q.key}" min="${q.min}" max="${q.max}" step="${(q.max - q.min) / 200}" value="${v}"><span class="v">${+v.toFixed(2)}</span><button class="kb ${K ? "on" : ""}" data-fxk="${i}|${q.key}" title="Animate this slider">◆</button></div>`; }).join("") + `</div>`; }).join("") + `<button id="fxAdd" style="width:100%">+ Add effect</button>`; }
function wireFx(it, box) {
  const t = CLK(it.s, T); box.querySelectorAll("[data-fxdel]").forEach(b => b.onclick = () => change(() => { const d = +b.dataset.fxdel, nk = {}; it.fx.splice(d, 1); for (const p in it.k || {}) { const m = /^fx(\d+)\.(.+)/.exec(p); if (!m) nk[p] = it.k[p]; else if (+m[1] !== d) nk[`fx${+m[1] - (+m[1] > d)}.${m[2]}`] = it.k[p]; } if (it.k) it.k = nk; if (!it.fx.length && !isFxLayer(it)) delete it.fx; }, "Effect removed"));
  box.querySelectorAll("[data-fxoff]").forEach(b => b.onclick = () => change(() => { const f = it.fx[+b.dataset.fxoff]; if (f.off) delete f.off; else f.off = true; }, "Effect switched"));
  box.querySelectorAll("[data-fxp]").forEach(s => { const [i, key] = s.dataset.fxp.split("|"), p = `fx${i}.${key}`; s.oninput = () => { if (!s.u) { s.u = 1; UNDO.push(JSON.stringify(ED)); REDO.length = 0; } if (it.k?.[p]) setKey(it, p, CLK(it.s, T), +s.value); else (it.fx[i].v = it.fx[i].v || {})[key] = +(+s.value).toFixed(3); s.parentNode.querySelector(".v").textContent = +(+s.value).toFixed(2); dirty = true; REDRAW = 1; }; s.onchange = () => { s.u = 0; autosave(); renderTL(); }; });
  box.querySelectorAll("[data-fxk]").forEach(b => b.onclick = () => change(() => { const [i, key] = b.dataset.fxk.split("|"), p = `fx${i}.${key}`, F = FX.by[it.fx[i].id], q = F.params.find(x => x.key === key); if (it.k?.[p]) { (it.fx[i].v = it.fx[i].v || {})[key] = +keyAt(it.k[p], t).toFixed(3); delete it.k[p]; if (!Object.keys(it.k).length) delete it.k; } else setKey(it, p, t, it.fx[i].v?.[key] ?? q.def); }, "Slider animation"));
  $("fxAdd").onclick = () => fxPicker("fx", null, id => change(() => { (it.fx = it.fx || []).push({ id }); }, FX.by[id].name));
}
// ---- picker: every effect or transition playing live on the picture that's under the playhead
function fxPicker(kind, cur, pick) {
  if (kind === "fx" && !LOOK.w) { lookHost(); msg("Loading your camera looks…"); setTimeout(() => LOOK.w || ++LOOK.bad > 40 ? (LOOK.w && msg(""), fxPickerOpen(kind, cur, pick)) : fxPicker(kind, cur, pick), 150); return; } fxPickerOpen(kind, cur, pick);
}
function fxPickerOpen(kind, cur, pick) {
  $("fxp")?.remove(); const o = document.createElement("div"); o.id = "fxp"; const L = FX.list.filter(f => f.kind === kind), groups = [...new Set(L.map(f => f.group))];
  o.innerHTML = `<div><div class="row"><b style="flex:1;font-size:15px">${kind === "tr" ? "Transitions" : "Effects"}</b><input type="text" id="fxq" placeholder="search" style="max-width:180px"><button id="fxx">Close</button></div><div id="fxg">${groups.map(g => `<h3>${g}</h3><div class="fxr">${L.filter(f => f.group === g).map(f => `<button class="fxt${f.id === cur ? " on" : ""}" data-id="${f.id}"><canvas width="108" height="192"></canvas><span>${f.name}</span></button>`).join("")}</div>`).join("")}</div></div>`; document.body.appendChild(o);
  const w = 108, h = 192, [a, ax] = mk(w, h), [b, bx] = mk(w, h), i = Math.max(0, ED.bg.findIndex(x => x.s <= T && T < x.e)); draw(); try { ax.drawImage(cv, 0, 0, w, h); ax.getImageData(0, 0, 1, 1); } catch (e) { ax.canvas.width = w; ax.fillStyle = "#c9a26b"; ax.fillRect(0, 0, w, h); ax.fillStyle = "#23323a"; ax.fillRect(0, h * .6, w, h); }
  const th = THUMB[ED.bg[i + 1]?.src] || THUMB[ED.bg[i - 1]?.src]; bx.fillStyle = "#3b5a8c"; bx.fillRect(0, 0, w, h); bx.fillStyle = "#e6b34a"; bx.beginPath(); bx.arc(54, 80, 34, 0, 7); bx.fill(); if (th) { const m = new Image(); m.crossOrigin = "anonymous"; m.onload = () => { const s = Math.max(w / m.width, h / m.height); bx.drawImage(m, (w - m.width * s) / 2, (h - m.height * s) / 2, m.width * s, m.height * s); }; m.src = th; }
  const T0 = performance.now(), tiles = [...o.querySelectorAll(".fxt")].map(d => ({ d, c: d.querySelector("canvas").getContext("2d"), f: FX.by[d.dataset.id], on: false, n: 0 })), io_ = new IntersectionObserver(E => E.forEach(x => { tiles.find(q => q.d === x.target).on = x.isIntersecting; })); tiles.forEach(q => io_.observe(q.d)); let n = 0;
  const tick = () => { if (!o.isConnected) { io_.disconnect(); return; } if (n++ % 2 === 0) for (const q of tiles) if (q.on) { const t = (performance.now() - T0) / 1000, u = t % 1.6, p = Math.min(1, Math.max(0, (u - .3) / .8)); try { if (q.f.look && (q.still || !LOOK.w)) { continue; } const r = kind === "tr" && (p <= 0 || p >= 1) ? (p ? b : a) : (q.f.look ? runChain : runFx)([{ f: q.f, t: kind === "tr" ? p * .8 : u, L: 1.6, p }], a, kind === "tr" ? b : null, w, h); q.c.clearRect(0, 0, w, h); q.c.drawImage(r, 0, 0); if (q.f.look && ++q.n > 3) q.still = 1; } catch (e) {} } requestAnimationFrame(tick); }; tick();
  const close = () => { o.remove(); REDRAW = 1; }; $("fxx").onclick = close; o.onpointerdown = e => { if (e.target === o) close(); }; tiles.forEach(q => q.d.onclick = () => { close(); pick(q.f.id); }); $("fxq").oninput = e => { const s = e.target.value.toLowerCase(); tiles.forEach(q => q.d.style.display = (q.f.name + " " + q.f.group).toLowerCase().includes(s) ? "" : "none"); o.querySelectorAll("#fxg h3").forEach(h => { const any = [...h.nextElementSibling.children].some(c => c.style.display !== "none"); h.style.display = h.nextElementSibling.style.display = any ? "" : "none"; }); }; if (!PHONE) $("fxq").focus();
}
// ---- speed
function speedUI(it) { return `<h3 style="margin-top:14px">Speed</h3><div class="row"><div class="seg">${[.25, .5, 1, 1.5, 2, 4].map(r => `<button data-rate="${r}" class="${!it.ramp && (it.rate || 1) === r ? "on" : ""}">${r}×</button>`).join("")}</div></div><div class="row"><label>ramp</label><select id="rpre"><option value="">${it.ramp ? "custom" : "none"}</option>${Object.keys(RAMPS).map(r => `<option ${it.ramp && JSON.stringify(RAMPS[r]) === JSON.stringify(it.ramp) ? "selected" : ""}>${r}</option>`).join("")}</select>${it.ramp ? `<button id="rdel">Remove</button>` : ""}</div>` + (it.ramp ? `<canvas id="rcv" width="280" height="130" style="width:100%;background:var(--bg);border-radius:6px;touch-action:none"></canvas><div class="note">Drag points. Double-click adds one, or removes the one you're on. Uses ${rampT(it, elLen(it), elLen(it)).toFixed(2)} s of the clip.</div>` : ""); }
function wireSpeed(it, box) {
  box.querySelectorAll("[data-rate]").forEach(b => b.onclick = () => change(() => { delete it.ramp; it.rate = +b.dataset.rate; if (it.rate === 1) delete it.rate; }, "Speed " + b.textContent)); $("rpre").onchange = e => { const r = RAMPS[e.target.value]; if (r) change(() => { it.ramp = JSON.parse(JSON.stringify(r)); delete it.rate; }, "Speed ramp: " + e.target.value); }; if ($("rdel")) $("rdel").onclick = () => change(() => { delete it.ramp; }, "Ramp removed");
  const c = $("rcv"); if (!c) return; const g = c.getContext("2d"), w = c.width, h = c.height, PX = x => 12 + x * (w - 24), PY = v => h / 2 - Math.log2(v) / 3.4 * (h / 2 - 10), sp = y => Math.max(.1, Math.min(10, 2 ** ((h / 2 - y) / (h / 2 - 10) * 3.4)));
  const dr = () => { g.clearRect(0, 0, w, h); g.font = "10px Inter"; for (const v of [.25, .5, 1, 2, 4, 8]) { g.strokeStyle = v === 1 ? "#555" : "#26262d"; g.beginPath(); g.moveTo(12, PY(v)); g.lineTo(w - 12, PY(v)); g.stroke(); g.fillStyle = "#777"; g.fillText(v + "×", 14, PY(v) - 2); } g.strokeStyle = "#c9ff5a"; g.lineWidth = 2; g.beginPath(); const R = it.ramp; for (let i = 0; i <= 140; i++) { const x = i / 140; let v = R[0][1]; for (let j = 1; j < R.length; j++) if (x >= R[j - 1][0]) { const f = Math.min(1, (x - R[j - 1][0]) / Math.max(1e-6, R[j][0] - R[j - 1][0])); v = R[j - 1][1] + (R[j][1] - R[j - 1][1]) * (3 * f * f - 2 * f * f * f); } g.lineTo(PX(x), PY(v)); } g.stroke(); g.lineWidth = 1; g.fillStyle = "#fff"; for (const [x, v] of R) { g.beginPath(); g.arc(PX(x), PY(v), 5, 0, 7); g.fill(); } }; dr();
  const xy = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * h / r.height]; }, near = ([x, y]) => it.ramp.findIndex(p => Math.hypot(PX(p[0]) - x, PY(p[1]) - y) < (PHONE ? 24 : 12));
  c.onpointerdown = e => { const i = near(xy(e)); if (i < 0) return; const R = it.ramp; gesture(e, (dx, dy, ev) => { const [x, y] = xy(ev); let v = sp(y); if (Math.abs(Math.log2(v)) < .12) v = 1; R[i][1] = +v.toFixed(2); if (i > 0 && i < R.length - 1) R[i][0] = +Math.max(R[i - 1][0] + .02, Math.min(R[i + 1][0] - .02, (x - 12) / (w - 24))).toFixed(3); dr(); REDRAW = 1; msg(`${R[i][1]}×`); }); };
  c.ondblclick = e => { const q = xy(e), i = near(q); change(() => { if (i > 0 && i < it.ramp.length - 1) it.ramp.splice(i, 1); else if (i < 0) { it.ramp.push([+Math.max(.02, Math.min(.98, (q[0] - 12) / (w - 24))).toFixed(3), +sp(q[1]).toFixed(2)]); it.ramp.sort((a, b) => a[0] - b[0]); } }, "Ramp point"); };
}
function elInsp(box, it) {
  const t = elT(it), sl = (l, p, a, b, s) => `<div class="row"><label>${l}</label><input type="range" data-pr="${p}" min="${a}" max="${b}" step="${s}" value="${val(it, p, t, PROPS[p])}"><span class="v">${+val(it, p, t, PROPS[p]).toFixed(2)}</span></div>`;
  box.innerHTML = `<h3>${hideI(it) >= 0 ? "Hidden spot" : isFxLayer(it) ? "Effect layer" : "Element"} · ${elLen(it).toFixed(2)} s</h3>` + (isFxLayer(it) ? hideI(it) >= 0 ? "" : `<div class="note">Changes the whole picture under it while it's on screen.</div>` : `<div class="note" style="word-break:break-all">${esc(it.src)}</div>` + sl("size", "w", .02, 3, .005) + sl("turn", "rot", -360, 360, 1) + sl("opacity", "op", 0, 1, .01) + (wigOf(find(ED.bg, T)) || it.sway != null ? `<div class="row"><label>moves with the wiggle</label><input type="range" id="eSway" min="0" max="1" step=".01" value="${it.sway ?? (it.src === "@shape" ? 1 : 0)}"><span class="v">${it.sway ?? (it.src === "@shape" ? 1 : 0)}</span></div>` : "") +
    `<div class="row"><div class="seg"><button id="eFill">Fill frame</button><button id="eMid">Centre</button><button id="eFlip" class="${it.flip ? "on" : ""}">Flip</button><button id="eUnder" class="${it.under ? "on" : ""}">Behind you</button><button id="eDup">Copy</button>${it.tx ? `<button id="eTx" class="big">Edit text effect</button>` : ""}</div></div><div class="row"><label>blend</label><select id="eBlend">${["normal", "screen", "multiply", "overlay", "add"].map(x => `<option ${(it.blend || "normal") === x ? "selected" : ""}>${x}</option>`).join("")}</select></div><div class="row"><label>credit</label><input type="text" id="eCred" value="${esc(it.credit || "")}"></div>`) + fxUI(it) + (isFxLayer(it) ? "" : keyRow(it)) + (isVid(it.src) ? speedUI(it) : "");
  box.querySelectorAll("[data-pr]").forEach(s => { s.oninput = () => { if (!s.u) { s.u = 1; UNDO.push(JSON.stringify(ED)); REDO.length = 0; } setProp(it, s.dataset.pr, +s.value); s.nextElementSibling.textContent = +(+s.value).toFixed(2); dirty = true; REDRAW = 1; }; s.onchange = () => { s.u = 0; autosave(); renderTL(); renderInsp(); }; });
  if ($("eSway")) { const s = $("eSway"); s.oninput = () => { if (!s.u) { s.u = 1; UNDO.push(JSON.stringify(ED)); REDO.length = 0; } it.sway = +s.value; s.nextElementSibling.textContent = s.value; dirty = true; REDRAW = 1; }; s.onchange = () => { s.u = 0; autosave(); }; }
  smartUI(box, it, false); wireFx(it, box); if (isVid(it.src)) wireSpeed(it, box); if (isFxLayer(it)) return; wireKeys(it, box);
  $("eFill").onclick = () => change(() => { const ar = AR[it.id] || 1; setProp(it, "w", Math.max(1, H / W * ar)); setProp(it, "x", .5); setProp(it, "y", .5); setProp(it, "rot", 0); }, "Fills the frame"); $("eMid").onclick = () => change(() => { setProp(it, "x", .5); setProp(it, "y", .5); }, "Centred");
  $("eFlip").onclick = () => change(() => { it.flip = !it.flip; if (!it.flip) delete it.flip; }, "Flipped"); $("eUnder").onclick = () => change(() => { it.under = !it.under; if (!it.under) delete it.under; }, it.under ? "In front of you" : "Behind you"); $("eBlend").onchange = e => change(() => { it.blend = e.target.value; if (it.blend === "normal") delete it.blend; }, "Blend"); $("eCred").onchange = e => change(() => { it.credit = e.target.value.trim(); }, "Credit");
  if ($("eTx")) $("eTx").onclick = () => textElement(it); $("eDup").onclick = () => change(() => { const c = { ...JSON.parse(JSON.stringify(it)), id: newId(), x: +((it.x ?? .5) + .05).toFixed(3) }; OVER().push(c); freeRow(c); SEL = { kind: "el", i: OVER().length - 1 }; }, "Copied");
}
function bgExtras(box, it, i) {   // added under a background's own panel
  const d = document.createElement("div"), tr = it.tr, F = tr && FX.by[tr.id];
  d.innerHTML = (i > 0 ? `<h3 style="margin-top:14px">Transition into this picture</h3><div class="row"><button id="trPick" style="flex:1" class="${F ? "on" : ""}">${F ? F.name : "None: hard cut"}</button>${F ? `<button id="trDel">✕</button>` : ""}</div>` + (F ? [{ key: "@d", label: "length (s)", min: .08, max: F.id === "tileflow" ? 8 : 2, def: .4 }, ...F.params].map(q => { const v = q.key === "@d" ? tr.d || .4 : tr.v?.[q.key] ?? q.def; return `<div class="row"><label>${q.label}</label><input type="range" data-trp="${q.key}" min="${q.min}" max="${q.max}" step="${(q.max - q.min) / 200}" value="${v}"><span class="v">${+v.toFixed(2)}</span></div>`; }).join("") + `<div class="row"><button id="trPlay">Play it</button><button id="trAll">Use on every cut</button></div>` : "") : "") + fxUI(it) + (isVid(it.src) ? speedUI(it) : "") + (["camera", "black"].includes(it.src) ? "" : `<div class="row"><button id="bgEl">Copy to Elements (move it freely)</button></div>`);
  box.appendChild(d); smartUI(d, it, true); wireFx(it, d); if (isVid(it.src)) wireSpeed(it, d); if ($("bgEl")) $("bgEl").onclick = () => addElement(JSON.stringify({ name: it.src, url: it.url, credit: it.credit }), it.s, { e: it.e, in: it.in || 0 }); if (!$("trPick")) return;
  const pv = () => { seek(SRC(Math.max(0, OUT(it.s) - .6))); play(); setTimeout(() => playing && pause(), 1500); };
  $("trPick").onclick = () => fxPicker("tr", tr?.id, id => { change(() => { it.tr = { id, d: tr?.d || .4 }; }, "Transition: " + FX.by[id].name); pv(); }); if (!F) return; $("trDel").onclick = () => change(() => { delete it.tr; }, "Hard cut"); $("trPlay").onclick = pv; $("trAll").onclick = () => change(() => { ED.bg.forEach((b, j) => { if (j) b.tr = JSON.parse(JSON.stringify(tr)); }); }, "On every cut");
  d.querySelectorAll("[data-trp]").forEach(s => { s.oninput = () => { if (!s.u) { s.u = 1; UNDO.push(JSON.stringify(ED)); } if (s.dataset.trp === "@d") tr.d = +(+s.value).toFixed(2); else (tr.v = tr.v || {})[s.dataset.trp] = +(+s.value).toFixed(3); s.nextElementSibling.textContent = +(+s.value).toFixed(2); dirty = true; REDRAW = 1; }; s.onchange = () => { s.u = 0; autosave(); }; });
}
// ---------------------------------------------------------------- buttons
$("addfx").onclick = () => fxPicker("fx", null, id => addElement("@fx", T, { fx: [{ id }] })); $("magnet").onclick = () => { MAGNET = !MAGNET; LS.set("studio-magnet", MAGNET); $("magnet").classList.toggle("on", MAGNET); msg(MAGNET ? "Snapping on (hold Alt to skip it)" : "Snapping off"); }; $("magnet").classList.toggle("on", MAGNET);
