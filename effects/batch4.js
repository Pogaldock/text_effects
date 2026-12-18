// Batch 4: saved GIFs (Are.na library + 18 Dec inbox), type-driven ones first. Built from fxkit blocks so they carry over to video.
// "from" = the saved GIF's number in the library sheet.
"use strict";
const L4 = (E, t, anim) => E.letters(anim || (() => ({})), t);
const split = txt => { const parts = txt.split(/\n\s*\/\s*\n/); return parts.length > 1 ? parts : [txt]; };

// 0069 "IT'S SO OVER / WE ARE SO BACK", rebuilt from measurements of every frame, as the physical process it comes from:
// printed type shot out of focus through a lens (disc-shaped defocus, wider than tall, as if the type was squeezed to
// condensed after shooting), then copied on high-contrast lith film at a different exposure every frame. Short exposure =
// hairline with crescent curves and surviving bars, long exposure = heavy, extra defocus + long exposure = melted balloons.
// COV69 holds the measured ink coverage of each GIF frame (A = white on black, B = black on white); each frame's exposure is
// set so the ink matches it exactly. 120 frames at 80/90/80 ms. Split your two phrases with a "/" line.
const COV69 = "A198A306B041B138B341A066A198A413B104B277A022A117A254A413B104B277A022A117A255B041B138B342A066A198A255A306B041B138B341A066A198A412B104B277A022A117A255A413B104B277A022A117A255B041B138B341A066A198A255A413B104B277A022A117A254B041B138B341A066A198A306B041B138B341A065A198A306B104B277A022A117A254A306A413B104B277A022A117A254B041B138B341A066A198A306B041B138B342A065A198A306B104B277A022A117A254A306B041B138B341A066A198A306B104B277A022A117A255A413B104B277A022A117A254A413B139B341A066A198A306";
FX.register({ id: "so-over", name: "So over / so back", from: "Saved GIF 0069", duration: 10,
  desc: "Two phrases (split with a / line) shot out of focus and copied at a new exposure every frame: hairline, light, heavy, melted; white on black then black on white, the GIF's exact frame-by-frame weights.",
  look: { bg: "#000000", ink: "#ffffff", font: "Barlow Condensed", weight: 700, upper: true, text: "IT'S\nSO\nOVER\n/\nWE\nARE\nSO\nBACK", size: 0.3, aspect: "9:16" },
  params: { focus: [1, 60, 12, 0.5, "lens defocus"], melt: [0, 90, 30, 0.5, "extra defocus on the melted frames"], squeeze: [1, 4, 1.45, 0.05, "defocus wider than tall"],     weight: [-0.2, 0.2, 0, 0.005, "longer / shorter exposure"], boxW: [0.3, 1, 0.69, 0.01, "text block width"], boxH: [0.3, 1, 0.86, 0.01, "text block height"],
    invert: [0, 1, 1, 1, "phrase B black on white"] },
  base(E, txt, bw, bh, heavy) { // the sharp print, stretched into the GIF's measured box (a heavier print for the heavy frames)
    const key = [txt, bw, bh, E.w, E.h, (typeof S !== "undefined" && S.font), heavy].join("|"); this._b = this._b || {}; if (this._b[key]) return this._b[key];
    const W = E.w, H = E.h, font = heavy ? "Anton" : ((typeof S !== "undefined" && S.font) || "Barlow Condensed");
    const x = document.createElement("canvas").getContext("2d"), lines = txt.split("\n"), fs = 200; x.font = `${heavy ? 400 : 700} ${fs}px "${font}", sans-serif`; try { x.letterSpacing = (fs * (heavy ? .04 : .07)) + "px"; } catch (e) {}
    let mw = 1, asc = 0; lines.forEach(l => { const m = x.measureText(l); mw = Math.max(mw, m.actualBoundingBoxLeft + m.actualBoundingBoxRight); asc = Math.max(asc, m.actualBoundingBoxAscent); });
    const lh = asc * 1.12, blockH = lh * (lines.length - 1) + asc, sx = W * bw / mw, sy = H * bh / blockH;
    const c = document.createElement("canvas"); c.width = W; c.height = H; const ctx = c.getContext("2d");
    ctx.translate(W / 2, H * (1 - bh) / 2); ctx.scale(sx, sy); ctx.font = x.font; try { ctx.letterSpacing = (fs * (heavy ? .04 : .07)) + "px"; } catch (e) {} ctx.fillStyle = "#fff";
    lines.forEach((l, k) => { const m = ctx.measureText(l); ctx.fillText(l, -(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 2 + m.actualBoundingBoxLeft, asc + k * lh); });
    return this._b[key] = E.canvasTex(c);
  },
  shot(E, tex, key, r, sq) { // lens defocus (disc kernel, 128 taps on a Vogel spiral) -> kept with its sorted brightness values
    this._s = this._s || {}; const k = key + "|" + r.toFixed(2) + "|" + sq; if (this._s[k]) return this._s[k];
    const rt = E.rt(E.w, E.h), gl = E.gl;
    E.run(`uniform vec2 uR; void main(){ float acc=0.; for(int i=0;i<128;i++){ float fi=float(i)+.5; float rr=sqrt(fi/128.); float a=fi*2.39996;
        acc+=texture(uA,vUv+vec2(cos(a),sin(a))*rr*uR/uRes).a; } o=vec4(acc/128.); }`, { uA: tex, uR: [r * sq, r] }, rt);
    const px = new Float32Array(E.w * E.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.readPixels(0, 0, E.w, E.h, gl.RGBA, gl.FLOAT, px);
    const v = new Float32Array(E.w * E.h); for (let i = 0; i < v.length; i++) v[i] = px[i * 4 + 3]; v.sort();
    if (Object.keys(this._s).length > 30) { for (const q of Object.values(this._s)) { gl.deleteTexture(q.rt.tex); gl.deleteFramebuffer(q.rt.fb); } this._s = {}; }
    return this._s[k] = { rt, sorted: v };
  },
  render(E, P, t) {
    const n = COV69.length / 4, f = K.frameAt(t, Array.from({ length: n }, (_, i) => [80, 90, 80][i % 3]));
    const ph = split(S_text(E)), isB = COV69[f * 4] === "B", cov = Math.min(.95, Math.max(.002, +COV69.substr(f * 4 + 1, 3) / 1000 * (1 + P.weight * 3)));
    const txt = ph[(isB ? 1 : 0) % ph.length], box = isB ? [P.boxW * .826, Math.min(1, P.boxH * 1.07)] : [P.boxW, P.boxH];
    const heavy = cov > .23, tex = this.base(E, txt, box[0], box[1], heavy), r = (P.focus + (cov > .38 ? P.melt : 0)) * E.scale;
    const sh = this.shot(E, tex, [txt, box, E.w, E.h, heavy].join("|"), r, P.squeeze), v = sh.sorted;
    const th = v[Math.max(0, Math.min(v.length - 1, Math.floor((1 - cov) * v.length)))];    // exposure that leaves exactly cov ink
    const inv = P.invert > .5 && isB;
    return E.run(`uniform float uTh,uI; void main(){ float a=texture(uA,vUv).a; float w=fwidth(a)*.6+1e-5; float m=smoothstep(uTh-w,uTh+w,a);
      vec3 bg=uI>.5?uInk:uBg, fg=uI>.5?uBg:uInk; o=uTransparent>.5?vec4(fg*m,m):vec4(mix(bg,fg,m),1.); }`, { uA: sh.rt, uTh: th, uI: inv ? 1 : 0 });
  } });
// the raw text the user typed (lines joined) — layout keeps E.lines; "/" separator lines are filtered out of the main layout on purpose
function S_text(E) { return (E.lines || []).join("\n"); }

// 0116 TWIST (frame study): each row is the word printed on a ribbon that twists round its horizontal axis. Along x the
// ribbon's angle changes, so the word squashes, flips upside down past edge-on, and the faces turned away are shaded with a
// coarse stipple dither; the twist travels along the rows over the 30-frame loop.
FX.register({ id: "twist-rows", name: "Twisted ribbon", from: "Saved GIF 0116", duration: 0.9,
  desc: "Each row of your text is printed on a ribbon twisting round its long axis: letters squash, flip past edge-on and the turned-away faces go to stipple.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "TWIST\nTWIST\nTWIST", size: 0.2, aspect: "1:1" },
  params: { turns: [0, 3, 0.55, 0.01, "twist along the word (turns)"], rowShift: [0, 1, 0.33, 0.01, "twist offset row to row (turns)"], dither: [0, 1, 0.8, 0.01, "stipple shading"], dot: [1, 4, 1.4, 0.1, "stipple dot size"] },
  render(E, P, t) {
    const tt = t, n = Math.max(1, E.lines.length);
    return F.out(E, E.run(`uniform float uN,uTu,uRs,uT,uD,uDot; void main(){ float bh=(uBox.w-uBox.y)/uN; float r=(vUv.y-uBox.y)/bh; float row=floor(r); float ly=fract(r)*2.-1.;
      if(row<0.||row>=uN){ o=vec4(0); return; }
      float xn=(vUv.x-uBox.x)/max(.01,uBox.z-uBox.x);
      float th=6.2831*(uTu*xn+uRs*row-uT)+ly*.35;                      // angle along the ribbon (a little shear across it)
      float c=cos(th); float v=ly/max(abs(c),.04);                       // projected strip: height = |cos|
      float a=0.; if(abs(v)<=1.){ float vv=c<0.?-v:v; float yy=uBox.y+(row+ (vv*.5+.5))*bh; a=texture(uText,vec2(vUv.x,yy)).a; }
      float shade=smoothstep(.15,.95,abs(sin(th)))*uD; float dith=step(shade,hash(floor(gl_FragCoord.xy/(uDot*uScale))));
      float back=step(c,0.); a*=mix(dith,1.,step(shade,.05)); o=vec4(uInk*a,a); }`, { uN: n, uTu: P.turns, uRs: P.rowShift, uT: tt / .9, uD: P.dither, uDot: P.dot }));
  } });

// 0120 WOAH: the word repeated in rows filling the frame; rows flare wider the further they are from the middle (hourglass),
// and the stack pulses between 3 big rows (outer rows upside down) and 5 small rows.
FX.register({ id: "hourglass-rows", name: "Hourglass rows", from: "Saved GIF 0120", duration: 3.16,
  desc: "Your word stacked in rows that flare wider toward the top and bottom like an hourglass, pulsing between a few big rows (outer ones flipped) and more small rows.",
  look: { bg: "#0b0b0b", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "WOAH", size: 0.3, aspect: "16:9" },
  params: { flare: [0, 4, 1.6, 0.01, "how much the rows flare"], big: [0.1, 0.6, 0.36, 0.01, "row height (big)"], small: [0.05, 0.4, 0.2, 0.01, "row height (small)"],
    flip: [0, 1, 1, 1, "flip the outer rows when big"], width: [0.3, 2, 0.85, 0.01, "word width"] },
  render(E, P, t) {
    const D = 3.16, tt = A.time(t, D), k = .5 - .5 * Math.cos(tt / D * 4 * Math.PI), hard = k < .5 ? 0 : 1;
    const h = P.big + (P.small - P.big) * Ease.inOutExpo(k);
    return F.out(E, K.rows(E, E.text, { h, flare: P.flare, pow: 2, flip: hard ? 0 : P.flip, w: P.width }));
  } });

// 0134 stacked wave: the word repeated down from the top, each row flatter than the last (like a stack seen in perspective),
// with a sine wave running through the rows.
FX.register({ id: "wave-stack", name: "Wave stack", from: "Saved GIF 0134", duration: 0.78,
  desc: "Your word repeated down the frame, each row squashed flatter than the one above, with a wave rolling through the stack.",
  look: { bg: "#000000", ink: "#ffffff", font: "Archivo Black", weight: 400, upper: true, text: "WATERFALL", size: 0.13, aspect: "1:1" },
  params: { first: [0.03, 0.4, 0.13, 0.005, "top row height"], decay: [0.6, 0.98, 0.84, 0.005, "each row this much flatter"], wave: [0, 1, 0.22, 0.01, "wave strength"],
    waveFreq: [1, 40, 14, 0.5, "waves across"], width: [0.3, 2, 0.8, 0.01, "word width"] },
  render(E, P, t) {
    const D = .78, tt = A.time(t, D);
    return F.out(E, E.run(`void main(){ o=texture(uA,vec2(vUv.x,vUv.y-.12)); }`, { uA: K.rows(E, E.text, { top: true, h: P.first, decay: P.decay, wave: P.wave, waveFreq: P.waveFreq, t: tt / D, w: P.width }) }));
  } });

// 0153 STRIPED: horizontal pinstripes across a white page; each letter of your text (one line per letter) is pressed into the
// stripes: they bunch, thicken and bend where the letter is, soft at the edges. The lines relax flat between letters.
FX.register({ id: "line-press", name: "Pressed lines", from: "Saved GIF 0153", duration: 5.37,
  desc: "Fine horizontal lines across the page; each line of your text is pressed into them so they bunch, darken and bend into the letter, then relax flat before the next.",
  look: { bg: "#f4f4f4", ink: "#111111", font: "Archivo Black", weight: 400, upper: true, text: "S\nT\nR\nI\nP\nE\nD", size: 0.5, aspect: "4:3" },
  params: { pitch: [4, 60, 22, 0.5, "line spacing"], thick: [0.05, 0.8, 0.2, 0.01, "line thickness"], bend: [0, 3, 1.8, 0.01, "how much lines bend"], darken: [0, 5, 1.1, 0.01, "how much lines thicken in the letter"],
    soft: [0, 60, 28, 0.5, "soft edges"], hold: [0, 0.9, 0.5, 0.01, "time each letter holds"] },
  render(E, P, t) {
    const D = 5.37, tt = A.time(t, D), N = Math.max(1, E.wordCount), c = A.wordCycle(tt, D, N);
    const env = A.env(c.s, (1 - P.hold) / 2, (1 + P.hold) / 2, 1, Ease.inOutCubic);
    const Lw = E.styledText((E.lines || ["S"])[c.w] || " ", { font: (typeof S !== "undefined" && S.font) || "Archivo Black", weight: 400, size: .75, margin: .75 });
    const W = E.run(`uniform float uK; void main(){ float a=texture(uA,vUv).a*uK; o=vec4(a); }`, { uA: Lw, uK: env });
    return F.out(E, K.lines(E, W, { pitch: P.pitch, thick: P.thick, bend: P.bend, thicken: P.darken, soft: P.soft }));
  } });

// 0164 SPACE: tall condensed letters made only of horizontal white stripes; the stripes wave sideways in a running sine so the
// whole word shimmers like a flag of lines.
FX.register({ id: "stripe-wave", name: "Stripe wave", from: "Saved GIF 0164", duration: 1,
  desc: "Your letters drawn only in horizontal stripes that wave and roll like a flag of lines.",
  look: { bg: "#000000", ink: "#ffffff", font: "Bebas Neue", weight: 400, upper: true, text: "SPACE", size: 0.5, margin: 1, aspect: "1:1" },
  params: { pitch: [4, 80, 40, 0.5, "stripe spacing"], thick: [0.1, 0.9, 0.5, 0.01, "stripe thickness"], wave: [0, 2, 0.14, 0.01, "wave height"], waveFreq: [0.5, 12, 2, 0.1, "waves across"],
    edge: [0, 0.1, 0.006, 0.001, "letter edges wobble"], tall: [1, 8, 3.6, 0.05, "stretch letters tall"] },
  render(E, P, t) {
    const D = 1, tt = A.time(t, D);
    const L = E.run(`uniform float uE,uT,uTall; void main(){ float w=sin(vUv.y*40.+uT*6.283)*uE; vec2 q=vec2(vUv.x+w,(vUv.y-.5)/uTall+.5); o=texture(uText,q); }`, { uE: P.edge, uT: tt, uTall: P.tall });
    return F.out(E, K.lines(E, L, { pitch: P.pitch, thick: P.thick, bend: 0, thicken: 0, soft: 0, inside: 1, wave: P.wave, waveFreq: P.waveFreq, t: tt }));
  } });

// 0137 R: a page of small black dots in a grid; the letter is drawn by the same dots grown until they merge into a solid glyph,
// which sways and breathes slightly.
FX.register({ id: "dot-grid-letter", name: "Dot grid letter", from: "Saved GIF 0137", duration: 4,
  desc: "A page of small dots; your letters are the same dots grown so big they merge solid, softly swaying and breathing.",
  look: { bg: "#ffffff", ink: "#000000", font: "Archivo Black", weight: 400, upper: true, text: "R", size: 0.7, aspect: "1:1" },
  params: { cell: [6, 80, 34, 0.5, "dot spacing"], small: [0, 0.4, 0.2, 0.005, "background dot size"], sway: [0, 0.1, 0.03, 0.001, "sway"], breathe: [0, 0.3, 0.08, 0.005, "breathe"] },
  render(E, P, t) {
    const D = 4, tt = A.time(t, D), w = 2 * Math.PI * tt / D;
    const L = L4(E, tt, g => ({ x: Math.sin(w + g.k) * P.sway, y: Math.sin(w * 2 + g.k) * P.sway * .5, sx: 1 + Math.sin(w) * P.breathe, sy: 1 + Math.cos(w) * P.breathe }));
    return F.out(E, K.dots(E, L, { cell: P.cell, min: P.small, max: .9, soft: 1 }));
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
