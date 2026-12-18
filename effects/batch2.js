// Batch 2. Same building blocks: E.letters (per-letter animator + echo), F.* filters, A.* timing helpers.
"use strict";

// #2 MIRA: a sequence of filter "moods" on one word: directional blur, noise erosion + splatter, glow, outline, blob, mosaic
FX.register({ id: "ink-erosion", name: "Ink erosion", from: "GIF #2", duration: 3.36,
  desc: "The word cycles through states: smeared sideways, eaten by spiky ink erosion and splatter, clean, glowing, hollow outline, a gooey blob, then breaks into pixel blocks.",
  look: { bg: "#000000", ink: "#8af06c", font: "Space Grotesk", weight: 700, upper: true, text: "MIRA", size: 0.3 },
  phases: [{ id: "smear", label: "smeared sideways", dur: 0.5, ease: "smooth" }, { id: "spikes", label: "spiky ink", dur: 0.55, ease: "smooth" }, { id: "burst", label: "splatter burst", dur: 0.5, ease: "fast start" },
    { id: "hollow", label: "gooey outline", dur: 0.55, ease: "smooth" }, { id: "blob", label: "fat blob + drips", dur: 0.6, ease: "smooth" }, { id: "blocks", label: "pixel blocks", dur: 0.66, ease: "smooth" }],
  params: { smear: [0, 400, 220, 1, "sideways blur"], spikes: [0, 2, 1.4, 0.01, "how spiky the ink edges get"], burst: [0, 1, 0.6, 0.01, "how far the splatter flies"],
    hollow: [0, 80, 44, 1, "how gooey the outline gets"], blob: [0, 100, 52, 1, "how fat the blob gets"], blocks: [2, 40, 16, 1, "pixel block size"], stepFps: [0, 30, 15, 1, "0 = smooth, low = choppy"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D, P.stepFps);
    // each state ramps in and out within its own phase, so the word never sits clean for long (like the GIF)
    const st = id => { const r = tl.raw(id, tt); return r <= 0 || r >= 1 ? 0 : Math.min(1, Math.sin(r * Math.PI) * 1.6); };
    const base = E.letters(() => ({}), tt), S = E.scale;
    let L = base;
    const sm = st("smear"); if (sm > 0) L = F.add(E, F.fade(E, L, 1 - .6 * sm), F.dirBlur(E, L, 0, P.smear * sm), 1.4);
    const sp = st("spikes"); if (sp > 0) {
      const b = E.blur(base, 9 * S);
      L = E.run(`uniform float uK,uT; void main(){ vec2 w=vec2(fbm(vUv*aspect()*9.+uT)-.5,fbm(vUv*aspect()*9.+uT+5.)-.5)*.05*uK; float m=texture(uA,vUv+w).a; if(m<.03){o=vec4(0);return;} vec2 q=vUv*aspect();
          float n=fbm(vec2(q.x*38.,q.y*5.)+uT)-.5, n2=fbm(q*70.+uT*1.7)-.5;   // stretched noise = flame/ink spikes
          float th=.5+(n*1.4+n2*.5)*uK; float a=smoothstep(th-.02,th+.02,m+.1*uK)*smoothstep(.03,.1,m); o=vec4(vec3(a),a); }`, { uA: b, uK: P.spikes * sp, uT: Math.floor(tt * 12) * 1.37 });
    }
    const bu = st("burst"); if (bu > 0) {
      const [x0, y0, x1, y1] = E.box;
      L = E.run(`uniform float uK,uT; uniform vec2 uCen; void main(){ vec2 d=vUv-uCen; float ang=atan(d.y,d.x); float ray=pow(hash1(floor(ang*18.)+uT),3.);
          float m=0.; for(int i=0;i<24;i++){ float f=float(i)/23.; vec2 q=uCen+d*(1.-uK*ray*f*.85); m=max(m,texture(uA,q).a*(1.-f*.5)); }
          float spl=step(.985-.02*uK,hash(floor(vUv*uRes/6.)+uT))*smoothstep(.45,.0,length(d*aspect()))*uK;   // ink droplets
          float a=clamp(max(smoothstep(.35,.6,m),spl),0.,1.); o=vec4(vec3(a),a); }`, { uA: E.blur(base, 3 * S), uK: P.burst * bu, uT: Math.floor(tt * 12), uCen: [(x0 + x1) / 2, (y0 + y1) / 2] });
    }
    const ho = st("hollow"); if (ho > 0) {
      const g = E.blur(base, P.hollow * S * ho + 2);
      L = E.run(`uniform float uK; void main(){ float m=texture(uA,vUv).a; float band=smoothstep(.18,.28,m)*smoothstep(.62,.5,m); o=vec4(vec3(band),band); }`, { uA: F.displace(E, g, .04 * ho, 3, tt, .5), uK: ho });
    }
    const bl = st("blob"); if (bl > 0) {
      const g = E.blur(base, P.blob * S * bl + 2);
      L = E.run(`uniform float uK; void main(){ float col=floor(vUv.x*40.); float dr=pow(hash1(col*2.3),4.)*.12*uK;
          float m=0.; for(int i=0;i<16;i++){ float f=float(i)/15.; m=max(m,texture(uA,vUv+vec2(0.,dr*f)).a*(1.-f*.3)); }
          float a=smoothstep(.2,.26,m); o=vec4(vec3(a),a); }`, { uA: g, uK: bl });
    }
    const mo = st("blocks"); if (mo > 0) L = F.mosaic(E, L, P.blocks * (.4 + .6 * mo), 1.4 * mo, Math.floor(tt * 15));
    L = F.colour(E, L, E.ink);
    return F.out(E, L);
  } });

// #8 outline <-> blob: stroke width on the text's distance field, two rows out of phase, jagged with noise
FX.register({ id: "outline-blob", name: "Outline to blob", from: "GIF #8", duration: 2.0,
  desc: "Jagged hollow outlines inflate into solid black blobs, collapse into a flat bar and deflate back to thin outlines; each row runs out of phase. Choppy 10fps.",
  look: { bg: "#cbcbcb", ink: "#000000", font: "Rubik Mono One", weight: 400, upper: true, text: "BLOB\nBLOB", size: 0.2, leading: 1.6 },
  params: { stroke: [0.5, 10, 2.5, 0.1, "thin outline width"], inflate: [0, 60, 26, 0.5, "how fat the blob gets"], jag: [0, 30, 9, 0.5, "jagged edges"], jagScale: [2, 60, 18, 1, "size of the jags"], flat: [0, 1, 0.7, 0.01, "squash into a flat bar"], phase: [0, 1, 0.5, 0.01, "offset between rows"], stepFps: [0, 30, 10, 1, "0 = smooth, low = choppy"] },
  render(E, P, t) {
    const D = 2, tt = A.time(t, D, P.stepFps);
    return F.out(E, E.run(`uniform float uT,uStroke,uInf,uJag,uJs,uFlat,uPh;
      void main(){ float rows=max(1.,uWordCount); float h=(uBox.w-uBox.y)/rows; float ri=clamp(floor((uBox.w-vUv.y)/h),0.,rows-1.);
        float s=fract(uT/2.+ri*uPh);
        float grow=smoothstep(.0,.35,s)*(1.-smoothstep(.55,.9,s)); float flt=smoothstep(.3,.45,s)*(1.-smoothstep(.5,.62,s))*uFlat;
        float cy=uBox.w-(ri+.5)*h; vec2 q=vec2(vUv.x,(vUv.y-cy)*(1.+flt*3.)+cy);
        float d=sdf(q)/uScale; d+=(noise(q*uRes/uJs*uScale)-.5)*uJag;
        float w=mix(uStroke,uInf,grow); float fill=smoothstep(.5,.7,grow);
        float outline=smoothstep(1.,-1.,abs(d)-w); float solid=smoothstep(1.,-1.,d-w);
        float a=mix(outline,solid,fill); o=vec4(uInk*a,a); }`, { uT: tt, uStroke: P.stroke, uInf: P.inflate, uJag: P.jag, uJs: P.jagScale, uFlat: P.flat, uPh: P.phase }));
  } });

// #24 SPIRITED: letters pop in (outBack, staggered, random tilt), scatter and pile, then shrink to dots; merged with goo and shaded with Inflate
FX.register({ id: "puff-burst", name: "Puff burst", from: "GIF #24", duration: 5.8,
  desc: "The word pops out of a dot, then every letter inflates into a giant glossy pillow that tumbles into a pile filling the frame (each pillow keeps its own rim), breathes, then shrinks back to dots and vanishes.",
  look: { bg: "#c4766a", ink: "#ff19d6", font: "Unbounded", weight: 900, upper: true, text: "SPIRITED", size: 0.14 },
  phases: [{ id: "dot", label: "a dot", dur: 0.9, ease: "linear" }, { id: "pop", label: "word pops out", dur: 0.8, ease: "overshoot" }, { id: "inflate", label: "letters inflate + tumble", dur: 0.9, ease: "overshoot" },
    { id: "pile", label: "pile breathes", dur: 2.0, ease: "linear" }, { id: "shrink", label: "shrink to dots", dur: 0.45, ease: "smooth" }, { id: "gone", label: "empty", dur: 0.75, ease: "linear" }],
  params: { rim: "#9e0024", big: [1, 6, 2.7, 0.05, "how huge the letters inflate"], puff: [4, 80, 34, 1, "how puffy (pillow roundness)"], scatter: [0, 1, 0.75, 0.01, "how far letters tumble"],
    tilt: [0, 90, 28, 1, "random tilt (degrees)"], stagger: [0, 0.6, 0.25, 0.01, "delay between letters"], gloss: [0, 2, 1.1, 0.01, "shine"], stepFps: [0, 30, 12, 1, "0 = smooth, low = choppy"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D, P.stepFps);
    const anim = (g, odd) => g2 => { if ((((g2.li || 0) + (g2.line || 0)) % 2 === 1) !== odd) return { op: 0 }; const g = g2, d = A.delay(g, P.stagger, "random") * .5;
      const pop = tl.p("pop", Math.max(0, tt - d * .6)), inf = tl.p("inflate", Math.max(0, tt - d)), sh = tl.p("shrink", Math.max(0, tt - d * .4));
      const breathe = 1 + .04 * Math.sin(tt * 3 + g.k) * tl.raw("pile", tt) * (1 - sh);
      const r1 = rnd(g.k, 1) - .5, r2 = rnd(g.k, 2) - .5;
      const sc = Math.max(.0001, (pop * (1 + (P.big - 1) * inf) * breathe) * (1 - sh));
      const row = (((g.li || 0) % 2) ? 1 : -1) * .16; return { x: -(g.u - .5) * .35 * inf + r1 * P.scatter * .22 * inf, y: (row + r2 * P.scatter * .18) * inf, rot: (rnd(g.k, 4) - .5) * 2 * P.tilt * Math.PI / 180 * inf,
        sx: sc, sy: sc, op: sc > .015 ? 1 : 0 }; };
    const pillows = odd => F.inflate(E, E.letters(anim(null, odd), tt), P.puff * (.4 + .6 * Math.max(.2, tl.p("inflate", tt))), E.ink, hex3(P.rim), [-.4, .6], P.gloss, 0);
    // two layers (every other letter) so overlapping pillows keep their own rims instead of melting into one
    return F.out(E, F.over(E, pillows(true), pillows(false)));
  } });

// #7 slice morph: the glyph is cut into irregular blocks that slide apart and re-assemble into the next line
FX.register({ id: "slice-morph", name: "Slice morph", from: "GIF #7", duration: 5.37,
  desc: "Each character breaks into irregular slabs that slide and swap, re-assembling into the next line of your text.",
  look: { bg: "#000000", ink: "#ffffff", font: "Rubik Mono One", weight: 400, upper: true, text: "2\n0\n?\nJ", size: 0.55 },
  params: { cells: [2, 24, 7, 1, "how many slabs across"], shift: [0, 0.3, 0.09, 0.005, "how far slabs slide"], hold: [0, 0.8, 0.45, 0.01, "time each character rests"], rough: [0, 1, 0.6, 0.01, "irregular slab sizes"] },
  render(E, P, t) {
    const D = 5.37, tt = A.time(t, D), N = Math.max(1, E.wordCount), c = A.wordCycle(tt, D, N);
    return F.out(E, E.run(`uniform float uA0,uB0,uS,uCells,uShift,uHold,uRough;
      void main(){ float k=smoothstep(uHold,1.,uS); float env=sin(k*PI);
        vec2 g=vUv*vec2(uCells,uCells*1.4); vec2 id=floor(g+vec2(hash1(floor(g.y)*3.7)*uRough,0.));
        float r1=hash(id+3.1), r2=hash(id+9.7), sw=hash(id+1.3);
        vec2 off=(vec2(r1,r2)-.5)*uShift*env*vec2(1.,.6);
        float useB=step(sw*.8+.1,k);
        vec2 q=vUv+off; float a=mix(word(q,uA0),word(q,uB0),useB);
        o=vec4(uInk*a,a); }`, { uA0: c.w, uB0: (c.w + 1) % N, uS: c.s, uCells: P.cells, uShift: P.shift, uHold: P.hold, uRough: P.rough }));
  } });

// #29 kick: wobbly handwritten word with a glossy iridescent gel bevel
FX.register({ id: "gel-stroke", name: "Wet gel", from: "GIF #29", duration: 2.4,
  desc: "A handwritten word made of wet, glossy gel with oily rainbow highlights, wobbling like liquid.",
  look: { bg: "#3a3a3c", ink: "#55664f", font: "Pinyon Script", weight: 400, upper: false, text: "kick", size: 0.42 },
  params: { wobble: [0, 0.4, 0.08, 0.005, "liquid wobble"], wobbleScale: [0.5, 10, 3, 0.1, "size of the wobble"], thickness: [0, 30, 12, 0.5, "makes the strokes fatter"], bevel: [2, 30, 6, 0.5, "how rounded the gel looks"], gloss: [0, 3, 1.6, 0.01, "shine"], rainbow: [0, 1, 0.8, 0.01, "oily colours in the highlights"] },
  render(E, P, t) {
    const D = 2.4, tt = A.time(t, D);
    let L = E.letters(() => ({}), tt);
    L = F.displace(E, L, P.wobble, P.wobbleScale, A.ring(tt, D, D * 2.5 * .6 / (2 * Math.PI)), .6);   // seamless loop
    if (P.thickness > 0) L = F.goo(E, L, P.thickness, .18);
    const shaded = F.inflate(E, L, P.bevel, E.ink, [0, 0, 0], [-.5, .6], P.gloss, 1);
    const plain = F.inflate(E, L, P.bevel, E.ink, [0, 0, 0], [-.5, .6], P.gloss, 0);
    return F.out(E, E.run(`uniform float uK; void main(){ o=mix(texture(uB,vUv),texture(uA,vUv),uK); }`, { uA: shaded, uB: plain, uK: P.rainbow }));
  } });

// #31 E: horizontal scan-slices shift sideways with halftone breakup while the character swaps to the next line
FX.register({ id: "scanline-swap", name: "Scanline swap", from: "GIF #31", duration: 4.34,
  desc: "The letter is sliced into horizontal scanlines that shear sideways, breaking up into halftone, and it swaps into the next character of your text.",
  look: { bg: "#e4e4e4", ink: "#111111", font: "DM Serif Display", weight: 400, upper: false, text: "E\n€\nƐ", size: 0.5 },
  params: { lines: [10, 200, 70, 1, "number of slices"], shear: [0, 0.4, 0.12, 0.005, "how far slices slide"], stretch: [0, 1, 0.35, 0.01, "vertical stretch during the swap"], dots: [2, 30, 7, 0.5, "halftone dot size"], hold: [0, 0.8, 0.4, 0.01, "rest time per character"], stepFps: [0, 30, 14, 1, "0 = smooth, low = choppy"] },
  render(E, P, t) {
    const D = 4.34, tt = A.time(t, D, P.stepFps), N = Math.max(1, E.wordCount), c = A.wordCycle(tt, D, N);
    const L = E.run(`uniform float uA0,uB0,uS,uLines,uShear,uStr,uHold,uT;
      void main(){ float k=smoothstep(uHold,1.,uS); float env=sin(k*PI);
        float row=floor(vUv.y*uLines); float r=hash1(row*1.37+floor(uT*14.)); float dx=pow(r,3.)*uShear*env*(hash1(row)>.5?1.:-.4);
        float cy=.5; vec2 q=vec2(vUv.x-dx,(vUv.y-cy)/(1.+uStr*env*(1.+r))+cy);
        float a=mix(word(q,uA0),word(q,uB0),step(.5,k+ (r-.5)*.3*env));
        float broken=step(.35,abs(dx)/max(uShear*.5,1e-4))*env;
        o=vec4(vec3(1)*a,a*(1.-broken*.0)) ; o.g=broken; }`, { uA0: c.w, uB0: (c.w + 1) % N, uS: c.s, uLines: P.lines, uShear: P.shear, uStr: P.stretch, uHold: P.hold, uT: tt });
    // halftone only where slices broke away
    const ht = F.halftone(E, L, P.dots, 45, 1);
    return F.out(E, E.run(`void main(){ vec4 a=texture(uA,vUv), h=texture(uB,vUv); float br=a.g; float al=mix(a.a,h.a,br); o=vec4(uInk*al,al); }`, { uA: L, uB: ht }));
  } });

// #4 extrude: spatial echo = extrusion. Copies stacked in depth (scaled toward the camera), red-lit sides, pink front, camera push + spin
FX.register({ id: "extrude-fly", name: "Extrude fly-through", from: "GIF #4", duration: 5.2,
  desc: "Thick 3D-extruded letters lit red; the camera pushes in close along the bevels, then pulls back while the block turns.",
  look: { bg: "#000000", ink: "#f5b6b2", font: "Archivo Black", weight: 400, upper: true, text: "NO", size: 0.42 },
  params: { depth: [2, 40, 22, 1, "extrusion depth (copies)"], depthScale: [0, 0.1, 0.022, 0.001, "perspective between depth slices"], push: [1, 8, 3.2, 0.05, "how close the camera gets"], turn: [0, 1, 0.45, 0.01, "how much the block turns"], side: "#ff2414", glow: [0, 2, 0.8, 0.01, "red glow"] },
  render(E, P, t) {
    const D = 5.2, tt = A.time(t, D), s = tt / D;
    const push = 1 + (P.push - 1) * Math.max(Ease.inOutCubic(1 - seg(s, .2, .55)), Ease.inOutCubic(seg(s, .82, 1)));   // pushes back in at the end: seamless loop
    const turn = Math.sin(s * Math.PI * 2) * P.turn;
    const side = hex3(P.side), front = E.ink, dt = 1e-4;
    const anim = (g, tk) => { const k = Math.round((tt - tk) / dt); const z = 1 + k * P.depthScale;
      const sc = push / z, c = Math.cos(turn);
      return { x: (g.u - .5) * (sc * c - 1) + Math.sin(turn) * k * .004 * push, y: (g.v - .5) * (sc - 1) + k * .002 * push, sx: sc * c, sy: sc,
        col: k === 0 ? front : mix3(side, [0, 0, 0], Math.min(.85, k / P.depth * .9)) }; };
    let L = E.letters(anim, tt, { n: P.depth, dt, decay: 1 });
    if (P.glow > 0) L = F.glow(E, L, 40, P.glow, side);
    return F.out(E, L);
  } });

// #6 stutter spin: the word turns in 3D at a low frame rate with a short motion-blur ghost, shifting colour as it turns
FX.register({ id: "stutter-spin", name: "Stutter spin", from: "GIF #6", duration: 1.1,
  desc: "The word turns like a solid object in a product shot: it has thickness, darkens as it turns away, shows its other colour on the back (still readable), bobs a little by hand, at a choppy frame rate with a short smear.",
  look: { bg: "#000000", ink: "#2f6fd8", font: "Archivo Black", weight: 400, upper: true, text: "FUGU", size: 0.24 },
  params: { colour2: "#c9f28c", turns: [0.5, 3, 1, 0.5, "spins per loop"], depth: [0, 0.2, 0.06, 0.005, "how thick the word is"],
    shade: [0, 1, 0.6, 0.01, "how dark it gets edge-on"], ghost: [0, 8, 2, 1, "motion-blur copies"], blur: [0, 120, 22, 1, "sideways smear"],
    tiltY: [0, 0.6, 0.16, 0.01, "perspective tilt"], bob: [0, 0.05, 0.012, 0.001, "hand-held bob"], stepFps: [0, 30, 12, 1, "0 = smooth, low = choppy"] },
  render(E, P, t) {
    const D = 1.1, tt = A.time(t, D, P.stepFps), c2 = hex3(P.colour2);
    const ang = tk => (tk / D) * P.turns * 2 * Math.PI + 0.35 * Math.sin(tk / D * 2 * Math.PI) * 0.4;   // uneven speed: lingers on the faces
    const a = ang(tt), c = Math.cos(a), sn = Math.sin(a), lit = 1 - P.shade * (1 - Math.abs(c));
    const face = c >= 0 ? E.ink : c2, colNow = face.map(v => v * lit);
    const bobY = P.bob * (Math.sin(tt * 7.3 + 1) * .6 + Math.sin(tt * 3.1) * .4);
    const anim = (g, tk) => { const aa = ang(tk), cc = Math.cos(aa), s2 = Math.sin(aa), k = Math.max(.03, Math.abs(cc)), l2 = 1 - P.shade * (1 - Math.abs(cc));
      return { x: (g.u - .5) * (k - 1), y: bobY, sx: k, sy: 1 + P.tiltY * s2 * (g.u - .5) * 2, col: (cc >= 0 ? E.ink : c2).map(v => v * l2) }; };
    const L = E.letters(anim, tt, P.ghost > 0 ? { n: P.ghost, dt: .02, decay: .5 } : null);
    // thickness: the face swept sideways while edge-on, darker than the face
    const side = E.run(`uniform float uDx; uniform vec3 uCol; void main(){ float m=0.; for(int i=1;i<=32;i++){ float f=float(i)/32.; m=max(m,texture(uA,vUv+vec2(uDx*f,0.)).a); }
        o=vec4(uCol*m,m); }`, { uA: L, uDx: sn * P.depth * (c >= 0 ? 1 : -1), uCol: colNow.map(v => v * .35) });
    let R = F.over(E, L, side);
    if (P.blur > 0) R = F.add(E, R, F.dirBlur(E, R, 0, P.blur * Math.abs(sn)), .4);
    return F.out(E, R);
  } });

// #5 giant crops: hard cuts every few frames into huge crops of single letters, with tiny text columns over the top
FX.register({ id: "giant-crops", name: "Giant letter cuts", from: "GIF #5", duration: 1.83, atlasScale: 6,
  // GIF #5 frame by frame: one letter at a time filling the frame top to bottom (slightly cropped), spelling the word in order,
  // each held 2-5 frames, some flipped; rough photocopy edges; tiny mono text in loose columns over it.
  desc: "Hard cuts through your word one giant letter at a time, each filling the frame top to bottom and held a few frames, some flipped, with rough photocopied edges and tiny typewriter text in loose columns on top.",
  look: { bg: "#000000", ink: "#ffffff", font: "Inter", weight: 500, upper: true, text: "SONG FROM HELL", size: 0.12, aspect: "4:3" },
  params: { hold: [1, 8, 3, 1, "frames each letter is held (at 30fps; varies around this)"], fill: [0.6, 2, 1.08, 0.01, "letter height vs frame (1 = touches top and bottom)"],
    flip: [0, 1, 0.25, 0.01, "chance a letter is flipped"], rough: [0, 1, 0.5, 0.01, "rough photocopy edges"], micro: [0, 1, 0.6, 0.01, "amount of tiny text"], microSize: [0.02, 0.2, 0.05, 0.005, "size of the tiny text"] },
  render(E, P, t) {
    const D = 1.83, tt = A.time(t, D), f = Math.floor(tt * 30);
    // uneven holds: walk the frames, each cut lasts hold ± a bit
    let cut = 0, acc = 0; while (true) { const len = Math.max(1, Math.round(P.hold * (.6 + rnd(cut, 3) * .9))); if (acc + len > f) break; acc += len; cut++; }
    const gs = E.glyphs, g = gs[cut % gs.length];
    const capH = g.chh * .55, z = P.fill / Math.max(capH, 1e-4), flip = rnd(cut, 9) < P.flip ? -1 : 1;
    const cu = g.u + (rnd(cut, 7) - .5) * g.cw * .25, cv = g.v + (rnd(cut, 8) - .5) * g.chh * .06;
    const L = E.letters(h => h === g ? ({ x: .5 + (h.u - cu) * z * flip - h.u, y: .5 + (h.v - cv) * z - h.v, sx: z * flip, sy: z }) : ({ op: 0 }), tt);
    const R = P.rough > 0 ? F.erode(E, L, 5, P.rough * .8, 90, cut * .37, .5) : L;
    return F.out(E, E.run(`uniform float uMic,uMs,uCut;
      void main(){ float a=texture(uA,vUv).a; float m=0.;
        for(int i=0;i<5;i++){ float fi=float(i); if(hash1(fi+uCut*1.3)>uMic) continue; vec2 c=vec2(hash1(fi*7.1+uCut),hash1(fi*3.3+uCut*2.));
          vec2 p=(vUv-c)/vec2(uMs*.5,uMs*4.)+vec2(.5); if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.){ vec2 cell=vec2(fract(p.x*4.),fract(p.y*14.)); float ci=floor(p.x*4.)+floor(p.y*14.)*4.;
            if(hash1(ci+uCut)<.45){ float gi=floor(hash1(ci*3.7+fi)*uWordCount); m=max(m,texture(uWords,vec3(mix(.42,.58,cell.x),mix(.4,.6,cell.y),gi)).a); } } }
        float al=max(a,m); o=vec4(uInk*al,al); }`, { uA: R, uMic: P.micro, uMs: P.microSize, uCut: cut }));
  } });
