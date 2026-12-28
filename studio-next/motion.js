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

function setKey(it, prop, t, v, ease) {   // adds or replaces the key at t
  it.k = it.k || {}; const K = it.k[prop] = it.k[prop] || [], i = K.findIndex(k => Math.abs(k[0] - t) < .02); v = +(+v).toFixed(4);
  if (i >= 0) { K[i][1] = v; if (ease) K[i][2] = ease; } else { K.push([+t.toFixed(3), v, ease || "smooth"]); K.sort((a, b) => a[0] - b[0]); }
}
function splitItem(it, at, len) {   // two items that together move exactly as one did. at = seconds into it
  const a = JSON.parse(JSON.stringify(it)), b = JSON.parse(JSON.stringify(it));
  for (const p in it.k || {}) { const v = +keyAt(it.k[p], at).toFixed(4);
    a.k[p] = [...it.k[p].filter(k => k[0] < at - .02), [+at.toFixed(3), v, "linear"]]; b.k[p] = [[0, v, "linear"], ...it.k[p].filter(k => k[0] > at + .02).map(k => [+(k[0] - at).toFixed(3), k[1], k[2]])]; }
  b.in = +((it.in || 0) + rampT(it, at, len)).toFixed(3);
  if (it.ramp) { const f = at / len, sp = +rampSpeed(it, at, len).toFixed(3); a.ramp = [...it.ramp.filter(r => r[0] < f - .01).map(r => [+(r[0] / f).toFixed(4), r[1]]), [1, sp]]; b.ramp = [[0, sp], ...it.ramp.filter(r => r[0] > f + .01).map(r => [+((r[0] - f) / (1 - f)).toFixed(4), r[1]])]; }
  delete a.tout; delete b.tin; return [a, b];
}
if (typeof module !== "undefined") module.exports = { bez, keyAt, val, rampT, rampSpeed, splitItem, setKey, EASES, RAMPS };
