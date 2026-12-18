// Batch 1. Each effect re-creates one of Rowan's focus GIFs (number = position in the breakdown, notes/breakdown.md).
"use strict";

// #1 Power -> your -> pulse. Built the After Effects way: per-letter scale keyframes + Echo + chromatic zoom blur + glow.
FX.register({ id: "stretch-echo", name: "Stretch echo swap", from: "GIF #1", duration: 0.96, perLine: true,
  desc: "Each line rests, shoots up tall letter by letter dragging stepped grey echoes, explodes into a purple/green prism smear and collapses into the next line.",
  look: { bg: "#000000", ink: "#ffffff", font: "Inter", weight: 500, upper: false, text: "Power\nyour\npulse", size: 0.11 },
  phases: [{ id: "rest", label: "word rests", dur: 0.14, ease: "linear" }, { id: "grow", label: "stretches up", dur: 0.08, ease: "snap" }, { id: "smear", label: "prism smear", dur: 0.08, ease: "smooth" }, { id: "out", label: "collapses", dur: 0.06, ease: "slow start" }],
  params: { tall: [1, 5, 3, 0.05, "how tall the letters stretch"], stagger: [0, 0.6, 0.25, 0.01, "delay between letters, left to right"],
    echoes: [0, 30, 16, 1, "number of grey trailing copies"], echoGap: [0.002, 0.03, 0.006, 0.001, "time between copies: bigger = more spread-out steps"], echoDecay: [0.5, 0.98, 0.86, 0.01, "how fast the copies fade"],
    smear: [0, 5, 2.6, 0.01, "length of the colour smear"], redSpread: [0, 2, 0.85, 0.01, "colour split: red channel reach"], greenSpread: [0, 2, 0.45, 0.01, "green reach (less = more green near the core)"], blueSpread: [0, 2, 1.1, 0.01, "blue reach (with red = the purple edges)"],
    softness: [0, 60, 22, 1, "blur on the smear"], glow: [0, 2, 0.6, 0.01, "glow"], stepFps: [0, 60, 25, 1, "0 = smooth, low = choppy like the GIF"] },
  render(E, P, t) {
    const tl = TL(this, P), N = Math.max(1, E.wordCount), L1 = tl.D, D = L1 * N;
    const tt = A.time(t, D, P.stepFps), wNow = Math.min(N - 1, Math.floor(tt / L1)), u = tt - wNow * L1;
    const grow = (g, uu) => { const d = A.delay(g, P.stagger, "left") * tl.by.grow.dur; return tl.p("grow", uu - d); };
    const anim = (g, tk) => {
      if (tk < 0) tk += D; const w = Math.min(N - 1, Math.floor(tk / L1)), uu = tk - w * L1;
      if (g.line !== w) return { op: 0 };
      const gr = grow(g, uu), col = tl.p("out", uu), sy = lerp(1, P.tall, gr) * lerp(1, .3, col);
      return { y: g.solo + (sy - 1) * g.chh * .18, x: -gr * g.cw * .15, sx: lerp(1, 1.1, gr), sy, op: 1 - col * .7 };
    };
    const echoing = tl.raw("grow", u) > 0 && tl.raw("smear", u) < 1;
    const layer = E.letters(anim, tt, echoing && P.echoes > 0 ? { n: P.echoes, dt: P.echoGap, decay: P.echoDecay, tint: k => { const v = 1 - .6 * k / P.echoes; return [v, v, v]; } } : null);
    const smearAmt = P.smear * (tl.p("smear", u) - .6 * tl.p("out", u)) + P.smear * .5 * (1 - tl.p("rest", u)) * (1 - tl.raw("grow", u)) * 0;
    let out = layer;
    if (smearAmt > 0.01) {
      const sm = F.chromaZoom(E, layer, [0.5, 0.5], smearAmt, [0.05, 1], [P.redSpread, P.greenSpread, P.blueSpread]);
      const soft = E.blur(F.dirBlur(E, sm, 90, P.softness * 3), P.softness * 0.4 * E.scale);
      out = F.add(E, soft, layer, 1 - Math.min(1, smearAmt));
    }
    if (P.glow > 0) out = F.glow(E, out, 30, P.glow * (smearAmt > .01 ? 1 : .3));
    return F.out(E, out);
  } });

// #9 liquid pulse: animated Bulge + gooey melt inside the lens (blur + threshold) + pink fill / violet glow + expanding oval rings
FX.register({ id: "liquid-pulse", name: "Liquid pulse", from: "GIF #9", duration: 1.8,
  desc: "A liquid lens swells through the word: inside it the letters melt pink with a violet glow, the word throbs, violet oval rings ripple out to the sides, then it settles clean.",
  look: { bg: "#000000", ink: "#e9e9ee", font: "Inter", weight: 500, upper: false, text: "Pulse", size: 0.28 },
  phases: [{ id: "rest", label: "still", dur: 0.25, ease: "linear" }, { id: "swell", label: "lens swells", dur: 0.45, ease: "smooth" }, { id: "ripple", label: "ripples", dur: 0.5, ease: "smooth" },
    { id: "settle", label: "settles", dur: 0.45, ease: "smooth" }, { id: "rest2", label: "still", dur: 0.25, ease: "linear" }],
  params: { bulge: [0, 2, 0.7, 0.01, "how much the liquid lens magnifies"], radius: [0.05, 0.8, 0.36, 0.005, "size of the liquid lens"], melt: [0, 60, 26, 1, "how much letters melt together inside the lens"], travel: [0, 1, 0.5, 0.01, "how far the lens moves across the word"], pink: "#ff9be6", violet: "#6c5cff", glow: [0, 2, 1, 0.01], rings: [0, 1, 0.8, 0.01, "brightness of the ripple rings"], stepFps: [0, 30, 10, 1] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D, P.stepFps), s = tt / tl.D;
    const env = tl.p("swell", tt) * (1 - tl.p("settle", tt));
    const throb = 1 - .28 * env * (.5 + .5 * Math.sin(s * 30 - 1.2));
    const base = E.letters(g => ({ sx: throb, sy: throb }), tt);
    const [x0, y0, x1, y1] = E.box, cy = (y0 + y1) / 2;
    const c = [lerp(x0, x1, .28 + P.travel * (tl.p("swell", tt) * .5 + tl.p("ripple", tt) * .5)), cy];
    const R = P.radius * (.45 + .7 * env);
    const bul = F.bulge(E, base, c, R, P.bulge * env);
    const melted = F.goo(E, bul, P.melt * env + .01, .42);
    const liquid = E.run(`uniform vec2 uCen; uniform float uR,uEnv; uniform vec3 uPink,uVio; void main(){
        vec2 d=(vUv-uCen)*aspect(); float g=smoothstep(1.,.35,length(d)/uR)*uEnv;
        vec4 sharp=texture(uA,vUv), melt=texture(uB,vUv); float inner=texture(uC,vUv).a;
        float a=mix(sharp.a,melt.a,g);
        vec3 fill=mix(uVio,uPink,smoothstep(.3,.9,inner)); fill=mix(fill,vec3(1.),smoothstep(.92,1.,inner)*.5);
        vec3 col=mix(uInk,fill,smoothstep(.05,.5,g));
        o=vec4(col*a,a); }`, { uA: bul, uB: melted, uC: E.blur(melted, 7 * E.scale), uCen: c, uR: R * 1.2, uEnv: env, uPink: hex3(P.pink), uVio: hex3(P.violet) });
    // violet glow behind the melted part + oval rings travelling outward
    const glow = E.blur(E.run(`uniform vec3 uVio; void main(){ float a=texture(uA,vUv).a; o=vec4(uVio*a,a); }`, { uA: melted, uVio: hex3(P.violet) }), 34 * E.scale, null, 0.5);
    const ringT = tl.raw("ripple", tt) * .7 + tl.raw("settle", tt) * .3;
    const out = E.run(`uniform float uEnv,uG,uRings,uRT; uniform vec3 uVio; void main(){ vec4 L=texture(uA,vUv), G=min(texture(uB,vUv)*uG*uEnv*2.2,vec4(1));
        vec2 cc=vec2((uBox.x+uBox.z)*.5,(uBox.y+uBox.w)*.5); vec2 d=(vUv-cc)/vec2((uBox.z-uBox.x)*.62,(uBox.w-uBox.y)*1.2);
        float r=length(d); float side=smoothstep(.25,.75,abs(d.x)/max(r,1e-4));
        float ring=0.; for(int i=0;i<3;i++){ float fi=float(i); float rt=uRT-fi*.18; if(rt<=0.||rt>=1.) continue;
          float rad=.78+rt*.32; ring+=exp(-pow((r-rad)*14.,2.))*sin(rt*PI)*side; }
        ring*=uRings; vec4 R=vec4(uVio*ring,ring*.9);
        vec4 bg=G+R*(1.-G.a); o=L+bg*(1.-L.a); }`, { uA: liquid, uB: glow, uEnv: env, uG: P.glow, uRings: P.rings, uRT: ringT, uVio: hex3(P.violet) });
    return F.out(E, E.blur(out, 0));
  } });

// #25 ANCESTRA: letters scale up from a squashed line + horizontal directional blur while squashed + Bend on the ends + red glow
FX.register({ id: "ember-streak", name: "Ember streak title", from: "GIF #25", duration: 7.3,
  desc: "From darkness a red streak of light fades in, opens vertically into glowing cream letters with the ends flaring up, holds, then closes back into the streak and fades out.",
  look: { bg: "#0b0507", ink: "#ffe6cf", font: "Syne", weight: 700, upper: true, text: "ANCESTRA", size: 0.15, tracking: 0.06 },
  phases: [{ id: "dark", label: "darkness", dur: 0.6, ease: "linear" }, { id: "appear", label: "streak appears", dur: 0.9, ease: "smooth" }, { id: "open", label: "opens", dur: 1.1, ease: "smooth" },
    { id: "hold", label: "hold", dur: 2.6, ease: "linear" }, { id: "close", label: "closes", dur: 0.9, ease: "smooth" }, { id: "vanish", label: "streak fades", dur: 0.8, ease: "smooth" }, { id: "dark2", label: "darkness", dur: 0.4, ease: "linear" }],
  params: { streak: [0, 1600, 900, 1, "length of the light streak when closed"], streakWidth: [1, 4, 2.6, 0.01, "how wide the letters spread when closed"], flare: [0, 0.2, 0.05, 0.001, "how much the ends curl up while opening"],
    wobble: [0, 0.6, 0.18, 0.005, "liquid wobble while it opens and as a streak"], glow: [0, 3, 1.2, 0.01, "glow strength"], red: "#d0142c", core: [0, 1, 0.85, 0.01, "how cream (vs red) the letters are"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D);
    const vis = tl.p("appear", tt) * (1 - tl.p("vanish", tt)), open = tl.p("open", tt) * (1 - tl.p("close", tt)), closed = 1 - open;
    const sy = Math.max(.12, open), wx = 1 + closed * (P.streakWidth - 1);
    const letters = E.letters(g => ({ x: (g.u - .5) * (wx - 1), sx: wx, sy, op: Math.min(8, .9 / sy) * vis }), tt);
    let L = E.blur(F.dirBlur(E, letters, 0, P.streak * Math.pow(closed, 1.5)), 34 * closed * E.scale);
    L = F.fade(E, L, 1 + Math.pow(closed, 1.5) * P.streak / 1600);
    L = F.displace(E, L, P.wobble * (4 * open * (1 - open) + .35 * closed), 3, tt, .8);
    L = F.bend(E, L, P.flare * 4 * open * (1 - open), 6);
    const red = hex3(P.red);
    const halo = F.tint(E, E.blur(L, (26 + 40 * closed) * E.scale, null, 0.5), red);
    const core = F.fade(E, F.tint(E, E.blur(L, 8 * closed * E.scale), mix3(E.ink, red, closed * (1 - P.core) + closed * .5), 1), .3 + .7 * open);
    const out = E.run(`uniform float uG,uCl; void main(){ vec4 h=texture(uA,vUv)*uG, c=texture(uB,vUv); vec3 col=c.rgb+h.rgb*(1.-c.a*.6)+h.rgb*uCl*.8; float a=clamp(c.a+h.a*.9,0.,1.); col=min(col,vec3(a)); o=vec4(col,a); }`,
      { uA: halo, uB: core, uG: P.glow * (1 + closed), uCl: closed });
    return F.out(E, out);
  } });

// #26 W
FX.register({ id: "ghost-accumulate", name: "Long exposure build", from: "GIF #26", duration: 3.76,
  desc: "The word builds up out of many jittered, blurred translucent copies, like a long exposure, darkening until it is solid but never quite sharp.",
  look: { bg: "#ebeaec", ink: "#000000", font: "Archivo Black", weight: 400, upper: true, text: "W", size: 0.62 },
  params: { copies: [4, 48, 28, 1], jitter: [0, 0.15, 0.06, 0.001], blur: [0, 40, 8, 1], spray: [0, 1, 0.5, 0.01], buildEnd: [0.2, 1, 0.6, 0.01], sharpness: [0, 1, 0.55, 0.01], release: [0, 0.5, 0.15, 0.01, "unbuild at the end for a smooth loop (0 = hard reset)"] },
  render(E, P) {
    const bl = E.blur(E.run(`void main(){o=vec4(txt(vUv));}`), P.blur * E.scale);
    return E.run(`uniform float uN,uJit,uSpray,uEnd,uSharp,uRel;
      void main(){ float shown=clamp(min(uP/uEnd,uRel>0.?(1.-uP)/uRel:1.),0.,1.)*uN;   // builds up, holds, then (release) peels away so the loop is seamless
        float keep=1.;
        for(int i=0;i<48;i++){ float fi=float(i); if(fi>=uN) break; float a=clamp(shown-fi,0.,1.); if(a<=0.) break;
          vec2 j=(vec2(hash1(fi*3.1+uSeed),hash1(fi*7.7+uSeed))-.5)*uJit*(1.-.6*fi/uN);
          float s=1.+(hash1(fi*1.3)-.5)*uJit*.8;
          vec2 q=(vUv-.5)/s+.5+j;
          float m=mix(texture(uA,q).a, txt(q), uSharp*fi/uN);
          float n=noise(vUv*uRes/(3.+hash1(fi)*4.)+fi*13.);
          m*=mix(1.,smoothstep(.2,.8,n+m*.6),uSpray);
          keep*=1.-m*a*.16; }
        float al=1.-keep; o=outc(uInk,al); }`, { uA: bl, uN: P.copies, uJit: P.jitter, uSpray: P.spray, uEnd: P.buildEnd, uSharp: P.sharpness, uRel: P.release });
  } });

// #12 LOUDER: each row spins around its vertical axis (scaleX = cos, mirrored when facing away) + Echo for the long motion trails
FX.register({ id: "flip-echo", name: "Flip echo rows", from: "GIF #12", duration: 4.5,
  desc: "Every row spins around its vertical axis, mirrored when it faces away, dragging long motion-echo trails; rows spin out of phase and settle back into a stack of greys.",
  look: { bg: "#ffffff", ink: "#111111", font: "Inter", weight: 800, upper: true, text: "LOUDER\nLOUDER\nLOUDER\nLOUDER", size: 0.2, leading: 1.0 },
  params: { turns: [1, 4, 2, 1, "full spins per loop"], stagger: [0, 0.5, 0.18, 0.01, "delay between rows"], echoes: [0, 40, 26, 1, "length of the motion trails (copies)"], echoGap: [0.002, 0.04, 0.012, 0.001, "spacing of trail copies"], echoDecay: [0.6, 0.99, 0.9, 0.01, "how fast trails fade"], hold: [0, 0.6, 0.06, 0.01, "rest time at the start/end of the loop"], drift: [0, 0.3, 0.12, 0.005, "rows slide sideways while spinning"], shrink: [0, 0.8, 0.35, 0.01, "rows shrink while edge-on"], fade: [0, 0.9, 0.6, 0.01, "rows get lighter downwards"], squash: [0, 1, 0.25, 0.01, "rows also squash vertically while spinning"] },
  render(E, P, t) {
    const D = 4.5, tt = A.time(t, D), rows = Math.max(1, E.wordCount);
    const rowC = {}; E.glyphs.forEach(g => { (rowC[g.line] = rowC[g.line] || []).push(g.u); });
    const cx = Object.fromEntries(Object.entries(rowC).map(([k, v]) => [k, (Math.min(...v) + Math.max(...v)) / 2]));
    const ang = (g, tk) => { const s = ((tk % D) + D) % D / D; const d = g.line / Math.max(1, rows - 1) * P.stagger;
      const p = seg(s, P.hold * .5 + d, 1 - P.hold * .5 - (P.stagger - d)); const tr = Math.max(1, Math.round(P.turns * (.6 + .8 * rnd(g.line + 3, 9)))); return Ease.inOutCubic(p) * tr * 2 * Math.PI; };
    const anim = (g, tk) => { const a = ang(g, tk), c = Math.cos(a), spin = Math.abs(Math.sin(a));
      const v = P.fade * g.line / Math.max(1, rows - 1); const col = mix3(E.ink, [1, 1, 1], v);
      const dir = rnd(g.line + 1, 5) > .5 ? 1 : -1, dx = dir * P.drift * Math.sin(a * .5) * (.4 + .6 * rnd(g.line + 2, 6)), k = 1 - P.shrink * spin;
      return { x: (g.u - cx[g.line]) * (c * k - 1) + dx, sx: c * k, sy: (1 - P.squash * spin) * (1 - .3 * P.shrink * spin), col }; };
    const L = E.letters(anim, tt, P.echoes > 0 ? { n: P.echoes, dt: P.echoGap, decay: P.echoDecay } : null);
    return F.out(E, L);
  } });

// #3 DECAY / GHOST: drip the sharp word (columns stretched down), then blur + threshold (goo) so drips come out round like wax
FX.register({ id: "drip-melt", name: "Drip melt morph", from: "GIF #3", duration: 4.4, perLine: true,
  desc: "Thin letters swell and drip like hot wax, the word melts into the next line through a gooey merge, then dries back thin. Stepped at 10fps like the GIF.",
  look: { bg: "#000000", ink: "#ffffff", font: "Space Grotesk", weight: 500, upper: true, text: "DECAY\nGHOST", size: 0.16 },
  phases: [{ id: "hold", label: "word rests", dur: 0.9, ease: "linear" }, { id: "melt", label: "stretches + drips across", dur: 0.6, ease: "slow start" }, { id: "swap", label: "melts into next", dur: 0.25, ease: "smooth" }, { id: "dry", label: "snaps back thin", dur: 0.45, ease: "overshoot" }],
  params: { travel: [0, 0.8, 0.6, 0.01, "how far apart the words sit (the melt stretches across)"], columns: [4, 120, 46, 1, "how many separate drips"],
    goo: [0, 60, 12, 1, "how gooey/rounded everything melts"], swell: [0, 1, 0.7, 0.01, "how bold the letters swell"], ragged: [0, 1, 0.7, 0.01, "uneven drip lengths"],
    stepFps: [0, 30, 10, 1, "0 = smooth, low = choppy like the GIF"] },
  render(E, P, t) {
    const tl = TL(this, P), N = Math.max(1, E.wordCount), D = tl.D * N, tt = A.time(t, D, P.stepFps);
    const w = Math.min(N - 1, Math.floor(tt / tl.D)), u = tt - w * tl.D, nx = (w + 1) % N;
    // each word gets its own height on screen; the melt stretches from one word's place to the next one's
    const y = i => (N < 2 ? 0 : (i % 2 ? -0.5 : 0.5) * P.travel + ((((i * 0.618034 + E.seed * 0.137) % 1) + 1) % 1 - 0.5) * 0.25 * P.travel);
    const melt = tl.p("melt", u), sw = tl.p("swap", u), dry = tl.p("dry", u);
    const mixed = E.run(`uniform float uMelt,uSw,uDry,uCols,uA0,uB0,uYA,uYB,uRag;
      void main(){ float col=floor(vUv.x*uCols); float rnd=hash1(col*1.7+uSeed); float rnd2=hash1(col*3.1+7.);
        float len=(.25+.75*mix(1.,pow(rnd,1.3),uRag))*(.55+.45*rnd2);
        float span=abs(uYB-uYA)+.12, dir=uYB<uYA?1.:-1.;
        float la=span*len*uMelt, lb=span*len*(1.-uDry)*step(.001,uSw);
        float sa=0.,sb=0.; for(int i=0;i<48;i++){ float f=float(i)/47.; float k=1.-f*.25;
          sa=max(sa,word(vUv-vec2(0.,uYA)+vec2(0.,dir*la*f),uA0)*k);
          sb=max(sb,word(vUv-vec2(0.,uYB)-vec2(0.,dir*lb*f),uB0)*k); }
        o=vec4(mix(sa,sb,uSw)); }`, { uMelt: melt * (1 - sw), uSw: sw, uDry: dry, uCols: P.columns, uA0: w, uB0: nx, uYA: y(w), uYB: y(nx), uRag: P.ragged });
    const wet = Math.max(melt * (1 - sw), sw * (1 - dry));
    const g = E.blur(mixed, P.goo * E.scale * (.3 + .7 * wet));
    return F.out(E, E.run(`uniform float uWet,uSwell; void main(){ float m=texture(uA,vUv).a; float th=.5-uSwell*.4*uWet; float aa=max(fwidth(m)*1.2,.004);
        float al=smoothstep(th-aa,th+aa,m); o=vec4(uInk*al,al); }`, { uA: g, uWet: wet, uSwell: P.swell }));
  } });

// heat-map picks: thermal camera text
FX.register({ id: "thermal", name: "Thermal camera", from: "heat map picks", duration: 3,
  desc: "The word as body heat: a hot white core cooling through orange and purple into black, breathing, with sensor grain and stray warm blooms.",
  look: { bg: "#000000", ink: "#ffffff", font: "Anton", weight: 400, upper: true, text: "ETERNAL\nHUNGER", size: 0.25 },
  params: { glow: [0, 200, 110, 1], core: [0, 1.5, 0.8, 0.01], breathe: [0, 1, 0.35, 0.01], grain: [0, 1, 0.3, 0.01], blooms: [0, 1, 0.08, 0.01], map: ["inferno", "turbo", "jet", "ice"], gain: [0.3, 2, 1.1, 0.01] },
  render(E, P) {
    const m = E.run(`void main(){o=vec4(txt(vUv));}`);
    const g1 = E.blur(m, P.glow * E.scale * (1 + P.breathe * 0.5 * Math.sin(E.time * Math.PI * 2 / 3)), null, 0.5);
    const g2 = E.blur(m, 7 * E.scale);
    return E.run(`uniform float uCore,uGrain,uBlooms,uMap,uGain;
      void main(){ float h=texture(uA,vUv).a*.95 + texture(uB,vUv).a*uCore*.7 + txt(vUv)*uCore*.25;
        for(int i=0;i<5;i++){ float fi=float(i); vec2 c=vec2(hash1(fi+uSeed),hash1(fi*3.3+uSeed)); c+=.08*vec2(sin(uTime*.4+fi),cos(uTime*.3+fi*2.));
          float d=length((vUv-c)*aspect()); h+=uBlooms*.35*exp(-d*d*18.); }
        h+=(hash(vUv*uRes+floor(uTime*24.))-.5)*.18*uGrain; h*=uGain;
        vec3 c = uMap<.5?inferno(h): uMap<1.5?turbo(h): uMap<2.5?jet(h): mix(vec3(0),mix(vec3(.04,.24,.57),vec3(1),smoothstep(.5,1.,h)),smoothstep(0.,.5,h));
        float al = uTransparent>.5 ? clamp(h*1.4,0.,1.) : 1.;
        o = uTransparent>.5 ? vec4(c*al,al) : vec4(c,1.); }`, { uA: g1, uB: g2, uCore: P.core, uGrain: P.grain, uBlooms: P.blooms, uMap: ["inferno", "turbo", "jet", "ice"].indexOf(P.map), uGain: P.gain });
  } });

// heat-map picks: eye tracking. Fixations (random walk through the text, new path every loop if you want), Gaussian heat, jet colour map
FX.register({ id: "gaze-heatmap", name: "Eye-tracking heatmap", from: "heat map picks", duration: 3.4,
  desc: "Gaze lands on the text one fixation at a time; the text is only sharp where it was looked at and an eye-tracking heatmap builds up, then everything fades and a new path starts.",
  look: { bg: "#000000", ink: "#ffffff", font: "Anton", weight: 400, upper: true, text: "ETERNAL\nHUNGER", size: 0.25 },
  phases: [{ id: "look", label: "looking", dur: 2.4, ease: "linear" }, { id: "hold", label: "hold", dur: 0.5, ease: "linear" }, { id: "fade", label: "fade out", dur: 0.6, ease: "smooth" }],
  params: { fixations: [1, 24, 8, 1, "how many places the eye lands"], randomness: [0, 1, 0.6, 0.01, "0 = reads left to right, 1 = jumps around anywhere"],
    newPath: ["every loop", "always the same"], radius: [0.02, 0.3, 0.06, 0.005, "size of each hot spot"], sizeVary: [0, 1, 0.6, 0.01, "some looks last longer (bigger spots)"],
    blurRest: [0, 40, 16, 1, "blur on the parts not looked at"], dimRest: [0, 1, 0.5, 0.01, "darken the parts not looked at"], heat: [0, 1, 0.6, 0.01, "heatmap colour strength"],
    map: ["jet", "inferno", "turbo"], markers: ["none", "dots", "dots + lines"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D), loop = P.newPath === "every loop" ? Math.floor(t / tl.D) : 0;
    const N = P.fixations, pts = [], r = (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(E.seed * 997 + 13 + loop * 7919);
    const [x0, y0, x1, y1] = E.box, rows = Math.max(1, E.wordCount), rh = (y1 - y0) / rows;
    for (let i = 0; i < N; i++) {
      // reading order: march along rows left to right, then randomness pulls each look anywhere in the text
      const f = (i + .5) / N, row = Math.min(rows - 1, Math.floor(f * rows)), fx = (f * rows) % 1;
      const rx = x0 + (x1 - x0) * (0.05 + .9 * fx), ry = y1 - rh * (row + .5);
      const ax = x0 + (x1 - x0) * r(), ay = y0 + (y1 - y0) * r();
      pts.push([lerp(rx, ax, P.randomness) + (r() - .5) * .02, lerp(ry, ay, P.randomness) + (r() - .5) * .02, 1 + (r() - .5) * 1.6 * P.sizeVary]);
    }
    const flat = new Array(72).fill(0); pts.forEach((p, i) => { flat[i * 3] = p[0]; flat[i * 3 + 1] = p[1]; flat[i * 3 + 2] = p[2]; });
    const bl = E.blur(E.run(`void main(){o=vec4(txt(vUv));}`), P.blurRest * E.scale);
    const shown = tl.raw("look", tt) * N * 1.08, fade = 1 - tl.p("fade", tt);
    return E.run(`uniform float uF[72]; uniform float uN,uR,uDim,uHeat,uMk,uMap,uShown,uFade;
      float seg2(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
      void main(){ vec2 ar=aspect(); float heat=0., mk=0.; vec2 prev=vec2(-1);
        for(int i=0;i<24;i++){ float fi=float(i); if(fi>=uN) break; float a=clamp(uShown-fi,0.,1.); if(a<=0.) break; a=a*a*(3.-2.*a);
          vec2 c=vec2(uF[i*3],uF[i*3+1]); float s=uF[i*3+2]; float d=length((vUv-c)*ar); float R=uR*s;
          heat+=a*exp(-d*d/(2.*R*R*.35));
          if(uMk>.5){ float cr=.006+.006*s; mk=max(mk,a*smoothstep(.003,.0,d-cr));
            if(uMk>1.5&&prev.x>=0.) mk=max(mk,a*.7*smoothstep(.0018,.0,seg2(vUv*ar,prev*ar,c*ar))); }
          prev=c; }
        heat=clamp(heat,0.,1.)*uFade; mk*=uFade;
        float sharp=txt(vUv), soft=texture(uA,vUv).a, look=smoothstep(.05,.5,heat);
        float tx=mix(soft*(1.-uDim), sharp, look);
        vec3 hc=uMap<.5?jet(heat):uMap<1.5?inferno(heat):turbo(heat); float ha=uHeat*smoothstep(.08,.55,heat);
        vec3 col=mix(uInk*tx,hc,ha*.85); float al=clamp(max(tx,ha),0.,1.); col=mix(col,vec3(1),mk); al=max(al,mk);
        o=outc(col/max(al,.001),al); }`, { uA: bl, uF: flat, uN: N, uR: P.radius, uDim: P.dimRest, uHeat: P.heat, uMk: ["none", "dots", "dots + lines"].indexOf(P.markers), uMap: ["jet", "inferno", "turbo"].indexOf(P.map), uShown: shown, uFade: fade });
  } });

// #14 red ellipse window
FX.register({ id: "lens-window", name: "Lens window", from: "GIF #14", duration: 2.05,
  desc: "A flat red oval window; the word slides through it from left to right, bulging through an oval fisheye, two flat colours only.",
  look: { bg: "#000000", ink: "#c7c995", font: "Rubik Mono One", weight: 400, upper: true, text: "TENET", size: 0.36 },
  params: { window: "#e00000", width: [0.3, 1, 0.82, 0.01], height: [0.2, 1, 0.52, 0.01], bulge: [0, 3, 1.6, 0.01], zoom: [0.5, 4, 1.35, 0.01], rim: [0, 0.2, 0.06, 0.005], travel: [0.5, 3, 1.6, 0.01] },
  render(E, P) {
    return E.run(`uniform vec3 uWin; uniform float uW,uH,uBulge,uZoom,uRim,uTrav;
      void main(){ vec2 ar=aspect(); vec2 e=(vUv-.5)*ar/vec2(uW*.5*ar.x,uH*.5); float r=length(e);
        float inside=smoothstep(1.,1.-.004/uH,r);
        float ri=r/(1.-uRim); vec2 f=e*pow(clamp(ri,0.,1.),uBulge)/max(ri,1e-4)*(ri<1.?1.:0.);
        float slide=mix(-uTrav,uTrav,uP);
        vec2 q=vec2(.5)+vec2(f.x*.5/uZoom+slide*.5,f.y*.5/uZoom*(uH/uW)*ar.x);
        float t=ri<1.?txt(q):0.;
        float aa=1.;
        vec3 col=mix(uWin,uInk,t);
        o=outc(col,inside); }`, { uWin: hex3(P.window), uW: P.width, uH: P.height, uBulge: P.bulge, uZoom: P.zoom, uRim: P.rim, uTrav: P.travel });
  } });

// #15 FUTRO
FX.register({ id: "vhs-tape", name: "VHS tape", from: "GIF #15", duration: 1.64,
  desc: "Grey tape-noise paper, tracking bars rolling through, vertical scan stripes, the letter weight flickering between light and bold, frame jitter.",
  look: { bg: "#c9cacd", ink: "#16161a", font: "DM Serif Display", weight: 400, upper: true, text: "FUTRO", size: 0.22 },
  params: { flicker: [0, 1, 0.7, 0.01], weightRange: [0, 12, 9, 0.1], tracking: [0, 1, 0.6, 0.01], stripes: [0, 1, 0.5, 0.01], jitter: [0, 1, 0.8, 0.01], grain: [0, 1, 0.5, 0.01], fps: [6, 50, 25, 1] },
  render(E, P) {
    return E.run(`uniform float uFl,uWR,uTr,uSt,uJit,uGr,uFps;
      void main(){ float fr=floor(uTime*uFps); vec2 uv=vUv;
        uv+=vec2((hash1(fr*1.3)-.5)*.006*uJit,(hash1(fr*2.1)-.5)*.004*uJit);
        // tracking bars: horizontal bands that shift and brighten
        float band=0.; for(int i=0;i<3;i++){ float fi=float(i); float y=fract(hash1(fi*9.1+floor(fr/6.))+fr*.013*(fi+1.)); float h=.01+.04*hash1(fi+fr*.1);
          float inb=step(abs(uv.y-y),h)*step(hash1(fi*4.+floor(fr/3.)),uTr); band=max(band,inb); uv.x+=inb*(hash1(fr+fi)-.5)*.08; }
        float w=(hash1(floor(fr/2.)*5.7)-.4)*uWR*uFl*uScale;
        float d=sdf(uv); float aa=1.2;
        float ink=smoothstep(aa,-aa,d-w);
        float stripes=uSt*step(.82,hash1(floor(uv.x*uRes.x/3.)+floor(fr/4.)*13.))*smoothstep(.3,1.,noise(vec2(uv.x*200.,fr*.3)));
        float lines=step(.996,hash(vec2(floor(uv.y*uRes.y*.5),fr)))*.8;
        vec3 paper=uBg*(.92+.08*noise(uv*vec2(4.,300.)+fr*.1)) + (hash(uv*uRes+fr)-.5)*.12*uGr;
        paper=mix(paper,vec3(1.),band*.35+stripes*.45+lines);
        vec3 col=mix(paper,uInk+band*.1,ink*(1.-lines));
        if(uTransparent>.5){ o=vec4(uInk*ink,ink); return; }
        o=vec4(col,1.); }`, { uFl: P.flicker, uWR: P.weightRange, uTr: P.tracking, uSt: P.stripes, uJit: P.jitter, uGr: P.grain, uFps: P.fps });
  } });
