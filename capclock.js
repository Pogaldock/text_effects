"use strict";
// CAPTION TIMING: the word holds, the effect is the change between two words. Used by the text effects site (designer) and Reel Studio (preview + render).
// cap = { D, h0, h1, sw, len, at }   times in seconds of the effect, which is seen as a loop of length D:
//   h0..h1 = the word is clean and readable (this is stretched over the hold) · h1..sw = the old word leaves · sw+skip-D..h0 = the new word arrives (skip = an empty or endless middle that is left out)
//   len = how long a change takes on screen · at = "swap" (words swap exactly when the new one is said) | "ready" (new word finished by then) | "start" (change starts then)
//   plain = the hold shows the word without the effect (for effects that never show it clean)
const CAP_HOLD = .45;   // a word is always readable for at least this part of its time: on short words the change gets shorter
function capSpans(words, c) {   // words = [[text, start, end]...] in order, in seconds of the reel
  const out = Math.max(0, c.sw - c.h1), inn = Math.max(0, c.h0 - (c.sw + (c.skip || 0) - c.D)), all = out + inn || 1, dO = c.len * out / all, dI = c.len * inn / all, S = words.map(w => ({ text: w[0], s: w[1], e: w[2] }));
  for (let i = 0; i < S.length - 1; i++) if (S[i + 1].s - S[i].e < .08) S[i].e = S[i + 1].s;   // words that follow each other share one moment
  const len = S.map(x => x.e - x.s), move = c.at === "ready" ? -dI : c.at === "start" ? dO : 0;
  if (move) { const by = i => Math.max(-.4 * (i > 0 && S[i - 1]._j ? len[i - 1] : 9), Math.min(.4 * len[i], move)); S.forEach((x, i) => { x._j = i < S.length - 1 && x.e === S[i + 1].s; }); const D = S.map((x, i) => by(i)); S.forEach((x, i) => { x.s += D[i]; if (x._j) x.e += D[i + 1]; if (i && x.s < S[i - 1].e) x.s = S[i - 1].e; }); }
  for (const x of S) { const L = Math.max(1e-3, x.e - x.s), f = Math.min(1, (1 - CAP_HOLD) * L / Math.max(1e-6, dO + dI)); x.di = dI * f; x.do = dO * f; }
  return S;
}
function capAtTime(S, c, o) {   // what to show at reel time o: { i: which word, t: which moment of the effect } or null
  const i = S.findIndex(x => x.s <= o && o < x.e); if (i < 0) return null; const x = S[i], u = o - x.s, L = x.e - x.s, mix = (a, b, k) => a + (b - a) * k;
  const t = u < x.di ? mix(c.sw + (c.skip || 0) - c.D, c.h0, u / x.di) : u > L - x.do ? mix(c.h1, c.sw - .002 * c.D, (u - L + x.do) / x.do) : mix(c.h0, c.h1, (u - x.di) / Math.max(1e-6, L - x.di - x.do));
  return { i, t: ((t % c.D) + c.D) % c.D, plain: !!c.plain && u >= x.di && u <= L - x.do };
}
// ---- finding the word inside an effect: F = small grey pictures of the effect over one loop, P = the plain word. Returns {D, h0, h1, sw, score}
function capFind(F, P, D) {
  const n = F.length, N = P.length, stat = a => { let m = 0; for (const v of a) m += v; m /= N; let s = 0; for (const v of a) s += (v - m) ** 2; return [m, Math.sqrt(s) || 1e-6]; }, [pm, ps] = stat(P);
  const like = F.map(f => { const [m, s] = stat(f); let c = 0; for (let i = 0; i < N; i++) c += (f[i] - m) * (P[i] - pm); return Math.max(0, c / (s * ps)) * Math.sqrt(Math.min(1, s / ps)); });   // a faint word is not a readable word
  const diff = (a, b) => { let d = 0; for (let i = 0; i < N; i++) d += Math.abs(a[i] - b[i]); return d / N; }, step = F.map((f, i) => diff(f, F[(i + 1) % n])), unit = Math.max(1e-6, ps);   // step[i] = change from picture i to the next (the last one goes round to the first)
  const best = Math.max(...like), good = like.map(v => v > best - .07 * Math.max(.3, best)), loose = like.map(v => v > best * .8);
  // the longest calm stretch of clean word, going round the loop. A jump inside it ends it
  const jump = step.map(v => v > unit * .45), runs = []; for (let i = 0; i < n; i++) { if (!good[i] || (good[(i - 1 + n) % n] && !jump[(i - 1 + n) % n] && runs.length + i > 0 && i > 0)) continue; let k = 0; while (k < n - 1 && !jump[(i + k) % n] && good[(i + k + 1) % n]) k++; runs.push([i, k]); }
  if (!runs.length) runs.push([like.indexOf(best), 0]); const calm = ([i, k]) => { let s = 0; for (let j = 0; j < k; j++) s += step[(i + j) % n]; return k ? s / k : unit; };
  runs.sort((a, b) => (b[1] + 1) / (1 + calm(b) / unit * 6) - (a[1] + 1) / (1 + calm(a) / unit * 6)); let [i, k] = runs[0];
  if (k >= n - 1) k = Math.floor(n * .3);
  // the rest of the loop is the change. The words swap where nothing is on screen, else where the picture jumps, else where the word is least readable
  const sum = a => a.reduce((x, y) => x + y, 0), full_ = sum(P), low = Math.min(...F.map(sum)), empty = F.map(f => sum(f) - low < full_ * .06 && diff(f, F[i]) > unit * .1), end = n, at = j => (i + j) % n; let sw = -1, to = -1;
  for (let j = k + 1; j < end; j++) if (empty[at(j)]) { let q = j; while (q + 1 < end && empty[at(q + 1)]) q++; if (q - j > to - sw || sw < 0) { sw = j; to = q; } j = q; }
  if (sw < 0) { let m = -1; for (let j = k; j < end; j++) if (jump[at(j)] && step[at(j)] > m) { m = step[at(j)]; sw = to = j + 1; } }
  if (sw < 0) { let lo = 9; for (let j = k + 1; j <= end; j++) if (like[at(j)] < lo) { lo = like[at(j)]; sw = to = j; } }
  const q = D / n, h0 = i * q, h1 = (i + k) * q; let a = (i + Math.max(k, Math.min(end, sw))) * q, b = (i + Math.max(k, Math.min(end, to))) * q; a = Math.min(a, h1 + 1.2); b = Math.max(b, a, h0 + D - 1.2);   // a second or so on each side is all a change can show
  return { D, h0, h1, sw: a, skip: +(b - a).toFixed(4), score: +best.toFixed(3) };
}
if (typeof module !== "undefined") module.exports = { capSpans, capAtTime, capFind };
