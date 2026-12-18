// Batch 5: op-art fields, heat/palette maps, tracking HUDs, tape/console overlays. All on fxkit blocks.
"use strict";
const T5 = (E, t) => E.letters(() => ({}), t);
const hx5 = h => { h = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };

// 0157 flowing contour stripes: black/white stripes following a slowly flowing noise field; your letters bend the stripes,
// half a stripe out of step, so they read as a fault line in the pattern.
FX.register({ id: "op-flow", name: "Op-art flow", from: "Saved GIF 0157", duration: 1.35,
  desc: "Black and white stripes flowing like contour lines; your letters shift the stripes half a step so they show as a break in the pattern.",
  look: { bg: "#ffffff", ink: "#000000", font: "Archivo Black", weight: 400, upper: true, text: "OP", size: 0.45, aspect: "1:1" },
  params: { freq: [1, 20, 5, 0.1, "stripe density"], flow: [0, 3, 1, 0.01, "flow speed"], shift: [0, 1, 0.5, 0.01, "how far letters shift the stripes"], soft: [0, 20, 3, 0.1, "soft letter edge"] },
  render(E, P, t) { const D = 1.35, tt = A.time(t, D); return K.op(E, T5(E, tt), 0, { freq: P.freq, t: Math.sin(tt / D * 2 * Math.PI) * P.flow, shift: P.shift, soft: P.soft }); } });

// 0275 hypnotic pinwheel: white blades on black, the blades twist into a spiral, tighten into a checker, unwind; letters invert it.
FX.register({ id: "op-spiral", name: "Hypno spiral", from: "Saved GIF 0275", duration: 4.5,
  desc: "A black and white pinwheel that twists into a tight spiral and unwinds; your letters invert the blades.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "SLEEP", size: 0.25, aspect: "1:1" },
  params: { blades: [2, 40, 10, 1, "blades"], twist: [0, 12, 6, 0.1, "max twist"], spin: [-3, 3, 0.5, 0.01, "spin"], invert: [0, 1, 0.5, 0.01, "letters invert"], disc: [0.2, 1, 0.45, 0.01, "disc size"] },
  render(E, P, t) { const D = 4.5, tt = A.time(t, D), tw = Math.sin(tt / D * Math.PI) ** 2 * P.twist;
    const op = K.op(E, T5(E, tt), 1, { freq: P.blades * 2, twist: tw, spin: P.spin, t: tt, shift: P.invert, soft: 0 });
    return E.run(`uniform float uR; void main(){ float d=length((vUv-.5)*aspect()); float a=smoothstep(uR+.004,uR-.004,d); vec3 c=texture(uA,vUv).rgb; o=vec4(mix(uBg,c,max(a,texture(uText,vUv).a)),1.); }`, { uA: op, uR: P.disc }); } });

// 0284 diagonal zigzag: nested diamond stripes; inside the letters the stripes run the other way and drift.
FX.register({ id: "op-zigzag", name: "Zigzag field", from: "Saved GIF 0284", duration: 2.7,
  desc: "Nested diamond zigzag stripes crawling outward; your letters cut the stripes out of step so they pop from the pattern.",
  look: { bg: "#ffffff", ink: "#000000", font: "Archivo Black", weight: 400, upper: true, text: "ZIG", size: 0.4, aspect: "1:1" },
  params: { freq: [1, 30, 9, 0.1, "stripe density"], crawl: [0, 4, 1, 0.01, "crawl"], shift: [0, 1, 0.5, 0.01, "letter shift"] },
  render(E, P, t) { const D = 2.7, tt = A.time(t, D); return K.op(E, T5(E, tt), 2, { freq: P.freq, t: tt / D * P.crawl, shift: P.shift, soft: 0 }); } });

// 0252 moire: two fine line gratings, the one inside your letters slowly rotating, so the overlap throws moving moire bands.
FX.register({ id: "op-moire", name: "Moire", from: "Saved GIF 0252", duration: 3,
  desc: "Fine line gratings; the grating inside your letters slowly turns against the one outside, throwing moving moire bands.",
  look: { bg: "#ffffff", ink: "#000000", font: "Archivo Black", weight: 400, upper: true, text: "MOIRE", size: 0.25, aspect: "1:1" },
  params: { freq: [3, 60, 12, 0.5, "line density"], turn: [0, 1.5, 0.5, 0.01, "how far the inside grating turns"] },
  render(E, P, t) { const D = 3, tt = A.time(t, D), a = Math.sin(tt / D * 2 * Math.PI) * P.turn;
    const L = E.blur(T5(E, tt), 1.5 * E.scale);
    return E.run(`uniform float uF,uA2; void main(){ vec2 p=(vUv-.5)*aspect()*4.; float m=texture(uA,vUv).a;
      float s1=sin(p.y*uF*6.2831), s2=sin(dot(p,vec2(sin(uA2),cos(uA2)))*uF*6.2831*1.02);
      float l1=smoothstep(-.2,.2,s1), l2=smoothstep(-.2,.2,s2); float v=mix(l1,l1*l2,m); o=vec4(mix(uInk,uBg,v),1.); }`, { uA: L, uF: P.freq, uA2: a }); } });

// 0372 ring moire: two discs of fine concentric rings slide together; where they overlap, and inside your letters, the rings
// interfere into flickering moire petals.
FX.register({ id: "ring-moire", name: "Ring moire", from: "Saved GIF 0372", duration: 7.3,
  desc: "Two discs of fine concentric rings slide into each other; the overlap and your letters fill with interference petals.",
  look: { bg: "#ffffff", ink: "#000000", font: "Archivo Black", weight: 400, upper: true, text: "MERGE", size: 0.2, aspect: "16:9" },
  params: { rings: [6, 120, 24, 1, "ring density"], radius: [0.1, 0.6, 0.42, 0.01, "disc size"] },
  render(E, P, t) { const D = 7.3, tt = A.time(t, D), k = Ease.inOutCubic(Math.min(1, tt / D * 1.15)), off = .03 + .23 * (1 - k);
    const L = T5(E, tt);
    return E.run(`uniform float uN,uR,uO; void main(){ vec2 p=(vUv-.5)*aspect(); vec2 c1=vec2(-uO*aspect().x,0.), c2=vec2(uO*aspect().x,0.);
      float d1=length(p-c1), d2=length(p-c2); float in1=step(d1,uR), in2=step(d2,uR); float m=texture(uA,vUv).a;
      float r1=step(0.,sin(d1/uR*uN*6.2831)), r2=step(0.,sin(d2/uR*uN*1.04*6.2831)); float r3=step(0.,sin((d1+.004)/uR*uN*6.2831+m*3.14));
      float ink=0.; if(in1>0.&&in2>0.) ink=abs(r1-r2); else if(in1>0.) ink=r1; else if(in2>0.) ink=r2;
      ink=mix(ink,abs(ink-r3*(in1+in2>0.?1.:0.)),m);
      o=vec4(mix(uBg,uInk,ink),1.); }`, { uA: L, uN: P.rings, uR: P.radius, uO: off }); } });

// 0421 rainbow camouflage: a diagonal rainbow stripe field; the letters are the same stripes shifted and speckled, so the word
// is half hidden and only reads by the break.
FX.register({ id: "rainbow-camo", name: "Rainbow camo", from: "Saved GIF 0421", duration: 0.52,
  desc: "Diagonal rainbow stripes everywhere; your letters are the same stripes shifted and speckled, half hidden in the pattern.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "TECHNIQUE", size: 0.16, aspect: "16:9" },
  params: { freq: [1, 20, 6, 0.1, "stripes"], shift: [0, 1, 0.35, 0.01, "letter shift"], speckle: [0, 1, 0.5, 0.01, "speckle"], drift: [0, 4, 1, 0.01, "drift"] },
  render(E, P, t) { const D = .52, tt = A.time(t, D, 8);
    return E.run(`uniform float uF,uS,uSp,uT; void main(){ vec2 p=(vUv-.5)*aspect(); float m=texture(uText,vUv).a; float n=hash(floor(vUv*uRes/2.)+floor(uT*8.));
      float v=(p.x*.45+p.y)*uF+uT+m*uS+(n-.5)*uSp*m*.8; o=vec4(film(v)*1.1,1.); }`, { uF: P.freq, uS: P.shift, uSp: P.speckle, uT: tt / D * A.snap(P.drift) }); } });   // whole colour cycles per loop: seamless

// 0190 heat signature: the word glows like a thermal camera: white-hot core, yellow, orange, deep red air; then the palette
// flips to a cold one (pale cyan with a dark blue core).
FX.register({ id: "heat-glow", name: "Heat signature", from: "Saved GIF 0190", duration: 1.01,
  desc: "Your word as a thermal camera sees it: white-hot core fading through orange into deep red, then flipping to a cold blue palette.",
  look: { bg: "#4a1000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "HEAT", size: 0.3, aspect: "1:1" },
  params: { spread: [2, 120, 40, 0.5, "how far the heat spreads"], breathe: [0, 1, 0.3, 0.01, "breathing"], cold: [0, 1, 0.38, 0.01, "part of the loop in cold palette"] },
  render(E, P, t) { const D = 1.01, tt = A.time(t, D), b = 1 + Math.sin(tt / D * 2 * Math.PI) * P.breathe * .3;
    const L = T5(E, tt), s = E.run(`uniform float uBr; void main(){ float a=texture(uA,vUv).a, b2=texture(uB,vUv).a; o=vec4(clamp(a*.55+b2*.75*uBr,0.,1.)); }`, { uA: L, uB: E.blur(L, P.spread * E.scale), uBr: b });
    const hot = [[0, [.28, .02, 0]], [.3, [.62, .08, .02]], [.55, [.95, .45, .05]], [.75, [1, .8, .35]], [1, [1, .98, .85]]];
    const cold = [[0, [.72, .92, 1]], [.4, [.55, .85, 1]], [.7, [.1, .35, .85]], [1, [.02, .05, .2]]];
    return K.heat(E, s, tt / D > 1 - P.cold ? cold : hot); } });

// 0168 thermal noise bands: vertical noisy bands in a purple/orange/green false-colour palette; the word is a hot patch.
FX.register({ id: "thermal-bands", name: "Thermal bands", from: "Saved GIF 0168", duration: 1.68,
  desc: "Grainy vertical bands in a false-colour palette (purple, orange, green); your word sits in them as a hot patch, everything jittering.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "SCAN", size: 0.3, aspect: "1:1" },
  params: { bands: [2, 40, 9, 0.5, "bands"], grain: [0, 1, 0.5, 0.01, "grain"], word: [0, 1, 0.35, 0.01, "word heat"], fps: [0, 30, 12, 1, "frame rate"] },
  render(E, P, t) { const D = 1.68, tt = A.time(t, D, P.fps);
    const s = E.run(`uniform float uN,uG,uW,uT; void main(){ float m=texture(uA,vUv).a; float x=vUv.x*uN; float band=noise(vec2(floor(x)+.5*fract(x),vUv.y*2.+floor(uT*10.)*.37));
      float v=band*.75+ (hash(floor(vUv*uRes/3.)+floor(uT*30.))-.5)*uG*.35 + m*uW; o=vec4(clamp(v,0.,1.)); }`, { uA: E.blur(T5(E, tt), 6 * E.scale), uN: P.bands, uG: P.grain, uW: P.word, uT: tt });
    return K.heat(E, s, [[0, [.15, .12, .45]], [.3, [.45, .2, .65]], [.5, [.95, .35, .25]], [.68, [1, .55, .2]], [.85, [.6, .8, .3]], [1, [.85, 1, .55]]]); } });

// 0028 posterised palette cycle: a few flat colour levels of a noise field (blue, green, red, plum), the levels cycling colours
// every couple of frames; the word is pushed into the top level.
FX.register({ id: "poster-cycle", name: "Poster cycle", from: "Saved GIF 0028", duration: 1.6,
  desc: "Flat posterised colour levels (sky blue, green, red, plum) churning and cycling every couple of frames; your word is punched into one level.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "LOUD", size: 0.32, aspect: "1:1" },
  params: { levels: [2, 8, 4, 1, "colour levels"], detail: [1, 20, 6, 0.1, "detail"], fps: [1, 30, 5, 1, "frame rate"] },
  render(E, P, t) { const D = 1.6, tt = A.time(t, D, P.fps), st = Math.floor(tt * P.fps);
    return E.run(`uniform float uL,uD,uS; void main(){ float m=texture(uA,vUv).a; float n=fbm(vUv*aspect()*uD+uS*.73); n=mix(n,1.05,m*.9);
      float q=floor(n*uL+uS)/uL; vec3 pal[4]=vec3[4](vec3(.45,.62,.8),vec3(.45,.75,.3),vec3(.85,.25,.25),vec3(.33,.18,.3));
      int i=int(mod(floor(n*uL)+uS,4.)); o=vec4(pal[i],1.); }`, { uA: E.blur(T5(E, tt), 2 * E.scale), uL: P.levels, uD: P.detail, uS: st }); } });

// 0198 duotone cycle: grainy two-colour silhouette; the pair of colours swaps every half second (orange/white, green/white,
// white on orange, dark on mint) with the word flipping between light and dark.
FX.register({ id: "duotone-cycle", name: "Duotone cycle", from: "Saved GIF 0198", duration: 2.12,
  desc: "Your word as a grainy two-colour print, cycling colour pairs (orange, green, mint) and flipping light and dark.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "SIDE", size: 0.34, aspect: "1:1" },
  params: { grain: [0, 1, 0.35, 0.01, "grain"], glow: [0, 60, 18, 0.5, "soft edge glow"], vignette: [0, 1, 0.6, 0.01, "dark corners"] },
  render(E, P, t) { const D = 2.12, tt = A.time(t, D), pairs = [["#2a0e02", "#ffffff", "#ff6a1a"], ["#002a14", "#ffffff", "#17c45a"], ["#ff9a2a", "#000000", "#fff2c0"], ["#0f9b6a", "#03100b", "#bff5dd"]],
      p = pairs[Math.floor(tt / D * 4) % 4], L = T5(E, tt);
    return E.run(`uniform vec3 uC0,uC1,uC2; uniform float uG,uV,uT; void main(){ float a=texture(uA,vUv).a, b=texture(uB,vUv).a; float n=hash(floor(vUv*uRes/1.5)+floor(uT*24.))-.5;
      vec3 bg=mix(uC0,uC2,b*.7); float v=1.-uV*.7*pow(length(vUv-.5)*1.4,2.); vec3 c=mix(bg,uC1,a)*v+n*uG*.25; o=vec4(c,1.); }`,
      { uA: L, uB: E.blur(L, P.glow * E.scale), uC0: hx5(p[0]), uC1: hx5(p[1]), uC2: hx5(p[2]), uG: P.grain, uV: P.vignette, uT: tt }); } });

// 0081 face tracker: green and pale tracking boxes jump between the letters, one main box locked on, its contents blown out
// with a bright violet glow; boxes jitter, lose and re-acquire targets.
FX.register({ id: "tracker-boxes", name: "Tracking boxes", from: "Saved GIF 0081", duration: 1.44,
  desc: "Surveillance tracking boxes jump between your letters, one locked on with a blown-out violet glow, the rest jittering and re-acquiring.",
  look: { bg: "#16181f", ink: "#c9ccd6", font: "Space Grotesk", weight: 700, upper: true, text: "TRACKED", size: 0.2, aspect: "16:9" },
  params: { boxes: [1, 12, 4, 1, "boxes"], jitter: [0, 1, 0.4, 0.01, "jitter"], glow: [0, 3, 1.4, 0.01, "lock glow"], fps: [1, 30, 11, 1, "frame rate"] },
  render(E, P, t) { const D = 1.44, tt = A.time(t, D, P.fps), st = Math.floor(tt * P.fps), B = E.glyphBoxes(.95), n = B.length;
    const lock = Math.floor(rnd(Math.floor(st / 6), 9) * n), L = T5(E, tt);
    const hot = E.run(`uniform vec4 uR; void main(){ vec2 p=vUv*uRes; vec2 q=vec2(p.x,uRes.y-p.y); float in_=step(uR.x,q.x)*step(q.x,uR.x+uR.z)*step(uR.y,q.y)*step(q.y,uR.y+uR.w); o=texture(uA,vUv)*in_; }`,
      { uA: L, uR: B[lock] ? [B[lock].x, B[lock].y, B[lock].w, B[lock].h] : [0, 0, 0, 0] });
    const ov = E.canvasLayer((x, w, h) => { x.lineWidth = Math.max(1, 2.2 * E.scale);
      for (let i = 0; i < P.boxes; i++) { const k = i === 0 ? lock : Math.floor(rnd(st + i * 13, i) * n), b = B[k]; if (!b) continue; const j = P.jitter * E.scale * 14, s = i === 0 ? 1.05 : .85 + rnd(st, i + 3) * .5;
        const bw = b.w * s, bh = b.h * s * .8, bx = b.x + b.w / 2 - bw / 2 + (rnd(st, i) - .5) * j, by = b.y + b.h / 2 - bh / 2 + (rnd(st, i + 7) - .5) * j;
        x.strokeStyle = i === 0 ? "rgba(235,235,255,.9)" : (i % 2 ? "rgba(90,230,120,.95)" : "rgba(170,240,200,.8)"); x.strokeRect(bx, by, bw, bh);
        if (i % 2) { x.strokeStyle = "rgba(90,230,120,.6)"; x.strokeRect(bx + bw * .12, by + bh * .12, bw * .76, bh * .76); } } });
    const glow = F.glow(E, F.colour(E, hot, [.85, .75, 1]), 16, P.glow, [.55, .35, 1]);
    return F.out(E, F.over(E, ov, F.over(E, glow, L))); } });

// 0326 object detection: every letter gets a labelled detection box (magenta, green, teal) with a little tag and a confidence;
// the boxes re-detect every few frames, sizes and labels flickering.
FX.register({ id: "detect-labels", name: "Detection labels", from: "Saved GIF 0326", duration: 2.38,
  desc: "Every letter gets a computer-vision detection box with a tag and a confidence score, magenta, green and teal, re-detecting every few frames.",
  look: { bg: "#1a1418", ink: "#f2e6ea", font: "Archivo Black", weight: 400, upper: true, text: "OBJECTS", size: 0.2, aspect: "16:9" },
  params: { extra: [0, 20, 8, 1, "extra boxes"], fps: [1, 30, 14, 1, "frame rate"], label: [0, 1, 1, 1, "show tags"] },
  render(E, P, t) { const D = 2.38, tt = A.time(t, D, P.fps), st = Math.floor(tt * P.fps / 3), B = E.glyphBoxes(.95), cols = ["#ff2bd6", "#39ff5a", "#3fd6c8", "#ff2bd6"];
    const ov = E.canvasLayer((x, w, h) => { const lw = Math.max(1, 2 * E.scale); x.lineWidth = lw; x.font = `700 ${Math.round(13 * E.scale * 1.4)}px "IBM Plex Mono", monospace`; x.textBaseline = "top";
      const all = B.map((b, i) => ({ ...b, i, lab: (b.g.ch || "obj").toLowerCase() }));
      for (let i = 0; i < P.extra; i++) { const b = B[Math.floor(rnd(st, i + 40) * B.length)]; if (b) all.push({ x: b.x - b.w * rnd(st, i), y: b.y - b.h * .3 * rnd(st, i + 2), w: b.w * (1 + 2 * rnd(st, i + 3)), h: b.h * (1 + rnd(st, i + 4)), i: i + 99, lab: ["word", "glyph", "shape", "sign"][i % 4] }); }
      all.forEach(b => { const c = cols[b.i % 3], jx = (rnd(st, b.i) - .5) * 6 * E.scale; x.strokeStyle = c; x.strokeRect(b.x + jx, b.y, b.w, b.h);
        if (P.label > .5) { const tx = `${b.lab} ${(.6 + .39 * rnd(st, b.i + 5)).toFixed(2)}`, tw = x.measureText(tx).width + 6 * E.scale, th = 17 * E.scale * 1.4 * .85;
          x.fillStyle = c; x.fillRect(b.x + jx, b.y - th, tw, th); x.fillStyle = "#111"; x.fillText(tx, b.x + jx + 3 * E.scale, b.y - th + 2 * E.scale); } }); });
    return F.out(E, F.over(E, ov, T5(E, tt))); } });

// 0089 / 0327 VCR on-screen display: your text in the blocky cyan/white OSD lettering of a tape deck, with a level meter, a
// timecode counting up and PLAY / LOCK flags, over slightly wobbly tape noise.
FX.register({ id: "vcr-osd", name: "VCR display", from: "Saved GIF 0089 + 0327", duration: 1.24,
  desc: "Your text as a tape deck's on-screen display: boxed white OSD lettering, level meters, a running timecode and PLAY / LOCK, over wobbly tape noise.",
  look: { bg: "#0c1110", ink: "#e9f1ef", font: "Space Mono", weight: 700, upper: true, text: "DIGITAL NR", size: 0.12, aspect: "4:3" },
  params: { noise: [0, 1, 0.35, 0.01, "tape noise"], meters: [0, 1, 1, 1, "level meters"], code: [0, 1, 1, 1, "timecode"], wobble: [0, 1, 0.3, 0.01, "tape wobble"] },
  render(E, P, t) { const D = 1.24, tt = A.time(t, D, 25), fr = Math.floor(tt * 25);
    const ov = E.canvasLayer((x, w, h) => { const s = E.scale, u = Math.min(w, h) / 360; x.strokeStyle = "#e9f1ef"; x.fillStyle = "#e9f1ef"; x.lineWidth = 2 * u;
      const bx = E.box ? E.box[0] * w : w * .2, by = E.box ? (1 - E.box[3]) * h : h * .4, bw = E.box ? (E.box[2] - E.box[0]) * w : w * .6, bh = E.box ? (E.box[3] - E.box[1]) * h : h * .2;
      x.beginPath(); x.roundRect ? x.roundRect(bx - 8 * u, by - 4 * u, bw + 16 * u, bh + 8 * u, 6 * u) : x.rect(bx - 8 * u, by - 4 * u, bw + 16 * u, bh + 8 * u); x.stroke();
      x.font = `700 ${14 * u}px "Space Mono", monospace`; x.textBaseline = "top"; x.fillText("Hi-Fi", 10 * u, by); x.strokeRect(8 * u, by - 2 * u, 52 * u, 18 * u);
      if (P.meters > .5) for (let r = 0; r < 2; r++) { const y = by + bh + 18 * u + r * 16 * u; x.fillText(r ? "R" : "L", 10 * u, y); const lv = 10 + Math.floor((Math.sin(fr * .7 + r) * .5 + .5) * 14);
        for (let i = 0; i < 24; i++) { x.globalAlpha = i < lv ? 1 : .25; x.fillStyle = i > 19 ? "#ff5a5a" : "#e9f1ef"; x.fillRect(28 * u + i * 9 * u, y + 3 * u, 6 * u, 9 * u); } x.globalAlpha = 1; x.fillStyle = "#e9f1ef"; }
      if (P.code > .5) { const f = 48 * 60 * 25 + 18 * 25 + fr * 3, tc = `TCR 00:${String(Math.floor(f / 1500) % 60).padStart(2, "0")}:${String(Math.floor(f / 25) % 60).padStart(2, "0")}.${String(f % 25).padStart(2, "0")}`;
        x.font = `700 ${13 * u}px "Space Mono", monospace`; const tw = x.measureText(tc).width; x.fillStyle = "rgba(0,0,0,.75)"; x.fillRect(w / 2 - tw / 2 - 8 * u, h - 52 * u, tw + 16 * u, 38 * u);
        x.fillStyle = "#fff"; x.fillText(tc, w / 2 - tw / 2, h - 49 * u); x.fillText("PLAY", w / 2 - tw / 2 + 10 * u, h - 32 * u); x.fillText("LOCK", w / 2 + tw / 2 - 50 * u, h - 32 * u); } });
    const all = F.over(E, ov, T5(E, tt));
    return E.run(`uniform float uN,uW,uF; void main(){ float row=floor(vUv.y*uRes.y/2.); float wob=(noise(vec2(row*.05,uF*.9))-.5)*uW*.006; vec4 c=texture(uA,vUv+vec2(wob,0.));
      float n=hash(vec2(floor(vUv.x*uRes.x/2.),row)+uF)*uN*.18; float line=step(.985,hash(vec2(row,uF)))*uN*.5;
      vec3 col=mix(uBg,c.rgb/max(c.a,1e-3),c.a)+n+line; o=vec4(col,1.); }`, { uA: all, uN: P.noise, uW: P.wobble, uF: fr }); } });

// 0131 EMERGENCY: Evangelion-style warning banner. Orange and black hazard chevrons scroll along the top and bottom, a red rule,
// your word huge in orange-red sliding sideways, small caption lines, the whole thing flashing off every other beat.
FX.register({ id: "hazard-banner", name: "Emergency banner", from: "Saved GIF 0131", duration: 1.1,
  desc: "A warning banner: orange and black hazard chevrons scrolling top and bottom, your word huge in orange-red sliding across, flashing off and on.",
  look: { bg: "#100503", ink: "#ff5a1a", font: "Anton", weight: 400, upper: true, text: "EMERGENCY", size: 0.22, aspect: "16:9" },
  params: { scroll: [0, 2, 0.6, 0.01, "scroll speed"], flash: [0, 1, 1, 1, "flash off and on"], stripes: [0.05, 0.4, 0.22, 0.005, "stripe band height"] },
  render(E, P, t) { const D = 1.1, tt = A.time(t, D, 10), on = P.flash < .5 || Math.floor(tt * 10) % 4 !== 1;
    const L = T5(E, tt);
    return E.run(`uniform float uS,uOn,uH,uT; void main(){ vec2 p=vUv; float band=step(1.-uH,p.y)+step(p.y,uH); float x=p.x*uRes.x/uRes.y;
      float chev=step(.5,fract((x+abs(p.y-.5)*1.2)*3.+uT*uS*3.)); vec3 hz=mix(vec3(.06,.02,0.),vec3(1.,.45,.05),chev);
      float rule=smoothstep(.006,0.,abs(p.y-(1.-uH-.02)))+smoothstep(.006,0.,abs(p.y-(uH+.02)));
      vec2 q=vec2(fract(p.x+uT*uS*.5),p.y); float a=texture(uA,q).a; vec3 c=uBg*(1.+.6*smoothstep(.5,0.,abs(p.y-.5)));
      c=mix(c,hz,band); c+=rule*vec3(.9,.15,.05); c=mix(c,uInk,a*(1.-band)); c*=mix(.18,1.,uOn); o=vec4(c,1.); }`, { uA: L, uS: P.scroll, uOn: on ? 1 : 0, uH: P.stripes, uT: tt }); } });

// 0258 LCD display: your text in green seven-segment style digits on a dark LCD with ghost segments, scrolling past at an angle
// under a moving sheen.
FX.register({ id: "lcd-scroll", name: "LCD panel", from: "Saved GIF 0258", duration: 0.51,
  desc: "Your text in green LCD segments with faint ghost segments behind, the panel tilted and scrolling under a moving sheen.",
  look: { bg: "#050d0b", ink: "#9ef7cf", font: "Major Mono Display", weight: 400, upper: true, text: "800C 4.1", size: 0.22, italic: true, aspect: "4:3" },
  params: { ghost: [0, 1, 0.18, 0.01, "ghost segments"], tilt: [0, 0.5, 0.2, 0.01, "tilt"], sheen: [0, 1, 0.5, 0.01, "sheen"], scroll: [0, 1, 0.12, 0.01, "scroll"] },
  render(E, P, t) { const D = .51, tt = A.time(t, D, 30), L = E.blur(T5(E, tt), .8 * E.scale);
    return E.run(`uniform float uG,uTl,uSh,uSc,uT; void main(){ vec2 p=vUv-.5; p.y+=p.x*uTl; p.x+=uT*uSc; vec2 q=p+.5;
      float a=texture(uA,fract(q)).a; float seg=step(.5,fract(q.y*uRes.y/6.))*.15+.85; float ghost=texture(uA,fract(q+vec2(.0,.0))*vec2(1.,1.)).a;
      float row=step(.92,fract(q.y*1.9))*0.; float lcd=uG*(1.-a)*step(.3,fract(q.x*28.))*step(.2,fract(q.y*9.)) *.35;
      float sh=smoothstep(.15,0.,abs(vUv.x+vUv.y-1.-sin(uT*6.2831)*.6))*uSh;
      vec3 c=uBg+uInk*(a*seg+lcd)+uInk*texture(uB,fract(q)).a*.5+vec3(.35,.6,.5)*sh*.35; o=vec4(c,1.); }`, { uA: L, uB: E.blur(L, 10 * E.scale), uG: P.ghost, uTl: P.tilt, uSh: P.sheen, uSc: P.scroll, uT: tt / D }); } });
