// Batch 3: the GIFs that are materials, lenses and 3D. All work on text OR an image (anything drawn by E.letters).
"use strict";
const layer = (E, t) => E.letters(() => ({}), t);

// #23 point-cloud scan: the layer becomes a cloud of points with depth, turning in 3D like a lidar scan
FX.register({ id: "point-scan", name: "3D point scan", from: "GIF #23", duration: 4,
  desc: "Your text or image turns into a cloud of glowing points with depth, slowly turning in 3D like a lidar scan, with a scan line sweeping through it.",
  look: { bg: "#03080c", ink: "#9fd8ff", font: "Archivo Black", weight: 400, upper: true, text: "SCAN", size: 0.3 },
  params: { density: [60, 700, 360, 10, "points down the frame (more = finer)"], depth: [0, 1.5, 0.45, 0.01, "how thick / deep the cloud is"], turn: [0, 2, 0.7, 0.01, "how far it turns (radians)"], tilt: [-1, 1, 0.15, 0.01, "tilt forward/back"],
    pointSize: [0.5, 8, 2.2, 0.1, "size of each point"], scatter: [0, 3, 0.6, 0.01, "random jitter of the points"], scanLine: [0, 1, 1, 1, "sweeping scan line (0 off / 1 on)"], tintAmt: [0, 1, 0.85, 0.01, "use the text colour (vs the image's own colours)"], glow: [0, 2, 0.8, 0.01, "glow"] },
  phases: [{ id: "a", label: "turns left", dur: 2, ease: "smooth" }, { id: "b", label: "turns right", dur: 2, ease: "smooth" }],
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D), yaw = (tl.p("a", tt) - tl.p("b", tt) - .5) * P.turn;
    const L = layer(E, tt);
    const depth = E.blur(E.run(`void main(){ vec4 c=texture(uA,vUv); float l=c.a>0.?dot(c.rgb/c.a,vec3(.3,.59,.11)):0.; o=vec4(mix(c.a,l*c.a,.5)); }`, { uA: L }), 18 * E.scale);
    let pts = E.points(L, depth, { density: P.density, yaw, pitch: P.tilt, depth: P.depth, size: P.pointSize, jitter: P.scatter, tint: E.ink, tintK: P.tintAmt, scan: P.scanLine, t: tt, bright: 2.4 });
    if (P.glow > 0) pts = F.glow(E, pts, 20, P.glow, E.imageMode ? null : E.ink);
    return F.out(E, pts);
  } });

// #0 oil chrome: the layer becomes liquid chrome with thin-film rainbow, flowing, with defocused copies behind
FX.register({ id: "oil-chrome", name: "Liquid chrome", from: "GIF #0", duration: 0.96,
  desc: "The letters become flowing liquid chrome with oily rainbow reflections, soft out-of-focus copies drifting behind.",
  look: { bg: "#0d0f14", ink: "#c9ccd4", font: "Unbounded", weight: 900, upper: true, text: "FLOW", size: 0.26 },
  params: { round: [2, 60, 22, 1, "how rounded/puffy the metal is"], flow: [0, 1, 0.45, 0.01, "how much the surface ripples"], flowSize: [0.5, 10, 3, 0.1, "size of the ripples"], rainbow: [0, 1, 0.75, 0.01, "oily rainbow amount"], bokeh: [0, 1, 0.5, 0.01, "blurry copies in the background"], speed2: [0, 4, 1, 0.05, "flow speed"] },
  render(E, P, t) {
    const L = layer(E, t);
    const H = E.blur(L, P.round * E.scale);
    const mat = E.run(`uniform float uFl,uFs,uRb,uT; void main(){ vec2 px=1./uRes; vec2 p=vUv*aspect()*uFs;
        vec2 w=vec2(fbm(p+uT*.6),fbm(p+vec2(3.,7.)-uT*.5));
        float hc=texture(uA,vUv).a; float hx=texture(uA,vUv+vec2(px.x,0)).a-texture(uA,vUv-vec2(px.x,0)).a, hy=texture(uA,vUv+vec2(0,px.y)).a-texture(uA,vUv-vec2(0,px.y)).a;
        vec3 n=normalize(vec3(-hx*40.-(w.x-.5)*uFl*2.,-hy*40.-(w.y-.5)*uFl*2.,1.));
        float fres=pow(1.-n.z,1.5); float env=.5+.5*sin(n.x*4.+n.y*6.+uT*2.);
        vec3 chrome=mix(vec3(.1,.11,.13),vec3(.92,.93,.96),smoothstep(.2,.9,env))*(.6+.6*n.z);
        vec3 irid=film(n.x*1.3+n.y*.8+hc+uT*.2);
        vec3 col=mix(chrome,chrome*.5+irid*.8,uRb*fres*1.4); col+=pow(max(0.,dot(n,normalize(vec3(-.4,.5,.8)))),30.)*.9;
        float a=texture(uB,vUv).a; o=vec4(col*a,a); }`, { uA: H, uB: L, uFl: P.flow, uFs: P.flowSize, uRb: P.rainbow, uT: t * P.speed2 });
    let out = mat;
    if (P.bokeh > 0) { const b = E.blur(F.displace(E, mat, .3, 1.5, t * .5, .5), 40 * E.scale); out = F.over(E, mat, E.run(`uniform float uK; void main(){ vec2 q=(vUv-.5)*1.35+.5+vec2(.05*sin(uTime),.03*cos(uTime*.7)); o=texture(uA,q)*uK; }`, { uA: b, uK: P.bokeh })); }
    return F.out(E, out);
  } });

// #28 lava relief: a lit relief surface of warped noise; the letters are raised out of it
FX.register({ id: "lava-relief", name: "Lava relief", from: "GIF #28", duration: 2,
  desc: "A boiling embossed relief of red, gold and teal fills the frame; your letters are pressed up out of it, lit like sculpted rock.",
  look: { bg: "#120604", ink: "#ff5a2a", font: "Archivo Black", weight: 400, upper: true, text: "HEAT", size: 0.3 },
  params: { raise: [0, 3, 1.2, 0.01, "how high the letters stand out"], chaos: [0, 2, 1, 0.01, "how wild the surface is"], scale2: [0.5, 12, 4, 0.1, "size of the bumps"], colourA: "#ff3b1a", colourB: "#ffb020", colourC: "#2ec4ff", speed2: [0, 4, 1, 0.05, "boil speed"] },
  render(E, P, t) {
    const L = layer(E, t); const H = E.blur(L, 10 * E.scale);
    return F.out(E, E.run(`uniform float uR,uCh,uSc,uT; uniform vec3 uCa,uCb,uCc;
      float hgt(vec2 uv){ vec2 p=uv*aspect()*uSc; vec2 w=vec2(fbm(p+uT*.3),fbm(p+vec2(5.)-uT*.25)); float n=fbm(p+w*2.5*uCh); return n*.6+texture(uA,uv).a*uR*.5; }
      void main(){ vec2 e=vec2(1.5/uRes.y,0.); float h=hgt(vUv); vec3 n=normalize(vec3(hgt(vUv-e.xy)-hgt(vUv+e.xy),hgt(vUv-e.yx)-hgt(vUv+e.yx),.012));
        vec3 L=normalize(vec3(-.5,.6,.7)); float d=clamp(dot(n,L),0.,1.); float s=pow(clamp(dot(reflect(-L,n),vec3(0,0,1)),0.,1.),18.);
        vec3 base=mix(mix(vec3(.06,.02,.02),uCa,smoothstep(.25,.55,h)),uCb,smoothstep(.55,.85,h)); base=mix(base,uCc,smoothstep(.7,1.,fbm(vUv*12.+uT))*(1.-smoothstep(.4,.9,h))*.8);
        vec3 col=base*(.25+.95*d)+s*.8; float a=uTransparent>.5?clamp(texture(uA,vUv).a*1.2,0.,1.):1.; o=vec4(col*a,a); }`,
      { uA: H, uR: P.raise, uCh: P.chaos, uSc: P.scale2, uT: t * P.speed2, uCa: hex3(P.colourA), uCb: hex3(P.colourB), uCc: hex3(P.colourC) }));
  } });

// #32 neon caustic: the letters filled (and surrounded) with glowing caustic light veins
FX.register({ id: "neon-caustic", name: "Caustic veins", from: "GIF #32", duration: 1.2,
  desc: "Glowing caustic light veins (blue, white, orange) flow through the letters like light through water, faintly spilling into the dark around them.",
  look: { bg: "#05070a", ink: "#8fd0ff", font: "Anton", weight: 400, upper: true, text: "CURRENT", size: 0.24 },
  params: { veins: [1, 20, 7, 0.1, "vein density"], sharpness: [1, 40, 12, 0.5, "how thin the veins are"], outside: [0, 1, 0.18, 0.01, "veins visible outside the letters"], warm: "#ffa040", speed2: [0, 4, 1, 0.05, "flow speed"], glow: [0, 2, 0.9, 0.01, "glow"] },
  render(E, P, t) {
    const L = layer(E, t), M = E.blur(L, 6 * E.scale);
    let out = E.run(`uniform float uV,uSh,uOut,uT; uniform vec3 uWarm; void main(){ vec2 p=vUv*aspect()*uV; vec2 w=vec2(fbm(p+uT*.4),fbm(p+vec2(2.,9.)-uT*.35));
        float f=fbm(p*1.3+w*2.); float vein=pow(1.-abs(sin(f*12.)),uSh); float vein2=pow(1.-abs(sin(f*7.+1.7)),uSh*.6);
        float m=texture(uA,vUv).a; float k=mix(uOut,1.,m);
        vec3 col=(uInk*vein+uWarm*vein2*.6+vec3(1)*pow(vein,uSh*.5)*.5)*k + uInk*m*.12;
        float a=clamp(max(vein,vein2*.6)*k*1.2+m*.15,0.,1.); o=vec4(col,a); }`, { uA: M, uV: P.veins, uSh: P.sharpness, uOut: P.outside, uT: t * P.speed2, uWarm: hex3(P.warm) });
    if (P.glow > 0) out = F.glow(E, out, 18, P.glow);
    return F.out(E, out);
  } });

// #19 plasma fountain: mirrored vertical flow + glow colour map (teal/pink)
FX.register({ id: "plasma-flow", name: "Plasma flow", from: "GIF #19", duration: 1.8,
  desc: "The letters smoke upward as symmetrical plasma, glowing teal at the base and pink at the top, with beads of light rising through.",
  look: { bg: "#03070a", ink: "#7affc8", font: "Syne", weight: 800, upper: true, text: "RISE", size: 0.26 },
  params: { rise: [0, 0.6, 0.25, 0.005, "how far the plasma rises"], wiggle: [0, 1, 0.4, 0.01, "turbulence"], mirror: [0, 1, 1, 1, "mirror left/right (0 off / 1 on)"], top: "#ff7ac8", glow: [0, 3, 1.2, 0.01, "glow"], speed2: [0, 4, 1, 0.05, "flow speed"] },
  render(E, P, t) {
    const L = layer(E, t);
    let out = E.run(`uniform float uRise,uW,uMir,uT; uniform vec3 uTop; void main(){ vec2 uv=vUv; if(uMir>.5) uv.x=.5-abs(uv.x-.5);
        vec3 acc=vec3(0); float aa=0.;
        for(int i=0;i<28;i++){ float f=float(i)/27.; vec2 q=uv-vec2((fbm(vec2(uv.y*6.-uT*1.5,f*3.))-.5)*uW*.12*f,uRise*f);
          float m=texture(uA,q).a*(1.-f); acc+=m*mix(uInk,uTop,f); aa+=m; }
        acc/=10.; aa/=10.; float bead=smoothstep(.04,.0,abs(fract(uv.y*3.-uT*1.2)-.5))*texture(uA,uv-vec2(0.,uRise*.3)).a;
        o=vec4(acc+vec3(1,.9,.7)*bead,clamp(aa+bead,0.,1.)); }`, { uA: L, uRise: P.rise, uW: P.wiggle, uMir: P.mirror, uT: t * P.speed2, uTop: hex3(P.top) });
    out = F.over(E, L, out);
    if (P.glow > 0) out = F.glow(E, out, 26, P.glow);
    return F.out(E, out);
  } });

// #11 sphere strata: the layer wrapped onto a slowly rotating sphere, lit in posterized bands with grain
FX.register({ id: "sphere-wrap", name: "Banded sphere", from: "GIF #11", duration: 3.6,
  desc: "Your text wraps around a slowly turning sphere lit in stepped, posterized bands of pink and black, with film grain.",
  look: { bg: "#000000", ink: "#f2c4c8", font: "Archivo Black", weight: 400, upper: true, text: "ORBIT ORBIT", size: 0.12 },
  params: { radius: [0.1, 0.5, 0.36, 0.005, "sphere size"], bands: [2, 30, 9, 1, "number of light bands"], spin: [0, 3, 1, 0.05, "spin per loop"], wrap: [0.5, 4, 1.6, 0.05, "how many times the text wraps around"], grain: [0, 1, 0.35, 0.01, "film grain"], dark: "#0b0f10" },
  render(E, P, t) {
    const L = layer(E, t), D = 3.6, s = A.time(t, D) / D;
    return F.out(E, E.run(`uniform float uRad,uBands,uSpin,uWrap,uGr,uS; uniform vec3 uDark; void main(){ vec2 d=(vUv-.5)*aspect()/uRad; float r2=dot(d,d);
        if(r2>1.){ o=outc(uInk,0.); return; } vec3 n=vec3(d,sqrt(1.-r2));
        float lon=atan(n.x,n.z)/PI*.5+uS*uSpin, lat=asin(n.y)/PI+.5;
        vec2 q=vec2(mix(uBox.x,uBox.z,fract(lon*uWrap)), mix(uBox.y,uBox.w,clamp((lat-.25)*2.,0.,1.)));
        float txv=texture(uA,q).a;
        float light=dot(n,normalize(vec3(.2,-.6,.75)))*.5+.5; light=floor(light*uBands)/uBands;
        vec3 col=mix(uDark,uInk,light); col=mix(col,1.-col*.9,txv*.85);
        col+=(hash(vUv*uRes+floor(uS*90.))-.5)*uGr*.3; float a=smoothstep(1.,.98,r2); o=outc(col,a); }`, { uA: L, uRad: P.radius, uBands: P.bands, uSpin: P.spin, uWrap: P.wrap, uGr: P.grain, uS: s, uDark: hex3(P.dark) }));
  } });

// #22 glass orb: a glass sphere drifts over the layer, refracting it, with a thin-film rainbow rim and highlights
FX.register({ id: "glass-orb", name: "Glass orb", from: "GIF #22", duration: 2.7,
  desc: "A glass bubble drifts across your text, bending it inside with rainbow-edged refraction and bright specular highlights.",
  look: { bg: "#000000", ink: "#ffffff", font: "Inter", weight: 800, upper: true, text: "SE/M\nSI 9", size: 0.18 },
  params: { size2: [0.08, 0.6, 0.3, 0.005, "orb size"], refraction: [0, 1.5, 0.6, 0.01, "how much it bends what's behind"], dispersion: [0, 0.2, 0.05, 0.002, "rainbow split inside"], rim: [0, 2, 1, 0.01, "rainbow rim strength"], drift: [0, 0.4, 0.15, 0.005, "how far the orb drifts"], tint: "#6a4cff" },
  render(E, P, t) {
    const L = layer(E, t), D = 2.7, s = A.time(t, D) / D;
    const c = [.5 + P.drift * Math.sin(s * 2 * Math.PI), (E.box[1] + E.box[3]) / 2 + P.drift * .6 * Math.cos(s * 2 * Math.PI)];
    return F.out(E, E.run(`uniform vec2 uCen; uniform float uR,uRef,uDis,uRim,uS; uniform vec3 uTint; void main(){ vec2 ar=aspect(); vec2 d=(vUv-uCen)*ar/uR; float r=length(d);
        vec4 bg=texture(uA,vUv); if(r>1.){ o=bg; return; }
        vec3 n=vec3(d,sqrt(max(0.,1.-r*r))); vec2 off=-n.xy*uRef*uR*(1.-n.z*.5)/ar;
        float rr=texture(uA,vUv+off*(1.+uDis*10.)).a, gg=texture(uA,vUv+off).a, bb=texture(uA,vUv+off*(1.-uDis*10.)).a;
        vec3 inside=vec3(rr,gg,bb)*uInk; float fres=pow(1.-n.z,3.);
        vec3 rimc=film(r*1.2+uS*2.+n.x)*fres*uRim+uTint*fres*.6;
        float spec=pow(max(0.,dot(reflect(normalize(vec3(-.4,.6,-1.)),n),vec3(0,0,1))),60.)*2.;
        vec3 col=inside*(.6+.4*n.z)+rimc+spec; float a=clamp(max(max(rr,max(gg,bb)),fres*uRim*.9+spec),0.,1.);
        a*=smoothstep(1.,.97,r); o=vec4(col*a,a)+bg*(1.-a)*.0; }`, { uA: L, uCen: c, uR: P.size2, uRef: P.refraction, uDis: P.dispersion, uRim: P.rim, uS: s, uTint: hex3(P.tint) }));
  } });

// #17 lens rings: the layer seen through concentric ring lenses with teal/orange dispersion, rings breathing outward
FX.register({ id: "ring-lens", name: "Ring lens", from: "GIF #17", duration: 1.6,
  desc: "Concentric glass rings ripple out from the centre, bending your text and splitting it into teal and orange.",
  look: { bg: "#000000", ink: "#ffffff", font: "Inter", weight: 800, upper: true, text: "ECHO", size: 0.26 },
  params: { rings: [1, 20, 6, 0.5, "number of rings"], strength: [0, 0.2, 0.05, 0.001, "how much the rings bend things"], split: [0, 0.1, 0.03, 0.001, "teal/orange split"], radius: [0.1, 1, 0.45, 0.01, "size of the lens"], teal: "#36d0ff", orange: "#ff7a3a" },
  render(E, P, t) {
    const L = layer(E, t), D = 1.6, s = A.time(t, D) / D;
    return F.out(E, E.run(`uniform float uRings,uStr,uSplit,uRad,uS; uniform vec3 uTeal,uOr; void main(){ vec2 c=vec2(.5,(uBox.y+uBox.w)*.5); vec2 d=(vUv-c)*aspect(); float r=length(d)/uRad;
        float wave=sin((r*uRings-uS)*2.*PI)*smoothstep(1.,.2,r); vec2 dir=normalize(d+1e-5)/aspect();
        float a0=texture(uA,vUv+dir*wave*uStr).a, a1=texture(uA,vUv+dir*wave*(uStr+uSplit)).a, a2=texture(uA,vUv+dir*wave*(uStr-uSplit)).a;
        vec3 col=uInk*a0*.7+uTeal*a1*.8+uOr*a2*.8; float rim=smoothstep(.9,1.,abs(wave))*smoothstep(1.,.3,r)*.25;
        col+=mix(uTeal,uOr,.5+.5*sin(r*9.))*rim; float a=clamp(max(a0,max(a1,a2))+rim,0.,1.); o=vec4(col,a); }`, { uA: L, uRings: P.rings, uStr: P.strength, uSplit: P.split, uRad: P.radius, uS: s, uTeal: hex3(P.teal), uOr: hex3(P.orange) }));
  } });

// #18 light streaks: the layer smeared into horizontal bands of light (anamorphic streak) that drift, with a chromatic fringe
FX.register({ id: "light-streaks", name: "Light streaks", from: "GIF #18", duration: 1.9,
  desc: "Your text is pulled into long horizontal bands of light with a violet and red fringe, the bands sliding past each other.",
  look: { bg: "#06040f", ink: "#f4eeff", font: "Anton", weight: 400, upper: true, text: "SPEED", size: 0.3 },
  params: { length2: [0, 800, 380, 1, "streak length"], sharpText: [0, 1, 0.35, 0.01, "how much of the sharp text stays visible"], drift: [0, 0.3, 0.08, 0.002, "how much the bands slide"], bands: [2, 60, 14, 1, "number of bands"], violet: "#6a5cff", red: "#ff3050" },
  render(E, P, t) {
    const L = layer(E, t), D = 1.9, s = A.time(t, D) / D;
    const shifted = E.run(`uniform float uDr,uBn,uS; void main(){ float row=floor(vUv.y*uBn); float sp=(hash1(row)-.5)*2.; o=texture(uA,vUv+vec2(sin((uS+hash1(row*3.))*2.*PI)*uDr*sp,0.)); }`, { uA: L, uDr: P.drift, uBn: P.bands, uS: s });
    const st = F.dirBlur(E, shifted, 0, P.length2);
    return F.out(E, E.run(`uniform float uK; uniform vec3 uVio,uRed; void main(){ vec2 px=vec2(0.,3./uRes.y); vec4 a=texture(uA,vUv), up=texture(uA,vUv+px), dn=texture(uA,vUv-px), s=texture(uB,vUv);
        float core=a.a*2.2; vec3 col=uInk*min(core,1.)+uVio*up.a*1.5*(1.-min(core,1.))+uRed*dn.a*1.2*(1.-min(core,1.)); col+=s.rgb*uK;
        float al=clamp(max(core,max(up.a,dn.a)*1.3)+s.a*uK,0.,1.); o=vec4(col,al); }`, { uA: st, uB: shifted, uK: P.sharpText, uVio: hex3(P.violet), uRed: hex3(P.red) }));
  } });

// #13 grid ink: a grid of cells, each a different crop of the letters, eaten by ink noise; some cells turn to halftone; reshuffles
FX.register({ id: "grid-ink", name: "Ink grid", from: "GIF #13", duration: 1.8,
  desc: "The frame splits into a grid of tiles, each a different zoomed crop of your letters in rough black ink; tiles reshuffle and a few flicker into halftone.",
  look: { bg: "#f6f4f8", ink: "#000000", font: "Archivo Black", weight: 400, upper: true, text: "A", size: 0.5 },
  params: { cols: [1, 12, 5, 1, "tiles across"], rows: [1, 20, 3, 1, "tiles down"], zoomMin: [0.5, 4, 1, 0.05, "smallest zoom"], zoomMax: [0.5, 8, 3, 0.05, "biggest zoom"], ink: [0, 1, 0.55, 0.01, "rough ink edges"], halftone: [0, 1, 0.15, 0.01, "chance a tile is halftone"], shuffleFps: [1, 30, 6, 1, "reshuffles per second"] },
  render(E, P, t) {
    const L = layer(E, t), sh = Math.floor(t * P.shuffleFps);
    const inked = F.erode(E, L, 8, P.ink, 30, sh * .37, .5);
    return F.out(E, E.run(`uniform float uC0,uR0,uZ0,uZ1,uHt,uSh; void main(){ vec2 g=vUv*vec2(uC0,uR0); vec2 id=floor(g); vec2 f=fract(g);
        float r1=hash(id+uSh), r2=hash(id+uSh+3.), r3=hash(id+uSh+7.), r4=hash(id+uSh+11.);
        float z=mix(uZ0,uZ1,r1); vec2 c=vec2(mix(uBox.x,uBox.z,r2),mix(uBox.y,uBox.w,r3));
        vec2 q=c+(f-.5)*vec2(1./uC0,1./uR0)/z*vec2(1.,1.);
        float a=texture(uA,q).a;
        if(r4<uHt){ vec2 p=f*vec2(30.,30.*uC0/uR0); float d=length(fract(p)-.5); a=smoothstep(.5,.45,d/sqrt(max(a,.02)));}
        float edge=step(.985,max(f.x,f.y)); o=vec4(uInk*a,a); }`, { uA: inked, uC0: P.cols, uR0: P.rows, uZ0: P.zoomMin, uZ1: P.zoomMax, uHt: P.halftone, uSh: sh }));
  } });

// #20 colour redaction: blurry painterly colour bars sweep over lines of a paragraph, then the lines come back
FX.register({ id: "colour-redact", name: "Colour redaction", from: "GIF #20", duration: 6.5,
  desc: "Over a paragraph of small text, soft blurry bars of colour bloom over a few lines at a time like a highlighter made of paint, then fade to reveal the text again.",
  look: { bg: "#f4f2ee", ink: "#1a1a1a", font: "Inter", weight: 400, upper: false, size: 0.045, leading: 1.25, margin: 0.8,
    text: "When I paint I think and see first and\nmost colour, but colour as motion. Colour not\nonly accompanying form of lateral extension\nand after being moved, remaining arrested.\nBut of perpetual inner movement, as\naggression to and from the spectator,\nbesides interaction and interdependence\nwith shape and hue and light." },
  params: { bars: [1, 6, 3, 1, "bars at a time"], softness: [0, 60, 26, 1, "blur of the paint"], coverage: [0, 1, 0.9, 0.01, "how much of each line is covered"], c1: "#ff2e3a", c2: "#2b3cff", c3: "#59c94a", c4: "#4fd8c8" },
  render(E, P, t) {
    const D = 6.5, s = A.time(t, D) / D, N = Math.max(1, E.wordCount), L = layer(E, t);
    const paint = E.run(`uniform float uBars,uCov,uS,uN; uniform vec3 uC1,uC2,uC3,uC4; void main(){ float h=(uBox.w-uBox.y)/uN; float row=floor((uBox.w-vUv.y)/h);
        vec3 col=vec3(0); float a=0.;
        for(int k=0;k<6;k++){ float fk=float(k); if(fk>=uBars) break; float phase=fract(uS*1.+fk/uBars); float r0=floor(hash1(floor(uS*1.+fk/uBars)*13.+fk)*uN);
          float rows2=1.+floor(hash1(fk+floor(uS+fk/uBars)*7.)*2.); float inRow=step(r0,row)*step(row,r0+rows2-1.);
          float grow=smoothstep(.0,.25,phase)*(1.-smoothstep(.6,.95,phase));
          float x0=uBox.x-.02, x1=mix(uBox.x,uBox.z+.02,uCov*grow); float inX=step(x0,vUv.x)*step(vUv.x,x1);
          vec3 c=fk<1.?uC1:fk<2.?uC2:fk<3.?uC3:uC4; float m=inRow*inX*grow; col=mix(col,c,m); a=max(a,m); }
        o=vec4(col*a,a); }`, { uBars: P.bars, uCov: P.coverage, uS: s, uN: N, uC1: hex3(P.c1), uC2: hex3(P.c2), uC3: hex3(P.c3), uC4: hex3(P.c4) });
    const soft = E.blur(F.displace(E, paint, .15, 6, t, .5), P.softness * E.scale);
    return F.out(E, F.over(E, soft, L));
  } });

// #21 lens ring readout: a ring of thin discs turning edge-on (each disc reads as a pointed lens, thin at the ends, merged in
// the middle), slight motion blur; the text sits in it as a mono readout whose letters flip to other codes and back
FX.register({ id: "wave-capsule", name: "Lens ring readout", from: "GIF #21", duration: 4.8,
  desc: "A ring of thin discs turning slowly, seen edge-on so each disc is a pointed lens: thin at the ends, merged into a solid bar in the middle. Your text sits in it like a readout, letters flipping to random codes and back.",
  look: { bg: "#050505", ink: "#c4c4c4", font: "IBM Plex Mono", weight: 400, upper: true, text: "MS 48", size: 0.026, tracking: 1.5, aspect: "16:9" },
  params: { discs: [6, 80, 27, 1, "number of lenses"], ringWidth: [0.2, 1, 0.76, 0.01, "bar width (share of the frame)"], discHeight: [0.03, 0.4, 0.102, 0.002, "disc height (share of frame width)"],
    discWidth: [0.005, 0.12, 0.031, 0.001, "lens thickness in the middle"], turn: [0, 8, 1, 1, "how many lens-steps it drifts per loop"], blur: [0, 1, 0.12, 0.01, "motion blur"],
    flips: [0, 1, 0.45, 0.01, "how often letters flip to other codes"], textColour: "#141414" },
  render(E, P, t) {
    const D = 4.8, tt = A.time(t, D), s = tt / D, fr = Math.floor(tt * 25);
    // 6 moments per loop where letters flip; the last one always brings every letter back to your text, so it loops
    const EV = [0.55, 1.35, 2.05, 2.75, 3.6, 4.4], CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const tc = hex3(P.textColour);
    // the GIF: lenses evenly spaced along the bar, all full height, their thickness falling off toward the ends like discs on a
    // turning ring (pow(1-u^2,.75)); the row drifts one spacing per loop so it loops; motion blur = 5 samples along the drift
    const ring = E.run(`uniform float uN,uRw,uDh,uDw,uPh,uBl; float lens(vec2 q,float a,float b){ float r=(a*a+b*b)/(2.*a); float c=r-a;
        return max(length(q-vec2(c,0.)),length(q+vec2(c,0.)))-r; }
      float row(vec2 q,float ph){ float X=uRw*.5, sp=uRw/uN, d=1e3; float i0=floor((q.x/sp)-ph);
        for(int k=-3;k<=3;k++){ float x=(i0+float(k)+ph)*sp; float u=x/X; if(abs(u)>=1.) continue;
          float a=max(uDw*pow(1.-u*u,.85),.0004); d=min(d,lens(q-vec2(x,0.),a,uDh*.5)); } return d; }
      void main(){ vec2 q=(vUv-vec2(.5,(uBox.y+uBox.w)*.5))*vec2(1.,uRes.y/uRes.x); float px=.8/uRes.x; float a=0.;
        for(int k=0;k<5;k++){ float dp=(float(k)/4.-.5)*uBl*.25; a+=smoothstep(px,-px,row(q,uPh+dp)); } a/=5.;
        o=vec4(uInk*a,a); }`, { uN: P.discs, uRw: P.ringWidth, uDh: P.discHeight, uDw: P.discWidth, uPh: s * P.turn, uBl: P.blur });
    const txt = E.letters(g => {
      let ch = g.ch, last = -1;
      for (let e = 0; e < EV.length; e++) if (tt >= EV[e]) last = e;
      // state after the last moment that touched this letter: its own char, or a code
      for (let e = last; e >= 0; e--) {
        if (e === EV.length - 1) { ch = g.ch; break; }
        if (rnd(g.k * 7 + e, 31) < P.flips) { ch = CH[Math.floor(rnd(g.k * 13 + e, 5) * CH.length)]; break; }
      }
      // two scramble frames right after a moment that touched this letter
      if (last >= 0 && (last === EV.length - 1 || rnd(g.k * 7 + last, 31) < P.flips)) {
        const since = Math.floor((tt - EV[last]) * 25);
        if (since < 3 && rnd(g.k + last * 3 + since, 77) < .8) ch = CH[Math.floor(rnd(g.k * 3 + fr, 9) * CH.length)];
      }
      return { ch, col: tc };
    }, t);
    return F.out(E, F.over(E, txt, ring));
  } });

// #27 stencil assemble: black, a single stroke, flash to acid yellow, the word assembles from cut stencil pieces, then breaks apart
FX.register({ id: "stencil-build", name: "Stencil assemble", from: "GIF #27", duration: 7.8,
  desc: "From black a single curved stroke appears, the frame flashes acid yellow and your word assembles out of cut stencil pieces sliding into place, holds, then breaks apart.",
  look: { bg: "#d4ea00", ink: "#000000", font: "Rubik Mono One", weight: 400, upper: true, text: "NOISE", size: 0.22 },
  phases: [{ id: "black", label: "black", dur: 0.5, ease: "linear" }, { id: "stroke", label: "one stroke", dur: 1, ease: "smooth" }, { id: "build", label: "pieces assemble", dur: 1.6, ease: "snap" },
    { id: "hold", label: "hold", dur: 2, ease: "linear" }, { id: "break", label: "breaks apart", dur: 1.5, ease: "slow start" }, { id: "black2", label: "black", dur: 1.2, ease: "linear" }],
  params: { cuts: [2, 30, 9, 1, "number of stencil cuts"], gap: [0, 0.03, 0.008, 0.0005, "width of the cut gaps"], travel: [0, 0.5, 0.18, 0.005, "how far pieces slide"], dark: "#000000" },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D);
    const yellow = tl.p("stroke", tt) >= 1 && tl.p("black2", tt) <= 0 ? 1 : 0;
    const build = tl.p("build", tt), brk = tl.p("break", tt), stroke = tl.p("stroke", tt);
    return F.out(E, E.run(`uniform float uCuts,uGap,uTrav,uBuild,uBrk,uStroke,uY; uniform vec3 uDark; void main(){
        vec2 p=vUv*vec2(uCuts,uCuts*.7); vec2 id=floor(p+vec2(hash1(floor(p.y))*.7,hash1(floor(p.x)+3.)*.5)); vec2 f=fract(p);
        float gap=step(uGap*uCuts,f.x)*step(uGap*uCuts,f.y);
        float d=hash(id); float k=clamp(uBuild*1.4-d*.4,0.,1.)*(1.-clamp(uBrk*1.4-d*.4,0.,1.));
        vec2 dir=normalize(vec2(hash(id+1.)-.5,hash(id+2.)-.5)+1e-4);
        vec2 q=vUv+dir*uTrav*(1.-k);
        float a=txt(q)*gap*step(.02,k);
        // the single stroke before the flash: an arc under the word
        vec2 c=vec2(.5,(uBox.y+uBox.w)*.5); vec2 sp=(vUv-c)*aspect(); float arc=smoothstep(.012,.0,abs(length(sp-vec2(0.,-.25))-.3))*step(sp.y,-.0)*step(abs(sp.x),.18*uStroke+.001);
        arc*=(1.-uY);
        vec3 bgc=mix(uDark,uBg,uY); vec3 inkc=mix(uBg,uInk,uY); float al=max(a,arc);
        vec3 col=mix(bgc,inkc,al); o=uTransparent>.5?vec4(inkc*al,al):vec4(col,1.); }`, { uCuts: P.cuts, uGap: P.gap, uTrav: P.travel, uBuild: build, uBrk: brk, uStroke: stroke, uY: yellow, uDark: hex3(P.dark) }));
  } });

// #10 squash tunnel: slit-scan: the frame is cut into vertical strips, each stretching the letters by a different, changing amount
FX.register({ id: "squash-scan", name: "Squash slit-scan", from: "GIF #10", duration: 0.76,
  desc: "The word races sideways through vertical strips that each stretch and squash it differently, soft-edged and smeared, on pale grey.",
  look: { bg: "#d9d9d9", ink: "#0a0a0a", font: "Inter", weight: 900, upper: false, text: "scan", size: 0.3 },
  params: { strips: [1, 12, 4, 1, "number of strips"], stretch: [1, 12, 5, 0.1, "how much strips stretch"], speed2: [0, 4, 1.4, 0.05, "scroll speed"], soften: [0, 60, 18, 1, "soft blur"] },
  render(E, P, t) {
    const L = layer(E, t);
    const sl = E.run(`uniform float uStr,uN,uSp,uT; void main(){ float strip=floor(vUv.x*uN); float r=hash1(strip*1.7+floor(uT*uSp*2.));
        float sx=mix(1./uStr,uStr,r); float x0=strip/uN; float local=(vUv.x-x0)*uN;
        float cx=fract(uT*uSp+r)*(uBox.z-uBox.x)+uBox.x; float qx=cx+(local-.5)/uN/sx;
        o=texture(uA,vec2(qx,vUv.y)); }`, { uA: L, uStr: P.stretch, uN: P.strips, uSp: P.speed2, uT: t });
    return F.out(E, E.blur(F.dirBlur(E, sl, 0, P.soften * 2), P.soften * .3 * E.scale));
  } });
