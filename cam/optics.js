// Real old cameras, rebuilt from how light went through them, run live on the GPU.
// Chain: lens (chromatic aberration, distortion, field softness, vignetting) -> scene light (linear, clipped lights given
// back their energy) -> glass scatter (veiling glare, soft-focus halo) -> aperture diffraction (star sprites measured
// from the blade shape, placed on real point lights) -> sensor or film (CCD column smear / film + print LUT) -> grain.
// The colour science (film negative + print) and the star shapes are baked offline (cam/optics/*.png) from the
// Python models in the mockups, so the live result matches what was approved there.
"use strict";
const OPT = (() => {
  const CAMS = {
    "Disposable": { lens: { ca: 1.2, dist: 1, soft: 1.2, vig: 1.1 }, hdr: 14, glare: .25, halo: 0, star: null, sensor: "film", lut: "film_warm", grain: [1.6, .035], leak: .25 },
    "2004 CCD": { lens: { ca: .8, dist: .6, soft: .6, vig: .5 }, hdr: 0, glare: 0, halo: 0, star: null, sensor: "ccd", grain: [1, .018], smear: 1 },
    "35mm point & shoot": { lens: { ca: .6, dist: 1, soft: .8, vig: .8 }, hdr: 14, glare: .15, halo: 0, star: null, sensor: "film", lut: "film_warm", grain: [1.3, .028] },
    "Faded print": { lens: { ca: .5, dist: 1, soft: 1, vig: .7 }, hdr: 8, glare: .2, halo: .15, star: null, sensor: "film", lut: "film_faded", grain: [1.8, .03] },
    "Soft focus dream": { lens: { ca: .6, dist: 1, soft: .4, vig: .6 }, hdr: 40, glare: .35, halo: .55, star: ["star6", 1.0, 110], sensor: "film", lut: "film_warm", grain: [1.2, .018] },
    "Star filter": { lens: { ca: .3, dist: .5, soft: .2, vig: .4 }, hdr: 40, glare: .25, halo: .3, star: ["cross4", 1.6, 170], sensor: "film", lut: "film_warm", grain: [1.3, .02] },
    "Night haze": { lens: { ca: 1, dist: 1, soft: .8, vig: .6 }, hdr: 40, glare: .3, halo: .2, star: ["star8", 1.2, 130], sensor: "film", lut: "film_warm", grain: [1.4, .02] },
  };
  const tex = {}; let peaks = [], frameN = 0, pk = null;
  function load(E, name) {
    if (tex[name] !== undefined) return tex[name];
    tex[name] = null; const im = new Image(); im.src = "optics/" + name + ".png";
    im.onload = () => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; tex[name] = { t: E.texFrom(d, c.width, c.height), w: c.width, h: c.height }; };
    return null;
  }
  function preload(E) { for (const n of ["star6", "star8", "cross4", "film_warm", "film_faded"]) load(E, n); }

  // find the brightest small point lights on a tiny copy (read back every few frames, so the GPU never waits each frame)
  function findPeaks(E, small) {
    const gl = E.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, small.fb);
    const w = small.w, h = small.h, buf = new Float32Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, buf);
    const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = buf[i * 4];
    const out = [];
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const v = L[y * w + x]; if (v < .86) continue;
      let isMax = true, patch = 0;
      for (let j = -2; j <= 2 && isMax; j++) for (let i = -2; i <= 2; i++) { const u = L[(y + j) * w + x + i]; if (u > v) { isMax = false; break; } patch += Math.max(0, (u - .86) / .14); }
      if (isMax && patch < 14) out.push([(x + .5) / w, (y + .5) / h, patch]);   // big bright areas (walls, windows) don't sparkle
    }
    out.sort((a, b) => b[2] - a[2]); return out.slice(0, 14);
  }

  function render(E, src, name, amount, t) {
    const C = CAMS[name], sc = E.scale, k = amount;
    // 1. lens: each colour focuses at a slightly different size, barrel distortion, light falls off to the corners
    let x = E.run(`uniform float uCA,uDist,uVig;
      void main(){ vec2 c=(vUv-.5)*2.; float r2=dot(c,c)*.5;
        vec2 cc=c*(1.+.06*uDist*r2); vec3 col;
        col.r=texture(uA,cc*(1.+.006*uCA)*.5+.5).r; col.g=texture(uA,cc*.5+.5).g; col.b=texture(uA,cc*(1.-.006*uCA)*.5+.5).b;
        float v=clamp(1.-.5*uVig*pow(r2,1.2),0.,1.); o=vec4(col*v,1.); }`, { uA: src, uCA: C.lens.ca * k, uDist: C.lens.dist * k, uVig: C.lens.vig * k });
    // 2. field curvature: centre sharp-ish, the edges smear
    const b1 = E.blur(x, 1.2 * C.lens.soft * k * sc), b2 = E.blur(x, 4 * C.lens.soft * k * sc);
    x = E.run(`uniform sampler2D uB1,uB2; uniform float uK; void main(){ vec2 c=(vUv-.5)*2.; float r2=dot(c,c)*.5; vec3 a=texture(uA,vUv).rgb;
        a=mix(a,texture(uB1,vUv).rgb,.45*uK); float m=clamp(r2*.9*uK,0.,1.); o=vec4(mix(a,texture(uB2,vUv).rgb,m),1.); }`, { uA: x, uB1: b1, uB2: b2, uK: Math.min(k, 1.5) });
    // 3. scene light: back to linear, clipped lights get back the energy the phone threw away
    let L = E.run(`uniform float uHdr; void main(){ vec3 s=texture(uA,vUv).rgb; vec3 l=pow(s,vec3(2.2)); float y=dot(s,vec3(.3,.59,.11));
        float hi=pow(clamp((y-.82)/.18,0.,1.),2.); o=vec4(l*(1.+hi*uHdr),1.); }`, { uA: x, uHdr: C.hdr * k });
    // 4. glass scatter: veiling glare (long tails) and the soft-focus halo around a sharp core
    if (C.glare > 0 || C.halo > 0) {
      const g1 = E.blur(L, 6 * sc), g2 = E.blur(L, 24 * sc), g3 = E.blur(L, 70 * sc), h1 = E.blur(L, 9 * sc), h2 = E.blur(L, 26 * sc);
      L = E.run(`uniform sampler2D uG1,uG2,uG3,uH1,uH2; uniform float uGl,uHa; void main(){ vec3 e=texture(uA,vUv).rgb;
          vec3 gl=texture(uG1,vUv).rgb*.5+texture(uG2,vUv).rgb*.3+texture(uG3,vUv).rgb*.2; e=mix(e,gl,uGl);
          vec3 ha=texture(uH1,vUv).rgb*.6+texture(uH2,vUv).rgb*.4; e=mix(e,ha*1.05,uHa); o=vec4(e,1.); }`,
        { uA: L, uG1: g1, uG2: g2, uG3: g3, uH1: h1, uH2: h2, uGl: C.glare * k, uHa: C.halo * k });
    }
    // 5. aperture diffraction: the blade shape's star, placed on the brightest small lights only
    if (C.star && tex[C.star[0]]) {
      if (!pk || frameN % 3 === 0) {
        const small = E.run(`void main(){ vec3 s=texture(uA,vUv).rgb; o=vec4(dot(s,vec3(.3,.59,.11)),0,0,1); }`, { uA: x }, "tmp", 96 / E.w);
        peaks = findPeaks(E, small); pk = true;
      }
      if (peaks.length) {
        const P = new Float32Array(14 * 3); const area = (E.w / 96) ** 2;   // the peak finder runs on a 96 px copy: scale each light's patch back to full-size pixels
        peaks.forEach((p, i) => { P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = Math.pow(p[2] * area, 1.3); });
        L = E.run(`uniform sampler2D uStar; uniform float uPk[42]; uniform float uN,uSz,uStr,uCore; void main(){ vec3 e=texture(uA,vUv).rgb;
            vec2 a=vec2(uRes.x/uRes.y,1.); vec3 s=vec3(0);
            for(int i=0;i<14;i++){ if(float(i)>=uN) break; vec2 p=vec2(uPk[i*3],uPk[i*3+1]); vec2 d=(vUv-p)*a*uRes.y/uSz;
              if(abs(d.x)<1.&&abs(d.y)<1.){ vec3 k=texture(uStar,d*.5+.5).rgb; s+=k*k*uPk[i*3+2]*uStr; }
              float r=length((vUv-p)*a*uRes.y)*1080./uRes.y; s+=exp(-r*r/(2.*2.2*2.2))*uPk[i*3+2]*uCore; }   // the saturated white centre
            o=vec4(e+s,1.); }`, { uA: L, uStar: tex[C.star[0]].t, uPk: P, uN: peaks.length, uSz: C.star[2] * sc * 1.6, uStr: C.star[1] * k * .03, uCore: C.star[1] * k * .46 });
      }
    }
    // 6. sensor / film
    let y;
    if (C.sensor === "ccd") {
      // CCD: overexposed charge spills along its whole column while the sensor is read out
      const col = E.run(`void main(){ float s=0.; for(int i=0;i<48;i++){ vec3 c=texture(uA,vec2(vUv.x,(float(i)+.5)/48.)).rgb; s+=max(dot(c,vec3(.3,.59,.11))-.85,0.); } o=vec4(s/48.,0,0,1); }`, { uA: L }, "tmp", .25);
      const bl = E.blur(L, 3 * sc);
      y = E.run(`uniform sampler2D uCol,uBl; uniform float uSm; void main(){ vec3 e=texture(uA,vUv).rgb*1.35;
          float over=max(dot(texture(uBl,vUv).rgb,vec3(.3,.59,.11))-.85,0.);
          e+=texture(uCol,vec2(vUv.x,.5)).r*uSm*9.*vec3(1.,.9,.9)+over*1.2+over*vec3(.7,0.,1.)*.5;
          e*=vec3(.93,1.,1.06); vec3 s=pow(clamp(e,0.,1.),vec3(1./2.2)); o=vec4(s,1.); }`, { uA: L, uCol: col, uBl: bl, uSm: (C.smear || 1) * k });
      const yb = E.blur(y, 1.5 * sc);   // in-camera sharpening (the white halos of early digicams) + chroma at half resolution
      y = E.run(`uniform sampler2D uBl; void main(){ vec3 a=texture(uA,vUv).rgb; vec3 b=texture(uBl,vUv).rgb; vec3 s=a+(a-b)*.9;
          vec2 q=(floor(vUv*uRes/2.)+.5)*2./uRes; vec3 c=texture(uA,q).rgb; float Y=dot(s,vec3(.299,.587,.114)), Yc=dot(c,vec3(.299,.587,.114));
          o=vec4(clamp(vec3(Y)+(c-Yc),0.,1.),1.); }`, { uA: y, uBl: yb });
    } else {
      const lut = tex[C.lut];
      y = E.run(`uniform sampler2D uLut; uniform float uHasLut,uLeak;
        vec3 lut(vec3 c){ c=clamp(c,0.,1.)*31.; float b=floor(c.b), f=c.b-b; vec2 p0=vec2((b*32.+c.r+.5)/1024.,(c.g+.5)/32.), p1=p0+vec2(32./1024.,0.);
          return mix(texture(uLut,p0).rgb,texture(uLut,min(p1,vec2(1.))).rgb,f); }
        void main(){ vec3 e=texture(uA,vUv).rgb; vec3 s=pow(e/(1.+e*.25)*1.25,vec3(1./2.2));     // film takes highlights softly, never a hard clip
          vec3 f=uHasLut>.5?lut(s):s;
          float lx=clamp(1.-vUv.x*2.2,0.,1.); float lk=lx*lx*clamp(1.2-(1.-vUv.y),0.,1.); f+=vec3(1.,.35,.05)*lk*uLeak;   // light leak at the film edge
          o=vec4(f,1.); }`, { uA: L, uLut: lut ? lut.t : null, uHasLut: lut ? 1 : 0, uLeak: (C.leak || 0) * k });
    }
    // 7. grain: clumped dye clouds, strongest in shadows and mids, new every frame
    const [gs, ga] = C.grain;
    y = E.run(`uniform float uGs,uGa,uT; void main(){ vec3 c=texture(uA,vUv).rgb; vec2 p=gl_FragCoord.xy/max(uGs*uRes.y/1080.,.6);
        float n=noise(p+uT*17.3)*2.-1.; n+=(hash(gl_FragCoord.xy+uT*3.1)-.5)*.7;
        vec3 cn=vec3(noise(p*.66+uT*5.1),noise(p*.66+uT*5.1+19.),noise(p*.66+uT*5.1+41.))*2.-1.;
        float m=pow(1.-clamp(dot(c,vec3(.3,.59,.11)),0.,1.),.7)*.8+.2; o=vec4(c+(vec3(n)+cn*.5)*uGa*2.*m,1.); }`,
      { uA: y, uGs: gs, uGa: ga * k, uT: Math.floor(t * 24) % 997 });
    frameN++;
    return y;
  }
  return { CAMS, render, preload, get peaks() { return peaks; } };
})();
