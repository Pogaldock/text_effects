// Real old cameras, rebuilt from how light went through them, run live on the GPU.
// Chain: lens (chromatic aberration, distortion, field softness, vignetting) -> scene light (linear, clipped lights given
// back their energy) -> glass scatter (veiling glare, soft-focus halo) -> aperture diffraction (star sprites measured
// from the blade shape, placed on real point lights) -> sensor or film (CCD column smear / film + print LUT) -> grain.
// The colour science (film negative + print) and the star shapes are baked offline (cam/optics/*.png) from the
// Python models in the mockups, so the live result matches what was approved there.
"use strict";
const OPT = (() => {
  const CAMS = {
    "Disposable": { lens: { ca: 1.2, dist: 1, soft: 1.2, vig: 1.1 }, hdr: 14, glare: .25, halo: 0, star: null, sensor: "film", lut: "ref_disposable", grain: [1, 0.069], gmid: 1, gcol: .3, photons: 60, share: 0.75, leak: .25 },
    "Infrared film": { lens: { ca: .4, dist: .4, soft: .4, vig: .5 }, hdr: 20, glare: .2, halo: .15, star: null, sensor: "infrared", veg: 1, grain: [1, 0], photons: 90, share: .8 },
    "Analog goggles": { dvrFull: 1, wide: 1, breakups: 3, fadeK: 2000, fadeRho: .45, lut: "ref_c03", fish: .89, lens: { ca: .6, dist: 0, soft: .1, vig: .2 }, hdr: 8, glare: .03, halo: 0, star: null, sensor: "analog", range: .38, grain: [1, 0], photons: 0, share: .8 },
    "2004 CCD": { lens: { ca: .8, dist: .6, soft: .6, vig: .5 }, hdr: 30, glare: 0, halo: 0, star: null, sensor: "ccd", grain: [.45, 0], photons: 60, share: 0.25, smear: 1 },
    "35mm point & shoot": { lens: { ca: .6, dist: 1, soft: .8, vig: .8 }, hdr: 14, glare: .15, halo: 0, star: null, sensor: "film", lut: "ref_35mm_point_shoot", grain: [1, 0.1], gmid: 1, gcol: 0.15, photons: 90, share: 0.8 },
    "Faded print": { lens: { ca: .5, dist: 1, soft: 1, vig: .7 }, hdr: 8, glare: .2, halo: .15, star: null, sensor: "film", lut: "ref_faded_print", grain: [1, 0.117], gmid: 1, gcol: .3, photons: 70, share: 0.8 },
    "Soft focus dream": { lens: { ca: .6, dist: 1, soft: .4, vig: .6 }, hdr: 40, glare: .35, halo: .55, star: ["star6", 1.0, 110], sensor: "film", lut: "ref_soft_focus_dream", grain: [1, 0.04], gmid: 1, gcol: .3, photons: 140, share: 0.85 },
    "Star filter": { glowLegacy: .001, lens: { ca: .3, dist: .5, soft: .2, vig: .4 }, hdr: 40, glare: .25, halo: .3, star: ["cross4", .7, 170], psf: "psf_star4", psfGain: 300, psfCore: .03, psfVary: 0, sensor: "film", lut: "ref_star_filter", grain: [1, 0.071], gmid: 1, gcol: .3, photons: 140, share: 0.85 },
    // from his refs: sunlit film scans (sprinklers, field, wet hair), saturated, warm highlights, teal shadows
    "Sunlit film": { lens: { ca: .5, dist: .6, soft: .5, vig: .6 }, hdr: 30, glare: .12, halo: .1, star: null, sensor: "film", lut: "ref_sunlit_film", grain: [1, 0], photons: 110, share: 0.8 },
    // the running man / dogs / motorbike: a slow shutter that really integrates light over time, then the flash freezes the last instant
    "Slow shutter": { lens: { ca: .5, dist: .6, soft: .4, vig: .6 }, hdr: 30, glare: .1, halo: .1, star: null, sensor: "film", lut: "ref_slow_shutter", grain: [1, 0], photons: 110, share: 0.8, shutter: .45, flash: .3 },
    // the blue hand: lens far out of focus, ~5 photons per pixel caught (fitted to the ref's noise), channels partly sharing photons
    "Photon hand": { lens: { ca: .4, dist: 0, soft: 0, vig: .3 }, defocus: .22, hdr: 6, glare: .15, halo: .1, star: null, sensor: "film", lut: "ref_photon_hand", ev: -.3, grain: [1.3, .2], gmid: 1, gcol: .3, photons: 0 },
    // the ghost figure / blurred profile: black & white, a long shutter, ~5 photons per pixel
    "Photon ghost": { lens: { ca: 0, dist: 0, soft: .6, vig: .5 }, defocus: .3, hdr: 4, glare: .35, halo: .2, star: null, sensor: "film", lut: "ref_photon_ghost", grain: [3.2, .4], gmid: 1, gblk: .05, gsteep: 1.8, photons: 0, mono: true, shutter: .3 },
    // the LOL / iris pictures: a photo of a screen, RGB subpixels beating against the camera's own pixel grid
    "Screen rephoto": { lens: { ca: .8, dist: .4, soft: .5, vig: .5 }, hdr: 6, glare: .25, halo: 0, star: null, sensor: "screen", pitch: 9, screenBlur: .9, screenSub: .3, grain: [.45, 0], photons: 48, share: 0.6 },
    // the wet hair / lake refs: the sun's reflection on water is thousands of tiny, extremely bright points; with real
    // light energy each one blooms through the slightly defocused lens into a disc and throws short diffraction spikes
    "Sun glints": { lens: { ca: .5, dist: .4, soft: .3, vig: .5 }, defocus: .12, hdr: 60, glare: .15, halo: .2, star: ["star6", .8, 70], sensor: "film", lut: "ref_sun_glints", grain: [1, 0.093], gmid: 1, gcol: .3, photons: 110, share: .8 },
    // the night church: a direct flash in the dark, near things blown bright, the light dying off with distance (AI depth)
    "Night flash": { lens: { ca: .6, dist: .5, soft: .4, vig: .7 }, flashPow: 1.6, ambient: -1.5, hdr: 10, glare: .1, halo: .1, star: null, sensor: "film", lut: "ref_night_flash", grain: [1, .08], gmid: 1, photons: 0, share: .8 },
    // the blossom / forest refs: a lens with a real focal plane, the background melting by distance (AI depth)
    "Shallow focus": { lens: { ca: .4, dist: .3, soft: .2, vig: .4 }, dof: .8, focusAt: -1, hdr: 30, glare: .25, halo: .35, star: null, sensor: "film", lut: "ref_shallow_focus", grain: [1, 0.09], gmid: 1, gcol: .3, photons: 120, share: .8 },
    // the forest (#47): sun through the trees, the lens's own reflections strung across the frame
    "Lens ghosts": { lens: { ca: .5, dist: .4, soft: .4, vig: .5 }, ghosts: 1.4, hdr: 40, glare: .3, halo: .25, star: ["cross4", .9, 150], sensor: "film", lut: "ref_lens_ghosts", grain: [1, 0.073], gmid: 1, gcol: .3, photons: 110, share: .8 },
    // ---- looks measured from Rowan's references (tone + colour per brightness level, cam/optics/ref_*.png) + their optics ----
    "Water glints": { lens: { ca: .5, dist: .4, soft: .3, vig: .5 }, defocus: .08, hdr: 60, glare: .2, halo: .25, star: ["star6", .7, 60], sensor: "film", lut: "ref_water", grain: [1, 0], photons: 100, share: .8 },
    "Sprinkler sun": { lens: { ca: .6, dist: .5, soft: .5, vig: .5 }, hdr: 50, glare: .45, halo: .3, mist: .6, star: null, sensor: "film", lut: "ref_sprinkler", grain: [1, 0], photons: 90, share: .8, leak: .12 },
    "Match light": { lens: { ca: .6, dist: .5, soft: .4, vig: .7 }, hdr: 30, glare: .15, halo: .25, star: null, sensor: "film", lut: "ref_match", grain: [1, 0], photons: 80, share: .8 },
    "2004 snapshot": { lens: { ca: .8, dist: .8, soft: .8, vig: .8 }, hdr: 14, glare: .15, halo: .05, star: null, sensor: "film", lut: "ref_2004", grain: [1.2, 0], photons: 70, share: .75 },
    "Blossom haze": { lens: { ca: .5, dist: .6, soft: .5, vig: .5 }, hdr: 40, glare: .3, halo: .6, mist: .9, star: null, sensor: "film", lut: "ref_blossom", grain: [1, 0], photons: 120, share: .85 },
    "Blue run": { lens: { ca: .6, dist: .5, soft: .5, vig: .5 }, hdr: 20, glare: .15, halo: .15, star: null, sensor: "film", lut: "ref_bluerun", grain: [1, 0], photons: 90, share: .8, shutter: .3 },
    "Old print": { lens: { ca: .6, dist: .8, soft: .9, vig: .9 }, hdr: 10, glare: .2, halo: .15, border: .035, star: null, sensor: "film", lut: "ref_print", grain: [1.3, 0], photons: 60, share: .8 },
    // #26: two exposures on one frame (first press stores, second press shoots)
    "Double exposure": { multi: 1, lens: { ca: .5, dist: .6, soft: .5, vig: .7 }, hdr: 14, glare: .2, halo: .15, star: null, sensor: "film", lut: "ref_print", grain: [1.2, 0], photons: 70, share: .8 },
    // #28: teal and amber film with the dirt of a real negative (different on every shot)
    "Dusty film": { scratch: .8, lens: { ca: .6, dist: .5, soft: .4, vig: .6 }, hdr: 20, glare: .15, halo: .1, star: null, sensor: "film", lut: "ref_dusty_film", grain: [1.1, 0.121], gmid: 1, gcol: .3, photons: 80, share: .8 },
    // his own PICT00xx.AVI clips (2000s digital camera, movie mode, Paris day + night): soft half-res CCD, punchy colour,
    // lifted black floor, sharpening halos; at night long exposures smear motion and a smudged front lens rays every lamp
    // his Canon Legria HF200 (1080 AVCHD camcorder): clean and sharp, punchy video colour, hard-clipped highlights, a 6-blade
    // iris (X-shaped sun star + weak third line), purple haze and coloured ghosts around the sun. Built on the Digicam chain
    // (sensor noise -> sharpening -> 4:2:0 compression) at 1920x1080 with light compression; colour table from 57 of his frames.
    "HD camcorder": { lens: { ca: .8, dist: .3, soft: .1, vig: .2 }, hdr: 30, glare: .5, halo: .3, glareOver: 1, star: ["smudge", .35, 160], psf: "psf_hex", psfVary: 0, starMin: .3, starEnergy: 1.5, glowMin: .15,
      sensor: "digicam", res: [1920, 1080], lut: "ref_hdcam", jpegFix: .35, noiseK: 2, lensBlur: .45, sharpen: 2.2, ghosts: .4, autoShutter: .02, fps: 25, grain: [1, 0], photons: 0, share: .8 },
    "Digicam movie": { starThr: 2.5, lens: { ca: .6, dist: .5, soft: .3, vig: .3 }, hdr: 30, glare: .9, halo: .35, glareOver: 1, star: ["smudge", .35, 70], psf: "psf_hex", psfVary: 0, starMin: .3, starEnergy: .5, sensor: "digicam", lut: "ref_digicam", autoShutter: .033, fps: 25, grain: [1, 0], photons: 0, share: .8 },
    "Night 800T": { lens: { ca: .4, dist: .3, soft: .3, vig: .45 }, hdr: 12, glare: .1, halo: .06, star: null, sensor: "film", lut: "ref_night_800t", halat: 1, grain: [1.2, .1], gmid: 1, gcol: .25, photons: 60, share: .8 },
    // circular fisheye on film (from the fisheye picks: Lomo Fisheye, Fisheye Baby 110)
    "Lomo fisheye": { circ: .97, lens: { ca: .8, dist: 0, soft: .5, vig: .3 }, hdr: 20, glare: .15, halo: .1, star: null, sensor: "film", lut: "ref_lomo_fisheye", grain: [1, .07], gmid: 1, gcol: .3, photons: 0, share: .8 },
    // Game Boy Camera (from the dither / pixel-art picks): 128 px, edge-enhancing sensor, 4 dithered shades
    "Game Boy Camera": { lens: { ca: 0, dist: .2, soft: 0, vig: 0 }, hdr: 0, glare: 0, halo: 0, star: null, sensor: "gbcam", pal: 0, grain: [1, 0], photons: 0, share: .8 },
    "Game Boy Printer": { lens: { ca: 0, dist: .2, soft: 0, vig: 0 }, hdr: 0, glare: 0, halo: 0, star: null, sensor: "gbcam", pal: 1, grain: [1, 0], photons: 0, share: .8 },
    // night vision (from the CCTV / night-vision picks): image intensifier tube
    "Night vision": { lens: { ca: 0, dist: .2, soft: .5, vig: 0 }, hdr: 20, glare: 0, halo: 0, star: null, sensor: "nvg", pal: 0, grain: [1, 0], photons: 0, share: .8 },
    "White phosphor": { lens: { ca: 0, dist: .2, soft: .5, vig: 0 }, hdr: 20, glare: 0, halo: 0, star: null, sensor: "nvg", pal: 1, grain: [1, 0], photons: 0, share: .8 },
    // security camera at night (from the CCTV picks): IR illuminator, black and white, compression, time stamp
    "CCTV night": { lens: { ca: .2, dist: 1.6, soft: .5, vig: .4 }, hdr: 10, glare: .05, halo: .05, star: null, sensor: "cctv", grain: [1, 0], photons: 0, share: .8 },
    "Night haze": { lens: { ca: 1, dist: 1, soft: .8, vig: .6 }, hdr: 40, glare: .3, halo: .2, star: ["star8", 1.2, 130], sensor: "film", lut: "ref_night_haze", grain: [1, 0.068], gmid: 1, gcol: .3, photons: 40, share: 0.8 },
  };
  const tex = {}; let accFresh = true;
  // dark probe frame from the app (texture "probe"); in the browser or for an imported video there is none, so the rules stay
  const probeU = () => { const p = typeof NATIVE !== "undefined" && NATIVE && NATIVE.probe; let imp = false; try { imp = importing; } catch (e) {} const on = !!(p && Date.now() - p.t < 1500 && !imp);
    return { uPr: on ? { k: "probe" } : null, uPk: on ? p.k : 1, uHasPr: on ? 1 : 0 }; };
  // the sensor integrating light while the shutter is open: a running average of linear light over the shutter time
  // the sensor integrating light while the shutter is open: a real box shutter, the average of every frame that arrived
  // during the open time (up to 12 kept frames), so movement smears evenly like a long exposure, not a fading comet trail
  function refineDepth(E, L, D, Dc, sc) {
    return E.run(`uniform sampler2D uD; uniform vec4 uDc; uniform float uR; void main(){
        vec3 c0=texture(uA,vUv).rgb; float c0l=dot(c0,vec3(.3,.59,.11))+.02; float acc=0., ws=0.;
        for(int j=-3;j<=3;j++) for(int i=-3;i<=3;i++){ vec2 q=vUv+vec2(i,j)*uR/uRes;
          vec3 c=texture(uA,q).rgb; vec3 dc=(c-c0)/c0l;                                 // colour difference, relative to brightness
          float w=exp(-dot(dc,dc)*8.)*exp(-float(i*i+j*j)/8.);
          acc+=texture(uD,uDc.xy+q*uDc.zw).r*w; ws+=w; }
        float d=acc/ws; o=vec4(d,d,d,1.); }`, { uA: L, uD: D, uDc: Dc, uR: 5 * sc }, "tmp", .5);
  }
  let ring = [], ringT = [];
  // slit scan (rolling readout slowed to seconds): the sensor is read one line at a time and the line sweeps down the frame
  // (or across it). Each line holds the moment it was read, so anything moving while the line passes is stretched, bent or
  // doubled, as in strip/finish-line cameras and time-slice photography. Two persistent buffers (ping-pong): the lines the
  // readout passed since the last frame take the new picture, every other line keeps the moment it was read.
  let scanBuf = [], scanPos = 0, scanT = 0, scanFresh = true;
  function slitScan(E, L, secs, dir, t) {
    if (scanFresh || !scanBuf.length || scanBuf[0].w !== E.w || scanBuf[0].h !== E.h) {
      scanBuf.forEach(r => E.freeRT ? E.freeRT(r) : (E.gl.deleteTexture(r.tex), E.gl.deleteFramebuffer(r.fb)));
      scanBuf = [E.rt(E.w, E.h), E.rt(E.w, E.h), E.rt(E.w, E.h)]; E.run(`void main(){ o=texture(uA,vUv); }`, { uA: L }, scanBuf[0]); E.run(`void main(){ o=texture(uA,vUv); }`, { uA: L }, scanBuf[2]); scanPos = 0; scanT = t; scanFresh = false;
    }
    const dt = Math.min(Math.max(t - scanT, 0), .25); scanT = t;
    const p0 = scanPos, p1 = p0 + dt / secs; scanPos = p1 % 1;
    // between two camera frames the scene is taken as moving smoothly: a line read part-way through gets the mix of the
    // previous and the new frame at that moment (no staircase from the camera's 30 frames a second)
    const out = E.run(`uniform sampler2D uPrevScan,uLastF; uniform float uP0,uP1,uDir; void main(){
        float y=uDir>.5?vUv.x:1.-vUv.y;                       // position along the sweep (rows from the top, or columns from the left)
        float a=fract(uP0), d=uP1-uP0, u=y>=a?y-a:y+1.-a; bool hit=u<d;
        o=hit?mix(texture(uLastF,vUv),texture(uA,vUv),clamp(u/max(d,1e-5),0.,1.)):texture(uPrevScan,vUv); }`, { uA: L, uPrevScan: scanBuf[0], uLastF: scanBuf[2], uP0: p0, uP1: p1, uDir: dir }, scanBuf[1]);
    E.run(`void main(){ o=texture(uA,vUv); }`, { uA: L }, scanBuf[2]);
    [scanBuf[0], scanBuf[1]] = [scanBuf[1], scanBuf[0]]; return out;
  }
  function integrate(E, L, shutter, flash, t) {
    if (accFresh || !ring.length || ring[0].w !== E.w || ring[0].h !== E.h) {
      ring.forEach(r => E.freeRT ? E.freeRT(r) : (E.gl.deleteTexture(r.tex), E.gl.deleteFramebuffer(r.fb))); ring = []; ringT = []; accFresh = false;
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

  // Motion-JPEG recording (his PICT digicam files and the goggles' DVR files are both MJPEG): input = brightness + colour
  // (Y, Cb+.5, Cr+.5) on the recorder's own pixel grid. Colour is kept at 1/sx x 1/sy of the pixels, then every 8x8 block
  // goes through the DCT, is quantised with the standard JPEG tables (Annex K) times a scale (fixed, or from the frame's
  // detail like a rate control: det = |laplacian| map at 1/4 size), and is decoded back. Separable 8-tap passes: cheap.
  const JDCT = `uniform float uCol,uInv; const float PI16=.19634954;   // pi/16
      float al(int k){ return k==0?.35355339:.5; }
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int k=uCol>.5?p.y%8:p.x%8; ivec2 b=uCol>.5?ivec2(p.x,p.y-k):ivec2(p.x-k,p.y), st=uCol>.5?ivec2(0,1):ivec2(1,0);
        vec3 acc=vec3(0); for(int n=0;n<8;n++){ vec3 v=texelFetch(uA,b+st*n,0).rgb-(uInv<.5&&uCol<.5?vec3(.5):vec3(0));   // level shift once, before the first (row) pass
          acc+= uInv>.5 ? al(n)*v*cos(float(2*k+1)*float(n)*PI16) : v*cos(float(2*n+1)*float(k)*PI16); }
        o=vec4(uInv>.5?acc+(uCol>.5?vec3(0):vec3(.5)):acc*al(k),1.); }`;
  const JQL = [16,11,10,16,24,40,51,61,12,12,14,19,26,58,60,55,14,13,16,24,40,57,69,56,14,17,22,29,51,87,80,62,18,22,37,56,68,109,103,77,24,35,55,64,81,104,113,92,49,64,78,87,103,121,120,101,72,92,95,98,112,100,103,99];
  const JQC = [17,18,24,47,99,99,99,99,18,21,26,66,99,99,99,99,24,26,56,99,99,99,99,99,47,66,99,99,99,99,99,99].concat(Array(32).fill(99));
  const JQUANT = Q => `const float QT[64]=float[64](${Q.map(v => v.toFixed(1)).join(",")}); uniform sampler2D uDet; uniform float uFix;
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); float sc=uFix;
        if(sc<=0.){ float d=0.; for(int j=0;j<4;j++) for(int i=0;i<4;i++) d+=texture(uDet,(vec2(i,j)+.5)/4.).r; d/=16.; sc=clamp(.5+max(d-10.,0.)*.25,.25,2.); }   // his PICT rate control (fit on 760 frames)
        float q=max(1.,floor(QT[(p.y%8)*8+p.x%8]*sc+.5))/255.;
        o=vec4(floor(texelFetch(uA,p,0).rgb/q+.5)*q,1.); }`;
  function mjpeg(E, ycc, W0, H0, sub, det, fix) {
    const cw = W0 / sub[0], ch = H0 / sub[1];
    const chr = E.run(`uniform vec2 uSub; void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*ivec2(uSub); vec2 c=vec2(0); for(int j=0;j<2;j++) for(int i=0;i<2;i++) if(float(i)<uSub.x&&float(j)<uSub.y) c+=texelFetch(uA,p+ivec2(i,j),0).gb;
        o=vec4(.5,c/(uSub.x*uSub.y),1.); }`, { uA: ycc, uSub: sub }, "tmp", [cw, ch]);
    const run = (src, dims, Q) => {
      let a = E.run(JDCT, { uA: src, uCol: 0, uInv: 0 }, "tmp", dims); a = E.run(JDCT, { uA: a, uCol: 1, uInv: 0 }, "tmp", dims);
      a = E.run(JQUANT(Q), { uA: a, uDet: det, uFix: fix }, "tmp", dims);
      a = E.run(JDCT, { uA: a, uCol: 1, uInv: 1 }, "tmp", dims); return E.run(JDCT, { uA: a, uCol: 0, uInv: 1 }, "tmp", dims); };
    const yj = run(ycc, [W0, H0], JQL), cj = run(chr, [cw, ch], JQC);
    return E.run(`uniform sampler2D uChr; void main(){ float Y=texelFetch(uA,ivec2(gl_FragCoord.xy),0).r; vec2 c=texture(uChr,vUv).gb-.5;
        o=vec4(clamp(vec3(Y+1.402*c.y, Y-.344*c.x-.714*c.y, Y+1.772*c.x),0.,1.),1.); }`, { uA: yj, uChr: cj }, "tmp", [W0, H0]);
  }
  function load(E, name) {
    if (tex[name] !== undefined) return tex[name];
    if (E.imageTex) return tex[name] = { t: E.imageTex("optics/" + name + ".png"), w: 1024, h: 32 };   // the app loads it natively
    tex[name] = null; const im = new Image(); im.src = "optics/" + name + ".png";
    im.onload = () => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; tex[name] = { t: E.texFrom(d, c.width, c.height), w: c.width, h: c.height }; };
    return null;
  }
  const STOCKS = () => [...new Set(["film_vivid", "film_warm", "film_faded", ...Object.values(CAMS).map(c => c.lut).filter(Boolean), ...Object.values(CAMS).map(c => c.psf).filter(Boolean)])];   // every colour table a look uses
  function preload(E) { for (const n of STOCKS()) load(E, n); }



  // flat controls: one per physical stage, so any combination can be built and saved
  const CTRL = {
    depth: { dof: ["depth of field (AI depth)", 0, 2], focusAt: ["focus distance (-1 auto, far..near)", -1, 1], flashPow: ["on-camera flash", 0, 3], ambient: ["ambient light (stops)", -5, 0] },
    lens: { aura: ["aura camera: coloured light around the sitter", 0, 2], circ: ["circular fisheye: image circle size", 0, 1.2], fish: ["fisheye: angle at the frame edge (C03 = .89: great-circle plumb-line fit, 509 straight edges, 1860 scene frames of his DVR clips, 95% range .88-.90)", 0, 1.3], defocus: ["defocus", 0, 2], ca: ["colour fringing", 0, 3], dist: ["barrel distortion", 0, 3], soft: ["edge softness", 0, 3], vig: ["vignette", 0, 2] },
    light: { hdr: ["light energy", 0, 60], glare: ["veiling glare", 0, 1], halo: ["soft-focus halo", 0, 1] },
    stars: { star: ["star shape", ["none", "star6", "star8", "cross4", "smudge"]], starAmt: ["star strength", 0, 3], starSize: ["star size", 40, 220] },
    time: { shutter: ["shutter (s)", 0, 1.5], flash: ["rear flash", 0, 1], scan: ["slit scan: seconds per sweep", 0, 8], scanDir: ["slit scan direction (0 rows, 1 columns)", 0, 1] },
    screen: { pitch: ["screen pixel size", 2, 16], screenSub: ["red-green-blue stripes", 0, 1], rot: ["screen angle (deg)", -10, 10], tilt: ["screen tilt", -.5, .5], screenBlur: ["screen focus blur", 0, 2] },
    analog: { range: ["radio range (0 close, 1 at the limit)", 0, 1] },
    infrared: { veg: ["leaves glow in infrared", 0, 2] },
    sensor: { sensor: ["sensor", ["film", "ccd", "screen", "analog", "infrared", "thermal", "sabattier", "gbcam", "nvg", "cctv", "digicam"]], reflash: ["sabattier: second exposure", 0, 2], pal: ["thermal palette (0 iron, 1 rainbow, 2 white hot)", 0, 2], lut: ["film stock", [...STOCKS(), "none"]], smear: ["CCD smear", 0, 3], leak: ["light leak", 0, 1] },
    water: { water: ["in water: path length", 0, 3], waterDown: ["depth below the surface", 0, 3], waterMurk: ["murk (particles)", 0, 2] },
    medium: { glass: ["textured glass in front", 0, 2], glassScale: ["glass bump size", .3, 3] },
    flare: { ghosts: ["lens ghosts (internal reflections)", 0, 3] },
    dirt: { scratch: ["dust, hairs and scratches on the film", 0, 1], border: ["white print border", 0, .08] },
    mist: { mist: ["diffusion glow (mist filter)", 0, 2] },
    multi: { multi: ["double exposure (2 shots, one frame)", 0, 1] },
    grain: { grainSize: ["grain size", .6, 4], grainAmt: ["grain amount", 0, .5], gmid: ["grain in the mids (pushed film) vs shadows", 0, 1], gcol: ["colour in the grain", 0, 1], gblk: ["grain in the blacks", 0, 1], halat: ["halation (red glow round lights)", 0, 2], slide: ["slide film contrast", 0, 1.5] },
    photons: { ev: ["exposure (stops)", -4, 2], photons: ["photons per pixel (0 = off)", 0, 64], share: ["photons shared by R,G,B", 0, 1], mono: ["black & white sensor", ["no", "yes"]] },
  };
  const flat = C => ({ cctvQ: C.cctvQ, dvrFull: C.dvrFull, lines: C.lines, smearThr: C.smearThr, hdrArea: C.hdrArea, starThr: C.starThr, glowLegacy: C.glowLegacy, crowdW: C.crowdW, sharpen: C.sharpen, res: C.res, jpegFix: C.jpegFix, noiseK: C.noiseK, lensBlur: C.lensBlur, aeLag: C.aeLag, fps: C.fps, glowMin: C.glowMin, deemph: C.deemph, coring: C.coring, chromaLP: C.chromaLP, fadeK: C.fadeK, fadeRho: C.fadeRho, dvr: C.dvr, dvrQ: C.dvrQ, aeTarget: C.aeTarget, aeK: C.aeK, awb: C.awb, breakups: C.breakups, glareOver: C.glareOver || 0, psfVary: C.psfVary, psfGain: C.psfGain, psfCore: C.psfCore, glareN: C.glareN ?? 2.7, psf: C.psf || "", starEnergy: C.starEnergy || 0, starMin: C.starMin, autoShutter: C.autoShutter || 0, aura: C.aura || 0, circ: C.circ || 0, reflash: C.reflash ?? 1, scan: C.scan || 0, scanDir: C.scanDir || 0, pal: C.pal || 0, slide: C.slide || 0, pol: C.pol || 0, halat: C.halat || 0, gmid: C.gmid || 0, gcol: C.gcol ?? .5, gblk: C.gblk ?? .35, gsteep: C.gsteep || 1, fish: C.fish || 0, veg: C.veg ?? 1, range: C.range ?? .5, screenSub: C.screenSub ?? .3, mist: C.mist || 0, border: C.border || 0, read: C.read || 0, scratch: C.scratch || 0, multi: C.multi || 0, water: C.water || 0, waterDown: C.waterDown || 0, waterMurk: C.waterMurk ?? 1, glass: C.glass || 0, glassScale: C.glassScale || 1, ghosts: C.ghosts || 0, ca: C.lens.ca, dist: C.lens.dist, soft: C.lens.soft, vig: C.lens.vig, hdr: C.hdr, glare: C.glare, halo: C.halo,
    star: C.star ? C.star[0] : "none", starAmt: C.star ? C.star[1] : 1, starSize: C.star ? C.star[2] : 130, shutter: C.shutter || 0, flash: C.flash || 0,
    sensor: C.sensor, lut: C.lut || "none", smear: C.smear || 0, leak: C.leak || 0, grainSize: C.grain[0], grainAmt: C.grain[1], defocus: C.defocus || 0, dof: C.dof || 0, focusAt: C.focusAt ?? -1, flashPow: C.flashPow || 0, ambient: C.ambient || 0, pitch: C.pitch || 5, rot: C.rot ?? 1.2, tilt: C.tilt ?? .12, screenBlur: C.screenBlur ?? .3, photons: C.photons || 0, ev: C.ev || 0, share: C.share ?? .8, mono: C.mono ? "yes" : "no" });
  const unflat = f => ({ ...f, breakups: f.breakups, glareOver: f.glareOver, psfVary: f.psfVary, psfGain: f.psfGain, psfCore: f.psfCore, glareN: f.glareN, psf: f.psf || null, starEnergy: f.starEnergy, starMin: f.starMin, autoShutter: f.autoShutter, aura: f.aura, circ: f.circ, reflash: f.reflash, scan: f.scan, scanDir: f.scanDir, pal: f.pal, slide: f.slide, pol: f.pol, halat: f.halat, gmid: f.gmid, gcol: f.gcol, gblk: f.gblk, gsteep: f.gsteep, fish: f.fish, yc: f.yc, cnrFix: f.cnrFix, veg: f.veg, range: f.range, screenSub: f.screenSub, mist: f.mist, border: f.border, read: f.read, scratch: f.scratch, multi: f.multi, water: f.water, waterDown: f.waterDown, waterMurk: f.waterMurk, glass: f.glass, glassScale: f.glassScale, ghosts: f.ghosts, lens: { ca: f.ca, dist: f.dist, soft: f.soft, vig: f.vig }, hdr: f.hdr, glare: f.glare, halo: f.halo,
    star: f.star && f.star !== "none" ? [f.star, f.starAmt, f.starSize] : null, shutter: f.shutter, flash: f.flash, sensor: f.sensor,
    lut: f.lut === "none" ? null : f.lut, smear: f.smear, leak: f.leak, grain: [f.grainSize, f.grainAmt], defocus: f.defocus, dof: f.dof, focusAt: f.focusAt, flashPow: f.flashPow, ambient: f.ambient, pitch: f.pitch, rot: f.rot, tilt: f.tilt, screenBlur: f.screenBlur, photons: f.photons, ev: f.ev, share: f.share, mono: f.mono === "yes" });
  // Measured tone curve of this phone (Galaxy S25 Ultra, back camera, calibration 2026-12-19): picture code 0..255 -> linear
  // light, code 128 = mid grey. Fitted from shutter and ISO sweeps (Debevec-Malik). Samsung squeezes 2-3 stops of highlight
  // into the top ~30 codes, so the real light in lamps, sky and white petals is far brighter than a 2.2 gamma says.
  const CURVE = [0.0083722,0.0086509,0.0089388,0.0092364,0.0095438,0.0098615,0.01019,0.010529,0.010879,0.011241,0.011616,0.012002,0.012402,0.012814,0.013241,0.013682,0.014137,0.014608,0.015094,0.015596,0.016115,0.016652,0.017206,0.017779,0.01837,0.018982,0.019613,0.020265,0.020938,0.021632,0.022347,0.023082,0.023837,0.024612,0.025405,0.026217,0.027047,0.027895,0.028759,0.029641,0.030539,0.031453,0.032382,0.033327,0.034286,0.03526,0.036248,0.037253,0.038274,0.039311,0.040367,0.041441,0.042532,0.043641,0.044767,0.045912,0.047075,0.048259,0.049463,0.050688,0.051936,0.053205,0.054497,0.055812,0.057149,0.058508,0.059889,0.061291,0.062715,0.064161,0.065626,0.06711,0.068612,0.070132,0.071668,0.073221,0.074791,0.07638,0.077988,0.079618,0.081267,0.082936,0.084624,0.086331,0.088057,0.089804,0.091573,0.093364,0.095181,0.097025,0.0989,0.10081,0.10275,0.10473,0.10673,0.10877,0.11084,0.11293,0.11505,0.11718,0.11934,0.1215,0.12368,0.12587,0.12806,0.13025,0.13242,0.13459,0.13672,0.13884,0.14094,0.14302,0.14509,0.14715,0.14919,0.15123,0.15327,0.15532,0.15738,0.15947,0.16158,0.16372,0.1659,0.16813,0.1704,0.17272,0.17509,0.17752,0.18,0.18253,0.18512,0.18777,0.19047,0.19324,0.19606,0.19895,0.20189,0.2049,0.20798,0.21112,0.21432,0.21757,0.22089,0.22426,0.22769,0.23119,0.23476,0.23837,0.24205,0.24576,0.24952,0.25331,0.25713,0.26097,0.26483,0.2687,0.27258,0.27646,0.28034,0.28422,0.2881,0.29198,0.29585,0.29972,0.30359,0.30747,0.31137,0.31528,0.31922,0.32319,0.32721,0.33129,0.33545,0.33969,0.34404,0.3485,0.3531,0.35784,0.36275,0.36786,0.37318,0.3787,0.38445,0.39042,0.39664,0.4031,0.40982,0.4168,0.42405,0.43155,0.43927,0.44721,0.45538,0.4638,0.47247,0.48135,0.49045,0.49977,0.50933,0.51912,0.52917,0.53948,0.55008,0.56095,0.57205,0.58336,0.59483,0.60646,0.61825,0.63018,0.64223,0.6544,0.66663,0.67901,0.69157,0.70433,0.7173,0.73056,0.74422,0.75841,0.7732,0.78865,0.80493,0.82213,0.84036,0.85968,0.88031,0.90242,0.92599,0.95101,0.97747,1.0052,1.0338,1.0629,1.0923,1.122,1.1522,1.1831,1.2149,1.2478,1.282,1.3179,1.356,1.3965,1.4395,1.4863,1.538,1.5974,1.668,1.755,1.8657,2.0095,2.2007,2.4616,2.8269,3.3385];
  let curveTex = null;
  // the way back: the inverse of the phone's own measured tone curve (linear light -> picture value). Converting in with
  // the measured curve and out with a plain gamma lifted every shadow (code 20 came out at 40): the milky, foggy look.
  // Table over u = sqrt(linear / max), 1024 steps, so the shadows get most of the resolution.
  const CMAX = CURVE[255];
  const INV = (() => { const n = 1024, t = new Float32Array(n); let j = 0;
    for (let i = 0; i < n; i++) { const x = CMAX * (i / (n - 1)) ** 2; while (j < 254 && CURVE[j + 1] < x) j++;
      const a = CURVE[j], b = CURVE[j + 1]; t[i] = x <= CURVE[0] ? 0 : Math.min(1, (j + Math.min(1, Math.max(0, (x - a) / (b - a)))) / 255); }
    return t; })();
  let invTex = null;
  // the radio link over time: deterministic chaos from the clock (same t = same signal), so video and photo agree.
  // Signal: a base level set by range, slow drift, and random fades (each 0.1-1.5 s, 6-22 dB deep) like flying behind a
  // body, tree or wall. 
  const hh = x => { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  // multipath fading of the 5.8 GHz link (Rician: one direct path plus reflections off walls, body, ground that add and
  // cancel as anything moves): a fresh channel gain every frame, correlated with the frames before (AR(1), rho), so the
  // picture is clean most frames and spits bursts of sparkles in the dips. K = direct / reflected power. Fitted to his room
  // DVR clips (VIDE0034, 0061): sparkle counts swing far more than chance (dispersion 70-100) and decorrelate within a few frames
  function fade(frame, K, rho) {
    const gn = (n, s) => { const a = Math.max(hh(n * 1.37 + s), 1e-6), b = hh(n * 2.11 + s + .5); return Math.sqrt(-2 * Math.log(a)) * Math.cos(6.2832 * b); };
    let gr = 0, gi = 0; for (let k = 0; k < 8; k++) { const w = Math.pow(rho, k); gr += w * gn(frame - k, .17); gi += w * gn(frame - k, .61); }
    const sc = Math.sqrt(1 - rho * rho) * Math.sqrt(1 / (2 * (K + 1))), los = Math.sqrt(K / (K + 1));
    return (los + gr * sc) ** 2 + (gi * sc) ** 2;   // mean 1
  }
  function analogLink(t, range, perMin, K, rho) {
    // fitted to six DVR recordings: clean most of the time; breakups 1-17 per minute (more at range), mostly 0.05-0.35 s,
    // now and then a long one (0.6-3 s), and the signal flickers frame to frame inside a breakup
    const frame = Math.floor(t * 30) % 997, sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    let cnr = 34 - 14 * range + (K != null ? 0 : 1.5 * Math.sin(t * .7) + Math.sin(t * 2.3 + 1));   // with fading on, the fading is the variation   // mostly clean, a light noise floor
    const w = .25, i0 = Math.floor(t / w), pr = perMin != null ? perMin / 240 : .004 + .05 * range * range * range;   // perMin: breakups a minute (his C03 DVR clips: 9-16)   // a little breakup by default; range pushes it up
    for (let i = i0 - 14; i <= i0 + 1; i++) if (hh(i) < pr) {
      const long = hh(i + .11) < (perMin != null ? .05 : .15), d = long ? .6 + 2.4 * hh(i + .7) : (perMin != null ? .03 + .3 * Math.pow(hh(i + .7), 3) : .05 + .3 * Math.pow(hh(i + .7), 2)), c = (i + hh(i + .3)) * w;   // his DVR: median 1-2 frames, 90% under ~.35 s
      const env = sm(c - .04, c, t) * (1 - sm(c + d, c + d + .06, t));
      if (env > 0) cnr -= env * (6 + 14 * Math.pow(hh(i + .9), 2)) * (.45 + .9 * hh(frame + i * 7.3));   // mostly shallow; deep ones are rare   // flicker frame to frame
    }
    if (K != null) cnr *= fade(Math.floor(t * 30), K, rho ?? .4);
    return { cnr, frame, kill: sm(3, 6, cnr), jit: 3 * sm(8, 3, cnr), roll: 0, lost: sm(2, -2, cnr) };
  }
  // fisheye angle at the frame edge: the C03's own (fish) where the phone sees that wide, otherwise as much as fills the frame:
  // the fisheye's corner lands exactly on the phone's corner (real fisheye spends more angle in the corners than a flat
  // picture has, so more than this would leave black corners; the C03's DVR frames are full to the corners)
  // the C03's bend, scaled to how much of its picture the phone is showing: on the ultra-wide (zoom .6) the full measured
  // bend (division model, lambda -.33 at the corner); zoomed in, or on the selfie camera (about the main camera's angle),
  // the phone sees the middle of the fisheye picture, which is nearly straight: lambda falls with the square of the zoom
  // fisheye looks bend whatever the phone shows as if it were the ultra-wide view: zooming gives a fisheye of the zoomed
  // view (his choice), not a fading bend with stretched edges (the bend used to follow the phone's real, narrower field of view)
  const FISHZ = () => Math.max(.6, Math.min(1, OPT.facing === "user" ? .66 : .6));
  function fishLam() { const z = Math.max(1, FISHZ() / .6 * (OPT.facing === "user" ? 1.1 : 1)); return -.33 / (z * z); }
  function fishEdge(fish, E) { const rc = Math.hypot(1, E.h / E.w), tf = .8 / FISHZ(); return Math.min(fish, Math.atan(rc * tf) / rc); }
  function curveInv(E) { if (invTex) return invTex; if (E.dataTex) return invTex = E.dataTex("curveInv", 1024, 1, INV); const gl = E.gl; invTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, invTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 1024, 1, 0, gl.RED, gl.FLOAT, INV); E.params(gl.TEXTURE_2D, false); return invTex; }
  const ENC = `uniform sampler2D uInv; uniform float uCmax;
    float enc1(float x){ float f=sqrt(clamp(x/uCmax,0.,1.))*1023.; int i=int(f); return mix(texelFetch(uInv,ivec2(i,0),0).r,texelFetch(uInv,ivec2(min(i+1,1023),0),0).r,fract(f)); }
    vec3 enc(vec3 c){ return vec3(enc1(c.r),enc1(c.g),enc1(c.b)); }`;
  function curve(E) { if (curveTex) return curveTex; if (E.dataTex) return curveTex = E.dataTex("curve", 256, 1, CURVE); const gl = E.gl; curveTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, curveTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 256, 1, 0, gl.RED, gl.FLOAT, new Float32Array(CURVE)); E.params(gl.TEXTURE_2D, false); return curveTex; }
  // Hairs / fibres as worm-like chains (the physics model of a semiflexible fibre): grown in small steps, the direction
  // takes a random turn at each step whose size depends on the fibre's stiffness (persistence length), so some come out
  // nearly straight and some curl. Thickness drifts along the fibre, opacity fades at the ends. Seeded per shot / per few s.
  let hairCache = { seed: -1 };
  function hairs(seed, amt) {
    if (hairCache.seed === seed && hairCache.amt === amt) return hairCache;
    let st = seed * 9301 + 49297; const rnd = () => (st = (st * 9301 + 49297) % 233280) / 233280, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
    const data = new Float32Array(72 * 4).fill(-1); let n = 0;
    // most of the time the gate is clean; now and then one hair, rarely two (real projected film, not a hairball)
    const u = rnd(), count = u < 1 - .4 * amt ? 0 : u < 1 - .08 * amt ? 1 : 2;
    for (let h = 0; h < count && n < 70; h++) {
      const steps = Math.min(70 - n - 1, 20 + Math.floor(rnd() * 6)), ds = (.15 + rnd() * .5) / steps, lp = .05 + rnd() * rnd() * 2.5;   // length, persistence
      let x = rnd() * 1.6, y = rnd(), a = rnd() * 6.2832, kap = gauss() * 2, th = .7 + rnd() * 1.4, op = .35 + rnd() * .35;
      for (let i = 0; i <= steps; i++) {
        const ends = Math.min(1, Math.min(i, steps - i) / 2 + .3);
        data.set([x, y, th, i === steps ? -1 : op * ends], n * 4); n++;
        // smooth bending: the curvature itself wanders (so the fibre never kinks), more for floppy fibres (small lp)
        kap += gauss() * Math.sqrt(ds) * 6 / Math.sqrt(lp) - kap * ds * 2; a += kap * ds; x += Math.cos(a) * ds; y += Math.sin(a) * ds; th = Math.max(.4, th + gauss() * .1);
      }
    }
    return hairCache = { seed, amt, data, n };
  }
  function render(E, src, which, amount, t, target = "tmp") {   // target null = draw the last pass straight to the screen
    const C = typeof which === "string" ? CAMS[which] : unflat(which), sc = E.scale, k = amount;
    // 1-3 in ONE full-size pass (a phone GPU pays for every full-size pass in memory traffic, so the cheap maths is merged):
    //   lens: each colour focuses at a slightly different size, barrel distortion, light falls off to the corners;
    //   field curvature: centre sharp-ish, the edges smear (the wide smear comes from a half-size blur, the small one is 4 taps);
    //   scene light: back to linear, clipped lights get back the energy the phone threw away. The camera is told to expose
    //   darker (OPT.gain = how many times darker) so lights are not clipped; here that light is brought back, so a lamp
    //   really carries more energy than a white wall. Which clipped pixels are lights? A small clipped spot with darker
    //   surroundings (lamp, sun, glint) really was far brighter than white; a large clipped area (white wall, blown sky) was
    //   only a little past it: clip mask -> how much of the neighbourhood is clipped -> energy given back by how small the spot is.
    const soft = C.lens.soft * k, cm = E.run(`void main(){ vec3 s=texture(uA,vUv).rgb; o=vec4(vec3(smoothstep(.97,.995,max(s.r,max(s.g,s.b)))),1.); }`, { uA: src }, "tmp", .25);
    const area = E.blur(cm, 14 * sc, null, .25), b2 = soft > 0 ? E.blur(src, 4 * soft * sc, null, .5) : src;
    let L = E.run(`uniform sampler2D uB2,uAr,uCv; uniform float uCA,uDist,uVig,uK,uR1,uHdr,uGain,uSc,uHa,uPk,uHasPr; uniform sampler2D uPr;
        float cv(float v){ float f=clamp(v,0.,1.)*255.; int i=int(f); float a=texelFetch(uCv,ivec2(i,0),0).r, b=texelFetch(uCv,ivec2(min(i+1,255),0),0).r; return mix(a,b,fract(f)); }
        uniform float uFish,uFov,uCirc,uLam;
        // fisheye (uFish = angle at the frame edge, radians; uFov = tan of the phone's own half-angle at this zoom): the output
        // follows an equidistant lens (angle grows evenly with radius) and looks each angle up in the phone's rectilinear picture
        vec2 warp(vec2 c){
          // circular fisheye (Lomo Fisheye, Fisheye Baby 110): an equidistant lens whose whole image circle lands inside the frame;
          // angle grows evenly with distance from the centre, so the phone's view is bent into the circle and outside it is black
          if(uCirc>0.){ float asp=uRes.y/uRes.x; vec2 p=vec2(c.x,c.y*asp); float R=uCirc*min(1.,asp); float rn=length(p)/R;
            float th=atan(uFov), tt=tan(min(rn,1.2)*th)/uFov; vec2 q=rn>1e-4?p/length(p)*tt:p; return vec2(q.x,q.y/asp); }
          if(uFish<=0.) { float r2=dot(c,c)*.5; return c*(1.+.06*uDist*r2); }
          // the C03's own bend, measured from its DVR footage (division model, lambda about -0.33 at the frame corner): straight lines
          // curve as on the real camera; the phone sees far less than 160 degrees, so the picture is cropped in to keep the frame full
          float asp=uRes.y/uRes.x; vec2 p=vec2(c.x,c.y*asp); float rc=length(vec2(1.,asp)); float rn=length(p)/rc; float lam=uLam;
          vec2 q=p*(1.+lam)/(1.+lam*rn*rn); return vec2(q.x,q.y/asp); }
        vec3 lensAt(vec2 uv){ vec2 c=(uv-.5)*2.; vec2 cc=warp(c);
          return vec3(texture(uA,cc*(1.+.006*uCA)*.5+.5).r, texture(uA,cc*.5+.5).g, texture(uA,cc*(1.-.006*uCA)*.5+.5).b); }
        void main(){ vec2 c=(vUv-.5)*2.; float r2=dot(c,c)*.5; vec2 cc=warp(c);
          vec3 a=lensAt(vUv);
          if(uR1>.05){ vec2 d=vec2(uR1*.7)/uRes; vec3 b1=(lensAt(vUv+d)+lensAt(vUv-d)+lensAt(vUv+vec2(d.x,-d.y))+lensAt(vUv+vec2(-d.x,d.y)))*.25; a=mix(a,b1,.45*uK); }
          a=mix(a,texture(uB2,cc*.5+.5).rgb,clamp(r2*.9*uK,0.,1.));
          vec3 s=a*clamp(1.-.5*uVig*pow(r2,1.2),0.,1.);
          if(uFish>0.) s*=smoothstep(1.02,.99,max(abs(cc.x),abs(cc.y)));   // past the phone's own field of view: nothing (dark, like the lens edge)
          if(uCirc>0.){ float asp=uRes.y/uRes.x; float rn=length(vec2(c.x,c.y*asp))/(uCirc*min(1.,asp)); s*=smoothstep(1.,.96,rn)*(1.-.45*smoothstep(.55,1.,rn)); }   // the image circle's edge, darkening toward it (cheap glass)
          vec3 l=vec3(cv(s.r),cv(s.g),cv(s.b));
          float mxl=max(l.r,max(l.g,l.b)); if(mxl>1.){ float lm=dot(l,vec3(.3,.59,.11)); l=lm+(l-lm)/mxl; }   // a channel past white: its true value is unknown, so it may not invent hue (bright skin went red when darkened)
          l*=uGain;
          vec3 s0=lensAt(vUv); float cl=smoothstep(.97,.995,max(s0.r,max(s0.g,s0.b))), small=1.-smoothstep(uHa*.25,uHa,texture(uAr,vUv).r);   // clip read before the lens softening; area gate loosened: the white-core test below now keeps screens out   // isolated spots only: a screen full of white text is not a lamp
          // a real light far past white is near-white in brightness (all colours high) over a solid core a few px wide. A screen's coloured tile clips one
          // channel, its white text is 1-2 px strokes: neither gets the big boost (video test 6: stars on his monitor in five looks)
          float halo=0.; if(cl>0.){ halo=1.; vec2 px=1./uRes; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?1.:-1.,(i==0||i==2)?1.:-1.)*px; vec3 q=lensAt(vUv+d); halo=min(halo,smoothstep(.84,.92,dot(q,vec3(.299,.587,.114)))); }
            halo*=smoothstep(.86,.93,dot(lensAt(vUv),vec3(.299,.587,.114))); }
          float boost=uHdr*small*small*small*halo;
          if(uHasPr>.5){ float pr=0.; vec2 pp=vec2(vUv.x,1.-vUv.y), pd=1./vec2(textureSize(uPr,0)); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) pr=max(pr,texture(uPr,pp+vec2(i,j)*pd).r);
            boost=max(pow(pr,2.2)*uPk-1.,0.); }   // measured, not guessed: the dark probe frame (16x shorter) says how far past white this spot really is (a screen ~0, a lamp tens)
          o=vec4(l*(1.+cl*(boost+.3)),1.); }`,
      { uA: src, uB2: b2, uAr: area, uCv: curve(E), uCA: C.lens.ca * k, uDist: C.lens.dist * k, uVig: C.lens.vig * k, uK: soft > 0 ? Math.min(k, 1.5) : 0,
        uR1: 1.2 * soft * sc, uHdr: C.hdr * k * .3, uGain: OPT.gain || 1, uSc: sc, uHa: C.hdrArea ?? .3, ...probeU(),
        uFish: C.fish ? fishEdge(C.fish, E) : 0, uLam: fishLam(), uCirc: C.circ || 0, uFov: .8 / (C.circ || C.fish ? FISHZ() : (OPT.zoom || 1)) });   // phone: tan(half-angle across the width) ~ .8 at 1x, wider at .6x
    // 3c. something between the scene and the lens, or around the scene:
    //  - textured glass (hammered / reeded / frosted): each point of the picture is seen through a bump of the glass, so the
    //    ray is bent by the local slope of the surface (refraction, n~1.5). Done as a displacement by the slope of a smooth
    //    random height field, a little more for blue than red (dispersion), plus the scatter of the frosted part.
    if (C.glass > 0) L = E.run(`uniform float uG,uS; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
        float hf(vec2 p){ return vn(p)*.6+vn(p*2.3+7.)*.3+vn(p*5.1+3.)*.1; }
        void main(){ vec2 px=vUv*uRes/(uS*44.*uScale); float e=.02; vec2 g=vec2(hf(px+vec2(e,0))-hf(px-vec2(e,0)),hf(px+vec2(0,e))-hf(px-vec2(0,e)))/(2.*e);
          vec2 d=g*uG*.011; vec3 c; c.r=texture(uA,vUv+d*.94).r; c.g=texture(uA,vUv+d).g; c.b=texture(uA,vUv+d*1.08).b;
          vec3 f=vec3(0); for(int i=0;i<6;i++){ float a=float(i)*1.047; f+=texture(uA,vUv+d+vec2(cos(a),sin(a))*uG*.004).rgb; }   // frosting
          o=vec4(mix(c,f/6.,clamp(uG*.35,0.,.6)),1.); }`, { uA: L, uG: C.glass * k, uS: C.glassScale || 1 });
    // 3d. the camera is in water (underwater image formation, Akkaynak & Treibitz 2018 / Jaffe-McGlamery): light from each
    //     point loses red first, then green, exponentially with the distance it travels (Beer-Lambert, per colour); the water
    //     between lens and subject scatters ambient light back at the lens (backscatter: the haze, growing with distance);
    //     and light reaching the surface has already lost red on its way down. Distance comes from the live depth estimate.
    //     Forward scatter: farther things also go softer.
    if (C.water > 0) {
      const D = typeof DEPTH !== "undefined" ? DEPTH.tex : null, fb = E.blur(L, 7 * sc, null, .5);
      L = E.run(`uniform sampler2D uD,uFb; uniform float uW,uDown,uMurk,uHasD; uniform vec4 uDc; void main(){
          float v=uHasD>.5?texture(uD,uDc.xy+vUv*uDc.zw).r:.45; float d=.12+uW*1.6*(1./(v*.92+.08)-1.);   // metres of water: the nearest thing ~10 cm from the lens
          vec3 beta=vec3(.42,.075,.11)*(.6+uMurk*.4);                                  // coastal water: red goes first, then blue, green carries
          vec3 down=exp(-beta*uDown*2.);                                               // sunlight already filtered on its way down
          vec3 e=mix(texture(uA,vUv).rgb,texture(uFb,vUv).rgb,1.-exp(-.12*d*uMurk));  // forward scatter: softer with distance
          vec3 Binf=vec3(.012,.085,.08)*down*(.5+uMurk*.7);                            // the water's own glow (backscatter at infinity)
          o=vec4(e*down*exp(-beta*d)+Binf*(1.-exp(-beta*1.6*d*uMurk)),1.); }`,
        { uA: L, uD: D, uDc: DEPTH.crop, uFb: fb, uHasD: D ? 1 : 0, uW: C.water * k, uDown: C.waterDown || 0, uMurk: C.waterMurk ?? 1 });
    }
    // 3a'. depth (live estimate): an on-camera flash whose light falls off with the square of distance, and a real focal
    //      plane: every point is blurred by how far it sits from the distance you focused on (tap to choose)
    if (C.flashPow > 0 || C.dof > 0) {
      // no live depth yet (model still loading, or a photo import): a stand-in where the middle of the frame, where the
      // subject usually is, is near, the ground at the bottom is near and the top (sky, distance) is far. Enough for the flash to light the subject and leave the
      // background dark, and for the focus to hold the middle and let the rest go soft.
      let real = typeof DEPTH !== "undefined" && DEPTH.tex, Dc = real ? DEPTH.crop : [0, 0, 1, 1];   // Dc: where the picture sits on the depth map
      // the depth estimate is soft and a little off at outlines; snap it to the photo's own edges (joint bilateral filter:
      // each point takes the depth of neighbours that look like it), or the flash lights the wall next to a head as if near
      if (real) { real = refineDepth(E, L, real, Dc, sc); Dc = [0, 0, 1, 1]; }
      const D = real || E.run(`uniform vec2 uNear; void main(){ vec2 p=(vUv-uNear)*vec2(1.,1.25); float sub=1.-.6*smoothstep(.15,.75,length(p)); float ground=clamp(1.08-vUv.y*1.15,0.,1.);   // subject bump + ground plane: bottom near, top far (sky)
          o=vec4(vec3(max(sub*mix(.55,1.,ground),ground)),1.); }`, { uNear: OPT.near || [.5, .5] }, "tmp", .25);   // tap to put the subject elsewhere
      if (OPT.showDepth) return E.run(`uniform sampler2D uD; uniform vec4 uDc; void main(){ float v=texture(uD,uDc.xy+vUv*uDc.zw).r; o=vec4(v,v,v,1.); }`,   // debug: the depth map itself (white = near)
        { uD: D, uDc: Dc }, target);
      // TTL metering, as a real flash does: it fires a pre-flash, measures what comes back from the middle of the frame and
      // sets its power so the subject lands at a normal exposure. A depth estimate only knows near vs far (not metres), so a
      // fixed power always blew the nearest thing to white; metering makes the power follow the scene instead.
      const ttl = D && C.flashPow > 0 ? E.run(`uniform sampler2D uD; uniform vec4 uDc; void main(){ vec3 e=texture(uA,vUv).rgb; float v=texture(uD,uDc.xy+vUv*uDc.zw).r;
          float dist=1./(v*.92+.08); float surf=1.-smoothstep(.45,.9,dot(e,vec3(.3,.59,.11)));
          o=vec4(vec3(.45*surf/(dist*dist)),1.); }`, { uA: L, uD: D, uDc: Dc }, "tmp", 1 / 24) : null;   // what the flash would add, per point (grey card albedo)
      if (D && C.flashPow > 0) L = E.run(`uniform sampler2D uD,uT; uniform float uFp,uAmb,uTtl; uniform vec4 uDc; void main(){ vec3 e0=texture(uA,vUv).rgb, e=e0*uAmb; float v=texture(uD,uDc.xy+vUv*uDc.zw).r;
          float m=0., mw=0.; for(int j=0;j<5;j++) for(int i=0;i<5;i++){ vec2 q=vec2(.18+.16*float(i),.18+.16*float(j)); float w=exp(-6.*dot(q-.5,q-.5)); m+=texture(uT,q).r*w; mw+=w; }   // centre-weighted meter
          float g=mix(1.,clamp(.42/max(m/mw,1e-3),.08,2.5),uTtl);   // power so the metered subject sits near mid grey
          float dist=1./(v*.92+.08); vec3 alb=e/(dot(e,vec3(.3,.59,.11))*.7+.08); alb=mix(vec3(dot(alb,vec3(.3,.59,.11))),alb,.6); alb=alb/max(1.,max(alb.r,max(alb.g,alb.b)));   // a surface reflects at most all the light in each colour   // surface colour, from what the ambient light shows (dark colours are uncertain: held back)
          float surf=1.-smoothstep(.45,.9,dot(e0,vec3(.3,.59,.11)));   // sky, lamps and screens give off light: they bounce no flash back
          vec3 f=e+alb*surf*uFp*g/(dist*dist)*vec3(.95,.98,1.04); float lf=dot(f,vec3(.3,.59,.11));   // flash-blown skin goes toward white, as on film
          float mx=max(f.r,max(f.g,f.b)); o=vec4(mix(f,vec3(lf*1.15),smoothstep(.55,1.5,mx)),1.); }`, { uA: L, uD: D, uT: ttl, uTtl: C.flashTtl ?? 1, uDc: Dc, uFp: C.flashPow * k * .6, uAmb: Math.pow(2, C.ambient || 0) });   // ambient: how dark the scene is without the flash
      if (D && C.dof > 0) {
        const rmax = C.dof * 34 * sc * k, fAt = !real ? 1 : C.focusAt >= 0 ? C.focusAt : (DEPTH.at(.5, .5) ?? .6);   // focus -1 = auto: whatever is in the centre
        const bl = E.run(`uniform sampler2D uD; uniform float uR,uF; uniform vec4 uDc; void main(){ float c=clamp(abs(texture(uD,uDc.xy+vUv*uDc.zw).r-uF)*2.2,0.,1.); vec3 acc=vec3(0); float ws=0.;
            for(int i=0;i<36;i++){ float fi=float(i)+.5; float rr=sqrt(fi/36.); float a=fi*2.39996; vec2 o2=vec2(cos(a),sin(a))*rr*c*uR/uRes;
              float cs=clamp(abs(texture(uD,uDc.xy+(vUv+o2)*uDc.zw).r-uF)*2.2,0.,1.); float w=cs>=c*rr*.8?1.:.25;     // samples sharper than this blur may not bleed in
              acc+=texture(uA,vUv+o2).rgb*w; ws+=w; } o=vec4(acc/ws,1.); }`, { uA: L, uD: D, uDc: Dc, uR: rmax * .5, uF: fAt }, "tmp", .5);
        L = E.run(`uniform sampler2D uBl,uD; uniform float uF; uniform vec4 uDc; void main(){ float c=clamp(abs(texture(uD,uDc.xy+vUv*uDc.zw).r-uF)*2.2,0.,1.);
            o=vec4(mix(texture(uA,vUv).rgb,texture(uBl,vUv).rgb,smoothstep(.02,.25,c)),1.); }`, { uA: L, uBl: bl, uD: D, uDc: Dc, uF: fAt });
      }
    }
    // 3a''. aura camera (AuraCam-style Polaroid, from the heat-map / aura picks): a double exposure of the portrait and coloured
    //      light that the camera's own lamps throw onto the film around the sitter (colours set by its hand-plate sensors; here
    //      they drift slowly). Who is the sitter: the near part of the depth map (or, without depth, the warm body around skin).
    //      The light lands around the outline and softly over the body; the portrait itself is exposed a little under.
    if (C.aura > 0) {
      const D = typeof DEPTH !== "undefined" ? DEPTH.tex : null, Dc = D ? DEPTH.crop : [0, 0, 1, 1];
      const M = E.run(`uniform sampler2D uD; uniform vec4 uDc; uniform float uHasD; void main(){ vec3 c=max(texture(uA,vUv).rgb,0.); float lum=dot(c,vec3(.3,.59,.11))+.003;
          float skin=smoothstep(.14,.3,(c.r-c.g)/(c.r+c.g+.01))*(1.-smoothstep(.38,.55,abs(c.g-c.b)/(c.g+c.b+.01)))*smoothstep(-.05,.02,(c.g-c.b)/(c.g+c.b+.01))*smoothstep(.04,.14,lum);
          float near=uHasD>.5?texture(uD,uDc.xy+vUv*uDc.zw).r:0.; o=vec4(near,skin,0.,1.); }`, { uA: L, uD: D, uDc: Dc, uHasD: D ? 1 : 0 }, "tmp", .25);
      const Mw = E.blur(M, 30 * sc, null, .25);
      const Mr = E.run(`void main(){ float lo=1., hi=0.; for(int j=0;j<8;j++) for(int i=0;i<8;i++){ float v=texture(uA,(vec2(i,j)+.5)/8.).r; lo=min(lo,v); hi=max(hi,v); } o=vec4(lo,hi,0.,1.); }`, { uA: M }, "tmp", [1, 1]);   // depth range in view
      const sub = E.run(`uniform sampler2D uW,uMr; uniform float uHasD; void main(){ vec4 m=texture(uA,vUv), w=texture(uW,vUv); vec2 r=texture(uMr,vec2(.5)).rg;
          float body=smoothstep(.004,.04,w.g);                                                      // the body around skin (generous: head, hair, shoulders)
          float nearS=smoothstep(r.x+.55*(r.y-r.x),r.x+.75*(r.y-r.x),m.r);                          // the nearest part of the scene
          float s=uHasD>.5?mix(body,nearS,smoothstep(.12,.25,r.y-r.x)):body;                       // depth only when it can tell near from far
          o=vec4(s,0.,0.,1.); }`, { uA: M, uW: Mw, uMr: Mr, uHasD: D ? 1 : 0 }, "tmp", .25);
      const g1 = E.blur(sub, 40 * sc, null, .25), g2 = E.blur(sub, 110 * sc, null, .125);
      L = E.run(`uniform sampler2D uS,uG1,uG2; uniform float uK,uT; vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.); }
          void main(){ float s=texture(uS,vUv).r, a=texture(uG1,vUv).r, b=texture(uG2,vUv).r;
          float out_=1.-smoothstep(.05,.5,s);                                // outside the sitter only (the face stays readable)
          float ring=a*out_, far=b*out_*.8;                                   // light hugging the outline, and a wider cloud
          float h0=fract(uT*.013), h1=h0+.18+.1*sin(uT*.07), h2=h0+.5;      // three lamp colours, drifting
          vec2 q=vUv-.5; float ang=atan(q.y,q.x)/6.2832;
          vec3 col=mix(hue(h0),hue(h1),smoothstep(-.3,.3,sin(ang*6.2832+uT*.05)))*ring*2.6+hue(h2)*far*1.8;
          col=max(col-dot(col,vec3(.33))*.35,0.)*1.4;                         // the lamps are saturated colour filters, not white
          col+=mix(hue(h0),hue(h1),.5)*s*.06;                                // a trace of the light over the body
          vec3 e=texture(uA,vUv).rgb*mix(.9,.55,s*0.+.3);                   // the portrait, a little under (two exposures share the film)
          o=vec4(e+col*uK,1.); }`, { uA: L, uS: sub, uG1: g1, uG2: g2, uK: C.aura * k, uT: t });
    }
    // 3a. defocus: the lens focused somewhere else; each point spreads into a disc (circle of confusion), bright points become bokeh balls
    if (C.defocus > 0) {
      const r = C.defocus * 40 * sc * k, sm = r > 8 ? .5 : 1;
      L = E.run(`uniform float uR; void main(){ vec3 acc=vec3(0); float ws=0.; for(int i=0;i<40;i++){ float fi=float(i)+.5; float rr=sqrt(fi/40.); float a=fi*2.39996;
          vec2 o2=vec2(cos(a),sin(a))*rr*uR/uRes; vec3 c=texture(uA,vUv+o2).rgb; acc+=c; ws+=1.; } o=vec4(acc/ws,1.); }`, { uA: L, uR: r * sm }, "tmp", sm);
    }
    // 3b. shutter: light integrated over time (real motion blur from real movement)
    const shutter = C.shutter || (C.autoShutter ? C.autoShutter * (OPT.sceneEV == null ? .3 : Math.min(1, Math.max(0, (8 - OPT.sceneEV) / 4))) : 0);   // auto exposure: longer in the dark
    if (shutter > 0) L = integrate(E, L, shutter, C.flash || 0, t); else accFresh = true;
    if (C.scan > 0) L = slitScan(E, L, C.scan / Math.max(k, .1), C.scanDir || 0, t); else scanFresh = true;
    // 4. glass scatter: veiling glare (long tails) and the soft-focus halo around a sharp core
    // (the combine happens in the finishing pass below: the wide blurs are cheap, the full-size pass is what costs)
    // diffusion filter (Pro-Mist style): a fine haze in front of the lens throws a wide soft bloom, mostly from bright areas
    // (dim areas scatter too, but their haze is lost under the picture itself). Built tiny, added in the colour pass.
    const MS = C.mist > 0 ? { t: E.blur(E.run(`void main(){ vec3 e=texture(uA,vUv).rgb; float l=dot(e,vec3(.3,.59,.11)); o=vec4(e*smoothstep(.35,1.2,l),1.); }`, { uA: L }, "tmp", .25), 38 * sc, null, .25), k: C.mist * k } : null;
    let GL = null;
    // glareOver: only light brighter than white spreads (Spencer et al. 1995 apply glare to I - Imax; game bloom thresholds the
    // same way). The glow at the share of light a lens scatters is only visible around lights far brighter than the picture's
    // white: a bulb glows, a lit screen or a white wall at normal exposure barely does
    const GS = C.glareOver ? E.run(`void main(){ o=vec4(max(texture(uA,vUv).rgb-1.,0.),1.); }`, { uA: L }, "tmp", .5) : L;
    if (C.glare > 0 || C.halo > 0) GL = { g1: E.blur(GS, 6 * sc, null, .5), g2: E.blur(GS, 24 * sc, null, .25), g3: E.blur(GS, 70 * sc, null, .125),
      h1: E.blur(GS, 9 * sc, null, .5), h2: E.blur(GS, 26 * sc, null, .25), over: C.glareOver ? 1 : 0, gl: Math.min(.5, C.glare * k * .22), ha: Math.min(.45, C.halo * k * .5) };
    // 5. aperture diffraction, as a real convolution: every pixel's light energy spreads along the spike directions set by the
    //    blade count, falling off like the real pattern (~1/distance) and spreading wider for red than blue. No sprites: a
    //    lamp makes long bright spikes in its own colour, a dim glint short faint ones, a long bright edge a smear of streaks.
    let ST = null, GH = null; const pre = GL ? 1 - GL.gl - GL.ha : 1;   // light left at each point after glare took its share
    if (C.star && C.star[1] > 0) {
      // A star filter is a finely etched glass: it diffracts a small, fixed share of ALL light into thin spikes. Only points
      // far brighter than their surroundings show them (a glint, a lamp, a dew drop catching the sun); on ordinary areas the
      // spikes of neighbouring points overlap into an even haze. So the source is each point's light ABOVE its local
      // surroundings, and every glint gets spikes whose length and brightness follow its own energy: many small sparkles,
      // a few big ones, none pasted. Built at half size so the spikes stay thin; colour only splits at the very tips.
      const blades = { star6: 6, star8: 8, cross4: 4 }[C.star[0]] || 6, dirs = blades % 2 ? blades : blades / 2, q = C.star[0] === "smudge" ? .34 : .5;
      const T = (typeof window !== "undefined" && window.__ST) || {}, thr = T.thr ?? C.starThr ?? 3, pkf = T.pk ?? 1;   // thr: a star needs light ~3x white or more (lamps, sun: tens-hundreds x; a screen's white rebuilt to ~2x: video test 6)
      // point-ness: how much brighter this point is than the BRIGHTEST spot on two rings around it. A lamp or glint stands
      // alone (passes); a letter on a screen, an edge or a bright line continues into the ring (fails), so text does not explode.
      const SUR = C.starEnergy ? E.blur(L, 45 * sc, null, .125) : null;   // the wide surroundings of every point
      const SURC = E.blur(E.run(`void main(){ o=vec4(min(texture(uA,vUv).rgb,vec3(1.)),1.); }`, { uA: L }, "tmp", .25), 45 * sc, null, .125);   // the same, capped at white: a lamp's own energy must not count as its surroundings
      const H0 = E.run(`uniform sampler2D uArea,uCm,uSur,uAreaW,uSurC; uniform float uPre,uThr,uR,uEn,uGl1,uGw,uGl; float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
          void main(){ vec3 e=texture(uA,vUv).rgb*uPre; float le=lum(e), ring=0.;
          for(int i=0;i<8;i++){ float a=float(i)*.785398; vec2 d=vec2(cos(a),sin(a))/uRes;
            ring=max(ring,lum(texture(uA,vUv+d*uR).rgb)); ring=max(ring,lum(texture(uA,vUv+d*uR*2.2).rgb)); }
          ring*=uPre; float pk=max(le-ring*1.05,0.)*smoothstep(0.,.4,le-uThr)*(1.-smoothstep(.04,.15,texture(uArea,vUv).r));   // not inside big bright areas (a lit screen, a window)
          { float sur0=lum(texture(uSurC,vUv).rgb), g1=0.;   // lens-glow test for every look: a real light is so bright the lens scatters a glow
            for(int i=0;i<8;i++){ float a=float(i)*.785398+.39; vec2 d=vec2(cos(a),sin(a))/uRes; g1+=min(lum(texture(uA,vUv+d*uGl1).rgb),1.); } g1/=8.;
            if(uEn<=0.) pk*=smoothstep(uGl*.4,uGl,g1-sur0); }   // around it, brighter than its wider surroundings; a screen icon or text has none (video test 6)
          if(uEn>0.){ float sur=lum(texture(uSur,vUv).rgb), r1=0., r2=0.;
            // Didyk et al. 2008 (surrounding slope + offset): a real light carries the phone lens's own glow, brighter than the
            // surroundings just outside it and falling off with distance; screen text or a lit edge drops straight to its background
            for(int i=0;i<8;i++){ float a=float(i)*.785398+.39; vec2 d=vec2(cos(a),sin(a))/uRes;
              r1+=min(lum(texture(uA,vUv+d*uGl1).rgb),1.); r2+=min(lum(texture(uA,vUv+d*uGl1*2.5).rgb),1.); } r1/=8.; r2/=8.;
            float glow=smoothstep(uGw*.4,uGw,r1-sur);   // uGw (C.glowMin): how much brighter than its surroundings a light's own glow must be; glints on fabric have none   // Didyk offset feature only: the slope test also rejected real lamps (their phone glow is wide and flat)
            pk=texture(uCm,vUv).r*smoothstep(0.,.4,le-uThr)*(1.-smoothstep(.08,.45,sur))*uEn*le*glow*(1.-smoothstep(.06,.2,texture(uAreaW,vUv).r))*(1.-smoothstep(.15,.4,texture(uArea,vUv).r)); }   // and not inside a big lit patch (a white window on his screen, video test 6)   // not on a screen or window: over a wide window a lamp is a speck, a lit screen still fills a big share (his video test 5: stars on monitor corners)   // clipped AND dark all around (at a wide scale)   // energy gate (dirty-lens rays): a lamp's recovered light is many times white, a lit wall or window stays near it,
                                          // so only the real lights pass, whatever their size on screen
          { vec3 w=texture(uA,vUv).rgb; float mx=max(w.r,max(w.g,w.b)); pk*=smoothstep(.85,.95,lum(w))*smoothstep(.3,.45,min(w.r,min(w.g,w.b))/max(mx,1e-3)); }   // a star needs a bright light that is whitish (even a sodium lamp keeps ~half its blue); a screen's green/blue tile is one colour (video test 6)
          o=vec4(e/max(le,1e-3)*pk/(1.+pk*.08),1.); }`, { uA: L, uArea: area, uPre: pre, uThr: thr, uR: (T.r ?? 3.5) * sc * q, uEn: C.starEnergy || 0, uCm: cm, uSur: SUR || SURC, uSurC: SURC, uAreaW: C.starEnergy ? E.blur(cm, 45 * sc, null, .25) : cm, uGl1: 12 * sc * q, uGw: C.glowMin ?? .15, uGl: C.glowLegacy ?? .1 }, "tmp", q);
      // crowding: a lone lamp or glint is one peak; a screen full of text is hundreds packed together. Where peaks crowd,
      // their spikes would overlap into a scribble (on real film they merge into a dull haze), so crowded peaks are dropped.
      const dens = E.blur(E.run(`void main(){ o=vec4(vec3(step(.02,dot(texture(uA,vUv).rgb,vec3(.3,.59,.11)))),1.); }`, { uA: H0 }, "tmp", q), 14 * sc, null, .25);
      // wide crowding (every look, both star systems): a screen or a lit sign is many light specks packed into one area (each
      // icon, line of text); a lamp is one lone speck. Over a 40 px window a lamp's own blob is a small share, a screen's
      // specks a big one, so packed specks make no stars (video test 6: stars on his dark-UI monitor in five looks)
      const densW = E.blur(E.run(`void main(){ o=vec4(vec3(step(.02,dot(texture(uA,vUv).rgb,vec3(.3,.59,.11)))),1.); }`, { uA: H0 }, "tmp", q), 40 * sc, null, .25);
      const H = E.run(`uniform sampler2D uDn,uDw; uniform float uCrowd,uCw; void main(){ o=vec4(texture(uA,vUv).rgb*(1.-smoothstep(uCrowd*.3,uCrowd,texture(uDn,vUv).r))*(1.-smoothstep(uCw*.4,uCw,texture(uDw,vUv).r)),1.); }`, { uA: H0, uDn: dens, uDw: densW, uCw: C.crowdW ?? .25, uCrowd: C.starEnergy ? 99 : (T.crowd ?? .06) }, "tmp", q);
      // One point per light: a phone clips a lamp to a flat white blob, but in the real scene its core is hundreds of times
      // brighter than its rim, so the visible spikes come from that core alone and are as thin as the etched lines make them.
      // Gather each blob's light (a small blur sums its area), keep only the brightest texel of each blob (a local maximum)
      // and give it the whole blob's energy: a bigger lamp = more energy = longer, brighter spikes, never wider ones.
      const Hs = E.blur(H, (C.starEnergy ? 8 : 2.5) * sc, null, q);   // energy mode: gather a whole lamp blob into its centre
      const H1 = E.run(`uniform float uMin; void main(){ vec3 c=texture(uA,vUv).rgb; float l=dot(c,vec3(.3,.59,.11)), m=0.;
          for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ if(x==0&&y==0) continue; m=max(m,dot(texture(uA,vUv+vec2(x,y)/uRes).rgb,vec3(.3,.59,.11))); }
          o=vec4(l>m&&l>uMin?c*9.:vec3(0),1.); }`, { uA: Hs, uMin: T.min ?? C.starMin ?? .12 }, "tmp", q);   // uMin: only a real light (a lamp, the sun, a glint) gathers enough; screen text and dim peaks make none   // x9: the 3x3-ish area the blur spread, put back into one texel
      // Fourier-optics stars (C.psf): the lens's own point-spread function, computed offline from a model of its aperture
      // and front-glass dirt (notes/psf/make_psf.py: PSF = |FFT(pupil x dirt)|^2 over 15 wavelengths), stamped on every
      // light. 1) a coarse grid finds the strongest light in each cell (position + the cell's total light), 2) every pixel
      // sums the PSF of the lights around it, each in its own colour, scaled by its light, turned slightly by its place in
      // the frame (each lamp crosses a different patch of the glass). Uneven, bunched, faint or missing rays come out of
      // the physics, not out of a list.
      const PSF = C.psf ? load(E, C.psf) : null; let PSFSUM = null;
      if (PSF) {
        const GX = E.w >= E.h ? 12 : 7, GY = E.w >= E.h ? 7 : 12;
        let gridUse = null;
        // each cell passes on ALL its light, placed at that light's centre, with its spread: no picking of a "best" lamp, no
        // thresholds. A lamp crossing a cell border splits smoothly between the two cells and both copies sit on the lamp, so
        // the sum never jumps (this is a coarse convolution: the established way, e.g. FFT bloom, is a full convolution)
        // a lit screen or window is rebuilt as above-white light like a lamp, but it is a big slab: over a wide window (45 px)
        // a lamp is a speck while a screen fills a large share, so light inside big bright areas makes no star (video test 5:
        // star-filter stars all over his monitor / inbox)
        const AREAW = E.blur(cm, 45 * sc, null, .25);
        const grid = E.run(`uniform vec2 uG,uSrc; uniform float uEs; uniform sampler2D uAw; void main(){ vec2 c0=floor(vUv*uG)/uG, cs=1./16./uG; float tot=0.; vec2 m1=vec2(0), m2=vec2(0); vec3 col=vec3(0);
            for(int j=0;j<16;j++) for(int i=0;i<16;i++){ vec2 uv=c0+(vec2(i,j)+.5)*cs; float l=dot(texture(uA,uv).rgb,vec3(.3,.59,.11))*(1.-smoothstep(.06,.2,texture(uAw,uv).r));
              tot+=l; m1+=uv*l; m2+=uv*uv*l; }
            vec2 cen=tot>0.?m1/tot:c0+.5/uG, vr=tot>0.?max(m2/tot-cen*cen,0.):vec2(0);
            float r=1.4*sqrt(vr.x*(uSrc.x/uSrc.y)*(uSrc.x/uSrc.y)+vr.y);   // spread of the cell's light (frame heights): a lamp is a dot, a screen is a slab
            o=vec4(cen,tot/256.*uSrc.x*uSrc.y/(uG.x*uG.y)*uEs,r); }`, { uA: H, uAw: AREAW, uG: [GX, GY], uSrc: [540, 540 * E.h / E.w], uEs: T.es ?? (C.psfGain || 60) }, "tmp", [GX, GY]);
        // hold: a steady lamp keeps a steady star. Each cell's lamp is compared with last frame's: the same lamp (moved under
        // ~2% of the frame) settles toward the new reading; a different or moved lamp is taken at once
        if (E.rt && !C.noHold) {
          if (!OPT._gridPrev || OPT._gridPrev.w !== GX || OPT._gridPrev.h !== GY || OPT._gridE !== E) { OPT._gridPrev = E.rt(GX, GY); OPT._gridE = E; OPT._gridFresh = true; }
          const held = E.run(`uniform sampler2D uPv; uniform float uFr; void main(){ vec4 a=texture(uA,vUv), b=texture(uPv,vUv);
              float same=(uFr<.5&&b.z>0.&&a.z>0.&&distance(a.xy,b.xy)<.02)?1.:0.;
              o=same>.5?vec4(mix(a.xy,b.xy,.6),mix(a.z,b.z,.7),mix(a.w,b.w,.7)):a; }`, { uA: grid, uPv: OPT._gridPrev, uFr: OPT._gridFresh ? 1 : 0 }, "tmp", [GX, GY]);
          E.run(`void main(){ o=texture(uA,vUv); }`, { uA: held }, OPT._gridPrev); OPT._gridFresh = false; gridUse = held;
        }
        PSFSUM = E.run(`uniform sampler2D uGr,uPsf,uH; uniform vec2 uG; uniform float uExt,uAsp,uCore,uVary;
            float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
            void main(){ vec3 acc=vec3(0);
              for(int j=0;j<12;j++){ if(float(j)>=uG.y) break; for(int i=0;i<12;i++){ if(float(i)>=uG.x) break;
                vec4 c=texelFetch(uGr,ivec2(i,j),0); if(c.z<=0.) continue;
                vec2 d=(vUv-c.xy)*vec2(uAsp,1.)/uExt; if(abs(d.x)>1.||abs(d.y)>1.) continue;
                float a=((c.x-.5)*.6+(c.y-.5)*.4)*uVary;   // smooth across the glass: a lamp drifting a pixel never spins its rays (a hash of the position did: flicker) d=mat2(cos(a),-sin(a),sin(a),cos(a))*d;   // a smudge differs across the glass (each lamp crosses its own patch); a filter's engraving is one fixed pattern (uVary 0)
                float pt=1.-smoothstep(.02,.06,c.w);   // measured on clipped blobs (bigger than the bulb itself): his PICT lamps of this size still show spikes   // Spencer et al. 1995 p.3 (Simpson 1953): sources much over 20 arcmin (~0.5% of a portrait frame's height) show no flare lines - their rays overlap into bloom. Clipped blobs read a little bigger than the lamp itself, hence the soft range
                if(pt<=0.) continue;   // rays only from point-like lights: on a big bright area (a screen, a window) a dirty lens's rays overlap into plain haze, which the glow stage already makes
                vec3 lin=pow(vec3(10.),texture(uPsf,d*.5+.5).rgb*7.-7.)*pt*smoothstep(1.,.55,length(d))*smoothstep(0.,uCore,length(d));   // the core and inner haze: the lamp itself + the look's own glow stage, already in the picture
                vec3 col=texture(uH,c.xy).rgb; col=col/max(dot(col,vec3(.3,.59,.11)),1e-4);
                acc+=lin*c.z*col; } }
              o=vec4(acc,1.); }`, { uGr: gridUse || grid, uPsf: PSF.t, uH: H, uG: [GX, GY], uExt: (C.star[2] || 170) / 1080 * 1.6, uAsp: E.w / E.h, uCore: C.psfCore ?? .25, uVary: C.psfVary ?? 1 }, "tmp", q);
      }
      const len = C.star[2] / 1080 * E.h * q;   // spike length in half-res texels
      let sum = PSFSUM;
      // "smudge": not a filter but a dirty / micro-scratched front lens (his PICT digicam clips): every grease streak or
      // scratch scatters light at right angles to itself, so the rays come at a few fixed, uneven angles with uneven
      // strength and length, the same for every lamp in the shot (the streaks are on the glass, not in the scene)
      // one-sided rays at uneven angles (a smear is not a straight line, and the lens barrel cuts part of each fan): some
      // bunched together, some alone; [angle in degrees, strength, length]
      const SMUDGE = [[8, 1, 1], [19, .5, .6], [27, .8, .85], [74, .45, .5], [101, .9, .9], [149, .35, .45], [163, .7, .75], [212, .55, .6], [236, 1, .95], [300, .4, .5], [331, .65, .7]]
        .map(([a, w, l]) => [a * Math.PI / 180, w, l]);
      const rays = C.star[0] === "smudge" ? SMUDGE : Array.from({ length: dirs }, (_, d) => [d * Math.PI / dirs + .35, 1, 1]);
      for (const [ang, wgt, lf] of (PSF ? [] : rays)) {
        const dir = [Math.cos(ang), Math.sin(ang)];
        // smudge: each lamp's light crosses its own patch of the front glass (the patch moves with the lamp's place in the
        // frame), so each lamp meets a different mix of streaks: this ray strong for one lamp, faint or missing for another
        const src = C.star[0] === "smudge" ? E.run(`uniform float uDi; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
            float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
            void main(){ float v=vn(vUv*vec2(3.,4.)+uDi*7.13); o=vec4(texture(uA,vUv).rgb*smoothstep(.3,.9,v)*1.6,1.); }`, { uA: H1, uDi: ang }, "tmp", q) : H1;
        let st = src, line = null;   // the sum of ever-longer streaks: a sharp bright core along the spike that fades like 1/distance
        for (const step of [1, 3, 9, 27, 81]) {
          if (step * 2 > len * lf) break;
          st = E.run(`uniform vec2 uD; uniform float uS,uOne; void main(){ vec3 acc=vec3(0); float ws=0.;
              for(int i=-3;i<=6;i++){ if(uOne<.5&&i>3) break; if(uOne>.5&&i<0) continue; float fi=float(i); float w=1./(1.+abs(fi)*1.1);
                vec2 o2=uD*fi*uS/uRes; acc.r+=texture(uA,vUv+o2*1.025).r*w; acc.g+=texture(uA,vUv+o2).g*w; acc.b+=texture(uA,vUv+o2*.975).b*w; ws+=w; }
              o=vec4(acc/ws,1.); }`, { uA: st, uD: dir, uS: step, uOne: C.star[0] === "smudge" ? 1 : 0 }, "tmp", q);
          line = line ? E.run(`void main(){ o=vec4(texture(uA,vUv).rgb+texture(uB,vUv).rgb,1.); }`, { uA: line, uB: st }, "tmp", q) : st;
        }
        sum = sum ? E.run(`uniform float uW; void main(){ o=vec4(texture(uA,vUv).rgb+texture(uB,vUv).rgb*uW,1.); }`, { uA: sum, uB: line, uW: wgt }, "tmp", q)
          : wgt === 1 ? line : E.run(`uniform float uW; void main(){ o=vec4(texture(uA,vUv).rgb*uW,1.); }`, { uA: line, uW: wgt }, "tmp", q);
      }
      // a ray is only seen while it is brighter than what lies behind it: faint tails vanish, so bright lamps get long rays
      // and dim ones short stubs (soft knee, not a hard cut)
      if (C.star[0] === "smudge" && !PSF) sum = E.blur(sum, 2 * sc, null, q);   // the camera's own low resolution softens the rays
      if (C.star[0] === "smudge" && !PSF) sum = E.run(`void main(){ vec3 c=texture(uA,vUv).rgb; float l=dot(c,vec3(.3,.59,.11)); o=vec4(c*smoothstep(.004,.03,l),1.); }`, { uA: sum }, "tmp", q);
      // the bright core of each glint blooms a little too (the filter's own scatter)
      const core = E.blur(H, 4 * sc, null, .5);
      sum = E.run(`uniform sampler2D uCo; void main(){ o=vec4(texture(uA,vUv).rgb+texture(uCo,vUv).rgb*1.5,1.); }`, { uA: sum, uCo: core }, "tmp", q);
      ST = { t: sum, k: C.star[1] * k * (T.k ?? 4) };
    }
    // 5b. lens ghosts: light from a bright source bounces between glass surfaces inside the lens and lands again as dimmer,
    //     defocused copies, all on the line from the source through the centre of the frame (mirrored, scaled), tinted by
    //     the coatings (anti-reflection coatings reflect a little green / magenta / amber). Each ghost = the image of the
    //     lights, scaled about the centre by its own factor and blurred by its own defocus.
    if (C.ghosts > 0) {
            // only compact, very bright sources (sun, glints, lamps) make visible ghosts: big bright areas are suppressed like for stars
      // (the star spikes count as bright area too: a light that throws long spikes is seen as a big bright patch)
      const stU = { uSt: ST && ST.t, uStr: ST ? ST.k : 0 };
      const gclip = E.blur(E.run(`uniform float uPre,uStr; uniform sampler2D uSt; void main(){ vec3 e=texture(uA,vUv).rgb*uPre+texture(uSt,vUv).rgb*uStr; o=vec4(vec3(step(1.3,dot(e,vec3(.3,.59,.11)))),1.); }`, { uA: L, uPre: pre, ...stU }, "tmp", .25), 30 * sc, null, .25);
      const src = E.run(`uniform sampler2D uClip,uSt; uniform float uPre,uStr; void main(){ vec3 e=texture(uA,vUv).rgb*uPre+texture(uSt,vUv).rgb*uStr; float l=dot(e,vec3(.3,.59,.11)); float area=texture(uClip,vUv).r;
          o=vec4(e/max(l,1e-3)*max(l-2.,0.)*clamp(1.-(area-.1)*3.,0.,1.),1.); }`, { uA: L, uClip: gclip, uPre: pre, ...stU }, "tmp", .25);
      const gh = E.run(`void main(){ vec2 c=vUv-.5; vec3 s=vec3(0);
          s+=texture(uA,.5-c*.55).rgb*vec3(.25,.9,.55)*.5;   s+=texture(uA,.5-c*1.25).rgb*vec3(.9,.35,.9)*.3;
          s+=texture(uA,.5+c*.42).rgb*vec3(1.,.7,.25)*.35;  s+=texture(uA,.5-c*2.1).rgb*vec3(.3,.6,1.)*.2;   s+=texture(uA,.5-c*.2).rgb*vec3(.8,1.,.5)*.6;
          o=vec4(s,1.); }`, { uA: src }, "tmp", .25);
      const ghB = E.blur(gh, 22 * sc, null, .25);   // ghosts are far out of focus: soft discs
      GH = { t: ghB, k: C.ghosts * k * .12 };
    }
    // glare, halo, star spikes and lens ghosts were built small; they are added here, inside the next full-size pass
    const LIGHT = `uniform sampler2D uG1,uG2,uG3,uH1,uH2,uSt,uGh,uMs; uniform float uGl,uHa,uStr,uGk,uMk,uGo,uCi; uniform vec3 uGw;
      vec3 light(vec2 uv){ vec3 e=texture(uA,uv).rgb;
        if(uGl+uHa>0.){ vec3 gl=texture(uG1,uv).rgb*uGw.x+texture(uG2,uv).rgb*uGw.y+texture(uG3,uv).rgb*uGw.z; vec3 ha=texture(uH1,uv).rgb*.6+texture(uH2,uv).rgb*.4;
          if(uGo>.5){ vec3 ov=max(e-1.,0.); e=e-ov*(uGl+uHa)+gl*uGl+ha*uHa; } else e=e*(1.-uGl-uHa)+gl*uGl+ha*uHa; }   // energy-conserving: a fraction of every pixel's light lands in the tail / halo
        if(uStr>0.) e+=texture(uSt,uv).rgb*uStr; if(uGk>0.) e+=texture(uGh,uv).rgb*uGk; if(uMk>0.) e=e*(1.-uMk*.15)+texture(uMs,uv).rgb*uMk;
        if(uCi>0.){ vec2 c=(uv-.5)*2.; float asp=uRes.y/uRes.x; float rn=length(vec2(c.x,c.y*asp))/(uCi*min(1.,asp)); e*=smoothstep(1.,.96,rn); }   // a circular fisheye: no glare or flare outside its image circle (no light lands there)
        return e; }`;
    // glare spread: a power law 1/theta^n built from three blurs (6, 24, 70 px). A Gaussian of width s stands for the
    // distances around s, so its weight is s^(2-n). Measured camera glare (Talvala et al. 2007) has a central lobe that
    // "falls off rapidly" and a very dim scene-wide wash: n ~ 2.7 (the old fixed .5/.3/.2 made a milky fog everywhere)
    const gn = C.glareN ?? 2.7, gw = [6, 24, 70].map(s => Math.pow(s, 2 - gn)), gws = gw[0] + gw[1] + gw[2];
    const lightU = { uCi: C.circ || 0, uGw: gw.map(v => v / gws), uG1: GL && GL.g1, uG2: GL && GL.g2, uG3: GL && GL.g3, uH1: GL && GL.h1, uH2: GL && GL.h2, uGo: GL ? GL.over : 0, uGl: GL ? GL.gl : 0, uHa: GL ? GL.ha : 0,
      uSt: ST && ST.t, uStr: ST ? ST.k : 0, uGh: GH && GH.t, uGk: GH ? GH.k : 0, uMs: MS && MS.t, uMk: MS ? MS.k : 0 };
    for (const n in lightU) if (lightU[n] === null || lightU[n] === false) lightU[n] = null;
    const addLight = () => (GL || ST || GH || MS) ? E.run(LIGHT + `void main(){ o=vec4(light(vUv),1.); }`, { uA: L, ...lightU }) : L;
    // 5a. instant film (Polaroid 600): the picture is a square in a white card (narrow margins at the sides and top, the wide
    //     chemical pod at the bottom). The scene is mapped into that square (centre crop) here, so everything after (grain,
    //     softness) happens inside the picture; the card itself is drawn in the finishing pass.
    if (C.pol > 0) L = E.run(`void main(){ vec2 px=gl_FragCoord.xy; float m=.055*uRes.x, pw=uRes.x-2.*m, ph=pw*.975, yb=uRes.y-m-ph;
        vec2 q=vec2((px.x-m)/pw,(px.y-yb)/ph); if(q.x<0.||q.x>1.||q.y<0.||q.y>1.){ o=vec4(0,0,0,1); return; }
        float s=min(uRes.x,uRes.y); vec2 uv=.5+(q-.5)*vec2(s/uRes.x,s/uRes.y); o=vec4(texture(uA,uv).rgb,1.); }`, { uA: L });
    // 5b. halation (CineStill-type film has no anti-halation backing): light bright enough to pass through the emulsion
    //     bounces off the film base and exposes the layers again from behind. The red-sensitive layer sits deepest, nearest
    //     the base, so the bounce lands mostly in red, a little in green: a tight red-orange ring around every lamp and sign.
    if (C.halat > 0) {
      const sur = E.blur(L, 34 * sc, null, .25);   // the surroundings of every point
      const hs = E.run(`uniform sampler2D uSur; void main(){ vec3 e=texture(uA,vUv).rgb; float m=max(e.r,max(e.g,e.b)); vec3 b=texture(uSur,vUv).rgb; float mb=max(b.r,max(b.g,b.b));
          float src=smoothstep(.5,1.,m)*smoothstep(1.6,3.2,m/(mb+.04));   // a light source: bright AND far brighter than what is around it (lit walls and paint are not)
          o=vec4(normalize(e+1e-4)*1.73*src*max(m,1.)*8.,1.); }`, { uA: L, uSur: sur }, "tmp", .5);   // the phone clipped the lamp: give it back the weight it has on film
      const h1 = E.blur(hs, 16 * sc, null, .5), h2 = E.blur(hs, 44 * sc, null, .5);
      L = E.run(`uniform sampler2D uH1,uH2; uniform float uK; void main(){ vec3 e=texture(uA,vUv).rgb;
          float h=dot(texture(uH1,vUv).rgb*.75+texture(uH2,vUv).rgb*.25,vec3(.4,.45,.15));
          o=vec4(e+vec3(1.,.1,.02)*h*uK,1.); }`, { uA: L, uH1: h1, uH2: h2, uK: C.halat * k * 1.6 });
    }
    // 6. sensor / film
    let y;
    if (C.sensor === "screen" || C.sensor === "ccd" || C.sensor === "analog" || C.sensor === "infrared" || C.sensor === "digicam") L = addLight();
    if (C.sensor === "screen") {
      // Re-photographing a screen, simulated as the actual setup:
      // 1. the scene is shown on an LCD: each screen pixel = R, G, B vertical stripes with a black matrix between them,
      //    the screen's own gamma and grey blacks;
      // 2. the screen sits at a small angle and tilt to the phone (a perspective warp), slightly out of focus (lens blur of the stripes);
      // 3. the phone sensor is a Bayer mosaic: each sensor pixel sees only red, green OR blue light, averaged over its area;
      // 4. the phone demosaics. Moiré is not drawn: it appears where the screen grid and the Bayer grid beat against each other.
      const pitch = (C.pitch || 5) * (E.h / 1080), rot = (C.rot ?? 1.2) * Math.PI / 180, tilt = C.tilt ?? .12;
      const ss = Math.min(1, 1100 / Math.max(E.w, E.h)), pitchS = (C.pitch || 5) * 1.0;
      const mos = E.run(`uniform float uPi,uRot,uTilt,uT,uFoc,uSub;
        vec3 screenAt(vec2 px){                                   // light leaving the screen at screen-space position px (in screen pixels)
          vec2 cell=floor(px), f=fract(px); vec2 uv=(cell+.5)*uPi/uRes;  // which screen pixel, and the image value it shows
          vec3 e=texture(uA,clamp(uv,0.,1.)).rgb; vec3 v=pow(e/(1.+e*.3)*1.25,vec3(1./2.2))*.92+.05;   // screen tone, grey blacks
          float sx=f.x*3.; vec3 stripe=vec3(smoothstep(.0,.3,sx)*smoothstep(1.,.7,sx), smoothstep(1.,1.3,sx)*smoothstep(2.,1.7,sx), smoothstep(2.,2.3,sx)*smoothstep(3.,2.7,sx))*3.;
          vec3 sub=mix(vec3(1.),stripe,uSub);                    // sub-pixel stripes: a faint texture, the pixel reads as one colour
          vec2 q=abs(f-.5)*2.; float ap=mix(.38,1.,1.-smoothstep(.66,.96,max(q.x,q.y*1.05)));   // light bleeds into the gaps; each pixel's lit area, dark gap on all four sides
          return v*sub*ap*1.3; }
        void main(){
          vec2 c=gl_FragCoord.xy-uRes*.5; float w=1.+uTilt*c.y/uRes.y;           // perspective: the screen leans away from the phone
          mat2 R=mat2(cos(uRot),-sin(uRot),sin(uRot),cos(uRot));
          vec3 acc=vec3(0);                                                       // integrate light over this sensor pixel + defocus spread
          for(int j=0;j<4;j++) for(int i=0;i<4;i++){ vec2 o2=(vec2(float(i),float(j))-1.5)/4.*(1.+uFoc*2.); vec2 q=R*((c+o2)*w)/uPi+uRes*.5/uPi; acc+=screenAt(q); }
          acc/=16.;
          float band=1.-.25*exp(-pow((fract(gl_FragCoord.y/uRes.y*.7-uT*.3)-.5)*9.,2.));   // rolling refresh band (shutter vs refresh)
          acc*=band;
          ivec2 b=ivec2(gl_FragCoord.xy)%2; float v= b.x==0&&b.y==0 ? acc.r : (b.x==1&&b.y==1 ? acc.b : acc.g);   // Bayer RGGB: one colour per sensor pixel
          o=vec4(v,v,v,1.); }`, { uA: L, uPi: pitchS, uRot: rot, uTilt: tilt, uT: t, uFoc: C.screenBlur ?? .3, uSub: C.screenSub ?? .3 }, "tmp", ss);
      // demosaic (bilinear, like a cheap phone pipeline), then the phone's tone curve and sharpening
      y = E.run(`float m(ivec2 p){ return texelFetch(uA,clamp(p,ivec2(0),ivec2(uRes)-1),0).r; }
        void main(){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 b=p%2; float c=m(p), n=(m(p+ivec2(0,1))+m(p-ivec2(0,1))+m(p+ivec2(1,0))+m(p-ivec2(1,0)))*.25,
          d=(m(p+ivec2(1,1))+m(p-ivec2(1,1))+m(p+ivec2(1,-1))+m(p-ivec2(1,-1)))*.25, h=(m(p+ivec2(1,0))+m(p-ivec2(1,0)))*.5, v=(m(p+ivec2(0,1))+m(p-ivec2(0,1)))*.5;
          vec3 rgb; if(b.x==0&&b.y==0) rgb=vec3(c,n,d); else if(b.x==1&&b.y==1) rgb=vec3(d,n,c); else if(b.y==0) rgb=vec3(h,c,v); else rgb=vec3(v,c,h);
          rgb=rgb*vec3(.92,1.,1.12); o=vec4(clamp(rgb,0.,1.),1.); }`, { uA: mos }, "tmp", ss);
      const yb = E.blur(y, 1.2 * sc); y = E.run(`uniform sampler2D uBl; void main(){ vec3 a=texture(uA,vUv).rgb; o=vec4(a+(a-texture(uBl,vUv).rgb)*.7,1.); }`, { uA: y, uBl: yb });
    } else if (C.sensor === "infrared") {
      // colour infrared film (Kodak Aerochrome): the three layers record green, red and near-infrared (a yellow filter on the
      // lens removes blue) and print as blue, green and red. The camera has no infrared, so each surface's infrared reflectance
      // is estimated from its colour: leaves (chlorophyll: green above red) reflect several times their green in infrared, so
      // they print red-pink; blue sky scatters little infrared, so it prints deep blue; stone, brick, skin and most paints
      // reflect about as much infrared as red. The infrared layer is ~1.5 stops slower (balanced by daylight's strong infrared).
      y = E.run(ENC + `uniform float uVeg; void main(){ vec3 c=max(texture(uA,vUv).rgb,0.);
          float lum=dot(c,vec3(.3,.59,.11))+.003;
          float chl=clamp((c.g-c.r)/(c.g+c.r+.01),0.,1.)*smoothstep(-.02,.05,(c.g-c.b*.9)/lum);   // chlorophyll signature
          float veg=smoothstep(.02,.2,chl), sky=smoothstep(.08,.35,(c.b-c.r)/(c.b+c.r+.01));
          float warm=smoothstep(.1,.5,(c.r-c.g)/(c.r+c.g+.01));            // iron-oxide reds (brick, earth, rust) reflect strongly in infrared
          float skin=smoothstep(.14,.3,(c.r-c.g)/(c.r+c.g+.01))*(1.-smoothstep(.38,.55,abs(c.g-c.b)/(c.g+c.b+.01)))*smoothstep(-.05,.02,(c.g-c.b)/(c.g+c.b+.01))*smoothstep(.04,.14,lum)*(1.-veg);   // skin under any light: red well above green, lit (dark hair stays out)   // skin: red well above green, green and blue about equal (hair and brick have green clearly above blue)   // skin reflects ~1.3x its red in near-infrared: on the film it goes pale, never olive
          float nir=c.r*(1.+.35*warm+.35*skin)*mix(1.,.3,sky)+veg*c.g*uVeg;           // a grey stays grey (infrared ~ red for neutral surfaces)
          vec3 f=vec3(nir,c.r,c.g);                                              // IR -> red, red -> green, green -> blue
          f=f/(1.+f*.2)*1.2; vec3 s=enc(clamp(f,0.,1.));
          s=s*s*(3.-2.*s)*.35+s*.65;                                            // slide film: steep, saturated
          float m=dot(s,vec3(.3,.59,.11)); s=clamp(mix(vec3(m),s,mix(1.25,.45,skin)),0.,1.);   // skin prints pale and waxy (strong near-infrared, little dye): no saturated yellow faces
          s=mix(s,s*.85+.15,skin*.5);
          o=vec4(s,1.); }`, { uA: L, uVeg: 3.5 * (C.veg ?? 1), uInv: curveInv(E), uCmax: CMAX });
    } else if (C.sensor === "analog") {
      // analog FPV link, simulated as the real signal chain and fitted to DVR footage (see notes/LEARNINGS.md, "analog"):
      //  camera (NTSC) -> composite video: brightness + colour on a 3.58 MHz carrier whose phase flips every line
      //  -> FM transmitter (~1 MHz deviation, no pre-emphasis) -> receiver noise at the current carrier-to-noise ratio
      //  -> phase-difference demodulator, arg(z[n] * conj(z[n-1])) (noise written relative to the carrier, so every sample
      //     needs only its neighbours: parallel on the GPU) -> decoder: brightness through 7 MHz, colour demodulated and
      //     low-passed to 1.6 MHz, colour gain -> the goggles' DVR: one 240-line field stretched to the screen.
      // Everything the eye reads as "analog" comes out of this by itself: tall thin brightness streaks at the colour
      // carrier frequency, coloured blobs, clicks near the FM threshold, colour drifting and snow as the signal sinks.
      const rf = analogLink(t, C.range ?? .5, C.breakups, C.fadeK, C.fadeRho); if (C.cnrFix != null) { rf.cnr = C.cnrFix; rf.kill = 1; rf.lost = 0; rf.jit = 0; }   // cnrFix: tests only
      const asp = E.w / E.h;   // the C03 makes a 4:3 picture (240 lines a field, 1204 samples a line); a phone frame shows a crop of it,
      // blown up to fill the screen the way a DVR clip is cropped for a reel: in portrait ~240 lines over the whole height (thick,
      // visible scan lines, dot crawl and streaks at their real size), in landscape fewer lines and the full line width
      let LN = C.lines ?? (C.dvrFull && E.w / E.h < 1 ? 320 : 240), NL = Math.round(asp < 4 / 3 ? LN : LN * (4 / 3) / asp), NS = Math.round(asp < 4 / 3 ? 1204 * asp / (4 / 3) : 1204), BL = asp < 4 / 3 ? 0 : .012; if (C.partH) { NL = Math.max(8, Math.round(240 * C.partH)); NS = Math.max(24, Math.round(1204 * C.partW)); BL = 0; }   // part: this is only a piece of the camera's picture (one thing in a shot), so it gets only that many of its lines and samples
                 // lines per field over this frame; samples per line (28.6 MHz x 42 us)
      const lk = rf.kill, cnr = Math.pow(10, rf.cnr / 10);
      const c03 = C.lut ? load(E, C.lut) : null;   // the C03's own tone and colour (measured from clean DVR frames: bright flat WDR, warm, saturated)
      // the camera's auto exposure: the C03 meters the whole frame and raises its gain in the dark (AGC). More gain = lifted,
      // muddy blacks, flatter tones and much more noise, strongest in colour (the purple-green speckle of dusk DVR footage)
      const avg = E.blur(L, 260 * sc, null, 1 / 16);
      const cam = E.run(ENC + `uniform float uFmHasLut,uAnT,uAnG,uAeT,uAeK,uWb; uniform vec2 uFmN; uniform sampler2D uLut,uAvg;
        float nh(vec2 p){ vec3 q=fract(vec3(mod(floor(p),4096.).xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        vec3 lut(vec3 c){ c=clamp(c,0.,1.)*31.; float b=floor(c.b), f=c.b-b; vec2 p0=vec2((b*32.+c.r+.5)/1024.,(c.g+.5)/32.), p1=p0+vec2(32./1024.,0.);
          return mix(texture(uLut,p0).rgb,texture(uLut,min(p1,vec2(1.))).rgb,f); }
        float uAg; vec3 uK;
        vec3 px(vec2 uv){ vec2 h=.5/vec2(720.,uFmN.y*2.);                                    // the C03 sensor: ~720 x 480 photosites, each averages
          vec3 a=texture(uA,uv+vec2(-h.x,-h.y)).rgb+texture(uA,uv+vec2(h.x,-h.y)).rgb+texture(uA,uv+vec2(-h.x,h.y)).rgb+texture(uA,uv+h).rgb;   // the light over its own area
          return enc(clamp(a*.25*uAg*uK,0.,1.)); }
        void main(){ float ym=0.; vec3 am=vec3(0); for(int i=0;i<3;i++) for(int j=0;j<3;j++){ vec3 a=texture(uAvg,vec2(.2+.3*float(i),.2+.3*float(j))).rgb; ym+=dot(a,vec3(.299,.587,.114)); am+=a; } ym/=9.; am/=9.;
          // the C03's own auto exposure + auto white balance (his indoor DVR clips VIDE0017/0034/0061: rooms come out bright,
          // mean 116-152 of 255, whites 190-232, and neutral, red-blue -7..+6, whatever the room's light): exposure pulls the
          // scene's mean toward a fixed target, white balance pulls its average colour toward grey (grey-world, partial)
          float ae=clamp(pow(uAeT/(ym+.003),uAeK),.8,3.); vec3 wb=mix(vec3(1.),vec3(dot(am,vec3(.299,.587,.114)))/max(am,vec3(1e-4)),uWb);
          uK=ae*wb/max(dot(wb,vec3(.299,.587,.114)),1e-3);
          float gk=uAnG>=0.?uAnG:clamp((.16/(ym+.004)-1.)/4.,0.,1.); uAg=1.+gk*.3;                           // gain above unity, 0..1
          vec2 uv=vUv; vec3 c=px(uv);
          vec2 d1=vec2(3./uFmN.x,0.), d2=vec2(0.,1./uFmN.y); vec3 nb=(px(uv+d1)+px(uv-d1)+px(uv+d2)+px(uv-d2))*.25;
          c=c+vec3(dot(c-nb,vec3(.299,.587,.114)))*4.2;   // edge enhancement on brightness only (camera DSPs' aperture correction works on Y; sharpening RGB turned grain into colour speckle)                                                                 // the C03's hard sharpening (outlines ~1-2 DVR pixels)
          if(uFmHasLut>.5){ c=lut(clamp(c,0.,1.)); float m=dot(c,vec3(.299,.587,.114)); c=m+(c-m)/1.5; }   // camera colour; /1.5: the decoder's colour gain gives it back
          c=min(c*1.06,1.); c=mix(c,vec3(1.),smoothstep(.93,.98,max(c.r,max(c.g,c.b))));  // a saturated photosite reads full white in every channel (his clips blow 0.4-3% of the frame to 255)
                                                                      // white level: bright skies and lamps clip
          float Y=dot(c,vec3(.299,.587,.114)); vec2 uvc=vec2(.493*(c.b-Y),.877*(c.r-Y));
          Y=mix(Y,.3+(Y-.4)*.42,gk); uvc*=mix(1.,.52,gk); uvc+=vec2(-.012,.01)*gk;
          // tone and colour fitted to 378 scene frames of his own C03 DVR clips (vids for isaac, 55 clips): deep shadows
          // (5% of pixels below 54/255, median 126, 95% below 212) and stronger colour than the night-only fit gave
          { float a=clamp(Y,0.,1.); Y = a<.408 ? a*.52 : a<.588 ? .212+(a-.408)*1.567 : a<.867 ? .494+(a-.588)*1.208 : .831+(a-.867)*1.12; }
          uvc=uvc*.65+vec2(-.003,-.004);   // refit on his 13 DVR clips Dec 20 (day sat ~40, indoor 20-59)                                                   // slight green cast of his C03 (green above red+blue)   // fitted to the C03's night DVR: WDR squeezes the whole frame into a narrow, lifted band (5-95% of pixels: 44-121 of 255), washed olive colour   // the noise floor of a gained-up CCD-style sensor: brown-green blacks                                                // AGC: lifted blacks, flatter tones
          vec2 cell=vec2(floor(gl_FragCoord.x/2.),gl_FragCoord.y)+uAnT*vec2(17.,29.);
          Y+=(nh(gl_FragCoord.xy+uAnT*13.)-.5)*(.006+.035*gk);                              // sensor noise grows with the gain
          uvc+=(vec2(nh(cell),nh(cell+71.))-.5)*.035*gk;                                    // colour noise: the camera's weak chroma at high gain
          o=vec4(Y,uvc,1.); }`,
        { uA: L, uAvg: avg, uAnT: Math.floor(t * 30) % 512, uAnG: OPT.sceneEV == null ? -1 : Math.min(1, Math.max(0, (8 - OPT.sceneEV) / 5)), uInv: curveInv(E), uCmax: CMAX, uAeT: C.aeTarget ?? .5, uAeK: C.aeK ?? .9, uWb: C.awb ?? .6, uFmN: [NS, NL], uLut: c03 ? c03.t : null, uFmHasLut: c03 ? 1 : 0 }, "tmp", [NS, NL]);
      // 2. the camera's composite encoder (brightness notched at the colour carrier, so fine detail is not read as colour),
      //    the FM link, receiver noise, the demodulator
      let link = E.run(`uniform float uFmVar,uFmF,uFmJit,uBl; uniform vec2 uFmN;
        float hs(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
        vec2 g2(float n,float l){ float a=max(hs(vec3(n,l,uFmF)),1e-6), b=hs(vec3(n,l,uFmF+5.)); return sqrt(-2.*log(a))*vec2(cos(6.2832*b),sin(6.2832*b)); }
        vec2 vn(float n,float l){ return g2(n,l)*sqrt(uFmVar*.5); }     // receiver noise, flat across the IF band (matched to the footage)
        float comp(float n,float l){ if(n<uFmN.x*uBl||n>=uFmN.x||l<1.) return 0.;   // outside the line: blanking (black)
          float y=(l+.5)/uFmN.y, dx=1./uFmN.x; vec3 c=texture(uA,vec2((n+.5)*dx,y)).rgb; float bp=0.;
          for(int k=-6;k<=6;k++){ float fk=float(k); bp+=texture(uA,vec2((n+fk+.5)*dx,y)).r*(cos(.786*fk)-.06184)*(.5+.5*cos(3.14159*fk/7.)); }   // the carrier band of the brightness (zero at DC)
          float w=6.2832*3.579545/28.6*n+3.14159*(l+uFmF);
          return c.r-bp/3.5006+c.g*sin(w)+c.b*cos(w); }                                    // notch (unit gain at the carrier) + colour on the carrier
        void main(){ float l=floor(vUv.y*uFmN.y), n=floor(vUv.x*uFmN.x);
          float sl=(hs(vec3(floor(l/5.),uFmF,3.))-.5)*uFmJit+step(.985,hs(vec3(l,uFmF,4.)))*(hs(vec3(l,uFmF,6.))-.5)*uFmJit*6.;   // line sync slips
          float nn=n+floor(sl); float k=6.2832*1./28.6;
          float dphi=k*(comp(nn,l)*2.-1.);
          vec2 z1=vec2(1,0)+vn(n,l), z0=vec2(1,0)+vn(n-1.,l);
          vec2 pr=vec2(z1.x*z0.x+z1.y*z0.y, z1.y*z0.x-z1.x*z0.y);                      // z[n] * conj(z[n-1])
          float vid=((dphi+atan(pr.y,pr.x))/k+1.)*.5, clean=(dphi/k+1.)*.5;
          o=vec4(vid,clean,0,1); }`, { uA: cam, uFmVar: (28.6 / 16.5) / cnr, uFmF: rf.frame, uFmN: [NS, NL], uFmJit: rf.jit * 2, uBl: BL }, "tmp", [NS, NL]);
      // pre-emphasis in the camera/VTX + de-emphasis in the goggles (BetaFPV's block diagrams: camera -> pre-emphasis -> RTC6705).
      // The two cancel for the picture; the noise picked up on the way only meets the de-emphasis, which cuts its high
      // frequencies (FM noise rises with frequency), so far less noise lands in the colour band and fine grain.
      // noise' = lowpass(noise) + r * (noise - lowpass(noise)); lowpass ~1.5 MHz (sigma 2 samples at 22.9 MS/s); r = C.deemph
      if (C.deemph !== 0) link = E.run(`uniform float uR; void main(){ float dx=1./uRes.x; float lp=0., w=0.;
          for(int i=-6;i<=6;i++){ float fi=float(i), g=exp(-.5*fi*fi/4.); vec2 t=texture(uA,vUv+vec2(fi*dx,0.)).rg; lp+=g*(t.r-t.g); w+=g; }
          vec2 c=texture(uA,vUv).rg; float n=c.r-c.g; lp/=w; o=vec4(c.g+lp+uR*(n-lp),0,0,1); }`, { uA: link, uR: C.deemph ?? .2 }, "tmp", [NS, NL]);
      y = E.run(`uniform vec2 uFmN; uniform float uFmF,uFmKill,uFmCg,uFmYc;
        void main(){ float l=floor(vUv.y*uFmN.y), n0=floor(vUv.x*uFmN.x); float dx=1./uFmN.x;
          float Y=0., wy=0.; vec2 C=vec2(0); float wc=0.;
          // comb decoder (as in goggle decoder chips): the colour carrier flips phase every line, so half the difference of two
          // lines is the colour and half their sum is clean brightness. Picture detail is the same on neighbouring lines and
          // separates cleanly (no rainbows on real detail); receiver noise is not, so it still leaks into brightness (the streaks).
          float dy=1./uFmN.y, Dl=0., wl=0.;
          for(int i=-14;i<=14;i++){ float fi=float(i); vec2 q=vec2((n0+fi+.5)*dx,vUv.y); float v=texture(uA,q).r, vp=texture(uA,q-vec2(0.,dy)).r, d=(v-vp)*.5;
            float h=fi==0.?1.:sin(3.14159*fi*uFmYc)/(3.14159*fi*uFmYc); h*=.5+.5*cos(3.14159*fi/15.); Y+=(v-d)*h; wy+=h;          // brightness: sharp cut near 5 MHz
            float hl=fi==0.?1.:sin(3.14159*fi*.17)/(3.14159*fi*.17); hl*=.5+.5*cos(3.14159*fi/15.); Dl+=d*hl; wl+=hl;               // the vertical-detail part of the difference (below the colour band) is brightness, give it back
            float w=6.2832*3.579545/28.6*(n0+fi)+3.14159*(l+uFmF); float hc=.5+.5*cos(3.14159*fi/15.);
            C+=d*vec2(sin(w),cos(w))*hc; wc+=hc; }
          Y=Y/wy+Dl/wl; C=C/wc*2.*uFmCg*uFmKill;
          vec3 rgb=vec3(Y+C.y/.877, Y-.299/.587*C.y/.877-.114/.587*C.x/.493, Y+C.x/.493);
          o=vec4(clamp(rgb,0.,1.),1.); }`, { uA: link, uFmN: [NS, NL], uFmF: rf.frame, uFmKill: lk, uFmCg: 1.5, uFmYc: C.yc ?? .78 }, "tmp", [NS, NL]);
      // the goggles' DVR stores one field and blends neighbouring lines when it stretches it to the frame (measured: noise holds over ~2 lines)
      y = E.run(`void main(){ vec2 d=vec2(0,1./uRes.y); o=vec4(texture(uA,vUv-d).rgb*.12+texture(uA,vUv).rgb*.76+texture(uA,vUv+d).rgb*.12,1.); }`, { uA: y }, "tmp", [NS, NL]);
      if (rf.lost > 0) y = E.run(`uniform float uFmLost,uFmF; float hs(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
          void main(){ vec3 c=texture(uA,vUv).rgb; float ln=floor(vUv.y*uRes.y); float L=2.+10.*hs(vec3(ln,uFmF,29.));
            float sn=smoothstep(.35,.65,hs(vec3(floor(vUv.x*uRes.x/L),ln,uFmF+23.))); o=vec4(mix(c,vec3(sn*.85)+dot(c,vec3(.3,.59,.11))*.3,uFmLost),1.); }`,
          { uA: y, uFmLost: rf.lost, uFmF: rf.frame }, "tmp", [NS, NL]);
      // the goggles' DVR: Motion-JPEG 640x480 (the field line-doubled), colour 4:2:2, standard tables x2 in almost every
      // frame (read from his VIDE00xx.AVI files: 2.0 in 2,600 of 2,900 sampled frames). Portrait: a crop of that frame.
      if (C.dvr !== 0) { const r16 = v => Math.max(16, Math.round(v / 16) * 16), asp2 = E.w / E.h;
        const full = C.dvrFull && asp2 < 1;   // portrait with the whole sensor frame turned upright (480x640) instead of a 360-wide crop of a landscape frame
        let W1 = full ? r16(480 * Math.min(1, asp2 / .75)) : r16(asp2 < 4 / 3 ? 640 * asp2 / (4 / 3) : 640), H1 = full ? r16(480 / Math.max(asp2, .75 * (480 / 640)) ) : r16(asp2 < 4 / 3 ? 480 : 480 * (4 / 3) / asp2); if (C.partH) { W1 = r16(640 * C.partW); H1 = r16(480 * C.partH); }
        // each field line written twice (line doubling, as the DVR does)
        // the goggle decoder's colour output filter (as in ntsc-rs: I to 1.3 MHz, Q to 0.6 MHz; decoder chips low-pass both
        // colour channels after demodulation): receiver noise that lands in the colour band is smoothed into faint smears
        // instead of per-pixel colour speckle (his room DVR clips: colour speckle 0.3-0.4, brightness grain 1.4-5)
        const yc = E.run(`uniform float uNL,uCs,uCo; void main(){ float v=(floor(vUv.y*uNL)+.5)/uNL; vec3 c=texture(uA,vec2(vUv.x,v)).rgb; float Y=dot(c,vec3(.299,.587,.114));
            vec2 C=vec2(0); float w=0.; for(int i=-8;i<=8;i++){ float fi=float(i), g=exp(-.5*fi*fi/9.); for(int j=0;j<2;j++){ vec3 q=texture(uA,vec2(vUv.x+fi*uCs,v-float(j)/uNL)).rgb; float qy=dot(q,vec3(.299,.587,.114)); C+=g*vec2(.564*(q.b-qy),.713*(q.r-qy)); w+=g; } }   // j: the PAL delay line averages the colour of two neighbouring lines
            C/=w; float m=length(C); C*=smoothstep(uCo*.5,uCo*1.5,m);   // chroma coring: decoder chips zero colour below a small threshold, so noise on greys vanishes and real colours pass
            o=vec4(Y,C+.5,1.); }`, { uA: y, uNL: NL, uCs: (C.chromaLP ?? 1) / NS, uCo: C.coring ?? .02 }, "tmp", [W1, H1]);
        y = mjpeg(E, yc, W1, H1, [2, 1], null, C.dvrQ ?? 2); }
    } else if (C.sensor === "ccd") {
      // CCD: overexposed charge spills along its whole column while the sensor is read out (the spill saturates: a lit
      // strip light gave eight solid white bars, audit 2026-12-20)
      const col = E.run(`uniform float uT; void main(){ float s=0.; for(int i=0;i<48;i++){ vec3 c=texture(uA,vec2(vUv.x,(float(i)+.5)/48.)).rgb; s=max(s,dot(c,vec3(.3,.59,.11))); } o=vec4(max(s-uT,0.)/uT,0,0,1); }`, { uA: L, uT: C.smearThr ?? 15 }, "tmp", .25);
      const bl = E.blur(L, 3 * sc, null, .5);   // only used to find overexposed areas: half size is plenty
      y = E.run(ENC + `uniform sampler2D uCol,uBl; uniform float uSm; void main(){ vec3 e=texture(uA,vUv).rgb*1.35;
          float over=max(dot(texture(uBl,vUv).rgb,vec3(.3,.59,.11))-1.5,0.);
          e+=(1.-exp(-texture(uCol,vec2(vUv.x,.5)).r*9.))*uSm*.25*vec3(1.,.9,.9)+over*1.2+over*vec3(.7,0.,1.)*.5;
          e*=vec3(.93,1.,1.06); vec3 s=enc(clamp(e,0.,1.)); o=vec4(s,1.); }`, { uA: L, uCol: col, uBl: bl, uSm: (C.smear || 1) * k, uInv: curveInv(E), uCmax: CMAX });
      // in-camera sharpening (the white halos of early digicams), the blur read directly from 4 neighbours, + chroma at half resolution
      y = E.run(`uniform float uR; void main(){ vec3 a=texture(uA,vUv).rgb; vec2 d=vec2(uR)/uRes;
          vec3 b=(texture(uA,vUv+d).rgb+texture(uA,vUv-d).rgb+texture(uA,vUv+vec2(d.x,-d.y)).rgb+texture(uA,vUv+vec2(-d.x,d.y)).rgb)*.25; vec3 s=a+(a-b)*.9;
          vec2 q=(floor(vUv*uRes/2.)+.5)*2./uRes; vec3 c=texture(uA,q).rgb; float Y=dot(s,vec3(.299,.587,.114)), Yc=dot(c,vec3(.299,.587,.114));
          o=vec4(clamp(vec3(Y)+(c-Yc),0.,1.),1.); }`, { uA: y, uR: 1.5 * sc });
    } else if (C.sensor === "digicam") {
      // 2000s compact digital camera in movie mode, rebuilt on the degradation chain used to synthesise real old-camera footage
      // (blur, downsample, sensor noise, JPEG: Real-ESRGAN, Wang et al. 2021; Poisson shot + Gaussian read noise in linear light
      // before the camera's processing: Brooks et al. 2019), with numbers read from his own PICT00xx.AVI files:
      //   720x480 Motion-JPEG at 25 fps, colour stored 4:2:0, quantisation = the standard JPEG tables x 0.25..2.0 chosen per
      //   frame by rate control (~5 Mbit/s): busy frames get coarse tables. Fit on 760 of his frames (corr .86):
      //   scale ~ .5 below a detail of 10 (mean |laplacian| at 180x120, 0-255), then +.25 per unit, up to 2.
      // The picture is a crop of that 720x480 frame blown up to the phone frame, like his clips cut for a reel.
      const lt = C.lut ? load(E, C.lut) : null, asp = E.w / E.h, r16 = v => Math.max(16, Math.round(v / 16) * 16);
      const RW = (C.res || [720, 480])[0], RH = (C.res || [720, 480])[1], a0 = RW / RH > 1.6 ? 16 / 9 : 4 / 3;   // the camera's own frame (PICT 720x480 4:3, Legria 1920x1080 16:9)
      const W0 = r16(asp < a0 ? RW * asp / a0 : RW), H0 = r16(asp < a0 ? RH : RH * a0 / asp);
      const gain = OPT.sceneEV == null ? .3 : Math.min(1, Math.max(0, (9 - OPT.sceneEV) / 5));
      // 1. the CCD: each photosite averages the light over its own area, plus shot + read noise in linear light; then the
      //    camera's tone and colour (exposed a little hot: skies and lamps clip hard like his clips)
      // slow auto exposure (his PICT clips: brightness follows a change at ~0.5 levels a frame, the phone at once): the camera
      // meters the scene's average and moves its exposure a fraction of the way there each frame (C.aeLag), so a step in
      // light is first over/under-exposed, then settles (exposure set for the lagging average: gain = now / lagged)
      if (!aeD || aeD.E !== E) { aeD = { E, rt: E.rt(1, 1) }; aeFresh = true; }
      const avgD = E.blur(L, 260 * sc, null, 1 / 16);
      const aeNew = E.run(`uniform sampler2D uAeP; uniform float uFr,uK; void main(){ float m=0.;
          for(int i=0;i<3;i++) for(int j=0;j<3;j++) m+=dot(texture(uA,vec2(.2+.3*float(i),.2+.3*float(j))).rgb,vec3(.299,.587,.114)); m/=9.;
          float p=texelFetch(uAeP,ivec2(0),0).r; o=vec4(uFr>.5?m:mix(p,m,uK),m,0,1); }`, { uA: avgD, uAeP: aeD.rt, uFr: aeFresh ? 1 : 0, uK: C.aeLag ?? .08 }, "tmp", [1, 1]);
      E.run(`void main(){ o=texelFetch(uA,ivec2(0),0); }`, { uA: aeNew }, aeD.rt); aeFresh = false;
      const raw = E.run(ENC + `uniform sampler2D uLut,uAe; uniform float uHasLut,uT,uGain; uniform vec2 uN;
          float nh(vec2 p){ vec3 q=fract(vec3(mod(floor(p),4096.).xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
          vec3 lut(vec3 c){ c=clamp(c,0.,1.)*31.; float b=floor(c.b), f=c.b-b; vec2 p0=vec2((b*32.+c.r+.5)/1024.,(c.g+.5)/32.), p1=p0+vec2(32./1024.,0.);
            return mix(texture(uLut,p0).rgb,texture(uLut,min(p1,vec2(1.))).rgb,f); }
          float gs(vec2 p){ float a=max(nh(p),1e-5), b=nh(p+71.3); return sqrt(-2.*log(a))*cos(6.2832*b); }
          uniform float uBl,uNz,uNzN,uGk,uGr,uRd; void main(){ vec2 d=1./uN; vec3 c=vec3(0); float ws=0.;   // the cheap lens + anti-alias filter: a soft spot about uBl photosites wide
            for(int j=-3;j<=3;j++) for(int i=-3;i<=3;i++){ vec2 q=vec2(i,j)*.67; float w=exp(-dot(q,q)/(2.*uBl*uBl)); c+=w*texture(uA,vUv+q*d).rgb; ws+=w; } c/=ws;
            vec2 ae=texelFetch(uAe,ivec2(0),0).rg; c*=1.2*clamp(ae.g/max(ae.r,1e-4),.5,2.); vec2 f=gl_FragCoord.xy+uT*vec2(13.,7.);
            vec3 sd=mix(uNz,uNzN,uGain)*sqrt(c*(.00008+uGk*uGain)+pow(uRd+uGr*uGain,2.));   // night terms fitted to his PICT night frames (very clean: flat-area noise ~0.7)   // daylight: the camera's own noise reduction leaves very little                    // shot (grows with the light) + read noise, more at high gain
            c+=sd*vec3(gs(f),gs(f+19.),gs(f+37.));
            float sat=smoothstep(.93,.99,dot(c,vec3(.299,.587,.114)));   // a photosite well full of LIGHT (all colours), not one channel: a blue screen panel at B .94 went solid white (video test 6)
             c=enc(clamp(c,0.,1.)); c=uHasLut>.5?lut(c):c; o=vec4(mix(c,vec3(1.),sat),1.); }`,   // a saturated photosite reads full white (his PICT lamps: cores 0.99 out to 4 px; the colour table alone stopped at ~0.9)
        { uA: L, uAe: aeNew, uN: [W0, H0], uLut: lt ? lt.t : null, uHasLut: lt ? 1 : 0, uT: Math.floor(t * 25) % 211, uGain: gain, uBl: C.lensBlur ?? 1.0, uNz: C.noiseK ?? 3.5, uNzN: C.noiseNight ?? .8, uGk: C.gainShot ?? .0002, uGr: C.gainRead ?? .0006, uRd: C.readNoise ?? .0002, uInv: curveInv(E), uCmax: CMAX }, "tmp", [W0, H0]);
      // 2. in-camera sharpening (light halos on edges), then brightness + colour (YCbCr); high gain drains the colour
      const ycc = E.run(`uniform float uGain,uSh,uCd; void main(){ ivec2 p=ivec2(gl_FragCoord.xy), m=ivec2(uRes)-1; vec3 a=texelFetch(uA,p,0).rgb;
          vec3 b=(texelFetch(uA,clamp(p+ivec2(1,0),ivec2(0),m),0).rgb+texelFetch(uA,clamp(p-ivec2(1,0),ivec2(0),m),0).rgb+texelFetch(uA,clamp(p+ivec2(0,1),ivec2(0),m),0).rgb+texelFetch(uA,clamp(p-ivec2(0,1),ivec2(0),m),0).rgb)*.25;
          vec3 c=a+(a-b)*(uSh); float Y=dot(c,vec3(.299,.587,.114)); vec2 cc=vec2(.564*(c.b-Y),.713*(c.r-Y))*mix(1.,uCd,uGain);   // his PICT: saturation 51 by day, 41 at night (fitted)
          o=vec4(Y,cc+.5,1.); }`, { uA: raw, uGain: gain, uSh: C.sharpen ?? 1.4, uCd: C.nightColour ?? .6 }, "tmp", [W0, H0]);
      // 4. how busy the frame is (decides the compression, as the camera's rate control did)
      const det = E.run(`void main(){ vec2 d=1./uRes; float c=texture(uA,vUv).r; float l=4.*c-texture(uA,vUv+vec2(d.x,0)).r-texture(uA,vUv-vec2(d.x,0)).r-texture(uA,vUv+vec2(0,d.y)).r-texture(uA,vUv-vec2(0,d.y)).r;
          o=vec4(abs(l)*255.,0,0,1); }`, { uA: ycc }, "tmp", [W0 / 4, H0 / 4]);
      // 5. Motion-JPEG as in his files: colour 4:2:0, 8x8 DCT, standard tables x the rate-control scale, decode
      y = mjpeg(E, ycc, W0, H0, [2, 2], det, C.jpegFix || 0);
    } else if (C.sensor === "cctv") {
      // security camera in night mode: the IR-cut filter flips out and a ring of 850 nm LEDs around the lens lights the scene.
      // That light falls off with the square of distance (near things glare, the back of the room is black); skin, fabric and
      // leaves reflect near-infrared strongly and go pale; the sensor is read as black and white. Then the recorder: H.264 at a
      // low bitrate (detail inside 8x8 blocks averaged away, edges kept), and the camera's own date/time stamp.
      const D = typeof DEPTH !== "undefined" ? DEPTH.tex : null;
      const Dr = D ? refineDepth(E, L, D, DEPTH.crop, sc) : null;
      const ir = E.run(`uniform sampler2D uD; uniform float uHasD; void main(){ vec3 c=max(texture(uA,vUv).rgb,0.); float lum=dot(c,vec3(.3,.59,.11));
          float chl=clamp((c.g-c.r)/(c.g+c.r+.01),0.,1.); float refl=clamp(c.r*1.1+chl*c.g*2.+lum*.4,0.,1.6);   // near-infrared reflectance
          float v=uHasD>.5?texture(uD,vUv).r:clamp(1.1-vUv.y*.9,0.,1.)*.7+.15; float dist=1./(v*.92+.08);
          vec2 q=vUv-.5; float beam=exp(-dot(q,q)*3.);                                 // the LED ring's beam: strongest in the middle
          float e=refl*beam*4./(dist*dist)+lum*.12;                                   // IR light + a little ambient (the camera runs high gain)
          e=e/(1.+e); o=vec4(vec3(pow(e,.8)),1.); }`, { uA: L, uD: Dr, uHasD: Dr ? 1 : 0 }, "tmp", .5);
      // the camera: a 720-wide sensor read at high gain (noise per sensor pixel, not per screen pixel), then H.264 at a low
      // bitrate: block transform + coarse quantisation, and H.264's in-loop deblocking filter, which is part of every decoder,
      // smooths the block edges (so the result is smeary and soft, not a grid of flat squares; the old flat 16x16 blocks looked
      // gimmicky). Shown on the phone blown up from that resolution.
      const r16c = v => Math.max(16, Math.round(v / 16) * 16), CW = r16c(Math.min(E.w, 720)), CH = r16c(CW * E.h / E.w);
      const cy = E.run(`uniform float uT; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          void main(){ float v=texture(uA,vUv).r; v+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*.09*(1.-v*.6); o=vec4(clamp(v,0.,1.),.5,.5,1.); }`, { uA: ir, uT: t }, "tmp", [CW, CH]);
      const cq = mjpeg(E, cy, CW, CH, [2, 2], null, C.cctvQ ?? 2.5);
      const blk = E.run(`void main(){ ivec2 p=ivec2(gl_FragCoord.xy), m=ivec2(uRes)-1; float c=texture(uA,vUv).r, s=c, w=1.;
          ivec2 b=p%8; vec2 d=1./uRes;
          if(b.x==0||b.x==7){ float o=texture(uA,vUv+vec2(b.x==0?-1.:1.,0.)*d).r; if(abs(o-c)<.12){ s+=o*.8; w+=.8; } }   // deblock across a vertical block edge (only small steps: real edges stay)
          if(b.y==0||b.y==7){ float o=texture(uA,vUv+vec2(0.,b.y==0?-1.:1.)*d).r; if(abs(o-c)<.12){ s+=o*.8; w+=.8; } }
          o=vec4(vec3(s/w),1.); }`, { uA: cq }, "tmp", [CW, CH]);
      const now = new Date(), st = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()];
      y = E.run(`uniform sampler2D uBlk; uniform float uSt[6],uT; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          // 3x5 pixel digits for the time stamp (bit rows packed per digit)
          float dig(int d,ivec2 p){ int g[10]=int[10](31599,9362,29671,29391,23497,31183,31215,29330,31727,31695); if(p.x<0||p.x>2||p.y<0||p.y>4) return 0.;
            return float((g[d]>>((4-p.y)*3+(2-p.x)))&1); }
          void main(){ float v=texture(uBlk,vUv).r;   // the camera's own decoded picture, scaled up smoothly
            float sz=max(2.,floor(uRes.x/180.)); ivec2 cell=ivec2(floor((vUv*uRes-vec2(uRes.x*.04,uRes.y*.93))/sz));
            int ch=cell.x/4; ivec2 pp=ivec2(cell.x-ch*4,4-cell.y); float txt=0.;
            // "YY-MM-DD HH:MM:SS": 17 characters, 4 cells each
            if(cell.y>=0&&cell.y<5&&ch>=0&&ch<17){ int k=ch/3, r=ch-k*3; if(r<2){ int n=int(uSt[k]); int d=r==0?n/10:n-(n/10)*10; txt=dig(d,pp); }
              else if(pp.x==1&&(pp.y==1||pp.y==3)&&(k==3||k==4)) txt=1.; else if(pp.y==2&&pp.x<3&&(k==0||k==1)) txt=1.; }
            v=mix(v,1.,txt);
            o=vec4(vec3(clamp(v,0.,1.)),1.); }`, { uA: ir, uBlk: blk, uSt: st, uT: t });
    } else if (C.sensor === "nvg") {
      // night-vision goggle (Gen 2/3 image-intensifier tube). Photocathode: sensitive into near-infrared (leaves, skin and
      // fabric reflect it strongly, so they glow). Microchannel plate: ~30000x gain with automatic brightness control (bright
      // scenes are held down, so everything sits in a narrow band). Few photons per frame in the dark: the picture is a
      // sparkle of single photon events (scintillation). Any bright source spreads into a halo of fixed size (electrons
      // bouncing at the input), the fibre-optic output shows a faint honeycomb, and the eyepiece is round. Phosphor:
      // P43 green (pal 0) or white phosphor (pal 1).
      const N = E.run(`void main(){ vec3 c=max(texture(uA,vUv).rgb,0.); float lum=dot(c,vec3(.3,.59,.11));
          float chl=clamp((c.g-c.r)/(c.g+c.r+.01),0.,1.); float nir=c.r*.75+chl*c.g*2.+lum*.45;   // what the photocathode sees (skin brighter, not a blob)
          o=vec4(nir,0.,0.,1.); }`, { uA: L }, "tmp", .5);
      const nm = E.run(`void main(){ float s=0.; for(int j=0;j<8;j++) for(int i=0;i<8;i++) s+=texture(uA,(vec2(i,j)+.5)/8.).r; o=vec4(s/64.,0.,0.,1.); }`, { uA: N }, "tmp", [1, 1]);   // ABC: the tube's average current
      const halo = E.blur(E.run(`void main(){ float v=texture(uA,vUv).r; o=vec4(vec3(max(v-1.2,0.)),1.); }`, { uA: N }, "tmp", .25), 18 * sc, null, .25);
      y = E.run(`uniform sampler2D uN,uHl,uM; uniform float uPal,uT; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          void main(){ float n=texture(uN,vUv).r, m=texture(uM,vec2(.5)).r;
            float g=.42/max(m,.002);                                           // automatic brightness control
            float v=n*g; v=1.-exp(-v*1.6);                                   // the plate saturates softly (detail kept in the brightest parts)                                  // the microchannel plate saturates softly: bright skin stays textured
            v+=texture(uHl,vUv).r*g*1.4;                                       // halos around lights
            float photons=mix(40.,600.,clamp(m*8.,0.,1.));                    // dark scene: few photons per pixel per frame
            vec2 px=floor(vUv*uRes/1.5); float r=h(px+fract(uT*7.13)*311.);
            v=max(v+(r-.5)*sqrt(v/photons)*3.+step(.9985,h(px*1.3+fract(uT*3.1)*97.))*.6,0.);   // scintillation + bright single events
            vec2 hc=vUv*uRes/(3.5*uRes.x/1080.); hc.y*=1.1547; vec2 hf=fract(hc+vec2(floor(hc.y)*.5,0.))-.5;
            v*=1.-.06*smoothstep(.3,.5,length(hf));                            // fibre-optic honeycomb
            vec2 q=(vUv-.5)*vec2(uRes.x/uRes.y,1.); float rr=length(q)/.52; v*=smoothstep(1.,.93,rr)*(1.-.25*rr*rr);   // round eyepiece
            vec3 ph=uPal<.5?vec3(.5,1.,.32):vec3(.92,.95,1.);                  // P43 yellow-green or white phosphor
            float vv=clamp(v,0.,1.2); vec3 c=vv*ph*.95; c=mix(c,vec3(vv),smoothstep(.75,1.2,vv)*.45);   // bright phosphor runs toward white
            o=vec4(c,1.); }`, { uN: N, uHl: halo, uM: nm, uPal: C.pal || 0, uT: t });
    } else if (C.sensor === "gbcam") {
      // Game Boy Camera (1998): Mitsubishi M64282FP "artificial retina" sensor, 128x112 pixels. The chip itself enhances
      // edges (each pixel minus a share of its neighbours, done in the analogue readout), the cartridge sets exposure, then
      // every pixel is compared against a 4x4 threshold matrix (ordered dither) and comes out as one of 4 shades, shown on
      // the Game Boy's green screen (pal 0) or printed by the Game Boy Printer on thermal paper (pal 1).
      const W = 128, H = Math.round(128 * E.h / E.w);   // the sensor's 128 columns; rows follow the frame (the real one is 112: 8:7)
      const g = E.run(`void main(){ vec3 e=max(texture(uA,vUv).rgb,0.); float l=pow(dot(e,vec3(.3,.59,.11))/(1.+dot(e,vec3(.3,.59,.11))*.3),.55); o=vec4(l,l,l,1.); }`, { uA: L }, "tmp", [W, H]);
      const mm = E.run(`void main(){ float s=0., s2=0.; for(int j=0;j<8;j++) for(int i=0;i<8;i++){ float v=texture(uA,(vec2(i,j)+.5)/8.).r; s+=v; s2+=v*v; } s/=64.; o=vec4(s,sqrt(max(s2/64.-s*s,0.)),0.,1.); }`, { uA: g }, "tmp", [1, 1]);   // auto exposure: mean and spread
      y = E.run(`uniform sampler2D uM; uniform float uPal; uniform vec2 uS;
          float bayer(vec2 p){ ivec2 q=ivec2(mod(p,4.)); int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[q.y*4+q.x])+.5)/16.; }
          void main(){ vec2 px=floor(vUv*uS)+.5; vec2 uv=px/uS; vec2 d=1./uS;
            float c=texture(uA,uv).r, n=(texture(uA,uv+vec2(d.x,0)).r+texture(uA,uv-vec2(d.x,0)).r+texture(uA,uv+vec2(0,d.y)).r+texture(uA,uv-vec2(0,d.y)).r)*.25;
            float v=c+(c-n)*1.6;                                                        // the retina chip's edge enhancement
            vec2 m=texture(uM,vec2(.5)).rg; v=(v-m.x)/max(m.y*3.2,.08)+.5;              // exposure + contrast from the scene
            float q=floor(clamp(v,0.,.999)*3.+bayer(px));                               // ordered dither to 4 shades
            q=clamp(q,0.,3.)/3.;
            vec3 gb=q<.17?vec3(.06,.22,.06):q<.5?vec3(.19,.38,.19):q<.84?vec3(.55,.67,.06):vec3(.61,.74,.06);   // DMG screen greens
            vec3 pr=vec3(mix(.12,.93,q))*vec3(1.,.99,.96);                               // thermal printer paper
            o=vec4(uPal<.5?gb:pr,1.); }`, { uA: g, uM: mm, uPal: C.pal || 0, uS: [W, H] });
    } else if (C.sensor === "sabattier") {
      // Sabattier effect (pseudo-solarisation), as in the darkroom: the film is developed part-way, flashed with white light,
      // then developed to the end. Where the first image is already dense (bright parts of the scene), the silver blocks the
      // flash; the thin shadow areas get fully exposed by it and go dense too: the shadows reverse while highlights stay.
      // Along the edge between a dense and a thin area, developer by-products (bromide) diffuse out of the dense side and
      // hold back development next to it: thin clear lines (Mackie lines) that print as bright outlines around shapes.
      const D1 = E.run(ENC + `void main(){ vec3 e=max(texture(uA,vUv).rgb,0.); float l=dot(e,vec3(.3,.59,.11));
          float d=clamp((log2(l+.004)+6.5)/7.,0.,1.); o=vec4(d,d,d,1.); }`, { uA: L }, "tmp", .5);   // log exposure (the latent image)
      const Db = E.blur(D1, 7 * sc, null, .5);
      y = E.run(`uniform sampler2D uD,uDb; uniform float uF; void main(){ float x=texture(uD,vUv).r, xb=texture(uDb,vUv).r;   // x: log exposure 0..1
          // print tone through the two developments: rises with exposure up to the turning point, then the flash-exposed
          // reversal takes over (the further past it, the darker): the classic Sabattier curve, turning point set by the flash
          float x0=mix(.7,.3,clamp(uF*.5,0.,1.));
          float pr=x<x0?pow(x/x0,1.4):1.-.85*pow((x-x0)/(1.-x0),.7);
          pr=pr*pr*(3.-2.*pr);                                                  // hard paper: deep blacks, clean whites
          float mackie=smoothstep(.015,.06,abs(xb-x))*(1.-.6*smoothstep(.2,.5,abs(x-x0)));   // edge lines where tones meet across the turning point
          pr=max(pr,.85*mackie);
          vec3 c=vec3(pr); c=mix(c,c*vec3(.84,.95,1.1),.7);                    // cold-tone paper
          o=vec4(c,1.); }`, { uD: D1, uDb: Db, uF: (C.reflash ?? 1) * k });
    } else if (C.sensor === "thermal") {
      // thermal camera (microbolometer, 8-14 um). It sees the heat each surface gives off, not light. The phone has no thermal
      // sensor, so each point's temperature is estimated from what it is: skin ~34 C (and the body under clothes, a bit cooler,
      // around it), lamps and screens hot, sky cold (space is ~ -40 C through the air), everything else near room temperature
      // with a little from sunlight it absorbs (dark things in light run warmer), cooling with distance (air absorbs).
      // Then the camera: ~160x120 pixels and a soft germanium lens, auto range (the coldest and hottest in view set the scale),
      // per-column readout noise and temporal noise (NETD), and the bright halo hot bodies get from the shutter/lens (a known
      // microbolometer artefact; it is the glow in the reference pictures).
      const D = typeof DEPTH !== "undefined" ? DEPTH.tex : null, Dc = D ? DEPTH.crop : [0, 0, 1, 1];
      // what each point is: g = skin, b = bright light, a = brightness (for faint surface structure)
      const T = E.run(`void main(){ vec3 c=max(texture(uA,vUv).rgb,0.); float lum=dot(c,vec3(.3,.59,.11))+.003;
          float skin=smoothstep(.14,.3,(c.r-c.g)/(c.r+c.g+.01))*(1.-smoothstep(.38,.55,abs(c.g-c.b)/(c.g+c.b+.01)))*smoothstep(-.05,.02,(c.g-c.b)/(c.g+c.b+.01))*smoothstep(.04,.14,lum);
          float sky=smoothstep(.08,.35,(c.b-c.r)/(c.b+c.r+.01))*smoothstep(.35,.8,lum);
          o=vec4(sky,skin,smoothstep(1.1,2.5,lum),min(lum,1.5)); }`, { uA: L }, "tmp", .5);
      const W = E.blur(T, 40 * sc, null, .25), S = E.blur(T, 9 * sc, null, .25);   // W: wide neighbourhood; S: how deep inside a patch of skin   // neighbourhood: how much skin / bright light is around (body under clothes; lamp vs window)
      const lo = E.run(`uniform sampler2D uW,uS,uD; uniform vec4 uDc; uniform float uHasD; void main(){ vec4 t=texture(uA,vUv), w=texture(uW,vUv);
          float near=uHasD>.5?texture(uD,uDc.xy+vUv*uDc.zw).r:.5;
          float bt=.3+.05*vUv.y+.08*near+.07*(t.a-w.a)+.04*t.a;                  // room temperature: warm air under the ceiling, faint structure, nearer a bit warmer                       // room temperature: warm air under the ceiling, faint structure, nearer a bit warmer
          bt+=.42*smoothstep(.005,.1,w.g)*(1.-t.g)*mix(.6,1.3,smoothstep(.35,.75,near));   // the body around skin (clothes, hair): warm, more so where it is near like the person                               // clothes and hair around skin: the body's heat through them
          float sk=mix(.72,.86,smoothstep(.25,.85,texture(uS,vUv).g))+.12*(t.a-texture(uS,vUv).a);   // skin follows the face: nose, ears, shadowed parts cooler                           // skin: hottest in the middle of a face or body, cooler at fingers, ears, edges
          float tt=mix(bt,sk,smoothstep(.1,.8,mix(t.g,texture(uS,vUv).g,.6)));   // skin to body heat blends over a few mm, no cut-out edge
          float lamp=t.b*(1.-smoothstep(.12,.45,w.b));                           // small bright = a lamp or screen: hot
          float glass=t.b*smoothstep(.2,.5,w.b);                                 // large bright = a window or sky: glass and sky are cold in thermal
          tt=mix(tt,.24,max(glass,t.r*.8)); tt=max(tt,mix(tt,1.05,lamp));
          o=vec4(tt,0.,0.,1.); }`, { uA: T, uW: W, uS: S, uD: D, uDc: Dc, uHasD: D ? 1 : 0 }, "tmp", [320, Math.round(320 * E.h / E.w)]);   // the sensor's own resolution (320x240 class, like a FLIR E8)
      const mm = E.run(`void main(){ float lo=1., hi=0.; for(int j=0;j<8;j++) for(int i=0;i<8;i++){ float v=texture(uA,(vec2(i,j)+.5)/8.).r; lo=min(lo,v); hi=max(hi,v); } o=vec4(lo,hi,0.,1.); }`, { uA: lo }, "tmp", [1, 1]);   // auto range
      const halo = E.blur(lo, 18 * sc, null, .25), soft = E.blur(lo, 4 * sc, null, .5);   // germanium lens + heat spreading: thermal pictures are soft
      y = E.run(`uniform sampler2D uH,uMm,uSoft; uniform float uPal,uT; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          uniform sampler2D uVis;
          vec3 iron(float x){ return clamp(vec3(1.5*x-.1, 1.9*x*x-.35, .6*sin(3.14159*min(x*1.6,1.))+max(x-.85,0.)*4.),0.,1.); }      // black-blue-purple-red-orange-yellow-white
          vec3 rain(float x){ return clamp(vec3(1.5-abs(4.*x-3.),1.5-abs(4.*x-2.),1.5-abs(4.*x-1.)),0.,1.)*(.25+.75*smoothstep(0.,.15,x))+vec3(max(x-.9,0.)*8.); }
          void main(){ float t=texture(uSoft,vUv).r; float hb=texture(uH,vUv).r; t+=.35*max(hb-t,0.)*smoothstep(.45,.8,hb);                 // hot-body halo
          t+=(h(vec2(floor(vUv.x*320.),7.))-.5)*.006+(h(floor(vUv*vec2(320.,240.))+fract(uT)*91.)-.5)*.01; // column readout + NETD noise
          vec2 r=texture(uMm,vec2(.5)).rg; float lo=min(r.x,.3)-.04, hi=max(r.y,lo+.35)+.14;   // auto range: coldest..hottest in view (never stretched over less than a few degrees)
          float x=clamp((t-lo)/(hi-lo),0.,1.);
          // MSX (as FLIR does): a normal camera beside the thermal one; its edges are embossed into the thermal picture so you
          // can tell what you are looking at (faces, objects), while the colours stay the temperature
          vec2 dv=1.5/uRes; float l0=texture(uVis,vUv).a;
          float ed=abs(texture(uVis,vUv+vec2(dv.x,0)).a-l0)+abs(texture(uVis,vUv+vec2(0,dv.y)).a-l0)+abs(texture(uVis,vUv-vec2(dv.x,0)).a-l0)+abs(texture(uVis,vUv-vec2(0,dv.y)).a-l0);
          x=clamp(x+min(.35*ed/(.05+l0),.22),0.,1.);
          vec3 c=uPal<.5?iron(x):uPal<1.5?rain(x):vec3(x);
          o=vec4(c,1.); }`, { uA: lo, uH: halo, uMm: mm, uSoft: soft, uVis: T, uPal: C.pal || 0, uT: t });
    } else {
      const lut = tex[C.lut];
      y = E.run(LIGHT + ENC + `uniform sampler2D uLut; uniform float uHasLut,uLeak,uSl;
        vec3 lut(vec3 c){ c=clamp(c,0.,1.)*31.; float b=floor(c.b), f=c.b-b; vec2 p0=vec2((b*32.+c.r+.5)/1024.,(c.g+.5)/32.), p1=p0+vec2(32./1024.,0.);
          return mix(texture(uLut,p0).rgb,texture(uLut,min(p1,vec2(1.))).rgb,f); }
        void main(){ vec3 e=light(vUv); vec3 s=enc(e/(1.+e*.25)*1.25);     // film takes highlights softly, never a hard clip; back through the phone's own curve
          vec3 f=uHasLut>.5?lut(s):s;
          if(uSl>0.){ f=max(f-.05*uSl,0.)/(1.-.05*uSl); f=mix(f,f*f*(3.-2.*f),.55*uSl); }   // slide film: dense blacks (high Dmax) and steep mids
          float lx=clamp(1.-vUv.x*2.2,0.,1.); float lk=lx*lx*clamp(1.2-(1.-vUv.y),0.,1.); f+=vec3(1.,.35,.05)*lk*uLeak;   // light leak at the film edge
          o=vec4(f,1.); }`, { uA: L, ...lightU, uInv: curveInv(E), uCmax: CMAX, uLut: lut ? lut.t : null, uHasLut: lut ? 1 : 0, uLeak: (C.leak || 0) * k, uSl: (C.slide || 0) * k });
    }
    // dirt on the film, different on every shot: dust specks of all sizes (on the negative they print white, on the print or
    // scanner glass dark), 0-3 hairs (curled or straight, any angle, a few pixels wide, slightly soft), and on some frames a
    // long scratch running along the film's travel. In video the dust changes every frame (the film moves) and hairs stay
    // a couple of seconds (caught in the gate) before the next ones.
    if (C.scratch > 0) {
      const fr = Math.floor(t * 24), hs = Math.floor(t / 2.3 + OPT.shot * 7.31) % 9973, ds = (fr + OPT.shot * 131) % 9973;
      const H = hairs(hs, Math.min(1, C.scratch * k));
      y = E.run(`uniform float uS,uDs,uN; uniform vec4 uH[72];
        float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
        float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float seg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.); return length(pa-ba*h); }
        void main(){ vec2 px=gl_FragCoord.xy; float sc=uRes.y/1080.; vec2 p=px/uRes.y; vec3 c=texture(uA,vUv).rgb; float white=0., dark=0.;
          // dust: power-law sizes (many tiny grains, few large), each an irregular clump of 3 particles; white on the negative, dark on the print
          for(int k=0;k<3;k++){ float cs=k==0?18.:k==1?55.:160.; vec2 cell=floor(px/(cs*sc)); vec2 sd=vec2(h1(uDs*.731+float(k))*917.,h1(uDs*1.37+float(k)*3.)*613.); cell+=sd; float r=h2(cell);
            if(r<(k==0?.02:k==1?.03:.035)*uS){ float rad=(k==0?.5+h2(cell+9.)*1.:k==1?1.5+h2(cell+9.)*2.5:3.+h2(cell+9.)*7.)*sc; float sp=0.;
              vec2 cc=cell-sd; for(int j=0;j<3;j++){ vec2 ctr=(cc+vec2(h2(cell+1.3+float(j)),h2(cell+2.7+float(j)*1.7)))*cs*sc; ctr=mix((cc+.5)*cs*sc,ctr,.25+.05*float(k));
                float rj=rad*(.4+h2(cell+float(j)*3.1)*.7); sp=max(sp,smoothstep(rj,rj*.35,length(px-ctr-vec2(float(j)-1.)*rad*.5))); }
              if(h2(cell+11.)<.7) white=max(white,sp); else dark=max(dark,sp*.9); } }
          // hairs: polylines grown as worm-like chains on the CPU (see hairs()), drawn with thickness varying along them
          for(int i=0;i<72;i++){ if(float(i)>=uN) break; vec4 sg=uH[i]; if(sg.w<0.) continue;
            vec2 a=sg.xy, b2=uH[i+1].xy; float th=sg.z*sc; float dd=seg(p,a,b2)*uRes.y; white=max(white,exp(-dd*dd/(th*th))*sg.w); }
          // a long scratch along the film travel on some frames, jittering sideways, broken where the emulsion held
          if(h1(uDs*.7)<.04*uS){ float x0=h1(uDs*1.3)*uRes.x; float dd=abs(px.x-x0-sin(px.y*.01+uDs)*3.*sc); white=max(white,exp(-dd*dd/(.8*sc*sc))*.35*smoothstep(.2,.6,h2(vec2(floor(px.y/(37.*sc)),uDs)))); }
          c=c+(vec3(.95,.97,1.)-c)*white*.85*uS; c*=1.-dark*.75*uS;
          o=vec4(c,1.); }`, { uA: y, uS: Math.min(1, C.scratch * k), uDs: ds + 1, uH: H.data, uN: H.n });
    }
    // 6b + 7 in ONE full-size pass (the last one, drawn straight to the screen / photo when asked):
    //   photons: light arrives as whole photons, so few photons = coarse speckle. Random values live on a lattice of grain
    //   cells (film dye clouds, ~2.2 px at 1080), drawn by one small pass and read here with one lookup, blended smoothly
    //   between neighbouring cells: same statistics as drawing them per pixel, a fraction of the GPU work.
    //   grain: clumped dye clouds, strongest in shadows and mids, new every frame.
    const ph = C.photons > 0, gsPx = Math.max(1, (C.grain ? C.grain[0] : 1) * 2.2 * sc), uN = Math.max(1, Math.round(C.photons || 1)), share = C.share ?? .8, uT = Math.floor(t * 30) % 211;
    let lat = null;
    const rd = C.read || 0;   // read noise, in photons
    if (ph && (uN > 12 || rd > 0)) lat = E.run(`uniform float uT,uShare; float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
        void main(){ vec2 cc=floor(gl_FragCoord.xy);
          vec2 u1=vec2(h3(vec3(cc,uT*7.1)),h3(vec3(cc,uT*7.1+.5))); float gs=sqrt(-2.*log(max(u1.x,1e-6)))*cos(6.2831*u1.y);
          vec3 u2=vec3(h3(vec3(cc,uT*3.3+.2)),h3(vec3(cc,uT*3.3+.4)),h3(vec3(cc,uT*3.3+.6))), u3=vec3(h3(vec3(cc,uT*5.7+.1)),h3(vec3(cc,uT*5.7+.3)),h3(vec3(cc,uT*5.7+.7)));
          vec3 go=sqrt(-2.*log(max(u2,1e-6)))*cos(6.2831*u3);
          o=vec4(gs*sqrt(uShare)+go*sqrt(1.-uShare),1.); }`, { uT, uShare: share }, "tmp", 1 / gsPx);
    const [gs, ga] = C.grain, FG = .5;   // film grain strength: .65 when softened afterwards, .5 now (matched by measurement)
    const PHOT = `        vec3 photons(vec3 c){ if(uMono>.5) c=vec3(dot(c,vec3(.3,.59,.11))); vec3 p=clamp(pow(c,vec3(2.2))*uEv,0.,1.); vec3 hits=vec3(0); vec2 q=gl_FragCoord.xy;
          if(uRd>0.){   // starved sensor: a few photons per grain-sized cell plus the sensor's own read noise (lifts and fizzes the blacks)
            vec2 gq=gl_FragCoord.xy*uLs/uRes; vec2 cq=floor(gq), fq=fract(gq); fq=fq*fq*(3.-2.*fq); vec3 g=texture(uL,(cq+fq+.5)/uLs).rgb;
            vec3 n=uN*p; vec3 v=max(n+g*sqrt(n+uRd*uRd),0.); return pow(clamp(v/uN,0.,1.),vec3(1./2.2)); }
          if(uN<=12.){ for(int i=0;i<12;i++){ if(float(i)>=uN) break; float fi=float(i);      // few photons: count every one
              float s=h3(vec3(q,fi+uT*64.)); vec3 own=vec3(h3(vec3(q,fi+uT*64.+.31)),h3(vec3(q,fi+uT*64.+.57)),h3(vec3(q,fi+uT*64.+.83)));
              vec3 r=mix(own,vec3(s),step(h3(vec3(q,fi+uT*64.+.11)),uShare)); hits+=step(r,p); }
            return pow(hits/uN,vec3(1./2.2)); }
          // many photons: binomial statistics (mean n p, spread sqrt(n p (1-p))), drawn from the cell lattice
          vec2 gq=gl_FragCoord.xy*uLs/uRes; vec2 cq=floor(gq), fq=fract(gq); fq=fq*fq*(3.-2.*fq);
          vec3 g=texture(uL,(cq+fq+.5)/uLs).rgb;
          if(uGs>1.05){ g*=1.2; vec3 sd=pow(p,vec3(1./2.2)); return clamp(sd+g*sqrt(sd*(1.-sd)/uN)*uFg,0.,1.); }   // film: grain in density, strongest in mids
          hits=clamp(floor(uN*p+g*sqrt(uN*p*(1.-p))+.5),0.,uN); return pow(hits/uN,vec3(1./2.2)); }   // sensor: whole photons only`;
    let yin = y, phOn = ph;
    if (ph && !rd && (uN <= 12 || gsPx <= 1.05)) {   // pixel-sized speckle is softened after it lands (as before), so it stays a separate step
      yin = E.blur(E.run(`uniform float uN,uShare,uMono,uT,uEv,uGs,uFg,uRd; uniform sampler2D uL; uniform vec2 uLs;
        float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
        ${PHOT}
        void main(){ o=vec4(photons(clamp(texture(uA,vUv).rgb,0.,1.)),1.); }`,
        { uA: y, uL: lat, uLs: lat ? [lat.w, lat.h] : [1, 1], uN, uShare: share, uMono: C.mono ? 1 : 0, uEv: Math.pow(2, C.ev || 0), uT, uGs: gsPx, uFg: .65 }), .55 * sc);
      phOn = false;
    }
    return E.run(`uniform float uPh,uN,uShare,uMono,uT,uEv,uGs,uSoft,uGsz,uGa,uT2,uFg,uRd,uBd,uGm,uGc,uGb,uGp,uPol; uniform sampler2D uL; uniform vec2 uLs;
        float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
        float gh(vec2 p){ vec3 q=fract(vec3(mod(floor(p),4096.).xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }   // float-only: same on every phone GPU, no repeating grid
        float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }
        ${PHOT}
        void main(){ vec3 c=texture(uA,vUv).rgb;
          if(uSoft>0.){ vec2 d=vec2(uSoft*.7)/uRes; c=(c*2.+texture(uA,vUv+d).rgb+texture(uA,vUv-d).rgb+texture(uA,vUv+vec2(d.x,-d.y)).rgb+texture(uA,vUv+vec2(-d.x,d.y)).rgb)/6.; }
          if(uPh>.5) c=photons(clamp(c,0.,1.));
          vec2 p=gl_FragCoord.xy/max(uGsz*uRes.y/1080.,.6);
          vec2 q1=mat2(.8,.6,-.6,.8)*p, q2=mat2(.28,.96,-.96,.28)*p*1.37;   // two rotated layers, integer-hashed: no repeating pattern
          float n=(gn(q1+mod(uT2*17.3,512.))+gn(q2+mod(uT2*7.9,512.))-1.)*1.41; n+=(gh(gl_FragCoord.xy+mod(uT2*31.,1024.))-.5)*.7;
          vec3 cn=vec3(gn(q1*.66+uT2*5.1),gn(q2*.5+uT2*5.1+19.),gn(q1*.5+q2*.3+uT2*5.1+41.))*2.-1.;
          float lum=clamp(dot(c,vec3(.3,.59,.11)),0.,1.);
          float m=mix(pow(1.-lum,.7)*.8+.2, uGb+2.6*pow(lum,uGp)*(1.-lum)*(1.-.9*lum)*pow(2.5,uGp-1.), uGm);   // where the grain sits: shadows (ordinary film) or the mids (pushed fast film; measured on the Photon references)
          if(uMono>.5){ c=vec3(dot(c,vec3(.3,.59,.11))); cn=vec3(0); }
          c=c+(vec3(n)+cn*uGc)*uGa*2.*m;
          if(uPol>0.){   // the instant-film card: off-white plastic frame; the picture's edges show the uneven spread of the developer
            vec2 px=gl_FragCoord.xy; float m=.055*uRes.x, pw=uRes.x-2.*m, ph=pw*.975, yb=uRes.y-m-ph;
            vec2 q=vec2((px.x-m)/pw,(px.y-yb)/ph); float e=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
            float inside=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
            float dev=smoothstep(0.,.035+.02*hash(floor(q*24.)+uT2*0.),e);   // developer thins out near the edges: a faint darker, warmer rim
            c=c*mix(vec3(.82,.78,.74),vec3(1.),dev);
            vec3 card=vec3(.93,.925,.9)+(hash(px*.5)-.5)*.012;
            c=mix(card,c,inside); }
          if(uBd>0.){   // a real print: white paper border, the picture's corners rounded by the printer's mask, the edge a little soft
            vec2 px=gl_FragCoord.xy, hf=uRes*.5, d=abs(px-hf)-(hf-uBd*min(uRes.x,uRes.y)); float r=uBd*min(uRes.x,uRes.y)*.9;
            float sd=length(max(d+r,0.))-r; float inside=1.-smoothstep(-1.5,1.5,sd);
            vec3 paper=vec3(.94,.92,.86)+(hash(px*.7+uT2)-.5)*.03;
            c=mix(paper,c,inside); }
          o=vec4(c,1.); }`,
      { uA: yin, uL: lat, uLs: lat ? [lat.w, lat.h] : [1, 1], uPh: phOn ? 1 : 0, uGs: gsPx, uN, uShare: share, uMono: C.mono ? 1 : 0, uEv: Math.pow(2, C.ev || 0), uT,
        uSoft: phOn ? .55 * sc : 0, uGsz: gs, uGa: ga * k, uGm: C.gmid || 0, uGc: C.gcol ?? .5, uGb: C.gblk ?? .35, uGp: C.gsteep || 1, uT2: Math.floor(t * 24) % 997, uFg: FG, uRd: rd, uBd: (C.border || 0) * Math.min(1, k), uPol: C.pol ? 1 : 0 }, target);
  }
  // frame cadence (C.fps): a camera recording slower than the phone (his PICT clips: 25 fps against the phone's 30) shows
  // each of its frames until its next one is taken, so every 5th-6th phone frame repeats (the small judder of old camera
  // video). The look is only computed when the camera would take a new frame; the held frame is shown in between.
  let cad = null, aeD = null, aeFresh = true;
  function renderCad(E, src, which, amount, t, target = "tmp") {
    const C = typeof which === "string" ? CAMS[which] : unflat(which), fps = C.fps || 0;
    if (!fps) return render(E, src, which, amount, t, target);
    const idx = Math.floor(t * fps), copy = `void main(){ o=texture(uA,vUv); }`;
    if (!cad || cad.E !== E || cad.w !== E.w || cad.h !== E.h) cad = { E, w: E.w, h: E.h, rt: E.rt(E.w, E.h), idx: -1 };
    if (idx !== cad.idx || Math.abs(idx - cad.idx) > 2) {
      const r = render(E, src, which, amount, idx / fps, "tmp");
      E.run(copy, { uA: r }, cad.rt); cad.idx = idx;
      if (target !== null) return r;
    }
    return E.run(copy, { uA: cad.rt }, target);
  }
  return { shot: 0, near: null, zoom: 1, CURVE, CAMS, CTRL, flat, render: renderCad, preload, reset() { accFresh = true; scanFresh = true; aeFresh = true; } };
})();
