// Text Effects engine: WebGL2, every effect is a shader plugin.
// Layers every effect can use: uText (all lines laid out), uWords (each line alone, texture array),
// uSDF (signed distance to the letter edges, in pixels, negative inside), uPrev (last output frame).
"use strict";
const FX = { list: [], byId: {} };
FX.register = def => { FX.list.push(def); FX.byId[def.id] = def; };

const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform vec2 uRes; uniform float uTime, uP, uSeed, uTransparent, uWordCount, uScale;
uniform vec3 uInk; uniform vec3 uBg;
uniform sampler2D uText, uSDF, uPrev, uA, uB, uC;
uniform sampler2DArray uWords;
uniform vec4 uBox; // text bounds in uv: x0,y0,x1,y1
in vec2 vUv; out vec4 o;
#define PI 3.14159265
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float hash1(float n){return fract(sin(n)*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
vec2 curl(vec2 p){float e=.01;float n1=fbm(p+vec2(0,e)),n2=fbm(p-vec2(0,e)),n3=fbm(p+vec2(e,0)),n4=fbm(p-vec2(e,0));return vec2(n1-n2,-(n3-n4))/(2.*e);}
vec3 inferno(float t){t=clamp(t,0.,1.);
  const vec3 c0=vec3(.0002,.0016,-.0195),c1=vec3(.1065,.5640,3.9327),c2=vec3(11.6025,-3.9729,-15.9424),c3=vec3(-41.7040,17.4364,44.3541),c4=vec3(77.1629,-33.4023,-81.8073),c5=vec3(-71.3194,32.6261,73.2095),c6=vec3(25.1311,-12.2427,-23.0703);
  return c0+t*(c1+t*(c2+t*(c3+t*(c4+t*(c5+t*c6)))));}
vec3 turbo(float t){t=clamp(t,0.,1.);
  const vec3 c0=vec3(.1140,.0629,.2248),c1=vec3(6.7164,3.1823,7.5715),c2=vec3(-66.0940,-4.9279,-10.0941),c3=vec3(228.7660,25.0499,-91.5410),c4=vec3(-334.8351,-69.3174,288.6638),c5=vec3(218.7637,67.5215,-305.2045),c6=vec3(-52.8890,-21.5452,110.5174);
  return c0+t*(c1+t*(c2+t*(c3+t*(c4+t*(c5+t*c6)))));}
vec3 jet(float t){t=clamp(t,0.,1.);return clamp(vec3(1.5-abs(4.*t-3.),1.5-abs(4.*t-2.),1.5-abs(4.*t-1.)),0.,1.);}
vec3 film(float t){return .5+.5*cos(6.2831*(t+vec3(0.,.33,.67)));} // thin-film rainbow
float txt(vec2 uv){return texture(uText,uv).a;}
float word(vec2 uv,float i){return texture(uWords,vec3(uv,clamp(floor(i),0.,uWordCount-1.))).a;}
float sdf(vec2 uv){return texture(uSDF,uv).r;}
float ease(float t){t=clamp(t,0.,1.);return t<.5?4.*t*t*t:1.-pow(-2.*t+2.,3.)/2.;}
float easeOut(float t){t=clamp(t,0.,1.);return 1.-pow(1.-t,3.);}
vec4 outc(vec3 c,float a){a=clamp(a,0.,1.);return uTransparent>.5?vec4(c*a,a):vec4(mix(uBg,c,a),1.);}
vec4 outFull(vec3 c){return vec4(c,1.);}
vec2 aspect(){return vec2(uRes.x/uRes.y,1.);}
`;
const VERT = `#version 300 es
in vec2 p; out vec2 vUv; void main(){vUv=p*.5+.5;gl_Position=vec4(p,0,1);}`;

class Engine {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error("WebGL2 is not available in this browser");
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("This GPU cannot render float textures");
    gl.getExtension("OES_texture_float_linear");
    this.progs = {}; this.pool = []; this.used = 0;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.empty = this.texFrom(new Uint8Array([0, 0, 0, 0]), 1, 1);
  }
  // ---------- textures & targets ----------
  texFrom(data, w, h) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.params(gl.TEXTURE_2D, true); return t;
  }
  params(target, linear) {
    const gl = this.gl, f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  rt(w, h, fmt = "16F") {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    const internal = fmt === "32F" ? gl.RGBA32F : gl.RGBA16F, type = fmt === "32F" ? gl.FLOAT : gl.HALF_FLOAT;
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
    this.params(gl.TEXTURE_2D, fmt !== "32F");
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { tex: t, fb, w, h, fmt };
  }
  tmp(scale = 1) { // pooled target, freed every frame
    const [w, h] = Array.isArray(scale) ? scale.map(v => Math.max(1, Math.round(v))) : [Math.max(1, Math.round(this.w * scale)), Math.max(1, Math.round(this.h * scale))];   // [w, h] = explicit size
    let r = this.pool.find(x => !x.busy && x.w === w && x.h === h);
    if (!r) { r = this.rt(w, h); this.pool.push(r); }
    r.busy = true; return r;
  }
  freeAll() { this.pool.forEach(r => r.busy = false); }
  dropPool() { const gl = this.gl; this.pool.forEach(r => { gl.deleteTexture(r.tex); gl.deleteFramebuffer(r.fb); }); this.pool = []; }
  // ---------- shaders ----------
  prog(frag) {
    if (this.progs[frag]) return this.progs[frag];
    const gl = this.gl, sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); console.error(log, src); throw new Error("Shader error: " + log); }
      return s;
    };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEADER + frag));
    gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Link error: " + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace(/\[0\]$/, "")] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; }
    return this.progs[frag] = { p, u };
  }
  // Draw a full-screen pass. uniforms: numbers, arrays (vec2/3/4 or float[]), textures ({tex} targets or WebGLTexture).
  run(frag, uniforms = {}, target = "tmp", scale = 1) {
    const gl = this.gl, P = this.prog(frag);
    const out = target === "tmp" ? this.tmp(scale) : target; // null = screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    const W = out ? out.w : this.cv.width, H = out ? out.h : this.cv.height;
    gl.viewport(0, 0, W, H); gl.useProgram(P.p); gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    const all = { uRes: [W, H], uTime: this.time, uP: this.p, uSeed: this.seed, uScale: this.scale, uTransparent: this.transparent ? 1 : 0,
      uInk: this.ink, uBg: this.bg, uText: this.text, uSDF: this.sdfT, uPrev: this.prevT, uWords: this.words, uWordCount: this.wordCount, uBox: this.box, ...uniforms };
    let unit = 0;
    for (const [name, info] of Object.entries(P.u)) {
      let v = all[name]; if (v === undefined) continue;
      if (info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_2D_ARRAY) {
        const tex = v && v.tex ? v.tex : v || this.empty; gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(info.type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex); gl.uniform1i(info.loc, unit++); continue;
      }
      if (typeof v === "boolean") v = v ? 1 : 0;
      if (typeof v === "number") { gl.uniform1f(info.loc, v); continue; }
      const a = Float32Array.from(v);
      if (info.type === gl.FLOAT_VEC2) gl.uniform2fv(info.loc, a); else if (info.type === gl.FLOAT_VEC3) gl.uniform3fv(info.loc, a);
      else if (info.type === gl.FLOAT_VEC4) gl.uniform4fv(info.loc, a); else gl.uniform1fv(info.loc, a);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return out;
  }
  // Gaussian blur (separable). dir: [1,0] horizontal only, [0,1] vertical only, null both.
  blur(src, radius, dir = null, scale = 1) {
    // Big blurs run on a smaller copy (the standard "downsample then blur" trick): faster, and every tap lands on a real
    // texel, so no dotty sampling patterns show up after a threshold. Radius is in full-resolution pixels.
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
  // ---------- text layout ----------
  setSize(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.cv.width = w; this.cv.height = h;
    this.dropPool();
    const gl = this.gl;
    for (const k of ["prevA", "prevB", "sdfRT"]) if (this[k]) { gl.deleteTexture(this[k].tex); gl.deleteFramebuffer(this[k].fb); }
    this.prevA = this.rt(w, h); this.prevB = this.rt(w, h); this.sdfRT = this.rt(w, h, "32F");
    this.prevT = this.prevA; this.sdfT = this.sdfRT;
  }
  layout(o) { // o: {lines, font, weight, size, leading, tracking, upper, align}
    if (this.image) return this.layoutImage(this.image, o);
    this.imageMode = false;
    const { w, h } = this, gl = this.gl;
    let lines = (o.upper ? o.text.toUpperCase() : o.text).split("\n").filter((l, i, a) => l.trim() || a.length === 1);
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
    const fs = o.size * Math.min(w, h); let lh = fs * o.leading;
    const font = `${o.italic ? "italic " : ""}${o.weight} ${fs}px "${o.font}", sans-serif`;
    x.font = font; x.textBaseline = "middle"; x.textAlign = "center";
    try { x.letterSpacing = (o.tracking * fs) + "px"; } catch (e) {}
    // paragraph effects: wrap long lines into a block at the max width (word by word)
    if (o.wrap) { const maxW = w * o.margin, out = [];
      for (const l of lines) { let cur = ""; for (const word of l.split(/\s+/)) { const t = cur ? cur + " " + word : word; if (cur && x.measureText(t).width > maxW) { out.push(cur); cur = word; } else cur = t; } out.push(cur); }
      lines = out; }
    // never crop letters: every effect reads the text through its line slots (uBox split by lines), so a glyph that reaches past
    // its slot (round overshoot, tall fonts like Arial Rounded, accents) used to be cut flat. Make each slot hold the real ink.
    { let need = 0; lines.forEach(l => { const m = x.measureText(l || " "); need = Math.max(need, m.actualBoundingBoxAscent || 0, m.actualBoundingBoxDescent || 0); });
      lh = Math.max(lh, need * 2 * 1.04); }
    // letter spacing is added after every letter, the last one too: take it off so lines are truly centred
    const trail = (o.tracking || 0) * fs;
    let maxw = 1; lines.forEach(l => maxw = Math.max(maxw, x.measureText(l).width - trail));
    // always fits: shrink to the max width AND to the frame height (whatever the text, size or frame shape)
    const sc = Math.min(1, (w * o.margin) / maxw, (h * Math.min(.9, o.margin + .04)) / Math.max(1, lines.length * lh)), totalH = lines.length * lh * sc;
    const draw = (ctx, ls, y0) => {
      ctx.setTransform(sc, 0, 0, sc, w / 2 * (1 - sc), h / 2 * (1 - sc)); ctx.font = font; ctx.textBaseline = "middle"; ctx.textAlign = "center";
      try { ctx.letterSpacing = (o.tracking * fs) + "px"; } catch (e) {}
      ctx.fillStyle = "#fff"; ls.forEach((l, i) => ctx.fillText(l, w / 2 + trail / 2, y0 + i * lh)); ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    x.clearRect(0, 0, w, h); draw(x, lines, h / 2 - (lines.length - 1) * lh / 2 + o.offsetY * h / sc);
    this.box = [(w / 2 - maxw * sc / 2) / w, (h / 2 - totalH / 2) / h, (w / 2 + maxw * sc / 2) / w, (h / 2 + totalH / 2) / h];
    // GL textures want bottom-up rows: flip when uploading
    if (this.text) gl.deleteTexture(this.text);
    this.text = this.canvasTex(c); this.textCanvas = c; this.layoutId = (this.layoutId || 0) + 1;
    // each line alone, centred, same scale
    if (this.words) gl.deleteTexture(this.words);
    const n = Math.min(12, lines.length); this.wordCount = n;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, w, h, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (let i = 0; i < n; i++) { x.clearRect(0, 0, w, h); draw(x, [lines[i]], h / 2 + o.offsetY * h / sc); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); this.params(gl.TEXTURE_2D_ARRAY, true); this.words = t;
    this.box = [this.box[0], 1 - this.box[3], this.box[2], 1 - this.box[1]]; // to GL uv (y up)
    this.buildSDF(); this.lines = lines;
    if (this.buildGlyphs) this.buildGlyphs(o, lines, fs, lh, sc, font);
  }
  // An image instead of text: it becomes the layer every effect works on (one big "glyph" for the letter animator)
  layoutImage(img, o) {
    const { w, h, gl } = this; this.imageMode = true; this.imgSrc = img;
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
    // sized like text would be, but never past the frame (effects with big text sizes used to blow images up beyond the edges)
    const fit = Math.min(Math.min(w * o.margin / img.width, h * o.margin / img.height) * (o.size / 0.16) * .6, w * o.margin / img.width, h * .9 / img.height);
    const iw = img.width * fit, ih = img.height * fit, ix = (w - iw) / 2, iy = (h - ih) / 2 - o.offsetY * h;
    x.drawImage(img, ix, iy, iw, ih);
    this.box = [ix / w, 1 - (iy + ih) / h, (ix + iw) / w, 1 - iy / h];
    if (this.text) gl.deleteTexture(this.text); this.text = this.canvasTex(c); this.textCanvas = c; this.layoutId = (this.layoutId || 0) + 1;
    if (this.words) gl.deleteTexture(this.words);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, w, h, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); this.params(gl.TEXTURE_2D_ARRAY, true); this.words = t; this.wordCount = 1;
    this.buildSDF(); this.lines = ["image"];
    if (this.atlas) gl.deleteTexture(this.atlas); this.atlas = this.canvasTex(c);
    this.alt = null; this.glyphs = [{ ch: "img", line: 0, li: 0, i: 0, k: 0, n: 1, lineCount: 1, lineLen: 1, u: .5, v: .5, cw: 1, chh: 1, a: [0, 0, 1, 1], solo: 0 }];
  }
  canvasTex(c) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); this.params(gl.TEXTURE_2D, true); return t;
  }
  buildSDF() { // jump flooding: nearest edge pixel for every pixel, signed by inside/outside
    const { w, h } = this, A = this.rt(w, h, "32F"), B = this.rt(w, h, "32F");
    this.run(`void main(){ vec2 px=1./uRes; float m=step(.5,txt(vUv)); bool edge=false;
      for(int i=0;i<4;i++){ vec2 d=vec2(i==0?1.:i==1?-1.:0., i==2?1.:i==3?-1.:0.); if(step(.5,txt(vUv+d*px))!=m) edge=true; }
      o = edge ? vec4(gl_FragCoord.xy,0,1) : vec4(-1,-1,0,1); }`, {}, A);
    let src = A, dst = B;
    for (let s = 2 ** Math.ceil(Math.log2(Math.max(w, h))) / 2; s >= 1; s /= 2) {
      this.run(`uniform float uS; void main(){ vec2 best=vec2(-1); float bd=1e20;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 q=gl_FragCoord.xy+vec2(i,j)*uS; if(q.x<0.||q.y<0.||q.x>=uRes.x||q.y>=uRes.y) continue;
          vec2 s=texelFetch(uA,ivec2(q),0).xy; if(s.x<0.) continue; float d=distance(s,gl_FragCoord.xy); if(d<bd){bd=d;best=s;} }
        o=vec4(best,0,1); }`, { uA: src, uS: s }, dst);
      [src, dst] = [dst, src];
    }
    this.run(`void main(){ vec2 s=texelFetch(uA,ivec2(gl_FragCoord.xy),0).xy; float d = s.x<0. ? 9999. : distance(s,gl_FragCoord.xy);
      float m=txt(vUv); d = m>.5 ? -d : d; d += (.5-m); o=vec4(d,0,0,1); }`, { uA: src }, this.sdfRT);
    const gl = this.gl; [A, B].forEach(r => { gl.deleteTexture(r.tex); gl.deleteFramebuffer(r.fb); });
  }
  // ---------- one frame ----------
  frame(fx, P, t, p) {
    this.time = t; this.p = p; this.freeAll();
    let res = fx.render(this, P, t, p) || this.tmp();
    if (this.finish && this.finish.on && typeof F.finish === "function") res = F.finish(this, res, this.finish, t);
    // show on screen + keep as previous frame for trails
    this.run(`void main(){ o=texture(uA,vUv); }`, { uA: res }, null);
    this.run(`void main(){ o=texture(uA,vUv); }`, { uA: res }, this.prevT === this.prevA ? this.prevB : this.prevA);
    this.prevT = this.prevT === this.prevA ? this.prevB : this.prevA;
  }
  clearPrev() { if (!this.prevA) return; const gl = this.gl; for (const r of [this.prevA, this.prevB]) { gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
}
