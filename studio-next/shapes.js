// Shapes you place by hand: the 32 drawn Y2K shapes (y2k.png), each one a normal element. Drag, resize, turn, animate, copy, undo all come from elements.js.
// An element with src "@shape" is an empty square; its first effect, "shape", draws the shape (which one = its setting n).
const SHAPE_SETS = ["Stars", "Orbits", "Bursts", "Sigils", "Hearts", "Whoops", "Wings", "Thorns"], isShape = it => it && it.src === "@shape", shapeFx = it => (it.fx || []).find(f => f.id === "shape");
const BLANK = document.createElement("canvas"); BLANK.width = BLANK.height = 512;
{ const f0 = imgFrame; imgFrame = (n, ...a) => n === "@shape" ? { d: BLANK, w: 512, h: 512 } : f0(n, ...a); window.shapeName = it => { const n = shapeFx(it)?.v?.n || 0; return SHAPE_SETS[n >> 2].replace(/s$/, "").toLowerCase() + " " + (n % 4 + 1); }; }
let SHEET_IMG = null; const shapeSheet = () => SHEET_IMG ||= new Promise((ok, no) => { const m = new Image(); m.onload = () => { const c = document.createElement("canvas"); c.width = m.width; c.height = m.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(m, 0, 0); ok(c); }; m.onerror = () => { SHEET_IMG = null; no(); }; m.src = "y2k.png"; });
async function shapeIcon(cn, n) {   // the shape in white, from the distance picture
  const s = await shapeSheet(), z = s.width / 8, w = cn.width, t = document.createElement("canvas"); t.width = t.height = w * 2; const g = t.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(s, (n >> 2) * z, (n % 4) * z, z, z, 0, 0, w * 2, w * 2);
  const d = g.getImageData(0, 0, w * 2, w * 2), k = .16 * w; for (let i = 0; i < d.data.length; i += 4) { const a = Math.max(0, Math.min(1, (d.data[i] / 255 - .5) * k * 1.0 + .75)); d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = a * 255; } g.putImageData(d, 0, 0); const x = cn.getContext("2d"); x.imageSmoothingQuality = "high"; x.clearRect(0, 0, w, w); x.drawImage(t, 0, 0, w, w);
}
const shapeGrid = cur => SHAPE_SETS.slice(0, 1).map((s, i) => `<h3>${s}</h3><div class="shr">${[0, 1, 2, 3].map(j => `<button class="sht${cur === i * 4 + j ? " on" : ""}" data-sh="${i * 4 + j}" aria-label="${s} ${j + 1}"><canvas width="144" height="144"></canvas></button>`).join("")}</div>`).join("");
const wireGrid = (o, pick) => o.querySelectorAll("[data-sh]").forEach(b => { shapeIcon(b.firstChild, +b.dataset.sh).catch(() => {}); b.onclick = () => pick(+b.dataset.sh); });
function shapePicker(cur, pick) {   // same window as the effects list, so the phone makes room for it in the same way
  $("fxp")?.remove(); const o = document.createElement("div"); o.id = "fxp"; o.innerHTML = `<div><div class="row"><b style="flex:1;font-size:15px">${cur == null ? "Add a shape" : "Change the shape"}</b><button id="fxx">Close</button></div><div id="fxg" class="shg">${shapeGrid(cur)}</div></div>`; document.body.appendChild(o);
  const close = () => { o.remove(); REDRAW = 1; }; $("fxx").onclick = close; o.onpointerdown = e => { if (e.target === o) close(); }; wireGrid(o, n => { close(); pick(n); });
}
function addShape(n) {   // on screen as long as the picture under it; a new one lands beside the last, never on top of it
  const b = ED.bg.find(x => x.s <= T && T < x.e), e = b && OUT(b.e) - OUT(T) > .4 ? b.e : null, k = OVER().filter(x => isShape(x) && x.s <= T && T < x.e).length, P = [[.5, .3], [.78, .2], [.22, .2], [.8, .5], [.2, .5], [.5, .75], [.78, .8], [.22, .8]][k % 8];
  addElement("@shape", T, { x: P[0], y: P[1], w: .34, ...(e ? { e } : {}), fx: [{ id: "shape", v: { n } }] }); REDRAW = 1; setTimeout(() => { const r = document.querySelector("button.pt")?.parentNode; if (r) r.scrollLeft = 0; }, 80);
}
const pickShape = () => shapePicker(null, addShape);
const swapShape = it => shapePicker(shapeFx(it)?.v?.n || 0, n => change(() => { const f = shapeFx(it) || (it.fx = [{ id: "shape" }, ...(it.fx || [])])[0]; (f.v = f.v || {}).n = n; }, "Shape changed"));
{ const i0 = elInsp; elInsp = (box, it) => { i0(box, it); if (!isShape(it)) return; box.querySelector("h3").textContent = `Shape · ${elLen(it).toFixed(2)} s`; const note = box.querySelector(".note"); note.innerHTML = `<button id="shSwap" class="big" style="width:100%">Change the shape</button>`; $("shSwap").onclick = () => swapShape(it); $("eCred")?.closest(".row").remove(); box.querySelector('[data-fxp$="|n"]')?.closest(".row").remove(); }; }
$("addsh").onclick = pickShape;
