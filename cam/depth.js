// Live depth from the camera picture: Depth Anything V2 (small) running on the phone's GPU through transformers.js (WebGPU,
// falling back to WASM). It reads a small copy of the frame, and whenever an estimate finishes the next one starts, so the
// depth map trails the picture by a frame or two. optics.js uses it for physical depth of field and for flash fall-off.
// The model (~50 MB) downloads once, the first time a camera needs depth; the browser keeps it after that.
"use strict";
const DEPTH = (() => {
  let pipe = null, loading = null, busy = false, tex = null, ready = false, status = "off", last = null;
  const small = document.createElement("canvas"); small.width = 252; small.height = 252;
  async function load() {
    if (pipe || loading) return loading;
    status = "loading depth model…";
    loading = (async () => {
      const T = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.3");
      const opts = navigator.gpu ? { device: "webgpu", dtype: "fp16" } : { dtype: "q8" };
      try { pipe = await T.pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", opts); }
      catch (e) { pipe = await T.pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { dtype: "q8" }); }
      DEPTH.RawImage = T.RawImage; status = navigator.gpu ? "depth on GPU" : "depth on CPU (slow)";
    })();
    return loading;
  }
  // feed a frame (video, canvas or bitmap); returns immediately, the estimate lands on the GPU texture when done
  function update(E, src, cr = [0, 0, 1, 1]) {   // cr: the crop (format) as a uv rect, so depth lines up with the picture
    if (!pipe) { load().catch(e => { status = "depth failed: " + e.message; }); return; }
    if (busy) return; busy = true;
    const sw0 = src.videoWidth || src.width, sh0 = src.videoHeight || src.height, sw = sw0 * cr[2], sh = sh0 * cr[3], a = sw / sh;
    small.width = a >= 1 ? 252 : Math.round(252 * a / 14) * 14; small.height = a >= 1 ? Math.round(252 / a / 14) * 14 : 252;
    small.getContext("2d").drawImage(src, cr[0] * sw0, (1 - cr[1] - cr[3]) * sh0, sw, sh, 0, 0, small.width, small.height);
    const img = DEPTH.RawImage.fromCanvas(small);
    pipe(img).then(out => {
      const d = out.depth, n = d.width * d.height, rgba = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { const v = d.data[i * d.channels]; rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255; }
      // rows arrive top-first; the engine's textures are bottom-first, so flip while uploading
      const flip = new Uint8Array(n * 4), row = d.width * 4; for (let y = 0; y < d.height; y++) flip.set(rgba.subarray(y * row, (y + 1) * row), (d.height - 1 - y) * row);
      const gl = E.gl; if (!tex) tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, d.width, d.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, flip); E.params(gl.TEXTURE_2D, true);
      last = { data: d.data, w: d.width, h: d.height, ch: d.channels }; ready = true; busy = false;
    }).catch(e => { busy = false; status = "depth error: " + e.message; });
  }
  // depth (0 far .. 1 near) at a point given in 0..1 screen coordinates, top-left origin
  function at(x, y) { if (!last) return null; const i = Math.min(last.h - 1, Math.floor(y * last.h)) * last.w + Math.min(last.w - 1, Math.floor(x * last.w)); return last.data[i * last.ch] / 255; }
  return { update, load, at, get tex() { return ready ? tex : null; }, get status() { return status; }, RawImage: null };
})();
