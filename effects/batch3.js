// Batch 3: the GIFs that are materials, lenses and 3D. All work on text OR an image (anything drawn by E.letters).
"use strict";
const layer = (E, t) => E.letters(() => ({}), t);

// #23 point-cloud scan (the turning head scan): the layer is extruded into a solid and sampled as a lidar cloud. Points run in
// vertical scan columns (dense down, sparse across) like the GIF; front/back faces plus the side walls in slices, all added together,
// so edges seen side-on pile up into bright rims. Loose dust drifts in the volume. Depth grows from flat (readable) to deep and back.
FX.register({ id: "point-scan", name: "3D point scan", from: "GIF #23", duration: 6,
  desc: "Your text or image becomes a lidar-style cloud of points in vertical scan lines: it sits flat and readable, grows into a deep 3D block, turns so the edges pile up into glowing rims, then flattens back.",
  look: { bg: "#02070b", ink: "#a9dcff", font: "Archivo Black", weight: 400, upper: true, text: "SCAN", size: 0.2, aspect: "1:1" },
  phases: [{ id: "flat", label: "flat, readable", dur: 1, ease: "linear" }, { id: "deepen", label: "grows deep", dur: 0.9, ease: "smooth" },
    { id: "turn", label: "turns", dur: 2.4, ease: "smooth+" }, { id: "flatten", label: "flattens", dur: 0.9, ease: "smooth" }, { id: "rest", label: "rest", dur: 0.8, ease: "linear" }],
  params: { depth: [0, 1.5, 0.7, 0.01, "how deep the block gets"], turn: [0, 12.57, 6.283, 0.01, "how far it turns (6.28 = one full turn)"], sway: [0, 1, 0.35, 0.01, "extra wobble while it turns"],
    tilt: [-1, 1, 0.12, 0.01, "tilt forward/back"], columns: [30, 400, 110, 1, "scan columns across"], rows: [100, 1500, 700, 1, "points down each column"],
    slices: [2, 40, 18, 1, "slices through the depth (more = solid walls)"], pointSize: [0.5, 6, 1.8, 0.1, "point size"], bright: [0.2, 6, 1.3, 0.01, "brightness"],
    dust: [0, 1, 0.35, 0.01, "loose points floating around"], glow: [0, 2, 0.9, 0.01, "glow"], tintAmt: [0, 1, 0.9, 0.01, "use the text colour (vs the image's own colours)"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D);
    const dp = (tl.p("deepen", tt) - tl.p("flatten", tt)) * P.depth, tp = tl.p("turn", tt);
    const yaw = tp * P.turn + Math.sin(tp * Math.PI) * P.sway * Math.sin(tt * 2.1) * .6, pitch = P.tilt * Math.sin(tp * Math.PI);
    const L = layer(E, tt);
    const wall = E.run(`void main(){ vec2 px=1.5/uRes; float a=texture(uA,vUv).a; float m=min(min(texture(uA,vUv+vec2(px.x,0)).a,texture(uA,vUv-vec2(px.x,0)).a),min(texture(uA,vUv+vec2(0,px.y)).a,texture(uA,vUv-vec2(0,px.y)).a)); o=vec4(clamp((a-m)*3.,0.,1.)); }`, { uA: L });
    const col = E.imageMode ? null : E.ink, base = { density: P.rows, colScale: P.columns / P.rows * E.h / E.w, rowScale: 1, yaw, pitch, depth: Math.max(dp, 1e-4), size: P.pointSize, jitter: .6,
      tint: E.ink, tintK: P.tintAmt, scan: 0, t: tt, layer: true, persp: .35 };
    const N = dp < .01 ? 1 : P.slices, b = P.bright * (dp < .01 ? 1 : 3 / Math.sqrt(N + 2));
    // faces: front and back
    const acc = E.points(L, L, { ...base, z: .5, bright: b });
    if (N > 1) { E.points(L, L, { ...base, z: -.5, bright: b * .7, target: acc });
      for (let i = 1; i < N; i++) E.points(L, wall, { ...base, z: .5 - i / N, bright: b * 1.2, target: acc }); }
    // dust: a faint sheet of random points behind, turning with it
    if (P.dust > 0) { const dustL = E.run(`void main(){ float n=hash(floor(vUv*vec2(160.,90.))); o=vec4(step(.975,n))*smoothstep(.5,.1,length((vUv-.5)*vec2(1.,1.6))); }`, {});
      E.points(dustL, dustL, { ...base, depth: .9, z: -1, bright: P.dust * 2.5, size: P.pointSize * .8, layer: true, target: acc, tintK: 1 }); }
    let out = acc;
    if (P.glow > 0) out = F.glow(E, out, 14, P.glow, col);
    return F.out(E, out);
  } });

// #0 wet chrome (from the GIF frame by frame): soft silver-grey blobs like melted glossy plastic seen through wet glass, fine dark
// creases, saturated rainbow fringes (orange / blue / red / green) along the creases and edges, out-of-focus warm and blue copies
// floating behind on dark brown, faint vertical streaking; the shapes re-form every couple of frames.
FX.register({ id: "oil-chrome", name: "Wet chrome", from: "GIF #0", duration: 1,
  desc: "Your letters melt into soft silver-grey glossy blobs with fine dark creases and saturated rainbow fringes, blurry warm and blue copies floating behind on dark brown, re-forming every couple of frames.",
  look: { bg: "#120d09", ink: "#c8c6c4", font: "Unbounded", weight: 900, upper: true, text: "FLOW", size: 0.4, margin: 1, aspect: "1:1" },
  params: { melt: [0, 3, 1.6, 0.01, "how much the letters melt out of shape"], round: [2, 60, 26, 0.5, "how rounded / puffy"], creases: [0, 2, 1, 0.01, "fine dark creases"],
    rainbow: [0, 2, 0.8, 0.01, "rainbow fringes"], behind: [0, 1.5, 0.8, 0.01, "blurry copies behind"], streak: [0, 1, 0.4, 0.01, "vertical streaks"],
    boil: [1, 24, 12, 1, "new shape this many times a second"], flow: [0, 1, 0.4, 0.01, "how much each new shape follows the last"] },
  render(E, P, t) {
    const st = Math.floor(t * P.boil), ph = (st * (1 - P.flow) * 5.17 + t * P.flow * 2.1) % 97;
    const L = layer(E, t);
    // melt: push the letters around with smooth noise, then soften into a height field
    const M = E.run(`uniform float uM,uPh; void main(){ vec2 p=vUv*vec2(uRes.x/uRes.y,1.)*3.; vec2 d=vec2(fbm(p+uPh),fbm(p+vec2(3.1,7.7)-uPh*.8))-.5;
        o=texture(uA,vUv+d*uM*.09); }`, { uA: L, uM: P.melt, uPh: ph });
    const H = E.blur(M, P.round * E.scale);
    const back = E.blur(E.run(`uniform float uPh; void main(){ vec2 q=(vUv-.5)*1.6+.5+vec2(sin(uPh*1.3),cos(uPh*.7))*.06; float a=texture(uA,q).a; float b=texture(uA,(vUv-.5)*.7+.5+vec2(.2,-.1)).a;
        o=vec4(vec3(1.,.55,.25)*a*.6+vec3(.25,.5,1.)*b*.5,max(a,b)*.6); }`, { uA: H, uPh: ph }), 40 * E.scale);
    return F.out(E, E.run(`uniform sampler2D uBk,uM2; uniform float uCr,uRb,uBh,uSt,uPh;
      float hgt(vec2 uv){ return texture(uA,uv).a; }
      void main(){ vec2 px=1.5/uRes; float h=hgt(vUv); float hx=hgt(vUv+vec2(px.x,0))-hgt(vUv-vec2(px.x,0)), hy=hgt(vUv+vec2(0,px.y))-hgt(vUv-vec2(0,px.y));
        vec3 n=normalize(vec3(-hx*9.,-hy*9.,1.)); float edge=1.-n.z;
        float m=smoothstep(.12,.42,h);                                                 // inside the blob
        // creases: thin dark lines following a noise field inside the shape, bunched where the surface bends
        float cn=fbm(vUv*vec2(uRes.x/uRes.y,1.)*2.2+uPh*.6+n.xy*1.2); float cr=smoothstep(.05,0.,abs(sin(cn*7.)))*uCr*smoothstep(.35,.7,h)*(.4+edge*2.);
        // matte-gloss silver: soft light from above, broad sheen
        float dif=.55+.45*dot(n,normalize(vec3(-.3,.6,.75))); vec3 silver=uInk*dif + pow(max(0.,dot(reflect(normalize(vec3(.3,-.6,-1.)),n),vec3(0,0,1))),8.)*.35;
        // rainbow fringes: thin-film colour along creases and edges, split per channel
        vec3 irid=film(cn*1.2+n.x*.8+uPh*.1); float fr=clamp(smoothstep(.3,.85,edge)*1.2+cr*.9,0.,1.)*uRb;
        vec3 col=mix(silver,irid*1.25,fr*.75); col*=1.-cr*.85;
        // background: dark brown + blurry copies
        vec3 bg=uBg+texture(uBk,vUv).rgb*uBh;
        vec3 outc2=mix(bg,col,m);
        // faint vertical streaking
        float sl=hash(vec2(floor(gl_FragCoord.x/2.),floor(uPh*3.)))-.5; outc2*=1.+sl*uSt*.18; outc2+=texture(uA,vUv+vec2(0.,.03)).a*uSt*.04;
        o=uTransparent>.5?vec4(col*m,m):vec4(outc2,1.); }`, { uA: H, uBk: back, uCr: P.creases, uRb: P.rainbow, uBh: P.behind, uSt: P.streak, uPh: ph }));
  } });

// #28 relief (from the GIF frame by frame): a field of rounded cells and fine cracked ridges, embossed and lit from the top
// left, painted in drifting patches of blood red, gold, cyan, pink and near-black; it re-forms every couple of frames (boils).
// Your letters are pressed up out of it as raised plateaus with their own hot colour.
FX.register({ id: "lava-relief", name: "Boiling relief", from: "GIF #28", duration: 2,
  desc: "A boiling embossed relief of rounded cells and fine cracks, lit from the top left, in drifting patches of blood red, gold, cyan and pink; your letters are pressed up out of it as raised plateaus.",
  look: { bg: "#0b0303", ink: "#ffcf6a", font: "Archivo Black", weight: 400, upper: true, text: "HEAT", size: 0.26, aspect: "1:1" },
  params: { cells: [3, 40, 9, 0.5, "size of the rounded cells (more = smaller)"], cracks: [0, 2, 1, 0.01, "fine cracked ridges"], warp: [0, 3, 1.4, 0.01, "how twisted it is"],
    relief: [0.2, 4, 1.6, 0.01, "how deep the embossing is"], raise: [0, 3, 0.9, 0.01, "how high the letters stand out"], boil: [1, 24, 12, 1, "new shape this many times a second"],
    drift: [0, 1, 0.35, 0.01, "how much each new shape follows the last (0 = jump, 1 = flow)"], c1: "#b3121a", c2: "#f0a52a", c3: "#4fc4f0", c4: "#ff4fa0" },
  render(E, P, t) {
    const L = layer(E, t), Lb = E.blur(L, 6 * E.scale);
    const st = Math.floor(t * P.boil), ph = st * (1 - P.drift) * 7.31 + t * P.drift * 1.7;
    const field = E.run(`uniform float uCells,uCr,uWp,uRs,uPh; uniform vec3 uC1,uC2,uC3,uC4;
      vec2 vor(vec2 p){ vec2 i=floor(p),f=fract(p); float d1=8.,d2=8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=vec2(hash(i+g+uPh),hash(i+g+uPh+7.)); vec2 r=g+o-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d; } return vec2(sqrt(d1),sqrt(d2)); }
      void main(){ vec2 p=vUv*vec2(uRes.x/uRes.y,1.); vec2 w=vec2(fbm(p*2.+uPh*.37),fbm(p*2.+vec2(5.2,1.3)-uPh*.29))-.5; vec2 q=p+w*uWp*.35;
        vec2 v=vor(q*uCells); float cell=1.-smoothstep(0.,.75,v.x); float wall=smoothstep(.0,.12,v.y-v.x);       // domes, sunk at the walls
        float cr=1.-abs(fbm(q*uCells*.9+uPh)*2.-1.); cr=pow(cr,10.)*uCr;                                        // fine cracks
        float hgt=cell*wall*.55+cr*.35+fbm(q*3.+uPh*.2)*.25;
        float m=texture(uA,vUv).a; hgt=mix(hgt,1.15+hgt*.15,m*uRs);                                              // letters raised
        // colour patches: low-frequency warped noise through a 5-colour palette
        float k=fbm(q*3.1+vec2(uPh*.21,-uPh*.17)); float k2=fbm(q*4.3+9.-uPh*.13); float k3=noise(q*9.+uPh);
        vec3 col=mix(vec3(.06,.015,.01),uC1*.8,smoothstep(.32,.55,k));
        col=mix(col,vec3(.35,.17,.05),smoothstep(.45,.62,k2)*.7);                                                    // brown
        col=mix(col,uC2,smoothstep(.58,.72,k)*smoothstep(.45,.65,k2)); col=mix(col,uC3,smoothstep(.62,.76,k2)*(1.-smoothstep(.55,.7,k))*.9);
        col=mix(col,uC4,smoothstep(.7,.82,k)*smoothstep(.3,.55,k3)); col*=.75+.5*k3;
        col=mix(col,col*1.35+uInk*.15,m);                                                                             // letters: same paint, hotter
        o=vec4(col,hgt); }`, { uA: Lb, uCells: P.cells, uCr: P.cracks, uWp: P.warp, uRs: P.raise, uPh: ph % 97, uC1: hex3(P.c1), uC2: hex3(P.c2), uC3: hex3(P.c3), uC4: hex3(P.c4) });
    return F.out(E, E.run(`uniform float uRel; void main(){ vec2 e=vec2(1./uRes.x,0.), f=vec2(0.,1./uRes.y); float h=texture(uA,vUv).a;
        vec3 n=normalize(vec3((texture(uA,vUv-e).a-texture(uA,vUv+e).a)*uRel*uRes.y*.012,(texture(uA,vUv-f).a-texture(uA,vUv+f).a)*uRel*uRes.y*.012,1.));
        vec3 Ld=normalize(vec3(-.6,.65,.55)); float dif=max(dot(n,Ld),0.); float sp=pow(max(dot(reflect(-Ld,n),vec3(0,0,1)),0.),24.);
        vec3 c=texture(uA,vUv).rgb; float ao=.55+.45*smoothstep(0.,.6,h);
        vec3 col=c*(.12+1.25*dif)*ao + (c*.6+.4)*sp*.9 + c*pow(1.-n.z,2.)*.6;                 // rim light picks up the colour
        o=vec4(col,1.); }`, { uA: field, uRel: P.relief }));
  } });

// #32 caustic water (from the GIF): looking down through a rippling water surface: dark rounded cells, wide and squashed by
// perspective (smaller toward the top), outlined by glowing light filaments; the light splits into amber on one side and
// cyan on the other with a pink sheen, a hazy bright patch near the top. The water flows slowly. Your letters are where the light
// comes through strongest.
FX.register({ id: "neon-caustic", name: "Caustic water", from: "GIF #32", duration: 2.4,
  desc: "Looking down through rippling water: dark rounded cells outlined by glowing light filaments, amber on one side and cyan on the other, a hazy bright patch above; your letters are where the light pours through.",
  look: { bg: "#06080a", ink: "#ffe2b0", font: "Anton", weight: 400, upper: true, text: "CURRENT", size: 0.2, aspect: "1:1" },
  params: { cells: [2, 20, 6.5, 0.1, "size of the water cells (more = smaller)"], perspective: [0, 1, 0.6, 0.01, "squash toward the top, like looking across the water"],
    sharp: [2, 40, 14, 0.5, "how thin the light filaments are"], split: [0, 0.08, 0.025, 0.001, "colour split of the light (amber / cyan)"], outside: [0, 1, 0.14, 0.01, "light outside the letters"],
    haze: [0, 1, 0.5, 0.01, "bright haze near the top"], flow: [0, 3, 1, 0.01, "how fast the water moves"], warm: "#ff9a2e", cool: "#5ec8ff" },
  render(E, P, t) {
    const L = layer(E, t), M = E.blur(L, 10 * E.scale);
    // seamless loop: the cells swirl a whole number of times per loop, and the flow noise goes once round a circle
    const D = 2.4, tt = A.time(t, D), cyc = A.snap(P.flow * .9 * D / (2 * Math.PI)), lp = { ph: 2 * Math.PI * cyc * tt / D, rg: A.ring(tt, D, P.flow * .15 * D / (2 * Math.PI)) };
    const raw = E.run(`uniform float uCells,uPer,uSh,uSp,uPh; uniform vec2 uRg;
      float edge(vec2 p){ vec2 i=floor(p),f=fract(p); float d1=8.,d2=8.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 h=vec2(hash(i+g),hash(i+g+5.)); vec2 o=.5+.42*sin(uPh+6.2831*h); vec2 r=g+o-f; float d=length(r); if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d; }
        return exp(-(d2-d1)*uSh); }
      vec2 warp(vec2 uv){ vec2 p=(uv-vec2(.5,0.))*vec2(uRes.x/uRes.y,1.); float z=1.+uPer*2.2*uv.y; p.x*=z*.55; p.y=(uPer>0.? (exp(uv.y*uPer*1.6)-1.)/(uPer*1.6) : uv.y)*1.25;
        p+=vec2(fbm(p*1.5+uRg),fbm(p*1.5+vec2(4.,1.)-uRg.yx*.8))*.35; return p*uCells; }
      void main(){ vec2 q=warp(vUv); vec2 dq=vec2(uSp*uCells,0.);
        float r=edge(q+dq), g=edge(q), b=edge(q-dq);
        float inner=1.-smoothstep(.0,.6,g);
        o=vec4(r,g,b,inner); }`, { uCells: P.cells, uPer: P.perspective, uSh: P.sharp, uSp: P.split, uPh: lp.ph, uRg: lp.rg });
    const glow = E.blur(raw, 9 * E.scale), glow2 = E.blur(raw, 30 * E.scale);
    return F.out(E, E.run(`uniform sampler2D uG,uG2,uM; uniform float uOut,uHz; uniform vec3 uWarm,uCool;
      void main(){ vec4 c=texture(uA,vUv); vec3 g=texture(uG,vUv).rgb, g2=texture(uG2,vUv).rgb; float m=texture(uM,vUv).a; float k=mix(uOut,1.7,m);
        // filament core white, amber spill from the red-shifted copy, cyan from the blue one
        vec3 fil=vec3(1.,.96,.9)*pow(c.g,1.5)*1.3 + uWarm*c.r*.9 + uCool*c.b*.9;
        vec3 spill=uWarm*g.r*1.1+uCool*g.b*1.1+vec3(.9,.5,.9)*g.g*.25*(.5+.5*sin(vUv.x*9.+vUv.y*5.));   // pink sheen
        vec3 col=(fil+spill*1.2+(uWarm*g2.r+uCool*g2.b)*.6)*k;
        col+=vec3(.05,.035,.02)*(1.-c.a);                                                            // dark brown-teal cell bodies
        col+=mix(uCool,vec3(1.,.92,.8),.6)*uHz*smoothstep(.45,1.,vUv.y)*(.4+.6*g2.g)*.5;              // haze
        col=mix(uBg,col,1.)+uBg; o=vec4(col,1.); if(uTransparent>.5){ float a=clamp(max(col.r,max(col.g,col.b)),0.,1.); o=vec4(col,a); } }`,
      { uA: raw, uG: glow, uG2: glow2, uM: M, uOut: P.outside, uHz: P.haze, uWarm: hex3(P.warm), uCool: hex3(P.cool) }));
  } });

// #19 plasma plume (from the GIF frame by frame): a mirror-symmetric fluid fountain on near-black: above, a pink-white plume
// spreading into a mushroom cap with fine ribs; below, a teal-green column with rainbow fringes and a glowing pool at the base;
// a thin bright thread between them with a bead of light that pinches and travels up. Your text is the source in the middle.
FX.register({ id: "plasma-flow", name: "Plasma plume", from: "GIF #19", duration: 1.8,
  desc: "A mirror-symmetric glowing fluid fountain: a pink-white plume rises into a ribbed mushroom cap, a teal-green column with rainbow fringes falls into a glowing pool, and a bead of light pinches along the thread between. Your text is the source.",
  look: { bg: "#03080a", ink: "#ffffff", font: "Syne", weight: 800, upper: true, text: "RISE", size: 0.13, aspect: "16:9" },
  params: { rise: [0, 0.6, 0.34, 0.005, "how far the plume rises"], fall: [0, 0.6, 0.3, 0.005, "how far the column falls"], spread: [0, 1, 0.6, 0.01, "how wide the cap spreads"],
    ribs: [0, 30, 12, 0.5, "fine ribs in the cap"], fringe: [0, 1.5, 0.8, 0.01, "rainbow fringes"], bead: [0, 1, 1, 0.01, "travelling bead of light"],
    top: "#ff8fb8", bottom: "#3fe0b0", glow: [0, 2, 1, 0.01, "glow"] },
  render(E, P, t) {
    const D = 1.8, s = A.time(t, D) / D, L = layer(E, t), Lb = E.blur(L, 14 * E.scale);
    const cy = (E.box[1] + E.box[3]) / 2, th = (E.box[3] - E.box[1]) / 2;
    let out = E.run(`uniform sampler2D uLb; uniform float uRise,uFall,uSpr,uRibs,uFr,uBead,uS,uCy,uTh; uniform vec3 uTop,uBot;
      void main(){ vec2 p=vUv; p.x=.5-abs(p.x-.5); float ax=(p.x-.5)*uRes.x/uRes.y; float y=p.y-uCy;
        vec3 col=vec3(0);
        // plume up: width grows with height, mushroom cap at the top
        if(y>uTh*.4){ float h=(y-uTh*.4)/uRise; float w=.02+.05*h+uSpr*.45*smoothstep(.6,1.05,h)*h; float wob=(fbm(vec2(h*3.-uS*6.,1.))-.5)*.03;
          float d=abs(ax+wob)/w; float body=exp(-d*d*2.2)*smoothstep(1.15,.85,h)*smoothstep(0.,.08,h);
          float rib=uRibs>0.?.75+.25*sin(d*uRibs+h*6.-uS*6.2831*2.):1.;
          float edge=exp(-pow((d-1.)*3.,2.))*body;
          col+=mix(uTop,vec3(1.),smoothstep(.5,1.,1.-d))*body*rib*1.1 + film(d*1.6+h)*edge*uFr*.5; }
        // column down: narrower, teal-green, rainbow fringe, pool at the bottom
        if(y<-uTh*.4){ float h=(-y-uTh*.4)/uFall; float w=.025+.03*sin(h*9.-uS*12.56)*.3+.04*h+.25*smoothstep(.85,1.05,h)*(h-.85)*4.;
          float d=abs(ax)/w; float body=exp(-d*d*2.)*smoothstep(1.1,.9,h);
          float edge=exp(-pow((d-.9)*3.5,2.))*body;
          col+=mix(uBot,vec3(.9,1.,.95),smoothstep(.6,1.,1.-d))*body*.9 + film(d*1.3-h*2.)*edge*uFr*.7;
          col+=uBot*exp(-pow((h-1.)*9.,2.))*smoothstep(.9,.0,abs(ax)*1.6)*.6; }
        // thread + bead between source and plume / column
        float thr=exp(-pow(ax*260.,2.))*smoothstep(uTh*1.9+uRise*.2,uTh*.5,abs(y))*.8;
        float by=uCy+uTh*.5+fract(uS)*uRise*.6; float bead=uBead*exp(-pow(ax*90.,2.)-pow((p.y-by)*55.,2.));
        col+=vec3(.8,1.,.95)*thr*.3+mix(vec3(1.,.7,.3),vec3(.4,1.,.9),fract(uS))*bead*1.4;
        // the text itself, lit
        col+=vec3(1.)*texture(uA,vUv).a*.9+uTop*texture(uLb,vUv).a*.4;
        o=vec4(col,clamp(max(col.r,max(col.g,col.b)),0.,1.)); }`, { uA: L, uLb: Lb, uRise: P.rise, uFall: P.fall, uSpr: P.spread, uRibs: P.ribs, uFr: P.fringe, uBead: P.bead, uS: s, uCy: cy, uTh: th, uTop: hex3(P.top), uBot: hex3(P.bottom) });
    if (P.glow > 0) out = F.glow(E, out, 22, P.glow);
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
    // hand-pushed path: a few key positions per loop, each reached with a quick push and an overshoot, then a hover (not a smooth orbit)
    const K = 4, kf = s * K, k0 = Math.floor(kf), u = kf - k0, key = i => { const j = ((i % K) + K) % K; return [(rnd(j, 31) - .5) * 2, (rnd(j, 37) - .5) * 1.4]; };
    const e = Ease.outBack(Math.min(1, u * 2.2)), a0 = key(k0), a1 = key(k0 + 1);
    const wob = [Math.sin(t * 7.3) * .04 + (rnd(Math.floor(t * 12), 3) - .5) * .03, Math.cos(t * 5.1) * .04 + (rnd(Math.floor(t * 12), 4) - .5) * .03];
    const c = [.5 + P.drift * (a0[0] + (a1[0] - a0[0]) * e + wob[0]), (E.box[1] + E.box[3]) / 2 + P.drift * .6 * (a0[1] + (a1[1] - a0[1]) * e + wob[1])];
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

// #17 spinning lens (from the GIF frame by frame): a glowing glass disc with concentric rings inside, slowly turning on its
// horizontal axis so it squashes to an ellipse and opens again, bright rim arcs swapping top and bottom; light split into teal and
// orange, a hot orange core, radial streaks like a zoom blur, soft and out of focus. Your text lies on the disc and turns with it.
FX.register({ id: "ring-lens", name: "Spinning lens", from: "GIF #17", duration: 1.6,
  desc: "A glowing glass disc with rings inside slowly turns on its axis, squashing to an ellipse and opening again; teal and orange light, a hot core and radial streaks. Your text lies on the disc and turns with it.",
  look: { bg: "#000000", ink: "#ffffff", font: "Inter", weight: 800, upper: true, text: "ECHO", size: 0.12, aspect: "16:9" },
  params: { radius: [0.1, 0.5, 0.3, 0.005, "disc size (share of frame height)"], turn: [0, 1, 1, 1, "turns per loop"], rings: [0, 12, 4, 0.5, "rings inside"],
    split: [0, 0.1, 0.04, 0.001, "teal / orange split"], streaks: [0, 1, 0.6, 0.01, "radial streaks"], core: [0, 2, 0.9, 0.01, "hot core"], soft: [0, 30, 6, 0.5, "out of focus"],
    teal: "#38c6e8", orange: "#ff6a2a" },
  render(E, P, t) {
    const D = 1.6, s = A.time(t, D) / D, ang = s * Math.PI * 2 * P.turn;
    const L = layer(E, t);
    const disc = E.run(`uniform float uR,uAng,uRings,uSp,uCore; uniform vec3 uTeal,uOr;
      vec4 at(vec2 uv,float sp){ vec2 c=vec2(.5,(uBox.y+uBox.w)*.5); vec2 q=(uv-c)*vec2(uRes.x/uRes.y,1.)/uR*(1.+sp);
        float ca=cos(uAng); float y=q.y/max(abs(ca),.03);                     // undo the tilt: point on the disc
        float r=length(vec2(q.x,y)); if(r>1.15) return vec4(0);
        float face=ca>0.?1.:-1.;
        float rim=exp(-pow((r-1.)*38.,2.))*(.7+.6*abs(sin(uAng))*step(0.,y*face*sign(sin(uAng))));   // rim, brighter on the near edge
        float rg=uRings>0.?pow(.5+.5*cos(r*uRings*6.2831),18.)*.22*smoothstep(1.,.3,r):0.;
        vec2 tu=vec2(c.x+q.x*uR*uRes.y/uRes.x*.95, c.y+y*face*uR*.95); float txv=r<1.?texture(uA,tu).a:0.;
        float core=exp(-r*r*16.)*uCore*(.3+.7*abs(ca));
        return vec4(rim+rg, txv, core, 1.); }
      void main(){ vec4 a=at(vUv,0.), b=at(vUv,uSp), c=at(vUv,-uSp);
        vec3 col=uTeal*(b.x*.9+b.y*.35)+uOr*(c.x*.8+c.y*.35)+vec3(1.)*a.x*.35+vec3(.9,.95,1.)*a.y*.45+uOr*a.z*.9;
        o=vec4(col,clamp(max(col.r,max(col.g,col.b)),0.,1.)); }`, { uA: L, uR: P.radius, uAng: ang, uRings: P.rings, uSp: P.split, uCore: P.core, uTeal: hex3(P.teal), uOr: hex3(P.orange) });
    let out = P.streaks > 0 ? F.over(E, disc, F.zoomBlur(E, disc, [.5, (E.box[1] + E.box[3]) / 2], P.streaks * .18)) : disc;
    if (P.soft > 0) out = F.add(E, out, E.blur(out, P.soft * 3 * E.scale), .35);
    out = E.run(`uniform float uS; void main(){ vec4 a=texture(uA,vUv); o=mix(a,texture(uB,vUv),.5); }`.replace("uniform float uS;", ""), { uA: out, uB: E.blur(out, P.soft * E.scale + .5) });
    return F.out(E, out);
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
  look: { bg: "#f4f2ee", ink: "#1a1a1a", font: "Inter", weight: 400, upper: false, size: 0.045, leading: 1.25, margin: 0.8, wrap: true,
    text: "When I paint I think and see first and\nmost colour, but colour as motion. Colour not\nonly accompanying form of lateral extension\nand after being moved, remaining arrested.\nBut of perpetual inner movement, as\naggression to and from the spectator,\nbesides interaction and interdependence\nwith shape and hue and light." },
  params: { bars: [1, 6, 3, 1, "bars at a time"], softness: [0, 60, 26, 1, "blur of the paint"], coverage: [0, 1, 0.9, 0.01, "how much of each line is covered"], c1: "#ff2e3a", c2: "#2b3cff", c3: "#59c94a", c4: "#4fd8c8" },
  render(E, P, t) {
    const D = 6.5, s = A.time(t, D) / D, N = Math.max(1, (E.lines || [1]).length), L = layer(E, t);
    // each bar keeps its row for the whole loop (it used to re-pick its row from a counter that reset at the loop point, so bars
    // jumped rows mid-stroke there)
    const paint = E.run(`uniform float uBars,uCov,uS,uN; uniform vec3 uC1,uC2,uC3,uC4; void main(){ float h=(uBox.w-uBox.y)/uN; float row=floor((uBox.w-vUv.y)/h);
        vec3 col=vec3(0); float a=0.;
        for(int k=0;k<6;k++){ float fk=float(k); if(fk>=uBars) break; float phase=fract(uS*1.+fk/uBars); float r0=floor(hash1(13.+fk)*uN);
          float rows2=1.+floor(hash1(fk+7.)*2.); float inRow=step(r0,row)*step(row,r0+rows2-1.);
          float grow=smoothstep(.0,.25,phase)*(1.-smoothstep(.6,.95,phase));
          float x0=uBox.x-.02, x1=mix(uBox.x,uBox.z+.02,uCov*grow); float inX=step(x0,vUv.x)*step(vUv.x,x1);
          vec3 c=fk<1.?uC1:fk<2.?uC2:fk<3.?uC3:uC4; float m=inRow*inX*grow; col=mix(col,c,m); a=max(a,m); }
        o=vec4(col*a,a); }`, { uBars: P.bars, uCov: P.coverage, uS: s, uN: N, uC1: hex3(P.c1), uC2: hex3(P.c2), uC3: hex3(P.c3), uC4: hex3(P.c4) });
    const soft = E.blur(F.displace(E, paint, .15, 6, A.ring(t, D, D * .5 / (2 * Math.PI)), .5), P.softness * E.scale);   // seamless loop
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

// #27 stencil build (from the GIF frame by frame): black, a thick acid-yellow squiggle wriggles on its own (on ~12 fps, by hand),
// hard cut to yellow, the word is built from black stencil pieces a few strokes at a time, pieces swap during the hold,
// it's taken apart in reverse, hard cut back to the black squiggle.
FX.register({ id: "stencil-build", name: "Stencil build", from: "GIF #27", duration: 7.8,
  desc: "On black, a thick acid-yellow squiggle wriggles; hard cut to yellow and your word gets built out of black stencil pieces a few strokes at a time, pieces flicker during the hold, then it comes apart in reverse and cuts back to the squiggle.",
  look: { bg: "#000000", ink: "#d4ea00", font: "Rubik Mono One", weight: 400, upper: true, text: "NOISE", size: 0.28, aspect: "1:1", stepFps: 12 },
  phases: [{ id: "black", label: "black", dur: 0.4, ease: "linear" }, { id: "squig", label: "squiggle", dur: 1.3, ease: "linear" }, { id: "build", label: "builds up", dur: 0.9, ease: "slow start" },
    { id: "hold", label: "hold (pieces flicker)", dur: 2.4, ease: "linear" }, { id: "unbuild", label: "comes apart", dur: 1.0, ease: "fast start" }, { id: "squig2", label: "squiggle", dur: 1.4, ease: "linear" },
    { id: "black2", label: "black", dur: 0.4, ease: "linear" }],
  params: { stages: [2, 12, 5, 1, "how many steps the build happens in"], pieceSize: [0.05, 1.2, 0.45, 0.01, "stencil piece size (share of line height)"],
    gap: [0, 0.08, 0.03, 0.002, "stencil gap width"], cuts: [0, 4, 2, 1, "horizontal cuts"], flicker: [0, 0.5, 0.07, 0.01, "share of pieces that blink during the hold"],
    squigWidth: [0.05, 0.6, 0.2, 0.01, "squiggle width"], squigThick: [0.005, 0.08, 0.035, 0.001, "squiggle thickness"], squigWave: [0, 3, 1, 0.01, "how much the squiggle wriggles"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D);
    const sp = E.stencilPieces({ cut: P.pieceSize, gap: P.gap, seed: E.seed || 7, horiz: P.cuts });
    const inYellow = tt >= tl.at ? null : null;
    const r = tl.raw ? null : null;
    const bStart = tl.p("build", tt) > 0 || tl.p("squig", tt) >= 1, bEnd = tl.p("squig2", tt) > 0;
    const yellow = (tl.p("squig", tt) >= 1 && !bEnd) ? 1 : 0;
    const build = Math.floor(tl.p("build", tt) * P.stages + 1e-6) / P.stages, unb = Math.floor(tl.p("unbuild", tt) * P.stages + 1e-6) / P.stages;
    const shown = Math.max(0, build - unb), hold = tl.p("hold", tt) > 0 && tl.p("hold", tt) < 1 ? 1 : 0;
    const sq = yellow ? 0 : (tl.p("squig", tt) > 0 || bEnd) && tl.p("black2", tt) <= 0 ? 1 : 0;
    return F.out(E, E.run(`uniform sampler2D uSP; uniform float uShown,uY,uHold,uFl,uFr,uSq,uSW,uST,uSWave,uTt;
      void main(){ vec4 l=texture(uSP,vUv); float rank=(l.r*255.*256.+l.g*255.)/65535.; float on=l.a>.5 && rank<uShown-1e-4 ? 1. : 0.;
        if(uHold>.5 && hash(vec2(l.b*255.,uFr))<uFl) on=0.;                                               // a few pieces blink out
        float a=on*smoothstep(.35,.65,txt(vUv));
        // squiggle: a thick sine stroke, flat ends, wriggling
        vec2 c=vec2(.5,(uBox.y+uBox.w)*.5); vec2 q=(vUv-c)*vec2(uRes.x/uRes.y,1.); float hw=uSW*.5*uRes.x/uRes.y;
        float ph=sin(uTt*2.3)*1.4; float amp=uST*(1.1+.5*sin(uTt*3.1+1.))*uSWave; float y=amp*sin(q.x/hw*3.14159+ph+1.57)*(.8+.2*cos(q.x/hw*2.));
        float sqa=uSq*smoothstep(uST*.5+.002,uST*.5-.002,abs(q.y-y))*smoothstep(hw+.002,hw-.002,abs(q.x));
        vec3 bgc=mix(uBg,uInk,uY); vec3 fg=mix(uInk,vec3(0.),uY); float al=max(a*uY,sqa);
        vec3 col=mix(bgc,uY>.5?vec3(0.):uInk,al);
        if(uTransparent>.5) o=vec4((uY>.5?vec3(0.):uInk)*al,al); else o=vec4(col,1.); }`,
      { uSP: sp.tex, uShown: shown, uY: yellow, uHold: hold, uFl: P.flicker, uFr: Math.floor(tt * 4), uSq: sq, uSW: P.squigWidth, uST: P.squigThick, uSWave: P.squigWave, uTt: tt }));
  } });

// #10 scanner squash (from the GIF): like a flatbed scanner dragging across moving letters. Every frame is a new jump-cut
// composition: the frame splits into 1-3 panels at hard seams; each panel shows a crop of the word stretched very wide (5-15x),
// sometimes squashed or doubled, warped unevenly across (the scan speed changes), and going out of focus toward one side.
// Pale paper grey, soft dark ink.
FX.register({ id: "squash-scan", name: "Scanner squash", from: "GIF #10", duration: 1.6,
  desc: "Like a flatbed scanner dragged over moving letters: every frame jump-cuts to new panels where crops of your word are stretched very wide, squashed, doubled and going out of focus, soft dark ink on pale grey.",
  look: { bg: "#e0e1e1", ink: "#0b0b0b", font: "Inter", weight: 600, upper: false, text: "scan", size: 0.42, aspect: "4:3" },
  params: { fps2: [2, 30, 12, 1, "new composition this many times a second"], stretch: [1, 40, 5, 0.1, "how wide the crops get stretched"], squash: [0, 1, 0.5, 0.01, "vertical squash / doubling"],
    panels: [1, 4, 3, 1, "most panels per frame"], focus: [0, 1, 0.7, 0.01, "out-of-focus falloff"], warp: [0, 1, 0.6, 0.01, "uneven scan speed"], settle: [0, 0.8, 0.35, 0.01, "end of each loop: the word snaps clean and readable"] },
  render(E, P, t) {
    const L = layer(E, t);
    if (((t % 1.6) + 1.6) % 1.6 / 1.6 > 1 - P.settle) return F.out(E, E.run(`void main(){ float a=texture(uA,vUv).a; vec3 col=mix(uBg,uInk,a); if(uTransparent>.5) o=vec4(uInk*a,a); else o=vec4(col,1.); }`, { uA: L }));   // readable hold
    const B1 = E.blur(L, 10 * E.scale), B2 = E.blur(L, 34 * E.scale);
    const fr = Math.floor(t * P.fps2);
    return F.out(E, E.run(`uniform sampler2D uB1,uB2; uniform float uFr,uSt,uSq,uPn,uFo,uWp;
      float h(float a,float b){ return fract(sin(a*91.7+b*47.3+uFr*13.1)*43758.5453); }
      float samp(vec2 q,float bl){ float a0=texture(uA,q).a, a1=texture(uB1,q).a, a2=texture(uB2,q).a; return bl<.5?mix(a0,a1,bl*2.):mix(a1,a2,bl*2.-1.); }
      void main(){ float np=1.+floor(h(1.,1.)*uPn); float s1=np>1.?.25+h(2.,1.)*.25:2., s2=np>2.?.55+h(3.,1.)*.3:2.;
        float k=vUv.x<s1?0.:(vUv.x<s2?1.:2.); float x0=k==0.?0.:(k==1.?s1:s2), x1=k==0.?min(s1,1.):(k==1.?min(s2,1.):1.);
        float lx=(vUv.x-x0)/max(x1-x0,.01);                       // 0..1 across this panel
        // which bit of the word, how wide, how tall
        vec2 c=vec2(mix(uBox.x,uBox.z,h(k,4.)),mix(uBox.y,uBox.w,.3+h(k,5.)*.4));
        float sx=mix(uSt*.45,uSt*1.6,h(k,6.)); float sy=mix(1.,mix(.55,1.6,h(k,7.)),uSq);
        float wx=(lx-.5); wx+=uWp*.35*sin(wx*6.283*(.5+h(k,8.))+h(k,9.)*6.);    // uneven scan speed
        float dx=wx*(x1-x0)/sx;
        float vy=(vUv.y-.5)/sy; if(h(k,10.)<.35*uSq) vy=abs(vy)-.05;      // sometimes doubled (mirrored)
        vec2 q=vec2(c.x+dx, (uBox.y+uBox.w)*.5+vy+(c.y-(uBox.y+uBox.w)*.5)*.3);
        float side=h(k,11.)<.5?lx:1.-lx; float bl=uFo*smoothstep(.2,1.,side)*mix(.4,1.,h(k,12.));
        float a=samp(q,bl);
        float seam=(np>1.&&abs(vUv.x-s1)<.0015)||(np>2.&&abs(vUv.x-s2)<.0015)?.12:0.;
        vec3 paper=uBg*(1.-.18*pow(length((vUv-.5)*vec2(1.2,1.)),2.))*(.97+.03*h(k,13.));
        vec3 col=mix(paper,uInk,clamp(a*1.15,0.,1.)); col*=1.-seam;
        if(uTransparent>.5) o=vec4(uInk*a,a); else o=vec4(col,1.); }`,
      { uA: L, uB1: B1, uB2: B2, uFr: fr, uSt: P.stretch, uSq: P.squash, uPn: P.panels, uFo: P.focus, uWp: P.warp }));
  } });

// Object spin: any image (a logo, an object) rebuilt as a 3D point cloud that turns, bursts apart, flies back and glitches for a beat.
// Made for "remind you of anything?": the platform logo as a spinning dot sculpture. Works on text too.
FX.register({ id: "point-object", name: "Point cloud object", from: "Rowan, 17 Dec 2026", duration: 4.8,
  desc: "Your image or word becomes a puffy 3D cloud of coloured points: it gathers, turns around like an object, bursts into a cloud and snaps back with a short colour glitch, then rests.",
  look: { bg: "#000000", ink: "#ffffff", font: "Anton", weight: 400, upper: true, text: "LIKES", size: 0.3, aspect: "9:16" },
  phases: [{ id: "gather", label: "points gather", dur: 0.7, ease: "smooth" }, { id: "turn", label: "turns around", dur: 1.6, ease: "smooth" }, { id: "burst", label: "bursts apart", dur: 0.55, ease: "fast start" },
    { id: "back", label: "snaps back", dur: 0.45, ease: "overshoot" }, { id: "glitch", label: "colour glitch", dur: 0.3, ease: "linear" }, { id: "rest", label: "rests", dur: 1.2, ease: "linear" }],
  params: { density: [60, 500, 260, 1, "points per column"], dot: [0.5, 6, 1.8, 0.05, "dot size"], depth: [0, 1.2, 0.45, 0.01, "how puffy / deep"], round: [2, 80, 30, 1, "roundness of the puff"],
    turns: [0, 3, 1, 0.5, "turns"], tilt: [0, 0.8, 0.25, 0.01, "tilts toward you"], burst: [0, 1.5, 0.55, 0.01, "how far the points fly"], glitch: [0, 0.05, 0.018, 0.001, "colour split during the glitch"],
    bright: [0.2, 3, 1.2, 0.01, "brightness of the dots"], bleed: [0, 120, 46, 1, "colour bleeding into the black around it"], bleedK: [0, 2, 0.9, 0.01, "how strong the bleed is"],
    shape: ["thick box", "puff"], thick: [0.05, 1, 0.35, 0.01, "box thickness"], bevel: [0, 1, 0.55, 0.01, "how rounded the box edges are"], slices: [4, 40, 22, 1, "points along the sides"] },
  render(E, P, t) {
    const tl = TL(this, P), tt = A.time(t, tl.D), L = layer(E, t), Dp = E.blur(L, P.round * E.scale);
    const g = tl.p("gather", tt), turn = tl.p("turn", tt), bu = tl.p("burst", tt) * (1 - tl.p("back", tt));
    const yaw = turn * P.turns * 2 * Math.PI + .25 * Math.sin(tt * 1.3) * (1 - turn) * .3, pitch = P.tilt * Math.sin(turn * Math.PI) * .6 + .08 * Math.sin(tt * 2.1);
    const sc = (1 - g) * 1.2 + bu * P.burst, base = { density: P.density, yaw, pitch, size: P.dot, jitter: 1, t: tt, bright: P.bright, scatter: sc };
    let C;
    if (P.shape === "thick box") {
      // an extruded, rounded slab: front and back faces carry the image, the sides are shells of the outline that pull in near the faces (rounded edges)
      const B = E.blur(L, 6 * E.scale), N = P.slices;
      const shell = th => E.run(`uniform float uTh; void main(){ float m=texture(uA,vUv).a; float a=smoothstep(uTh,uTh+.06,m)-smoothstep(uTh+.12,uTh+.2,m); o=vec4(a); }`, { uA: B, uTh: th });
      C = E.points(L, L, { ...base, layer: true, z: 1, depth: P.thick, density: P.density });
      E.points(L, L, { ...base, layer: true, z: -1, depth: P.thick, density: P.density * .7, bright: P.bright * .5, target: C });
      for (let i = 1; i < N; i++) { const z = -1 + 2 * i / N, r = Math.abs(z), inset = P.bevel * (1 - Math.sqrt(Math.max(0, 1 - r * r)));
        E.points(L, shell(.08 + inset * .55), { ...base, layer: true, z, depth: P.thick, density: P.density * .55, bright: P.bright * .55, target: C }); }
    } else C = E.points(L, Dp, { ...base, depth: P.depth });
    const gl = tl.raw("glitch", tt); if (gl > 0 && gl < 1) { const k = P.glitch * (Math.floor(tt * 30) % 2 ? 1 : -.6); C = F.chroma(E, C, k, k * .3); }
    if (P.bleed > 0) C = F.add(E, C, E.blur(C, P.bleed * E.scale), P.bleedK);   // light bleeding into the dark, like a CRT/film halo
    return F.out(E, C);
  } });
