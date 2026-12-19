// SYMBIOZE cam: calibration and snapshots, so the camera models are built from what this phone really does.
// "Calibrate" (about 2 minutes, phone still on a table) measures:
//   - the phone, its GPU and which video encoders it has
//   - every lens Chrome can open: capabilities, settings, a raw frame
//   - the exposure response: exposure compensation steps, and manual shutter / ISO steps if offered; for each step the
//     settings the camera reports back AND what the picture actually did (so ignored settings show up)
//   - sensor noise: 24 frames of a native-resolution crop, noise per brightness level, and how much the phone smooths it
//   - zoom: each zoom step asked for, the zoom actually measured from the picture, and how long it took to apply
//   - speed: milliseconds per frame for every camera preset at 1080p and at preview size, and a real encode test
// "Send snapshot" sends the raw frame and the processed frame of this moment, settings and the recent exposure log.
// Results go to the private clip-fetch repo (cam-calib/<time>/) with the GitHub key the wall app already saved on this
// phone. Without a key, one file is downloaded instead.
"use strict";
const CALIB = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const nextFrame = () => new Promise(r => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(() => r()) : requestAnimationFrame(() => r()));
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  let ui = null, cancelled = false;

  function panel(title) {
    ui = document.createElement("div");
    ui.style.cssText = "position:fixed;left:10px;right:10px;top:30%;z-index:20;background:#000e;border:1px solid #0f0;padding:14px;font:600 14px system-ui;color:#fff";
    ui.innerHTML = `<div style="color:#0f0;margin-bottom:8px">${title}</div><div id="cbTxt" style="min-height:36px"></div>
      <div style="height:8px;background:#222;margin:10px 0"><div id="cbBar" style="height:100%;width:0;background:#0f0;transition:width .3s"></div></div>
      <div id="cbEta" style="font-size:12px;opacity:.7"></div><button id="cbX" style="margin-top:10px">Cancel</button>`;
    document.body.appendChild(ui); ui.querySelector("#cbX").onclick = () => { cancelled = true; };
  }
  const T0 = { t: 0, total: 0 };
  function step(frac, text) {
    if (cancelled) throw new Error("cancelled");
    ui.querySelector("#cbTxt").textContent = text; ui.querySelector("#cbBar").style.width = Math.round(frac * 100) + "%";
    const el = (performance.now() - T0.t) / 1000, left = frac > .02 ? Math.max(0, el / frac - el) : T0.total;
    ui.querySelector("#cbEta").textContent = `${Math.round(el)} s in, about ${Math.round(left)} s left`;
  }
  const done = t => { if (!ui) return; ui.querySelector("#cbTxt").textContent = t; ui.querySelector("#cbBar").style.width = "100%"; ui.querySelector("#cbEta").textContent = ""; ui.querySelector("#cbX").textContent = "Close"; ui.querySelector("#cbX").onclick = () => { ui.remove(); ui = null; }; };

  // ---------- reading pictures on the CPU ----------
  function draw(src, w, h, sx, sy, sw, sh) {
    const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
    const vw = src.videoWidth || src.width, vh = src.videoHeight || src.height;
    x.drawImage(src, sx ?? 0, sy ?? 0, sw ?? vw, sh ?? vh, 0, 0, w, h); return { c, x };
  }
  function luma(src, w = 80, h = 45) {   // brightness grid as the camera encoded it (0..255)
    const { x } = draw(src, w, h), d = x.getImageData(0, 0, w, h).data, L = new Uint8Array(w * h); let clip = 0;
    for (let i = 0; i < L.length; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; L[i] = Math.round(.2126 * r + .7152 * g + .0722 * b); if (Math.max(r, g, b) >= 252) clip++; }
    return { L, clip: clip / L.length };
  }
  function stats({ L, clip }) {
    const s = Array.from(L).sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    let m = 0, lg = 0; for (const v of L) { m += v; lg += Math.log2(Math.pow(v / 255, 2.2) + 1e-4); }
    return { mean: +(m / L.length).toFixed(2), geoLin: +Math.pow(2, lg / L.length).toFixed(5), p03: q(.03), p50: q(.5), p97: q(.97), clip: +clip.toFixed(4) };
  }
  const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const blobB64 = async b => b64(new Uint8Array(await b.arrayBuffer()));
  async function jpeg(src, w, h, q = .92, crop) { const { c } = crop ? draw(src, w, h, ...crop) : draw(src, w, h); return blobB64(await c.convertToBlob({ type: "image/jpeg", quality: q })); }
  async function png(src, w, h, crop) { const { c } = draw(src, w, h, ...crop); return blobB64(await c.convertToBlob({ type: "image/png" })); }
  const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const SETK = ["deviceId", "width", "height", "frameRate", "aspectRatio", "facingMode", "resizeMode", "zoom", "exposureMode", "exposureCompensation", "exposureTime", "iso", "focusMode", "focusDistance", "whiteBalanceMode", "colorTemperature", "torch", "brightness", "contrast", "saturation", "sharpness", "pointsOfInterest"];
  const settings = () => { const s = track.getSettings(); const o = pick(s, SETK); delete o.deviceId; return o; };
  const capsOf = t => { const c = t.getCapabilities ? t.getCapabilities() : {}; const o = { ...c }; delete o.deviceId; delete o.groupId; return o; };

  // ---------- the phone ----------
  async function env() {
    const gl = E.gl, dbg = gl.getExtension("WEBGL_debug_renderer_info");
    let ua = {}; try { ua = await navigator.userAgentData.getHighEntropyValues(["model", "platformVersion", "fullVersionList"]); } catch (e) {}
    const enc = {};
    if (window.VideoEncoder) for (const [w, h] of [[1920, 1080], [3840, 2160]]) for (const fps of [30, 60]) for (const codec of ["avc1.640034", "avc1.640033", "hvc1.1.6.L153.B0"]) {
      try { const s = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, framerate: fps, bitrate: 2e7, hardwareAcceleration: "prefer-hardware" }); enc[`${codec} ${w}x${h}@${fps} hw`] = s.supported; } catch (e) { enc[`${codec} ${w}x${h}@${fps} hw`] = "error"; }
    }
    return { when: new Date().toISOString(), ua: navigator.userAgent, model: ua.model, android: ua.platformVersion, browser: (ua.fullVersionList || []).map(b => b.brand + " " + b.version).join(", "),
      screen: [screen.width, screen.height, devicePixelRatio], cores: navigator.hardwareConcurrency, memGB: navigator.deviceMemory,
      gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      gpuExt: gl.getSupportedExtensions(), encoders: enc, webcodecs: !!window.VideoEncoder, trackProcessor: !!window.MediaStreamTrackProcessor,
      app: { preset: S.preset, q: S.q, fps: S.fps, aspect: S.aspect, auto: S.auto, preview: PREV.long } };
  }

  // ---------- lenses ----------
  async function lenses(files, base, frac0, frac1) {
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput"), out = [];
    stream.getTracks().forEach(t => t.stop());
    for (let i = 0; i < devs.length; i++) {
      step(frac0 + (frac1 - frac0) * i / devs.length, `Lens ${i + 1} of ${devs.length}: reading what Chrome allows`);
      const d = devs[i], rec = { index: i, label: d.label, app: (S.lensInfo || {})[d.deviceId] ? pick(S.lensInfo[d.deviceId], ["name", "z", "facing", "conf"]) : null };
      try {
        const st = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: d.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        const v = document.createElement("video"); v.playsInline = true; v.muted = true; v.srcObject = st; await v.play(); await sleep(1100);
        const t = st.getVideoTracks()[0]; rec.caps = capsOf(t); rec.settings = pick(t.getSettings(), SETK); delete rec.settings.deviceId;
        try { const ic = new ImageCapture(t), pc = await ic.getPhotoCapabilities(); rec.photo = { imageWidth: pc.imageWidth, imageHeight: pc.imageHeight, fillLightMode: pc.fillLightMode, redEyeReduction: pc.redEyeReduction }; } catch (e) { rec.photo = "n/a: " + e.message; }
        files.push({ path: `${base}/lens${i}.jpg`, b64: await jpeg(v, v.videoWidth, v.videoHeight, .9) }); rec.frame = `lens${i}.jpg`;
        st.getTracks().forEach(x => x.stop());
      } catch (e) { rec.error = e.message; }
      out.push(rec);
    }
    await startCamera(); await sleep(1200);
    return out;
  }

  // ---------- exposure: what each setting really does to the picture ----------
  async function exposure(frac0, frac1) {
    const c = capsOf(track), out = { caps: pick(c, ["exposureMode", "exposureCompensation", "exposureTime", "iso", "whiteBalanceMode", "colorTemperature"]), auto: settings(), comp: [], shutter: [], iso: [] };
    const plan = [];
    if (c.exposureCompensation) { const lo = c.exposureCompensation.min, hi = c.exposureCompensation.max; for (let k = 0; k <= 8; k++) plan.push(["comp", +(lo + (hi - lo) * k / 8).toFixed(2)]); }
    const manual = (c.exposureMode || []).includes("manual");
    const t0 = out.auto.exposureTime, i0 = out.auto.iso;
    if (manual && c.exposureTime && t0) for (const f of [1 / 8, 1 / 4, 1 / 2, 1, 2, 4]) plan.push(["shutter", Math.min(c.exposureTime.max, Math.max(c.exposureTime.min, t0 * f))]);
    if (manual && c.iso && i0) for (const f of [1 / 4, 1 / 2, 1, 2, 4]) plan.push(["iso", Math.round(Math.min(c.iso.max, Math.max(c.iso.min, i0 * f)))]);
    for (let k = 0; k < plan.length; k++) {
      const [kind, val] = plan[k];
      step(frac0 + (frac1 - frac0) * k / Math.max(1, plan.length), `Exposure test ${k + 1} of ${plan.length}: ${kind} ${kind === "shutter" ? fmt("exposureTime", val) : val}. Keep the phone still`);
      const a = kind === "comp" ? { exposureMode: "continuous", exposureCompensation: val } : kind === "shutter" ? { exposureMode: "manual", exposureTime: val, ...(i0 ? { iso: i0 } : {}) } : { exposureMode: "manual", iso: val, ...(t0 ? { exposureTime: t0 } : {}) };
      let err = null; const tA = performance.now();
      await track.applyConstraints({ advanced: [a] }).catch(e => err = e.message);
      await sleep(1000); await nextFrame();
      const lm = luma(video);
      out[kind].push({ asked: val, error: err, reported: settings(), picture: stats(lm), luma80x45: b64(lm.L), ms: Math.round(performance.now() - tA) });
    }
    await track.applyConstraints({ advanced: [{ exposureMode: "continuous", ...(c.exposureCompensation ? { exposureCompensation: 0 } : {}) }] }).catch(() => {});
    await sleep(800);
    return out;
  }

  // ---------- noise: same pixels over 24 frames ----------
  async function noise(files, base, frac0, frac1) {
    const c = capsOf(track), out = { locked: false };
    const vw = video.videoWidth, vh = video.videoHeight, N = 96, crop = [(vw - N) >> 1, (vh - N) >> 1, N, N], F = 24;
    // lock a manual exposure that puts the centre crop mid-grey (the auto values the phone reports are not reliable)
    if ((c.exposureMode || []).includes("manual") && c.exposureTime) {
      let t = 100, iso = c.iso ? Math.min(c.iso.max, Math.max(c.iso.min, 200)) : undefined;
      for (let i = 0; i < 7; i++) {
        await track.applyConstraints({ advanced: [{ exposureMode: "manual", exposureTime: t, ...(iso ? { iso } : {}) }] }).catch(() => {}); await sleep(600); await nextFrame();
        const { x } = draw(video, N, N, ...crop), d = x.getImageData(0, 0, N, N).data; let m = 0; for (let k = 1; k < d.length; k += 4) m += d[k]; m /= N * N;
        out.lockMean = Math.round(m); if (m > 90 && m < 150) { out.locked = true; break; }
        t = Math.min(c.exposureTime.max, Math.max(c.exposureTime.min, t * Math.pow(120 / Math.max(m, 4), 1.6)));
      }
    }
    out.settings = settings();
    const sum = new Float64Array(N * N * 3), sq = new Float64Array(N * N * 3); let lastD = null;
    for (let f = 0; f < F; f++) {
      step(frac0 + (frac1 - frac0) * f / F, `Noise: frame ${f + 1} of ${F}. Keep the phone still`);
      await nextFrame(); const { x } = draw(video, N, N, ...crop), d = x.getImageData(0, 0, N, N).data; lastD = d;
      for (let i = 0, k = 0; i < N * N; i++) for (let ch = 0; ch < 3; ch++, k++) { const v = d[i * 4 + ch]; sum[k] += v; sq[k] += v * v; }
    }
    const bins = Array.from({ length: 16 }, () => [[0, 0], [0, 0], [0, 0]]); let ac = 0, av = 0;
    for (let i = 0, k = 0; i < N * N; i++) for (let ch = 0; ch < 3; ch++, k++) { const m = sum[k] / F, v = Math.max(0, sq[k] / F - m * m), b = bins[Math.min(15, m >> 4)][ch]; b[0] += Math.sqrt(v); b[1]++; }
    // spatial correlation of the noise in the last frame (high = the phone smoothed it; ~0 = raw-ish grain)
    for (let y = 0; y < N; y++) for (let x2 = 0; x2 < N - 1; x2++) { const i = y * N + x2, r0 = lastD[i * 4 + 1] - sum[i * 3 + 1] / F, r1 = lastD[(i + 1) * 4 + 1] - sum[(i + 1) * 3 + 1] / F; ac += r0 * r1; av += r0 * r0; }
    out.stdByLevel = bins.map((b, i) => ({ level: i * 16 + 8, r: b[0][1] ? +(b[0][0] / b[0][1]).toFixed(2) : null, g: b[1][1] ? +(b[1][0] / b[1][1]).toFixed(2) : null, b: b[2][1] ? +(b[2][0] / b[2][1]).toFixed(2) : null, n: b[1][1] }));
    out.lag1corr = +(ac / (av || 1)).toFixed(3); out.crop = crop;
    files.push({ path: `${base}/noise96.png`, b64: await png(video, N, N, crop) });
    files.push({ path: `${base}/native512.png`, b64: await png(video, 512, 512, [(vw - 512) >> 1, (vh - 512) >> 1, 512, 512]) });   // 1:1 pixels: shows sharpening and smoothing
    await track.applyConstraints({ advanced: [{ exposureMode: "continuous" }] }).catch(() => {});
    return out;
  }

  // ---------- zoom ----------
  async function zoom(frac0, frac1) {
    const c = capsOf(track); if (!c.zoom) return { available: false };
    const z0 = c.zoom.min, zs = [z0]; for (const z of [1.5, 2, 3, 4, 6, 8, 10]) if (z * z0 <= c.zoom.max && z > 1) zs.push(+(z * z0).toFixed(2)); if (zs[zs.length - 1] < c.zoom.max) zs.push(c.zoom.max);
    await track.applyConstraints({ advanced: [{ zoom: z0 }] }).catch(() => {}); await sleep(900);
    const G0 = gray(video), out = { available: true, range: c.zoom, steps: [] };
    for (let k = 0; k < zs.length; k++) {
      step(frac0 + (frac1 - frac0) * k / zs.length, `Zoom ${zs[k]}x: measuring the real zoom and how fast it applies`);
      const before = gray(video), tA = performance.now(); let err = null, lat = null;
      await track.applyConstraints({ advanced: [{ zoom: zs[k] }] }).catch(e => err = e.message);
      while (performance.now() - tA < 1500) { await nextFrame(); const g = gray(video); if (ncc(before.g, g.g) < .97) { lat = Math.round(performance.now() - tA); break; } }
      await sleep(500); const r = relZoom(G0, gray(video));
      out.steps.push({ asked: zs[k], reported: track.getSettings().zoom, measured: +r.z.toFixed(2), conf: +r.conf.toFixed(2), latencyMs: k ? lat : 0, error: err });
    }
    await track.applyConstraints({ advanced: [{ zoom: z0 }] }).catch(() => {});
    return out;
  }

  // ---------- speed ----------
  function px1() { const p = new Uint8Array(4); E.gl.readPixels(0, 0, 1, 1, E.gl.RGBA, E.gl.UNSIGNED_BYTE, p); }   // waits for the GPU
  async function speed(frac0, frac1) {
    const keepKit = JSON.stringify(S.kit), keepPreset = S.preset, names = Object.keys(OPT.CAMS), out = { presets: {}, encode: null };
    const [fw, fh] = outSize(true), pw = Math.round(fw * PREV.long / Math.max(fw, fh) / 2) * 2, ph = Math.round(fh * PREV.long / Math.max(fw, fh) / 2) * 2;
    out.sizes = { full: [fw, fh], preview: [pw, ph] };
    importing = true;
    try {
      for (let k = 0; k < names.length; k++) {
        step(frac0 + (frac1 - frac0) * .8 * k / names.length, `Speed: ${names[k]}`);
        KIT.load(names[k]); const r = {};
        for (const [nm, w, h] of [["full", fw, fh], ["preview", pw, ph]]) {
          const ts = [];
          for (let i = 0; i < 9; i++) { await nextFrame(); const t = performance.now(); filter(video, w, h, t / 1000); px1(); ts.push(performance.now() - t); }
          ts.splice(0, 2); ts.sort((a, b) => a - b); r[nm + "Ms"] = +ts[ts.length >> 1].toFixed(1);
        }
        out.presets[names[k]] = r;
      }
      // a real encode: render + hand to the hardware encoder, as a recording does
      step(frac0 + (frac1 - frac0) * .85, "Speed: recording test (3 s, nothing saved)");
      KIT.load(keepPreset); S.kit = JSON.parse(keepKit);
      if (window.VideoEncoder) {
        let chunks = 0, maxQ = 0, encErr = null, cfg = null;
        for (const codec of ["avc1.640034", "avc1.640033", "avc1.4d0034", "avc1.42003e"]) for (const hardwareAcceleration of ["prefer-hardware", "no-preference"]) {
          if (cfg) break; const c2 = { codec, width: fw, height: fh, bitrate: 2e7, framerate: 30, hardwareAcceleration, latencyMode: "realtime" };
          try { if ((await VideoEncoder.isConfigSupported(c2)).supported) cfg = c2; } catch (e) {} }
        if (!cfg) { out.encode = { error: "no H.264 encoder for " + fw + "x" + fh }; return out; }
        const enc = new VideoEncoder({ output: () => chunks++, error: e => encErr = e.message }); enc.configure(cfg);
        const t0 = performance.now(); let n = 0, dropped = 0;
        while (performance.now() - t0 < 3000) {
          await nextFrame(); if (enc.state === "closed") break; filter(video, fw, fh, performance.now() / 1000);
          maxQ = Math.max(maxQ, enc.encodeQueueSize); if (enc.encodeQueueSize > 3) { dropped++; continue; }
          const f = new VideoFrame(cv, { timestamp: Math.round((performance.now() - t0) * 1000) }); enc.encode(f); f.close(); n++;
        }
        if (enc.state !== "closed") { await enc.flush().catch(() => {}); enc.close(); }
        out.encode = { preset: keepPreset, codec: cfg.codec, hw: cfg.hardwareAcceleration, error: encErr, size: [fw, fh], seconds: 3, framesEncoded: n, droppedBusy: dropped, fps: +(n / 3).toFixed(1), maxQueue: maxQ, chunks };
      }
    } finally { importing = false; S.preset = keepPreset; S.kit = JSON.parse(keepKit); save(); renderKit(); }
    return out;
  }

  // ---------- sending ----------
  async function send(base, files, report) {
    files.push({ path: `${base}/report.json`, b64: b64(new TextEncoder().encode(JSON.stringify(report, null, 1))) });
    const tok = lsGet("tok", ""), repo = lsGet("repo", "Pogaldock/clip-fetch");
    if (tok) {
      for (let i = 0; i < files.length; i++) {
        if (ui) step(.96 + .04 * i / files.length, `Uploading ${i + 1} of ${files.length} to your clip-fetch repo`);
        const r = await fetch(`https://api.github.com/repos/${repo}/contents/${files[i].path}`, { method: "PUT",
          headers: { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json" }, body: JSON.stringify({ message: "cam: " + base, content: files[i].b64 }) });
        if (!r.ok) throw new Error(`upload failed (${r.status}) on ${files[i].path}`);
      }
      return "uploaded";
    }
    // no key on this phone: one file with everything inside, to send in the chat
    const all = { report, files: files.filter(f => !f.path.endsWith("report.json")).map(f => ({ path: f.path, b64: f.b64 })) };
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(all)], { type: "application/json" })); a.download = base.replace(/\//g, "_") + ".json"; a.click();
    return "downloaded";
  }
  const appLog = () => ({ meter: METER.log.slice(-120), recordings: lsGet("camlog", []), fps: (window.FPSLOG || []).slice(-120) });

  async function run() {
    if (rec) return msg("Stop recording first");
    cancelled = false; T0.t = performance.now(); T0.total = 130;
    const base = "cam-calib/" + stamp(), files = [], report = {};
    panel("Calibrating your camera");
    try {
      step(0, "Put the phone down, pointing at a still scene with a bright window or lamp and some shadow. Starting in 5 s");
      await sleep(5000);
      step(.02, "Reading the phone, GPU and encoders"); report.env = await env();
      report.current = { caps: capsOf(track), settings: settings() };
      step(.05, "Raw frames (no effect)");
      files.push({ path: `${base}/raw1080.jpg`, b64: await jpeg(video, video.videoWidth, video.videoHeight, .95) });
      await track.applyConstraints({ width: { ideal: 3840 }, height: { ideal: 2160 } }).catch(() => {}); await sleep(1200); await nextFrame();
      report.current.settings4k = settings();
      files.push({ path: `${base}/raw4k.jpg`, b64: await jpeg(video, video.videoWidth, video.videoHeight, .95) });
      await track.applyConstraints({ width: { ideal: 1920 }, height: { ideal: 1080 } }).catch(() => {}); await sleep(900);
      report.exposure = await exposure(.08, .40);
      report.noise = await noise(files, base, .40, .55);
      report.zoom = await zoom(.55, .65);
      report.speed = await speed(.65, .85);
      report.lenses = await lenses(files, base, .85, .95);
      report.log = appLog();
      const how = await send(base, files, report);
      done(how === "uploaded" ? "Done. Sent to your clip-fetch repo. Tell Claude: calibration sent." : "Done. No GitHub key on this phone, so a file was downloaded: send it in the chat.");
    } catch (e) {
      try { await track.applyConstraints({ advanced: [{ exposureMode: "continuous" }] }); } catch (x) {}
      if (!stream || !stream.active) await startCamera().catch(() => {});
      importing = false;
      done(e.message === "cancelled" ? "Cancelled." : "Stopped: " + e.message);
    }
  }

  // one moment: raw frame + processed frame + settings + recent logs
  async function snapshot() {
    const base = "cam-calib/snap-" + stamp(), files = [];
    msg("Sending snapshot…", 8000);
    try {
      const bm = await createImageBitmap(video);
      files.push({ path: `${base}/raw.jpg`, b64: await jpeg(bm, bm.width, bm.height, .95) });
      const [cw, ch] = cropDims(bm.width, bm.height); filter(bm, Math.round(cw / 2) * 2, Math.round(ch / 2) * 2, performance.now() / 1000);
      files.push({ path: `${base}/processed.jpg`, b64: await blobB64(await new Promise(r => cv.toBlob(r, "image/jpeg", .95))) });
      const report = { env: { when: new Date().toISOString(), ua: navigator.userAgent }, app: { preset: S.preset, kit: S.kit, amount: S.amount, aspect: S.aspect, zoom: Z.target, ev: METER.ev, gain: METER.gain, stats: METER.stats },
        caps: capsOf(track), settings: settings(), log: appLog() };
      const how = await send(base, files, report);
      msg(how === "uploaded" ? "Snapshot sent to clip-fetch" : "No GitHub key: snapshot downloaded", 4000);
    } catch (e) { msg("Snapshot failed: " + e.message, 5000); }
  }
  // Lens test: for each back camera Chrome can open, zoom 1/2/3/5/8x and measure, at native pixels, how sharp the centre is
  // and how big the picture is. A logical camera that switches to the real 3x / 5x telephoto shows a jump in sharpness at
  // that zoom instead of the steady softening of a digital crop.
  async function lensTest() {
    if (rec) return msg("Stop recording first");
    cancelled = false; T0.t = performance.now(); T0.total = 60;
    const base = "cam-calib/lens-" + stamp(), files = [], out = [];
    panel("Lens test");
    try {
      step(0, "Point at something detailed (text, leaves, a brick wall) 2+ metres away and keep still. Starting in 4 s"); await sleep(4000);
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput");
      stream.getTracks().forEach(t => t.stop());
      for (let i = 0; i < devs.length; i++) {
        const d = devs[i]; let st = null, err = null;
        for (let tries = 0; tries < 3 && !st; tries++) {   // the phone needs a moment to release the previous sensor
          await sleep(1500);
          try { st = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: d.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch (e) { err = e.message; } }
        if (!st) { out.push({ label: d.label, error: err }); continue; }
        const t = st.getVideoTracks()[0]; if (/front/i.test(d.label) || t.getSettings().facingMode === "user") { st.getTracks().forEach(x => x.stop()); continue; }
        const v = document.createElement("video"); v.playsInline = true; v.muted = true; v.srcObject = st; await v.play(); await sleep(900);
        const c = t.getCapabilities ? t.getCapabilities() : {}, rec2 = { label: d.label, caps: { zoom: c.zoom, focusDistance: c.focusDistance, width: c.width, height: c.height }, steps: [] };
        const G0 = gray(v), one = await createImageBitmap(v);   // the 1x frame, for the digital-crop comparison
        for (const z of [1, 2, 3, 4, 5, 6, 8]) {
          if (c.zoom && (z < c.zoom.min || z > c.zoom.max)) continue;
          step((i + z / 8) / devs.length, `${d.label}: zoom ${z}x`);
          if (c.zoom) await t.applyConstraints({ advanced: [{ zoom: z }] }).catch(() => {});
          await sleep(1100);
          const vw = v.videoWidth, vh = v.videoHeight, N = 256, { x } = draw(v, N, N, (vw - N) >> 1, (vh - N) >> 1, N, N), px = x.getImageData(0, 0, N, N).data;
          const sharp = q => { let a = 0; for (let yy = 1; yy < N - 1; yy++) for (let xx = 1; xx < N - 1; xx++) { const k = (yy * N + xx) * 4 + 1; const l = 4 * q[k] - q[k - 4] - q[k + 4] - q[k - N * 4] - q[k + N * 4]; a += l * l; } return a / ((N - 2) * (N - 2)); };
          let lap = sharp(px) * (N - 2) * (N - 2), m = 0; for (let k = 1; k < px.length; k += 4) m += px[k];
          // the same area taken from the 1x frame and enlarged digitally: what a pure crop would look like
          const cw = N / z, dig = draw(one, N, N, (one.width - cw) / 2, (one.height - cw) / 2, cw, cw).x.getImageData(0, 0, N, N).data, sd = sharp(dig);
          const r = relZoom(G0, gray(v));
          rec2.steps.push({ zoom: z, measuredZoom: +r.z.toFixed(2), conf: +r.conf.toFixed(2), sharpness: Math.round(lap / ((N - 2) * (N - 2))), digitalCrop: Math.round(sd), detailGain: +((lap / ((N - 2) * (N - 2))) / Math.max(sd, .01)).toFixed(2), mean: Math.round(m / (N * N)), size: [vw, vh] });
          files.push({ path: `${base}/dev${i}_z${z}.png`, b64: await png(v, N, N, [(vw - N) >> 1, (vh - N) >> 1, N, N]) });
        }
        st.getTracks().forEach(x => x.stop()); out.push(rec2);
      }
      await startCamera();
      const how = await send(base, files, { when: new Date().toISOString(), lenses: out });
      done(how === "uploaded" ? "Done. Lens test sent. Tell Claude: lens test sent." : "Done. No GitHub key here, so a file was downloaded: send it in the chat.");
    } catch (e) { if (!stream || !stream.active) await startCamera().catch(() => {}); done(e.message === "cancelled" ? "Cancelled." : "Stopped: " + e.message); }
  }
  return { run, snapshot, lensTest };
})();
