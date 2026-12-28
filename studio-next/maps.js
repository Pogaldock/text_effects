"use strict";
// PICTURE MAPS: how near every dot of a picture is, and where its subject is. Made here on this computer the first time an effect needs it
// (3D wiggle, Square by square), saved with the project, then read by the preview AND the final render (elements.py), so both look the same.
//   still:  <name>.map.jpg, two grey halves: nearness | subject        clip: its own see-through cut-out (people), nearness = subject
//   ED.maps[src] = { v: map file, off: seconds the map starts into the clip }
const needsMap = F => !!F && (F.map ??= /\bM\(/.test(F.code || ""));
const MAPQ = new Set(), MAPNO = new Set(), MAPC = new Map();
function mapSource(src, t) {   // the map as something drawable: {d, w (of one half), h, cut}
  const m = ED.maps && ED.maps[src]; if (!m) return null;
  const f = imgFrame(m.v, Math.max(0, t - (m.off || 0)), "map" + SLOT, 1); if (!f) return null; return isVid(m.v) ? { d: f.d, w: f.w, h: f.h, cut: true } : { d: f.d, w: f.w / 2, h: f.h };
}
function halves(key, s, w, h, place) {   // draws both halves the way the picture itself is placed
  let c = MAPC.get(key); if (!c) { if (MAPC.size > 5) MAPC.delete(MAPC.keys().next().value); c = document.createElement("canvas"); MAPC.set(key, c); } if (c.sig === key && !s.cut) return c; if (c.width !== w * 2 || c.height !== h) { c.width = w * 2; c.height = h; } const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, w * 2, h); g.imageSmoothingQuality = "high";
  for (const i of [0, 1]) { g.save(); g.beginPath(); g.rect(i * w, 0, w, h); g.clip(); g.translate(i * w, 0); if (s.cut) g.filter = "brightness(0) invert(1)"; place(g, (x, y, dw, dh) => s.cut ? g.drawImage(s.d, x, y, dw, dh) : g.drawImage(s.d, i * s.w, 0, s.w, s.h, x, y, dw, dh)); g.restore(); }
  c.sig = key; c.ver = (c.ver || 0) + 1; return c;
}
function mapBg(b) {
  if (!b || ["black", "camera"].includes(b.src)) return null; const t = b.ramp || b.rate ? (b.in || 0) + rampT(b, CLK(b.s, T), elLen(b)) : bgClock(b, T), s = mapSource(b.src, t); if (!s) { wantMap(b); return null; }
  const mode = b.crop ?? [.5, .5], iw = s.w, ih = s.h;
  return halves(["bg", b.src, JSON.stringify(mode), W, H, s.cut ? SLOT : ""].join("|"), s, W, H, (g, put) => {
    if (mode === "tile") { const th = ih * W / iw, n = Math.ceil(H / th); let y = -Math.floor((th * n - H) / 2); while (y < H) { put(0, y, W, th); y += th; } }
    else if (mode === "fit") { const h2 = ih * W / iw; put(0, Math.max(0, H * .3 - h2 / 2 + 100 * S), W, h2); }
    else if (mode === "rot90") { const [sw, sh] = cover(ih, iw); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2); put(-sh / 2, -sw / 2, sh, sw); }
    else { const [fx, fy] = mode, [sw, sh] = cover(iw, ih); put(-Math.min(Math.max(fx * sw - W / 2, 0), sw - W), -Math.min(Math.max(fy * sh - H / 2, 0), sh - H), sw, sh); } });
}
function mapEl(it, w, h) {
  const u = elT(it), t = (it.in || 0) + (isVid(it.src) ? rampT(it, u, elLen(it)) : 0), s = mapSource(it.src, t); if (!s) { wantMap(it); return null; } const c = it.crop || [0, 0, 0, 0], kw = w / (1 - c[0] - c[2]), kh = h / (1 - c[1] - c[3]);
  return halves(["el", it.src, c, w, h].join("|"), s, w, h, (g, put) => put(-c[0] * kw, -c[1] * kh, kw, kh));
}
function wantMap(it) { const n = it.src; if (n[0] === "@" || MAPQ.has(n) || MAPNO.has(n) || (ED.maps && ED.maps[n])) return; MAPQ.add(n); mapPump(); }
let PUMP = 0; function mapPump() { if (PUMP) return; PUMP = setTimeout(async () => { PUMP = 0; if (!MAPQ.size) return; if (BUSY || playing) { mapPump(); return; } const n = MAPQ.values().next().value, it = [...ED.bg, ...OVER()].find(x => x.src === n); if (it) { const ok = await makeMap(it); if (!ok) MAPNO.add(n); } MAPQ.delete(n); mapPump(); }, 400); }
function crisp(d, w, h, r) {   // a cliff in the map stays a cliff: near an edge every dot belongs to the front or to the back, never in between
  const pass = (a, sx, n, sy, m, max) => { const o = new Uint8Array(a.length); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let v = a[j * sy + i * sx]; for (let k = -r; k <= r; k++) { const q = a[j * sy + Math.max(0, Math.min(n - 1, i + k)) * sx]; if (max ? q > v : q < v) v = q; } o[j * sy + i * sx] = v; } return o; };
  const lo = pass(pass(d, 1, w, w, h, false), w, h, 1, w, false), hi = pass(pass(d, 1, w, w, h, true), w, h, 1, w, true), o = new Uint8Array(d.length); for (let i = 0; i < o.length; i++) o[i] = hi[i] - lo[i] > 25 ? (d[i] - lo[i] < hi[i] - d[i] ? lo[i] : hi[i]) : d[i]; return o;
}
const redOf = (c, w, h) => { const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4]; return o; };
const greyCv = (m, w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = new ImageData(w, h); for (let i = 0; i < w * h; i++) { x.data[i * 4] = x.data[i * 4 + 1] = x.data[i * 4 + 2] = m[i]; x.data[i * 4 + 3] = 255; } c.getContext("2d").putImageData(x, 0, 0); return c; };
function makeMap(it) { const src = it.src; return job(isVid(src) ? "Finding the person" : "Working out what's near and far", async (say, chk) => {
  const blob = await srcBlob(it), base = safeName(src.replace(/\.cut\.mp4$|\.\w+$/, "").slice(0, 60)), put = (v, off) => { (ED.maps = ED.maps || {})[src] = { v, ...(off ? { off } : {}) }; dirty = true; autosave(); REDRAW = 1; };
  if (isVid(src)) { if (isCut(src)) { put(src); return "ready"; } const dims = await durOf(blob), [a, b] = usedPart(it, dims[0]), r = await personClip(blob, dims, a, b, say, chk), n = base + ".map.cut.mp4"; saveFile(n, r.full, r.prev, r.thumb).catch(() => {}); put(n, a); return "ready"; }
  const C = await readPicture(new File([blob], src, { type: blob.type })), big = Math.max(C.width, C.height), k = Math.min(1, 1280 / big), w = Math.max(2, Math.round(C.width * k)), h = Math.max(2, Math.round(C.height * k)), dw = Math.max(1, Math.round(518 * C.width / big / 14)) * 14, dh = Math.max(1, Math.round(518 * C.height / big / 14)) * 14;
  say(.1, "how near everything is"); const near = await ml("depth", { px: pxOf(C, dw, dh), w: dw, h: dh }); chk(); say(.55, "where the subject is"); const sub = await ml("subject", { px: pxOf(C, 1024, 1024) }); chk();
  const big1 = sized(greyCv(near, dw, dh), 1, 1, 1); big1.width = w; big1.height = h; const g1 = big1.getContext("2d", { willReadFrequently: true }); g1.imageSmoothingQuality = "high"; g1.drawImage(greyCv(near, dw, dh), 0, 0, w, h);
  const o = document.createElement("canvas"); o.width = w * 2; o.height = h; const g = o.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(greyCv(crisp(redOf(big1, w, h), w, h, Math.max(3, Math.round(Math.max(w, h) / 220))), w, h), 0, 0); g.drawImage(greyCv(sub, 1024, 1024), w, 0, w, h);
  const n = base + ".map.jpg", full = await bytes(await toBlob(o, "image/jpeg", .93)); saveFile(n, full).catch(() => {}); put(n); return "ready"; }); }
