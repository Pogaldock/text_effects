"use strict";
// MOTION: the maths behind keyframes and speed ramps. No drawing here. clip-fetch pipeline/compositor/elements.py has the
// same functions in Python (tests/motion_cases.json checks that both give the same numbers): change both together.
//
// Keyframes:  item.k = { x: [[time, value, ease], ...], ... }   time = seconds since the item starts, on the reel's clock.
//             ease = how the value ARRIVES at that key: a name from EASES, or [x1, y1, x2, y2] (a curve like CapCut's).
// Speed ramp: item.ramp = [[place, speed], ...]   place = 0..1 across the block, speed 1 = normal, .5 = half, 3 = three times.
const EASES = { linear: [0, 0, 1, 1], smooth: [.42, 0, .58, 1], in: [.5, 0, .9, .5], out: [.1, .6, .3, 1], snap: [.1, .9, .1, 1], overshoot: [.3, 1.6, .5, 1], windup: [.5, -.5, .7, 1], hold: "hold" };

function bez(c, x) {   // the curve's height at x (0..1)
  if (x <= 0) return 0; if (x >= 1) return 1;
  const [x1, y1, x2, y2] = c; let lo = 0, hi = 1, s = x;
  for (let i = 0; i < 30; i++) { s = (lo + hi) / 2; const v = 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s; if (v < x) lo = s; else hi = s; }
  return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
}
function keyAt(keys, t, d) {
  if (!keys || !keys.length) return d;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [t0, v0] = keys[i - 1], [t1, v1, e] = keys[i], c = Array.isArray(e) ? e : EASES[e || "smooth"] || EASES.smooth;
    return c === "hold" ? v0 : v0 + (v1 - v0) * bez(c, (t - t0) / (t1 - t0));
  }
  return keys.at(-1)[1];
}
// item.step = hand-made motion: the pose only changes that many times a second (12 = on 2s, 8 = on 3s)
const poseT = (it, t) => it.step ? Math.floor(t * it.step + 1e-6) / it.step : t;
const val = (it, prop, t, d) => keyAt(it.k && it.k[prop], poseT(it, t), it[prop] ?? d);

// seconds of the clip used after u seconds of a block that lasts len. Between two points the speed eases (3f² - 2f³), whose area is exact.
function rampT(it, u, len) {
  if (!it.ramp || !it.ramp.length) return u * (it.rate || 1);
  const R = it.ramp, L = Math.max(len, 1e-6); u = Math.max(0, Math.min(u, L)); const x = u / L; let a = 0;
  if (x <= R[0][0]) return x * R[0][1] * L; a = R[0][0] * R[0][1];
  for (let i = 1; i < R.length; i++) {
    const [x0, v0] = R[i - 1], [x1, v1] = R[i], w = x1 - x0; if (w <= 0) continue;
    const f = Math.min(1, (x - x0) / w); a += w * (v0 * f + (v1 - v0) * (f * f * f - f * f * f * f / 2));
    if (x < x1) return a * L;
  }
  return (a + (x - R.at(-1)[0]) * R.at(-1)[1]) * L;
}
const rampSpeed = (it, u, len) => { const h = Math.max(len, .01) * 1e-3; return (rampT(it, u + h, len) - rampT(it, u - h, len)) / (Math.min(u + h, len) - Math.max(u - h, 0) || 1); };
const RAMPS = { "Hero slow": [[0, 2.5], [.35, 2.5], [.5, .35], [.68, .35], [.85, 2.5], [1, 2.5]], "Slow in the middle": [[0, 1.6], [.5, .4], [1, 1.6]], "Fast in the middle": [[0, .6], [.5, 3.5], [1, .6]],
  "Speed up": [[0, .5], [1, 3]], "Slow down": [[0, 3], [1, .5]], "Jump": [[0, 1], [.4, 1], [.5, 5], [.6, 1], [1, 1]], "Pulse": [[0, 3], [.2, .5], [.4, 3], [.6, .5], [.8, 3], [1, .5]] };

// Ready-made animations that stretch with the element: it.ani = { in: [name, seconds], out: [name, seconds], loop: [name, times a second] }.
// Gives what to add to its place: x, y in frame sizes, s = size times, r = degrees, o = opacity times. Python twin: elements.py ani_at
const ANI_IN = { fade: "Fade", pop: "Pop", left: "From left", right: "From right", below: "From below", above: "From above", drop: "Drop", zoom: "From big", spin: "Spin", stamp: "Stamp", flicker: "Flicker" }, ANI_LOOP = { float: "Float", jitter: "Hand-made", shake: "Shake", sway: "Sway", pulse: "Pulse", spin: "Turn", blink: "Blink" };
const rnd1 = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
function aniEnd(n, p) {   // p: 0 = not there yet, 1 = in place
  const q = 1 - p, e = 1 - q * q * q, a = { x: 0, y: 0, s: 1, r: 0, o: 1 };
  if (n === "fade") a.o = p; else if (n === "pop") { a.s = Math.max(0, 1 - 2.7 * q * q * q + 1.7 * q * q); a.o = Math.min(1, p * 4); } else if (n === "left") a.x = -1.2 * (1 - e); else if (n === "right") a.x = 1.2 * (1 - e); else if (n === "below") a.y = 1.1 * (1 - e); else if (n === "above") a.y = -1.1 * (1 - e);
  else if (n === "drop") { let b; if (p < .55) b = (p / .55) ** 2; else if (p < .82) b = 1 - .16 * (1 - ((p - .685) / .135) ** 2); else b = 1 - .04 * (1 - ((p - .91) / .09) ** 2); a.y = -.9 * (1 - b); } else if (n === "zoom") { a.s = 1 + 1.8 * (1 - e); a.o = Math.min(1, p * 3); } else if (n === "spin") { a.r = -200 * (1 - e); a.s = Math.max(.02, e); }
  else if (n === "stamp") { const k = Math.min(1, p / .35); a.s = 1 + 1.4 * (1 - k * k); a.o = Math.min(1, k * 2); if (p > .35) { const d = (1 - p) / .65; a.r = 4 * d * Math.sin(p * 40); a.y = .006 * d * Math.sin(p * 55); } } else if (n === "flicker" && p < 1) a.o = rnd1(Math.floor(p * 9)) > .5 - p * .35 ? 1 : 0; return a; }
function aniAt(it, t, len) {
  const A = it.ani, r = { x: 0, y: 0, s: 1, r: 0, o: 1 }; if (!A) return r; if (it.step) t = Math.floor(t * it.step + 1e-6) / it.step;
  let di = A.in ? A.in[1] : 0, dq = A.out ? A.out[1] : 0; const k = di + dq > len ? len / (di + dq) : 1; di *= k; dq *= k;
  const add = a => { r.x += a.x; r.y += a.y; r.s *= a.s; r.r += a.r; r.o *= a.o; }; if (A.in && t < di) add(aniEnd(A.in[0], Math.max(0, t / di))); if (A.out && len - t < dq) add(aniEnd(A.out[0], Math.max(0, (len - t) / dq)));
  if (A.loop) { const [n, f] = A.loop, w = Math.sin(6.28319 * f * t); if (n === "float") r.y += .014 * w; else if (n === "sway") r.r += 9 * w; else if (n === "pulse") r.s *= 1 + .07 * w; else if (n === "spin") r.r += 360 * f * t; else if (n === "blink") r.o *= (f * t) % 1 < .5 ? 1 : 0; else if (n === "jitter" || n === "shake") { const j = Math.floor(t * f * 8 + 1e-6), m = n === "shake" ? .011 : .0035; r.x += (rnd1(j) - .5) * 2 * m; r.y += (rnd1(j + 500) - .5) * 2 * m; r.r += (rnd1(j + 900) - .5) * (n === "shake" ? 3 : 4); } }
  return r; }
// Camera moves for a picture that fills the frame: it.mv = { n: name, v: 0..1 how much, a, b: which part of the move (after a split), o: seconds already gone }.
// Gives where the picture goes: x, y in frame sizes, s = size times, r = degrees; always big enough to cover the frame. Python twin: elements.py mv_at
const MOVES = { push: "Push in", pull: "Pull out", left: "Pan left", right: "Pan right", up: "Tilt up", down: "Tilt down", drift: "Drift", punch: "Punch in", snap: "Snap back", turn: "Slow turn" };
function mvAt(it, t, len, hw = 16 / 9) {
  const m = it && it.mv; if (!m) return null; const v = m.v ?? .4, a = m.a ?? 0, f = a + ((m.b ?? 1) - a) * Math.max(0, Math.min(1, t / len)), u = t + (m.o || 0), q = { x: 0, y: 0, s: 1, r: 0 }, n = m.n;
  if (n === "push") q.s = 1 + .4 * v * f; else if (n === "pull") q.s = 1 + .4 * v * (1 - f); else if (n === "left" || n === "right") { q.s = 1 + .35 * v; q.x = (q.s - 1) / 2 * (n === "left" ? 2 * f - 1 : 1 - 2 * f); } else if (n === "up" || n === "down") { q.s = 1 + .35 * v; q.y = (q.s - 1) / 2 * (n === "up" ? 2 * f - 1 : 1 - 2 * f); }
  else if (n === "drift") { q.s = 1 + .2 * v; q.x = (q.s - 1) * .42 * Math.sin(u * 1.1); q.y = (q.s - 1) * .42 * Math.sin(u * .8 + 1); } else if (n === "punch") { const k = Math.min(1, u / .28); q.s = 1 + .5 * v * (1 - (1 - k) ** 3); } else if (n === "snap") q.s = 1 + .5 * v * Math.exp(-u * 7);
  else if (n === "turn") { const g = 7 * v, c = g * Math.PI / 180; q.r = g * (2 * f - 1); q.s = Math.cos(c) + hw * Math.sin(c); } return q; }
function setKey(it, prop, t, v, ease) {   // adds or replaces the key at t
  it.k = it.k || {}; const K = it.k[prop] = it.k[prop] || [], i = K.findIndex(k => Math.abs(k[0] - t) < .02); v = +(+v).toFixed(4);
  if (i >= 0) { K[i][1] = v; if (ease) K[i][2] = ease; } else { K.push([+t.toFixed(3), v, ease || "smooth"]); K.sort((a, b) => a[0] - b[0]); }
}
function splitMoves(a, b, at, len) {   // the first half keeps the way in, the second the way out; a camera move carries on across the cut
  if (a.ani) { a.ani = { ...a.ani }; b.ani = { ...b.ani }; delete a.ani.out; delete b.ani.in; for (const x of [a, b]) if (!Object.keys(x.ani).length) delete x.ani; }
  if (a.mv) { const m = a.mv, p = m.a ?? 0, q = m.b ?? 1, c = +(p + (q - p) * at / len).toFixed(4); a.mv = { ...m, a: p, b: c }; b.mv = { ...m, a: c, b: q, o: +((m.o || 0) + at).toFixed(3) }; } }
function splitItem(it, at, len) {   // two items that together move exactly as one did. at = seconds into it
  const a = JSON.parse(JSON.stringify(it)), b = JSON.parse(JSON.stringify(it));
  for (const p in it.k || {}) { const v = +keyAt(it.k[p], at).toFixed(4);
    a.k[p] = [...it.k[p].filter(k => k[0] < at - .02), [+at.toFixed(3), v, "linear"]]; b.k[p] = [[0, v, "linear"], ...it.k[p].filter(k => k[0] > at + .02).map(k => [+(k[0] - at).toFixed(3), k[1], k[2]])]; }
  b.in = +((it.in || 0) + rampT(it, at, len)).toFixed(3);
  if (it.ramp) { const f = at / len, sp = +rampSpeed(it, at, len).toFixed(3); a.ramp = [...it.ramp.filter(r => r[0] < f - .01).map(r => [+(r[0] / f).toFixed(4), r[1]]), [1, sp]]; b.ramp = [[0, sp], ...it.ramp.filter(r => r[0] > f + .01).map(r => [+((r[0] - f) / (1 - f)).toFixed(4), r[1]])]; }
  splitMoves(a, b, at, len); delete a.tout; delete b.tin; return [a, b];
}
if (typeof module !== "undefined") module.exports = { mvAt, splitMoves, aniAt, bez, keyAt, val, rampT, rampSpeed, splitItem, setKey, EASES, RAMPS };
