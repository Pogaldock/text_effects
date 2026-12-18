// Batch 4: saved GIFs (Are.na library + 18 Dec inbox), type-driven ones first. Built from fxkit blocks so they carry over to video.
// "from" = the saved GIF's number in the library sheet.
"use strict";
const L4 = (E, t, anim) => E.letters(anim || (() => ({})), t);
const split = txt => { const parts = txt.split(/\n\s*\/\s*\n/); return parts.length > 1 ? parts : [txt]; };

// 0069 "IT'S SO OVER / WE ARE SO BACK", rebuilt from measurements of every frame. Each frame is one phrase at one weight
// (hairline -> light -> regular -> bold -> heavy -> melted), 120 frames at 80/90/80 ms; COV69 is the ink coverage measured on
// every GIF frame (A = white on black, B = black on white). How it is made here:
//  1. the type is drawn into the GIF's measured box and its outline moved in or out until the ink matches that frame's
//     coverage exactly (distance measured with vertical steps counted 4x, so weight grows/thins sideways like the GIF:
//     stems thin to slivers, curves to crescents, bars survive, line gaps stay open);
//  2. that print is then copied through a slightly defocused lens (disc bokeh) and re-cut at half: corners round off the way
//     the GIF's do; the melted frames get a much stronger defocus, so the letters balloon.
// Split your two phrases with a "/" line.
const COV69 = "A198A306B041B138B341A066A198A413B104B277A022A117A254A413B104B277A022A117A255B041B138B342A066A198A255A306B041B138B341A066A198A412B104B277A022A117A255A413B104B277A022A117A255B041B138B341A066A198A255A413B104B277A022A117A254B041B138B341A066A198A306B041B138B341A065A198A306B104B277A022A117A254A306A413B104B277A022A117A254B041B138B341A066A198A306B041B138B342A065A198A306B104B277A022A117A254A306B041B138B341A066A198A306B104B277A022A117A255A413B104B277A022A117A254A413B139B341A066A198A306";
FX.register({ id: "so-over", name: "So over / so back", from: "Saved GIF 0069", duration: 10,
  desc: "Two phrases (split with a / line) flicker one weight per frame, hairline to light to heavy to melted, white on black then black on white: the GIF's exact frame-by-frame weights.",
  look: { bg: "#000000", ink: "#ffffff", font: "Barlow Condensed", weight: 700, upper: true, text: "IT'S\nSO\nOVER\n/\nWE\nARE\nSO\nBACK", size: 0.3, aspect: "9:16" },
  params: { round: [0, 40, 16, 0.5, "corner rounding (lens defocus)"], melt: [0, 90, 16, 0.5, "defocus on the melted frames"], aniso: [1, 8, 1, 1, "weight grows sideways vs evenly"], rough: [0, 0.6, 0.07, 0.01, "photocopy edge roughness"], hairAt: [0, 0.2, 0.09, 0.005, "below this ink amount, frames are hairlines"], hairFocus: [1, 120, 22, 0.5, "defocus on the hairline (short exposure) frames"], hairX: [0.3, 3, 1, 0.05, "that defocus wider (>1) or taller (<1)"],
    weight: [-0.2, 0.2, 0, 0.005, "heavier / lighter"], capA: [0.05, 0.4, 0.231, 0.001, "phrase A letter height"], pitchA: [0.05, 0.5, 0.3135, 0.001, "phrase A line spacing"], wA: [0.2, 1, 0.689, 0.001, "phrase A width"], dyA: [-0.1, 0.1, 0, 0.001, "phrase A up/down"],
    capB: [0.05, 0.4, 0.208, 0.001, "phrase B letter height"], pitchB: [0.05, 0.5, 0.2333, 0.001, "phrase B line spacing"], wB: [0.2, 1, 0.570, 0.001, "phrase B width"], dyB: [-0.1, 0.1, 0, 0.001, "phrase B up/down"],
    track: [-0.15, 0.2, -0.06, 0.002, "letter spacing (negative = letters overlap and fuse, like the GIF)"], face: [0, 12, 8, 1, "typeface (0 = your font, 8 = closest to the GIF)"], invert: [0, 1, 1, 1, "phrase B black on white"] },
  prep(E, txt, L, k) { // CPU, once per phrase: each line drawn at the GIF's measured cap height / line pitch / width, exact distance field (vertical steps x k)
    const key = [E.layoutId, txt, JSON.stringify(L), E.w, E.h, (typeof S !== "undefined" && S.font), (typeof S !== "undefined" && S.weight), k].join("|"); this._c = this._c || {}; if (this._c[key]) return this._c[key];
    const q = Math.min(1, 560 / Math.max(E.w, E.h)), W = Math.round(E.w * q), H = Math.round(E.h * q), font = L.face || (typeof S !== "undefined" && S.font) || "Barlow Condensed", fs = 200;
    const x = document.createElement("canvas").getContext("2d"), lines = txt.split("\n"); try { x.fontStretch = L.st || "normal"; } catch (e) {} x.font = `${L.wt || 700} ${fs}px "${font}", sans-serif`; try { x.letterSpacing = (fs * L.track) + "px"; } catch (e) {}
    const ms = lines.map(l => x.measureText(l)), cap = Math.max(...ms.map(m => m.actualBoundingBoxAscent)), wide = Math.max(...ms.map(m => m.actualBoundingBoxLeft + m.actualBoundingBoxRight));
    const sy = L.cap * H / cap, sx = L.maxw * W / wide, n = lines.length, top = (H - ((n - 1) * L.pitch * H + L.cap * H)) / 2 + L.dy * H;
    const kx = k < 1 ? Math.round(1 / k) : 1, ky = k >= 1 ? Math.round(k) : 1; const c = document.createElement("canvas"); c.width = W * kx; c.height = H * ky; const ctx = c.getContext("2d"); ctx.scale(kx, ky); try { ctx.fontStretch = L.st || "normal"; } catch (e) {} ctx.font = x.font; try { ctx.letterSpacing = (fs * L.track) + "px"; } catch (e) {} ctx.fillStyle = "#fff";
    if (E.imageMode && E.imgSrc) { const im = E.imgSrc, f2 = Math.min(W * L.maxw / im.width, H * .8 / im.height); ctx.drawImage(im, (W - im.width * f2) / 2, (H - im.height * f2) / 2 + L.dy * H, im.width * f2, im.height * f2); }   // logo / image mode
    else lines.forEach((l, i) => { const m = ms[i]; ctx.save(); ctx.translate(W / 2, top + i * L.pitch * H + L.cap * H); ctx.scale(sx, sy); ctx.fillText(l, -(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 2 + m.actualBoundingBoxLeft, 0); ctx.restore(); });
    if (Object.keys(this._c).length > 8) this._c = {};
    const t = K.sdfTex(E, K.sdfOf(c), W * kx, H * ky, Math.min(W, H) * .12 * Math.max(kx, 1)); t.q = q; return this._c[key] = t;
  },
  render(E, P, t) {
    const n = COV69.length / 4, f = K.frameAt(t, Array.from({ length: n }, (_, i) => [80, 90, 80][i % 3]));
    const ph = split(S_text(E)), isB = COV69[f * 4] === "B"; let cov = Math.min(.95, Math.max(.002, +COV69.substr(f * 4 + 1, 3) / 1000 * (1 + P.weight * 3)));
    const txt = ph[(isB ? 1 : 0) % ph.length];
    // measured on the GIF's regular frames: A lines 111 px caps every 150.5 px, widest 186 of 270 wide; B 100 px caps every 112 px, widest 154
    const FACES = [null, ["Oswald", 700], ["Antonio", 700], ["Bebas Neue", 400], ["Barlow Condensed", 400], ["Anton", 400], ["Roboto Condensed", 700], ["Roboto Condensed", 600], ["Archivo Narrow", 700], ["Sofia Sans Extra Condensed", 700], ["Archivo", 700, "extra-condensed"], ["Archivo", 600, "condensed"], ["Roboto Condensed", 800]], fc = FACES[Math.round(P.face || 0)] || null;
    const L = isB ? { face: fc && fc[0], wt: fc && fc[1], st: fc && fc[2], cap: P.capB, pitch: P.pitchB, maxw: P.wB, track: P.track, dy: P.dyB } : { face: fc && fc[0], wt: fc && fc[1], st: fc && fc[2], cap: P.capA, pitch: P.pitchA, maxw: P.wA, track: P.track, dy: P.dyA };
    const pr = this.prep(E, txt, L, Math.max(1, Math.round(P.aniso)));
    // image mode: the GIF's ink amounts are for bold text; scale them to the image's own ink so a thin logo isn't swollen into a blob
    if (E.imageMode) { pr.base = pr.base ?? (() => { let n = 0; for (const v of pr.sorted) { if (v >= 0) break; n++; } return n / pr.sorted.length; })(); cov = Math.min(.95, Math.max(.001, pr.base * cov / .2)); }
    const off = pr.offsetFor(cov), th = (128 + off * 127 / pr.R) / 255;
    let m;
    if (cov < P.hairAt) {
      // hairline frames = a SHORT EXPOSURE of the defocused regular print: only where ink piles up under the bokeh (thick sides
      // of curves, joins) still crosses the threshold, so strokes break into pointed spikes and crescents like the GIF.
      // (defocus must be wider than half a stroke, or stems plateau at full ink and can't be cut finely)
      const regTh = (128 + pr.offsetFor(.15) * 127 / pr.R) / 255, k2 = [E.layoutId, (typeof S !== "undefined" && S.font), (typeof S !== "undefined" && S.weight), txt, E.w, E.h, P.hairFocus, Math.round(P.aniso), JSON.stringify(L)].join("|");
      this._h = this._h || {};
      if (!this._h[k2]) { const gl = E.gl, rt = E.rt(E.w, E.h);
        const reg = E.run(`uniform float uTh; void main(){ o=vec4(step(texture(uA,vUv).a,uTh)); }`, { uA: pr.tex, uTh: regTh });
        E.run(`uniform vec2 uR; void main(){ float acc=0.; for(int i=0;i<128;i++){ float fi=float(i)+.5; float rr=sqrt(fi/128.); float a=fi*2.39996; acc+=texture(uA,vUv+vec2(cos(a),sin(a))*rr*uR/uRes).a; } o=vec4(acc/128.); }`,
          { uA: reg, uR: [P.hairFocus * E.scale * P.hairX, P.hairFocus * E.scale] }, rt);
        const px = new Float32Array(E.w * E.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.readPixels(0, 0, E.w, E.h, gl.RGBA, gl.FLOAT, px);
        const v = new Float32Array(E.w * E.h); for (let i = 0; i < v.length; i++) v[i] = px[i * 4 + 3]; v.sort();
        const ks = Object.keys(this._h); if (ks.length >= 4) { const o = this._h[ks[0]]; gl.deleteTexture(o.rt.tex); gl.deleteFramebuffer(o.rt.fb); delete this._h[ks[0]]; }
        this._h[k2] = { rt, v }; }   // keeps BOTH phrases (a one-entry cache made A and B evict each other: multi-second stalls on hairline frames)
      const H2 = this._h[k2], thv = H2.v[Math.max(0, Math.min(H2.v.length - 1, Math.floor((1 - cov) * H2.v.length)))];
      m = E.run(`uniform float uTh; void main(){ float a=texture(uA,vUv).a; float w=fwidth(a)*.6+1e-5; o=vec4(smoothstep(uTh-w,uTh+w,a)); }`, { uA: H2.rt, uTh: thv });
    } else {
      // 1. the print at this frame's weight (hard edge)
      m = E.run(`uniform float uTh; void main(){ o=vec4(step(texture(uA,vUv).a,uTh)); }`, { uA: pr.tex, uTh: th });
      // 2. copied through a defocused lens (disc bokeh, 96 taps) and cut at half
      const r = (cov > .38 ? P.melt : P.round) * E.scale;
      if (r > .5) m = E.run(`uniform float uR,uRo; void main(){ float acc=0.; for(int i=0;i<96;i++){ float fi=float(i)+.5; float rr=sqrt(fi/96.); float a=fi*2.39996;
          acc+=texture(uA,vUv+vec2(cos(a),sin(a))*rr*uR/uRes).a; } acc/=96.; float n=(noise(gl_FragCoord.xy/(6.*uScale))-.5)*uRo; float w=fwidth(acc)*.7+1e-4; o=vec4(smoothstep(.5+n-w,.5+n+w,acc)); }`, { uA: m, uR: r, uRo: P.rough });   // photocopy edge roughness
    }
    const inv = P.invert > .5 && isB;
    return E.run(`uniform float uI; void main(){ float a=texture(uA,vUv).a; vec3 bg=uI>.5?uInk:uBg, fg=uI>.5?uBg:uInk; o=uTransparent>.5?vec4(fg*a,a):vec4(mix(bg,fg,a),1.); }`, { uA: m, uI: inv ? 1 : 0 });
  } });
// the raw text the user typed (lines joined) — layout keeps E.lines; "/" separator lines are filtered out of the main layout on purpose
function S_text(E) { return (E.lines || []).join("\n"); }

// 0116 TWIST (rebuilt with Rowan's read: a twisted PRISM): the word is printed on every face of a long square (or triangular)
// tube, and the tube is twisted along its length and turning. Flat faces, so each visible face shows the word squashed by how
// far it's turned, two faces are visible at once (two copies of the word) meeting at the tube's edge, which the twist turns
// into a slanted seam; each face is lit flat, faces turned away go grey and the render is 1-bit stippled.
FX.register({ id: "twist-rows", name: "Twisted prism", from: "Saved GIF 0116", duration: 0.9,
  desc: "Each row of your text printed on every face of a square (or triangular) tube that twists along its length and turns: two faces at once meeting at a slanted edge, turned-away faces in 1-bit stipple.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "TWIST\nTWIST\nTWIST", size: 0.2, aspect: "1:1" },
  params: { sides: [3, 6, 4, 1, "tube sides (3 = triangle, 4 = square)"], twist: [-2, 2, -0.55, 0.01, "twist along the word (turns)"], spin: [-2, 2, 0.25, 0.01, "turns per loop (snaps to a seamless amount for the number of sides)"],
    rowShift: [0, 1, 0, 0.01, "rows out of step (turns)"], phase: [0, 1, 0.14, 0.005, "start angle (turns)"], light: [-3.14, 3.14, 0.6, 0.01, "light direction"],
    contrast: [0.5, 5, 1.8, 0.01, "light strength (higher = whiter faces, stipple only on turned-away faces)"], span: [0.2, 1, 0.75, 0.005, "height the rows fill"],
    radius: [0.3, 1, 0.9, 0.01, "tube thickness vs row spacing"], blur: [0, 0.3, 0, 0.005, "motion blur"], dot: [0.5, 4, 0.8, 0.1, "stipple dot size"], flip: [0, 1, 0, 1, "print direction"] },
  render(E, P, t) {
    const D = .9, tt = A.time(t, D), n = Math.max(1, E.lines.length);
    // spin snaps to 1/sides turns: a prism looks the same every 1/sides turn, so only those amounts loop seamlessly
    return F.out(E, E.run(`uniform float uN,uK,uTw,uSp,uRs,uPh,uT,uLa,uCt,uY0,uY1,uRad,uBl,uDot,uFl;
      void main(){ float bh=(uBox.w-uBox.y)/uN, pitch=(uY1-uY0)/uN; float r=(vUv.y-uY0)/pitch; float row=floor(r);
        if(row<0.||row>=uN){ o=vec4(0); return; } float y=(fract(r)*2.-1.)/uRad;   // screen height across the tube, -1..1 = outer corners
        if(abs(y)>1.){ o=vec4(0); return; }
        float xn=(vUv.x-uBox.x)/max(.01,uBox.z-uBox.x); float step_=6.2831/uK; float acc=0.;
        for(int b=0;b<4;b++){ float tk=uT+(float(b)-1.5)*uBl*.3;
          float th=6.2831*(uTw*xn+uRs*row+uSp*tk+uPh);
          float ink=0.;
          for(int k=0;k<6;k++){ if(float(k)>=uK) break;
            float a0=th+step_*float(k), a1=a0+step_;                      // the face between two corners (angles round the axis)
            float y0=sin(a0), y1=sin(a1), z=cos(a0+step_*.5);             // corner heights on screen; face normal toward camera
            if(z<=0.) continue;
            float lo=min(y0,y1), hi=max(y0,y1); if(y<lo||y>hi) continue;
            float u=(y-y0)/(y1-y0); float v=uFl>.5?1.-u:u;              // where on the face (0..1 across the letters)
            float lit=clamp(uCt*(.5+.5*cos(a0+step_*.5-uLa)),0.,1.);
            float a=texture(uText,vec2(vUv.x,uBox.y+(row+v)*bh)).a; ink=smoothstep(.4,.6,a)*lit; }
          acc+=ink; }
        acc/=4.; float d=acc>.97?1.:step(hash(floor(gl_FragCoord.xy/(uDot*uScale))),acc); o=vec4(uInk*d,d); }`,
      { uN: n, uK: Math.round(P.sides), uTw: P.twist, uSp: A.snap(P.spin, 1 / Math.round(P.sides)), uRs: P.rowShift, uPh: P.phase, uT: tt / D, uLa: P.light, uCt: P.contrast, uY0: .5 - P.span / 2, uY1: .5 + P.span / 2,
        uRad: P.radius, uBl: P.blur, uDot: P.dot, uFl: P.flip }));
  } });

// 0120 WOAH (6th model, fitted to the SURFACE first, Rowan's suggestion): measured the moving row cuts in all 24 frames.
// Three windows split by FIXED seams at +-0.395 of the half-height; every window scrolls DOWN one row per loop (0.8 s).
// Centre window: linear, exactly one row tall. Outer windows: a row's edge sits at distance d = D*phase^q from the seam
// (D 1.1, q 1.2 fitted). Each window always holds two WHOLE words split at its cut (stretch wipe, not a scroll), so rows are born as thin slivers against the centre word and stretch as they move out, and the end
// rows are huge and cropped. The column widens linearly with distance from the centre (hourglass).
FX.register({ id: "hourglass-rows", name: "Hourglass rows", from: "Saved GIF 0120", duration: 0.8,
  desc: "Three windows of your word scrolling down: a steady centre word, and above and below it new copies born as thin slivers that stretch as they move out, inside an hourglass outline.",
  look: { bg: "#0b0b0b", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "WOAH", size: 0.3, aspect: "16:9" },
  params: { seam: [0.15, 0.6, 0.5, 0.005, "centre window half-height"], reach: [0.5, 3, 0.9, 0.01, "outer row length (over the edge = cropped)"],
    curve: [0.5, 3, 1, 0.01, "stretch curve (1 = even, higher = thinner at the seam)"], gap: [0, 0.3, 0.02, 0.005, "gap between rows"],
    width: [0.2, 1.5, 0.95, 0.01, "word width at the centre"], flare: [0, 3, 1.4, 0.01, "how much the curve widens the ends"],
    phC: [0, 1, 0, 0.01, "centre timing"], phB: [0, 1, 0, 0.01, "lower window timing"], phT: [0, 1, 0, 0.01, "upper window timing"], speed: [-2, 2, 1, 1, "rows per loop"], inset: [0, 10, 0, 0.5, "extra space kept above and below the letters (%)"], curvature: [0.05, 4, 1, 0.01, "how strongly the surface curves"] },
  render(E, P, t) {
    const D = 0.8, f = P.speed * A.time(t, D) / D;
    return F.out(E, E.run(KIT_GLSL + `uniform float uSm,uRc,uQ,uG,uW,uFl,uPc,uPb,uPt,uT,uCv; uniform vec2 uInk2;
      // each window [lo,hi] holds exactly two whole words split at a moving cut: new word stretched into [cut,hi], old into [lo,cut]
      float win(float y,float lo,float hi,float c){ return y>c ? (y-c)/(hi-c) : (y-lo)/(c-lo); }
      void main(){ float ys=(vUv.y-.5)*2.;
        // ROUNDED SURFACE (Rowan): the column is a curved wall bending toward/away from the camera. Screen height = tan(angle),
        // so the position ON the surface is the angle; width grows as 1/cos(angle): a smooth curved hourglass, no flat panes.
        float ph=atan(ys*uCv), y=ph/atan(uCv); float gy;
        if(abs(y)<=uSm) gy=win(y,-uSm,uSm, uSm-2.*uSm*fract(uT+uPc));
        else if(y<0.) gy=win(y,-uSm-uRc,-uSm, -uSm-uRc*pow(fract(uT+uPb),uQ));
        else gy=win(y,uSm,uSm+uRc, uSm+uRc*pow(1.-fract(uT+uPt),uQ));
        gy=(gy-uG*.5)/(1.-uG); if(gy<0.||gy>1.){ o=vec4(0); return; }
        float x=(vUv.x-.5)*aspect().x/(uW*mix(1.,1./cos(ph),uFl));
        float a=strip(uText,x,mix(uInk2.x,uInk2.y,gy)); o=vec4(uInk*a,a); }   // uInk2: the letters' measured bottom/top, so rows touch without clipping`, { uSm: P.seam, uRc: P.reach, uQ: P.curve, uG: P.gap, uW: P.width, uFl: P.flare,
        uPc: P.phC, uPb: P.phB, uPt: P.phT, uT: f, uCv: P.curvature, uInk2: (r => [r[0] - P.inset * .01, r[1] + P.inset * .01])(K.inkRows(E)) }));
  } });

// 0134 WATERFALL (built from Rowan's reading, then measured): copies of the word are spawned from the top word and fall down a
// surface that curves up toward the viewer. Each copy is a flat card lying on the surface: seen from above it starts face-on
// (full height) and tilts toward edge-on as the surface bends, so it gets thinner; light from the top of the screen shades the
// tilted cards darker. Measured: centre = top + 5.44*age^1.49 rows (an accelerating fall, fits within 0.4 px), height falls
// linearly with distance, brightness = 0.3 + cos(tilt), 3 copies leave the top block per loop (0.75 s).
FX.register({ id: "wave-stack", name: "Waterfall", from: "Saved GIF 0134", duration: 0.75,
  desc: "Copies of your word pour from the top word and fall down a surface curving toward you, tilting thinner and darker as they go.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "WATERFALL", size: 0.12, aspect: "1:1" },
  params: { perLoop: [1, 6, 3, 1, "copies released per loop"], top: [0, 0.4, 0.175, 0.005, "top word position"], card: [0.01, 0.1, 0.046, 0.001, "word height face-on"],
    fall: [1, 20, 5.44, 0.05, "fall speed"], accel: [1, 2.5, 1.49, 0.01, "acceleration (1 = steady, 2 = free fall)"],
    tiltStart: [0, 1, 0.4, 0.005, "where the surface starts to bend (from top)"], tiltLen: [0.1, 1.5, 0.5, 0.005, "distance to fully edge-on"],
    light: [0, 1, 0.3, 0.01, "light on edge-on cards (shading floor)"], width: [0.2, 1, 0.725, 0.005, "word width"], vanish: [0, 0.4, 0.12, 0.01, "how edge-on a card is when it disappears"] },
  render(E, P, t) {
    const D = 0.75, f = A.time(t, D) / D, N = 32, yc = new Float32Array(N), hh = new Float32Array(N), br = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const n = k === 0 ? 0 : k - 1 + f * P.perLoop;                       // age of this copy, in rows (copy 0 = the top word, never moves)
      const y = P.top + P.card / 2 + P.fall / 480 * Math.pow(n, P.accel);   // centre, from the top of the frame
      const c = Math.min(1, Math.max(0.02, 1 - (y - P.tiltStart) / P.tiltLen));   // cos(tilt): face-on until the bend, then edge-on
      yc[k] = 1 - y; hh[k] = (y > 1.05 || c < P.vanish) ? 0 : P.card * c; br[k] = Math.min(1, P.light + c);   // edge-on cards vanish
    }
    const ink = K.inkRows(E);
    return F.out(E, E.run(KIT_GLSL + `uniform float uYc[32],uHh[32],uBr[32],uWd; uniform vec2 uIk;
      void main(){ float x=(vUv.x-.5)/uWd, best=0.;
        for(int k=0;k<32;k++){ float h=uHh[k]; if(h<=0.) continue; float g=(vUv.y-(uYc[k]-h*.5))/h; if(g<0.||g>1.) continue;
          float a=strip(uText,x,mix(uIk.x,uIk.y,g))*uBr[k]; best=max(best,a); }   // cards are opaque white-ish; overlapping ones merge
        o=vec4(uInk*best,best>0.?1.:0.); }`, { uYc: yc, uHh: hh, uBr: br, uWd: P.width, uIk: ink }));
  } });

// 0153 STRIPED (rebuilt from Rowan's reading): a CLOTH of a fixed set of horizontal threads with each letter pushed up into it
// from behind. Never more or fewer lines: each existing thread is only displaced and thickened by the push height under it.
// Measured: 28 threads, pitch 10.24 px / 360, 1.5 px flat; at full push threads swell to ~6.5 px (x4, thickness carries the
// depth) and spread 12% away from the centre line (central perspective: the centre thread stays straight, threads above bend
// up, below bend down). Soft rounded bump (edges ramp over 1-2 threads). One letter per 25 frames, height = sin(pi*u).
FX.register({ id: "line-press", name: "Pressed lines", from: "Saved GIF 0153", duration: 5.37,
  desc: "A cloth of fine horizontal threads; each letter (or word, or the whole text: see split) pushes up into it from behind in turn, so the threads swell and spread over the letter, then relax flat.",
  look: { bg: "#f8f8f8", ink: "#1a1a1a", font: "Archivo Black", weight: 400, upper: true, text: "STRIPED", size: 0.5, aspect: "4:3" },
  params: { threads: [6, 48, 28, 1, "number of threads"], first: [0, 0.3, 0.101, 0.001, "first thread (from top)"], pitch: [0.01, 0.06, 0.02844, 0.0002, "thread spacing"],
    thin: [0.5, 4, 1.5, 0.05, "thread thickness flat (px at 360)"], swell: [0, 12, 5, 0.1, "extra thickness at full push (px)"],
    spread: [0, 0.4, 0.12, 0.005, "threads pushed away from the centre line"], centre: [0, 1, 0.483, 0.001, "centre line (straight-on)"],
    soft: [0, 40, 28, 0.5, "bump softness (px)"], size: [0.3, 1.2, 0.82, 0.01, "letter size"], lead: [0, 1, 0.42, 0.01, "timing offset (letter periods)"],
    zoomX: [0.5, 2, 1.15, 0.01, "letter width scale"], zoomY: [0.5, 2, 1.42, 0.01, "letter height scale"],
    edgeLo: [0, 0.5, 0, 0.01, "where the edge bevel starts"], edgeHi: [0.2, 1, 1, 0.01, "where the push reaches full height (lower = flatter top)"],
    yOff: [-0.2, 0.2, 0.01, 0.002, "letter up/down"], split: SPLIT_PARAM, fill: [0.2, 1, 0.74, 0.01, "height a word fills (words / lines mode)"] },
  render(E, P, t) {
    const durs = Array.from({ length: 175 }, (_, i) => i === 164 ? 150 : 30), ms = A.time(t, 5.37) * 1000;
    let fr = 0, acc = 0; while (fr < 174 && acc + durs[fr] <= ms) { acc += durs[fr]; fr++; } fr += (ms - acc) / durs[fr];   // GIF's own clock
    const chars = K.units(E, P.split), N = Math.max(1, chars.length), letters = Math.round(P.split) === 0 && !E.imageMode;   // an image is treated like a word: stretched to fill, tighter push
    const per = 175 / N, pos = fr / per + P.lead, k = Math.floor(pos), u = pos - k, h = Math.sin(Math.PI * u);
    const ch = chars[((k % N) + N) % N] || " ";
    const L = asLayer(E, E.styledText(ch, { font: (typeof S !== "undefined" && S.font) || "Archivo Black", weight: (typeof S !== "undefined" && S.weight) || 400, size: P.size, margin: letters ? .9 : .86 }));
    // words / lines / whole text: stretch the piece tall so it fills the threads like a single letter does (readable as a caption)
    let zy = P.zoomY, cy = P.yOff;
    if (!letters) { const sp = K.inkSpanTex(E, L, [ch, E.layoutId, P.size].join("|")); zy = P.fill / Math.max(.02, sp[1] - sp[0]); cy = P.yOff + (.5 - (sp[0] + sp[1]) / 2) * zy; }
    const sf = P.soft * E.h / 360 / (letters ? 1 : Math.max(1, [...ch.replace(/\s/g, "")].length * .6));   // thinner strokes in words need a tighter bump
    // the soft push shape only changes when the letter/word changes: blur it once and keep it (re-blurring every frame was most of the cost)
    const hk = [ch, E.layoutId, E.w, E.h, P.size, sf.toFixed(2), letters].join("|"); this._hf = this._hf || new Map();
    let H = this._hf.get(hk);
    if (!H) { const rt = E.rt(E.w, E.h); E.run(`void main(){ o=texture(uA,vUv); }`, { uA: E.blur(E.blur(L, sf, [1, 0]), sf, [0, 1]) }, rt);
      if (this._hf.size >= 12) { const [k0, v0] = this._hf.entries().next().value; E.gl.deleteTexture(v0.tex); E.gl.deleteFramebuffer(v0.fb); this._hf.delete(k0); }
      this._hf.set(hk, rt); H = rt; }   // the pushed shape: soft rounded bump
    return F.out(E, E.run(`uniform sampler2D uHf; uniform vec2 uZm; uniform float uE0,uE1,uYo; uniform float uN,uF0,uPi,uTh,uSw,uSp,uCl,uPh;
      void main(){ float best=0., px=1./uRes.y;
        // only threads that can reach this pixel: a thread moves at most from its flat place y0 to uCl+(y0-uCl)*(1+uSp), so
        // this pixel can only belong to threads whose flat place lies between those two inverses (+ margin for thickness)
        float ya=uCl+(vUv.y-uCl)/(1.+uSp*uPh), yb=vUv.y, j0=(1.-max(ya,yb)-uF0)/uPi-2., j1=(1.-min(ya,yb)-uF0)/uPi+2.;
        for(int jj=0;jj<64;jj++){ float fj=floor(j0)+float(jj); if(fj>j1) break; if(fj<0.||fj>=uN) continue; int j=int(fj);
          float y0=1.-(uF0+uPi*float(j));                                   // this thread's flat position (GL y, up)
          float h=smoothstep(uE0,uE1,texture(uHf,(vec2(vUv.x,y0)-.5-vec2(0.,uYo))/uZm+.5).a)*uPh;   // plateau with a rounded bevel, not a broad blur                          // push height under this thread
          float yc=uCl+(y0-uCl)*(1.+uSp*h);                                   // spread away from the centre line
          float hw=(uTh+uSw*h)*px*uRes.y/360.*.5;                           // half thickness
          float d=abs(vUv.y-yc); best=max(best,1.-smoothstep(hw-px*.6,hw+px*.6,d)); }
        o=vec4(mix(uBg,uInk,best),1.); }`, { uHf: H, uN: P.threads, uF0: P.first, uPi: P.pitch, uTh: P.thin, uSw: P.swell, uSp: P.spread, uCl: 1 - P.centre, uPh: h, uZm: letters ? [P.zoomX, P.zoomY] : [1, zy], uE0: P.edgeLo, uE1: P.edgeHi, uYo: cy }));
  } });

// 0164 SPACE (rebuilt from Rowan's reading): REEDED / FLUTED GLASS in front of a tall word. The glass is a stack of horizontal
// glass rods; each rod is a small cylindrical lens that shows the strip of letter behind it FLIPPED upside down (about the rod's
// own centre), so the word is rebuilt from upside-down slices. The glass slides up over the still word, so each rod rolls through
// the letter. Measured: 20 rods of 24 px (of 480), moving up ~1 px per frame = one rod per loop (1 s), rods show 2.9x their height of letter, flipped (read off the A's legs).
// Undoing the glass over all 25 frames rebuilt the hidden word: plain SPACE in a regular geometric sans (Futura-like -> Jost),
// 1.5-98.5% x 9-92% y. The tall condensed look comes only from the rods.
FX.register({ id: "stripe-wave", name: "Reeded glass", from: "Saved GIF 0164", duration: 1,
  desc: "Your word seen through sliding reeded glass: every horizontal glass rod flips its slice of the letters upside down, and the glass rolls slowly upward.",
  look: { bg: "#000000", ink: "#ffffff", font: "Jost", weight: 450, upper: true, text: "SPACE", size: 0.5, margin: 1, aspect: "1:1" },
  params: { rods: [4, 60, 20, 1, "glass rods"], mag: [-6, 6, 3.1, 0.01, "rod magnification (negative = not flipped)"], speed: [-3, 3, 1, 1, "rods slid per loop"],
    phase: [0, 1, 0.17, 0.01, "glass start position"], x0: [0, 0.2, 0.01, 0.001, "word left"], x1: [0.8, 1, 0.99, 0.001, "word right"],
    y0: [0, 0.2, 0.09, 0.001, "word top"], y1: [0.8, 1, 0.92, 0.001, "word bottom"] },
  render(E, P, t) {
    const f = A.time(t, 1), ink = K.inkRows(E);
    return F.out(E, E.run(KIT_GLSL + `uniform float uR,uM,uPh,uX0,uX1,uY0,uY1; uniform vec2 uIk;
      void main(){ float y=1.-vUv.y, bh=1./uR;                          // y from the top
        float p=(y+uPh)/bh; float c=(floor(p)+.5)*bh-uPh;                  // centre of the rod over this pixel (rods slide up)
        float src=c-(y-c)*uM;                                               // the rod flips (and scales) the slice behind it
        float ty=(src-uY0)/(uY1-uY0), tx=(vUv.x-uX0)/(uX1-uX0);
        float a=(ty<0.||ty>1.||tx<0.||tx>1.)?0.:strip(uText,tx-.5,mix(uIk.y,uIk.x,ty));
        o=vec4(uInk*a,a); }`, { uR: P.rods, uM: P.mag, uPh: (P.speed * f + P.phase) / P.rods, uX0: P.x0, uX1: P.x1, uY0: P.y0, uY1: P.y1, uIk: ink }));
  } });

// 0137 R (rebuilt from Rowan's reading): LIQUID MERGING. A fixed grid of ink droplets and the letter as one more body of ink;
// both have surface tension, so where the letter's edge comes near a droplet they bridge and flow into one (a smooth union of
// their distance fields), and pull apart again as the letter slides on. Measured: 20x20 dots, pitch 23.96 px of 480, radius
// 6.2 px, grid centred; the letter slides in a straight line (+165, +97 px) and back on a 4 s loop, using the slide curve
// measured frame by frame. The hidden R (median of the aligned frames) matched Geist 600, 6% wider, best of 10 grotesques.
FX.register({ id: "dot-grid-letter", name: "Liquid dots", from: "Saved GIF 0137", duration: 4,
  desc: "Your text slides over a grid of ink droplets; like liquid with surface tension, droplets near its edge bridge and merge into it, then let go.",
  look: { bg: "#ffffff", ink: "#000000", font: "Geist", weight: 600, upper: true, text: "R", size: 0.7, aspect: "1:1" },
  params: { dots: [4, 60, 20, 1, "droplets across"], radius: [0.5, 15, 6.2, 0.1, "droplet radius (px at 480)"], tension: [0, 30, 5, 0.25, "surface tension (merge reach, px)"],
    moveX: [-300, 300, 165, 1, "slide right (px)"], moveY: [-300, 300, 97, 1, "slide down (px)"], startX: [-300, 300, -95, 1, "start offset x"], startY: [-300, 300, -15, 1, "start offset y"],
    ease: [0, 1, 1, 0.01, "motion (1 = the GIF's measured slide, 0 = plain smooth)"], grow: [-15, 10, -7, 0.1, "letter bolder/thinner (px)"], scale: [0.3, 3, 1.5, 0.01, "letter size"], wide: [0.5, 2, 1.06, 0.01, "letter width"], blend: [0, 1, 0, 1, "merge style: 0 smooth, 1 beaded (metaball)"],
    swell: [0, 20, 0, 0.1, "how much a droplet swells when the letter reaches it (px)"], reach: [1, 40, 10, 0.5, "how far outside the letter droplets start to swell (px)"],
    poolTension: [0, 12, 3, 0.1, "surface tension between droplets"],
    bridge: [0, 30, 13, 0.5, "how far a droplet reaches out to the letter (px)"], bridgeW: [0, 1.5, 0.9, 0.01, "bridge thickness (x droplet radius)"], taper: [0, 1, 0, 0.01, "bridge thins as it stretches"] },
  render(E, P, t) {
    // the slide, measured frame by frame from the GIF (same curve on x and y: a straight line), on the GIF's own clock
    const PATH = [0,0,.006,.012,.024,.036,.061,.127,.158,.194,.285,.358,.467,.588,.709,.782,.879,.908,.964,.992,1,.995,.973,.914,.882,.789,.711,.589,.467,.365,.291,.203,.161,.129,.067,.038,.026,.014,.006,0,0];
    const D = 4, u = A.time(t, D) / D, q = u * (PATH.length - 1), k0 = Math.min(PATH.length - 2, Math.floor(q));
    const meas = PATH[k0] + (PATH[k0 + 1] - PATH[k0]) * (q - k0), tri = u < .5 ? u * 2 : 2 - u * 2;
    const e = P.ease * meas + (1 - P.ease) * (.5 - .5 * Math.cos(Math.PI * tri));
    const key = [E.layoutId, E.w, E.h].join("|");
    if (this._k !== key) {                                                                        // letter distance field, once per layout
      const S2 = 360, c = document.createElement("canvas"); c.width = c.height = S2; const x = c.getContext("2d");
      x.drawImage(E.textCanvas, 0, 0, S2, S2); const sd = K.sdfOf(c);
      if (this._sd) E.gl.deleteTexture(this._sd.tex); this._sd = K.sdfTex(E, sd, S2, S2, 64); this._k = key; }
    const off = [(P.startX + P.moveX * e) / 480, (P.startY + P.moveY * e) / 480];
    return F.out(E, E.run(`uniform sampler2D uSd; uniform vec2 uOff; uniform float uN,uRd,uK,uGr,uR,uSc,uWd,uBm,uSw,uRc,uKd,uBr,uBw,uTp;
      float sdAt(vec2 q){ vec2 gl=(q/480.-.5-vec2(uOff.x,-uOff.y))/(uSc*vec2(uWd,1.))+.5;
        return (gl.x<0.||gl.y<0.||gl.x>1.||gl.y>1.)?99.:(texture(uSd,gl).a*255.-128.)/127.*uR*480./360.*uSc-uGr; }
      float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/max(k,1e-4),0.,1.); return mix(b,a,h)-k*h*(1.-h); }
      void main(){ vec2 p=vUv*480.;                                                              // work in px of a 480 frame
        vec2 lu=(vUv-.5-vec2(uOff.x,-uOff.y))/(uSc*vec2(uWd,1.))+.5;                                          // letter moved (screen down = -y) and scaled
        float dl=(lu.x<0.||lu.y<0.||lu.x>1.||lu.y>1.)?uR*480./360.:(texture(uSd,lu).a*255.-128.)/127.*uR*480./360.;
        dl=dl*uSc-uGr;
        // droplets are pools of ink: a droplet near the letter keeps its size but is pulled into a liquid BRIDGE toward the nearest
        // point of the letter's edge (a capsule along the distance field's gradient), thicker the closer it is; droplet, bridge
        // and letter are then joined with surface tension. Swell is kept as an option.
        float pitch=480./uN; vec2 g0=floor(p/pitch); float dd=1e4;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
          vec2 g=(g0+vec2(i,j)+.5)*pitch;
          float sdg=sdAt(g), rr=uRd+uSw*clamp(1.-sdg/uRc,0.,1.);
          float di=length(p-g)-rr;
          if(sdg>0. && sdg<uBr){                                                               // capillary bridge to the edge
            vec2 n=normalize(vec2(sdAt(g+vec2(1.5,0.))-sdAt(g-vec2(1.5,0.)), sdAt(g+vec2(0.,1.5))-sdAt(g-vec2(0.,1.5)))+1e-5);
            vec2 a=g, c=g-n*(sdg+2.); vec2 pa=p-a, ba=c-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
            float w=uRd*uBw*mix(1.,1.-sdg/uBr,uTp);                                           // bridge half-width (taper optional)
            di=smin(di,length(pa-ba*h)-w,uKd); }
          dd=min(dd,di); }
        float d=uBm<.5?smin(dl,dd,uK):-uK*log(exp(-dl/max(uK,1e-3))+exp(-dd/max(uK,1e-3))); float aa=fwidth(d)*.7+.35; float a=1.-smoothstep(-aa,aa,d);
        o=vec4(mix(uBg,uInk,a),1.); }`, { uSd: this._sd.tex, uOff: off, uN: P.dots, uRd: P.radius, uK: P.tension, uGr: P.grow, uR: this._sd.R, uSc: E.imageMode ? 1 : P.scale, uWd: E.imageMode ? 1 : P.wide,    uBm: P.blend, uSw: P.swell, uRc: P.reach, uKd: P.poolTension, uBr: P.bridge, uBw: P.bridgeW, uTp: P.taper }));
  } });

// 0138 SOFT: one letter at a time made of soft translucent grey balls with bright rims, on a dark crumpled card; the balls
// wobble and re-pack as the next letter forms.
FX.register({ id: "soft-balls", name: "Soft balls", from: "Saved GIF 0138", duration: 3.84,
  desc: "One letter at a time built from soft grey balls with glowing rims on a dark card; the balls wobble and re-pack into the next letter.",
  look: { bg: "#050505", ink: "#e8e8e8", font: "Archivo Black", weight: 400, upper: true, text: "SOFT", size: 0.25, aspect: "1:1" },
  params: { ball: [0.02, 0.25, 0.12, 0.001, "ball size"], wobble: [0, 2, 0.9, 0.01, "wobble"], rim: [0, 2, 0.9, 0.01, "rim glow"], zoom: [1, 6, 3.4, 0.05, "letter size"], card: [0, 1, 1, 1, "card behind"] },
  render(E, P, t) {
    const n = Math.max(1, (E.glyphs || []).length), D = 3.84, tt = A.time(t, D), per = D / n, i = Math.floor(tt / per), s = (tt - i * per) / per;
    const m = Ease.inOutCubic(seg(s, .55, 1));
    const a = L4(E, tt, g => K.oneGlyph(g, i, P.zoom)), b = L4(E, tt, g => K.oneGlyph(g, i + 1, P.zoom));
    const mix = E.run(`uniform float uM; void main(){ float x=mix(texture(uA,vUv).a,texture(uB,vUv).a,uM); o=vec4(x); }`, { uA: a, uB: b, uM: m });
    const field = K.balls(E, E.run(`void main(){ o=vec4(smoothstep(.35,.65,texture(uA,vUv).a)); }`, { uA: E.blur(mix, 6 * E.scale) }), { cell: P.ball, r: .6, jitter: .45, t: tt * P.wobble * 2 });
    const balls = K.shadeBalls(E, field, { threshold: .25, rim: P.rim });
    if (P.card < .5) return F.out(E, balls);
    return E.run(`void main(){ vec4 c=texture(uA,vUv); vec2 d=abs(vUv-.5)*vec2(uRes.x/uRes.y,1.); float card=step(d.x,.24)*step(d.y,.3);
      float cr=fbm(vUv*vec2(9.,7.))*.06; vec3 bg=mix(uBg,vec3(.12+cr),card); o=vec4(bg*(1.-c.a)+c.rgb,1.); }`, { uA: balls });
  } });

// 0328 HELLO: a short bold word squeezes into a very tall, very thin condensed version (stretched up to fill the frame),
// holds, and snaps back.
FX.register({ id: "tall-squeeze", name: "Tall squeeze", from: "Saved GIF 0328", duration: 2.91,
  desc: "Your word squeezes into a super tall, thin condensed version that fills the frame, holds, then snaps back.",
  look: { bg: "#d8a6bd", ink: "#111111", font: "Archivo Black", weight: 400, upper: true, text: "HELLO", size: 0.17, aspect: "1:1" },
  params: { tall: [1, 8, 4.2, 0.05, "how tall"], thin: [0.1, 1, 0.55, 0.01, "how thin"], stagger: [0, 0.4, 0.08, 0.005, "letter delay"] },
  render(E, P, t) {
    const D = 2.91, tt = A.time(t, D);
    return F.out(E, L4(E, tt, g => { const d = A.delay(g, P.stagger, "center"); const k = Ease.outBack(seg(tt / D, .06 + d, .28 + d), 1.2) * (1 - Ease.inOutCubic(seg(tt / D, .82, .97)));
      const sx = 1 + (P.thin - 1) * k, sy = 1 + (P.tall - 1) * k; return { sx, sy }; }));
  } });

// 0410 PLAYFUL: the word's letters drop in one by one from above, bounce and tumble at different angles and pile up as rows;
// each round lands one row higher, then everything clears.
FX.register({ id: "drop-pile", name: "Drop and pile", from: "Saved GIF 0410", duration: 4.41,
  desc: "Letters fall in one by one, bounce, tumble and settle crooked; each round piles a new row on top of the last, then it all clears.",
  look: { bg: "#000000", ink: "#ffffff", font: "Space Grotesk", weight: 600, upper: true, text: "PLAYFUL", size: 0.14, aspect: "1:1" },
  params: { rounds: [1, 5, 3, 1, "rows that pile up"], tilt: [0, 60, 22, 0.5, "how crooked they land"], bounce: [0, 1, 0.55, 0.01, "bounce"], rowGap: [0.05, 0.4, 0.13, 0.005, "row spacing"] },
  render(E, P, t) {
    const D = 4.41, tt = A.time(t, D), R = P.rounds, per = D * .9 / R;
    let acc = null;
    for (let r = 0; r < R; r++) {
      const st = r * per; if (tt < st) break;
      const lay = L4(E, tt, g => { const d = st + rnd(g.k, r + 1) * per * .55, u = seg(tt - d, 0, per * .45); if (tt < d) return { op: 0 };
        const fall = 1 - Math.abs(Math.cos(u * Math.PI * (1 + 2 * P.bounce))) * Math.pow(1 - u, 2) ; const yEnd = .32 - r * P.rowGap;
        const rot = (rnd(g.k, r + 7) - .5) * 2 * P.tilt * Math.PI / 180, x = (rnd(g.k, r + 3) - .5) * .04;
        return { y: (1 - fall) * .7 - yEnd + (g.v - .5) * 0, x, rot: rot * (.4 + .6 * u) }; });
      acc = acc ? F.over(E, lay, acc) : lay;
    }
    return F.out(E, acc || E.tmp());
  } });

// 0391 QUESTION YOUR PERCEPTION: condensed black text on white; each line keeps sliding sideways and a mirrored copy of it slides
// the other way through it, so letters overlap with their own reflections and briefly read backwards.
FX.register({ id: "mirror-slide", name: "Mirror slide", from: "Saved GIF 0391", duration: 1.24,
  desc: "Each line slides sideways while a mirror-image copy slides through it the other way, letters colliding with their own reflections.",
  look: { bg: "#ffffff", ink: "#000000", font: "Anton", weight: 400, upper: true, text: "QUESTION\nYOUR\nPERCEPTION", size: 0.18, aspect: "1:1" },
  params: { slide: [0, 0.6, 0.06, 0.005, "how far lines slide"], window: [0.05, 1, 0.22, 0.01, "width of the mirrored block"], mirror: [0, 1, 1, 0.01, "mirror copy"], rowDelay: [0, 3, 1.3, 0.01, "row to row delay"] },
  render(E, P, t) {
    const D = 1.24, tt = A.time(t, D, 25), w = tt / D * 2 * Math.PI;
    const a = L4(E, tt, g => ({ x: Math.sin(w + g.line * P.rowDelay) * P.slide }));
    const b = L4(E, tt, g => ({ x: -Math.sin(w + g.line * P.rowDelay + 1) * P.slide + (.5 - g.u) * 2 * 0, op: P.mirror }));
    const bm = E.run(`uniform float uW,uT; void main(){ float row=floor((vUv.y-uBox.y)/max(.01,uBox.w-uBox.y)*3.); float cx=fract(uT+row*.37)*1.4-.2;
      float band=step(abs(vUv.x-cx),uW*.5); vec4 c=texture(uA,vec2(1.-vUv.x,vUv.y))*band; o=c; }`, { uA: b, uW: P.window, uT: tt / D });
    const cut = E.run(`uniform float uW,uT; void main(){ float row=floor((vUv.y-uBox.y)/max(.01,uBox.w-uBox.y)*3.); float cx=fract(uT+row*.37)*1.4-.2;
      o=texture(uA,vUv)*(1.-step(abs(vUv.x-cx),uW*.25)); }`, { uA: a, uW: P.window, uT: tt / D });
    return F.out(E, F.over(E, bm, cut));
  } });

// 0458 bars: a row of dots sits on a line, rises into an equaliser of white bars of random heights, then the bars re-cut
// themselves into your letters (letters made of vertical bars).
FX.register({ id: "bar-rise", name: "Bars rise into letters", from: "Saved GIF 0458", duration: 3.54,
  desc: "A dotted line rises into an equaliser of white bars, then the bars re-cut themselves into your letters, built from vertical stripes.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "FILM", size: 0.25, aspect: "1:1" },
  params: { bar: [4, 60, 26, 0.5, "bar width"], gap: [0, 0.8, 0.45, 0.01, "gap between bars"], height: [0.05, 0.6, 0.22, 0.005, "bar heights"] },
  render(E, P, t) {
    const D = 3.54, tt = A.time(t, D), grow = seg(tt / D, .12, .45), form = seg(tt / D, .5, .75), out = seg(tt / D, .9, 1);
    let L = K.bars(E, E.text, { w: P.bar, gap: P.gap, grow, form, base: uBoxBase(E), maxH: P.height });
    if (tt / D < .05) L = E.tmp();
    return F.out(E, out > 0 ? F.fade(E, L, 1 - out) : L);
  } });
function uBoxBase(E) { return E.box ? E.box[1] : .4; }

// 0071 VVS: orange rounded dashes in rows; it starts as one vertical dotted line, rows fling out sideways (slanted, staggered)
// into the word, hold, then slant and collapse back into the line.
FX.register({ id: "led-dashes", name: "LED dashes", from: "Saved GIF 0071", duration: 2.5,
  desc: "Your word made of rows of rounded orange dashes: it unfolds from a single vertical dotted line, rows flinging out at a slant, then folds back.",
  look: { bg: "#000000", ink: "#ff6a00", font: "Archivo Black", weight: 400, upper: true, text: "VVS", size: 0.55, margin: .95, aspect: "16:9" },
  params: { row: [4, 80, 34, 0.5, "row height"], dash: [4, 160, 64, 0.5, "dash length"], gap: [0, 0.8, 0.3, 0.01, "gap between dashes"], skew: [0, 3, 1.2, 0.01, "slant while moving"],
    stagger: [0, 2, 0.8, 0.01, "rows out of step"], fps: [0, 30, 10, 1, "frame rate (0 = smooth)"] },
  render(E, P, t) {
    const D = 2.5, tt = A.time(t, D, P.fps), p = Math.min(seg(tt / D, .1, .42), 1 - seg(tt / D, .62, .92));
    return F.out(E, K.pills(E, E.text, { row: P.row, seg: P.dash, gap: P.gap, p, stagger: P.stagger, skew: P.skew }));
  } });

// ---------- style swaps (one block, three GIFs): the same text hard-cut through a list of looks ----------
// style: {font, weight, italic, ink, glow, glowCol, arch, spikes, chrome, outline, size, upper}
function styleSwap(E, P, t, styles, D, textLines) {
  const tt = A.time(t, D), n = styles.length, i = Math.min(n - 1, Math.floor(tt / D * n)), s = styles[i];
  const lines = textLines ? textLines(i) : S_text(E);
  let L = asLayer(E, E.styledText(lines, { font: s.font, weight: s.weight || 400, italic: s.italic, size: s.size || (typeof S !== "undefined" && S.size) || .2, upper: s.upper ?? true, margin: .9, leading: s.leading || 1 }));
  if (s.arch) L = K.arch(E, L, s.arch * P.warp);
  if (s.spikes) { const near = E.blur(L, 10 * E.scale); L = E.run(`void main(){ float a=texture(uA,vUv).a*step(.06,texture(uB,vUv).a); o=vec4(a); }`, { uA: F.erode(E, F.displace(E, L, s.spikes * P.warp * .25, 9, Math.floor(tt * 8)), 3, s.spikes * P.warp, 26, Math.floor(tt * 8), .45), uB: near }); }
  if (s.thick) L = K.weight(E, L, s.thick);
  if (s.outline) L = F.outline(E, L, s.outline);
  const ink = s.ink ? hx(s.ink) : E.ink;
  if (s.chrome) L = F.inflate(E, L, 5, ink, [1, 1, 1], [-.3, .8], 1.4, 0); else L = F.colour(E, L, ink);
  if (s.glow) L = F.glow(E, L, 12, s.glow * P.glow, s.glowCol ? hx(s.glowCol) : ink);
  if (s.bg) return E.run(`uniform vec3 uB2; void main(){ vec4 c=texture(uA,vUv); o=uTransparent>.5?c:vec4(uB2*(1.-c.a)+c.rgb,1.); }`, { uA: L, uB2: hx(s.bg) });
  return F.out(E, L);
}
const hx = h => { h = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };

FX.register({ id: "metal-swap", name: "Band logo swap", from: "Saved GIF 0074", duration: 5,
  desc: "Your word hard-cuts through band-logo looks: glowing blue chrome, spiky lime black-metal, red arched poster, cyan spikes, and round again.",
  look: { bg: "#000000", ink: "#ffffff", font: "Anton", weight: 400, upper: true, text: "PERSONNE", size: 0.34, aspect: "16:9" },
  params: { glow: [0, 3, 1, 0.01, "glow"], warp: [0, 2, 1, 0.01, "spikes and arch"] },
  render(E, P, t) {
    return styleSwap(E, P, t, [
      { font: "Anton", ink: "#5aa8ff", chrome: 1, glow: 1.2, glowCol: "#3a6cff" }, { font: "UnifrakturMaguntia", ink: "#e08a3a", spikes: .9, thick: 4, glow: .4 },
      { font: "Grenze Gotisch", weight: 700, ink: "#d7f0a0", spikes: 1.6, thick: 5, glow: .5 }, { font: "Anton", ink: "#6a8cff", glow: .8, arch: .06 },
      { font: "Archivo Black", ink: "#ff4d4d", arch: .08 }, { font: "UnifrakturMaguntia", ink: "#ff3030", spikes: .6 },
      { font: "Grenze Gotisch", weight: 700, ink: "#6ad8ff", spikes: 1.6, thick: 5, glow: .6 }, { font: "Bebas Neue", ink: "#e080c0", arch: -.05, glow: .4 } ], 5);
  } });

FX.register({ id: "signoff-swap", name: "Sign-off swap", from: "Saved GIF 0271", duration: 5,
  desc: "Each line of your text in turn, every one in a different typeface, hard cuts like flipping through email sign-offs.",
  look: { bg: "#ffffff", ink: "#111111", font: "Inter", weight: 700, upper: false, text: "All the best,\nAll the best\nWarmly,\nWarmly,\nThanks\nBest regards\nBest regards,\nLooking forward,", size: 0.1, aspect: "16:9" },
  params: { glow: [0, 1, 0, 0.01, "glow"], warp: [0, 1, 0, 0.01, "warp"] },
  render(E, P, t) {
    const fonts = [["Inter", 800], ["Major Mono Display", 400], ["Instrument Serif", 400], ["DM Serif Display", 400], ["Grenze Gotisch", 400], ["Space Grotesk", 500], ["Instrument Serif", 400], ["Space Mono", 700],
      ["Syne", 700], ["Pinyon Script", 400], ["IBM Plex Mono", 400], ["Oswald", 400]];
    const lines = (E.lines || ["All the best,"]), n = lines.length;
    return styleSwap(E, P, t, lines.map((_, i) => ({ font: fonts[i % fonts.length][0], weight: fonts[i % fonts.length][1], upper: false, size: .2 })), 5, i => lines[i % n]);
  } });

FX.register({ id: "font-flicker", name: "Font flicker", from: "Saved GIF 0399", duration: 0.7,
  desc: "Your word flickers through a new typeface every frame: grotesk, serif, heavy caps, a broken hairline, a pixel face, and back.",
  look: { bg: "#000000", ink: "#ffffff", font: "Inter", weight: 700, upper: false, text: "Play", size: 0.22, aspect: "4:3" },
  params: { glow: [0, 1, 0, 0.01, "glow"], warp: [0, 1, 0.6, 0.01, "breakup on the broken face"] },
  render(E, P, t) {
    return styleSwap(E, P, t, [{ font: "Inter", weight: 700, upper: false }, { font: "Space Grotesk", weight: 500, upper: false }, { font: "Instrument Serif", upper: false },
      { font: "Anton", upper: true }, { font: "Major Mono Display", upper: false, spikes: .8 }, { font: "Jacquard 24", upper: true }, { font: "Inter", weight: 800, upper: false },
      { font: "Bebas Neue", upper: true, ink: "#555555" }], .7);
  } });
