// The After Effects model: (1) a letter animator draws every glyph with its own eased transform,
// (2) Echo re-draws earlier moments of that animation, (3) a stack of standard filters goes on top.
"use strict";

// ---------- easing (the curves motion designers use) ----------
const Ease = {
  lin: t => t,
  inQuad: t => t * t, outQuad: t => 1 - (1 - t) * (1 - t),
  inCubic: t => t * t * t, outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutCubic: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  inExpo: t => t === 0 ? 0 : Math.pow(2, 10 * t - 10), outExpo: t => t === 1 ? 1 : 1 - Math.pow(2, -10 * t),
  inOutExpo: t => t === 0 ? 0 : t === 1 ? 1 : t < .5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2,
  outBack: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  outElastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1,
  // "90% ease out / 10% ease in" style asymmetric curve (strong start, long settle), like a heavily dragged speed graph
  snap: t => 1 - Math.pow(1 - t, 5),
};
const clamp01 = x => Math.max(0, Math.min(1, x));
const seg = (t, a, b) => clamp01((t - a) / (b - a));           // 0..1 progress of t inside [a,b]
const lerp = (a, b, t) => a + (b - a) * t;
// speed of an eased move at t (derivative), used for stretch: letters stretch most where they move fastest
const speed = (f, t, h = 1e-3) => (f(Math.min(1, t + h)) - f(Math.max(0, t - h))) / (2 * h);
const rnd = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- glyph atlas: every character drawn alone, so letters can move independently ----------
Engine.prototype.buildGlyphs = function (o, lines, fs, lh, sc, font) {
  const { w, h, gl } = this;
  const meas = document.createElement("canvas").getContext("2d"); meas.font = font;
  try { meas.letterSpacing = (o.tracking * fs) + "px"; } catch (e) {}
  const glyphs = []; const y0 = h / 2 - (lines.length - 1) * lh / 2 + o.offsetY * h / sc;
  const pad = Math.ceil(fs * 0.35);
  let cellW = 0; const cellH = Math.ceil(lh + pad * 2);
  lines.forEach((line, li) => {
    const lw = meas.measureText(line).width - (o.tracking || 0) * fs; let x = w / 2 - lw / 2; const chars = [...line];
    chars.forEach((ch, ci) => {
      const pre = chars.slice(0, ci).join(""); const adv = meas.measureText(pre + ch).width - meas.measureText(pre).width;
      if (ch.trim()) glyphs.push({ ch, line: li, i: ci, x: x, adv, y: y0 + li * lh, yMid: h / 2 + o.offsetY * h / sc });
      x += adv;
    });
    cellW = Math.max(cellW, ...chars.map(c => meas.measureText(c).width));
  });
  // spare alphabet in the atlas so an effect can swap any letter for another (decode / scramble effects): anim returns {ch}
  const ALT = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*/<>+=?"];
  cellW = Math.max(cellW, ...ALT.map(c => meas.measureText(c).width));
  const mult = Math.max(1, Math.min(6, this.atlasScale || 1));
  cellW = Math.ceil((cellW * sc + pad * 2 * sc) * mult);
  const n = Math.max(1, glyphs.length + ALT.length); let cols = Math.max(1, Math.floor(4096 / cellW)); const rows = Math.ceil(n / cols);
  const ch_ = Math.ceil(cellH * sc * mult);
  const at = document.createElement("canvas"); at.width = Math.min(4096, cols * cellW); at.height = Math.max(1, rows * ch_);
  const x = at.getContext("2d"); x.font = font; x.textBaseline = "middle"; x.textAlign = "center"; x.fillStyle = "#fff";
  x.setTransform(1, 0, 0, 1, 0, 0);
  glyphs.forEach((g, k) => {
    const cx = (k % cols) * cellW, cy = Math.floor(k / cols) * ch_;
    x.save(); x.translate(cx + cellW / 2, cy + ch_ / 2); x.scale(sc * mult, sc * mult); x.fillText(g.ch, 0, 0); x.restore();
    // screen position of the glyph centre (after the global fit scale), in GL uv (y up)
    const sx = w / 2 + (g.x + g.adv / 2 - w / 2) * sc, sy = h / 2 + (g.y - h / 2) * sc;
    g.u = sx / w; g.v = 1 - sy / h; g.cw = cellW / mult / w; g.chh = ch_ / mult / h;
    g.solo = (1 - (h / 2 + (g.yMid - h / 2) * sc) / h) - g.v;   // y offset that puts this line alone in the middle (for word swaps)
    g.a = [cx / at.width, 1 - (cy + ch_) / at.height, (cx + cellW) / at.width, 1 - cy / at.height]; // atlas rect, GL uv
    g.k = k; g.n = glyphs.length; g.lineCount = lines.length;
    g.lineLen = [...lines[g.line]].filter(c => c.trim()).length;
  });
  this.alt = {};
  ALT.forEach((c, j) => { const k = glyphs.length + j, cx = (k % cols) * cellW, cy = Math.floor(k / cols) * ch_;
    x.save(); x.translate(cx + cellW / 2, cy + ch_ / 2); x.scale(sc * mult, sc * mult); x.fillText(c, 0, 0); x.restore();
    this.alt[c] = [cx / at.width, 1 - (cy + ch_) / at.height, (cx + cellW) / at.width, 1 - cy / at.height]; });
  // index within its line (spaces skipped)
  const byLine = {}; glyphs.forEach(g => { byLine[g.line] = (byLine[g.line] || 0); g.li = byLine[g.line]++; });
  if (this.atlas) gl.deleteTexture(this.atlas);
  this.atlas = this.canvasTex(at); this.glyphs = glyphs;
};

// ---------- draw glyphs with per-letter transforms (instanced quads) ----------
const GLYPH_VS = `#version 300 es
in vec2 p; in vec4 aRect; in vec4 aPos; in vec4 aXf; in vec4 aCol;
uniform vec2 uRes; out vec2 vT; out vec4 vC;
void main(){ vec2 c=p*.5;                   // quad corner -0.5..0.5
  vec2 sz=aPos.zw;                          // cell size in uv
  vec2 q=c*sz*uRes;                         // to pixels
  q*=aXf.xy;                                // scale x/y
  float r=aXf.z; q=mat2(cos(r),sin(r),-sin(r),cos(r))*q;
  vec2 pos=aPos.xy*uRes+q;                  // centre + offset (pixels)
  gl_Position=vec4(pos/uRes*2.-1.,0,1);
  vT=mix(aRect.xy,aRect.zw,c+.5); vC=aCol; }`;
const GLYPH_FS = `#version 300 es
precision highp float; in vec2 vT; in vec4 vC; uniform sampler2D uAtlas; uniform float uImg; uniform vec3 uInkG; out vec4 o;
void main(){ vec4 t=texture(uAtlas,vT); float a=t.a*vC.a; vec3 c=uImg>.5? t.rgb*(vC.rgb/max(uInkG,vec3(.001))) : vC.rgb; o=vec4(c*a,a); }`;
Engine.prototype.glyphProg = function () {
  if (this._gp) return this._gp;
  const gl = this.gl, mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, GLYPH_VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, GLYPH_FS));
  gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  const names = ["aRect", "aPos", "aXf", "aCol"];
  names.forEach((nm, i) => { const loc = gl.getAttribLocation(p, nm); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(loc, 1); });
  gl.bindVertexArray(null);
  return this._gp = { p, vao, ib, uRes: gl.getUniformLocation(p, "uRes"), uAtlas: gl.getUniformLocation(p, "uAtlas"), uImg: gl.getUniformLocation(p, "uImg"), uInk: gl.getUniformLocation(p, "uInkG") };
};
// anim(g, t) -> {x, y (uv offsets), sx, sy, rot, op, col:[r,g,b]} ; echo: {n, dt, decay, tint(k)->[r,g,b]}
Engine.prototype.letters = function (anim, t, echo = null, target = "tmp", additive = false) {
  const gl = this.gl, G = this.glyphProg(), out = target === "tmp" ? this.tmp() : target;
  const inst = []; const N = echo ? echo.n : 0;
  for (let k = N; k >= 0; k--) {               // oldest first, newest on top
    const tk = t - k * (echo ? echo.dt : 0), fade = echo ? Math.pow(echo.decay, k) : 1, tint = echo && echo.tint ? echo.tint(k, N) : null;
    for (const g of this.glyphs) {
      const s = anim(g, tk) || {}; if (s.op === 0) continue;
      const col = s.col || this.ink; const c = tint ? tint : col;
      inst.push(...(s.ch && this.alt && this.alt[s.ch] ? this.alt[s.ch] : g.a), g.u + (s.x || 0), g.v + (s.y || 0), g.cw, g.chh, s.sx ?? 1, s.sy ?? 1, s.rot || 0, 0, c[0], c[1], c[2], (s.op ?? 1) * fade);
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, out.w, out.h);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(G.p); gl.bindVertexArray(G.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, G.ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.DYNAMIC_DRAW);
  gl.uniform1f(G.uImg, this.imageMode ? 1 : 0); gl.uniform3fv(G.uInk, this.ink); gl.uniform2f(G.uRes, out.w, out.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.uniform1i(G.uAtlas, 0);
  gl.enable(gl.BLEND); if (additive) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, inst.length / 16);
  gl.disable(gl.BLEND); gl.bindVertexArray(this.vao);
  return out;
};

// ---------- filters (each takes and returns a premultiplied RGBA layer) ----------
const F = {
  // Directional blur (AE "Directional Blur"): average along a line. len in px at 1080.
  dirBlur(E, src, angleDeg, len, taps = 48) {
    if (len <= 0.5) return src; const a = angleDeg * Math.PI / 180;
    return E.run(`uniform vec2 uD; void main(){ vec4 acc=vec4(0); for(int i=0;i<${taps};i++){ float f=float(i)/${taps - 1}.-.5; acc+=texture(uA,vUv+uD*f/uRes); } o=acc/${taps}.; }`,
      { uA: src, uD: [Math.cos(a) * len * E.scale, Math.sin(a) * len * E.scale] });
  },
  // Zoom / radial blur (AE "CC Radial Blur" zoom): samples scaled toward a centre. axis [1,1] = both, [0,1] = vertical only.
  zoomBlur(E, src, center, amount, axis = [1, 1], taps = 48) {
    if (amount <= 0.001) return src;
    return E.run(`uniform vec2 uCen,uAx; uniform float uAm; void main(){ vec4 acc=vec4(0); for(int i=0;i<${taps};i++){ float f=float(i)/${taps - 1}.;
        vec2 s=1.+uAx*uAm*f; acc+=texture(uA,(vUv-uCen)/s+uCen); } o=acc/${taps}.; }`, { uA: src, uCen: center, uAx: axis, uAm: amount });
  },
  // Channel split along a direction (AE "Shift Channels"/chromatic aberration): R one way, B the other
  chroma(E, src, dx, dy) {
    return E.run(`uniform vec2 uD; void main(){ vec4 r=texture(uA,vUv+uD/uRes), g=texture(uA,vUv), b=texture(uA,vUv-uD/uRes);
        float a=max(r.a,max(g.a,b.a)); o=vec4(r.r,g.g,b.b,a); }`, { uA: src, uD: [dx * E.scale, dy * E.scale] });
  },
  // Spectral smear: zoom blur where each sample is tinted along a colour ramp (white core -> c1 -> c2), like a prism smear
  spectralZoom(E, src, center, amount, axis, c0, c1, c2, taps = 40) {
    return E.run(`uniform vec2 uCen,uAx; uniform float uAm; uniform vec3 uC0,uC1,uC2; void main(){ vec3 acc=vec3(0); float aa=0.;
        for(int i=0;i<${taps};i++){ float f=float(i)/${taps - 1}.; vec2 s=1.+uAx*uAm*f; vec4 t=texture(uA,(vUv-uCen)/s+uCen);
          vec3 tint=mix(mix(uC0,uC1,smoothstep(0.,.35,f)),uC2,smoothstep(.3,.8,f)); acc+=t.a*tint; aa+=t.a; }
        acc/=${taps}.; aa/=${taps}.; o=vec4(acc,clamp(aa*1.6,0.,1.)); }`, { uA: src, uCen: center, uAx: axis, uAm: amount, uC0: c0, uC1: c1, uC2: c2 });
  },
  // Chromatic zoom blur: each colour channel zoom-blurred by a different amount (G least, R/B most).
  // Where only G reaches = green, only R+B = purple, all three = white. This is how a lens/prism smear separates.
  chromaZoom(E, src, center, amount, axis, spread = [1, .55, 1.15], taps = 40) {
    if (amount <= 0.001) return src;
    return E.run(`uniform vec2 uCen,uAx; uniform float uAm; uniform vec3 uSp; void main(){ vec3 acc=vec3(0);
        for(int i=0;i<${taps};i++){ float f=float(i)/${taps - 1}.;
          acc.r+=texture(uA,(vUv-uCen)/(1.+uAx*uAm*uSp.r*f)+uCen).a; acc.g+=texture(uA,(vUv-uCen)/(1.+uAx*uAm*uSp.g*f)+uCen).a; acc.b+=texture(uA,(vUv-uCen)/(1.+uAx*uAm*uSp.b*f)+uCen).a; }
        acc/=${taps}.; float a=max(acc.r,max(acc.g,acc.b)); o=vec4(acc,a); }`, { uA: src, uCen: center, uAx: axis, uAm: amount, uSp: spread });
  },
  // Bend (AE "CC Bend It"/Warp "Arc"): rows shifted vertically by a power of the horizontal distance from centre
  bend(E, src, amount, power = 4, cx = 0.5) {
    if (Math.abs(amount) < 1e-4) return src;
    return E.run(`uniform float uAm,uPw,uCx; void main(){ float x=(vUv.x-uCx)/max(1e-4,(uBox.z-uBox.x)*.5); float dy=uAm*pow(abs(x),uPw);
        o=texture(uA,vUv-vec2(0.,dy)); }`, { uA: src, uAm: amount, uPw: power, uCx: cx });
  },
  // Tint a layer to a colour (keeps alpha)
  tint(E, src, color, k = 1) { if (E.imageMode) k *= .35; return E.run(`uniform vec3 uCol; uniform float uK; void main(){ vec4 c=texture(uA,vUv); vec3 b=c.a>0.?c.rgb/c.a:vec3(0); o=vec4(mix(b,uCol,uK)*c.a,c.a); }`, { uA: src, uCol: color, uK: k }); },
  // Scale a layer's opacity
  fade(E, src, k) { return E.run(`uniform float uK; void main(){ o=texture(uA,vUv)*uK; }`, { uA: src, uK: k }); },
  // Noise erosion (blur + threshold with an fbm-modulated threshold): spiky ink-bleed edges, splatter when strong
  erode(E, src, radius, amount, scale = 40, time = 0, threshold = .5) {
    const b = E.blur(src, radius * E.scale);
    return E.run(`uniform float uAm,uSc,uT,uTh; void main(){ vec4 c=texture(uA,vUv); float n=fbm(vUv*aspect()*uSc+vec2(uT*.7,uT*.3))-.5;
        float th=uTh+n*uAm; float aa=max(fwidth(c.a)*1.2,.003); float a=smoothstep(th-aa,th+aa,c.a); o=vec4(vec3(1)*a,a); }`,
      { uA: b, uAm: amount, uSc: scale, uT: time, uTh: threshold });
  },
  // Mosaic (pixelate in blocks), optional random per-block offset for glitchy blocks
  mosaic(E, src, block, jitter = 0, seed = 0) {
    if (block <= 1) return src;
    return E.run(`uniform float uBlk,uJ,uS; void main(){ vec2 px=uBlk*uScale/uRes; vec2 cell=floor(vUv/px); vec2 j=(vec2(hash(cell+uS),hash(cell+uS+7.))-.5)*uJ*px*4.;
        o=texture(uA,(cell+.5)*px+j); }`, { uA: src, uBlk: block, uJ: jitter, uS: seed });
  },
  // Outline: keep only a band around the edge of the layer's alpha (from a blurred copy)
  outline(E, src, width) {
    const b = E.blur(src, width * E.scale);
    return E.run(`void main(){ float m=texture(uA,vUv).a; float band=1.-abs(m-.5)*2.; float a=smoothstep(.55,.8,band); o=vec4(vec3(1)*a,a); }`, { uA: b });
  },
  // Inflate (bevel shading from a blurred alpha height): puffy / gel / chrome looks.
  // mode 0 = glossy plastic (fill, rim, highlight) ; 1 = liquid metal / iridescent gel
  inflate(E, src, radius, fill, rim, light = [-.5, .7], gloss = 1, mode = 0) {
    const h = E.blur(src, radius * E.scale);
    return E.run(`uniform vec3 uFill,uRim; uniform vec2 uL; uniform float uGl,uMode; void main(){ vec2 px=1./uRes; float a=texture(uB,vUv).a;
        float hx=texture(uA,vUv+vec2(px.x,0)).a-texture(uA,vUv-vec2(px.x,0)).a, hy=texture(uA,vUv+vec2(0,px.y)).a-texture(uA,vUv-vec2(0,px.y)).a;
        float h=texture(uA,vUv).a; vec3 n=normalize(vec3(-hx,-hy,.012/uScale*uRes.y/1080.));
        vec3 L=normalize(vec3(uL,.8)); float dif=clamp(dot(n,L),0.,1.); float spec=pow(clamp(dot(reflect(-L,n),vec3(0,0,1)),0.,1.),24.)*uGl;
        vec3 col;
        if(uMode<.5){ float rim=smoothstep(.62,.35,h); col=mix(uFill*(.55+.6*dif),uRim,rim*.85)+spec; }
        else { vec3 irid=film(dot(n,vec3(0,0,1))*1.5+h); col=mix(uFill,irid,.55)*(.25+.9*dif)+spec*1.4; }
        o=vec4(col*a,a); }`, { uA: h, uB: src, uFill: fill, uRim: rim, uL: light, uGl: gloss, uMode: mode });
  },
  // Halftone / ordered dither of the layer alpha (print/scan breakup)
  halftone(E, src, size, angle = 45, mixAmt = 1) {
    return E.run(`uniform float uSz,uAng,uM; void main(){ vec4 c=texture(uA,vUv); float a=uAng*PI/180.; vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*(vUv*uRes)/(uSz*uScale);
        vec2 f=fract(p)-.5; float d=length(f); float dot_=smoothstep(.5,.45,d/sqrt(max(c.a,1e-4))*.7); float aa=mix(c.a,dot_*step(.02,c.a),uM); o=vec4(vec3(1)*aa,aa); }`, { uA: src, uSz: size, uAng: angle, uM: mixAmt });
  },
  // Colourise a white/alpha layer with a flat colour (keeps alpha)
  colour(E, src, col) { if (E.imageMode) return src; return E.run(`uniform vec3 uCol; void main(){ float a=texture(uA,vUv).a; o=vec4(uCol*a,a); }`, { uA: src, uCol: col }); },
  // Layer from a single line (word) of the text, sharp
  word(E, i) { return E.run(`uniform float uI; void main(){ float a=word(vUv,uI); o=vec4(uInk*a,a); }`, { uI: i }); },
  blur(E, src, r) { return E.blur(src, r * E.scale); },
  // Glow (AE "Glow"): blurred copy added on top, tinted
  glow(E, src, radius, intensity, color = null) {
    if (intensity <= 0) return src; const b = E.blur(src, radius * E.scale, null, 0.5);
    return E.run(`uniform float uI; uniform vec3 uCol; uniform float uUse; void main(){ vec4 s=texture(uA,vUv), g=texture(uB,vUv);
        vec3 gc=uUse>.5?uCol*g.a:g.rgb; o=vec4(s.rgb+gc*uI*(1.-s.a*.5), clamp(s.a+g.a*uI*.8,0.,1.)); }`, { uA: src, uB: b, uI: intensity, uCol: color || [1, 1, 1], uUse: color ? 1 : 0 });
  },
  // Gooey (blur + threshold): merges shapes into liquid. Works on alpha.
  goo(E, src, radius, threshold = 0.5) {
    const b = E.blur(src, radius * E.scale);
    return E.run(`uniform float uT; void main(){ vec4 c=texture(uA,vUv); float m=c.a; float aa=max(fwidth(m)*1.2,.003);
        float a=smoothstep(uT-aa,uT+aa,m); vec3 col=c.a>0.?c.rgb/c.a:vec3(1); o=vec4(col*a,a); }`, { uA: b, uT: threshold });
  },
  // Turbulent displace (AE "Turbulent Displace"): fbm noise offsets the image
  displace(E, src, amount, scale, time, evolve = 0.4) {
    if (amount <= 0) return src;
    // time: a number drifts the noise in a straight line (never repeats); pass A.ring(t, D, r) instead and the noise goes once
    // round a circle per loop, so the wobble comes back exactly to where it started (seamless loop)
    const rg = Array.isArray(time) ? time : [time * evolve, time * evolve];
    return E.run(`uniform float uAm,uSc; uniform vec2 uRg; void main(){ vec2 p=vUv*aspect()*uSc; vec2 d=vec2(fbm(p+vec2(uRg.x,0.)),fbm(p+vec2(5.2,1.3)-vec2(0.,uRg.y)))-.5;
        o=texture(uA,vUv+d*uAm*.1); }`, { uA: src, uAm: amount, uSc: scale, uRg: rg });
  },
  // Bulge (AE "Bulge"): magnify inside a radius
  bulge(E, src, center, radius, amount) {
    if (Math.abs(amount) < 0.001) return src;
    return E.run(`uniform vec2 uCen; uniform float uR,uAm; void main(){ vec2 ar=aspect(); vec2 d=(vUv-uCen)*ar; float r=length(d)/uR;
        float k=r<1.?pow(r, 1.+uAm)/max(r,1e-5):1.; o=texture(uA,uCen+d*k/ar); }`, { uA: src, uCen: center, uR: radius, uAm: amount });
  },
  // Gradient map (AE "Colorama"/"Gradient Map"): luminance/alpha -> colour ramp
  gradientMap(E, src, stops) { // stops: [[pos,[r,g,b]],...] up to 6
    const st = stops.slice(0, 6); while (st.length < 6) st.push(st[st.length - 1]);
    return E.run(`uniform float uGp[6]; uniform vec3 uCl[6]; void main(){ vec4 c=texture(uA,vUv); float v=clamp(c.a>0.?dot(c.rgb/c.a,vec3(.299,.587,.114))*c.a:0.,0.,1.);
        vec3 col=uCl[0]; for(int i=1;i<6;i++){ float t=clamp((v-uGp[i-1])/max(1e-4,uGp[i]-uGp[i-1]),0.,1.); if(v>=uGp[i-1]) col=mix(uCl[i-1],uCl[i],t); }
        o=vec4(col,1.)*c.a; }`, { uA: src, uGp: st.map(s => s[0]), uCl: st.flatMap(s => s[1]) });
  },
  // Film grain on the layer
  grain(E, src, amount, time) {
    if (amount <= 0) return src;
    return E.run(`uniform float uG,uT; void main(){ vec4 c=texture(uA,vUv); float n=hash(vUv*uRes+floor(uT*30.)*17.)-.5; o=vec4(c.rgb+n*uG*c.a,c.a); }`, { uA: src, uG: amount, uT: time });
  },
  // Final: put the layer over the background (or keep alpha)
  // Analog finish (the film/tape look on top of any effect): gate weave, halation, lens fringe, warm grade, grain, flicker, vignette,
  // optional ordered dither. f = {film, grain, halation, weave, warmth, dither, vignette}. Works on premultiplied layers, so transparency survives.
  analog(E, src, f, t) {
    if (!f || !(f.film > 0)) return src;
    const k = f.film, fr = Math.floor(t * 24);
    const w1 = rnd(fr, 1) - .5, w2 = rnd(fr, 2) - .5;
    const hal = f.halation > 0 ? E.blur(E.run(`void main(){ vec4 c=texture(uA,vUv); float l=dot(c.rgb,vec3(.3,.55,.15)); o=c*smoothstep(.35,1.,l); }`, { uA: src }, "tmp", .5), 34 * E.scale) : null;
    return E.run(`uniform float uK,uGr,uHal,uWarm,uDith,uVig,uFr; uniform vec2 uW; uniform sampler2D uH;
      float bay(vec2 p){ ivec2 q=ivec2(mod(p,4.)); int i=q.x+q.y*4; int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i])+.5)/16.; }
      void main(){ vec2 uv=vUv+uW/uRes;                                   // gate weave
        vec2 d=(uv-.5); float ca=uK*1.2/uRes.x;                              // lens fringe, stronger at the edges
        vec4 c=texture(uA,uv); vec4 cr=texture(uA,uv+d*ca*length(d)*8.), cb=texture(uA,uv-d*ca*length(d)*8.);
        c=vec4(cr.r,c.g,cb.b,max(c.a,max(cr.a,cb.a)));
        vec3 col=c.rgb; float a=c.a;
        if(uHal>0.){ vec4 h=texture(uH,uv); col+=h.rgb*vec3(1.,.42,.22)*uHal*1.4; a=max(a,min(1.,dot(h.rgb,vec3(.33))*uHal)); }
        // warm grade: lifted warm blacks, soft highlight roll-off, gentle sepia
        vec3 bgc=uTransparent>.5?vec3(0):uBg; vec3 full=col+bgc*(1.-a);
        vec3 g=full; g=g/(1.+g*.18*uWarm); g=mix(g,vec3(dot(g,vec3(.3,.59,.11)))*vec3(1.05,1.,.9),.12*uWarm); g+=vec3(.03,.02,.012)*uWarm*(1.-g);
        g*=1.+(hash(vec2(uFr,7.))-.5)*.05*uK;                               // exposure flicker
        float vg=1.-uVig*.55*pow(length(d*vec2(1.,uRes.y/uRes.x)*1.3),2.2); g*=vg;
        float n=(hash(floor(gl_FragCoord.xy/1.6)+uFr*17.)+hash(floor(gl_FragCoord.xy/1.6)+uFr*5.+3.)-1.)*uGr*.16;   // grain, more in the mids
        g+=n*(.35+.65*(1.-abs(dot(g,vec3(.33))-.45)*1.6));
        if(uDith>0.){ float lv=mix(64.,4.,uDith); g=floor(g*lv+bay(gl_FragCoord.xy+vec2(mod(uFr,2.)*2.))) /lv; }
        if(uTransparent>.5){ o=vec4(g*a,a); } else o=vec4(clamp(g,0.,1.),1.); }`,
      { uA: src, uH: hal || src, uK: k, uGr: f.grain * k, uHal: hal ? f.halation * k : 0, uWarm: f.warmth * k, uDith: f.dither || 0, uVig: f.vignette * k, uFr: fr,
        uW: [w1 * 1.4 * k * E.scale * (f.weave ?? 1), (w2 * 1.0 + Math.sin(t * 1.3) * .6) * k * E.scale * (f.weave ?? 1)] });
  },
  out(E, src) { return E.run(`void main(){ vec4 c=texture(uA,vUv); vec3 col=c.a>0.?c.rgb/c.a:vec3(0); o=outc(col,c.a); }`, { uA: src }); },
  over(E, top, bottom) { return E.run(`void main(){ vec4 a=texture(uA,vUv), b=texture(uB,vUv); o=a+b*(1.-a.a); }`, { uA: top, uB: bottom }); },
  add(E, a, b, k = 1) { return E.run(`uniform float uK; void main(){ vec4 x=texture(uA,vUv), y=texture(uB,vUv)*uK; o=vec4(x.rgb+y.rgb, clamp(max(x.a,y.a),0.,1.)); }`, { uA: a, uB: b, uK: k }); },
};

// ---------- reusable timing helpers ----------
const A = {
  // loop time (seconds) with optional frame stepping (GIFs often run at 10-25 fps)
  time(t, D, fps = 0) { let x = ((t % D) + D) % D; if (fps > 0) x = Math.floor(x * fps + 1e-6) / fps; return x; },
  // SMOOTH LOOPS (Rowan: "smooth loop should always be preferred, across all effects"): anything that repeats over the loop
  // (spins, drifts, scrolls, waves) must come back to where it started. snap(v, unit) rounds v to the nearest non-zero multiple of
  // the amount after which the picture repeats (unit = 1 for a full cycle, 1/sides for an N-sided prism...), keeping its sign.
  snap(v, unit = 1) { if (!v) return 0; const k = Math.round(v / unit) || Math.sign(v); return k * unit; },
  // a point going once round a circle per loop (x times): feed it into noise instead of a straight time drift so the noise
  // pattern returns exactly to its start: noise(p + A.ring(t, D, r)) instead of noise(p + t*speed)
  ring(t, D, r = 1, times = 1) { const a = 2 * Math.PI * times * (((t % D) + D) % D) / D; return [Math.cos(a) * r, Math.sin(a) * r]; },
  // one line of text at a time: which line, progress inside its slot, is it the last one
  wordCycle(tt, D, N) { const L = D / N, w = Math.min(N - 1, Math.floor(tt / L)); return { w, s: (tt - w * L) / L, last: w === N - 1, L }; },
  // stagger: delay (0..1 of the move) for letter g, "left" | "right" | "center" | "random"
  delay(g, amount, mode = "left") {
    const n = Math.max(1, g.lineLen - 1), i = g.li;
    const k = mode === "right" ? (n - i) / n : mode === "center" ? Math.abs(i - n / 2) / (n / 2 || 1) : mode === "random" ? rnd(g.k, 3) : i / n;
    return k * amount;
  },
  // in -> hold -> out envelope (0..1) over s in [0,1]
  env(s, inEnd, outStart, outEnd = 1, ease = Ease.inOutCubic) { return ease(seg(s, 0, inEnd)) * (1 - ease(seg(s, outStart, outEnd))); },
};

// ---------- phase timelines: every effect's timing as named phases you can resize and re-curve ----------
// def.phases = [{ id, label, dur (seconds), ease }]. Values can be overridden per state: P["t:" + id], P["e:" + id].
const EASES = {
  linear: Ease.lin, smooth: Ease.inOutCubic, "smooth+": Ease.inOutExpo, "fast start": Ease.outCubic, "slow start": Ease.inCubic,
  snap: Ease.snap, overshoot: t => Ease.outBack(t), bounce: Ease.outElastic,
};
class Timeline {
  constructor(def, P = {}) {
    this.ph = (def.phases || []).map(p => ({ ...p, dur: Math.max(0.01, +(P["t:" + p.id] ?? p.dur)), ease: P["e:" + p.id] ?? p.ease ?? "smooth" }));
    let acc = 0; this.ph.forEach(p => { p.start = acc; acc += p.dur; p.end = acc; }); this.D = acc || def.duration || 3;
    this.by = Object.fromEntries(this.ph.map(p => [p.id, p]));
  }
  // eased progress of a phase at time t: 0 before it, 0..1 inside, 1 after
  p(id, t) { const q = this.by[id]; if (!q) return 0; const x = seg(t, q.start, q.end); return (EASES[q.ease] || Ease.inOutCubic)(x); }
  // raw (linear) progress
  raw(id, t) { const q = this.by[id]; return q ? seg(t, q.start, q.end) : 0; }
  // which phase is playing
  at(t) { return this.ph.find(p => t < p.end) || this.ph[this.ph.length - 1]; }
}
const TL = (fx, P) => new Timeline(fx, P);

// ---------- point cloud: any layer becomes a cloud of 3D points (depth from brightness / thickness), rotatable ----------
const PTS_VS = `#version 300 es
precision highp float; uniform sampler2D uSrc, uDepthTex; uniform vec2 uGrid, uRes; uniform float uYaw,uPitch,uDepth,uPersp,uSize,uJit,uT,uScan,uZ,uLayer,uScatter;
out vec4 vC; out float vScan;
float h1(float n){return fract(sin(n)*43758.5453);}
void main(){ float id=float(gl_VertexID); vec2 g=vec2(mod(id,uGrid.x),floor(id/uGrid.x)); vec2 uv=(g+.5+vec2(h1(id)-.5,h1(id+7.)-.5)*uJit)/uGrid;
  vec4 c=texture(uSrc,uv); float a=c.a; float d=texture(uDepthTex,uv).a;
  if(uLayer>.5){ a=d; }                                            // layer mode: depth texture is the mask for this slice (e.g. side walls)
  vec2 ar=vec2(uRes.x/uRes.y,1.); vec3 p=vec3((uv-.5)*ar*2., uLayer>.5? uZ*uDepth : (d-.5)*uDepth*2.);
  p.z+=(h1(id+3.)-.5)*uJit*.004*uDepth;
  if(uScatter>0.){ vec3 dir=vec3(h1(id*1.31)-.5,h1(id*2.17)-.5,h1(id*3.73)-.5); p+=normalize(dir+1e-4)*uScatter*(.3+1.7*h1(id*5.9))*(.6+.4*length(p.xy)); }   // points fly apart and back
  float cy=cos(uYaw), sy=sin(uYaw), cx=cos(uPitch), sx=sin(uPitch);
  p=vec3(cy*p.x+sy*p.z, p.y, -sy*p.x+cy*p.z); p=vec3(p.x, cx*p.y-sx*p.z, sx*p.y+cx*p.z);
  float w=1./(1.+p.z*uPersp); vec2 s=p.xy*w/ar;
  gl_Position=vec4(s,0.,1.); gl_PointSize=uSize*w*(a>.02?1.:0.);
  vScan=p.y; vC=vec4(c.rgb/max(c.a,1e-3),a); }`;
const PTS_FS = `#version 300 es
precision highp float; in vec4 vC; in float vScan; uniform vec3 uTint; uniform float uTintK,uBright,uScanLine,uT; out vec4 o;
void main(){ vec2 q=gl_PointCoord-.5; float d=length(q); float a=smoothstep(.5,.15,d)*vC.a*uBright;
  float scan=uScanLine>0.?(.35+.65*smoothstep(.06,0.,abs(fract(vScan*.5+uT*.35)-.5)-.0)):1.;
  vec3 c=mix(vC.rgb,uTint,uTintK)*scan; o=vec4(c*a,a); }`;
Engine.prototype.points = function (src, depthSrc, o) {
  const gl = this.gl;
  if (!this._pp) { const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, PTS_VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, PTS_FS)); gl.linkProgram(p);
    const u = {}; for (const n of ["uSrc", "uDepthTex", "uGrid", "uRes", "uYaw", "uPitch", "uDepth", "uPersp", "uSize", "uJit", "uT", "uTint", "uTintK", "uBright", "uScanLine", "uZ", "uLayer", "uScatter"]) u[n] = gl.getUniformLocation(p, n);
    this._pp = { p, u, vao: gl.createVertexArray() }; }
  const P = this._pp, out = o.target || this.tmp(), gx = Math.round(o.density * this.w / this.h * (o.colScale ?? 1)), gy = Math.round(o.density * (o.rowScale ?? 1));
  gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, out.w, out.h); if (!o.target) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.useProgram(P.p); gl.bindVertexArray(P.vao);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex || src); gl.uniform1i(P.u.uSrc, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthSrc.tex || depthSrc); gl.uniform1i(P.u.uDepthTex, 1);
  gl.uniform2f(P.u.uGrid, gx, gy); gl.uniform2f(P.u.uRes, out.w, out.h);
  gl.uniform1f(P.u.uYaw, o.yaw); gl.uniform1f(P.u.uPitch, o.pitch); gl.uniform1f(P.u.uDepth, o.depth); gl.uniform1f(P.u.uPersp, o.persp ?? .4);
  gl.uniform1f(P.u.uSize, o.size * this.scale); gl.uniform1f(P.u.uJit, o.jitter ?? 1); gl.uniform1f(P.u.uT, o.t || 0);
  gl.uniform3fv(P.u.uTint, o.tint || [1, 1, 1]); gl.uniform1f(P.u.uTintK, o.tintK ?? 0); gl.uniform1f(P.u.uBright, o.bright ?? 1); gl.uniform1f(P.u.uScanLine, o.scan ?? 0);
  gl.uniform1f(P.u.uZ, o.z ?? 0); gl.uniform1f(P.u.uLayer, o.layer ? 1 : 0); gl.uniform1f(P.u.uScatter, o.scatter ?? 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, gx * gy); gl.disable(gl.BLEND); gl.bindVertexArray(this.vao);
  return out;
};

// ---------- stencil pieces: cut the layer into pieces (stencil gaps), label each piece, rank them in a build order ----------
// Returns {tex, n}: tex.r+g = rank/n (16-bit) per pixel, a = inside. Built on the CPU once per layout, cached.
// order: "strokes" = roughly how a hand builds it (per letter, top-left first, with a little shuffle)
Engine.prototype.stencilPieces = function (o) {
  const key = [this.layoutId, this.w, this.h, o.cut, o.gap, o.seed, o.horiz].join("|");
  if (this._sp && this._sp.key === key) return this._sp;
  const src = this.textCanvas; if (!src) return { tex: this.empty, n: 1 };
  const S = Math.max(1, Math.ceil(src.width / 1100)); const W = Math.ceil(src.width / S), H = Math.ceil(src.height / S);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d"); x.drawImage(src, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  // stencil cuts: vertical cuts at a pitch that wanders, a couple of horizontal cuts; gaps a few px wide
  let y0 = H, y1 = 0; for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx += 2) if (m[y * W + xx]) { if (y < y0) y0 = y; if (y > y1) y1 = y; break; }
  const lineH = Math.max(8, (y1 - y0) / Math.max(1, (this.lines || [1]).length));
  const pitch = Math.max(4, o.cut * lineH), gap = Math.max(1, Math.round(o.gap * lineH));
  let cx = pitch * (0.3 + rnd(o.seed, 1) * .5);
  while (cx < W) { const c0 = Math.round(cx); for (let y = 0; y < H; y++) for (let k = 0; k < gap; k++) if (c0 + k < W) m[y * W + c0 + k] = 0; cx += pitch * (0.6 + rnd(cx, o.seed) * .9); }
  for (let h = 0; h < (o.horiz ?? 2); h++) { const cy = Math.round(y0 + (y1 - y0) * (0.3 + rnd(h, o.seed + 3) * .4)); const x0 = rnd(h, o.seed + 9) * W * .3;
    for (let xx = Math.round(x0); xx < W; xx++) if (rnd(Math.floor(xx / pitch), h + o.seed) < .55) for (let k = 0; k < gap; k++) if (cy + k < H) m[(cy + k) * W + xx] = 0; }
  // connected components (4-neighbour flood fill)
  const lab = new Int32Array(W * H).fill(-1); const comps = []; const st = [];
  for (let i = 0; i < W * H; i++) { if (!m[i] || lab[i] >= 0) continue; const id = comps.length; let sx = 0, sy = 0, n = 0, minx = 1e9, miny = 1e9; st.push(i); lab[i] = id;
    while (st.length) { const j = st.pop(); const px = j % W, py = (j / W) | 0; sx += px; sy += py; n++; if (px < minx) minx = px; if (py < miny) miny = py;
      for (const q of [j - 1, j + 1, j - W, j + W]) { if (q < 0 || q >= W * H || (q === j - 1 && px === 0) || (q === j + 1 && px === W - 1)) continue; if (m[q] && lab[q] < 0) { lab[q] = id; st.push(q); } } }
    comps.push({ id, n, cx: sx / n, cy: sy / n, minx, miny }); }
  // build order: left to right in coarse columns (like going letter by letter), top first inside a column, a little shuffle
  const col = pitch * 2.2;
  // o.order: "spread" = pieces all over the word at once (each step adds strokes everywhere, like the GIF); "letters" = left to right
  const ord = comps.filter(c => c.n > 6).sort(o.order === "letters"
    ? (a, b) => (Math.floor(a.minx / col) - Math.floor(b.minx / col)) || (a.miny - b.miny)
    : (a, b) => (rnd(a.id, o.seed) + (a.miny / H) * .35) - (rnd(b.id, o.seed) + (b.miny / H) * .35));
  const rank = new Float32Array(comps.length).fill(-1); ord.forEach((c, i) => rank[c.id] = (i + .5) / ord.length);
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const i = y * W + xx, o4 = ((H - 1 - y) * W + xx) * 4, r = lab[i] >= 0 ? rank[lab[i]] : -1;
    if (r >= 0) { const v = Math.round(r * 65535); out[o4] = v >> 8; out[o4 + 1] = v & 255; out[o4 + 2] = Math.round(rnd(lab[i], 17) * 255); out[o4 + 3] = 255; } }
  const gl = this.gl; if (this._sp && this._sp.tex) gl.deleteTexture(this._sp.tex);
  const tex = this.texFrom(out, W, H); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return this._sp = { key, tex, n: ord.length };
};
