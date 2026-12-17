// Batch 2. Same building blocks: E.letters (per-letter animator + echo), F.* filters, A.* timing helpers.
"use strict";

// #2 MIRA: a sequence of filter "moods" on one word: directional blur, noise erosion + splatter, glow, outline, blob, mosaic
FX.register({ id: "ink-erosion", name: "Ink erosion", from: "GIF #2", duration: 3.36,
  desc: "The word cycles through states: smeared sideways, eaten by spiky ink erosion and splatter, clean, glowing, hollow outline, a gooey blob, then breaks into pixel blocks.",
  look: { bg: "#000000", ink: "#8af06c", font: "Space Grotesk", weight: 700, upper: true, text: "MIRA", size: 0.3 },
  phases: [{ id: "rest", label: "clean", dur: 0.25, ease: "linear" }, { id: "smear", label: "smears", dur: 0.4, ease: "smooth" }, { id: "erode", label: "ink erodes", dur: 0.85, ease: "smooth" },
    { id: "rest2", label: "clean", dur: 0.2, ease: "linear" }, { id: "glow", label: "glows", dur: 0.35, ease: "smooth" }, { id: "outline", label: "outline", dur: 0.35, ease: "linear" },
    { id: "blob", label: "blob", dur: 0.45, ease: "smooth" }, { id: "blocks", label: "pixel blocks", dur: 0.45, ease: "smooth" }, { id: "rest3", label: "clean", dur: 0.1, ease: "linear" }],
  params: { smear: [0, 300, 120, 1, "sideways blur at the start"], erosion: [0, 1.2, 0.55, 0.01, "how spiky the ink edges get"], splatter: [0, 1, 0.45, 0.01, "how far the burst throws ink"], grain: [10, 120, 45, 1, "size of the erosion texture (bigger = finer)"], blob: [0, 80, 40, 1, "how gooey the blob state gets"], blocks: [2, 40, 14, 1, "pixel block size at the end"], stepFps: [0, 30, 25, 1, "0 = smooth, low = choppy"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D, P.stepFps), bell = id => Math.sin(tl.raw(id, tt) * Math.PI);
    let L = E.letters(() => ({}), tt);
    const hb = bell("smear"); if (hb > 0) L = F.dirBlur(E, L, 0, P.smear * hb);
    const er = bell("erode"); if (er > 0) { const burst = Math.exp(-Math.pow((tl.raw("erode", tt) - .6) * 6, 2)); L = F.displace(E, L, P.splatter * burst, 6, tt * 3, 1); L = F.erode(E, L, 6 + 10 * er, P.erosion * er, P.grain, tt * 2); }
    const gl = bell("glow");
    if (tl.raw("outline", tt) > 0 && tl.raw("outline", tt) < 1) L = F.outline(E, L, 10);
    const bl = bell("blob"); if (bl > 0) { L = F.displace(E, L, .25 * bl, 2.5, tt, .4); L = F.goo(E, L, P.blob * bl + .1, .35); }
    const mo = bell("blocks"); if (mo > 0) L = F.mosaic(E, L, P.blocks * mo, mo, Math.floor(tt * 25));
    L = F.colour(E, L, E.ink);
    if (gl > 0) L = F.glow(E, F.dirBlur(E, L, 0, 60 * gl), 30, 1.4 * gl, E.ink);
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
  desc: "Puffy inflated letters pop out of a dot one by one, tumble into a pile, hold, then shrink back into dots and vanish.",
  look: { bg: "#c4766a", ink: "#ff19d6", font: "Unbounded", weight: 900, upper: true, text: "SPIRITED", size: 0.17 },
  params: { rim: "#9e0024", puff: [4, 60, 22, 1, "how inflated the letters look"], merge: [0, 30, 8, 1, "letters melt into each other"], scatter: [0, 1, 0.55, 0.01, "how far letters tumble"], tilt: [0, 60, 26, 1, "random tilt (degrees)"], stagger: [0, 0.6, 0.3, 0.01, "delay between letters"], gloss: [0, 2, 1, 0.01, "shine"] },
  render(E, P, t) {
    const D = 5.8, tt = A.time(t, D), s = tt / D;
    const anim = g => { const d = A.delay(g, P.stagger, "random");
      const pop = Ease.outBack(seg(s, .1 + d * .5, .3 + d * .5), 2.2), out = Ease.inCubic(seg(s, .78 + d * .2, .95 + d * .05));
      const r1 = rnd(g.k, 1) - .5, r2 = rnd(g.k, 2) - .5, sc = pop * (1 - out) + .0001;
      return { x: r1 * P.scatter * .12 * pop * (1 - out * .5), y: r2 * P.scatter * .1 * pop - (g.line - (g.lineCount - 1) / 2) * 0, rot: (rnd(g.k, 4) - .5) * 2 * P.tilt * Math.PI / 180 * pop, sx: sc, sy: sc, op: sc > .02 ? 1 : 0 }; };
    let L = E.letters(anim, tt);
    if (P.merge > 0) L = F.goo(E, L, P.merge, .5);
    L = F.inflate(E, L, P.puff, E.ink, hex3(P.rim), [-.4, .6], P.gloss, 0);
    return F.out(E, L);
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
    L = F.displace(E, L, P.wobble, P.wobbleScale, tt * 2.5, .6);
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
    const push = 1 + (P.push - 1) * Ease.inOutCubic(1 - seg(s, .2, .55)) * (1 - seg(s, .9, 1) * 0);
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
