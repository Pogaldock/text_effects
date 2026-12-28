// fxkit: shared building blocks for the saved-GIF effects (batch 4 on). Every block takes a layer (text OR image, or any
// mask) and returns a layer, so the same blocks work later on video frames. Grouped by family:
//   fields   - the layer re-drawn as a pattern: lines, dots, pills, bars, metaballs
//   rows     - the text repeated in rows with per-row scale/warp/flip
//   styles   - the same text in another font (style swaps), fitted like the main layout
//   cycles   - one glyph / one line at a time
"use strict";

// ---------- styles: any text in any font, fitted to the frame like the main layout (cached per text/font/size) ----------
const KIT_FONTS = ["Geist", "Jost", "Roboto Condensed", "Archivo Narrow", "Sofia Sans Extra Condensed", "Archivo", "Anton", "Antonio", "Archivo Black", "Barlow Condensed", "Bebas Neue", "DM Serif Display", "Grenze Gotisch", "IBM Plex Mono", "Instrument Serif",
  "Inter", "Jacquard 24", "Major Mono Display", "Fredoka", "Oswald", "Pacifico", "Pinyon Script", "Rubik Mono One", "Space Grotesk", "Space Mono", "Syne", "Unbounded", "UnifrakturMaguntia"];
if (typeof document !== "undefined" && document.fonts) KIT_FONTS.forEach(f => { try { document.fonts.load(`400 40px "${f}"`); document.fonts.load(`700 40px "${f}"`); } catch (e) {} });
Engine.prototype.styledText = function (lines, s = {}) {
  // image mode (Rowan's logo etc.): effects ask for text, they get the image, fitted like the text would be
  if (this.imageMode && this.imgSrc) {
    const key = ["img", this.layoutId, s.size, s.margin, this.w, this.h].join("|"); this._st = this._st || new Map(); if (this._st.has(key)) return this._st.get(key);
    const { w, h } = this, img = this.imgSrc, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
    const fit = Math.min(w * (s.margin || .86) / img.width, h * .9 * Math.min(1, (s.size || .2) / .45) / img.height);
    x.drawImage(img, (w - img.width * fit) / 2, (h - img.height * fit) / 2, img.width * fit, img.height * fit);
    const tex = this.canvasTex(c); this._st.set(key, tex); return tex;
  }
  // s: {font, weight, italic, size (of min side), leading, tracking, upper, margin}
  const font = s.font || "Inter", weight = s.weight || 700, ready = !document.fonts || document.fonts.check(`${weight} 40px "${font}"`);
  const L = (Array.isArray(lines) ? lines : String(lines).split("\n")).map(l => s.upper ? l.toUpperCase() : l);
  const key = [L.join("\n"), font, weight, s.italic, s.size, s.leading, s.tracking, s.margin, this.w, this.h, ready].join("|");
  this._st = this._st || new Map();
  if (this._st.has(key)) return this._st.get(key);
  const { w, h } = this, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  const fs = (s.size || .2) * Math.min(w, h), lh = fs * (s.leading || 1.05), f = `${s.italic ? "italic " : ""}${weight} ${fs}px "${font}", sans-serif`;
  x.font = f; try { x.letterSpacing = ((s.tracking || 0) * fs) + "px"; } catch (e) {}
  let mw = 1; L.forEach(l => mw = Math.max(mw, x.measureText(l).width));
  const sc = Math.min(1, w * (s.margin || .86) / mw, h * .9 / (L.length * lh));
  x.setTransform(sc, 0, 0, sc, w / 2 * (1 - sc), h / 2 * (1 - sc)); x.font = f; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fff";
  try { x.letterSpacing = ((s.tracking || 0) * fs) + "px"; } catch (e) {}
  L.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (L.length - 1) / 2) * lh));
  const tex = this.canvasTex(c);
  if (this._st.size > 40) { for (const v of this._st.values()) this.gl.deleteTexture(v); this._st.clear(); }
  this._st.set(key, tex); return tex;
};
// a sampler-friendly layer from a texture (so blocks can treat it like any other layer)
const asLayer = (E, tex) => E.run(`void main(){ o=texture(uA,vUv); }`, { uA: tex });

// GLSL shared by the row / field blocks
const KIT_GLSL = `
float msk(sampler2D s, vec2 uv){ return (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?0.:texture(s,uv).a; }
// sample the text box as one strip: x in -0.5..0.5 of the box width, r in 0..1 of the box height (bottom->top)
float strip(sampler2D s, float x, float r){ return msk(s, vec2(mix(uBox.x,uBox.z,x+.5), mix(uBox.y,uBox.w,r))); }
`;

const K = {
  // ---------- fields ----------
  // Line field (GIF 0153, 0164, 0163, 0448): horizontal lines across the frame. Where the (blurred) layer is, the lines bend,
  // bunch up and thicken. inside>0 = only draw lines inside the layer (striped letters); wave = sideways sine running along the lines.
  lines(E, src, o = {}) {
    const b = E.blur(src, (o.soft ?? 18) * E.scale);
    return E.run(KIT_GLSL + `uniform sampler2D uS; uniform float uPitch,uThick,uBend,uTh,uIn,uWave,uWf,uT,uAng,uOut;
      void main(){ vec2 px=vUv*uRes/uScale; float a=uAng*PI/180.; vec2 r=mat2(cos(a),-sin(a),sin(a),cos(a))*px;
        float m=texture(uA,vUv).a, hard=texture(uS,vUv).a;
        float y=r.y + uBend*m*uPitch*1.6 + uWave*uPitch*sin(r.x*uWf*.01+uT*6.283+floor(r.y/uPitch)*.7);
        float f=abs(fract(y/uPitch)-.5)*2.;                                  // 0 at line centre .. 1 between
        float th=clamp(uThick*(1.+uTh*m),0.,1.);
        float w=fwidth(y/uPitch)*2.; float line=smoothstep(th+w,th-w,1.-f);
        float keep=mix(1.,hard,uIn); line*=keep; if(uOut>0.) line*=mix(1.,1.-hard,uOut);
        o=vec4(uInk*line,line); }`, { uA: b, uS: src, uPitch: o.pitch ?? 14, uThick: o.thick ?? .3, uBend: o.bend ?? 1, uTh: o.thicken ?? 1.2,
      uIn: o.inside ?? 0, uWave: o.wave ?? 0, uWf: o.waveFreq ?? 3, uT: o.t ?? 0, uAng: o.angle ?? 0, uOut: o.outside ?? 0 });
  },
  // Dot field (GIF 0137, 0068 family): a dot grid over the frame, each dot's size from the layer (letters become solid where dots merge)
  dots(E, src, o = {}) {
    const b = E.blur(src, (o.soft ?? 4) * E.scale);
    return E.run(`uniform float uCell,uMin,uMax,uAng; void main(){ vec2 px=vUv*uRes/uScale; float a=uAng*PI/180.; vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*px/uCell;
        vec2 c=floor(p)+.5; vec2 cuv=(mat2(cos(a),sin(a),-sin(a),cos(a))*(c*uCell))*uScale/uRes; float m=texture(uA,clamp(cuv,0.,1.)).a;
        float here=texture(uA,vUv).a; float r=mix(uMin,uMax,max(m,here)); float d=length(p-c); float w=fwidth(d);
        float dot_=smoothstep(r+w,r-w,d); float a2=max(dot_,smoothstep(.55,.75,here)); o=vec4(uInk*a2,a2); }`,
      { uA: b, uCell: o.cell ?? 16, uMin: o.min ?? .12, uMax: o.max ?? .75, uAng: o.angle ?? 0 });
  },
  // Pill rows (GIF 0071 LED dashes): the layer re-drawn as rows of rounded horizontal dashes. squeeze (per row, 0..1) pulls each
  // row's dashes toward the centre column (0 = all on one vertical line); skew slants the rows apart.
  pills(E, src, o = {}) {
    return E.run(`uniform float uRow,uSeg,uGap,uPr,uStag,uSkew,uRound; uniform vec2 uCen;
      void main(){ vec2 px=vUv*uRes/uScale; float row=floor(px.y/uRow); float ry=fract(px.y/uRow);
        float pr=clamp(uPr*(1.+uStag)-uStag*hash1(row*7.31),0.,1.); pr=pr*pr*(3.-2.*pr);
        float cx=uCen.x*uRes.x/uScale; float sx=cx+(px.x-cx)/max(pr,.004)+uSkew*(1.-pr)*(row*uRow-uCen.y*uRes.y/uScale)*.8;
        float seg=floor(sx/uSeg); float sxc=(seg+.5)*uSeg; vec2 suv=vec2(sxc,(row+.5)*uRow)*uScale/uRes;
        float on=step(.5,(suv.x<0.||suv.x>1.)?0.:texture(uA,suv).a);
        float lx=fract(sx/uSeg)-.5; float hw=.5-uGap*.5; vec2 q=vec2(max(abs(lx*uSeg*max(pr,.004))-(hw*uSeg*max(pr,.004)-uRow*.35),0.), (ry-.5)*uRow);
        float d=length(q)-uRow*.35*uRound; float a=on*smoothstep(1.,-1.,d); o=vec4(uInk*a,a); }`,
      { uA: src, uRow: o.row ?? 14, uSeg: o.seg ?? 22, uGap: o.gap ?? .35, uPr: o.p ?? 1, uStag: o.stagger ?? .5, uSkew: o.skew ?? 0, uRound: o.round ?? 1, uCen: o.center ?? [.5, .5] });
  },
  // Bars (GIF 0458): vertical bars across the frame. grow 0..1: dots on a baseline -> bars rising to random heights; form 0..1: each
  // bar turns into the slice of the layer in its column (letters made of vertical bars).
  bars(E, src, o = {}) {
    return E.run(`uniform float uW,uGap,uGrow,uForm,uBase,uMaxH,uSd;
      void main(){ vec2 px=vUv*uRes/uScale; float col=floor(px.x/uW); float lx=fract(px.x/uW);
        float inCol=step(uGap*.5,lx)*step(lx,1.-uGap*.5)*step(uBox.x-.01,vUv.x)*step(vUv.x,uBox.z+.01); float k=hash1(col*3.17+uSd);
        float cx01=(col*uW*uScale/uRes.x-uBox.x)/max(.01,uBox.z-uBox.x); float g=clamp(uGrow*1.6-cx01*.6,0.,1.); g=g*g*(3.-2.*g);
        float h=mix(uW*.5, uMaxH*uRes.y/uScale*(.25+.75*k), g); float y=px.y-uBase*uRes.y/uScale;
        float bar=step(0.,y)*step(y,h);
        float f=clamp(uForm*1.5-cx01*.5,0.,1.); float L=step(.5,texture(uA,vec2((col+.5)*uW*uScale/uRes.x,vUv.y)).a);
        float a=inCol*mix(bar,L,f); o=vec4(uInk*a,a); }`,
      { uA: src, uW: o.w ?? 12, uGap: o.gap ?? .35, uGrow: o.grow ?? 1, uForm: o.form ?? 0, uBase: o.base ?? .42, uMaxH: o.maxH ?? .25, uSd: o.seed ?? 0 });
  },
  // Metaballs (GIF 0138 SOFT): the layer rebuilt from soft balls on a jittered grid; returns a height field (alpha) for shading
  balls(E, src, o = {}) {
    return E.run(`uniform float uCell,uR,uJit,uT;
      void main(){ vec2 ar=aspect(); vec2 p=vUv*ar/uCell; vec2 b=floor(p); float f=0.;
        for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 c=b+vec2(i,j); vec2 jt=vec2(noise(c*1.7+uT),noise(c*2.3-uT))-.5;
          vec2 cc=c+.5+jt*uJit; vec2 uv=cc*uCell/ar; float m=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?0.:texture(uA,uv).a;
          float R=1.45*uR*(.75+.5*hash(c))*m; vec2 d=p-cc; float q=max(0.,1.-dot(d,d)/max(R*R,1e-4)); f+=q*q*q; }
        o=vec4(f); }`, { uA: src, uCell: o.cell ?? .06, uR: o.r ?? .6, uJit: o.jitter ?? .8, uT: o.t ?? 0 });
  },
  // Shade a ball field as soft translucent grey spheres with bright rims (the SOFT look)
  shadeBalls(E, field, o = {}) {
    return E.run(`uniform float uTh,uRim; void main(){ float f=texture(uA,vUv).r; float aa=fwidth(f)*1.5+1e-4; float a=smoothstep(uTh-aa,uTh+aa,f);
        float e=clamp((f-uTh)/.55,0.,1.);                                 // 0 at the rim .. 1 deep inside
        float rim=pow(1.-e,3.)*uRim; float core=.18+.32*sqrt(e); vec2 g=vec2(dFdx(f),dFdy(f)); float hl=smoothstep(.0,.08,-g.x-g.y)*(1.-e)*.5;
        vec3 c=uInk*(core+rim+hl); o=vec4(c*a,a); }`, { uA: field, uTh: o.threshold ?? .25, uRim: o.rim ?? .9 });
  },
  // ---------- rows ----------
  // The text box repeated in rows down the frame. rowH(i) and scale handled in GLSL via uniforms:
  //   n rows centred on centre, each row height = base * pow(decay, |i|), horizontal scale = 1 + flare * |y-.5|^pw, odd rows mirrored (flip)
  rows(E, src, o = {}) {
    return E.run(KIT_GLSL + `uniform float uH,uDecay,uFlare,uPw,uFlip,uWave,uWf,uT,uW,uTop;
      void main(){ float y=vUv.y; float x=vUv.x-.5;
        // walk rows from the anchor (top or centre) to find which row this pixel is in
        float acc=uTop>.5?1.:.5+uH*.5, h=uH, r=-1.; float idx=0.;
        for(int i=0;i<40;i++){ float y1=acc-h; if(y<=acc&&y>y1){ r=(y-y1)/h; idx=float(i); break; } acc=y1; h*=uDecay; if(h<.002) break; }
        if(uTop<.5 && r<0.){ acc=.5+uH*.5; h=uH; for(int i=1;i<40;i++){ float y0=acc; h*=uDecay; float y1=y0+h; if(y>y0&&y<=y1){ r=(y-y0)/h; idx=-float(i); break; } acc=y1; if(h<.002) break; } }
        if(r<0.){ o=vec4(0); return; }
        float sx=1.+uFlare*pow(abs(y-.5)*2.,uPw); float flip=mod(abs(idx),2.)>.5?uFlip:0.; if(flip>.5) r=1.-r;
        float xx=x/(uW*sx)+uWave*sin(r*3.+uT*6.283+idx*.8)*.0; float wy=uWave*sin(x*uWf+uT*6.283+idx*.9)*.5;
        float a=strip(uA,xx,clamp(r+wy,0.,1.)); o=vec4(uInk*a,a); }`,
      { uA: src, uH: o.h ?? .3, uDecay: o.decay ?? 1, uFlare: o.flare ?? 0, uPw: o.pow ?? 2, uFlip: o.flip ?? 0, uWave: o.wave ?? 0, uWf: o.waveFreq ?? 12, uT: o.t ?? 0,
        uW: o.w ?? 1, uTop: o.top ? 1 : 0 });
  },
  // ---------- cycles ----------
  // one glyph at a time, centred and enlarged (anim for E.letters). i = glyph index (float, fractional = crossfade)
  oneGlyph(g, i, zoom = 1) { const k = Math.round(i) % g.n; if (g.k !== k) return { op: 0 }; return { x: .5 - g.u, y: .5 - g.v, sx: zoom, sy: zoom }; },
  // arc warp of a layer (WordArt "arch"): rows lifted by a parabola of x
  arch(E, src, amount) { return F.bend(E, src, -amount, 2); },
  // thicken/thin a layer (weight change): blur + threshold. amount > 0 bolder, < 0 thinner
  weight(E, src, amount) {
    if (Math.abs(amount) < .01) return src; const b = E.blur(src, Math.abs(amount) * E.scale);
    return E.run(`uniform float uT; void main(){ float m=texture(uA,vUv).a; float aa=fwidth(m)+.004; float a=smoothstep(uT-aa,uT+aa,m); o=vec4(uInk*a,a); }`, { uA: b, uT: amount > 0 ? .5 - Math.min(.42, amount * .02) : .5 + Math.min(.4, -amount * .02) });
  },
};

// ---------- overlays: anything drawn with the 2D canvas each frame (labels, boxes, numbers, UI) as a layer ----------
Engine.prototype.canvasLayer = function (draw) {
  const { w, h, gl } = this;
  if (!this._ov || this._ov.w !== w || this._ov.h !== h) { const c = document.createElement("canvas"); c.width = w; c.height = h; this._ov = { c, x: c.getContext("2d"), w, h, tex: gl.createTexture() }; this.params && (gl.bindTexture(gl.TEXTURE_2D, this._ov.tex), this.params(gl.TEXTURE_2D, true)); }
  const o = this._ov; o.x.setTransform(1, 0, 0, 1, 0, 0); o.x.clearRect(0, 0, w, h); draw(o.x, w, h);
  gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  return asLayer(this, o.tex);   // copy into a pooled target so the next canvasLayer call can reuse the texture
};
// glyph boxes in screen pixels (top-left origin) for overlays: [{x,y,w,h,g}]
Engine.prototype.glyphBoxes = function (pad = .72) {
  return (this.glyphs || []).map(g => { const bh = g.chh * this.h * .6, ww = g.cw * this.w * pad * .75;
    const cx = g.u * this.w, cy = (1 - g.v) * this.h; return { x: cx - ww / 2, y: cy - bh / 2, w: ww, h: bh, g }; });
};

Object.assign(K, {
  // ---------- op-art patterns (b/w), with the layer shifting the pattern's phase so letters appear as a pattern break ----------
  // mode: 0 flowing contour stripes, 1 pinwheel spiral, 2 diagonal zigzag, 3 straight grating, 4 concentric rings
  op(E, src, mode, o = {}) {
    const b = E.blur(src, (o.soft ?? 2) * E.scale);
    return E.run(`uniform float uMode,uF,uT,uShift,uRot,uTw,uAng; uniform vec2 uC1;
      float pat(vec2 p, float sh){ float v;
        if(uMode<.5){ vec2 r=p*.55+vec2(uT*.12,-uT*.08); v=(noise(r)+.45*noise(r*2.1+3.7)+.2*noise(r*4.3+1.1))*uF*1.1+sh; }
        else if(uMode<1.5){ vec2 d=p-uC1; float r=length(d), a=atan(d.y,d.x); v=(a/6.2831)*uF*.5+r*uTw+uT*uRot+sh; }
        else if(uMode<2.5){ vec2 q=abs(fract(p*.35)-.5); v=(q.x+q.y)*uF+uT+sh; v+=step(.5,fract(p.x*.35))*0.; }
        else if(uMode<3.5){ float a=uAng; v=dot(p,vec2(cos(a),sin(a)))*uF+uT+sh; }
        else { v=length(p-uC1)*uF+uT+sh; }
        return v; }
      void main(){ vec2 p=(vUv-.5)*aspect()*4.; float m=texture(uA,vUv).a;
        float v=pat(p, m*uShift); float s=sin(v*6.2831); float w=fwidth(s)*1.2; float a=smoothstep(-w,w,s);
        o=vec4(mix(uBg,uInk,a),1.); }`, { uA: b, uMode: mode, uF: o.freq ?? 6, uT: o.t ?? 0, uShift: o.shift ?? .5, uRot: o.spin ?? 1, uTw: o.twist ?? 0, uAng: o.angle ?? 0, uC1: o.center ?? [0, 0] });
  },
  // heat / palette map: scalar in alpha -> colour ramp (stops [[pos,[r,g,b]]...]), cycle shifts the ramp
  heat(E, scalar, stops, cycle = 0) {
    const st = stops.slice(0, 8); while (st.length < 8) st.push(st[st.length - 1]);
    return E.run(`uniform float uP2[8]; uniform vec3 uCl[8]; uniform float uCyc; void main(){ float v=fract(clamp(texture(uA,vUv).a,0.,1.)*.999+uCyc);
        vec3 col=uCl[0]; for(int i=1;i<8;i++){ float t=clamp((v-uP2[i-1])/max(1e-4,uP2[i]-uP2[i-1]),0.,1.); if(v>=uP2[i-1]) col=mix(uCl[i-1],uCl[i],t); } o=vec4(col,1.); }`,
      { uA: scalar, uP2: st.map(s => s[0]), uCl: st.flatMap(s => s[1]), uCyc: cycle });
  },
  // a scalar layer (alpha) from an expression of the layer m and position: GLSL snippet returns float
  scalar(E, src, glsl, u = {}) { return E.run(`uniform float uT,uK1,uK2,uK3; void main(){ float m=texture(uA,vUv).a; vec2 p=vUv*aspect(); float v=${glsl}; o=vec4(clamp(v,0.,1.)); }`, { uA: src, uT: 0, uK1: 0, uK2: 0, uK3: 0, ...u }); },
});
// exact GIF frame index at time t (seconds) from the GIF's own frame durations (ms) — for effects that replay a GIF's timing
K.frameAt = (t, durs) => { const T = durs.reduce((a, b) => a + b, 0); let ms = ((t * 1000) % T + T) % T; for (let i = 0; i < durs.length; i++) { if (ms < durs[i]) return i; ms -= durs[i]; } return durs.length - 1; };
// exact signed distance (pixels, negative inside) of a canvas's alpha mask — Felzenszwalb EDT, CPU, for weight changes that
// keep true letter shapes (thin by shrinking the outline, bold/melted by growing it). Returns Float32Array (W*H, top row first).
K.sdfOf = (canvas) => {
  const W = canvas.width, H = canvas.height, d = canvas.getContext("2d").getImageData(0, 0, W, H).data, INF = 1e20;
  const edt = inside => { const g = new Float32Array(W * H); for (let i = 0; i < W * H; i++) g[i] = ((d[i * 4 + 3] > 127) === inside) ? 0 : INF;
    const f = new Float32Array(Math.max(W, H)), z = new Float32Array(Math.max(W, H) + 1), v = new Int32Array(Math.max(W, H)), out = new Float32Array(Math.max(W, H));
    const pass = (n) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; out[q] = (q - p) * (q - p) + f[p]; } };
    for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = g[y * W + x]; pass(H); for (let y = 0; y < H; y++) g[y * W + x] = out[y]; }
    for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = g[y * W + x]; pass(W); for (let x = 0; x < W; x++) g[y * W + x] = out[x]; }
    return g; };
  const outD = edt(true), inD = edt(false), sd = new Float32Array(W * H);   // outD: distance to nearest inside pixel
  for (let i = 0; i < W * H; i++) sd[i] = d[i * 4 + 3] > 127 ? -(Math.sqrt(inD[i]) - .5) : Math.sqrt(outD[i]) - .5;
  return sd;
};
// signed distance -> texture (8-bit, 128 = edge, range +-R px) plus sorted distances so any ink coverage maps to an exact offset
K.sdfTex = (E, sd, W, H, R) => {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), im = x.createImageData(W, H);
  for (let i = 0; i < W * H; i++) { const v = Math.max(0, Math.min(255, 128 + sd[i] * 127 / R)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = v; }
  x.putImageData(im, 0, 0); const sorted = Float32Array.from(sd).sort();
  return { tex: E.canvasTex(c), sorted, R, offsetFor: cov => sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(cov * sorted.length)))] };
};
// signed HORIZONTAL distance (each row on its own): thresholding it shortens or lengthens every horizontal run of ink, so
// vertical stems thin to slivers, curves become crescents and horizontal bars survive (the "weight axis" look of GIF 0069)
K.sdfRows = (canvas, cap = 400) => {
  const W = canvas.width, H = canvas.height, d = canvas.getContext("2d").getImageData(0, 0, W, H).data, sd = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { const o = y * W; let last = -1e9;
    for (let x = 0; x < W; x++) { const ins = d[(o + x) * 4 + 3] > 127; if (x > 0 && ins !== (d[(o + x - 1) * 4 + 3] > 127)) last = x - .5; sd[o + x] = Math.min(cap, x - last); }
    last = 1e9; for (let x = W - 1; x >= 0; x--) { const ins = d[(o + x) * 4 + 3] > 127; if (x < W - 1 && ins !== (d[(o + x + 1) * 4 + 3] > 127)) last = x + .5; const dd = Math.min(sd[o + x], last - x, cap); sd[o + x] = ins ? -dd : dd; } }
  return sd;
};

// Real vertical ink extent of the text inside its box, as [bottom, top] in 0..1 of the box height (measured, not guessed),
// so an effect can crop the box padding exactly without clipping letters. Cached per text and size.
K.inkRows = function (E) {
  const key = [E.layoutId, E.w, E.h].join("|");   // layoutId changes with ANY text/font/size/spacing change (keying on the words alone reused a
  // previous font's height and cut the tops off taller fonts: Rowan's Arial Rounded O in Waterfall)
  E._inkRows = E._inkRows || {};
  if (E._inkRows[key]) return E._inkRows[key];
  const gl = E.gl, W = 128, H = 256, rt = E.rt(W, H);
  E.run(`void main(){ o=vec4(texture(uText,vec2(mix(uBox.x,uBox.z,vUv.x),mix(uBox.y,uBox.w,vUv.y))).a); }`, {}, rt);
  const px = new Float32Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, px);
  let lo = H, hi = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > .25) { lo = Math.min(lo, y); hi = Math.max(hi, y); break; }
  gl.deleteTexture(rt.tex); gl.deleteFramebuffer(rt.fb);
  const r = hi < 0 ? [0, 1] : [lo / H, (hi + 1) / H]; E._inkRows = { [key]: r }; return r;
};

// Shared "split" choice for effects that show the text one piece at a time: 0 = letters, 1 = words, 2 = lines, 3 = whole text.
// Every such effect should offer it as a param (SPLIT_PARAM) so the same effect works for titles (letters) and captions (words).
const SPLIT_PARAM = [0, 3, 0, 1, "show one at a time: 0 letters, 1 words, 2 lines, 3 whole text"];
K.units = function (E, mode) {
  if (E.imageMode) return ["\u25A0image"];   // an image is one piece, whatever the split
  const lines = (E.lines && E.lines.length ? E.lines : [""]).map(l => l.trim()).filter(Boolean);
  const m = Math.round(mode || 0);
  if (m === 3) return [lines.join("\n")];
  if (m === 2) return lines;
  if (m === 1) return lines.join(" ").split(/\s+/).filter(Boolean);
  return [...lines.join("")].filter(c => c.trim());
};
// Vertical ink extent [bottom, top] (0..1 of the frame) of any texture, measured once per key (e.g. "word|font|layoutId").
K.inkSpanTex = function (E, tex, key) {
  E._inkSpan = E._inkSpan || new Map(); if (E._inkSpan.has(key)) return E._inkSpan.get(key);
  const gl = E.gl, W = 128, H = 256, rt = E.rt(W, H);
  E.run(`void main(){ o=vec4(texture(uA,vUv).a); }`, { uA: tex }, rt);
  const px = new Float32Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, px);
  let lo = H, hi = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > .25) { lo = Math.min(lo, y); hi = Math.max(hi, y); break; }
  gl.deleteTexture(rt.tex); gl.deleteFramebuffer(rt.fb);
  const r = hi < 0 ? [0, 1] : [lo / H, (hi + 1) / H]; if (E._inkSpan.size > 64) E._inkSpan.clear(); E._inkSpan.set(key, r); return r;
};
