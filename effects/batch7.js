// Batch 7: retro titles, WordArt, chrome and cartoon type.
"use strict";
const T7 = (E, t, anim) => E.letters(anim || (() => ({})), t);
const hx7 = h => { h = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
const fnt = d => (typeof S !== "undefined" && S.font) || d;
const txt7 = (E, i, o = {}) => asLayer(E, E.styledText((E.lines || [""])[i % Math.max(1, (E.lines || []).length)] || " ", { font: o.font || fnt("Archivo Black"), weight: o.weight || 400, size: o.size || .3, margin: o.margin || .86, upper: o.upper ?? true, italic: o.italic }));

// 0063 80s title cards: hard cuts through vintage TV-title looks: a cyan/magenta neon tube outline, red letters with a white
// rim, chrome over a black and gold sunburst, magenta with dotted scan lines, black on gold rays, a glowing ring halo.
FX.register({ id: "retro-titles", name: "80s title cards", from: "Saved GIF 0063", duration: 3.04,
  desc: "Hard cuts through vintage TV-title looks: neon tube outline, red with a white rim, chrome on a gold sunburst, magenta scanlines, a glowing halo.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "GASPAR", size: 0.36, aspect: "16:9" },
  params: { cuts: [3, 12, 6, 1, "looks per loop"], glow: [0, 3, 1, 0.01, "glow"] },
  render(E, P, t) { const D = 3.04, tt = A.time(t, D, 24), i = Math.floor(tt / D * P.cuts) % 6, L = T7(E, tt);
    const ol = F.outline(E, L, 3), ol2 = F.outline(E, E.run(`void main(){ o=vec4(step(.35,texture(uA,vUv).a)); }`, { uA: E.blur(L, 9 * E.scale) }), 3);
    const looks = [
      () => F.glow(E, F.add(E, F.colour(E, ol, [.2, .95, 1]), F.colour(E, ol2, [1, .2, .85])), 14, P.glow, [.6, .4, 1]),
      () => F.over(E, F.colour(E, L, [.85, .07, .1]), F.colour(E, E.run(`void main(){ o=vec4(step(.08,texture(uA,vUv).a)); }`, { uA: E.blur(L, 5 * E.scale) }), [1, 1, 1])),
      () => F.inflate(E, L, 5, [.82, .82, .85], [.35, .35, .4], [-.3, .8], 1.4, 0),
      () => E.run(`void main(){ float a=texture(uA,vUv).a; float s=step(.5,fract(gl_FragCoord.y/(3.*uScale))); o=vec4(vec3(.8,.1,.75)*a*(.55+.45*s),a); }`, { uA: L }),
      () => F.colour(E, L, [.05, .05, .05]),
      () => F.glow(E, F.colour(E, ol, [1, 1, 1]), 30, P.glow * 1.5, [1, .15, .1]) ];
    const bgs = [`vec3(0.)`, `vec3(.02)`, `mix(vec3(.08,.06,.0),vec3(.95,.7,.2),step(.5,fract(atan(p.y,p.x)/6.2831*18.)))`, `vec3(.05,0.,.08)+vec3(.25,0.,.3)*step(.7,fract(gl_FragCoord.y/(4.*uScale)))*.4`,
      `mix(vec3(.25,.2,0.),vec3(.85,.65,.1),step(.5,fract(length(p)*10.)))`, `vec3(.25,0.,0.)*smoothstep(.9,0.,length(p))`];
    const lay = looks[i]();
    return E.run(`void main(){ vec2 p=(vUv-.5)*aspect(); vec4 c=texture(uA,vUv); vec3 bg=${bgs[i]}; o=vec4(bg*(1.-c.a)+c.rgb,1.); }`, { uA: lay }); } });

// 0140 / 0343 glitter WordArt: chunky italic letters filled with rainbow glitter (every pixel sparkles, hue sweeping across),
// a dark outline, arched, with twinkling star sparkles, at a jerky 7 fps.
FX.register({ id: "glitter-wordart", name: "Glitter WordArt", from: "Saved GIF 0140 + 0343", duration: 0.7,
  desc: "90s glitter WordArt: chunky letters filled with sparkling rainbow glitter, dark outline, an arch, twinkling stars, jerky 7 fps.",
  look: { bg: "#8f7bff", ink: "#ffffff", font: "DM Serif Display", weight: 400, upper: false, italic: true, text: "death metal", size: 0.4, margin: .95, aspect: "4:3" },
  params: { arch: [-0.3, 0.3, 0.08, 0.005, "arch"], sparkle: [0, 1, 0.7, 0.01, "glitter"], stars: [0, 60, 18, 1, "stars"], fps: [2, 30, 7, 1, "frame rate"] },
  render(E, P, t) { const D = .7, tt = A.time(t, D, P.fps), f = Math.floor(tt * P.fps);
    let L = K.weight(E, T7(E, tt), 4); L = K.arch(E, L, P.arch);
    return E.run(`uniform float uSp,uN,uF,uCy; void main(){ vec2 p=vUv; float a=texture(uA,p).a; float rim=step(.05,texture(uB,p).a);
      float g=hash(floor(gl_FragCoord.xy/(2.*uScale))+uF*7.); vec3 rb=film(p.x*1.5+p.y*.4+uCy)*1.1; vec3 fill=rb*(.55+.45*g)+step(1.-.12*uSp,g)*.8;
      vec3 bg=mix(uBg,uBg*1.25,p.y); float st=0.; for(int i=0;i<60;i++){ if(float(i)>=uN) break; vec2 c=vec2(hash1(float(i)*3.1),hash1(float(i)*7.7)); float tw=step(.5,hash(vec2(float(i),uF)));
        vec2 d=abs((p-c)*aspect())*uRes.y/uScale; st=max(st,tw*(smoothstep(6.,0.,d.x)*smoothstep(1.2,0.,d.y)+smoothstep(6.,0.,d.y)*smoothstep(1.2,0.,d.x))); }
      vec3 c=mix(bg,vec3(.05,.02,.12),rim); c=mix(c,fill,a); c+=st; o=vec4(c,1.); }`, { uA: L, uB: E.blur(L, 4 * E.scale), uSp: P.sparkle, uN: P.stars, uF: f, uCy: tt / D }); } });   // rainbow shifts one full cycle per loop: seamless

// 0142 fire WordArt: bold red serif caps filled with a burning fire texture that licks upward, flames flickering above the top
// edge, dark red rim, 20 fps.
FX.register({ id: "fire-wordart", name: "Fire WordArt", from: "Saved GIF 0142", duration: 0.25,
  desc: "90s fire WordArt: bold red serif capitals filled with flickering flames that lick up above the letters, dark red rim.",
  look: { bg: "#4f6b70", ink: "#ff1a0a", font: "DM Serif Display", weight: 400, upper: true, text: "WELCOME", size: 0.4, margin: .96, aspect: "16:9" },
  params: { flames: [0, 1, 0.65, 0.01, "flames above"], fire: [0, 1, 0.7, 0.01, "fire inside"], speed: [0, 10, 4, 0.1, "flicker speed"] },
  render(E, P, t) { const D = .25, tt = A.time(t, D, 20), f = Math.floor(tt * 20);
    const L = K.weight(E, T7(E, tt), 3);
    return E.run(`uniform float uFl,uFi,uT; uniform vec2 uRg; void main(){ vec2 p=vUv; float a=texture(uA,p).a; vec2 q=p*aspect()*vec2(14.,9.)+uRg+vec2(0.,-uT*3.);
      float n=fbm(q)*.7+noise(q*2.3)*.3; float up=0.; for(int i=1;i<10;i++){ up=max(up,texture(uA,p-vec2(0.,float(i)*.006)).a*(1.-float(i)/10.)); }
      float flame=smoothstep(.45,.75,n+up*.5-.2)*up*(1.-a)*uFl; vec3 fire=mix(vec3(.9,.05,0.),mix(vec3(1.,.55,.05),vec3(1.,.95,.5),smoothstep(.6,.9,n)),smoothstep(.35,.7,n));
      vec3 c=uBg; float rim=step(.05,texture(uB,p).a); c=mix(c,vec3(.45,0.,0.),rim*(1.-a)); c=mix(c,mix(uInk,fire,uFi*smoothstep(.3,.6,n)),a); c=mix(c,fire,flame); o=vec4(c,1.); }`,
      { uA: L, uB: E.blur(L, 3 * E.scale), uFl: P.flames, uFi: P.fire, uT: f * .37, uRg: A.ring(tt, D, P.speed * 3 * D / (2 * Math.PI)) }); } });   // seamless loop

// 0264 chrome swoosh: a tiny star flies in on a glowing arc, sweeps round leaving a comet trail, and the word lands as glossy blue
// chrome with a cool glow, a small caption fading in under it.
FX.register({ id: "chrome-swoosh", name: "Chrome swoosh logo", from: "Saved GIF 0264", duration: 4.23,
  desc: "A tiny star flies in on a glowing arc and sweeps round with a comet trail, then your word lands as glossy blue chrome with a cool glow.",
  look: { bg: "#000000", ink: "#2f6bff", font: "Archivo Black", weight: 400, upper: true, text: "STAR", size: 0.3, aspect: "1:1" },
  params: { glow: [0, 3, 1.3, 0.01, "glow"], trail: [0, 1, 0.7, 0.01, "comet trail"], bevel: [2, 20, 7, 0.5, "chrome bevel"] },
  render(E, P, t) { const D = 4.23, tt = A.time(t, D, 33), s = tt / D, fly = seg(s, .03, .38), land = Ease.outCubic(seg(s, .3, .55));
    const L = T7(E, tt, () => ({ sx: .6 + .4 * land, sy: .6 + .4 * land, op: land > 0 ? 1 : 0 }));
    const chrome = F.inflate(E, L, P.bevel, E.ink, [.75, .85, 1], [-.4, .7], 1.6, 0);
    const lay = F.glow(E, F.fade(E, chrome, land), 22, P.glow * (.4 + .6 * land), [.3, .5, 1]);
    return E.run(`uniform float uF,uTr; void main(){ vec2 p=(vUv-.5)*aspect(); vec4 c=texture(uA,vUv); float st=0.;
      for(int i=0;i<24;i++){ float k=uF-float(i)*.012*uTr; if(k<0.) break; float a=k*5.;
        vec2 sp=vec2(-.35+k*.35,-.1+.0)+vec2(cos(a),sin(a))*.18*(1.-k*.7); float d=length(p-sp); st+=exp(-d*d*9000.*(1.+float(i)*.3))*(1.-float(i)/24.)*step(uF,.999); }
      vec3 col=c.rgb+vec3(.6,.75,1.)*st*1.4; o=vec4(col,1.); }`, { uA: lay, uF: fly, uTr: P.trail }); } });

// 0355 synthwave grid tunnel: pink neon perspective grid floor and ceiling rushing toward you, a glowing TV-shaped frame zooming,
// your text flying out in pink outlined chrome.
FX.register({ id: "grid-tunnel", name: "Neon grid tunnel", from: "Saved GIF 0355", duration: 1.19,
  desc: "Pink neon perspective grids rushing toward you top and bottom, your text flying out of the vanishing point in pink outlined chrome.",
  look: { bg: "#050208", ink: "#ff4fa0", font: "Archivo Black", weight: 400, upper: true, text: "SPECIAL\nPRESENTATION", size: 0.16, aspect: "4:3" },
  params: { speed: [0, 4, 1.5, 0.01, "grid speed"], glow: [0, 3, 1.2, 0.01, "glow"], fly: [0, 2, 1, 0.01, "text fly-out"] },
  render(E, P, t) { const D = 1.19, tt = A.time(t, D, 14), s = tt / D, z = Math.pow(.25 + s * 1.1 * P.fly, 1.6);
    const L0 = T7(E, tt), L = E.run(`uniform float uZ; void main(){ o=texture(uA,(vUv-.5)/max(uZ,.01)+.5); }`, { uA: L0, uZ: z });
    const ol = F.glow(E, F.add(E, F.colour(E, F.outline(E, L, 2.5), E.ink), F.colour(E, L, [.35, .05, .2])), 12, P.glow, E.ink);
    return E.run(`uniform float uS; void main(){ vec2 p=vUv-.5; float y=abs(p.y); float d=.12/max(y,.02); vec2 g=vec2(p.x*d*3.,d+uS);
      float l=max(smoothstep(.06,0.,abs(fract(g.x)-.5)),smoothstep(.035,0.,abs(fract(g.y)-.5)))*smoothstep(.02,.18,y);
      vec3 c=uBg+uInk*l*.9+uInk*.15*smoothstep(.25,0.,y)*step(.02,y); vec4 t=texture(uA,vUv); o=vec4(c*(1.-t.a)+t.rgb,1.); }`, { uA: ol, uS: tt * P.speed * 3 }); } });

// 0208 liquid chrome: fat bubbly letters in black-and-white liquid chrome (sky above, dark ground below, hard horizon),
// wobbling, smearing and refocusing.
FX.register({ id: "bw-chrome", name: "B/W liquid chrome", from: "Saved GIF 0208", duration: 4.2,
  desc: "Fat bubbly letters in black and white liquid chrome with a hard horizon reflection, wobbling, smearing and snapping back into focus.",
  look: { bg: "#e8e8e8", ink: "#ffffff", font: "Unbounded", weight: 900, upper: false, text: "future", size: 0.42, margin: 1, aspect: "16:9" },
  params: { wobble: [0, 1, 0.35, 0.01, "wobble"], round: [2, 40, 14, 0.5, "roundness"], smear: [0, 60, 18, 0.5, "smear bursts"] },
  render(E, P, t) { const D = 4.2, tt = A.time(t, D, 10), f = Math.floor(tt * 10);
    let L = F.displace(E, T7(E, tt), P.wobble, 3, f * .4, 1); L = F.goo(E, L, 6, .35);
    const H = E.blur(L, P.round * E.scale);
    let C = E.run(`void main(){ vec2 px=1.5/uRes; float h=texture(uA,vUv).a; float a=texture(uB,vUv).a; float hx=texture(uA,vUv+vec2(px.x,0)).a-texture(uA,vUv-vec2(px.x,0)).a, hy=texture(uA,vUv+vec2(0,px.y)).a-texture(uA,vUv-vec2(0,px.y)).a;
      vec3 n=normalize(vec3(-hx*14.,-hy*14.,1.)); vec3 r=reflect(vec3(0,0,-1),n); float env=r.y>0.?mix(.95,.55,r.y):mix(.05,.35,-r.y); env+=step(abs(r.y),.04)*.6; env*=1.-step(.6,1.-n.z)*.0;
      o=vec4(vec3(env)*a,a); }`, { uA: H, uB: L });
    if (rnd(f, 3) < .3) C = F.dirBlur(E, C, rnd(f, 4) * 180, P.smear);
    return E.run(`void main(){ vec4 c=texture(uA,vUv); vec4 s=texture(uB,vUv+vec2(.006,-.01)); vec3 bg=uBg*(1.-s.a*.5); o=vec4(bg*(1.-c.a)+c.rgb,1.); }`, { uA: C, uB: E.blur(C, 12 * E.scale) }); } });

// 0217 neon coil: the letters drawn as glowing cyan horizontal neon tubes; they squash flat into a single line and spring back.
FX.register({ id: "neon-coil", name: "Neon coil", from: "Saved GIF 0217", duration: 5,
  desc: "Your letters drawn as glowing cyan horizontal neon tubes that squash flat into a single line and spring back.",
  look: { bg: "#000000", ink: "#18b8ff", font: "Archivo Black", weight: 400, upper: true, text: "COIL", size: 0.3, aspect: "4:3" },
  params: { tubes: [4, 60, 20, 0.5, "tube spacing"], squash: [0, 1, 0.92, 0.01, "squash"], glow: [0, 3, 1.4, 0.01, "glow"] },
  render(E, P, t) { const D = 5, tt = A.time(t, D, 25), s = tt / D, k = Math.pow(Math.sin(Math.min(1, s * 1.4) * Math.PI), 2) * P.squash;
    const L = E.run(`uniform float uK; void main(){ vec2 q=vUv; q.y=(q.y-.5)/max(1.-uK,.03)+.5; o=texture(uA,q); }`, { uA: T7(E, tt), uK: k });
    const tubes = K.lines(E, L, { pitch: P.tubes * (1 - k * .9), thick: .42, bend: 0, thicken: 0, soft: 0, inside: 1 });
    return F.out(E, F.glow(E, F.glow(E, tubes, 6, 1, [.6, .9, 1]), 24, P.glow, E.ink)); } });

// 0345 riso bloom: dark letters printed over a hot neon blob of magenta, yellow and blue that drifts behind, the inks slightly
// misregistered, grainy paper.
FX.register({ id: "riso-bloom", name: "Riso neon bloom", from: "Saved GIF 0345", duration: 3.7,
  desc: "Dark riso-printed letters over a drifting hot neon blob of magenta, yellow and blue, inks a little out of register, grainy.",
  look: { bg: "#100818", ink: "#16101e", font: "Anton", weight: 400, upper: true, text: "BAD!", size: 0.5, aspect: "16:9" },
  params: { misreg: [0, 20, 6, 0.1, "ink misregistration"], grain: [0, 1, 0.5, 0.01, "grain"], drift: [0, 2, 1, 0.01, "blob drift"] },
  render(E, P, t) { const D = 3.7, tt = A.time(t, D, 10), f = Math.floor(tt * 10), w = tt / D * 6.2831 * P.drift;
    return E.run(`uniform float uM,uG,uW,uF; void main(){ vec2 p=(vUv-.5)*aspect(); vec2 c=vec2(sin(uW)*.25,cos(uW*.7)*.12);
      float d=length((p-c)*vec2(.8,1.3)); vec3 blob=mix(vec3(1.,.95,.9),mix(vec3(1.,.8,.1),mix(vec3(1.,.1,.6),vec3(.15,.2,.9),smoothstep(.3,.6,d)),smoothstep(.1,.32,d)),smoothstep(.0,.15,d));
      blob=mix(uBg,blob,smoothstep(.75,.35,d)); vec2 o1=vec2(uM,0.)/uRes*uScale; float a=texture(uText,vUv).a, ar=texture(uText,vUv+o1).a, ab=texture(uText,vUv-o1*.7+vec2(0.,o1.x*.5)).a;
      vec3 col=blob*(1.-a*.9); col*=vec3(1.-ab*.6,1.,1.-ar*.6); float n=hash(floor(gl_FragCoord.xy/1.5)+uF*3.)-.5; col+=n*uG*.2; o=vec4(col,1.); }`, { uM: P.misreg, uG: P.grain, uW: w, uF: f }); } });

// 0346 B-movie boil: white horror-poster letters whose edges boil and wobble every frame like hand-redrawn animation, one line at a time.
FX.register({ id: "horror-boil", name: "B-movie boil", from: "Saved GIF 0346", duration: 1.3,
  desc: "White horror-poster lettering whose edges boil and wobble every frame like hand-redrawn animation, one line of your text at a time.",
  look: { bg: "#000000", ink: "#ffffff", font: "Bebas Neue", weight: 400, upper: true, text: "SEARCH\nDESTROY", size: 0.32, aspect: "1:1" },
  params: { boil: [0, 1, 0.45, 0.01, "boil"], drip: [0, 1, 0.4, 0.01, "drippy edges"], fps: [2, 24, 10, 1, "frame rate"] },
  render(E, P, t) { const D = 1.3, tt = A.time(t, D, P.fps), f = Math.floor(tt * P.fps), N = Math.max(1, (E.lines || []).length), i = Math.floor(tt / D * N * 2) % N;
    let L = txt7(E, i, { font: fnt("Bebas Neue"), size: .34 }); L = F.displace(E, L, P.boil * .7, 9, f * 1.7, 1);
    L = F.erode(E, L, 3, P.drip * 1.4, 18, f, .45);
    return F.out(E, F.colour(E, L, E.ink)); } });

// 0344 cartoon words: one word per beat, each in a different bright colour, bouncy rubbery letters squashing in and wobbling.
FX.register({ id: "cartoon-words", name: "Cartoon words", from: "Saved GIF 0344", duration: 3,
  desc: "One word per beat, each in a different bright colour, rubbery letters squashing in and wobbling like a cartoon title.",
  look: { bg: "#000000", ink: "#ff3fa8", font: "Rubik Mono One", weight: 400, upper: true, text: "YEAH\nRIGHT\nGET\nREAL", size: 0.24, aspect: "1:1" },
  params: { bounce: [0, 1, 0.5, 0.01, "bounce"], wobble: [0, 0.3, 0.08, 0.005, "wobble"], fps: [4, 30, 10, 1, "frame rate"] },
  render(E, P, t) { const D = 3, tt = A.time(t, D, P.fps), N = Math.max(1, (E.lines || []).length), c = A.wordCycle(tt, D, N), cols = ["#ff3fa8", "#f4e21a", "#22c6c6", "#7c7cff", "#ff5a5a", "#ffb02e"];
    let L = txt7(E, c.w, { font: fnt("Rubik Mono One"), size: .24 });
    const b = 1 + Math.sin(Math.min(1, c.s * 3) * Math.PI) * Math.exp(-c.s * 4) * P.bounce;
    L = E.run(`uniform float uBo; void main(){ vec2 q=vUv-.5; q.x/=uBo; q.y/=2.-uBo; o=texture(uA,q+.5); }`, { uA: L, uBo: b });
    L = F.displace(E, L, P.wobble, 4, Math.floor(tt * P.fps) * .9, 1);
    return F.out(E, F.colour(E, L, hx7(cols[c.w % cols.length]))); } });

// 0155 cartoon colour cycle: wobbly cartoon lettering with a thick contrasting outline; every frame the background, fill and
// outline colours rotate through a bright set while the shapes boil.
FX.register({ id: "cartoon-cycle", name: "Cartoon colour cycle", from: "Saved GIF 0155", duration: 0.5,
  desc: "Wobbly cartoon lettering with a thick outline; every frame the background, fill and outline colours rotate through a bright set while the shapes boil.",
  look: { bg: "#2266ff", ink: "#ff7a1a", font: "Rubik Mono One", weight: 400, upper: true, text: "WE'RE\nDONE!", size: 0.32, aspect: "4:3" },
  params: { outline: [1, 20, 7, 0.5, "outline thickness"], boil: [0, 0.4, 0.12, 0.005, "boil"], fps: [2, 30, 20, 1, "frame rate"] },
  render(E, P, t) { const D = .5, tt = A.time(t, D, P.fps), f = Math.floor(tt * P.fps), pal = ["#2266ff", "#13e08a", "#1df06a", "#e8c00a", "#ff6a1a", "#e0105a", "#a018c8", "#18a8ff"];
    let L = F.displace(E, T7(E, tt), P.boil, 5, f * 1.3, 1); const rim = E.run(`void main(){ o=vec4(step(.06,texture(uA,vUv).a)); }`, { uA: E.blur(L, P.outline * E.scale) });
    return E.run(`uniform vec3 uC0,uC1,uC2; void main(){ float a=texture(uA,vUv).a, r=texture(uB,vUv).a; vec3 c=mix(uC0,uC2,r); c=mix(c,uC1,a); o=vec4(c,1.); }`,
      { uA: L, uB: rim, uC0: hx7(pal[f % 8]), uC1: hx7(pal[(f + 3) % 8]), uC2: hx7(pal[(f + 6) % 8]) }); } });

// 0354 puffy letters: fat inflated black letters that each swell and shrink on their own, melting into each other where they touch.
FX.register({ id: "puffy-wobble", name: "Puffy wobble", from: "Saved GIF 0354", duration: 2,
  desc: "Fat inflated black letters, each swelling and shrinking on its own and melting into its neighbours where they touch.",
  look: { bg: "#ffffff", ink: "#000000", font: "Rubik Mono One", weight: 400, upper: true, text: "SUGAR", size: 0.45, margin: 1, aspect: "16:9" },
  params: { swell: [0, 0.4, 0.14, 0.005, "swell"], puff: [0, 30, 12, 0.5, "puffiness"], melt: [0.2, 0.6, 0.42, 0.01, "melt together"] },
  render(E, P, t) { const D = 2, tt = A.time(t, D, 20), w = tt / D * 6.2831;
    let L = T7(E, tt, g => { const k = 1 + Math.sin(w + g.k * 1.9) * P.swell; return { sx: k, sy: 1 + Math.cos(w * 2 + g.k * 1.3) * P.swell * .6 }; });
    L = F.goo(E, K.weight(E, L, 4), P.puff, P.melt);
    return F.out(E, F.colour(E, L, E.ink)); } });

// 0136 camo fill: cream letters stuffed with a red/orange/brown camo pattern, the word skewing and wobbling frame to frame on dark olive.
FX.register({ id: "camo-fill", name: "Camo fill", from: "Saved GIF 0136", duration: 4.8,
  desc: "Cream letters stuffed with a red, orange and brown camo pattern, the word skewing and wobbling frame to frame on dark olive.",
  look: { bg: "#2c2a1c", ink: "#f4ead8", font: "DM Serif Display", weight: 400, upper: true, text: "DAMN.", size: 0.3, aspect: "4:3" },
  params: { camo: [0, 1, 0.6, 0.01, "camo amount"], skew: [0, 0.6, 0.2, 0.01, "skew wobble"], fps: [2, 30, 10, 1, "frame rate"] },
  render(E, P, t) { const D = 4.8, tt = A.time(t, D, P.fps), f = Math.floor(tt * P.fps);
    const L = T7(E, tt, g => ({ rot: (rnd(f, g.k) - .5) * P.skew * .3, y: (rnd(f, g.k + 5) - .5) * .02, sx: 1 + (rnd(f, 2) - .5) * P.skew }));
    return E.run(`uniform float uCm,uF; void main(){ float a=texture(uA,vUv).a; float n=fbm(vUv*aspect()*7.+uF*.05); vec3 cam=n<.45?vec3(.85,.25,.15):n<.55?vec3(.95,.55,.3):n<.62?vec3(.45,.15,.1):uInk;
      vec3 c=mix(uBg,mix(uInk,cam,uCm),a); o=vec4(c,1.); }`, { uA: L, uCm: P.camo, uF: f }); } });

// 0159 pop-art Ben-Day: comic-book letters: red Ben-Day dot fill on cream, thick black outline, on a blue dotted sky, the outline
// boiling slightly like a redrawn cel.
FX.register({ id: "pop-dots", name: "Pop-art dots", from: "Saved GIF 0159", duration: 1.02,
  desc: "Comic-book letters with a red Ben-Day dot fill, thick black outline, on a blue dotted sky, outlines boiling like redrawn cels.",
  look: { bg: "#3b8fd9", ink: "#e8241e", font: "Rubik Mono One", weight: 400, upper: true, text: "POW!", size: 0.42, aspect: "1:1" },
  params: { dot: [3, 40, 12, 0.5, "dot size"], outline: [1, 20, 6, 0.5, "outline"], boil: [0, 0.2, 0.03, 0.002, "boil"] },
  render(E, P, t) { const D = 1.02, tt = A.time(t, D, 17), f = Math.floor(tt * 17);
    const L = F.displace(E, T7(E, tt), P.boil, 6, f, 1), R = E.run(`void main(){ o=vec4(step(.05,texture(uA,vUv).a)); }`, { uA: E.blur(L, P.outline * E.scale) });
    return E.run(`uniform float uD; void main(){ float a=texture(uA,vUv).a, r=texture(uB,vUv).a; vec2 p=gl_FragCoord.xy/(uD*uScale); vec2 q=mat2(.707,-.707,.707,.707)*p;
      float dt=step(length(fract(q)-.5),.32); vec3 sky=mix(uBg,vec3(.9,.95,1.),dt*.35); vec3 fill=mix(vec3(1.,.93,.82),uInk,dt);
      vec3 c=mix(sky,vec3(.04),r); c=mix(c,fill,a); o=vec4(c,1.); }`, { uA: L, uB: R, uD: P.dot }); } });

// 0382 AKIRA fill: small letters filled with a moving blue x-ray cloud texture rush toward you and sweep in perspective,
// grow huge, then snap to solid red on white.
FX.register({ id: "akira-fill", name: "Image-fill rush", from: "Saved GIF 0382", duration: 2.5,
  desc: "Letters filled with a moving blue x-ray cloud texture rush toward you sweeping in perspective, then snap to solid red on white.",
  look: { bg: "#000000", ink: "#e83a1a", font: "Anton", weight: 400, upper: true, text: "AKIRA", size: 0.32, aspect: "16:9" },
  params: { sweep: [0, 1, 0.5, 0.01, "perspective sweep"], snap: [0.4, 0.95, 0.72, 0.01, "when it snaps to red"] },
  render(E, P, t) { const D = 2.5, tt = A.time(t, D, 10), s = tt / D, k = Ease.inOutCubic(seg(s, 0, P.snap)), red = s > P.snap;
    return E.run(`uniform float uK,uSw,uR; uniform vec2 uRg; void main(){ vec2 p=vUv-.5; float z=.55+.75*uK; float pr=1.+p.x*uSw*(1.-uK)*1.2; vec2 q=vec2(p.x,p.y*pr)/z+.5;
      float a=texture(uText,q).a; float n=fbm(q*vec2(6.,3.)+uRg); vec3 xr=mix(vec3(.05,.2,.35),vec3(.7,.9,1.),smoothstep(.3,.8,n)); xr+=pow(n,4.)*.6;
      vec3 c=uR>.5?mix(vec3(1.),uInk,a):mix(uBg,xr,a); o=vec4(c,1.); }`, { uK: k, uSw: P.sweep, uR: red ? 1 : 0, uRg: A.ring(tt, D, .8 * D / (2 * Math.PI)) }); } });   // seamless loop

// 0306 / 0150 split drip: the frame cut by a diagonal into red and black; each word sits on the cut, inverted on each side, ink
// dripping down off the letters; the cut tilts and flips every word.
FX.register({ id: "split-drip", name: "Split drip", from: "Saved GIF 0306 + 0150", duration: 4.54,
  desc: "The frame cut by a tilting diagonal into red and black; each word sits on the cut, inverted either side, with ink dripping down off the letters.",
  look: { bg: "#0a0a0a", ink: "#ff2a3a", font: "Archivo Black", weight: 400, upper: true, text: "FAST\nDIE\nYOUNG\nLIVE", size: 0.2, aspect: "4:3" },
  params: { tilt: [0, 0.6, 0.3, 0.01, "cut tilt"], drip: [0, 0.3, 0.1, 0.005, "drip length"], wobble: [0, 0.2, 0.05, 0.002, "word tilt"] },
  render(E, P, t) { const D = 4.54, tt = A.time(t, D, 15), N = Math.max(1, (E.lines || []).length), c = A.wordCycle(tt, D, N), dir = c.w % 2 ? -1 : 1;
    const L = E.run(`uniform float uR; void main(){ vec2 q=vUv-.5; float cs=cos(uR),sn=sin(uR); q=mat2(cs,-sn,sn,cs)*q; o=texture(uA,q+.5); }`, { uA: txt7(E, c.w, { size: .22 }), uR: dir * P.wobble * 3 });
    return E.run(`uniform float uTl,uDr,uS; void main(){ vec2 p=vUv-.5; float cut=step(p.y,p.x*uTl); float a=texture(uA,vUv).a;
      float d=0.; float col=floor(gl_FragCoord.x/(6.*uScale)); float len=uDr*hash(vec2(col,3.))*smoothstep(0.,.6,uS); for(int i=0;i<16;i++){ float k=float(i)/15.; d=max(d,texture(uA,vUv+vec2(0.,len*k)).a*step(.5,hash(vec2(col,1.)))); }
      float ink=max(a,d); vec3 red=uInk, blk=uBg; vec3 c=cut>.5?mix(red,blk,ink):mix(blk,red,ink); o=vec4(c,1.); }`, { uA: L, uTl: dir * P.tilt, uDr: P.drip, uS: c.s }); } });
