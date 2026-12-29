"use strict";
// GL: runs effects.glsl in the browser on the graphics card. One hidden canvas, programs compiled the first time each is used.
const FX = { list: [], by: {} };
const glCv = document.createElement("canvas"); let HELD = null, HELDM = null, GL = null, TEXA, TEXB, TEXM, TEXF = [], FBO = [], PROG = {}, COMMON = "";
function parseFx(src) {
  const parts = src.split(/^\/\/@(?=common| )/m).slice(1), out = [];
  for (const s of parts) { const nl = s.indexOf("\n"), head = s.slice(0, nl).trim(); if (head === "common") { COMMON = s.slice(nl); continue; }
    const [id, name, kind, group, tex] = head.split("|").map(x => x.trim()), P = [];
    const code = s.slice(nl + 1).split("\n").filter(l => { const m = /^\/\/@p (.+)/.exec(l); if (!m) return true; const [key, label, min, max, def] = m[1].split("|").map(x => x.trim()); P.push({ key, label, min: +min, max: +max, def: +def }); return false; }).join("\n");
    out.push({ id, name, kind, group, params: P, code, ...(tex ? { tex } : {}) });
    for (const m of s.matchAll(/^\/\/@v (.+)$/gm)) { const [vid, vn, set] = m[1].split("|").map(x => x.trim()), [k, v] = set.split("="); out.push({ id: vid, name: vn, kind, group, code, params: P.map(q => q.key === k ? { ...q, def: +v } : q), ...(tex ? { tex } : {}) }); } }   // the same effect under its own name, starting on another setting
  return out;
}
const fragOf = f => `#version 300 es\nprecision highp float; precision highp int; in vec2 vuv; out vec4 outc; uniform sampler2D ta, tb, tm; uniform vec2 res; uniform float t, L, p, asp, hasm;\n${f.params.map(q => `uniform float ${q.key};`).join(" ")}\nvec4 A(vec2 u) { return texture(ta, u); }\nvec4 B(vec2 u) { return texture(tb, u); }\nfloat Qm(vec2 u, vec2 o) { vec2 e = .75 / vec2(textureSize(tm, 0)); return texture(tm, clamp(u * .5, e, .5 - e) + o).g; }\nvec2 M(vec2 u) { if (hasm > 1.5 && hasm < 2.5) { u = clamp(u, vec2(.002), vec2(.998)); return vec2(texture(tm, vec2(u.x * .5, u.y)).g, texture(tm, vec2(.5 + u.x * .5, u.y)).g); } return vec2(Qm(u, vec2(0.)), Qm(u, vec2(.5, 0.))); }\nfloat Nb(vec2 u) { return Qm(u, vec2(.5)); }\nvec3 P(vec2 u) { vec2 e = .75 / vec2(textureSize(tm, 0)); return texture(tm, clamp(u * .5, e, .5 - e) + vec2(0., .5)).rgb; }\n${COMMON}\n${f.code}\nvoid main() { outc = clamp(run(vuv), 0., 1.); }`;
const VERT = "#version 300 es\nin vec2 q; out vec2 vuv; uniform float flip; void main() { vuv = vec2(q.x * .5 + .5, .5 - q.y * .5 * flip); gl_Position = vec4(q, 0, 1); }";
async function loadFx(url) { FX.list = parseFx(await (await fetch(url, { cache: "no-cache" })).text()); for (const f of FX.list) { FX.by[f.id] = f; if (f.tex) { const im = new Image(); im.onload = () => { f.img = im; REDRAW = 1; }; if (f.tex[0] === "@") privTex(f.tex.slice(1)).then(u => { if (u) im.src = u; }); else im.src = f.tex; } } }
// an effect's own picture that is not public: it sits next to the project media (studio-media/_shared) and comes in with your key
async function privTex(n) { for (let k = 0; k < 60; k++) { try { if (typeof ED !== "undefined" && ED) { if (BASE) return BASE + "/../" + n; const sha = TREE["_shared/" + n]; if (sha) { const c = await caches.open("reel-studio"), key = "https://studio.cache/" + sha; let r = await c.match(key); if (!r) { const g = await gh(`contents/_shared/${n}?ref=${ED.media.branch}`, { headers: { Accept: "application/vnd.github.raw" } }); if (!g.ok) return null; await c.put(key, new Response(await g.blob())); r = await c.match(key); } return URL.createObjectURL(await r.blob()); } if (Object.keys(TREE).length) return null; } } catch (e) {} await new Promise(r => setTimeout(r, 1000)); } return null; }
function glInit() {
  GL = glCv.getContext("webgl2", { premultipliedAlpha: false, alpha: true, antialias: false, preserveDrawingBuffer: true }); if (!GL) return false;
  const b = GL.createBuffer(); GL.bindBuffer(GL.ARRAY_BUFFER, b); GL.bufferData(GL.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), GL.STATIC_DRAW);
  const tex = () => { const x = GL.createTexture(); GL.bindTexture(GL.TEXTURE_2D, x); for (const [k, v] of [[GL.TEXTURE_MIN_FILTER, GL.LINEAR], [GL.TEXTURE_MAG_FILTER, GL.LINEAR], [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE], [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE]]) GL.texParameteri(GL.TEXTURE_2D, k, v); return x; };
  TEXA = tex(); TEXB = tex(); TEXM = tex(); HELDM = null; TEXF = [tex(), tex()]; FBO = [GL.createFramebuffer(), GL.createFramebuffer()];
  glCv.addEventListener("webglcontextlost", e => { e.preventDefault(); GL = null; PROG = {}; HELD = null; KEPT.clear(); }); return true;
}
const COPYFX = { id: "@copy", params: [], code: "vec4 run(vec2 uv) { return A(uv); }" };
function prog(f) {
  if (PROG[f.id] !== undefined) return PROG[f.id];
  const mkS = (ty, s) => { const x = GL.createShader(ty); GL.shaderSource(x, s); GL.compileShader(x); if (!GL.getShaderParameter(x, GL.COMPILE_STATUS)) throw new Error(f.id + ": " + GL.getShaderInfoLog(x)); return x; };
  try { const P = GL.createProgram(); GL.attachShader(P, mkS(GL.VERTEX_SHADER, VERT)); GL.attachShader(P, mkS(GL.FRAGMENT_SHADER, fragOf(f))); GL.bindAttribLocation(P, 0, "q"); GL.linkProgram(P);
    if (!GL.getProgramParameter(P, GL.LINK_STATUS)) throw new Error(GL.getProgramInfoLog(P)); const u = {}; for (const n of ["ta", "tb", "tm", "hasm", "res", "t", "L", "p", "asp", "flip", ...f.params.map(q => q.key)]) u[n] = GL.getUniformLocation(P, n); return PROG[f.id] = { P, u }; }
  catch (e) { console.error("effect", e.message); return PROG[f.id] = null; }
}
function upload(tx, src) { GL.bindTexture(GL.TEXTURE_2D, tx); GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA, GL.RGBA, GL.UNSIGNED_BYTE, src); }
// steps = [{f, v: {slider values}, t, L, p}]. a (and b, for a transition) are canvases, w x h. Returns the hidden canvas with the result.
// a wiggling photo has only 4 different views: each is drawn once and kept (sig = which picture it is; null = it moves, so nothing is kept)
const KEPT = new Map(); const keptDrop = n => { while (KEPT.size > n) { const [k, x] = KEPT.entries().next().value; GL?.deleteTexture(x.t); GL?.deleteFramebuffer(x.f); KEPT.delete(k); } };
function wigKey(s, sig, w, h, m) { const v = q => s.v?.[q] ?? s.f.params.find(p => p.key === q).def; if (v("snap") < .5) return null; const f = (s.t * v("speed") + 1e-3) % 1, k = v("snap") < 1.5 ? Math.abs(Math.floor(f * 6) - 3) : f < .5 ? 1 : 0; return [sig, w, h, m ? m.sig + m.ver : "-", k, ...s.f.params.map(p => v(p.key))].join("|"); }
function runFx(steps, a, b, w, h, m, sig) {   // m = the picture's map (maps.js): nearness | subject
  if (!GL && !glInit()) return a; steps = steps.filter(s => s.f && prog(s.f)); if (!steps.length) return a;
  if (glCv.width !== w || glCv.height !== h) { glCv.width = w; glCv.height = h; for (let i = 0; i < 2; i++) { GL.bindTexture(GL.TEXTURE_2D, TEXF[i]); GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA, w, h, 0, GL.RGBA, GL.UNSIGNED_BYTE, null); GL.bindFramebuffer(GL.FRAMEBUFFER, FBO[i]); GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, TEXF[i], 0); } }
  const wk = sig && !b && steps[0].f.id === "wiggle" ? wigKey(steps[0], sig, w, h, m) : null; let kept = wk && KEPT.get(wk);
  if (!kept) upload(TEXA, a); if (b) { upload(TEXB, b); HELD = null; } else { const f = steps.find(s => s.f.img); if (f && HELD !== f.f.id) { upload(TEXB, f.f.img); HELD = f.f.id; } }   // an effect's own picture (the static) goes up once and stays
  if (m && HELDM !== m.sig + m.ver) { upload(TEXM, m); HELDM = m.sig + m.ver; }
  GL.viewport(0, 0, w, h); GL.disable(GL.BLEND); GL.enableVertexAttribArray(0); GL.vertexAttribPointer(0, 2, GL.FLOAT, false, 0, 0);
  function one(s, src, fbo, flip) { const { P, u } = prog(s.f); GL.useProgram(P); GL.bindFramebuffer(GL.FRAMEBUFFER, fbo);
    if (!b && s.f.img && HELD !== s.f.id) { GL.activeTexture(GL.TEXTURE1); upload(TEXB, s.f.img); HELD = s.f.id; }   // two effects in a row with a picture each
    GL.activeTexture(GL.TEXTURE0); GL.bindTexture(GL.TEXTURE_2D, src); GL.uniform1i(u.ta, 0); GL.activeTexture(GL.TEXTURE1); GL.bindTexture(GL.TEXTURE_2D, TEXB); GL.uniform1i(u.tb, 1); GL.activeTexture(GL.TEXTURE2); GL.bindTexture(GL.TEXTURE_2D, TEXM); GL.uniform1i(u.tm, 2); GL.uniform1f(u.hasm, m ? (m.quad ? (m.live ? 3 : 1) : 2) : 0); GL.activeTexture(GL.TEXTURE0);
    GL.uniform2f(u.res, w, h); GL.uniform1f(u.asp, w / h); GL.uniform1f(u.t, s.t || 0); GL.uniform1f(u.L, s.L || 1); GL.uniform1f(u.p, s.p || 0); GL.uniform1f(u.flip, flip);
    for (const q of s.f.params) GL.uniform1f(u[q.key], s.v?.[q.key] ?? q.def); GL.drawArrays(GL.TRIANGLES, 0, 3); }
  let src = TEXA;
  if (wk) { if (!kept) { keptDrop(11); const t = GL.createTexture(), f = GL.createFramebuffer(); GL.activeTexture(GL.TEXTURE0); GL.bindTexture(GL.TEXTURE_2D, t); for (const [k, v] of [[GL.TEXTURE_MIN_FILTER, GL.LINEAR], [GL.TEXTURE_MAG_FILTER, GL.LINEAR], [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE], [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE]]) GL.texParameteri(GL.TEXTURE_2D, k, v); GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA, w, h, 0, GL.RGBA, GL.UNSIGNED_BYTE, null); GL.bindFramebuffer(GL.FRAMEBUFFER, f); GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, t, 0); KEPT.set(wk, kept = { t, f, fresh: 1 }); }
    if (kept.fresh) { one(steps[0], src, kept.f, -1); kept.fresh = 0; } src = kept.t; steps = steps.slice(1); if (!steps.length) steps = [{ f: COPYFX, v: {}, t: 0 }]; }
  steps.forEach((s, i) => { const last = i === steps.length - 1; one(s, src, last ? null : FBO[i % 2], last ? 1 : -1); src = TEXF[i % 2]; });
  return glCv;
}

// ---------------------------------------------------------------- your camera looks + finishes as effects: a hidden cam/host.html does the work
const LOOK = { w: null, f: null, n: 0, bad: 0 };
const LOOK_P = [{ key: "amount", label: "Strength", min: 0, max: 1, def: 1 }], LOOK_CAM = [...LOOK_P, { key: "night", label: "Night", min: 0, max: 1, def: 0 }];
function lookList(L, F) { for (const [pre, names, group] of [["cam", L, "Your camera looks"], ["fin", F, "Your finishes"]]) for (const n of names) { const id = pre + ":" + n; if (!FX.by[id]) FX.list.push(FX.by[id] = { id, name: n, kind: "fx", group, look: 1, params: pre === "cam" ? LOOK_CAM : LOOK_P, code: "" }); } }
function lookHost() {   // started the first time a look is needed, so a project without looks never loads it
  if (LOOK.f) return; LOOK.f = document.createElement("iframe"); LOOK.f.style.cssText = "position:fixed;left:-3000px;top:0;width:300px;height:300px;border:0"; LOOK.f.src = "../cam/host.html"; document.body.appendChild(LOOK.f);
  const chk = () => { const w = LOOK.f.contentWindow; if (w && w.look && w.look.ready) { LOOK.w = w; lookList(w.look.list(), w.look.finishes()); REDRAW = 1; } else setTimeout(chk, 120); }; LOOK.f.onload = chk;
}
const CH = [document.createElement("canvas"), document.createElement("canvas")], CHX = CH.map(c => c.getContext("2d"));
const keepOn = (i, src, w, h) => { const c = CH[i]; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } CHX[i].globalCompositeOperation = "copy"; CHX[i].drawImage(src, 0, 0, w, h); CHX[i].globalCompositeOperation = "source-over"; return c; };
function runChain(steps, a, b, w, h, m, sig) {   // effects in order, whichever engine each one needs
  if (!steps.some(s => s.f.look)) return runFx(steps, a, b, w, h, m, sig);
  let cur = a, run = []; const flush = () => { if (run.length) { cur = keepOn(0, runFx(run, cur, null, w, h, m), w, h); run = []; } };
  for (const s of steps) { if (!s.f.look) { run.push(s); continue; } flush(); if (!LOOK.w) { lookHost(); continue; }
    const alpha = keepOn(1, cur, w, h), o = LOOK.w.look.run(alpha, s.f.id, 1 + s.t, w, h, { amount: s.v?.amount ?? 1, ev: s.v?.night > .5 ? 3 : 12 }); cur = keepOn(0, o, w, h); CHX[0].globalCompositeOperation = "destination-in"; CHX[0].drawImage(alpha, 0, 0); CHX[0].globalCompositeOperation = "source-over"; }
  flush(); return cur;
}
// ---------------------------------------------------------------- see-through clips: "<name>.cut.mp4" = colour (times alpha) on the left half, alpha as grey on the right
const isCut = n => /\.cut\.mp4$/i.test(n); 
const UNPACK_FS = `void main(){ vec3 c = texture(uT, vec2(clamp(v.x * .5, 0., .4995), v.y)).rgb; float a = texture(uT, vec2(clamp(.5 + v.x * .5, .5005, 1.), v.y)).g; a = a < .02 ? 0. : a; o = vec4(min(c, vec3(a)), a); }`;
const UNPS = new Map();   // one small helper per clip size (a handful at most; the oldest goes)
function unpack(v, w, h) { const k = w + "x" + h; let u = UNPS.get(k); if (!u) { if (UNPS.size > 3) { const [k0, u0] = UNPS.entries().next().value; u0.c.getContext("webgl2").getExtension("WEBGL_lose_context")?.loseContext(); UNPS.delete(k0); } UNPS.set(k, u = glPass(w, h, UNPACK_FS)); } u.run(v, null); return u.c; }
