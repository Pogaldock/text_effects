// Real old cameras, rebuilt from how light went through them, run live on the GPU.
// Chain: lens (chromatic aberration, distortion, field softness, vignetting) -> scene light (linear, clipped lights given
// back their energy) -> glass scatter (veiling glare, soft-focus halo) -> aperture diffraction (star sprites measured
// from the blade shape, placed on real point lights) -> sensor or film (CCD column smear / film + print LUT) -> grain.
// The colour science (film negative + print) and the star shapes are baked offline (cam/optics/*.png) from the
// Python models in the mockups, so the live result matches what was approved there.
"use strict";
const OPT = (() => {
  const CAMS = {
    "Disposable": { lens: { ca: 1.2, dist: 1, soft: 1.2, vig: 1.1 }, hdr: 14, glare: .25, halo: 0, star: null, sensor: "film", lut: "film_warm", grain: [1, 0], photons: 22, share: 0.75, leak: .25 },
    "2004 CCD": { lens: { ca: .8, dist: .6, soft: .6, vig: .5 }, hdr: 0, glare: 0, halo: 0, star: null, sensor: "ccd", grain: [1, 0], photons: 36, share: 0.25, smear: 1 },
    "35mm point & shoot": { lens: { ca: .6, dist: 1, soft: .8, vig: .8 }, hdr: 14, glare: .15, halo: 0, star: null, sensor: "film", lut: "film_warm", grain: [1, 0], photons: 30, share: 0.8 },
    "Faded print": { lens: { ca: .5, dist: 1, soft: 1, vig: .7 }, hdr: 8, glare: .2, halo: .15, star: null, sensor: "film", lut: "film_faded", grain: [1, 0], photons: 20, share: 0.8 },
    "Soft focus dream": { lens: { ca: .6, dist: 1, soft: .4, vig: .6 }, hdr: 40, glare: .35, halo: .55, star: ["star6", 1.0, 110], sensor: "film", lut: "film_warm", grain: [1, 0], photons: 40, share: 0.85 },
    "Star filter": { lens: { ca: .3, dist: .5, soft: .2, vig: .4 }, hdr: 40, glare: .25, halo: .3, star: ["cross4", .7, 170], sensor: "film", lut: "film_warm", grain: [1, 0], photons: 40, share: 0.85 },
    // from his refs: sunlit film scans (sprinklers, field, wet hair), saturated, warm highlights, teal shadows
    "Sunlit film": { lens: { ca: .5, dist: .6, soft: .5, vig: .6 }, hdr: 30, glare: .12, halo: .1, star: null, sensor: "film", lut: "film_vivid", grain: [1, 0], photons: 28, share: 0.8 },
    // the running man / dogs / motorbike: a slow shutter that really integrates light over time, then the flash freezes the last instant
    "Slow shutter": { lens: { ca: .5, dist: .6, soft: .4, vig: .6 }, hdr: 30, glare: .1, halo: .1, star: null, sensor: "film", lut: "film_vivid", grain: [1, 0], photons: 28, share: 0.8, shutter: .45, flash: .3 },
    // the blue hand: lens far out of focus, ~5 photons per pixel caught (fitted to the ref's noise), channels partly sharing photons
    "Photon hand": { lens: { ca: .4, dist: 0, soft: 0, vig: .3 }, defocus: .22, ev: -.6, hdr: 6, glare: .15, halo: .1, star: null, sensor: "film", lut: "film_vivid", grain: [1, 0], photons: 5, share: .8 },
    // the ghost figure / blurred profile: black & white, a long shutter, ~5 photons per pixel
    "Photon ghost": { lens: { ca: 0, dist: 0, soft: .6, vig: .5 }, defocus: .15, ev: -1.6, hdr: 4, glare: .2, halo: .1, star: null, sensor: "film", lut: null, grain: [1, 0], photons: 5, share: 1, mono: true, shutter: .3 },
    // the LOL / iris pictures: a photo of a screen, RGB subpixels beating against the camera's own pixel grid
    "Screen rephoto": { lens: { ca: .8, dist: .4, soft: .5, vig: .5 }, hdr: 6, glare: .25, halo: 0, star: null, sensor: "screen", grain: [1, 0], photons: 48, share: 0.6 },
    // the wet hair / lake refs: the sun's reflection on water is thousands of tiny, extremely bright points; with real
    // light energy each one blooms through the slightly defocused lens into a disc and throws short diffraction spikes
    "Sun glints": { lens: { ca: .5, dist: .4, soft: .3, vig: .5 }, defocus: .12, hdr: 60, glare: .15, halo: .2, star: ["star6", .8, 70], sensor: "film", lut: "film_vivid", grain: [1, 0], photons: 30, share: .8 },
    // the night church: a direct flash in the dark, near things blown bright, the light dying off with distance (AI depth)
    "Night flash": { lens: { ca: .6, dist: .5, soft: .4, vig: .7 }, flashPow: 1.6, ambient: -2.5, hdr: 10, glare: .1, halo: .1, star: null, sensor: "film", lut: "film_vivid", grain: [1, 0], photons: 14, share: .8 },
    // the blossom / forest refs: a lens with a real focal plane, the background melting by distance (AI depth)
    "Shallow focus": { lens: { ca: .4, dist: .3, soft: .2, vig: .4 }, dof: .8, focusAt: -1, hdr: 30, glare: .25, halo: .35, star: null, sensor: "film", lut: "film_vivid", grain: [1, 0], photons: 34, share: .8 },
    "Night haze": { lens: { ca: 1, dist: 1, soft: .8, vig: .6 }, hdr: 40, glare: .3, halo: .2, star: ["star8", 1.2, 130], sensor: "film", lut: "film_warm", grain: [1, 0], photons: 14, share: 0.8 },
  };
  const tex = {}; let peaks = [], frameN = 0, pk = null, acc = null, accFresh = true, lastT = 0;
  // the sensor integrating light while the shutter is open: a running average of linear light over the shutter time
  // the sensor integrating light while the shutter is open: a real box shutter, the average of every frame that arrived
  // during the open time (up to 12 kept frames), so movement smears evenly like a long exposure, not a fading comet trail
  let ring = [], ringT = [];
  function integrate(E, L, shutter, flash, t) {
    if (accFresh || !ring.length || ring[0].w !== E.w || ring[0].h !== E.h) {
      ring.forEach(r => { E.gl.deleteTexture(r.tex); E.gl.deleteFramebuffer(r.fb); }); ring = []; ringT = []; accFresh = false;
    }
    let slot;
    if (ring.length < 12) { slot = E.rt(E.w, E.h); ring.push(slot); ringT.push(t); }
    else { let o = 0; for (let i = 1; i < ring.length; i++) if (ringT[i] < ringT[o]) o = i; slot = ring[o]; ringT[o] = t; }
    E.run(`void main(){ o=texture(uA,vUv); }`, { uA: L }, slot);
    const use = []; for (let i = 0; i < ring.length; i++) if (t - ringT[i] <= shutter + 1e-3) use.push(ring[i]);
    const u = { uN: use.length }; for (let i = 0; i < 12; i++) u["uR" + i] = use[i] || use[0];
    const mean = E.run(`uniform sampler2D uR0,uR1,uR2,uR3,uR4,uR5,uR6,uR7,uR8,uR9,uR10,uR11; uniform float uN;
      void main(){ vec3 s=texture(uR0,vUv).rgb; if(uN>1.)s+=texture(uR1,vUv).rgb; if(uN>2.)s+=texture(uR2,vUv).rgb; if(uN>3.)s+=texture(uR3,vUv).rgb;
        if(uN>4.)s+=texture(uR4,vUv).rgb; if(uN>5.)s+=texture(uR5,vUv).rgb; if(uN>6.)s+=texture(uR6,vUv).rgb; if(uN>7.)s+=texture(uR7,vUv).rgb;
        if(uN>8.)s+=texture(uR8,vUv).rgb; if(uN>9.)s+=texture(uR9,vUv).rgb; if(uN>10.)s+=texture(uR10,vUv).rgb; if(uN>11.)s+=texture(uR11,vUv).rgb;
        o=vec4(s/uN,1.); }`, u);
    if (!flash) return mean;   // rear-curtain flash: a short sharp exposure of the last instant on top of the smear
    return E.run(`uniform sampler2D uS; uniform float uF; void main(){ o=vec4(texture(uS,vUv).rgb*(1.-uF*.5)+texture(uA,vUv).rgb*uF,1.); }`, { uA: L, uS: mean, uF: flash });
  }

  function load(E, name) {
    if (tex[name] !== undefined) return tex[name];
    tex[name] = null; const im = new Image(); im.src = "optics/" + name + ".png";
    im.onload = () => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; tex[name] = { t: E.texFrom(d, c.width, c.height), w: c.width, h: c.height }; };
    return null;
  }
  function preload(E) { for (const n of ["star6", "star8", "cross4", "film_warm", "film_faded", "film_vivid"]) load(E, n); }

  // find the brightest small point lights on a tiny copy (read back every few frames, so the GPU never waits each frame)
  // point lights: on a small copy, a pixel is a light if it is a local maximum, clearly brighter than the ring around it
  // (a lamp, a glint), and small (a few pixels): a bright wall or window is large and flat, so it never sparkles.
  function findPeaks(E, small) {
    const gl = E.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, small.fb);
    const w = small.w, h = small.h, buf = new Float32Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, buf);
    const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = buf[i * 4];
    const out = [];
    for (let y = 5; y < h - 5; y++) for (let x = 5; x < w - 5; x++) {
      const v = L[y * w + x]; if (v < .8) continue;
      let isMax = true, patch = 0, ring = 0, rn = 0;
      for (let j = -5; j <= 5 && isMax; j++) for (let i = -5; i <= 5; i++) {
        const u = L[(y + j) * w + x + i], r = Math.max(Math.abs(i), Math.abs(j));
        if (r <= 1 && u > v) { isMax = false; break; }
        if (r <= 2 && u > .8) patch++;
        if (r >= 4) { ring += u; rn++; }
      }
      if (!isMax) continue;
      const lin = u => Math.pow(Math.max(u, 0), 2.2), ratio = lin(v) / (lin(ring / rn) + .02), contrast = Math.min(1, (ratio - 2.6) / 6);
      if (ratio > 2.6 && patch <= 10) out.push([(x + .5) / w, (y + .5) / h, contrast * contrast * (.4 + .6 * Math.min(1, patch / 4))]);
    }
    out.sort((a, b) => b[2] - a[2]);
    const keep = [];   // one star per light: drop peaks right next to a stronger one
    for (const p of out) { if (keep.every(q => Math.hypot((p[0] - q[0]) * w, (p[1] - q[1]) * h) > 6)) keep.push(p); if (keep.length >= 8) break; }
    return keep;
  }

  // flat controls: one per physical stage, so any combination can be built and saved
  const CTRL = {
    depth: { dof: ["depth of field (AI depth)", 0, 2], focusAt: ["focus distance (-1 auto, far..near)", -1, 1], flashPow: ["on-camera flash", 0, 3], ambient: ["ambient light (stops)", -5, 0] },
    lens: { defocus: ["defocus", 0, 2], ca: ["colour fringing", 0, 3], dist: ["barrel distortion", 0, 3], soft: ["edge softness", 0, 3], vig: ["vignette", 0, 2] },
    light: { hdr: ["light energy", 0, 60], glare: ["veiling glare", 0, 1], halo: ["soft-focus halo", 0, 1] },
    stars: { star: ["star shape", ["none", "star6", "star8", "cross4"]], starAmt: ["star strength", 0, 3], starSize: ["star size", 40, 220] },
    time: { shutter: ["shutter (s)", 0, 1.5], flash: ["rear flash", 0, 1] },
    screen: { pitch: ["screen pixel size", 1.5, 8], rot: ["screen angle (deg)", -10, 10], tilt: ["screen tilt", -.5, .5], screenBlur: ["screen focus blur", 0, 2] },
    sensor: { sensor: ["sensor", ["film", "ccd", "screen"]], lut: ["film stock", ["film_vivid", "film_warm", "film_faded", "none"]], smear: ["CCD smear", 0, 3], leak: ["light leak", 0, 1] },
    grain: { grainSize: ["grain size", .6, 4], grainAmt: ["grain amount", 0, .2] },
    photons: { ev: ["exposure (stops)", -4, 2], photons: ["photons per pixel (0 = off)", 0, 64], share: ["photons shared by R,G,B", 0, 1], mono: ["black & white sensor", ["no", "yes"]] },
  };
  const flat = C => ({ ca: C.lens.ca, dist: C.lens.dist, soft: C.lens.soft, vig: C.lens.vig, hdr: C.hdr, glare: C.glare, halo: C.halo,
    star: C.star ? C.star[0] : "none", starAmt: C.star ? C.star[1] : 1, starSize: C.star ? C.star[2] : 130, shutter: C.shutter || 0, flash: C.flash || 0,
    sensor: C.sensor, lut: C.lut || "none", smear: C.smear || 0, leak: C.leak || 0, grainSize: C.grain[0], grainAmt: C.grain[1], defocus: C.defocus || 0, dof: C.dof || 0, focusAt: C.focusAt ?? -1, flashPow: C.flashPow || 0, ambient: C.ambient || 0, pitch: C.pitch || 5, rot: C.rot ?? 1.2, tilt: C.tilt ?? .12, screenBlur: C.screenBlur ?? .3, photons: C.photons || 0, ev: C.ev || 0, share: C.share ?? .8, mono: C.mono ? "yes" : "no" });
  const unflat = f => ({ lens: { ca: f.ca, dist: f.dist, soft: f.soft, vig: f.vig }, hdr: f.hdr, glare: f.glare, halo: f.halo,
    star: f.star && f.star !== "none" ? [f.star, f.starAmt, f.starSize] : null, shutter: f.shutter, flash: f.flash, sensor: f.sensor,
    lut: f.lut === "none" ? null : f.lut, smear: f.smear, leak: f.leak, grain: [f.grainSize, f.grainAmt], defocus: f.defocus, dof: f.dof, focusAt: f.focusAt, flashPow: f.flashPow, ambient: f.ambient, pitch: f.pitch, rot: f.rot, tilt: f.tilt, screenBlur: f.screenBlur, photons: f.photons, ev: f.ev, share: f.share, mono: f.mono === "yes" });
  function render(E, src, which, amount, t) {
    const C = typeof which === "string" ? CAMS[which] : unflat(which), sc = E.scale, k = amount;
    // 1. lens: each colour focuses at a slightly different size, barrel distortion, light falls off to the corners
    let x = E.run(`uniform float uCA,uDist,uVig;
      void main(){ vec2 c=(vUv-.5)*2.; float r2=dot(c,c)*.5;
        vec2 cc=c*(1.+.06*uDist*r2); vec3 col;
        col.r=texture(uA,cc*(1.+.006*uCA)*.5+.5).r; col.g=texture(uA,cc*.5+.5).g; col.b=texture(uA,cc*(1.-.006*uCA)*.5+.5).b;
        float v=clamp(1.-.5*uVig*pow(r2,1.2),0.,1.); o=vec4(col*v,1.); }`, { uA: src, uCA: C.lens.ca * k, uDist: C.lens.dist * k, uVig: C.lens.vig * k });
    // 2. field curvature: centre sharp-ish, the edges smear
    const b1 = E.blur(x, 1.2 * C.lens.soft * k * sc), b2 = E.blur(x, 4 * C.lens.soft * k * sc, null, .5);
    x = E.run(`uniform sampler2D uB1,uB2; uniform float uK; void main(){ vec2 c=(vUv-.5)*2.; float r2=dot(c,c)*.5; vec3 a=texture(uA,vUv).rgb;
        a=mix(a,texture(uB1,vUv).rgb,.45*uK); float m=clamp(r2*.9*uK,0.,1.); o=vec4(mix(a,texture(uB2,vUv).rgb,m),1.); }`, { uA: x, uB1: b1, uB2: b2, uK: Math.min(k, 1.5) });
    // 3. scene light: back to linear, clipped lights get back the energy the phone threw away
    // the camera is told to expose darker (OPT.gain = how many times darker) so lights are not clipped; here that light is
    // brought back, so a lamp really carries more energy than a white wall. Whatever is still clipped gets the estimate.
    let L = E.run(`uniform float uHdr,uGain; void main(){ vec3 s=texture(uA,vUv).rgb; vec3 l=pow(s,vec3(2.2))*uGain; float y=dot(s,vec3(.3,.59,.11));
        float hi=pow(clamp((y-.82)/.18,0.,1.),2.); o=vec4(l*(1.+hi*uHdr),1.); }`, { uA: x, uHdr: C.hdr * k, uGain: OPT.gain || 1 });
    // 3a'. depth (live estimate): an on-camera flash whose light falls off with the square of distance, and a real focal
    //      plane: every point is blurred by how far it sits from the distance you focused on (tap to choose)
    if ((C.flashPow > 0 || C.dof > 0) && typeof DEPTH !== "undefined") {
      const D = DEPTH.tex;
      if (D && C.flashPow > 0) L = E.run(`uniform sampler2D uD; uniform float uFp,uAmb; void main(){ vec3 e=texture(uA,vUv).rgb*uAmb; float v=texture(uD,vUv).r;
          float dist=1./(v*.92+.08); vec3 alb=e/(dot(e,vec3(.3,.59,.11))*.7+.08);        // surface colour, from what the ambient light shows
          o=vec4(e+alb*uFp/(dist*dist)*vec3(.95,.98,1.04),1.); }`, { uA: L, uD: D, uFp: C.flashPow * k * .6, uAmb: Math.pow(2, C.ambient || 0) });   // ambient: how dark the scene is without the flash
      if (D && C.dof > 0) {
        const rmax = C.dof * 34 * sc * k, fAt = C.focusAt >= 0 ? C.focusAt : (DEPTH.at(.5, .5) ?? .6);   // focus -1 = auto: whatever is in the centre
        const bl = E.run(`uniform sampler2D uD; uniform float uR,uF; void main(){ float c=clamp(abs(texture(uD,vUv).r-uF)*2.2,0.,1.); vec3 acc=vec3(0); float ws=0.;
            for(int i=0;i<36;i++){ float fi=float(i)+.5; float rr=sqrt(fi/36.); float a=fi*2.39996; vec2 o2=vec2(cos(a),sin(a))*rr*c*uR/uRes;
              float cs=clamp(abs(texture(uD,vUv+o2).r-uF)*2.2,0.,1.); float w=cs>=c*rr*.8?1.:.25;     // samples sharper than this blur may not bleed in
              acc+=texture(uA,vUv+o2).rgb*w; ws+=w; } o=vec4(acc/ws,1.); }`, { uA: L, uD: D, uR: rmax * .5, uF: fAt }, "tmp", .5);
        L = E.run(`uniform sampler2D uBl,uD; uniform float uF; void main(){ float c=clamp(abs(texture(uD,vUv).r-uF)*2.2,0.,1.);
            o=vec4(mix(texture(uA,vUv).rgb,texture(uBl,vUv).rgb,smoothstep(.02,.25,c)),1.); }`, { uA: L, uBl: bl, uD: D, uF: fAt });
      }
    }
    // 3a. defocus: the lens focused somewhere else; each point spreads into a disc (circle of confusion), bright points become bokeh balls
    if (C.defocus > 0) {
      const r = C.defocus * 40 * sc * k, sm = r > 8 ? .5 : 1;
      L = E.run(`uniform float uR; void main(){ vec3 acc=vec3(0); float ws=0.; for(int i=0;i<40;i++){ float fi=float(i)+.5; float rr=sqrt(fi/40.); float a=fi*2.39996;
          vec2 o2=vec2(cos(a),sin(a))*rr*uR/uRes; vec3 c=texture(uA,vUv+o2).rgb; acc+=c; ws+=1.; } o=vec4(acc/ws,1.); }`, { uA: L, uR: r * sm }, "tmp", sm);
    }
    // 3b. shutter: light integrated over time (real motion blur from real movement)
    const shutter = C.shutter || 0;
    if (shutter > 0) L = integrate(E, L, shutter, C.flash || 0, t); else accFresh = true;
    // 4. glass scatter: veiling glare (long tails) and the soft-focus halo around a sharp core
    if (C.glare > 0 || C.halo > 0) {
      const g1 = E.blur(L, 6 * sc, null, .5), g2 = E.blur(L, 24 * sc, null, .25), g3 = E.blur(L, 70 * sc, null, .125), h1 = E.blur(L, 9 * sc, null, .5), h2 = E.blur(L, 26 * sc, null, .25);
      L = E.run(`uniform sampler2D uG1,uG2,uG3,uH1,uH2; uniform float uGl,uHa; void main(){ vec3 e=texture(uA,vUv).rgb;
          vec3 gl=texture(uG1,vUv).rgb*.5+texture(uG2,vUv).rgb*.3+texture(uG3,vUv).rgb*.2; e=mix(e,gl,uGl);
          vec3 ha=texture(uH1,vUv).rgb*.6+texture(uH2,vUv).rgb*.4; e=mix(e,ha*1.05,uHa); o=vec4(e,1.); }`,
        { uA: L, uG1: g1, uG2: g2, uG3: g3, uH1: h1, uH2: h2, uGl: C.glare * k, uHa: C.halo * k });
    }
    // 5. aperture diffraction, as a real convolution: every pixel's light energy spreads along the spike directions set by the
    //    blade count, falling off like the real pattern (~1/distance) and spreading wider for red than blue. No sprites: a
    //    lamp makes long bright spikes in its own colour, a dim glint short faint ones, a long bright edge a smear of streaks.
    if (C.star && C.star[1] > 0) {
      const blades = { star6: 6, star8: 8, cross4: 4 }[C.star[0]] || 6, dirs = blades % 2 ? blades : blades / 2, q = E.w * E.h > 1.2e6 ? .5 : .35;
      const clip = E.blur(E.run(`void main(){ o=vec4(vec3(step(1.3,dot(texture(uA,vUv).rgb,vec3(.3,.59,.11)))),1.); }`, { uA: L }, "tmp", .25), 36 * sc, null, .25);
      const H = E.run(`uniform sampler2D uClip; uniform float uThr; void main(){ float area=texture(uClip,vUv).r; vec3 e=texture(uA,vUv).rgb; float l=dot(e,vec3(.3,.59,.11)); float x=max(l-uThr,0.)*clamp(1.-(area-.12)*3.,0.,1.); o=vec4(e/max(l,1e-3)*x*x/(1.+x*.05),1.); }`, { uA: L, uClip: clip, uThr: 1.4 }, "tmp", q);   // only real light sources (recovered energy above white) radiate
      const len = C.star[2] / 1080 * E.h * q;   // spike length in quarter-res texels
      let sum = null;
      for (let d = 0; d < dirs; d++) {
        const ang = d * Math.PI / dirs + .35, dir = [Math.cos(ang), Math.sin(ang)];
        let st = H, line = null;   // the sum of ever-longer streaks: a sharp bright core along the spike that fades like 1/distance
        for (const step of [1, 4, 16, 64]) {    // 4 passes of 7 taps: one streak of ~±80 texels, falloff built up pass by pass
          if (step * 3 > len * 2) break;
          st = E.run(`uniform vec2 uD; uniform float uS; void main(){ vec3 acc=vec3(0); float ws=0.;
              for(int i=-2;i<=2;i++){ float fi=float(i)*1.5; float w=1./(1.+abs(fi)*1.6);
                vec2 o2=uD*fi*uS/uRes; acc.r+=texture(uA,vUv+o2*1.1).r*w; acc.g+=texture(uA,vUv+o2).g*w; acc.b+=texture(uA,vUv+o2*.88).b*w; ws+=w; }
              o=vec4(acc/ws,1.); }`, { uA: st, uD: dir, uS: step }, "tmp", q);
          line = line ? E.run(`void main(){ o=vec4(texture(uA,vUv).rgb+texture(uB,vUv).rgb,1.); }`, { uA: line, uB: st }, "tmp", q) : st;
        }
        sum = sum ? E.run(`void main(){ o=vec4(texture(uA,vUv).rgb+texture(uB,vUv).rgb,1.); }`, { uA: sum, uB: line }, "tmp", q) : line;
      }
      L = E.run(`uniform sampler2D uSt; uniform float uStr; void main(){ o=vec4(texture(uA,vUv).rgb+texture(uSt,vUv).rgb*uStr,1.); }`, { uA: L, uSt: sum, uStr: C.star[1] * k * .35 });
    }
    // 6. sensor / film
    let y;
    if (C.sensor === "screen") {
      // Re-photographing a screen, simulated as the actual setup:
      // 1. the scene is shown on an LCD: each screen pixel = R, G, B vertical stripes with a black matrix between them,
      //    the screen's own gamma and grey blacks;
      // 2. the screen sits at a small angle and tilt to the phone (a perspective warp), slightly out of focus (lens blur of the stripes);
      // 3. the phone sensor is a Bayer mosaic: each sensor pixel sees only red, green OR blue light, averaged over its area;
      // 4. the phone demosaics. Moiré is not drawn: it appears where the screen grid and the Bayer grid beat against each other.
      const pitch = (C.pitch || 5) * (E.h / 1080), rot = (C.rot ?? 1.2) * Math.PI / 180, tilt = C.tilt ?? .12;
      const ss = Math.min(1, 1100 / Math.max(E.w, E.h)), pitchS = (C.pitch || 5) * 1.0;
      const mos = E.run(`uniform float uPi,uRot,uTilt,uT,uFoc;
        vec3 screenAt(vec2 px){                                   // light leaving the screen at screen-space position px (in screen pixels)
          vec2 cell=floor(px), f=fract(px); vec2 uv=(cell+.5)*uPi/uRes;  // which screen pixel, and the image value it shows
          vec3 e=texture(uA,clamp(uv,0.,1.)).rgb; vec3 v=pow(e/(1.+e*.3)*1.25,vec3(1./2.2))*.92+.05;   // screen tone, grey blacks
          float sx=f.x*3.; vec3 stripe=vec3(smoothstep(.0,.15,sx)*smoothstep(1.,.85,sx), smoothstep(1.,1.15,sx)*smoothstep(2.,1.85,sx), smoothstep(2.,2.15,sx)*smoothstep(3.,2.85,sx));
          float row=smoothstep(.0,.1,f.y)*smoothstep(1.,.9,f.y);
          return v*stripe*row*3.; }
        void main(){
          vec2 c=gl_FragCoord.xy-uRes*.5; float w=1.+uTilt*c.y/uRes.y;           // perspective: the screen leans away from the phone
          mat2 R=mat2(cos(uRot),-sin(uRot),sin(uRot),cos(uRot));
          vec3 acc=vec3(0);                                                       // integrate light over this sensor pixel + defocus spread
          for(int j=0;j<4;j++) for(int i=0;i<4;i++){ vec2 o2=(vec2(float(i),float(j))-1.5)/4.*(1.+uFoc*2.); vec2 q=R*((c+o2)*w)/uPi+uRes*.5/uPi; acc+=screenAt(q); }
          acc/=16.;
          float band=1.-.25*exp(-pow((fract(gl_FragCoord.y/uRes.y*.7-uT*.3)-.5)*9.,2.));   // rolling refresh band (shutter vs refresh)
          acc*=band;
          ivec2 b=ivec2(gl_FragCoord.xy)%2; float v= b.x==0&&b.y==0 ? acc.r : (b.x==1&&b.y==1 ? acc.b : acc.g);   // Bayer RGGB: one colour per sensor pixel
          o=vec4(v,v,v,1.); }`, { uA: L, uPi: pitchS, uRot: rot, uTilt: tilt, uT: t, uFoc: C.screenBlur ?? .3 }, "tmp", ss);
      // demosaic (bilinear, like a cheap phone pipeline), then the phone's tone curve and sharpening
      y = E.run(`float m(ivec2 p){ return texelFetch(uA,clamp(p,ivec2(0),ivec2(uRes)-1),0).r; }
        void main(){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 b=p%2; float c=m(p), n=(m(p+ivec2(0,1))+m(p-ivec2(0,1))+m(p+ivec2(1,0))+m(p-ivec2(1,0)))*.25,
          d=(m(p+ivec2(1,1))+m(p-ivec2(1,1))+m(p+ivec2(1,-1))+m(p-ivec2(1,-1)))*.25, h=(m(p+ivec2(1,0))+m(p-ivec2(1,0)))*.5, v=(m(p+ivec2(0,1))+m(p-ivec2(0,1)))*.5;
          vec3 rgb; if(b.x==0&&b.y==0) rgb=vec3(c,n,d); else if(b.x==1&&b.y==1) rgb=vec3(d,n,c); else if(b.y==0) rgb=vec3(h,c,v); else rgb=vec3(v,c,h);
          rgb=rgb*vec3(.92,1.,1.12); o=vec4(clamp(rgb,0.,1.),1.); }`, { uA: mos }, "tmp", ss);
      const yb = E.blur(y, 1.2 * sc); y = E.run(`uniform sampler2D uBl; void main(){ vec3 a=texture(uA,vUv).rgb; o=vec4(a+(a-texture(uBl,vUv).rgb)*.7,1.); }`, { uA: y, uBl: yb });
    } else if (C.sensor === "ccd") {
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
    if (C.photons > 0) {
      y = E.run(`uniform float uN,uShare,uMono,uT,uEv; float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
        void main(){ vec3 c=clamp(texture(uA,vUv).rgb,0.,1.); if(uMono>.5) c=vec3(dot(c,vec3(.3,.59,.11))); vec3 p=clamp(pow(c,vec3(2.2))*uEv,0.,1.); vec3 hits=vec3(0);
          vec2 q=gl_FragCoord.xy;
          if(uN<=12.){ for(int i=0;i<12;i++){ if(float(i)>=uN) break; float fi=float(i);      // few photons: count every one
              float s=h3(vec3(q,fi+uT*64.)); vec3 own=vec3(h3(vec3(q,fi+uT*64.+.31)),h3(vec3(q,fi+uT*64.+.57)),h3(vec3(q,fi+uT*64.+.83)));
              vec3 r=mix(own,vec3(s),step(h3(vec3(q,fi+uT*64.+.11)),uShare)); hits+=step(r,p); } }
          else {   // many photons: the count follows the same binomial statistics, drawn in one go (mean n p, spread sqrt(n p (1-p)))
            vec2 u1=vec2(h3(vec3(q,uT*7.1)),h3(vec3(q,uT*7.1+.5))); float gs=sqrt(-2.*log(max(u1.x,1e-6)))*cos(6.2831*u1.y);
            vec3 u2=vec3(h3(vec3(q,uT*3.3+.2)),h3(vec3(q,uT*3.3+.4)),h3(vec3(q,uT*3.3+.6))), u3=vec3(h3(vec3(q,uT*5.7+.1)),h3(vec3(q,uT*5.7+.3)),h3(vec3(q,uT*5.7+.7)));
            vec3 go=sqrt(-2.*log(max(u2,1e-6)))*cos(6.2831*u3);
            vec3 g=gs*sqrt(uShare)+go*sqrt(1.-uShare);
            hits=clamp(floor(uN*p+g*sqrt(uN*p*(1.-p))+.5),0.,uN); }   // whole photons only
          o=vec4(pow(hits/uN,vec3(1./2.2)),1.); }`, { uA: y, uN: Math.max(1, Math.round(C.photons)), uShare: C.share ?? .8, uMono: C.mono ? 1 : 0, uEv: Math.pow(2, C.ev || 0), uT: Math.floor(t * 30) % 211 });
      const yb = E.blur(y, .55 * sc); y = yb;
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
  return { CAMS, CTRL, flat, render, preload, reset() { accFresh = true; }, get peaks() { return peaks; } };
})();
