// SYMBIOZE cam: software light meter and auto exposure.
// Every other frame, the raw camera picture (before any effect) is shrunk on the GPU to 32x18 cells and read back without
// stalling (pixel buffer + fence, read a frame later). From it: the scene's average brightness in linear light (geometric
// mean, centre-weighted or around the tapped spot), the bright end (97th percentile) and how much is clipped.
// The exposure is then set in software, as a gain on linear light: it works whatever the phone's own auto exposure does
// or ignores, and it never depends on the sensor honouring exposure compensation.
"use strict";
const METER = (() => {
  const W = 32, H = 18;
  let gl = null, rtA = null, T8 = null, pbo = null, fence = null, n = 0, lastT = 0;
  const M = { gain: 1, ev: 0, lock: false, spot: null, stats: null, log: [] };

  function init(E) {
    gl = E.gl; rtA = E.rt(128, 72);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); E.params(gl.TEXTURE_2D, true);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    T8 = { tex, fb, w: W, h: H };
    pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 4, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }

  // pass 1: frame -> 128x72, 9 taps per cell. r = brightness (as the camera encoded it), g = 1 where a channel is clipped
  const P1 = `void main(){ vec3 s=vec3(0.); float c=0.; vec2 d=1./vec2(128.,72.)/3.;
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 x=texture(uA,vUv+vec2(i,j)*d).rgb; s+=x; c+=step(.985,max(x.r,max(x.g,x.b))); }
    s/=9.; o=vec4(dot(s,vec3(.2126,.7152,.0722)),c/9.,0.,1.); }`;
  // pass 2: 128x72 -> 32x18, exact 4x4 average (4 bilinear taps)
  const P2 = `void main(){ vec2 d=1./vec2(128.,72.); vec4 s=texture(uA,vUv+vec2(-d.x,-d.y))+texture(uA,vUv+vec2(d.x,-d.y))+texture(uA,vUv+vec2(-d.x,d.y))+texture(uA,vUv+vec2(d.x,d.y)); o=s*.25; }`;

  function collect() {
    if (!fence) return;
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(fence); fence = null;
    const px = new Uint8Array(W * H * 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    analyse(px);
  }
  // called with the cropped raw frame, every frame
  function sample(E, src) {
    if (!gl) init(E);
    collect(); n++;
    if (fence || n % 2) return;
    E.run(P1, { uA: src }, rtA); E.run(P2, { uA: rtA }, T8);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T8.fb); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }

  // the camera's picture is display-encoded; ~2.2 power gets back to (roughly) linear light. Replaced by the measured
  // response curve once the calibration has one (M.curve: 256 entries, display value -> linear).
  const toLin = v => M.curve ? M.curve[Math.min(255, Math.round(v * 255))] : Math.pow(v, 2.2);
  function analyse(px) {
    const lums = new Float32Array(W * H); let sw = 0, sl = 0, clip = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4, lin = toLin(px[k] / 255) + 1e-4; lums[j * W + i] = lin; clip += px[k + 1] / 255;
      const x = (i + .5) / W, y = 1 - (j + .5) / H;   // row 0 is the bottom of the picture
      let w = Math.exp(-((x - .5) ** 2 + (y - .5) ** 2) / (2 * .28 * .28)) + .15;     // centre-weighted
      if (M.spot) w = w * .2 + 3 * Math.exp(-(((x - M.spot.x) * 1.78) ** 2 + (y - M.spot.y) ** 2) / (2 * .09 * .09));  // tapped spot
      sw += w; sl += w * Math.log2(lin);
    }
    const s = Array.from(lums).sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    M.stats = { geo: Math.pow(2, sl / sw), p50: q(.5), p97: q(.97), clip: clip / (W * H) };
  }

  // the gain for this frame (smoothed). Target: the metered average lands on mid grey (0.16 linear) shifted by the EV dial.
  function update() {
    const now = performance.now(), dt = Math.min(.1, (now - (lastT || now)) / 1000); lastT = now;
    if (M.lock) return M.gain;
    // phone mode: the phone's own auto exposure decides (as in the Samsung camera). The picture arrives darker by the headroom
    // (M.room stops, for highlight energy) and by nothing else; the gain undoes exactly that, plus any EV past the sensor's range.
    if (M.hw) {
      const want = Math.pow(2, -M.room + (M.evSoft || 0)), cur = Math.log2(M.gain), d = Math.log2(want) - cur;
      M.gain = Math.pow(2, cur + d * (1 - Math.exp(-dt / .22)));   // ~ the time the sensor takes to apply a change
      return M.gain;
    }
    if (!M.stats) return M.gain;
    let want = .16 * Math.pow(2, M.ev) / M.stats.geo;
    // highlight protection: when much of the picture would land far past white, hold back half of the excess
    const hi = M.stats.p97 * want; if (hi > 3) want *= Math.sqrt(3 / hi);
    want = Math.min(16, Math.max(1 / 16, want));
    const cur = Math.log2(M.gain), d = Math.log2(want) - cur;
    if (Math.abs(d) > .06) M.gain = Math.pow(2, cur + d * (1 - Math.exp(-dt / (Math.abs(d) > 1 ? .1 : .3))));   // fast for big changes, calm for small ones
    if (now - (M.logT || 0) > 500) { M.logT = now; M.log.push([Math.round(now), +M.gain.toFixed(3), +M.stats.geo.toFixed(4), +M.stats.p97.toFixed(3), +M.stats.clip.toFixed(3)]); if (M.log.length > 240) M.log.shift(); }
    return M.gain;
  }
  return Object.assign(M, { sample, update, toLin });
})();
