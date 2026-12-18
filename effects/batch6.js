// Batch 6: glitch, tape, threshold and kinetic-cut GIFs.
"use strict";
const T6 = (E, t, anim) => E.letters(anim || (() => ({})), t);
const lineTex = (E, i, s) => E.styledText((E.lines || [""])[i % Math.max(1, (E.lines || []).length)] || " ", { font: (typeof S !== "undefined" && S.font) || "Anton", weight: (typeof S !== "undefined" && S.weight) || 400, size: s || .3, margin: .86, upper: typeof S !== "undefined" ? S.upper : true });

// 0002 x-ray camera: the letters as a see-through x-ray render: glowing cyan double outlines, a magenta hatched core, on dark grey.
FX.register({ id: "xray-wire", name: "X-ray wireframe", from: "Saved GIF 0002", duration: 0.84,
  desc: "Your letters as a see-through x-ray render: glowing cyan double outlines, a hatched magenta core, slight scan flicker on dark grey.",
  look: { bg: "#1a1b1f", ink: "#5ee8ff", font: "Archivo Black", weight: 400, upper: true, text: "XRAY", size: 0.32, aspect: "4:3" },
  params: { glow: [0, 3, 1.2, 0.01, "glow"], core: [0, 1, 0.35, 0.01, "magenta core"], hatch: [2, 40, 16, 0.5, "hatch spacing"], flicker: [0, 1, 0.3, 0.01, "flicker"] },
  render(E, P, t) { const D = .84, tt = A.time(t, D, 14), L = T6(E, tt);
    const o1 = F.outline(E, L, 4), o2 = F.outline(E, E.run(`void main(){ float a=texture(uA,vUv).a; o=vec4(step(.5,a)); }`, { uA: E.blur(L, 10 * E.scale) }), 3);
    const lines = E.run(`uniform float uH,uCo,uF,uT; uniform sampler2D uD; void main(){ float a=texture(uA,vUv).a, b=texture(uB,vUv).a; float core=texture(uD,vUv).a;
      float hat=step(.6,fract((gl_FragCoord.x+gl_FragCoord.y)/(uH*uScale)))*smoothstep(.8,.95,core)*uCo;
      float fl=1.-uF*.25*hash(vec2(uT,3.)); vec3 col=uInk*(a+b*.8)*fl+vec3(1.,.2,.7)*hat*.9; o=vec4(col, clamp(a+b+hat,0.,1.)); }`,
      { uA: o1, uB: o2, uD: E.blur(L, 18 * E.scale), uH: P.hatch, uCo: P.core, uF: P.flicker, uT: Math.floor(tt * 14) });
    const g = F.glow(E, lines, 8, P.glow, E.ink);
    return E.run(`void main(){ vec4 c=texture(uA,vUv); float v=1.-.5*pow(length(vUv-.5)*1.3,2.); vec3 bg=uBg*v*(1.+.15*(1.-vUv.y)); o=vec4(bg*(1.-c.a)+c.rgb,1.); }`, { uA: g }); } });

// 0003 crumbling dust: the letters are a speckled grey mass that keeps crumbling away at the top edge into specks and re-forms,
// white-hot patches inside.
FX.register({ id: "dust-crumble", name: "Crumbling dust", from: "Saved GIF 0003", duration: 4.96,
  desc: "Your letters as a speckled grey mass that keeps crumbling away into specks and white patches, re-forming as it goes.",
  look: { bg: "#000000", ink: "#d8d8d8", font: "Archivo Black", weight: 400, upper: true, text: "DUST", size: 0.34, aspect: "1:1" },
  params: { crumble: [0, 1, 0.6, 0.01, "how much crumbles"], speck: [1, 8, 2.5, 0.1, "speck size"], patches: [0, 1, 0.6, 0.01, "white patches"], drift: [0, 0.2, 0.05, 0.001, "drift upward"] },
  render(E, P, t) { const D = 4.96, tt = A.time(t, D, 25), L = T6(E, tt), b = E.blur(L, 6 * E.scale);
    return F.out(E, E.run(`uniform float uCr,uS,uPt,uD,uT; void main(){ vec2 px=floor(gl_FragCoord.xy/(uS*uScale)); float n=hash(px+floor(uT*25.)*.13);
      float f=fbm(vUv*aspect()*5.+vec2(0.,-uT*.6)); float up=uD*f; float a=texture(uB,vUv-vec2(0.,up)).a;
      float er=smoothstep(.3,.8,f+ (1.-a)*.6)*uCr; float keep=step(er+.25,a*(.4+.6*n)+n*.3);
      float pat=smoothstep(.62,.7,fbm(vUv*aspect()*3.+uT*.3))*uPt*step(.5,a); float v=keep*(.45+.45*n)+pat*keep; o=vec4(uInk*v,clamp(v,0.,1.)); }`,
      { uB: b, uCr: P.crumble, uS: P.speck, uPt: P.patches, uD: P.drift, uT: tt })); } });

// 0005 liquid feedback: high-contrast silvery b/w; each frame is the last one warped and folded (video feedback), your letters
// pouring in so they melt into liquid swirls that keep re-forming.
FX.register({ id: "feedback-melt", name: "Feedback melt", from: "Saved GIF 0005", duration: 6.72,
  desc: "High-contrast silver feedback: every frame is the last one warped and folded, your letters pouring in and melting into liquid swirls.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "MELT", size: 0.32, aspect: "1:1" },
  params: { warp: [0, 3, 1, 0.01, "warp"], keep: [0.5, 0.99, 0.9, 0.005, "how long the trail lasts"], feed: [0, 1, 0.35, 0.01, "new letters per frame"], solar: [0, 1, 0.6, 0.01, "solarise (silver look)"] },
  render(E, P, t) { const D = 6.72, tt = A.time(t, D), L = T6(E, tt);
    const fb = E.run(`uniform float uW,uK,uF,uT,uSo; void main(){ vec2 p=vUv*aspect()*2.5; vec2 d=vec2(fbm(p+uT*.3),fbm(p+vec2(5.,2.)-uT*.25))-.5;
      vec2 q=(vUv-.5)*(1.-.004*uW)+.5+d*.012*uW; vec3 pr=texture(uPrev,q).rgb*uK; float a=texture(uA,vUv).a;
      vec3 c=max(pr,vec3(a*uF*(.6+.4*sin(uT*3.)))); float l=dot(c,vec3(.33)); float so=abs(sin(l*3.1416*1.5)); c=mix(c,vec3(so),uSo*.5); o=vec4(c,1.); }`,
      { uA: L, uW: P.warp, uK: P.keep, uF: P.feed, uT: tt, uSo: P.solar });
    return E.run(`void main(){ vec3 c=texture(uA,vUv).rgb; float a=texture(uB,vUv).a; o=vec4(max(c,vec3(a*.0)),1.); }`, { uA: fb, uB: L }); } });

// 0008 static reveal: full-screen TV snow. Your letters are only visible because the snow inside them crawls downward while the
// snow outside boils in place: freeze a frame and they vanish.
FX.register({ id: "static-reveal", name: "Hidden in static", from: "Saved GIF 0008", duration: 0.54,
  desc: "Full-screen TV snow where your letters only show up in motion: the snow inside them crawls while outside it boils. Pause it and the word disappears.",
  look: { bg: "#101010", ink: "#dcdcdc", font: "Archivo Black", weight: 400, upper: true, text: "SEE ME", size: 0.26, aspect: "1:1" },
  params: { grain: [1, 6, 2, 0.1, "grain size"], speed: [0, 30, 10, 0.5, "inside crawl speed"], hint: [0, 0.4, 0.04, 0.005, "brightness hint (0 = invisible when paused)"] },
  render(E, P, t) { const D = .54, tt = A.time(t, D, 33), f = Math.floor(tt * 33);
    return E.run(`uniform float uG,uS,uH,uF; void main(){ vec2 px=floor(gl_FragCoord.xy/(uG*uScale)); float m=step(.5,texture(uText,vUv).a);
      float out_=hash(px+uF*17.31); float in_=hash(px+vec2(0.,floor(uF*uS*.3))); float n=mix(out_,in_,m)+m*uH; o=vec4(mix(uBg,uInk,n),1.); }`, { uG: P.grain, uS: P.speed, uH: P.hint, uF: f }); } });

// 0017 two-tone flash: a frame of flat orange, then the words in a crushed red/black two-tone print with gritty noise, jittering.
FX.register({ id: "two-tone-flash", name: "Two-tone flash", from: "Saved GIF 0017", duration: 4.83,
  desc: "An orange flash frame, then your text in a crushed two-tone red and black print with gritty noise, jittering frame to frame.",
  look: { bg: "#d81e0a", ink: "#0a0202", font: "Anton", weight: 400, upper: true, text: "RIOT", size: 0.4, aspect: "16:9" },
  params: { grit: [0, 1, 0.55, 0.01, "grit"], flash: [0, 1, 0.12, 0.01, "flash length (part of loop)"], jitter: [0, 0.03, 0.006, 0.0005, "jitter"], fps: [4, 30, 12, 1, "frame rate"] },
  render(E, P, t) { const D = 4.83, tt = A.time(t, D, P.fps), f = Math.floor(tt * P.fps), L = T6(E, tt, () => ({ x: (rnd(f, 1) - .5) * P.jitter, y: (rnd(f, 2) - .5) * P.jitter }));
    if (tt / D < P.flash) return E.run(`void main(){ o=vec4(1.,.36,.05,1.); }`, {});
    return E.run(`uniform float uG,uF; void main(){ float a=texture(uA,vUv).a; float n=fbm(vUv*aspect()*18.+uF*.37)*uG+(hash(gl_FragCoord.xy+uF)-.5)*uG*.4;
      float bg=fbm(vUv*aspect()*2.+uF*.05); float ink=step(.5,a+n*.6-.3*uG+.15)+step(.72,bg+n*.3)*.0; ink=max(ink,step(.78,bg+n*.25));
      vec3 c=mix(uBg*(.85+.3*bg),uInk,clamp(ink,0.,1.)); o=vec4(c,1.); }`, { uA: L, uG: P.grit, uF: f }); } });

// 0025 scan bars: the screen made of short grey horizontal noise dashes; the dashes are brighter and denser inside your letters,
// and the pattern crawls.
FX.register({ id: "scan-dashes", name: "Scan dashes", from: "Saved GIF 0025", duration: 4.5,
  desc: "The screen made of short grey horizontal noise dashes, brighter and denser inside your letters, crawling like a bad scan.",
  look: { bg: "#000000", ink: "#bdbdbd", font: "Archivo Black", weight: 400, upper: true, text: "NOISE", size: 0.3, aspect: "1:1" },
  params: { row: [1, 12, 3, 0.1, "row height"], dash: [3, 80, 22, 0.5, "dash length"], contrast: [0, 1, 0.55, 0.01, "letter contrast"], fps: [1, 30, 20, 1, "frame rate"] },
  render(E, P, t) { const D = 4.5, tt = A.time(t, D, P.fps), f = Math.floor(tt * P.fps);
    return E.run(`uniform float uR,uDs,uCt,uF; void main(){ float row=floor(gl_FragCoord.y/(uR*uScale)); float sp=uDs*uScale*(.4+hash(vec2(row,3.)));
      float x=gl_FragCoord.x+hash(vec2(row,uF))*400.; float seg=floor(x/sp); float on=step(.45,hash(vec2(seg,row+uF*.1)));
      float m=texture(uA,vUv).a; float lv=hash(vec2(seg,row))*.6+.2; lv=mix(lv*(1.-uCt*.5),min(1.,lv+uCt),m); float gapy=step(.25,fract(gl_FragCoord.y/(uR*uScale)));
      o=vec4(mix(uBg,uInk,on*lv*gapy),1.); }`, { uA: E.blur(T6(E, tt), 6 * E.scale), uR: P.row, uDs: P.dash, uCt: P.contrast, uF: f }); } });

// 0067 sync loss: black screen with your word small and white; the picture loses vertical hold: a band of scrolling horizontal
// lines tears across, then a noisy sync bar settles at the left edge.
FX.register({ id: "sync-loss", name: "Sync loss", from: "Saved GIF 0067", duration: 3,
  desc: "Your word small and white on black; the picture loses vertical hold, a band of torn lines rolls across, then a noisy sync bar settles at the edge.",
  look: { bg: "#000000", ink: "#ffffff", font: "Space Grotesk", weight: 700, upper: true, text: "SIGNAL", size: 0.1, aspect: "16:9" },
  params: { roll: [0, 1, 0.3, 0.01, "part of the loop that rolls"], bar: [0, 0.2, 0.05, 0.002, "sync bar width"], lines: [0, 1, 0.8, 0.01, "line noise"] },
  render(E, P, t) { const D = 3, tt = A.time(t, D, 33), s = tt / D, r = seg(s, .25, .25 + P.roll), f = Math.floor(tt * 33);
    return E.run(`uniform float uR,uBw,uL,uF,uS; void main(){ vec2 uv=vUv; float rolling=step(.001,uR)*step(uR,.999);
      uv.y=fract(uv.y+uR*2.); float a=texture(uText,uv).a;
      float band=rolling*step(abs(vUv.y-fract(1.-uR*1.5)),.35); float ln=band*step(.4,hash(vec2(floor(gl_FragCoord.y/1.5),uF)))*(.5+.5*hash(vec2(uF,floor(gl_FragCoord.x/40.))))*uL;
      float bar=step(uS,.999)*step(.3,uS)*step(abs(vUv.x-uBw*.5-.02),uBw*.5)*hash(vec2(floor(gl_FragCoord.y/2.),uF))*1.2;
      float v=max(a,max(ln*step(vUv.x,.4+.6*hash(vec2(floor(gl_FragCoord.y/3.),uF+1.))),bar)); o=vec4(mix(uBg,uInk*vec3(.92,.95,1.),clamp(v,0.,1.)),1.); }`,
      { uR: r, uBw: P.bar, uL: P.lines, uF: f, uS: s }); } });

// 0083 threshold smear: a hard white threshold of your text on a black scan, every row smeared off to the right in streaks,
// slowly eroding away and coming back.
FX.register({ id: "threshold-smear", name: "Threshold smear", from: "Saved GIF 0083", duration: 1.92,
  desc: "Your text as a hard white threshold on a dark scan, rows smearing off sideways in streaks, eroding away and coming back.",
  look: { bg: "#050505", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "GONE", size: 0.3, aspect: "4:3" },
  params: { smear: [0, 0.4, 0.12, 0.002, "smear length"], erode: [0, 1, 0.6, 0.01, "erosion at the end"], scan: [0, 1, 0.3, 0.01, "scan line texture"] },
  render(E, P, t) { const D = 1.92, tt = A.time(t, D, 25), f = Math.floor(tt * 25), er = Math.sin(tt / D * Math.PI) * P.erode;
    return E.run(`uniform float uS,uE,uSc,uF; void main(){ float row=floor(gl_FragCoord.y/2.); float len=uS*hash(vec2(row,floor(uF/3.)))*step(.55,hash(vec2(row*.3,uF)));
      float a=0.; for(int i=0;i<16;i++){ float k=float(i)/15.; a=max(a,texture(uText,vUv-vec2(len*k,0.)).a*(1.-k*.6)); }
      float n=fbm(vUv*vec2(9.,30.)+uF*.11); a=step(.5+uE*(n-.2)*.9,a); float sc=uSc*.08*hash(vec2(row,uF))*step(.5,fract(gl_FragCoord.y/3.));
      o=vec4(mix(uBg,uInk,clamp(a+sc,0.,1.)),1.); }`, { uS: P.smear, uE: er, uSc: P.scan, uF: f }); } });

// 0331 time smear: the word slides sideways while each row lags behind the one above (slit-scan), so it shears and stretches
// into streaks that catch up at the ends.
FX.register({ id: "slit-smear", name: "Slit-scan smear", from: "Saved GIF 0331", duration: 2.24,
  desc: "Your word slides sideways with every row lagging behind the one above (slit-scan), shearing into streaks that catch up.",
  look: { bg: "#8ec3e8", ink: "#141414", font: "Archivo Black", weight: 400, upper: true, text: "RUSH", size: 0.3, aspect: "16:9" },
  params: { lag: [0, 1, 0.45, 0.01, "row lag"], travel: [0, 1, 0.35, 0.01, "slide distance"], streak: [0, 0.2, 0.05, 0.002, "streaks"] },
  render(E, P, t) { const D = 2.24, tt = A.time(t, D);
    return E.run(`uniform float uLg,uTr,uSt,uT; void main(){ float lag=(1.-vUv.y)*uLg; float s=fract(uT-lag*.25); float x=sin(s*6.2831)*uTr*.5;
      float a=0.; for(int i=0;i<10;i++){ float k=float(i)/9.; a=max(a,texture(uText,vUv-vec2(x+uSt*k*cos(s*6.2831),0.)).a*(1.-k*.5)); }
      o=vec4(mix(uBg,uInk,a),1.); }`, { uLg: P.lag, uTr: P.travel, uSt: P.streak, uT: tt / D }); } });

// 0334 pixel drip glitch: light grey page, each line of your text in turn (UP, DOWN...), with vertical glitch streaks: columns
// of the letters stretched up and down like a pixel sort, ripping in and out between words.
FX.register({ id: "pixel-drip", name: "Pixel drip", from: "Saved GIF 0334", duration: 5.51,
  desc: "Each line of your text in turn on light grey, ripped by vertical glitch streaks: columns of pixels stretched up and down like a pixel sort between words.",
  look: { bg: "#e4e4e4", ink: "#0a0a0a", font: "Anton", weight: 400, upper: true, text: "UP\nDOWN", size: 0.3, aspect: "1:1" },
  params: { streaks: [0, 1, 0.5, 0.01, "streaks"], length: [0, 1, 0.5, 0.01, "streak length"], hold: [0, 0.9, 0.4, 0.01, "clean hold"] },
  render(E, P, t) { const D = 5.51, tt = A.time(t, D, 30), N = Math.max(1, E.wordCount), c = A.wordCycle(tt, D, N), k = Math.sin(c.s * Math.PI), dirty = 1 - A.env(c.s, (1 - P.hold) / 2, (1 + P.hold) / 2, 1, Ease.lin);
    const a = asLayer(E, lineTex(E, c.w, .32)), b = asLayer(E, lineTex(E, c.w + 1, .32)), f = Math.floor(tt * 30);
    return E.run(`uniform float uSt,uL,uK,uF,uS; void main(){ float col=floor(gl_FragCoord.x/(2.*uScale)); float on=step(1.-uSt*uK*.35,hash(vec2(col,floor(uF/2.))));
      float len=uL*uK*.5*hash(vec2(col,7.)); float dir=hash(vec2(col,3.))>.5?1.:-1.; float a=0.; float useB=step(.85,uS)*step(.5,hash(vec2(col,uF)));
      for(int i=0;i<12;i++){ float q=float(i)/11.; vec2 uv=vUv+vec2(0.,dir*len*q*on); a=max(a,mix(texture(uA,uv).a,texture(uB,uv).a,useB)*(1.-q*.3*on)); }
      o=vec4(mix(uBg,uInk,a),1.); }`, { uA: a, uB: b, uSt: P.streaks, uL: P.length, uK: dirty, uF: f, uS: c.s }); } });

// 0412 invert strobe: two copies of each line flashing through white, a blurred half-frame, black with white type, black,
// white with black type: hard strobing cuts between your lines.
FX.register({ id: "invert-strobe", name: "Invert strobe", from: "Saved GIF 0412", duration: 1.16,
  desc: "Your lines strobe in hard cuts: blank white, a smeared half-frame, white on black, black, then black on white, twice stacked.",
  look: { bg: "#000000", ink: "#ffffff", font: "Anton", weight: 400, upper: true, text: "ANYONE\nANYWHERE", size: 0.14, aspect: "4:5" },
  params: { gap: [0, 0.5, 0.26, 0.005, "gap between the two copies"], smear: [0, 80, 30, 0.5, "smear on transition frames"] },
  render(E, P, t) { const D = 1.16, tt = A.time(t, D, 25), f = Math.floor(tt * 25), N = Math.max(1, (E.lines || []).length), half = Math.floor(f / 13) % N, st = f % 13;
    const L = asLayer(E, E.styledText([E.lines[half] || " ", " ", " ", E.lines[half] || " "].join("\n"), { font: (typeof S !== "undefined" && S.font) || "Anton", size: .14, leading: 1 + P.gap * 2, margin: .8, upper: true }));
    const state = [0, 1, 2, 2, 3, 3, 4, 1, 2, 2, 5, 5, 5][st]; // 0 white,1 smear,2 white-on-black,3 black,4 black frame,5 black-on-white
    const Lx = state === 1 ? F.dirBlur(E, L, 0, P.smear) : L;
    return E.run(`uniform float uSt; void main(){ float a=texture(uA,vUv).a; vec3 c;
      if(uSt<.5) c=vec3(1.); else if(uSt<1.5) c=mix(vec3(1.),vec3(.1),a*1.6)*step(.5,vUv.x+.0)+vec3(0.)*0.; else if(uSt<2.5) c=vec3(a); else if(uSt<4.5) c=vec3(0.); else c=vec3(1.-a);
      o=vec4(c,1.); }`, { uA: Lx, uSt: state }); } });

// 0449 film word cuts: one word per cut filling the frame, soft white on near-black, heavy film grain, a little gate weave,
// a new word every couple of frames.
FX.register({ id: "film-cuts", name: "Film word cuts", from: "Saved GIF 0449", duration: 1.05,
  desc: "One word per cut filling the frame, soft white on black with heavy film grain and gate weave, cutting every couple of frames.",
  look: { bg: "#161616", ink: "#e9e9e9", font: "Anton", weight: 400, upper: true, text: "JUST\nDO\nIT", size: 0.4, aspect: "4:3" },
  params: { hold: [1, 10, 2, 1, "frames per word"], grain: [0, 1, 0.5, 0.01, "grain"], soft: [0, 10, 2.5, 0.1, "softness"], weave: [0, 0.02, 0.006, 0.0005, "gate weave"] },
  render(E, P, t) { const D = 1.05, tt = A.time(t, D, 14), f = Math.floor(tt * 14), N = Math.max(1, (E.lines || []).length), i = Math.floor(f / P.hold) % N;
    const L = E.blur(asLayer(E, lineTex(E, i, .5)), P.soft * E.scale);
    return E.run(`uniform float uG,uW,uF; void main(){ vec2 w=vec2(hash(vec2(uF,1.))-.5,hash(vec2(uF,2.))-.5)*uW; float a=texture(uA,vUv+w).a;
      float n=(hash(floor(gl_FragCoord.xy/1.5)+uF*11.)-.5)*uG*.5; float v=1.-.6*pow(length(vUv-.5)*1.4,2.); vec3 c=(mix(uBg,uInk,a)+n)*v; o=vec4(c,1.); }`, { uA: L, uG: P.grain, uW: P.weave, uF: f }); } });

// 0225 red blur slide: big red words slam and slide through the frame with heavy motion blur, cropped off the edges, a word per
// beat, on near-black.
FX.register({ id: "red-blur-slide", name: "Red blur slide", from: "Saved GIF 0225", duration: 6.8,
  desc: "Big red words slam and slide through the frame with heavy motion blur, cropped at the edges, one line per beat on black.",
  look: { bg: "#070303", ink: "#ff1a1a", font: "Archivo Black", weight: 400, upper: true, text: "AFTER\nDARK\nTOUR", size: 0.4, aspect: "1:1" },
  params: { blur: [0, 200, 90, 1, "motion blur"], zoom: [1, 4, 2.2, 0.01, "max zoom"], hold: [0, 0.8, 0.3, 0.01, "sharp hold"] },
  render(E, P, t) { const D = 6.8, tt = A.time(t, D, 10), N = Math.max(1, (E.lines || []).length), c = A.wordCycle(tt, D, N);
    const dir = c.w % 2 ? 1 : -1, s = c.s, mv = s < .5 ? 1 - Ease.outExpo(s * 2) : Ease.inExpo((s - .5) * 2), env = A.env(s, .3, 1 - P.hold * .5);
    const z = 1 + (P.zoom - 1) * (c.w % 3 === 0 ? (1 - env) : env * .5);
    let L = E.run(`uniform float uZ; uniform vec2 uO; void main(){ o=texture(uA,(vUv-.5)/uZ+.5-uO); }`, { uA: asLayer(E, lineTex(E, c.w, .4)), uZ: z, uO: [dir * mv * .6, (c.w % 2 ? .1 : -.1) * mv] });
    L = F.dirBlur(E, L, c.w % 3 === 2 ? 90 : 0, P.blur * Math.min(1, mv * 3) + 4);
    return F.out(E, F.glow(E, L, 20, .4, E.ink)); } });

// 0219 RGB fragments: the word appears out of a dark blue haze as bright broken blocks with red/green/blue fringes and bokeh
// dots, flaring white, then settles dim and blocky.
FX.register({ id: "rgb-fragments", name: "RGB fragments", from: "Saved GIF 0219", duration: 2.52,
  desc: "Your word forms out of dark blue haze as bright broken blocks with red, green and blue fringes and bokeh dots, flares white, then settles dim.",
  look: { bg: "#03060f", ink: "#cfe4ff", font: "Archivo Black", weight: 400, upper: true, text: "FATE", size: 0.3, aspect: "16:9" },
  params: { blocks: [2, 40, 12, 0.5, "block size"], split: [0, 30, 10, 0.5, "colour split"], flare: [0, 3, 1.2, 0.01, "flare"] },
  render(E, P, t) { const D = 2.52, tt = A.time(t, D, 25), f = Math.floor(tt * 25), fl = Math.exp(-Math.pow((tt / D - .3) * 7, 2)) * P.flare;
    let L = F.mosaic(E, T6(E, tt), P.blocks * (1 + 2 * Math.max(0, .5 - tt / D)), 1.2 * Math.max(.1, 1 - tt / D), f % 7);
    L = E.run(`uniform float uF; void main(){ vec4 c=texture(uA,vUv); float row=floor(gl_FragCoord.y/(6.*uScale)); float on=step(.25,hash(vec2(row,floor(uF/2.)))); o=c*on; }`, { uA: L, uF: f });
    L = F.chroma(E, L, P.split * (1 + fl), 0);
    const g = F.glow(E, L, 30, .6 + fl, [.35, .55, 1]);
    return E.run(`uniform float uFl; void main(){ vec4 c=texture(uA,vUv); vec3 bg=uBg+vec3(.02,.06,.2)*smoothstep(.9,.0,length(vUv-vec2(.3,.9)))*.8; o=vec4(bg*(1.-c.a)+c.rgb*(.8+uFl*.6),1.); }`, { uA: g, uFl: fl }); } });

// 0300 shard assemble: the letters arrive as slanted shards sliding in at different speeds, each with a red / cyan colour split
// while moving, locking together into clean white type.
FX.register({ id: "shard-assemble", name: "Shard assemble", from: "Saved GIF 0300", duration: 2.76,
  desc: "Your letters arrive as slanted shards sliding in at different speeds with red and cyan fringes, locking together into clean white type.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "SHARP", size: 0.24, aspect: "4:5" },
  params: { shards: [3, 40, 14, 1, "shards"], slant: [-2, 2, 0.6, 0.01, "slant"], travel: [0, 1, 0.5, 0.01, "travel"], split: [0, 40, 14, 0.5, "colour split while moving"] },
  render(E, P, t) { const D = 2.76, tt = A.time(t, D, 30), s = tt / D, k = Ease.outExpo(seg(s, .1, .6)), out = seg(s, .92, 1);
    let L = E.run(`uniform float uN,uSl,uTr,uK; void main(){ float id=floor((vUv.y+vUv.x*uSl)*uN); float d=hash(vec2(id,3.)); float kk=clamp((uK-d*.45)/.55,0.,1.);
      float off=(1.-kk)*uTr*(.5+d)*(hash(vec2(id,9.))>.5?1.:-1.); vec4 c=texture(uText,vUv-vec2(off,0.)); o=c*step(.001,kk+.0001); }`, { uN: P.shards, uSl: P.slant, uTr: P.travel, uK: k });
    L = F.chroma(E, L, P.split * (1 - k), 0); L = F.fade(E, L, 1 - out);
    return F.out(E, L); } });

// 0132 slash cuts: kinetic type where each line arrives cut by diagonal slashes (thin gaps through the letters), with a grey
// extruded double sliding out behind it while it settles, then the next line.
FX.register({ id: "slash-cuts", name: "Slash cuts", from: "Saved GIF 0132", duration: 7.03,
  desc: "Kinetic type: each line arrives cut through by diagonal slash gaps, a grey extruded double sliding out behind it as it settles, then the next line.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "SWISH\nBLACK\nTAKE\nNOTE", size: 0.22, aspect: "4:5" },
  params: { slashes: [0, 6, 2, 1, "slash gaps per line"], gapW: [0, 0.05, 0.012, 0.001, "gap width"], extrude: [0, 0.2, 0.06, 0.002, "extrude depth"], reveal: [0, 1, 0.3, 0.01, "reveal time"] },
  render(E, P, t) { const D = 7.03, tt = A.time(t, D, 25), N = Math.max(1, (E.lines || []).length), c = A.wordCycle(tt, D, N), s = c.s;
    const L = asLayer(E, lineTex(E, c.w, .24)), rv = Ease.outExpo(seg(s, 0, P.reveal)), ex = Math.sin(seg(s, .15, .85) * Math.PI) * P.extrude, gone = seg(s, .92, 1);
    return E.run(`uniform float uN,uG,uEx,uRv,uX,uW; void main(){ float a=texture(uA,vUv).a;
      float gaps=0.; for(int i=0;i<6;i++){ if(float(i)>=uN) break; float x0=hash(vec2(float(i),uW))*.6+.2; gaps=max(gaps,step(abs((vUv.x-x0)-(vUv.y-.5)*.9),uG)); }
      float rev=step(vUv.x-(vUv.y-.5)*.9,uRv*1.6-.3); float ex=0.; for(int i=1;i<=14;i++){ float k=float(i)/14.; ex=max(ex,texture(uA,vUv-vec2(-1.,1.)*uEx*k).a*(1.-k*.5)); }
      float w=a*(1.-gaps)*rev*(1.-uX); float g=ex*(1.-a)*rev*(1.-uX); vec3 c=uBg; c=mix(c,vec3(.45),g*.9); c=mix(c,uInk,w); o=vec4(c,1.); }`,
      { uA: L, uN: P.slashes, uG: P.gapW, uEx: ex, uRv: rv, uX: gone, uW: c.w }); } });
