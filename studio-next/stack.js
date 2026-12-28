"use strict";
// THE BUILDING LINE: the opening sentence stays on screen and builds up word by word, small words small, the word that matters big
// (learned from jackkgriffith's reels, Dec 2026). Each word stays an ordinary caption with its own time, so it lands exactly when it's said.
//   caption.stk = id of the line it belongs to · z = 0 small, 1 normal, 2 big · nl = starts a new row · c2 = 1 from the word where the colour flips
//   caption.at  = [x, baseline y, size] at 1080 wide, worked out here, so the final render (reel.py draw_stacks) only has to put letters down
//   ED.look.stack = { font, size, y, y2, c1, c2, hold }
const STK_DEF = { font: "Archivo Black", size: 128, y: .15, y2: .56, c1: "#ffffff", c2: "#ffffff", hold: .5 }, STK_L = 70, STK_R = 1010, STK_TR = -.055;
const STK = () => (ED.look.stack = { ...STK_DEF, ...(ED.look.stack || {}) });
const STK_SMALL = new Set("a an the i you your my his her its our their he she it we they me him them us as of to in on at is are was were be been am and or but so if that this than then with for from by just only do does did have has had will would can could i'm it's you're i've i'd you'd there's that's what's into out up about like very really when while".split(" "));
const stkTxt = c => (c.text || "").trim();
const stkIds = () => [...new Set(ED.captions.filter(c => c.stk).map(c => c.stk))], stkOf = id => ED.captions.filter(c => c.stk === id).sort((a, b) => a.s - b.s);
const stkCx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
function stkWidth(txt, size, font) { let w = 0; stkCx.font = `200px "${font}"`; for (const ch of txt) w += stkCx.measureText(ch).width / 200 * size + STK_TR * size; return w - STK_TR * size; }   // letter by letter, no kerning: same sums as reel.py
let STKKEY = "";
function stackLayout() {   // words -> places. Rows are filled left to right, then each row is scaled to the full width, so the block has two straight sides
  const k = STK(), ids = stkIds(), ready = !document.fonts || document.fonts.check(`100px "${k.font}"`), key = JSON.stringify([k, ids.map(id => stkOf(id).map(c => [c.text, c.z, c.nl, c.c2, c.s, c.e])), ready]); if (key === STKKEY) return; STKKEY = key;
  if (!ready) document.fonts.load(`100px "${k.font}"`).then(() => { REDRAW = 1; });
  const SZ = [.46, .74, 1.12], full = STK_R - STK_L;
  for (const id of ids) { const W0 = stkOf(id), parts = [W0.filter(c => !c.c2), W0.filter(c => c.c2)]; const last = W0[W0.length - 1], nx = ED.captions.find(c => !c.stk && c.s >= last.e - .01); const end = Math.min(last.e + k.hold, nx ? Math.max(last.e, nx.s) : 1e9);
    parts.forEach((P, pi) => { if (!P.length) return; const rows = [[]]; let w = 0;
      for (const c of P) { const sz = SZ[c.z ?? 1] * k.size, ww = stkWidth(stkTxt(c), sz, k.font), gap = .17 * k.size; if (rows[rows.length - 1].length && (c.nl || w + gap + ww > full * 1.06)) { rows.push([]); w = 0; } rows[rows.length - 1].push(c); w += (w ? gap : 0) + ww; }
      let y = (pi ? k.y2 : k.y) * 1920;
      rows.forEach((R, ri) => { const g = .17 * k.size, tot = R.reduce((s, c) => s + stkWidth(stkTxt(c), SZ[c.z ?? 1] * k.size, k.font), 0) + g * (R.length - 1), f = Math.max(.55, Math.min(R.length > 1 ? 1.45 : 1.7, full / tot)), big = Math.max(...R.map(c => SZ[c.z ?? 1])) * k.size * f; y += big * .80; let x = STK_L;
        for (const c of R) { const sz = SZ[c.z ?? 1] * k.size * f, lift = (c.z ?? 1) === 0 && R.some(q => (q.z ?? 1) > 0) ? big * .54 - sz * .54 : 0; c.at = [+x.toFixed(1), +(y - lift).toFixed(1), +sz.toFixed(1)]; c.till = +end.toFixed(3); x += stkWidth(stkTxt(c), sz, k.font) + g * f; } y += big * .13; }); }); }
}
function drawStacks(ctx, W, t) { if (!ED.captions.some(c => c.stk)) return; stackLayout(); const k = STK(), S = W / 1080;
  for (const c of ED.captions) { if (!c.stk || !c.at || t < c.s || t >= c.till) continue; const [x, y, sz] = c.at; ctx.save(); ctx.font = `${sz * S}px "${k.font}"`; ctx.fontKerning = "none"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = c.c2 ? k.c2 : k.c1;
    let q = x; stkCx.font = `200px "${k.font}"`; for (const ch of stkTxt(c)) { ctx.fillText(ch, q * S, y * S); q += stkCx.measureText(ch).width / 200 * sz + STK_TR * sz; } ctx.restore(); }
}
function stackMake(it) {   // from this word: two sentences (or 16 words), sizes guessed from the words, colour flips at the second sentence
  const C = ED.captions, i0 = C.indexOf(it), id = Date.now().toString(36), take = []; let ends = 0;
  for (let i = i0; i < C.length && take.length < 18; i++) { const c = C[i]; if (c.stk) break; if (take.length && c.s - take[take.length - 1].e > 1.6) break; take.push(c); if (/[.!?…]["”']?$/.test(stkTxt(c)) && ++ends >= 2) break; }
  let part = 0; const half = take.findIndex(c => /[.!?…]["”']?$/.test(stkTxt(c))); take.forEach((c, i) => { const w = stkTxt(c).toLowerCase().replace(/[^a-z'à-ÿ0-9]/g, ""); c.stk = id; c.z = STK_SMALL.has(w) ? 0 : 1; if (half >= 0 && half < take.length - 1 ? i > half : i >= Math.ceil(take.length / 2)) c.c2 = 1; });
  for (const P of [take.filter(c => !c.c2), take.filter(c => c.c2)]) { const l = [...P].reverse().find(c => c.z); if (l) l.z = 2; else if (P.length) P[P.length - 1].z = 2; }
}
const stackClear = id => stkOf(id).forEach(c => { for (const k of ["stk", "z", "nl", "c2", "at", "till"]) delete c[k]; });
function stackUI(it) {
  if (!it.stk) return `<h3 style="margin-top:14px">Opening line</h3><div class="row"><button id="stkOn" style="flex:1">Build the sentence up on screen from this word</button></div><div class="note">Words stay and stack up as you say them: small words small, the one that matters big.</div>`;
  const k = STK(), W0 = stkOf(it.stk), F = [...new Set([k.font, ...CAP_FONTS])];
  return `<h3 style="margin-top:14px">Opening line</h3><div class="seg" id="stkW">${W0.map(c => `<button data-stk="${ED.captions.indexOf(c)}" class="${c === it ? "on" : ""}" style="font-size:${[10, 13, 17][c.z ?? 1]}px">${stkTxt(c).replace(/</g, "&lt;")}</button>`).join("")}</div>
    <div class="row"><label>"${stkTxt(it).replace(/</g, "&lt;")}"</label><div class="seg">${["small", "normal", "big"].map((l, i) => `<button data-stz="${i}" class="${(it.z ?? 1) === i ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="row"><button id="stkNl" class="${it.nl ? "on" : ""}">new row here</button><button id="stkC2" class="${it.c2 && !(W0[W0.indexOf(it) - 1]?.c2) ? "on" : ""}">second half starts here</button></div>
    <div class="row"><button id="stkLess">one word less</button><button id="stkMore">one word more</button><button id="stkOff">back to normal</button></div>
    <div class="row"><label>font</label><select id="stkF">${F.map(f => `<option ${f === k.font ? "selected" : ""} style="font-family:'${f}'">${f}</option>`).join("")}</select></div>
    <div class="row"><label>colours</label><input type="color" id="stkA" value="${k.c1}" style="flex:none;width:44px;height:26px;background:none;border:0"><input type="color" id="stkB" value="${k.c2}" style="flex:none;width:44px;height:26px;background:none;border:0"></div>` +
    slider("words per row (size)", k.size, 60, 260, 2, v => STK().size = v) + slider("first half: height", k.y, .05, .85, .005, v => STK().y = +v.toFixed(3)) + slider("second half: height", k.y2, .05, .9, .005, v => STK().y2 = +v.toFixed(3)) + slider("stays after the last word (s)", k.hold, 0, 3, .05, v => STK().hold = +v.toFixed(2));
}
function wireStack(it) {
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on("stkOn", () => { change(() => stackMake(it), "Opening line builds up"); const L = stkOf(it.stk); if (L.length) seek(L[L.length - 1].s + .05); });
  document.querySelectorAll("[data-stk]").forEach(b => b.onclick = () => { SEL = { kind: "cap", i: +b.dataset.stk }; renderInsp(); markSelBlock(); });
  document.querySelectorAll("[data-stz]").forEach(b => b.onclick = () => change(() => { it.z = +b.dataset.stz; }, "Word size"));
  on("stkNl", () => change(() => { if (it.nl) delete it.nl; else it.nl = true; }, "Row changed"));
  on("stkC2", () => change(() => { const W0 = stkOf(it.stk), i = W0.indexOf(it), was = it.c2 && !W0[i - 1]?.c2; W0.forEach((c, j) => { if (!was && j >= i) c.c2 = 1; else delete c.c2; }); }, "Second half"));
  on("stkOff", () => change(() => stackClear(it.stk), "Normal captions again"));
  on("stkLess", () => change(() => { const W0 = stkOf(it.stk), l = W0[W0.length - 1]; if (W0.length < 2) return; for (const k of ["stk", "z", "nl", "c2", "at", "till"]) delete l[k]; if (l === it) SEL = { kind: "cap", i: ED.captions.indexOf(W0[W0.length - 2]) }; }, "One word less"));
  on("stkMore", () => change(() => { const W0 = stkOf(it.stk), l = W0[W0.length - 1], n = ED.captions[ED.captions.indexOf(l) + 1]; if (n && !n.stk) { n.stk = it.stk; n.z = STK_SMALL.has(stkTxt(n).toLowerCase()) ? 0 : 1; if (l.c2) n.c2 = 1; } }, "One word more"));
  if ($("stkF")) $("stkF").onchange = e => change(() => STK().font = e.target.value, "Opening line font");
  for (const [id, k] of [["stkA", "c1"], ["stkB", "c2"]]) if ($(id)) { $(id).oninput = e => { STK()[k] = e.target.value; draw(); }; $(id).onchange = e => change(() => STK()[k] = e.target.value, "Colour"); }
}
