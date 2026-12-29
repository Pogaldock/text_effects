// Stars you place by hand: 16 hand-drawn stars, each one a normal element. Drag, resize, turn, animate, copy, undo all come from elements.js.
// An element with src "@shape" is an empty square; its first effect, "shape", draws the star (which one = its setting n).
// stars.png: real people's stars from Quick, Draw! by Google (CC BY 4.0). 16 columns = the star, 6 rows = six people who drew nearly the same one; R = distance to the line, G and B = when the pen was there
const STAR_SETS = [["One line", [0, 1, 2, 3, 4, 5]], ["Outline", [6, 7, 8, 9, 10]], ["Four points", [11, 12, 13, 14]], ["Crossed lines", [15]]], isShape = it => it && it.src === "@shape", shapeFx = it => (it.fx || []).find(f => f.id === "shape");
const BLANK = document.createElement("canvas"); BLANK.width = BLANK.height = 512;
{ const f0 = imgFrame; imgFrame = (n, ...a) => n === "@shape" ? { d: BLANK, w: 512, h: 512 } : f0(n, ...a); window.shapeName = it => { const n = shapeFx(it)?.v?.n || 0; return "star " + (n + 1); }; }
let SHEET_IMG = null; const shapeSheet = () => SHEET_IMG ||= new Promise((ok, no) => { const m = new Image(); m.onload = () => { const c = document.createElement("canvas"); c.width = m.width; c.height = m.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(m, 0, 0); ok(c); }; m.onerror = () => { SHEET_IMG = null; no(); }; m.src = "stars.png"; });
const shapeSheetData = async () => { const c = await shapeSheet(), z = c.width / 16; return shapeSheetData.d ||= { z, w: c.width, d: c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data }; };
async function shapeIcon(cn, n) {   // the star, drawing itself on and swapping between the six versions, like it does on the picture
  const { z, w, d } = await shapeSheetData(), g = cn.getContext("2d"), q = cn.width, im = g.createImageData(q, q), t0 = performance.now() - n * 130, D = 700; let last = "";
  const tick_ = () => { if (!cn.isConnected && last) return; const u = (performance.now() - t0) % 3400, a = Math.min(1, u / D), row = u < D ? 0 : Math.floor(u / 125) % 6, key = row + "|" + a.toFixed(2);
    if (key !== last) { last = key; for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) { const i = ((row * z + ((y + .5) / q * z | 0)) * w + n * z + ((x + .5) / q * z | 0)) * 4, on = d[i + 1] / 255 <= a ? Math.max(0, Math.min(1, (d[i] / 255 - .82) * 14)) : 0, o = (y * q + x) * 4; im.data[o] = 255; im.data[o + 1] = 250; im.data[o + 2] = 232; im.data[o + 3] = on * 255; } g.putImageData(im, 0, 0); } setTimeout(tick_, 60); }; tick_();
}
const shapeGrid = cur => STAR_SETS.map(([s, L]) => `<h3>${s}</h3><div class="shr">${L.map(n => `<button class="sht${cur === n ? " on" : ""}" data-sh="${n}" aria-label="star ${n + 1}"><canvas width="112" height="112"></canvas></button>`).join("")}</div>`).join("");
const wireGrid = (o, pick) => o.querySelectorAll("[data-sh]").forEach(b => { shapeIcon(b.firstChild, +b.dataset.sh).catch(() => {}); b.onclick = () => pick(+b.dataset.sh); });
function shapePicker(cur, pick) {   // same window as the effects list, so the phone makes room for it in the same way
  $("fxp")?.remove(); const o = document.createElement("div"); o.id = "fxp"; o.innerHTML = `<div><div class="row"><b style="flex:1;font-size:15px">${cur == null ? "Add a star" : "Change the star"}</b><button id="fxx">Close</button></div><div id="fxg" class="shg">${shapeGrid(cur)}</div></div>`; document.body.appendChild(o);
  const close = () => { o.remove(); REDRAW = 1; }; $("fxx").onclick = close; o.onpointerdown = e => { if (e.target === o) close(); }; wireGrid(o, n => { close(); pick(n); });
}
function addShape(n) {   // on screen as long as the picture under it; a new one lands beside the last, never on top of it
  const b = ED.bg.find(x => x.s <= T && T < x.e), e = b && OUT(b.e) - OUT(T) > .4 ? b.e : null, k = OVER().filter(x => isShape(x) && x.s <= T && T < x.e).length, P = [[.5, .3], [.78, .2], [.22, .2], [.8, .5], [.2, .5], [.5, .75], [.78, .8], [.22, .8]][k % 8];
  addElement("@shape", T, { x: P[0], y: P[1], w: .34, ...(e ? { e } : {}), fx: [{ id: "shape", v: { n } }] }); REDRAW = 1; setTimeout(() => { const r = document.querySelector("button.pt")?.parentNode; if (r) r.scrollLeft = 0; }, 80);
}
const pickShape = () => shapePicker(null, addShape);
const swapShape = it => shapePicker(shapeFx(it)?.v?.n || 0, n => change(() => { const f = shapeFx(it) || (it.fx = [{ id: "shape" }, ...(it.fx || [])])[0]; (f.v = f.v || {}).n = n; }, "Star changed"));
{ const i0 = elInsp; elInsp = (box, it) => { i0(box, it); if (!isShape(it)) return; box.querySelector("h3").textContent = `Star · ${elLen(it).toFixed(2)} s`; const note = box.querySelector(".note"); note.innerHTML = `<button id="shSwap" class="big" style="width:100%">Change the star</button>`; $("shSwap").onclick = () => swapShape(it); $("eCred")?.closest(".row").remove(); box.querySelector('[data-fxp$="|n"]')?.closest(".row").remove(); }; }
$("addsh").onclick = pickShape;
