"use strict";
// GL: runs effects.glsl in the browser on the graphics card. One hidden canvas, programs compiled the first time each is used.
const FX = { list: [], by: {} };
const glCv = document.createElement("canvas"); let GL = null, TEXA, TEXB, TEXF = [], FBO = [], PROG = {}, COMMON = "";
function parseFx(src) {
  const parts = src.split(/^\/\/@(?=common| )/m).slice(1), out = [];
  for (const s of parts) { const nl = s.indexOf("\n"), head = s.slice(0, nl).trim(); if (head === "common") { COMMON = s.slice(nl); continue; }
    const [id, name, kind, group] = head.split("|").map(x => x.trim()), P = [];
    const code = s.slice(nl + 1).split("\n").filter(l => { const m = /^\/\/@p (.+)/.exec(l); if (!m) return true; const [key, label, min, max, def] = m[1].split("|").map(x => x.trim()); P.push({ key, label, min: +min, max: +max, def: +def }); return false; }).join("\n");
    out.push({ id, name, kind, group, params: P, code }); }
  return out;
}
const fragOf = f => `#version 300 es\nprecision highp float; precision highp int; in vec2 vuv; out vec4 outc; uniform sampler2D ta, tb; uniform vec2 res; uniform float t, L, p, asp;\n${f.params.map(q => `uniform float ${q.key};`).join(" ")}\nvec4 A(vec2 u) { return texture(ta, u); }\nvec4 B(vec2 u) { return texture(tb, u); }\n${COMMON}\n${f.code}\nvoid main() { outc = clamp(run(vuv), 0., 1.); }`;
const VERT = "#version 300 es\nin vec2 q; out vec2 vuv; uniform float flip; void main() { vuv = vec2(q.x * .5 + .5, .5 - q.y * .5 * flip); gl_Position = vec4(q, 0, 1); }";
async function loadFx(url) { FX.list = parseFx(await (await fetch(url, { cache: "no-cache" })).text()); for (const f of FX.list) FX.by[f.id] = f; }
function glInit() {
  GL = glCv.getContext("webgl2", { premultipliedAlpha: false, alpha: true, antialias: false, preserveDrawingBuffer: true }); if (!GL) return false;
  const b = GL.createBuffer(); GL.bindBuffer(GL.ARRAY_BUFFER, b); GL.bufferData(GL.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), GL.STATIC_DRAW);
  const tex = () => { const x = GL.createTexture(); GL.bindTexture(GL.TEXTURE_2D, x); for (const [k, v] of [[GL.TEXTURE_MIN_FILTER, GL.LINEAR], [GL.TEXTURE_MAG_FILTER, GL.LINEAR], [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE], [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE]]) GL.texParameteri(GL.TEXTURE_2D, k, v); return x; };
  TEXA = tex(); TEXB = tex(); TEXF = [tex(), tex()]; FBO = [GL.createFramebuffer(), GL.createFramebuffer()];
  glCv.addEventListener("webglcontextlost", e => { e.preventDefault(); GL = null; PROG = {}; }); return true;
}
function prog(f) {
  if (PROG[f.id] !== undefined) return PROG[f.id];
  const mkS = (ty, s) => { const x = GL.createShader(ty); GL.shaderSource(x, s); GL.compileShader(x); if (!GL.getShaderParameter(x, GL.COMPILE_STATUS)) throw new Error(f.id + ": " + GL.getShaderInfoLog(x)); return x; };
  try { const P = GL.createProgram(); GL.attachShader(P, mkS(GL.VERTEX_SHADER, VERT)); GL.attachShader(P, mkS(GL.FRAGMENT_SHADER, fragOf(f))); GL.bindAttribLocation(P, 0, "q"); GL.linkProgram(P);
    if (!GL.getProgramParameter(P, GL.LINK_STATUS)) throw new Error(GL.getProgramInfoLog(P)); const u = {}; for (const n of ["ta", "tb", "res", "t", "L", "p", "asp", "flip", ...f.params.map(q => q.key)]) u[n] = GL.getUniformLocation(P, n); return PROG[f.id] = { P, u }; }
  catch (e) { console.error("effect", e.message); return PROG[f.id] = null; }
}
function upload(tx, src) { GL.bindTexture(GL.TEXTURE_2D, tx); GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA, GL.RGBA, GL.UNSIGNED_BYTE, src); }
// steps = [{f, v: {slider values}, t, L, p}]. a (and b, for a transition) are canvases, w x h. Returns the hidden canvas with the result.
function runFx(steps, a, b, w, h) {
  if (!GL && !glInit()) return a; steps = steps.filter(s => s.f && prog(s.f)); if (!steps.length) return a;
  if (glCv.width !== w || glCv.height !== h) { glCv.width = w; glCv.height = h; for (let i = 0; i < 2; i++) { GL.bindTexture(GL.TEXTURE_2D, TEXF[i]); GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA, w, h, 0, GL.RGBA, GL.UNSIGNED_BYTE, null); GL.bindFramebuffer(GL.FRAMEBUFFER, FBO[i]); GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, TEXF[i], 0); } }
  upload(TEXA, a); if (b) upload(TEXB, b); GL.viewport(0, 0, w, h); GL.disable(GL.BLEND); GL.enableVertexAttribArray(0); GL.vertexAttribPointer(0, 2, GL.FLOAT, false, 0, 0);
  let src = TEXA;
  steps.forEach((s, i) => { const { P, u } = prog(s.f), last = i === steps.length - 1; GL.useProgram(P); GL.bindFramebuffer(GL.FRAMEBUFFER, last ? null : FBO[i % 2]);
    GL.activeTexture(GL.TEXTURE0); GL.bindTexture(GL.TEXTURE_2D, src); GL.uniform1i(u.ta, 0); GL.activeTexture(GL.TEXTURE1); GL.bindTexture(GL.TEXTURE_2D, TEXB); GL.uniform1i(u.tb, 1); GL.activeTexture(GL.TEXTURE0);
    GL.uniform2f(u.res, w, h); GL.uniform1f(u.asp, w / h); GL.uniform1f(u.t, s.t || 0); GL.uniform1f(u.L, s.L || 1); GL.uniform1f(u.p, s.p || 0); GL.uniform1f(u.flip, last ? 1 : -1);
    for (const q of s.f.params) GL.uniform1f(u[q.key], s.v?.[q.key] ?? q.def); GL.drawArrays(GL.TRIANGLES, 0, 3); src = TEXF[i % 2]; });
  return glCv;
}
