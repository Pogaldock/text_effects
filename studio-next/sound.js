// Reel Studio: the sound stage. Music + sound-effect lanes, a sound library, playback with the picture, and Export sound.
// The video render (clip-fetch .github/workflows/reel-cloud.yml) gets this same mix from the Render button (result.js); Export sound gives it as a file on its own.
//   ED.music = [{o, src, in, len, gain, fi, fo, duck}]   o = start in REEL seconds (music runs on, whatever you cut)
//   ED.sfx   = [{s, src, in, len, gain, fi, fo}]         s = start in TAKE seconds (moves with what it hits)
//   ED.sounds = {name: {credit, title, url, dur}}        files: studio-media <project>/audio/<name>
// gain in dB, fades in seconds. Shares studio.js globals (same page, classic scripts).

let SOUNDMODE = false;
const SND = {};   // name -> {buf, peaks}
let ACX = null, PLAYING_SRC = [];
const MUS = () => (ED.music = ED.music || []), SFX = () => (ED.sfx = ED.sfx || []), SNDS = () => (ED.sounds = ED.sounds || {});
const sndStart = b => b.o != null ? b.o : OUT(b.s);   // reel start of a sound block

function setLanes() {   // sound stage open: the picture lanes fold to thin strips and the sound lanes open up
  const big = !SOUNDMODE, L = [["ruler", 20, ""], ["voice", 54, "Voice"], ["cap", big ? 32 : 12, "Captions"], ["tk", big ? 28 : 12, "Takeovers"], ["el", 25, "Elements"], ["bg", big ? 46 : 14, "Backgrounds"], ["him", big ? 34 : 10, "You"],
    ["mus", SOUNDMODE ? 64 : 20, "Music"], ["sfx", SOUNDMODE ? 50 : 18, "SFX"]];
  LANES.length = 0; LANES.push(...L);
}

// ---------- files ----------
const audioPath = n => ED.media.dir + "/audio/" + n;
function audioFiles() { const pre = ED.media.dir + "/audio/"; return Object.keys(TREE).filter(k => k.startsWith(pre) && !k.endsWith(".json")).map(k => k.slice(pre.length)); }
async function sndLoad(name) {
  if (isSynth(name)) return SND[name] = SND[name] || beepSound(name);
  if (SND[name]?.buf) return SND[name]; if (SND[name]?.p) return SND[name].p;
  const p = (async () => {
    const sha = BASE ? "test-" + BASE + name : TREE[audioPath(name)]; if (!sha) throw new Error("not uploaded: " + name);
    const cache = await caches.open("reel-studio"), key = "https://studio.cache/" + sha; let res = BASE ? await fetch(BASE + "/media/audio/" + encPath(name)) : await cache.match(key);
    if (!res) { const r = await gh(`contents/${encPath(audioPath(name))}?ref=${ED.media.branch}`, { headers: { Accept: "application/vnd.github.raw" } }); if (!r.ok) throw new Error("download failed"); await cache.put(key, new Response(await r.blob())); res = await cache.match(key); }
    ACX = ACX || new AudioContext(); const buf = await ACX.decodeAudioData(await (await res.blob()).arrayBuffer());
    const d = buf.getChannelData(0), rate = 200, n = Math.ceil(buf.duration * rate), pk = new Float32Array(n), step = Math.floor(buf.sampleRate / rate);
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step, e = Math.min(d.length, j + step); j < e; j += 4) m = Math.max(m, Math.abs(d[j])); pk[i] = m; }
    SND[name] = { buf, peaks: pk, rate }; const meta = SNDS()[name]; if (meta && !meta.dur) meta.dur = +buf.duration.toFixed(2); return SND[name];
  })();
  SND[name] = { p }; try { return await p; } catch (e) { delete SND[name]; throw e; }
}

// ---------- playback with the picture (Web Audio, scheduled on reel time) ----------
let LIVE_T = 0;
function liveSnd() {   // a change you can hear right away: while playing, the sound is re-scheduled from where it is (every ~120 ms at most)
  if (!playing) return; clearTimeout(LIVE_T); LIVE_T = setTimeout(sndPlay, 120);
}
function sndStop() { for (const s of PLAYING_SRC) { try { s.stop(); } catch (e) {} } PLAYING_SRC = []; }
async function sndPlay() {
  sndStop(); if (!(ED.music?.length || ED.sfx?.length)) return;
  ACX = ACX || new AudioContext(); if (ACX.state !== "running") await ACX.resume();
  const O = OUT(T), now = ACX.currentTime + .03; if (typeof watchVoice === "function") watchVoice(true);
  for (const b of [...MUS(), ...SFX()]) {
    if (b.beep && !beepOn(b)) continue;
    const r0 = sndStart(b); if (r0 + b.len <= O) continue;
    let S; try { S = await sndLoad(b.src); } catch (e) { continue; } if (!playing) return;
    const skip = Math.max(0, O - r0), src = ACX.createBufferSource(), g = ACX.createGain(); src.buffer = S.buf; src.connect(g); if (b.beep) g.connect(ACX.destination); else { const m = ACX.createGain(); g.connect(m); m.connect(ACX.destination); muteUnder(m.gain, r => now + r - O, O); }
    const at = now + Math.max(0, r0 - O), v = Math.pow(10, (b.gain || 0) / 20);
    // fades as gain ramps (from where playback starts)
    const tIn = b.fi || 0, tOut = b.fo || 0, len = b.len;
    const level = x => v * Math.min(1, tIn > 0 ? x / tIn : 1, tOut > 0 ? (len - x) / tOut : 1);
    g.gain.setValueAtTime(Math.max(0, level(skip)), at);
    if (tIn > 0 && skip < tIn) g.gain.linearRampToValueAtTime(v, at + (tIn - skip));
    if (tOut > 0) { const st = Math.max(skip, len - tOut); g.gain.setValueAtTime(level(st), at + st - skip); g.gain.linearRampToValueAtTime(0, at + len - skip); }
    src.start(at, (b.in || 0) + skip, len - skip); PLAYING_SRC.push(src);
  }
}
async function previewSound(name, btn) {   // the play button on a library tile
  sndStop(); try { const S = await sndLoad(name); ACX = ACX || new AudioContext(); await ACX.resume(); const s = ACX.createBufferSource(); s.buffer = S.buf; s.connect(ACX.destination); s.start(); PLAYING_SRC.push(s); if (btn) { btn.textContent = "■"; s.onended = () => btn.textContent = "▶"; } } catch (e) { msg(e.message); }
}

// ---------- the lanes ----------
function drawPeaks(c, S, from, len, gain) {
  const g = c.getContext("2d"), h = c.height, w = c.width; g.clearRect(0, 0, w, h); if (!S?.peaks) return;
  g.fillStyle = "rgba(255,255,255,.55)"; const v = Math.pow(10, (gain || 0) / 20);
  for (let x = 0; x < w; x++) { const t = from + x / w * len, i = Math.floor(t * S.rate); let m = 0; for (let k = i; k < i + Math.max(1, Math.ceil(len / w * S.rate)); k++) m = Math.max(m, S.peaks[k] || 0); const y = Math.min(1, m * v) * h * .9; g.fillRect(x, (h - y) / 2, 1, Math.max(1, y)); }
}
function renderSoundLanes(lane) {
  for (const [kind, L] of [["mus", MUS()], ["sfx", SFX()]]) {
    const ln = lane[kind]; if (!ln) continue;
    ln.ondragover = e => { if ([...e.dataTransfer.types].includes("text/studio-snd")) { e.preventDefault(); ln.classList.add("drop"); } };
    ln.ondragleave = () => ln.classList.remove("drop");
    ln.ondrop = e => { const n = e.dataTransfer.getData("text/studio-snd"); ln.classList.remove("drop"); if (!n) return; e.preventDefault(); const r = $("content").getBoundingClientRect(); addSound(kind, n, (e.clientX - r.left) / PXS); };
    L.forEach((b, i) => {
      if (b.beep && !beepOn(b)) return; const r0 = sndStart(b), d = document.createElement("div"); d.className = "blk sndb " + kind + (b.beep ? " beepb" : "") + (SEL && SEL.kind === kind && SEL.i === i ? " sel" : "");
      d.style.left = r0 * PXS + "px"; d.style.width = Math.max(4, b.len * PXS - 1) + "px"; d.dataset.k = kind; d.dataset.i = i;
      const nm = b.beep ? `${BEEPS[b.src] || SNDS()[b.src]?.title || "Beep"}${b.word ? " · " + b.word : ""}` : (SNDS()[b.src]?.title || b.src).replace(/\.\w+$/, "");
      if (SOUNDMODE) { const c = document.createElement("canvas"); c.width = Math.min(4000, Math.max(4, Math.round(b.len * PXS))); c.height = ln.offsetHeight - 6 || 40; d.appendChild(c);
        const S = SND[b.src]; if (S?.peaks) drawPeaks(c, S, b.in || 0, b.len, b.gain); else sndLoad(b.src).then(S2 => drawPeaks(c, S2, b.in || 0, b.len, b.gain)).catch(() => {}); }
      d.insertAdjacentHTML("beforeend", `<span>${esc(nm)}${b.gain && !b.beep ? ` ${b.gain > 0 ? "+" : ""}${b.gain} dB` : ""}${b.duck ? " · ducks" : ""}</span>`);
      // fades drawn as ramps, their little squares are handles
      for (const side of ["fi", "fo"]) { const f = document.createElement("div"); f.className = "fade " + side; f.style.width = (b[side] || 0) * PXS + "px"; d.appendChild(f);
        const hd = document.createElement("div"); hd.className = "fh " + side; hd.style[side === "fi" ? "left" : "right"] = Math.max(0, (b[side] || 0) * PXS - 4) + "px"; hd.title = side === "fi" ? "Drag: fade in" : "Drag: fade out"; hd.onpointerdown = ev => dragFade(ev, b, side); d.appendChild(hd); }
      for (const side of ["l", "r"]) { const h = document.createElement("div"); h.className = "h " + side; h.onpointerdown = ev => trimSound(ev, b, side); d.appendChild(h); }
      d.onpointerdown = ev => { if (ev.target.classList.contains("h") || ev.target.classList.contains("fh")) return; ev.stopPropagation(); SEL = { kind, i }; renderInsp(); document.querySelectorAll(".blk.sel").forEach(x => x.classList.remove("sel")); d.classList.add("sel");
        if (ev.shiftKey) return slipSound(ev, b); moveSound(ev, b); };
      ln.appendChild(d);
    });
  }
}
function setStart(b, r) { r = Math.max(0, r); if (b.o != null) b.o = +r.toFixed(3); else b.s = +SRC(r).toFixed(3); }
function drag1(ev, mv) { let started = false; const x0 = ev.clientX, sc = scrolled();
  const m = e => { const dx = (e.clientX - x0 + sc()) / PXS; if (!started && Math.abs(e.clientX - x0) < 3) return; if (!started) { UNDO.push(JSON.stringify(ED)); REDO.length = 0; started = true; } mv(dx, e); dirty = true; renderTL(); };
  const up = () => { removeEventListener("pointermove", m); removeEventListener("pointerup", up); if (started) { autosave(); renderInsp(); if (playing) sndPlay(); } };
  addEventListener("pointermove", m); addEventListener("pointerup", up); }
function moveSound(ev, b) { const r0 = sndStart(b); const k = b.o != null ? "mus" : "sfx"; drag1(ev, dx => { let r = r0 + dx; r += snapO([r, r + b.len], k); setStart(b, r); msg(`Starts at ${fmt(sndStart(b))} in the reel`); }); }
function slipSound(ev, b) { const in0 = b.in || 0, dur = SND[b.src]?.buf?.duration || 1e9; drag1(ev, dx => { b.in = +Math.max(0, Math.min(dur - b.len, in0 - dx)).toFixed(3); msg(`Plays from ${b.in.toFixed(2)} s into the sound`); }); }
function splitSound() { const L = listOf(SEL.kind), i = SEL.i, b = L[i], at = OUT(T) - sndStart(b); if (at < .05 || at > b.len - .05) { msg("Put the playhead inside the sound"); return; }
  change(() => { const c = { ...JSON.parse(JSON.stringify(b)), in: +((b.in || 0) + at).toFixed(3), len: +(b.len - at).toFixed(3), fi: 0 }; setStart(c, sndStart(b) + at); b.len = +at.toFixed(3); b.fo = 0; b.fi = Math.min(b.fi || 0, at); c.fo = Math.min(c.fo || 0, c.len); L.splice(i + 1, 0, c); SEL = { kind: SEL.kind, i: i + 1 }; }, "Split"); }
function trimSound(ev, b, side) { ev.stopPropagation(); ev.preventDefault(); const r0 = sndStart(b), in0 = b.in || 0, len0 = b.len, dur = SND[b.src]?.buf?.duration || 1e9;
  drag1(ev, dx => { dx += snapO([side === "r" ? r0 + len0 + dx : r0 + dx], b.o != null ? "mus" : "sfx"); if (side === "r") b.len = +Math.max(.05, Math.min(dur - in0, len0 + dx)).toFixed(3);
    else { const d = Math.max(-in0, Math.min(len0 - .05, dx)); b.in = +(in0 + d).toFixed(3); b.len = +(len0 - d).toFixed(3); setStart(b, r0 + d); }
    b.fi = Math.min(b.fi || 0, b.len / 2); b.fo = Math.min(b.fo || 0, b.len / 2); msg(`${b.len.toFixed(2)} s`); }); }
function dragFade(ev, b, side) { ev.stopPropagation(); ev.preventDefault(); const v0 = b[side] || 0;
  drag1(ev, dx => { b[side] = +Math.max(0, Math.min(b.len / 2, v0 + (side === "fi" ? dx : -dx))).toFixed(2); msg(`${side === "fi" ? "Fade in" : "Fade out"} ${b[side].toFixed(2)} s`); }); }
async function addSound(kind, name, reelT) {
  let dur = SNDS()[name]?.dur; if (!dur) { try { dur = (await sndLoad(name)).buf.duration; } catch (e) { msg(e.message); return; } }
  change(() => { const b = kind === "mus" ? { o: +reelT.toFixed(3), src: name, in: 0, len: +dur.toFixed(3), gain: -8, fi: .3, fo: .6, duck: false } : { s: +SRC(reelT).toFixed(3), src: name, in: 0, len: +Math.min(dur, 6).toFixed(3), gain: -4, fi: 0, fo: .05 };
    (kind === "mus" ? MUS() : SFX()).push(b); (kind === "mus" ? MUS() : SFX()).sort((a, c) => sndStart(a) - sndStart(c)); SEL = { kind, i: (kind === "mus" ? MUS() : SFX()).indexOf(b) }; }, kind === "mus" ? "Music added" : "Sound effect added");
}

// ---------- inspector ----------
function soundInsp(box, b) {
  const meta = SNDS()[b.src] || {};
  box.innerHTML = `<h3>${SEL.kind === "mus" ? "Music" : "Sound effect"} · ${fmt(sndStart(b))} in the reel</h3><div class="note">${esc(meta.title || b.src)}${meta.credit ? " · " + esc(meta.credit) : ""}</div>` +
    slider("volume (dB)", b.gain || 0, -30, 12, .5, v => { b.gain = +v; liveSnd(); }) + slider("fade in (s)", b.fi || 0, 0, Math.min(8, b.len / 2), .05, v => { b.fi = +v; liveSnd(); }) + slider("fade out (s)", b.fo || 0, 0, Math.min(8, b.len / 2), .05, v => { b.fo = +v; liveSnd(); }) +
    (SEL.kind === "mus" ? `<div class="row"><label>under your voice</label><div class="seg"><button id="dkOff" class="${b.duck ? "" : "on"}">stays as set</button><button id="dkOn" class="${b.duck ? "on" : ""}">dips when you talk</button></div></div>` : "") +
    `<div class="row"><button id="sndPrev">▶ Hear it</button><button id="sndDel">Delete</button></div>` +
    `<div class="note">Drag to move · edges trim · top corners = fades · Shift+drag = play a different part of the sound.${SEL.kind === "mus" ? " Music stays put in the reel when you cut your voice." : " Effects move with the moment they're on."}</div>`;
  if ($("dkOff")) { $("dkOff").onclick = () => change(() => { b.duck = false; }, "Music stays as set"); $("dkOn").onclick = () => change(() => { b.duck = true; }, "Music dips under your voice"); }
  $("sndPrev").onclick = async () => { sndStop(); const S = await sndLoad(b.src); ACX = ACX || new AudioContext(); await ACX.resume(); const s = ACX.createBufferSource(), g = ACX.createGain(); s.buffer = S.buf; g.gain.value = Math.pow(10, (b.gain || 0) / 20); s.connect(g); g.connect(ACX.destination); s.start(0, b.in || 0, b.len); PLAYING_SRC.push(s); };
  $("sndDel").onclick = () => { const L = SEL.kind === "mus" ? MUS() : SFX(); change(() => { L.splice(SEL.i, 1); SEL = null; }, "Sound removed"); };
}

// ---------- the sound library (left panel, "Sounds") ----------
function soundTile(name) {
  const meta = SNDS()[name] || {}, w = document.createElement("div"); w.className = "sndt"; w.draggable = true;
  w.innerHTML = `<button class="pv">▶</button><div><b>${esc((meta.title || name).replace(/\.\w+$/, ""))}</b><span>${esc(meta.credit || "")}${meta.dur ? " · " + meta.dur.toFixed(1) + " s" : ""}</span></div><button class="am" title="Add as music at the playhead">♪</button><button class="as" title="Add as a sound effect at the playhead">fx</button>`;
  w.ondragstart = e => e.dataTransfer.setData("text/studio-snd", name);
  w.querySelector(".pv").onclick = ev => previewSound(name, ev.target);
  w.querySelector(".am").onclick = () => { if (!SOUNDMODE) toggleSoundMode(true); addSound("mus", name, OUT(T)); };
  w.querySelector(".as").onclick = () => { if (!SOUNDMODE) toggleSoundMode(true); addSound("sfx", name, OUT(T)); };
  return w;
}
function showSounds() {
  const g = $("libgrid"), more = $("libmore"); g.innerHTML = ""; more.innerHTML = "";
  const names = [...new Set([...audioFiles(), ...Object.keys(SNDS())])].filter(n => TREE[audioPath(n)]);
  names.forEach(n => g.appendChild(soundTile(n)));
  more.innerHTML = `<span class="src">${names.length ? "Drag onto the Music or SFX lane, or use ♪ / fx to drop it at the playhead." : "No sounds yet."} Get more: YouTube tab → pick the part → <b>Get as sound</b>, or the SYMBIOZE bar on youtube.com → <b>Send as sound</b>, or drop an audio file here.</span>`;
  g.ondragover = e => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); };
  g.ondrop = e => { const f = [...e.dataTransfer.files].find(x => /^audio\//.test(x.type) || /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(x.name)); if (!f) return; e.preventDefault(); uploadSoundFile(f); };
}
async function uploadSoundFile(f) {
  if (f.size > 40e6) { msg("Sound files over 40 MB: trim it first"); return; }
  const name = "up_" + Date.now().toString(36) + "_" + f.name.replace(/[^\w.-]+/g, "_").slice(-60), card = dlCard("Uploading " + f.name);
  try { card.set(30, "uploading…"); await uploadToBranch(ED.media.branch, audioPath(name), new Uint8Array(await f.arrayBuffer()), "Reel Studio: sound " + name);
    const t = await (await gh(`git/trees/${ED.media.branch}?recursive=1`)).json(); for (const x of t.tree || []) TREE[x.path] = x.sha;
    change(() => { SNDS()[name] = { title: f.name.replace(/\.\w+$/, ""), credit: "" }; }); card.done(true, "in Sounds"); if (SRCMODE === "snd") showSounds(); }
  catch (e) { card.done(false, e.message); }
}
// a YouTube sound: the laptop downloads only the part you chose, audio only (pipeline/studio/yt_job.py kind "clip" + audio)
async function getSound(e, A, B) {
  const name = `yt_${e.id}_${Math.round(A * 10)}.m4a`, card = dlCard(`♪ ${(B - A).toFixed(1)} s · ${(e.title || "").slice(0, 40)}`);
  try {
    await laptopJob({ kind: "clip", audio: true, vid: e.id, a: +A.toFixed(2), b: +B.toFixed(2), project: PROJ, name, title: e.title, channel: e.channel }, `Downloading ${(B - A).toFixed(1)} s of sound from YouTube`, card);
    const t = await (await gh(`git/trees/${ED.media.branch}?recursive=1`)).json(); for (const x of t.tree || []) TREE[x.path] = x.sha;
    change(() => { SNDS()[name] = { credit: `${e.channel} · YouTube`, title: e.title, url: `https://www.youtube.com/watch?v=${e.id}&t=${Math.floor(A)}`, dur: +(B - A).toFixed(2) }; });
    card.done(true, "in Sounds (and your Drive library)"); notify("Sound arrived", `${(e.title || "").slice(0, 60)} is in Sounds`); if (SRCMODE === "snd") showSounds();
  } catch (er) { card.done(false, er.message); notify("Sound failed", er.message); }
}

// ---------- the switch ----------
function toggleSoundMode(on) {
  SOUNDMODE = on ?? !SOUNDMODE; setLanes(); $("sndmode").classList.toggle("on", SOUNDMODE); $("sndmode").textContent = SOUNDMODE ? "Sound stage ▾" : "Sound stage ▸";
  if (SOUNDMODE && SRCMODE !== "snd") { SRCMODE = "snd"; document.querySelectorAll("#imgsrc button[data-s]").forEach(x => x.classList.toggle("on", x.dataset.s === "snd")); showSource(); }
  renderTL();
}

// ---------- Export sound: the whole mix as a WAV, made right here in seconds (no video render) ----------
// voice = your take cut exactly like the reel (6 ms fades at every cut, like the render), light compression;
// music + effects with their volume, fades and ducking; then levelled to about -14 LUFS with peaks under -1 dB.
async function takeAudio() {
  let blob = null;
  try { const cd = (p) => window.TAKEP?.(p); blob = await hiresBlob("take.mp4", cd); } catch (e) { if (typeof EXP !== "undefined" && XBUSY && hiresHas("take.mp4")) throw e; const u = await media("take.mp4"); blob = await (await fetch(u)).blob(); }
  ACX = ACX || new AudioContext(); return await ACX.decodeAudioData(await blob.arrayBuffer());
}
async function mixSound(say) {   // -> { ch: [left, right], SR, gain, LEN, missing }. Used by Export sound and by Render: the same mix, always
    const SR = 48000, LEN = OUTLEN(), ox = new OfflineAudioContext(2, Math.ceil(LEN * SR), SR);
    const voice = await takeAudio(); say(35, "loading music and effects…"); const missing = [];
    // voice bus: cut like the reel, compressed
    const comp = ox.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 3; comp.attack.value = .005; comp.release.value = .15; comp.knee.value = 6;
    const vb = ox.createGain(); vb.gain.value = 1.4; comp.connect(vb); vb.connect(ox.destination); const vm = ox.createGain(); vm.connect(comp); muteUnder(vm.gain, r => r);
    let o = 0; const F = .006;
    for (const [a, b] of ED.keep) { const s = ox.createBufferSource(), g = ox.createGain(); s.buffer = voice; s.connect(g); g.connect(vm); const L = b - a;
      g.gain.setValueAtTime(0, o); g.gain.linearRampToValueAtTime(1, o + F); g.gain.setValueAtTime(1, o + L - F); g.gain.linearRampToValueAtTime(0, o + L); s.start(o, a, L); o += L; }
    // voice envelope (for music that dips under it): 20 ms windows of the cut voice
    const ch = voice.getChannelData(0), vr = voice.sampleRate, env = []; o = 0;
    for (const [a, b] of ED.keep) { for (let t = a; t < b; t += .02) { let m = 0; for (let i = Math.floor(t * vr), e = Math.min(ch.length, Math.floor((t + .02) * vr)); i < e; i += 8) m = Math.max(m, Math.abs(ch[i])); env.push(m); } }
    const talking = x => { const i = Math.floor(x / .02); for (let k = Math.max(0, i - 4); k <= Math.min(env.length - 1, i + 15); k++) if (env[k] > .05) return true; return false; };
    for (const b of [...MUS(), ...SFX()]) {
      if (b.beep && !beepOn(b)) continue; let S; try { S = await sndLoad(b.src); } catch (e) { missing.push(b.src); continue; }
      const r0 = sndStart(b), v = Math.pow(10, (b.gain || 0) / 20), s = ox.createBufferSource(), g = ox.createGain(); s.buffer = S.buf; s.connect(g); if (b.beep) g.connect(comp); else { const m = ox.createGain(); g.connect(m); m.connect(ox.destination); muteUnder(m.gain, r => r); }
      const lvl = x => v * Math.min(1, b.fi > 0 ? x / b.fi : 1, b.fo > 0 ? (b.len - x) / b.fo : 1) * (b.duck && talking(r0 + x) ? .35 : 1);
      g.gain.setValueAtTime(lvl(0), r0); for (let x = .05; x < b.len; x += .05) g.gain.linearRampToValueAtTime(Math.max(0, lvl(x)), r0 + x); g.gain.linearRampToValueAtTime(0, r0 + b.len);
      s.start(r0, b.in || 0, b.len);
    }
    say(55, "mixing…"); const out = await ox.startRendering();
    // level: about -14 LUFS (RMS of the loud parts), peaks kept under -1 dB
    const L0 = out.getChannelData(0), R0 = out.getChannelData(1); let sum = 0, n = 0, pk = 0;
    for (let i = 0; i < L0.length; i += 4) { const x = (L0[i] + R0[i]) / 2, a2 = x * x; if (a2 > 1e-5) { sum += a2; n++; } pk = Math.max(pk, Math.abs(L0[i]), Math.abs(R0[i])); }
    const rms = Math.sqrt(sum / Math.max(1, n)), gain = Math.min(Math.pow(10, -14 / 20) / Math.max(rms, 1e-6) * .8, .89 / Math.max(pk, 1e-6));
    return { ch: [L0, R0], SR, gain, LEN, missing };
}
async function exportSound() {
  const card = dlCard("Sound mix"); card.set(5, "reading your voice…");
  try {
    const { ch, SR, gain, LEN, missing } = await mixSound((p, t) => card.set(p, t)); card.set(80, "writing the file…");
    const wav = toWav(ch, SR, gain), name = `${PROJ}_sound_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.wav`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([wav], { type: "audio/wav" })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    card.done(!missing.length, missing.length ? `downloaded, but without ${missing.join(", ")}: couldn't load it` : `${name} downloaded · ${LEN.toFixed(1)} s, starts at the video's first frame`);
  } catch (e) { card.done(false, e.message); console.error(e); }
}
function toWav(chs, sr, gain) {
  const n = chs[0].length, buf = new ArrayBuffer(44 + n * 4), d = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); d.setUint32(4, 36 + n * 4, true); w(8, "WAVE"); w(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); w(36, "data"); d.setUint32(40, n * 4, true);
  let o = 44; for (let i = 0; i < n; i++) for (const c of chs) { const x = Math.max(-1, Math.min(1, c[i] * gain)); d.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2; }
  return buf;
}
