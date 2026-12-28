"use strict";
// BRING: getting things into the reel fast. The real wall inside the studio, pasted links and pictures, GIFs, files with
// see-through backgrounds, and Text Effects designs as elements. Shares studio.js globals.
const LOCALF = {};   // the same at full size
const LOCAL = {};   // files made or dropped in this session: shown at once, while they upload behind
const BIN = () => (ED.bin = ED.bin || []);   // things picked but not used yet: [{name, url, credit}], saved with the reel so Claude sees them too

// ---------------------------------------------------------------- saving a file to the project (full size for the render, small copy + thumbnail for here)
const evenN = n => Math.max(2, Math.round(n / 2) * 2);
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q)), bytes = async b => new Uint8Array(await b.arrayBuffer());
function sized(src, w, h, max) { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, c.width, c.height); return c; }
let UPQ = Promise.resolve();   // one upload at a time: two commits at once on the same branch would lose one
function saveFile(name, full, prev, thumb, credit) {
  LOCALF[name] = new Blob([full]); LOCAL[name] = URL.createObjectURL(new Blob([prev || full], { type: /mp4$/.test(name) ? "video/mp4" : "" })); if (thumb) THUMB[name] = URL.createObjectURL(new Blob([thumb]));
  (ED.clips = ED.clips || {})[name] = { ...(ED.clips[name] || {}), credit: credit || "SYMBIOZE", new: true };
  if (BASE) return Promise.resolve();
  const d = ED.media.dir, card = dlCard("Saving " + name.slice(0, 32)); card.set(20, "uploading… you can keep working");
  return UPQ = UPQ.catch(() => {}).then(async () => { try { await uploadToBranch(ED.media.branch, [[`${d}/full/${name}`, full], [`${d}/imgs/${name}`, prev || full], ...(thumb ? [[`${d}/thumbs/${name}.jpg`, thumb]] : [])], "Reel Studio: " + name);
    const t = await (await gh(`git/trees/${ED.media.branch}?recursive=1`)).json(); for (const x of t.tree || []) TREE[x.path] = x.sha; card.done(true, "saved"); if (SRCMODE === "reel") buildLib(); }
    catch (e) { card.done(false, "not saved: " + e.message + ". Keep this tab open and try again"); throw e; } });
}
// a see-through clip: draw(i) gives a canvas (with alpha) for frame i. Colour (times alpha) on the left half, alpha on the right. Two sizes in one pass.
async function makeCut(n, fps, w, h, draw, say, solid) {   // solid = an ordinary clip, nothing see-through
  const outs = [];
  for (const max of [1, .5]) { const W2 = evenN(w * max), H2 = evenN(h * max), pk = document.createElement("canvas"); pk.width = solid ? W2 : W2 * 2; pk.height = H2; const g = pk.getContext("2d", { alpha: false }), tmp = document.createElement("canvas"); tmp.width = W2; tmp.height = H2; const tg = tmp.getContext("2d");
    let codec = null; for (const c of ["avc1.42003e", "avc1.640033", "avc1.4d0033", "avc1.640028", "avc1.42001f"]) if ((await VideoEncoder.isConfigSupported({ codec: c, width: pk.width, height: H2, bitrate: 6e6, framerate: fps })).supported) { codec = c; break; } if (!codec) throw new Error("this browser can't make video that size");
    const mux = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: pk.width, height: H2 }, fastStart: "in-memory" }); let err = null; const enc = new VideoEncoder({ output: (a, b) => mux.addVideoChunk(a, b), error: e => err = e }); enc.configure({ codec, width: pk.width, height: H2, bitrate: Math.round(W2 * H2 * 2 * fps * (max === 1 ? .16 : .12)), framerate: fps });
    outs.push({ W2, H2, pk, g, tmp, tg, mux, enc, err: () => err }); }
  let first = null;
  for (let i = 0; i < n; i++) { const c = await draw(i); if (!first) first = sized(c, c.width, c.height, 160);
    for (const o of outs) { const { g, tg, tmp, W2, H2 } = o; g.fillStyle = "#000"; g.fillRect(0, 0, W2 * 2, H2); g.drawImage(c, 0, 0, W2, H2); if (!solid) { tg.globalCompositeOperation = "copy"; tg.drawImage(c, 0, 0, W2, H2); tg.globalCompositeOperation = "source-in"; tg.fillStyle = "#fff"; tg.fillRect(0, 0, W2, H2); g.drawImage(tmp, W2, 0); }
      const f = new VideoFrame(o.pk, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); o.enc.encode(f, { keyFrame: i % 15 === 0 }); f.close(); if (o.err()) throw o.err(); while (o.enc.encodeQueueSize > 6) await tick(); }
    if (i % 5 === 0) { say && say(i / n); await new Promise(r => setTimeout(r)); } }
  for (const o of outs) { await o.enc.flush(); o.mux.finalize(); }
  return { full: new Uint8Array(outs[0].mux.target.buffer), prev: new Uint8Array(outs[1].mux.target.buffer), thumb: await bytes(await toBlob(first, "image/webp", .8)) };
}

// ---------------------------------------------------------------- text effects as elements (any of the effects on the text site, see-through, looping)
async function bakeText(d, card) {   // draws the design once at full size, trims the empty space, saves it as a see-through clip
  const w = await tkWin(); TKRUN = { key: "", w: null, D: 1, loading: "" }; const info = await w.headless.load(await resolveFin(w, fxState(d, 1080, true))), D = Math.min(12, Math.max(.2, info.duration || 1)), FPS = 30, n = Math.round(D * FPS), c = w.E.cv;
  const s = document.createElement("canvas"); s.width = 108; s.height = 192; const g = s.getContext("2d", { willReadFrequently: true }); let x0 = 108, y0 = 192, x1 = 0, y1 = 0;
  for (let k = 0; k < Math.min(n, 30); k++) { w.headless.frame(k * D / Math.min(n, 30)); g.clearRect(0, 0, 108, 192); g.drawImage(c, 0, 0, 108, 192); const px = g.getImageData(0, 0, 108, 192).data; for (let y = 0; y < 192; y++) for (let x = 0; x < 108; x++) if (px[(y * 108 + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } }
  if (x1 <= x0) throw new Error("this design draws nothing see-through"); x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(108, x1 + 2); y1 = Math.min(192, y1 + 2);
  const k = c.width / 108, cw = evenN((x1 - x0) * k), ch = evenN((y1 - y0) * k), o = document.createElement("canvas"); o.width = cw; o.height = ch; const og = o.getContext("2d");
  const r = await makeCut(n, FPS, cw, ch, async i => { w.headless.frame(i / FPS); og.globalCompositeOperation = "copy"; og.drawImage(c, -x0 * k, -y0 * k); return o; }, f => card && card.set(5 + f * 80, `drawing frame ${Math.round(f * n)} of ${n}`));
  return { ...r, box: { x: +((x0 + x1) / 216).toFixed(4), y: +((y0 + y1) / 384).toFixed(4), w: +((x1 - x0) / 108).toFixed(4) }, D };
}
function textElement(it) {   // no it = a new one; with it = change its design
  designFx(it ? it.tx : { effect: "stretch-echo", text: "TEXT", fin: { preset: "Rowan glow scatter (readable)" } }, it ? "this text" : "a text element", async d => {
    const card = dlCard("Text: " + (d.text || "").slice(0, 24)); try { const r = await bakeText(d, card), name = `tx_${Date.now().toString(36)}.cut.mp4`; saveFile(name, r.full, r.prev, r.thumb).catch(() => {});
      if (it) change(() => { const kw = r.box.w / (it.tbox || r.box.w); it.src = name; it.tx = d; it.tbox = r.box.w; if (it.k?.w) it.k.w.forEach(q => q[1] *= kw); else it.w = +(it.w * kw).toFixed(4); }, "Text changed");
      else addElement(name, T, { ...r.box, tbox: r.box.w, tx: d, credit: "SYMBIOZE", e: +SRC(Math.min(OUTLEN() - .001, OUT(T) + Math.max(1, Math.min(4, r.D)))).toFixed(3) }); card.done(true, "ready"); }
    catch (e) { card.done(false, e.message); console.error(e); } });
}

// ---------------------------------------------------------------- files: dropped, pasted or chosen. PNG, SVG (Sigilware) and WebP keep their see-through parts
const hasHole = c => { const s = sized(c, c.width, c.height, 64), d = s.getContext("2d").getImageData(0, 0, s.width, s.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };
async function readPicture(f) {   // -> canvas at full size
  if (/svg/.test(f.type) || /\.svg$/i.test(f.name || "")) { let t = await f.text(); const doc = new DOMParser().parseFromString(t, "image/svg+xml").documentElement, vb = (doc.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number), w0 = vb[2] || parseFloat(doc.getAttribute("width")) || 1000, h0 = vb[3] || parseFloat(doc.getAttribute("height")) || 1000, k = 1800 / Math.max(w0, h0); doc.setAttribute("width", w0 * k); doc.setAttribute("height", h0 * k); if (!vb[2]) doc.setAttribute("viewBox", `0 0 ${w0} ${h0}`);
    const im = new Image(), u = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: "image/svg+xml" })); im.src = u; await im.decode(); const c = document.createElement("canvas"); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); return c; }
  const bm = await createImageBitmap(f), c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height; c.getContext("2d").drawImage(bm, 0, 0); return c;
}
async function savePicture(c, name, credit) {   // canvas -> PNG when see-through, JPEG when not
  const hole = hasHole(c); name = name.replace(/\.\w+$/, "") + (hole ? ".png" : ".jpg"); const small = sized(c, c.width, c.height, 1400), th = sized(c, c.width, c.height, 160);
  saveFile(name, await bytes(await toBlob(c, hole ? "image/png" : "image/jpeg", .94)), await bytes(await toBlob(small, hole ? "image/webp" : "image/jpeg", .88)), await bytes(await toBlob(th, "image/webp", .8)), credit).catch(() => {}); return { name, hole };
}
async function takeFiles(files, where) {   // where: "el" or a background number
  for (const f of files) { const base = "up_" + Date.now().toString(36) + "_" + safeName(f.name || "pasted");
    if (/^image\/gif/.test(f.type) || (/webp/.test(f.type) && where !== "el")) { const b = await bytes(f), c = await readPicture(f), n = base.replace(/\.\w+$/, "") + (/gif/.test(f.type) ? ".gif" : ".webp"); saveFile(n, b, b, await bytes(await toBlob(sized(c, c.width, c.height, 160), "image/webp", .8))).catch(() => {}); place(n, where); continue; }
    if (/^image\//.test(f.type) || /\.svg$/i.test(f.name || "")) { try { const r = await savePicture(await readPicture(f), base); place(r.name, r.hole ? "el" : where); } catch (e) { msg("Couldn't read " + f.name + ": " + e.message); } continue; }
    if (/^video\//.test(f.type)) { if (f.size > 90e6) { msg("Videos over 90 MB: trim it first"); continue; } const b = await bytes(f), n = base.replace(/\.\w+$/, "") + ".mp4"; saveFile(n, b, b, await videoThumb(f)).catch(() => {}); place(n, where); continue; }
    msg("I can take pictures, GIFs, SVG and video"); }
}
function place(name, where, more = {}) { const p = JSON.stringify({ name, credit: ED.clips?.[name]?.credit || "SYMBIOZE", ...more }); if (where === "el" || where == null) addElement(p, T); else replaceImage(where, p); }

// ---------------------------------------------------------------- links and pasting: Ctrl+V anywhere, or the box at the top of the Images panel
const isYT = u => (/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(u) || [])[1];
function takeLink(u) {
  u = u.trim(); let m; const yt = isYT(u); if (yt) { clipPicker({ id: yt, title: "YouTube", channel: "YouTube", short: /shorts\//.test(u) }); fetch("https://noembed.com/embed?url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + yt)).then(r => r.json()).then(j => { const e = $("ytov"); if (e && j.title) { e.querySelector("b").textContent = j.title; e._t = j; } }).catch(() => {}); return true; }
  if ((m = /giphy\.com\/(?:gifs|stickers|embed)\/(?:[\w-]*-)?(\w+)/.exec(u))) { gotUrl({ url: `https://media.giphy.com/media/${m[1]}/giphy.gif`, name: `giphy_${m[1]}.gif`, credit: "via Giphy", page: u }, true); return true; }
  if (/^https?:\/\/\S+\.(gif|jpe?g|png|webp)(\?\S*)?$/i.test(u)) { const n = safeName(u.split("/").pop().split("?")[0]); gotUrl({ url: u, name: n, credit: "found on " + new URL(u).hostname.replace(/^www\./, ""), page: u }, true); return true; }
  if (/^https?:\/\/\S+$/.test(u)) { getLink(u); return true; } return false;
}
async function getLink(u) {   // TikTok, Instagram, X, Reddit, Vimeo...: the laptop downloads the public post, no login used
  const host = new URL(u).hostname.replace(/^(www|vm|vt|m)\./, "").replace(/\.\w+$/, ""), name = `${safeName(host)}_${Date.now().toString(36)}.mp4`, card = dlCard("Getting a clip from " + host);
  try { const r = await laptopJob({ kind: "link", url: u, project: PROJ, name }, "Clip from " + host, card); const t = await (await gh(`git/trees/${ED.media.branch}?recursive=1`)).json(); for (const x of t.tree || []) TREE[x.path] = x.sha;
    change(() => { (ED.clips = ED.clips || {})[name] = { credit: r.credit || "found on " + host, title: r.title || u, url: u, a: 0, b: r.seconds, new: true }; }); NEWCLIP.add(name); buildLib(); card.done(true, "in Clips & images"); notify("Clip arrived", (r.title || host).slice(0, 60)); }
  catch (e) { card.done(false, e.message); notify("Clip failed", e.message); }
}
addEventListener("paste", e => { if (e.target.matches && e.target.matches("input, textarea")) return; const F = [...(e.clipboardData?.files || [])]; if (F.length) { e.preventDefault(); takeFiles(F, "el"); return; } const t = e.clipboardData?.getData("text") || ""; if (/^\s*https?:\/\//.test(t)) { e.preventDefault(); t.trim().split(/\s+/).forEach(takeLink); } });
function gotUrl(x, use) { URLS[x.name] = x.url; change(() => { if (!BIN().some(b => b.name === x.name)) BIN().unshift({ name: x.name, url: x.url, credit: x.credit || "" }); }, "Added"); if (use) addElement(JSON.stringify({ name: x.name, url: x.url, credit: x.credit }), T); if (SRCMODE === "reel") buildLib(); }

// ---------------------------------------------------------------- the wall, the real one, inside the studio. Tapping keeps the picture (as always) and also hands it to this reel
let WALL = null, WTO = LS.get("studio-wall-to", "bin");
function openWall(lib) {
  let o = $("wallov"); if (o) { o.style.display = "flex"; } else {
    o = document.createElement("div"); o.id = "wallov"; o.innerHTML = `<div class="dbar"><b>Wall</b><div class="seg"><button data-to="bin">Tap = put aside</button><button data-to="el">Tap = onto the picture</button><button data-to="bg">Tap = swap the selected background</button></div><span class="sp"></span><button id="wallX" class="big">Done</button></div><iframe src="${WALLURL}"></iframe><div id="wtray"></div>`; document.body.appendChild(o);
    $("wallX").onclick = () => { o.style.display = "none"; if (SRCMODE === "reel") buildLib(); }; const seg = () => o.querySelectorAll("[data-to]").forEach(b => { b.classList.toggle("on", b.dataset.to === WTO); b.onclick = () => { WTO = b.dataset.to; LS.set("studio-wall-to", WTO); seg(); }; }); seg();
    const f = o.querySelector("iframe"); f.onload = () => hookWall(f.contentWindow, lib); }
  if (WALL && lib) try { WALL.eval("openLib()"); } catch (e) {}
  tray();
}
const WALLURL = Q.get("wall") || "/wall-k7x/";
function hookWall(w, lib) {   // same address, so the studio can listen to the wall's own "keep" (feeds) and "pick" (library) without changing the wall
  WALL = w; w.__got = r => wallGot(JSON.parse(r));
  try { w.eval(`(() => { let seen = new Set(queue.map(x => x.img)); const s0 = save; save = function () { s0(); for (const x of queue) if (!seen.has(x.img)) { seen.add(x.img); __got(JSON.stringify({ img: x.img, credit: x.credit, page: x.page, src: x.src, title: x.title })); } };
    const p0 = libPick; libPick = function (e) { const was = LB.sel.indexOf(refOf(e)) >= 0; p0(e); if (!was) __got(JSON.stringify({ img: e.img, file: e.file, credit: creditLine(e) || e.credit, page: e.page, src: e.src, title: e.title })); }; })()`); if (lib) w.eval("openLib()"); }
  catch (e) { msg("The wall opened, but the studio couldn't listen to it: " + e.message); console.error(e); }
}
function wallGot(x) {
  const ext = (/\.(gif|png|webp|jpe?g)(\?|$)/i.exec(x.img) || [, "jpg"])[1].toLowerCase(), id = (/cloudfront\.net\/(\d+)\//.exec(x.img) || [])[1]; const o = { url: x.img, name: id ? `arena_${id}.${ext}` : safeName((x.src || "w").toLowerCase().replace(/\W/g, "") + "_" + x.img.split("?")[0].split("/").slice(-1)[0].replace(/\.\w+$/, "")) + "." + ext, credit: junkCredit(x.credit) ? "" : x.credit };
  const bg = WTO === "bg" && SEL?.kind === "bg"; gotUrl(o, WTO === "el"); if (bg) replaceImage(SEL.i, JSON.stringify(o)); tray();
}
function binTile(b) { const d = document.createElement("div"); d.className = "libv"; d.innerHTML = `<img draggable="true" loading="lazy"><i title="Remove">×</i>`; const im = d.firstChild, st = /cloudfront/.test(b.url || "") ? arenaStill(b.url) : b.url || THUMB[b.name]; im.src = st; im.title = b.credit || b.name; im.dataset.n = b.name; if (!THUMB[b.name]) THUMB[b.name] = st; const pay = JSON.stringify(b);
  im.ondragstart = e => e.dataTransfer.setData("text/studio-img", pay); im.onclick = () => SEL && SEL.kind === "bg" ? replaceImage(SEL.i, pay) : addElement(pay, T); if (/\.gif/i.test(b.url || "")) { im.onmouseenter = () => im.src = /cloudfront/.test(b.url) ? arenaSmall(b.url) : b.url; im.onmouseleave = () => im.src = st; }
  d.lastChild.onclick = () => { change(() => { ED.bin = BIN().filter(x => x.name !== b.name); }, "Taken out"); buildLib(); tray(); }; return d; }
function tray() { const t = $("wtray"); if (!t) return; t.innerHTML = BIN().length ? "" : `<span class="note">What you tap lands here.</span>`; BIN().slice(0, 40).forEach(b => t.appendChild(binTile(b))); }

// ---------------------------------------------------------------- GIF search (Giphy, needs its free key once; without a key: Are.na GIFs)
let GIFR = [], GIFQ = "";
async function gifSearch(q, more) { const key = LS.get("giphyKey", ""); GIFQ = q; if (!more) GIFR = [];
  if (!key) { const g = GIFONLY; GIFONLY = true; try { GIFR = (await searchArena(q || "gif")).filter(isGif); } finally { GIFONLY = g; } return; }
  const r = await fetch(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?api_key=${encodeURIComponent(key)}&limit=48&offset=${more ? GIFR.length : 0}${q ? "&q=" + encodeURIComponent(q) : ""}`), j = await r.json(); if (!r.ok) throw new Error(j.meta?.msg || "Giphy " + r.status);
  GIFR.push(...j.data.map(g => ({ img: g.images.original.url.split("?")[0], small: g.images.fixed_width_small?.url || g.images.fixed_width.url, file: `giphy_${g.id}.gif`, credit: (g.user?.display_name || g.username || "").trim() ? `${(g.user?.display_name || g.username).trim()} · Giphy` : "via Giphy", page: g.url }))); }
function gifPane() { const g = $("libgrid"), more = $("libmore"); g.innerHTML = ""; $("srchrow").style.display = ""; $("ytshorts").style.display = "none"; $("srch").placeholder = "search GIFs, Enter";
  GIFR.forEach(e => { const im = document.createElement("img"), pay = JSON.stringify({ name: e.file, url: e.img, credit: e.credit }); im.src = e.small || arenaSmall(e.img); im.loading = "lazy"; im.title = e.credit; im.ondragstart = ev => ev.dataTransfer.setData("text/studio-img", pay); im.onclick = () => gotUrl({ name: e.file, url: e.img, credit: e.credit }, true); g.appendChild(im); });
  more.innerHTML = LS.get("giphyKey", "") ? (GIFR.length ? `<button id="gfm">more</button>` : "") : `<div class="note">Showing Are.na GIFs. For all of Giphy, paste its free key once (developers.giphy.com, Create an App, API). It stays in this browser.</div><input id="gfk" type="password" placeholder="Giphy key, Enter" style="width:100%;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:5px 7px;color:inherit">`;
  if ($("gfm")) $("gfm").onclick = () => gifSearch(GIFQ, true).then(gifPane).catch(e => msg(e.message)); if ($("gfk")) $("gfk").onkeydown = e => { if (e.key === "Enter") { LS.set("giphyKey", e.target.value.trim()); gifSearch(GIFQ).then(gifPane).catch(er => msg("Giphy: " + er.message)); } }; }

// ---------------------------------------------------------------- hooking it all into the Images panel
(() => {
  const seg = $("imgsrc"), mk1 = (id, label, title) => { const b = document.createElement("button"); b.id = id; b.textContent = label; b.title = title; return b; }, wall = mk1("wallB", "Wall", "Your wall: feeds, search, boards"), lib = mk1("wlibB", "My library", "Your saved pictures, by theme, vibe, colour or words"), gif = mk1("gifB", "GIFs", "Search GIFs"), txt = mk1("txtB", "Text effect", "Any text effect, as something you can move");
  seg.prepend(wall, lib, gif, txt); seg.querySelector('[data-s="lib"]').style.display = "none"; seg.querySelector('[data-s="search"]').textContent = "Are.na"; $("gifonly").style.display = "none"; wall.className = "big"; wall.onclick = () => openWall(false); lib.onclick = () => openWall(true); txt.onclick = () => textElement();
  const link = document.createElement("div"); link.className = "row"; link.innerHTML = `<input type="text" id="lnk" placeholder="Paste a link: YouTube, TikTok, Instagram, GIF…"><button id="pick">File</button><input type="file" id="pickf" multiple hidden accept="image/*,video/*,.svg">`; seg.after(link);
  $("lnk").onkeydown = e => { if (e.key === "Enter" && e.target.value.trim()) { if (takeLink(e.target.value)) e.target.value = ""; else msg("That doesn't look like a link"); } }; $("lnk").onpaste = e => { const t = e.clipboardData.getData("text"); if (/^\s*https?:/.test(t)) { e.preventDefault(); takeLink(t); } }; $("pick").onclick = () => $("pickf").click(); $("pickf").onchange = e => { takeFiles([...e.target.files], "el"); e.target.value = ""; };
  const key0 = $("srch").onkeydown; $("srch").onkeydown = e => { if (SRCMODE !== "gif") return key0(e); if (e.key === "Enter") { $("libmore").textContent = "searching…"; gifSearch(e.target.value.trim()).then(gifPane).catch(er => { $("libmore").textContent = er.message; }); } };
  const tabs = () => seg.querySelectorAll("[data-s]").forEach(b => b.classList.toggle("on", b.dataset.s === SRCMODE)); gif.onclick = () => { SRCMODE = "gif"; tabs(); gif.classList.add("on"); gifPane(); if (!GIFR.length) gifSearch("").then(gifPane).catch(e => $("libmore").textContent = e.message); }; seg.addEventListener("click", e => { if (e.target !== gif) gif.classList.remove("on"); });
  const build0 = buildLib; buildLib = async function () { await build0(); const g = $("libgrid"); if (SRCMODE !== "reel") return; [...BIN()].reverse().forEach(b => g.prepend(binTile(b)));
    for (const n of Object.keys(LOCAL)) if (!g.querySelector(`[data-n="${n}"]`)) { const im = document.createElement("img"); im.src = THUMB[n] || LOCAL[n]; im.dataset.n = n; im.draggable = true; im.ondragstart = e => e.dataTransfer.setData("text/studio-img", JSON.stringify({ name: n, credit: ED.clips?.[n]?.credit })); im.onclick = () => SEL && SEL.kind === "bg" ? replaceImage(SEL.i, JSON.stringify({ name: n, credit: "SYMBIOZE" })) : place(n, "el"); g.prepend(im); }
    g.querySelectorAll("img[data-n]").forEach(im => { const f = im.onclick; im.onclick = e => SEL && SEL.kind === "bg" ? f && f(e) : addElement(JSON.stringify({ name: im.dataset.n, credit: ED.clips?.[im.dataset.n]?.credit || BIN().find(b => b.name === im.dataset.n)?.credit, url: BIN().find(b => b.name === im.dataset.n)?.url }), T); }); };
  dropFiles = async (files, i, side) => { if (side === "el" || i < 0) return takeFiles([...files], "el"); if (side && side !== "el") { insertImage(i, side, ED.bg[i].src); i = SEL.i; } return takeFiles([...files], i); };
  const url0 = imgURL; URLHOOK = n => LOCAL[n] || null; const clip0 = getClip; getClip = (e, A, B) => { const j = $("ytov")?._t; if (e.title === "YouTube" && j) { e.title = j.title; e.channel = j.author_name; } return clip0(e, A, B); };
  cv.addEventListener("drop", e => { if (e.dataTransfer.files.length && !e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); takeFiles([...e.dataTransfer.files], "el"); } }, true);
})();
