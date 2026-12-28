"use strict";
// Two people on one edit: Rowan in the studio, Claude in the file. merge3(base, mine, theirs) keeps both sides' changes since the last shared version.
// Only when both changed the very same thing does one win: Rowan's, and it says so.
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b), isObj = x => x && typeof x === "object" && !Array.isArray(x), copy = x => x === undefined ? x : JSON.parse(JSON.stringify(x));
function merge3(b, m, t, path, log) {
  if (same(m, t) || same(b, t)) return copy(m); if (same(b, m)) return copy(t);
  if (path === "keep" && Array.isArray(m) && Array.isArray(t)) return mergeKeep(b || [], m, t, log);
  if (isObj(m) && isObj(t)) { const o = {}; for (const k of new Set([...Object.keys(m), ...Object.keys(t), ...Object.keys(b || {})])) { const v = merge3(b?.[k], m[k], t[k], path ? path + "." + k : k, log); if (v !== undefined) o[k] = v; } return o; }
  if (Array.isArray(m) && Array.isArray(t) && [...m, ...t].every(isObj) && !/(^|\.)(k|ramp)(\.|$)/.test(path)) return mergeList(Array.isArray(b) ? b : [], m, t, path, log);
  log.push(path); return copy(m !== undefined ? m : t);
}
const nameOf = x => x.id && x.src ? x.id : x.src ?? x.text ?? x.w ?? x.id ?? x.mode ?? x.name ?? "";
function pairUp(B, S) {   // which item of S is which item of B: the same id, then the very same, then the most alike close by
  const to = new Array(B.length).fill(-1), used = new Set(), take = (i, j) => { to[i] = j; used.add(j); }, sb = B.map(x => JSON.stringify(x)), ss = S.map(x => JSON.stringify(x));
  if (B.some(x => x.id)) B.forEach((x, i) => { const j = x.id ? S.findIndex((y, q) => !used.has(q) && y.id === x.id) : -1; if (j >= 0) take(i, j); }); B.forEach((x, i) => { if (to[i] >= 0) return; let j = -1, d = 1e9; ss.forEach((y, q) => { if (!used.has(q) && y === sb[i] && Math.abs(q - i) < d) { d = Math.abs(q - i); j = q; } }); if (j >= 0) take(i, j); });
  const P = []; B.forEach((x, i) => { if (to[i] >= 0) return; S.forEach((y, j) => { if (used.has(j) || (x.id && y.id)) return; const dt = Math.abs((x.s ?? x.o ?? 0) - (y.s ?? y.o ?? 0)), de = Math.abs((x.e ?? 0) - (y.e ?? 0)), nm = nameOf(x) === nameOf(y); const c = (nm ? 0 : 3) + Math.min(dt, 4) + Math.min(de, 4) * .5; if (nm ? c < 5 : dt < .02 || (de < .02 && x.e != null)) P.push([c, i, j]); }); });
  P.sort((a, b) => a[0] - b[0]).forEach(([, i, j]) => { if (to[i] < 0 && !used.has(j)) take(i, j); }); return { to, extra: S.map((_, j) => j).filter(j => !used.has(j)) };
}
function mergeList(B, M, T, path, log) {
  const pm = pairUp(B, M), pt = pairUp(B, T), out = []; B.forEach((x, i) => { const m = M[pm.to[i]], t = T[pt.to[i]]; if (m && t) out.push([i, merge3(x, m, t, `${path} ${nameOf(x)}`.trim(), log)]); else if (m && !same(m, x)) out.push([i, copy(m)]); else if (t && !same(t, x)) out.push([i, copy(t)]); });   // removed by one, untouched by the other: gone. Removed by one, changed by the other: kept
  const at = (p, L, j) => { for (let q = j - 1; q >= 0; q--) { const i = p.to.indexOf(q); if (i >= 0) return i + .5; } return -.5; }; for (const j of pm.extra) out.push([at(pm, M, j), copy(M[j])]); for (const j of pt.extra) if (!pm.extra.some(q => same(M[q], T[j]))) out.push([at(pt, T, j) + .1, copy(T[j])]);
  let L = out.sort((a, b) => a[0] - b[0]).map(x => x[1]); const key = path.split(" ")[0]; if (L.length && L.every(x => typeof x.s === "number") && !["over"].includes(key)) L = L.map((x, i) => [x, i]).sort((a, b) => a[0].s - b[0].s || a[1] - b[1]).map(x => x[0]);
  if (key === "bg" || key === "him") { const holes = X => X.slice(1).filter((x, i) => x.s - X[i].e > .02).map((x, i) => x.s); const ok = new Set([...holes(M), ...holes(T)]), R = []; for (const x of L) { const p = R.at(-1); if (p) { if (p.e > x.s + .0005) { if (x.e <= p.e + .0005 && x.s > p.s + .02) { const rest = p.e; p.e = x.s; R.push(x); if (rest - x.e > .05) R.push({ ...copy(p), s: x.e, e: rest, ...(p.in != null ? { in: +(p.in + x.e - p.s).toFixed(3) } : {}) }); continue; } p.e = x.s; if (p.e - p.s < .02) R.pop(); } else if (x.s - p.e > .02 && !ok.has(x.s)) p.e = x.s; } R.push(x); } L = R; }   // one row, no overlaps, no new holes
  return L;
}
function mergeKeep(B, M, T, log) {   // the parts of the take that stay: every moment follows whoever changed it
  const up = K => K.every((k, i) => !i || k[0] >= K[i - 1][1] - .001); if (![B, M, T].every(up)) { log.push("the order of the sections"); return copy(M); }
  const pts = [...new Set([...B, ...M, ...T].flat())].sort((a, b) => a - b), has = (K, t) => K.some(([a, b]) => a <= t && t < b), out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], t = (a + b) / 2, x = has(B, t), m = has(M, t), y = has(T, t); if (!(m === x ? y : m)) continue; const cut = K => K.some(k => Math.abs(k[0] - a) < 1e-6); if (out.length && Math.abs(out.at(-1)[1] - a) < 1e-6 && !cut(M) && !cut(T)) out.at(-1)[1] = b; else out.push([a, b]); }
  const L = out.filter(([a, b]) => b - a > .02); return L.length ? L : copy(M);
}
const plain = p => { const [k, ...r] = p.split(" "), n = { bg: "picture", him: "you", captions: "caption", takeovers: "takeover", over: "element", music: "music", sfx: "sound", words: "word" }[k]; return n ? `${n} ${r.join(" ").split(".")[0].slice(0, 30)}`.trim() : p; };
if (typeof module !== "undefined") module.exports = { merge3 };

// ---------------------------------------------------------------- in the studio
let SHARED = null;   // the last version both sides had (text)
const carry = (base, theirs) => { for (const H of [UNDO, REDO]) for (let i = 0; i < H.length; i++) H[i] = JSON.stringify(merge3(base, JSON.parse(H[i]), theirs, "", [])); offerUndo(base, theirs); };   // the undo history gets Claude's change too: Ctrl+Z only ever undoes your own
function offerUndo(base, theirs) { $("undoC")?.remove(); const b = document.createElement("button"); b.id = "undoC"; b.textContent = "Undo Claude's change"; $("status").after(b); b.onclick = () => { b.remove(); change(() => { ED = merge3(theirs, ED, base, "", []); }, "Claude's change taken out, yours kept"); }; setTimeout(() => b.remove(), 90000); }
async function joinRemote(j) {   // j = the file as it is on GitHub now. Puts its changes together with the unsaved ones here
  const theirs = JSON.parse(b64dec(j.content)), base = SHARED ? JSON.parse(SHARED) : theirs, log = [], merged = merge3(base, ED, theirs, "", log); carry(base, theirs); const it = SEL && selItem(), was = it && JSON.stringify([it.id, it.src, it.text, it.s]);
  ED = merged; SHA = j.sha; SHARED = JSON.stringify(theirs); dirty = JSON.stringify(ED) !== SHARED; if (SEL) { const i = listOf(SEL.kind).findIndex(x => JSON.stringify([x.id, x.src, x.text, x.s]) === was); if (i >= 0) SEL.i = i; else SEL = null; }
  for (const x of ED.bg) if (!["camera", "black"].includes(x.src)) img(x.src); renderTL(); renderInsp(); checks(); draw(); renderCapPanel(true); loadRunner(); LS.set("studio-draft-" + PROJ, dirty ? JSON.stringify(ED) : ""); LS.set("studio-base-" + PROJ, SHARED);
  return log;
}
async function togetherNow() { const r = await gh(`contents/reels/${PROJ}/edit.json?ref=main`, { cache: "no-store" }); if (!r.ok) throw new Error("can't reach the shared version"); const j = await r.json(); if (j.sha === SHA) return null; const c = await (await gh(`commits?path=reels/${PROJ}/edit.json&per_page=1`)).json(), log = await joinRemote(j), what = (c[0]?.commit?.message || "").replace(/^Reel Studio: /, "").slice(0, 80); return `Claude's change is in, yours too: ${what}` + (log.length ? `. You both changed ${[...new Set(log.map(plain))].slice(0, 3).join(", ")}: kept yours` : ""); }
