// SYMBIOZE cam, app mode. Loaded only inside the Android app (which injects `symbioze`, an origin-locked message port).
// The page keeps all the logic (interface + camera models in optics.js); the native core does the pixels:
//   - RecEngine has the same interface as the WebGL Engine, but records every pass (shader + uniforms + inputs + target)
//     instead of drawing. Once per frame the list goes to the app, which runs it on every camera frame on its GPU thread.
//   - a stand-in for Chrome's camera track turns zoom / exposure / focus / torch into native camera commands.
// Shaders are sent once (by id); textures are named references: "c" camera, "tN" per-frame pool, "rN" persistent,
// "a:<path>" image asset, "d:<name>" float data, null = empty.
"use strict";
const NATIVE = window.symbioze ? (() => {
  const port = window.symbioze;
  const N = { ready: false, cw: 1440, ch: 1920, caps: null, stats: { fps: 0, ms: 0 }, handlers: {} };
  N.send = o => port.postMessage(JSON.stringify(o));
  port.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; }
    if (m.type === "caps") { N.caps = m; N.cw = m.camW; N.ch = m.camH; N.ready = true; }
    if (m.type === "stats") N.stats = m;
    if (m.type === "expo") N.expo = m;
    if (m.type === "probe") N.probe = { k: m.k, w: m.w, h: m.h, t: Date.now() };   // dark probe frame (16x shorter exposure) is on the GPU as texture "probe"
    if (m.type === "probeCaps") N.probeCaps = m;
    if (m.type === "depthGrid") { N.depth = m; N.depthStatus = m.status; }   // live depth from the app (32x32 grid for tap-to-focus)
    if (m.type === "depth") N.depthStatus = m.status;
    if (m.type === "lookError") { N.lookErr = m.error; N.lookErrT = Date.now(); }   // a look failed in the app: it showed the plain camera instead
    if (m.type === "crashed") { N.crashed = m.error; if (typeof msg === "function") msg("The app crashed last time: " + m.error.split("\n")[0], 9000); }   // the camera's ISO and shutter time: how bright the scene really is
    (N.handlers[m.type] || []).forEach(f => f(m)); };
  N.on = (t, f) => (N.handlers[t] = N.handlers[t] || []).push(f);
  N.once = t => new Promise(r => { const f = m => { N.handlers[t] = N.handlers[t].filter(x => x !== f); r(m); }; N.on(t, f); });
  return N;
})() : null;

class RecEngine {
  constructor(canvas) {
    this.cv = canvas; this.gl = null; this.progIds = new Map(); this.newProgs = {}; this.pool = []; this.nRt = 0;
    this.rts = {}; this.freed = []; this.datas = {}; this.w = 0; this.h = 0; this.scale = 1; this.time = 0; this.cmds = [];
    this.transparent = false; this.cam = { k: "c" };
  }
  // ---- recording ----
  prog(frag) { let id = this.progIds.get(frag); if (!id) { id = "p" + this.progIds.size; this.progIds.set(frag, id); this.newProgs[id] = HEADER + frag; } return id; }
  ref(v) { return v && v.k ? v.k : null; }
  run(frag, uniforms = {}, target = "tmp", scale = 1) {
    const out = target === "tmp" ? this.tmp(scale) : target, u = {};
    for (const [n, v] of Object.entries(uniforms)) {
      if (v === undefined) continue;
      if (v === null || (typeof v === "object" && v.k)) u[n] = this.ref(v);
      else if (typeof v === "boolean") u[n] = v ? 1 : 0;
      else if (typeof v === "number") u[n] = v;
      else u[n] = Array.from(v);
    }
    this.cmds.push({ p: this.prog(frag), u, o: out ? out.k : null });
    return out;
  }
  tmp(scale = 1) {
    const [w, h] = Array.isArray(scale) ? scale.map(v => Math.max(1, Math.round(v))) : [Math.max(1, Math.round(this.w * scale)), Math.max(1, Math.round(this.h * scale))];   // [w, h] = explicit size
    let r = this.pool.find(x => !x.busy && x.w === w && x.h === h);
    if (!r) { r = { k: "t" + this.pool.length, w, h }; this.pool.push(r); }
    r.busy = true; return r;
  }
  rt(w, h, fmt = "16F") { const r = { k: "r" + (this.nRt++), w, h, fmt }; this.rts[r.k] = [w, h, fmt]; return r; }
  freeRT(r) { if (r && this.rts[r.k]) { delete this.rts[r.k]; this.freed.push(r.k); } }
  imageTex(path) { return { k: "a:" + new URL(path, location.href).href }; }
  dataTex(name, w, h, arr) { this.datas[name] = { w, h, v: Array.from(arr), sent: false }; return { k: "d:" + name }; }
  snap(r) { this.cmds.push({ snap: r.k }); }      // copy the camera frame into a persistent target (double exposure)
  freeAll() { this.pool.forEach(r => r.busy = false); }
  dropPool() { this.pool = []; }                 // new size: ids restart at t0, the app resizes or frees its copies
  params() {}
  blur(src, radius, dir = null, scale = 1) {     // identical to Engine.blur
    if (radius <= 0.01) return src;
    // Wide blurs work on a smaller copy: halve the picture step by step (each step averages 2x2 pixels, so nothing
    // sparkles or aliases), blur there with a short kernel, and let the next pass scale it back up. This is how real-time
    // engines do bloom and glow; the result looks the same because blurred light has no fine detail left to lose.
    let s = scale; while (radius * s > 6 && s > 1 / 16) s /= 2;
    let a = src;
    for (let d = scale / 2; d >= s; d /= 2) a = this.run(`void main(){ o=texture(uA,vUv); }`, { uA: a }, "tmp", d);
    const f = `uniform vec2 uDir; uniform float uR;
      void main(){ float sig=max(uR/2.,.5); int n=int(ceil(uR*1.5+1.)); vec4 acc=vec4(0); float wsum=0.;
        for(int i=0;i<=40;i++){ if(i>2*n) break; float x=float(i-n); float w=exp(-x*x/(2.*sig*sig));
          acc+=texture(uA,vUv+uDir*x/uRes)*w; wsum+=w; } o=acc/wsum; }`;
    if (!dir || dir[0]) a = this.run(f, { uA: a, uDir: [1, 0], uR: radius * (dir ? dir[0] : 1) * s }, "tmp", s);
    if (!dir || dir[1]) a = this.run(f, { uA: a, uDir: [0, 1], uR: radius * (dir ? dir[1] : 1) * s }, "tmp", s);
    return a;
  }
  // ---- one frame: everything recorded since begin() goes to the app ----
  begin() { this.cmds = []; }
  commit(kind, extra = {}) {
    const sizes = {}; for (const r of this.pool) sizes[r.k] = [r.w, r.h];
    const datas = {}; for (const [n, d] of Object.entries(this.datas)) if (!d.sent) { datas[n] = { w: d.w, h: d.h, v: d.v }; d.sent = true; }
    const ow = this.cv.width, oh = this.cv.height;
    NATIVE.send({ type: kind, w: this.w, h: this.h, ow, oh, time: this.time, scale: this.scale, progs: this.newProgs, sizes, rts: this.rts,
      free: this.freed, datas, cmds: this.cmds, ...extra });
    this.newProgs = {}; this.freed = [];
  }
}

// Chrome-like camera track backed by the native camera, so the page's zoom / exposure / focus / torch code runs unchanged
function nativeTrack(facing) {
  const caps = (NATIVE.caps || {})[facing === "user" ? "front" : "back"] || {};
  const st = { deviceId: "native-" + facing, facingMode: facing, zoom: 1, exposureCompensation: 0, exposureMode: "continuous", focusMode: "continuous",
    torch: false, processing: "phone",   // the phone's own noise reduction stays on: the looks add their own grain, raw sensor noise would double it
    width: NATIVE.cw, height: NATIVE.ch, frameRate: 30 };
  return {
    getCapabilities: () => ({ zoom: caps.zoom || { min: 1, max: 8, step: .1 }, exposureCompensation: caps.ev || { min: -2, max: 2, step: .1 },
      exposureMode: ["continuous", "manual"], focusMode: ["continuous", "single-shot"], torch: !!caps.torch, processing: ["sensor", "phone"],
      width: { max: NATIVE.cw }, height: { max: NATIVE.ch }, frameRate: { max: caps.maxFps || 60 } }),
    getSettings: () => ({ ...st }),
    applyConstraints: c => { const a = (c && c.advanced && c.advanced[0]) || c || {};
      for (const k of ["zoom", "exposureCompensation", "exposureMode", "focusMode", "torch", "processing", "pointsOfInterest"]) if (a[k] !== undefined) st[k] = a[k];
      const m = { type: "cam", facing, zoom: st.zoom, ev: st.exposureCompensation, torch: st.torch, aeLock: st.exposureMode === "manual",
        focus: a.pointsOfInterest ? { x: a.pointsOfInterest[0].x, y: a.pointsOfInterest[0].y } : (a.focusMode === "continuous" ? "auto" : undefined),
        processing: st.processing, fps: S.fps, probe: false };   // probe off: black flicker on build 28 (video test 7), until fixed
      NATIVE.send(m); return Promise.resolve(); },
    stop() {}
  };
}
