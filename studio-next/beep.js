"use strict";
// CENSOR BEEPS: one push finds the swearing, puts a beep on each word and silences everything under it (voice, music, effects).
// A beep is a block on the SFX lane with beep: 1. It mutes wherever it is, so moving or stretching it moves the silence too.
// Same maths in the editor, in Export sound and in the video render (clip-fetch pipeline/studio/beeps.py).
const BEEPS = { "beep:tone": "Beep", "beep:low": "Low beep", "beep:static": "Static", "beep:none": "Silence" };
const isSynth = n => n in BEEPS;
// whole words, accents and stars already evened out. "con" and "bite" are left out: normal words in English
const SWEARS = [/^(mother|cluster|mind|brain|un)?f+[u*@]+c*k/, /^fck/, /^(bull|horse|dip|bat|ape|chicken)?sh[i*!1]+t(?!ake|zu)/, /^bi?[*]?tch/, /^c[u*]nt/, /^(arse|ass)(hole|wipe|clown|hat)?s?$/, /^(jack|dumb|smart|bad|fat|lazy|dumb)ass/, /^wank/, /^twats?$/, /^bollock/, /^bastards?$/, /^dick(head|s|heads)?$/, /^pricks?$/, /^cock(s|sucker|suckers)?$/, /^piss(ed|ing|es|er)?$/, /^sluts?$/, /^whores?$/, /^goddam/, /^bugger/,
  /^putain/, /^putes?$/, /^merd/, /^emmerd/, /^bordels?$/, /^conn(ard|asse|e|erie)s?$/, /^salop/, /^salauds?$/, /^encul/, /^niqu/, /^chi(er|ant|ante|asse)s?$/, /^couill/, /^fout(re|u|ue|us)$/, /^batards?$/];
const plainW = w => String(w).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9*@!]/g, "").replace(/!+$/, "");
const ownWords = () => LS.get("studio-swears", "").split(/[,\n]+/).map(plainW).filter(Boolean);
const isSwear = w => { const n = plainW(w); return !!n && (SWEARS.some(r => r.test(n)) || ownWords().includes(n)); };

// ---------------------------------------------------------------- where it's silent
const beepOn = b => b.beep && !!keepAt(b.s + .001);   // you cut that moment out of the reel: its beep goes with it (and comes back with it)
const beepSpans = () => { const R = []; for (const [a, b] of SFX().filter(beepOn).map(b => [sndStart(b), sndStart(b) + b.len]).sort((p, q) => p[0] - q[0])) { if (R.length && a <= R.at(-1)[1] + .02) R.at(-1)[1] = Math.max(R.at(-1)[1], b); else R.push([a, b]); } return R; };
function muteUnder(param, clock, O = 0) {   // clock(reel second) = its time in this audio context
  const t0 = clock(O), S = beepSpans().filter(s => s[1] > O); param.setValueAtTime(S.some(([a, b]) => a <= O && O < b) ? 0 : 1, Math.max(0, t0));
  for (const [a, b] of S) { if (a > O) { param.setValueAtTime(1, Math.max(t0, clock(a) - .008)); param.linearRampToValueAtTime(0, clock(a)); } param.setValueAtTime(0, clock(b)); param.linearRampToValueAtTime(1, clock(b) + .012); } }
// your voice comes straight from the take's video while you play. With beeps in the reel it runs through the sound engine, which is told in advance when to go silent, so a busy screen can't make it late
let VW = 0, VSRC = null; function voiceGate() { if (VSRC) return VSRC; const u = vTake.currentSrc || vTake.src; if (!u || !(u.startsWith("blob:") || new URL(u, location.href).origin === location.origin)) return null; try { ACX = ACX || new AudioContext(); const g = ACX.createGain(); ACX.createMediaElementSource(vTake).connect(g); g.connect(ACX.destination); VSRC = g; } catch (e) { console.error(e); } return VSRC; }
function watchVoice(on) {
  clearInterval(VW); VW = 0; vTake.volume = 1; const any = SFX().some(b => b.beep); if (!on) return; if (!any) { if (VSRC) { ACX.resume(); VSRC.gain.cancelScheduledValues(0); VSRC.gain.value = 1; } return; }
  const g = voiceGate(); if (g) { ACX.resume(); let was = null; const plan = () => { if (!playing) { watchVoice(false); return; } const now = ACX.currentTime, o = OUT(vTake.currentTime), off = now - o; if (was != null && Math.abs(off - was) < .004 && plan.v === SFX().length) return; was = off; plan.v = SFX().length; g.gain.cancelScheduledValues(now); muteUnder(g.gain, r => now + r - o, o); }; plan(); VW = setInterval(plan, 25); return; }
  VW = setInterval(() => { if (!playing) { watchVoice(false); return; } const o = OUT(vTake.currentTime) + .015, v = beepSpans().some(([a, b]) => o >= a && o < b) ? 0 : 1; if (vTake.volume !== v) vTake.volume = v; }, 8);   // the plain way, if the sound engine isn't allowed to touch the video
}

// ---------------------------------------------------------------- the sounds
const BEEPMID = 30;   // seconds made: a block starts in the middle, so both of its ends can be pulled out
function beepSound(name) { ACX = ACX || new AudioContext(); const sr = 48000, n = BEEPMID * 2 * sr, buf = ACX.createBuffer(1, n, sr), d = buf.getChannelData(0); let q = 1234567, l = 0;
  if (name === "beep:static") for (let i = 0; i < n; i++) { q = Math.imul(q, 1103515245) + 12345 & 0x7fffffff; const w = q / 0x3fffffff - 1; l += (w - l) * .55; d[i] = l * .42 * (.75 + .25 * Math.sin(i / sr * 377)); }
  else if (name !== "beep:none") { const f = name === "beep:low" ? 420 : 1000; for (let i = 0; i < n; i++) d[i] = .3 * Math.sin(2 * Math.PI * f * i / sr); }
  const rate = 200, pk = new Float32Array(BEEPMID * 2 * rate).fill(name === "beep:none" ? .02 : .3); return { buf, peaks: pk, rate }; }

// ---------------------------------------------------------------- finding the words
let BE = null; function edgeOf(t, back, on) {   // the quietest moment around a word's edge, so the beep starts and stops between sounds
  if (!TAKE) return t; if (!BE) { const x = TAKE.buf.getChannelData(0), H = Math.round(TAKE.buf.sampleRate * .005), N = Math.floor(x.length / H); BE = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let j = i * H; j < i * H + H; j += 2) s += x[j] * x[j]; BE[i] = s; } }
  let b = t, m = 1e9; for (let i = Math.round((t - back) / .005); i <= Math.round((t + on) / .005); i++) { const e = (BE[i - 1] || 0) + (BE[i] || 0) * 2 + (BE[i + 1] || 0); if (e < m) { m = e; b = i * .005; } } return b; }
function voiceGain() { if (!TAKE) return -3; const x = TAKE.buf.getChannelData(0), sr = TAKE.buf.sampleRate; let s = 0, n = 0; for (const [a, b] of TAKE.runs) for (let i = Math.floor(a * sr); i < b * sr; i += 16) { s += x[i] * x[i] || 0; n++; } const db = 20 * Math.log10(Math.sqrt(s / Math.max(1, n)) * 1.15 / .212); return Math.round(Math.max(-18, Math.min(6, db)) * 2) / 2; }
const beepAt = (a, b, word) => ({ s: +a.toFixed(3), src: LS.get("studio-beep", "beep:tone"), in: BEEPMID, len: +Math.max(.08, b - a).toFixed(3), gain: voiceGain(), fi: 0, fo: 0, beep: 1, word });
function swearSpots() {   // from the captions (they follow the script) and from what was heard. Listening alone isn't enough: it often tidies swearing away
  const L = []; for (const c of ED.captions || []) { const W = c.text.split(/\s+/).filter(Boolean), n = W.reduce((s, w) => s + w.length + 1, 0); let k = 0; for (const w of W) { const a = c.s + (c.e - c.s) * k / n; k += w.length + 1; const b = c.s + (c.e - c.s) * k / n; if (isSwear(w)) L.push([a, b, w, W.length > 1]); } }
  for (const w of HEARD?.words || []) if (isSwear(w[2])) L.push([w[0], w[1], w[2]]);
  return L.map(([a, b, w]) => [Math.max(0, edgeOf(a, .12, .03) - .01), edgeOf(b, .04, .14) + .01, w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "")]).filter(([a, b]) => b > a && keepAt((a + b) / 2)); }
function addBeeps() { const B = SFX().filter(b => b.beep), out = []; for (const [a, b, w] of swearSpots()) if (![...B, ...out].some(x => x.s < b - .03 && x.s + x.len > a + .03)) out.push(beepAt(a, b, w)); return out; }
const beepCount = L => { const M = {}; for (const b of L) M[b.word.toLowerCase()] = (M[b.word.toLowerCase()] || 0) + 1; return Object.entries(M).map(([w, n]) => n > 1 ? `${w} ×${n}` : w).join(", "); };
function putBeeps(L) { change(() => { SFX().push(...L); SFX().sort((a, b) => sndStart(a) - sndStart(b)); const i = SFX().indexOf(L[0]); SEL = { kind: "sfx", i }; }, `${L.length} beep${L.length > 1 ? "s" : ""}: ${beepCount(L)}`); seek(Math.max(0, L[0].s - .02)); if (typeof scrollTo === "function") try { scrollTo(L[0].s); } catch (e) {} }
let BEEPING = false; async function beepAll() {
  if (BEEPING) return; BEEPING = true; const card = dlCard("Censor beeps"); try { card.set(10, "listening to your take…"); await takeSound(); await takeWords(false).catch(() => {}); let L = addBeeps(), done = SFX().filter(b => b.beep).length; if (L.length) putBeeps(L);
    if (!HEARD && !BASE) { card.set(30, "checking for swearing that isn't in the captions (about 2 min, once). Keep editing"); await takeWords(true, s => card.set(Math.min(95, 30 + s / 2), "listening for anything that isn't in the captions…")); const M = addBeeps(); if (M.length) putBeeps(M); L = [...L, ...M]; }
    const own = "Pick a caption and use Beep this word, or add your own words in a beep's settings"; card.done(true, L.length ? `${L.length} added: ${beepCount(L)}` : done ? "all of them are beeped already" : "no swearing found. " + own); if (!L.length) msg(done ? "Everything's beeped already" : "No swearing found. " + own); }
  catch (e) { card.done(false, e.message); console.error(e); } finally { BEEPING = false; } }
async function beepCaption(c) { try { await takeSound(); } catch (e) {} const a = Math.max(0, edgeOf(c.s, .12, .03) - .01), b = edgeOf(c.e, .04, .14) + .01; if (SFX().some(x => x.beep && x.s < b - .03 && x.s + x.len > a + .03)) { msg("That word has a beep already"); return; } putBeeps([beepAt(a, b, c.text)]); }

// ---------------------------------------------------------------- the settings of a beep
function hearBeep(b) { const o = sndStart(b), end = o + b.len + .7; seek(SRC(Math.max(0, o - .9))); play(); const w = () => { if (!playing) return; if (OUT(T) >= end) pause(); else requestAnimationFrame(w); }; w(); }
function beepInsp(box, b) {
  const files = [...new Set([...audioFiles(), ...Object.keys(SNDS())])].filter(n => TREE[audioPath(n)]), all = SFX().filter(x => x.beep), set = (o, src) => { if (isSynth(src) !== isSynth(o.src)) o.in = isSynth(src) ? BEEPMID : 0; o.src = src; };
  box.innerHTML = `<h3>Censor beep${b.word ? " · " + esc(b.word) : ""}</h3><div class="row"><button id="bpH" class="big">▶ Hear it</button><button id="bpD">Delete</button></div>
    <div class="row"><label>sound</label><div class="seg">${Object.entries(BEEPS).map(([k, l]) => `<button data-bp="${k}" class="${b.src === k ? "on" : ""}">${l}</button>`).join("")}</div></div>` + (files.length ? `<div class="row"><label>or your own</label><select id="bpF"><option value="">pick a sound…</option>${files.map(n => `<option value="${esc(n)}" ${b.src === n ? "selected" : ""}>${esc((SNDS()[n]?.title || n).slice(0, 50))}</option>`).join("")}</select></div>` : "") +
    slider("volume (dB)", b.gain || 0, -30, 12, .5, v => { b.gain = +v; liveSnd(); }) + (all.length > 1 ? `<div class="row"><button id="bpA">Same sound on all ${all.length}</button><button id="bpX">Remove all</button></div>` : "") +
    `<div class="row"><label>beep these too</label><input type="text" id="bpW" placeholder="your own words, with commas" value="${esc(LS.get("studio-swears", ""))}"></div><div class="note">Everything under it goes silent, wherever you slide it. Pull its ends to cover more or less.</div>`;
  $("bpH").onclick = () => playing ? pause() : hearBeep(b); $("bpD").onclick = () => change(() => { SFX().splice(SFX().indexOf(b), 1); SEL = null; }, "Beep removed");
  box.querySelectorAll("[data-bp]").forEach(e => e.onclick = () => { LS.set("studio-beep", e.dataset.bp); change(() => set(b, e.dataset.bp), BEEPS[e.dataset.bp]); });
  if ($("bpF")) $("bpF").onchange = async e => { const n = e.target.value; if (!n) return; try { await sndLoad(n); change(() => set(b, n), "Sound changed"); } catch (er) { msg(er.message); } };
  if ($("bpA")) $("bpA").onclick = () => change(() => all.forEach(x => { set(x, b.src); x.gain = b.gain; }), "Same sound on all"); if ($("bpX")) $("bpX").onclick = () => change(() => { ED.sfx = SFX().filter(x => !x.beep); SEL = null; }, "All beeps removed");
  $("bpW").onchange = e => { LS.set("studio-swears", e.target.value.trim()); const L = addBeeps(); if (L.length) putBeeps(L); else msg("Saved. Those words get beeped from now on"); };
}
(() => {
  const b = document.createElement("button"); b.id = "beepB"; b.textContent = "Beep swearing"; b.title = "Finds the swearing, beeps it and silences what's under it"; ($("tidyB") || $("gap")).after(b); b.onclick = beepAll;
  const i0 = soundInsp; soundInsp = (box, x) => x.beep ? beepInsp(box, x) : i0(box, x);
  const r0 = renderInsp; renderInsp = function () { r0(); if (SEL?.kind !== "cap" || $("capBeep")) return; const c = selItem(), n = $("capt")?.closest(".row"); if (!c || !n) return; const d = document.createElement("div"); d.className = "row"; d.innerHTML = `<button id="capBeep">Beep this word</button>`; n.after(d); d.firstChild.onclick = () => beepCaption(c); };
  const p0 = play; play = function () { p0(); watchVoice(true); }; const z0 = pause; pause = function () { z0(); watchVoice(false); };
})();
