"use strict";
// ======================================================================================================
// FINISH: one analog layer on top of every effect (the same across effects, switched on/off on its own).
// Built from how the real things work, not a generic noise overlay:
//  - Grain: a Boolean model of round silver grains (Newson, Faraj, Galerne & Delon 2017, IPOL "Realistic Film Grain
//    Rendering"): each grain is a small disc that is developed or not with a probability set by the local exposure, so
//    the grain is round, clumps, and follows the image instead of sitting on top of it.
//  - Halation: light goes through the emulsion, bounces off the film base and re-exposes the red layer (deepest),
//    so the halo is red-orange: each channel blurred on its own with radii 1.4 : 1.0 : 0.7 (red widest), added only
//    from the bright parts. Bloom (neutral, wide, faint) goes with it.
//  - Tone: film-like toe and shoulder (soft blacks, highlights that roll off instead of clipping), warm cast, faded blacks.
//  - Tape (camcorder / VHS): colour is recorded at a much lower resolution than brightness, so colour bleeds sideways
//    and lags to the right; brightness gets an edge-sharpening halo; a slow tracking wobble.
//  - Round pixels: the image rebuilt from soft round dots (CRT phosphors / LED), with dark gaps and a beam glow.
//  - Halftone dither: round clustered dots instead of square pixel noise.
//  - Hand motion: frames held on 2s/3s with uneven holds, and "boil" (the whole frame redrawn slightly differently
//    each held frame, like hand-drawn animation), plus film gate weave and exposure flicker.
// ======================================================================================================
const FINISH_DEF = { on: true, preset: "Soft colour grain", textOnly: 1, focus: 0, cnoise: 0, cnSize: 1.6, scatter: 0, stipple: 0, tv: 0, grain: 0.55, grainSize: 1.6, halation: 0.55, bloom: 0.35, warmth: 0.55, fade: 0.35, tape: 0, round: 0, roundSize: 4,
  dither: 0, ditherSize: 3, soft: 0.3, vignette: 0.45, weave: 0.5, flicker: 0.35, boil: 0.4, handFps: 12, uneven: 0.5 };
const FINISH_PRESETS = {
  "Off": { on: false },
  // Rowan's own mix (17 Dec 2026, "attention is valuable" heatmap): halation-heavy, scatter + coarse colour speckle, letters only
  "Rowan glow scatter": {"textOnly": 1, "focus": 0, "cnoise": 0.24, "cnSize": 5, "scatter": 0.46, "stipple": 0, "tv": 0, "grain": 0, "grainSize": 1.6, "halation": 1.5, "bloom": 0.35, "warmth": 0, "fade": 0.05, "tape": 0, "round": 0, "roundSize": 4, "dither": 0, "ditherSize": 10, "soft": 0, "vignette": 0.2, "weave": 0.3, "flicker": 0.2, "boil": 0.3, "handFps": 12, "uneven": 0.5},
  // same look, tuned so words stay sharp enough to read (17 Dec 2026: "pleasure centre" was too blurry)
  "Rowan glow scatter (readable)": {"textOnly": 1, "focus": 0, "cnoise": 0.1, "cnSize": 5, "scatter": 0.06, "stipple": 0, "tv": 0, "grain": 0, "grainSize": 1.6, "halation": 0.45, "bloom": 0.08, "warmth": 0, "fade": 0.05, "tape": 0, "round": 0, "roundSize": 4, "dither": 0, "ditherSize": 10, "soft": 0, "vignette": 0.2, "weave": 0.1, "flicker": 0.12, "boil": 0.08, "handFps": 30, "uneven": 0},
  // from Rowan's reference pictures (Dec 2026): soft out-of-focus picture under heavy coloured high-ISO noise (the hand)
  "Soft colour grain": { focus: 0.6, cnoise: 1.0, cnSize: 1.6, scatter: 0, stipple: 0, tv: 0, grain: 0, halation: 0.35, bloom: 0.45, warmth: 0.35, fade: 0.1, tape: 0, round: 0, dither: 0, soft: 0, vignette: 0.35, weave: 0.4, flicker: 0.25, boil: 0.35, handFps: 12, uneven: 0.5 },
  // pixels sprayed out of place + colour noise (the flowers)
  "Pixel scatter": { focus: 0.25, cnoise: 0.5, cnSize: 1.2, scatter: 0.7, stipple: 0, tv: 0, grain: 0, halation: 0.25, bloom: 0.35, warmth: 0.3, fade: 0.05, tape: 0, round: 0, dither: 0, soft: 0, vignette: 0.2, weave: 0.3, flicker: 0.2, boil: 0.3, handFps: 12, uneven: 0.5 },
  // spray-paint / stipple: one-bit dots sprayed by brightness (the bite, the scribble)
  "Stipple spray": { focus: 0.35, cnoise: 0, scatter: 0.35, stipple: 1, tv: 0, grain: 0, halation: 0, bloom: 0, warmth: 0.1, fade: 0, tape: 0, round: 0, dither: 0, soft: 0, vignette: 0, weave: 0.4, flicker: 0, boil: 0.5, handFps: 10, uneven: 0.6 },
  // analog TV / camcorder ghost: line jitter, mono static, soft glow (the figure, the dove)
  "TV ghost": { focus: 0.4, cnoise: 0.15, cnSize: 1.3, scatter: 0, stipple: 0, tv: 0.85, grain: 0.3, grainSize: 1.3, halation: 0.3, bloom: 0.6, warmth: 0.2, fade: 0.2, tape: 0.4, round: 0, dither: 0, soft: 0, vignette: 0.5, weave: 0.3, flicker: 0.5, boil: 0.2, handFps: 0, uneven: 0 },
  "Warm film": { grain: 0.55, grainSize: 1.6, halation: 0.55, bloom: 0.35, warmth: 0.55, fade: 0.35, tape: 0, round: 0, dither: 0, soft: 0.3, vignette: 0.45, weave: 0.5, flicker: 0.35, boil: 0.4, handFps: 12, uneven: 0.5 },
  "16mm": { grain: 1.0, grainSize: 2.4, halation: 0.8, bloom: 0.45, warmth: 0.7, fade: 0.45, tape: 0, round: 0, dither: 0, soft: 0.55, vignette: 0.7, weave: 1.0, flicker: 0.6, boil: 0.5, handFps: 12, uneven: 0.6 },
  "Camcorder": { grain: 0.25, grainSize: 1.2, halation: 0.25, bloom: 0.5, warmth: 0.45, fade: 0.25, tape: 0.8, round: 0, dither: 0, soft: 0.45, vignette: 0.3, weave: 0.2, flicker: 0.2, boil: 0.2, handFps: 0, uneven: 0 },
  "CRT": { grain: 0.2, grainSize: 1.2, halation: 0.3, bloom: 0.6, warmth: 0.3, fade: 0.2, tape: 0.3, round: 0.9, roundSize: 4, dither: 0, soft: 0.2, vignette: 0.6, weave: 0.1, flicker: 0.3, boil: 0.15, handFps: 0, uneven: 0 },
  "Dither print": { grain: 0.2, grainSize: 1.4, halation: 0.2, bloom: 0.15, warmth: 0.5, fade: 0.4, tape: 0, round: 0, dither: 0.85, ditherSize: 3, soft: 0.2, vignette: 0.35, weave: 0.4, flicker: 0.2, boil: 0.5, handFps: 10, uneven: 0.6 },
  "Clean digital": { grain: 0, halation: 0, bloom: 0, warmth: 0, fade: 0, tape: 0, round: 0, dither: 0, soft: 0, vignette: 0, weave: 0, flicker: 0, boil: 0, handFps: 0, uneven: 0 } };
const FINISH_UI = {
  textOnly: [0, 1, 1, 0.01, "texture only on the letters (1 = background stays clean, 0 = whole frame)"],
  focus: [0, 1, 0.45, 0.01, "out of focus: soft, dreamy blur under everything"],
  cnoise: [0, 1.5, 0.85, 0.01, "coloured high-ISO noise (red/green/blue speckle)"], cnSize: [0.6, 5, 1.6, 0.05, "size of the colour speckle"],
  scatter: [0, 1.5, 0, 0.01, "pixels sprayed out of place"], stipple: [0, 1, 0, 0.01, "spray-paint dots: one-bit stipple by brightness"],
  tv: [0, 1, 0, 0.01, "analog TV: line jitter, static, soft lines"],
  grain: [0, 1.5, 0.55, 0.01, "round film grain that follows the picture"], grainSize: [0.6, 5, 1.6, 0.05, "size of the grains (px at 1080)"],
  halation: [0, 1.5, 0.55, 0.01, "red-orange glow around bright parts, like light bouncing inside film"], bloom: [0, 1.5, 0.35, 0.01, "soft wide glow"],
  warmth: [0, 1.5, 0.55, 0.01, "warm colour, highlights that roll off softly"], fade: [0, 1, 0.35, 0.01, "lifted, milky blacks"],
  soft: [0, 1, 0.3, 0.01, "lens softness"], tape: [0, 1, 0, 0.01, "camcorder tape: colour bleeds sideways, edge halos, wobble"],
  round: [0, 1, 0, 0.01, "rebuilt from round glowing pixels (CRT / LED)"], roundSize: [2, 14, 4, 0.5, "size of the round pixels"],
  dither: [0, 1, 0, 0.01, "round halftone dots instead of smooth tones"], ditherSize: [2, 10, 3, 0.5, "dot spacing"],
  vignette: [0, 1, 0.45, 0.01, "darker corners"], weave: [0, 2, 0.5, 0.01, "frame wobble, like film in a gate"], flicker: [0, 1, 0.35, 0.01, "exposure flicker"],
  boil: [0, 1.5, 0.4, 0.01, "each held frame redrawn a little differently, like hand animation"],
  handFps: [0, 24, 12, 1, "hold frames like hand animation (12 = on twos; 0 = smooth)"], uneven: [0, 1, 0.5, 0.01, "uneven holds (some frames held longer)"] };
const FINISH_NICE = { textOnly: "letters only", cnoise: "colour noise", cnSize: "speckle size", focus: "out of focus", grainSize: "grain size", roundSize: "pixel size", ditherSize: "dot size", handFps: "hand fps", round: "round pixels", tape: "tape", soft: "softness" };

// hand-animated time: held frames at ~handFps, some held 2-3x longer (uneven), deterministic so renders repeat exactly
function handTime(t, f) {
  if (!f || !f.on || !(f.handFps > 0)) return t;
  const step = 1 / f.handFps, i = Math.floor(t / step + 1e-6);
  // walk back to the start of the current hold: frame i is a new drawing unless it continues the previous hold
  let j = i; for (let k = 0; k < 3 && j > 0; k++) { if (rnd(j, 41) < f.uneven * 0.45) j--; else break; }
  return j * step;
}

F.finish = function (E, src, f, t) {
  if (!f || !f.on) return src;
  const fr = Math.floor(t * 24), sc = E.scale;
  const hold = f.handFps > 0 ? Math.floor(handTime(t, f) * f.handFps + 1e-6) : fr;
  // 1. boil: the frame redrawn slightly differently on each held drawing (low-frequency displacement)
  let x = src;
  if (f.boil > 0) x = E.run(`uniform float uBo,uHo; void main(){ vec2 p=vUv*vec2(uRes.x/uRes.y,1.)*7.; vec2 d=vec2(noise(p+uHo*3.1),noise(p+vec2(7.3,2.)+uHo*3.1))-.5;
      o=texture(uA,vUv+d*uBo/uRes); }`, { uA: x, uBo: f.boil * 3.2 * sc, uHo: hold % 97 });
  // 1b. scatter: every pixel takes its colour from a random nearby pixel (gaussian radius), new pattern each held frame
  if (f.scatter > 0) x = E.run(`uniform float uSc,uHo; void main(){ vec2 r=vec2(hash(gl_FragCoord.xy+uHo*1.7),hash(gl_FragCoord.xy*1.3+uHo*2.9));
      vec2 g=sqrt(-2.*log(max(r.x,1e-4)))*vec2(cos(6.2831*r.y),sin(6.2831*r.y)); o=texture(uA,vUv+g*uSc/uRes); }`, { uA: x, uSc: f.scatter * 9 * sc, uHo: hold % 97 });
  // 1c. out of focus: a real wide blur mixed in, highlights bleeding most
  if (f.focus > 0) { const b = E.blur(x, (4 + f.focus * 26) * sc); x = E.run(`uniform float uF; void main(){ vec4 a=texture(uA,vUv), b=texture(uBb,vUv); o=mix(a,b,clamp(uF*1.25,0.,1.)); }`.replace("uniform float uF;", "uniform float uF; uniform sampler2D uBb;"), { uA: x, uBb: b, uF: f.focus }); }
  // 2. halation (per-channel radii 1.4:1:0.7, from the bright parts only) + bloom
  let hal = null, blm = null;
  if (f.halation > 0 || f.bloom > 0) {
    const bright = E.run(`void main(){ vec4 c=texture(uA,vUv); vec3 col=uTransparent>.5?c.rgb:c.rgb+uBg*(1.-c.a); float l=dot(col,vec3(.3,.59,.11)); o=vec4(col*smoothstep(uT0,uT0+.5,l),1.); }`.replace("void main", "uniform float uT0; void main"), { uA: x, uT0: f.glowFrom ?? .45 }, "tmp", .5);
    // glows are soft by nature: blur them on a quarter-size copy (same look, ~1/16 the pixels; full-size halation was ~80% of
    // every frame's cost in the browser)
    if (f.halation > 0) { const r = E.blur(bright, 26 * sc, null, .25), g = E.blur(bright, 18 * sc, null, .25), b = E.blur(bright, 12 * sc, null, .25);
      hal = E.run(`uniform sampler2D uG,uBb; void main(){ o=vec4(texture(uA,vUv).r, texture(uG,vUv).g*.42, texture(uBb,vUv).b*.12,1.); }`, { uA: r, uG: g, uBb: b }, "tmp", .5); }
    if (f.bloom > 0) blm = E.blur(bright, 60 * sc, null, .25);
  }
  // 3. everything else in one pass
  const w1 = rnd(fr, 1) - .5, w2 = rnd(fr, 2) - .5;
  return E.run(`uniform sampler2D uH,uBl,uOrig; uniform float uRoll,uOnly,uCn,uCs,uSt,uTv,uHal,uBlm,uWarm,uFade,uSoft,uTape,uRound,uRS,uDith,uDS,uVig,uFl,uGr,uGS,uFr,uHold;
    uniform vec2 uW;
    vec3 scene(vec2 uv){ vec4 c=texture(uA,uv); return uTransparent>.5?c.rgb:c.rgb+uBg*(1.-c.a); }
    float alphaAt(vec2 uv){ return texture(uA,uv).a; }
    // film tone: toe + shoulder (soft blacks, rolled highlights), per channel
    vec3 filmic(vec3 x){ x=max(x,0.); vec3 a=x*(1.+x*.15)/(1.+x*.85); return a; }
    void main(){
      vec2 uv=vUv+uW/uRes;
      if(uTv>0.){ float ln=floor(gl_FragCoord.y/max(1.,uRes.y/540.)); float j=(hash(vec2(ln,uFr))-.5)*(hash(vec2(floor(ln/7.),uFr))>.8?6.:1.4); uv.x+=j*uTv*2./uRes.x; }
      // tape: chroma recorded at low resolution, smeared and lagging to the right; luma sharpened with a halo
      vec3 col; float al=alphaAt(uv);
      if(uTape>0.){ vec2 px=vec2(1./uRes.x,0.); float wob=sin(uv.y*8.+uFr*.7)*.6+sin(uv.y*90.+uFr*2.3)*.25; uv.x+=wob*uTape*1.5/uRes.x;
        vec3 c0=scene(uv); float Y=dot(c0,vec3(.299,.587,.114));
        float Yb=0.; for(int i=-2;i<=2;i++) Yb+=dot(scene(uv+px*float(i)*2.),vec3(.299,.587,.114)); Yb/=5.;
        Y=Y+(Y-Yb)*uTape*1.2;                                                     // edge halo
        vec3 cc=vec3(0); for(int i=0;i<9;i++) cc+=scene(uv-px*(float(i)*2.2*uTape*1.6+2.*uTape)); cc/=9.;     // colour bleeds right
        float Yc=dot(cc,vec3(.299,.587,.114)); vec3 chroma=cc-Yc;
        col=mix(c0, vec3(Y)+chroma*1.05, uTape);
      } else col=scene(uv);
      // lens softness
      if(uSoft>0.){ vec3 s=vec3(0); for(int i=0;i<6;i++){ float a=float(i)*1.047; s+=scene(uv+vec2(cos(a),sin(a))*uSoft*1.6/uRes.y*uRes.y/1080.*1.); } col=mix(col,s/6.,uSoft*.7); }
      // glows
      col+=texture(uH,uv).rgb*vec3(1.,.55,.3)*uHal*1.2 + texture(uBl,uv).rgb*uBlm*.5;
      // photos: highlight shoulder so glows roll off instead of clipping flat white (camera page; 0 on the text site)
      if(uRoll>0.){ vec3 k=.78+.22*(1.-exp(-max(col-.78,0.)/.22)); col=mix(col, mix(col,k,step(.78,col)), uRoll); }
      // tone + warmth + fade
      vec3 g=mix(col,filmic(col*1.08),uWarm);
      float L=dot(g,vec3(.3,.59,.11));
      g*=mix(vec3(1.),vec3(1.06,1.,.86),uWarm*.6);                                // warm cast, stronger in mids
      g=mix(g,vec3(L),.08*uWarm);                                                 // slightly muted saturation
      g=g*(1.-uFade*.12)+vec3(.055,.045,.04)*uFade;                               // lifted milky blacks
      g*=1.+(hash(vec2(uFr,7.))-.5)*.07*uFl;                                       // exposure flicker
      // round pixels (CRT / LED): sample at the dot centre, draw a soft round dot with a little glow between
      if(uRound>0.){ float s=uRS*uRes.y/1080.; vec2 cell=gl_FragCoord.xy/s; vec2 id=floor(cell); vec2 f=fract(cell)-.5;
        vec2 cuv=(id+.5)*s/uRes; vec3 cs=scene(cuv)+texture(uH,cuv).rgb*vec3(1.,.55,.3)*uHal*1.2;
        cs=mix(cs,filmic(cs*1.08),uWarm)*mix(vec3(1.),vec3(1.06,1.,.86),uWarm*.6);
        float d=length(f); float dot_=smoothstep(.5,.18,d); float glow=exp(-d*d*6.)*.35;
        g=mix(g, cs*(dot_*1.25+glow), uRound); }
      // grain: Boolean model of round grains. Each cell holds 2 grains; a grain is developed with probability ~ exposure.
      if(uGr>0.){ float s=max(uGS*uRes.y/1080.,.6); vec2 p=gl_FragCoord.xy/(s*1.6); vec2 ip=floor(p); float cov=0.;
        float Lg=clamp(dot(g,vec3(.3,.59,.11)),0.,1.); float pd=.25+.6*Lg;          // more grains develop where it's brighter
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=ip+vec2(i,j);
          for(int k=0;k<3;k++){ float fk=float(k); vec2 ctr=c+vec2(hash(c+fk*17.+uHold*1.31),hash(c+fk*29.+uHold*2.17)); float r=.32+.28*hash(c+fk*5.+uHold);
            float dev=step(hash(c+fk*11.+uHold*.73),pd); cov+=dev*smoothstep(r,r*.35,length(p-ctr)); } }
        float mean=pd*3.*3.14159*.36*.36*.55;                                    // average coverage of the developed grains
        float n=clamp(cov,0.,1.6)-mean;
        // density modulation (multiplicative): strongest in the mids, nothing added to pure black
        float w=smoothstep(0.,.25,Lg)*(1.-.55*smoothstep(.6,1.,Lg));
        g*=1.+n*uGr*.55*w; g+=n*uGr*.012; }
      // coloured high-ISO noise: independent per channel, soft round speckle (smooth noise at the speckle size + a little per-pixel)
      if(uCn>0.){ float s=max(uCs*uRes.y/1080.,.6); vec2 p=gl_FragCoord.xy/s; float hf=uHold*7.13;
        vec3 n=vec3(noise(p+hf),noise(p+hf+31.7),noise(p+hf+77.1))*2.-1.; n=n*1.6;
        n+=(vec3(hash(gl_FragCoord.xy+hf),hash(gl_FragCoord.xy+hf+1.3),hash(gl_FragCoord.xy+hf+2.9))-.5)*.7;
        float Lc=dot(g,vec3(.3,.59,.11)); g+=n*uCn*.24*(.75+.5*sqrt(clamp(Lc,0.,1.))); g=max(g,0.); g=mix(vec3(dot(g,vec3(.3,.59,.11))),g,1.+uCn*.18); }
      // TV: mono static and faint line structure
      if(uTv>0.){ float st=hash(gl_FragCoord.xy*vec2(.5,1.)+uFr*3.1)-.5; g+=st*uTv*.22; g*=1.-uTv*.12*step(.5,fract(gl_FragCoord.y/max(2.,uRes.y/360.))); }
      // stipple: one-bit spray dots, the chance of a dot set by darkness (ink) on the paper colour
      if(uSt>0.){ float Ls=clamp(dot(g,vec3(.3,.59,.11)),0.,1.); float r=hash(gl_FragCoord.xy+uHold*3.3); float on=step(r,Ls*Ls*1.05+.01);
        vec3 lo=uTransparent>.5?vec3(0.):min(uBg,vec3(.08)), hi=max(max(uInk,uBg),vec3(.9)); g=mix(g, mix(lo,hi,on), uSt); }
      // round halftone dither
      if(uDith>0.){ float s=uDS*uRes.y/1080.; vec2 q=gl_FragCoord.xy/s; q=mat2(.707,-.707,.707,.707)*q; float d=length(fract(q)-.5)*1.41;
        vec3 lv=clamp(g,0.,1.); vec3 dots=step(vec3(d),sqrt(lv)*1.02); g=mix(g, mix(lv*.15+vec3(.02), lv*1.05+.04, dots), uDith); }
      // vignette
      vec2 dd=(vUv-.5)*vec2(uRes.x/uRes.y,1.); float vgn=1.-uVig*.5*pow(length(dd)*1.25,2.4); g*=vgn;
      // letters only: where the original picture is just background, put back a clean background (with a soft halo around the letters)
      if(uOnly>0.){ float m=0.; for(int i=0;i<9;i++){ float a=float(i)*.785; vec2 o2=i==8?vec2(0):vec2(cos(a),sin(a))*7.*uRes.y/1080./uRes;
          vec4 c0=texture(uOrig,vUv+o2); vec3 sc0=uTransparent>.5?c0.rgb:c0.rgb+uBg*(1.-c0.a); m=max(m,uTransparent>.5?c0.a:length(sc0-uBg)*5.); }
        m=smoothstep(0.,1.,clamp(m,0.,1.)); vec3 cb=uTransparent>.5?vec3(0):uBg*vgn; g=mix(g,mix(cb,g,m),uOnly); }
      if(uTransparent>.5){ float a=alphaAt(uv); o=vec4(clamp(g,0.,1.)*a,a); } else o=vec4(clamp(g,0.,1.),1.);
    }`, { uA: x, uOrig: src, uRoll: f.roll || 0, uOnly: f.textOnly ?? 1, uH: hal || E.empty, uBl: blm || E.empty, uCn: f.cnoise || 0, uCs: f.cnSize || 1.6, uSt: f.stipple || 0, uTv: f.tv || 0, uHal: hal ? f.halation : 0, uBlm: blm ? f.bloom : 0, uWarm: f.warmth, uFade: f.fade, uSoft: f.soft, uTape: f.tape,
      uRound: f.round, uRS: f.roundSize, uDith: f.dither, uDS: f.ditherSize, uVig: f.vignette, uFl: f.flicker, uGr: f.grain, uGS: f.grainSize, uFr: fr, uHold: hold % 251,
      uW: [w1 * 1.6 * f.weave * sc, (w2 + Math.sin(t * 1.3) * .5) * 1.2 * f.weave * sc] });
};
