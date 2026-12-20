#!/usr/bin/env python3
"""Apply a SYMBIOZE cam look (C03 analog goggles, Digicam movie, Star filter, ...) to any image or video.

Same code as the cam app: it serves this repo locally, opens cam/ in a headless Chromium (WebGL) and runs OPT.render on
your file, frame by frame for video (with the clock running, so breakups, held stars and noise move like they do live).

  python3 tools/apply_look.py --list
  python3 tools/apply_look.py design.png out.png --look "Analog goggles"
  python3 tools/apply_look.py clip.mp4 out.mp4 --look "Digicam movie" --night
  python3 tools/apply_look.py in_folder/ out_folder/ --look "Analog goggles"   (every image in a folder)

Options
  --look NAME      look name as in the app (see --list). Default "Analog goggles".
  --width N        output width in pixels (height follows the input's shape). Default 1080.
  --amount A       strength 0..1 (the app's slider). Default 1.
  --night          tell the camera models it is dark (EV 3): night gain, noise and colour. Default is daylight (EV 12).
  --ev EV          exact scene brightness instead (EV100).
  --zoom Z         field of view as the phone's zoom (C03 fisheye bend scales with it). Default .6 (ultra-wide).
  --set JSON       override look settings, e.g. '{"breakups": 0, "range": .6}'.
  --fps F          video: output frame rate (default: the input's).

Needs: pip install playwright && python3 -m playwright install chromium; ffmpeg for video. Runs on a CPU (SwiftShader):
~1-3 s a frame at 1080 px; on a machine with a GPU drop the swiftshader flags in BROWSER_ARGS for real-time speed.
"""
import argparse, base64, functools, http.server, json, os, shutil, socketserver, subprocess, sys, tempfile, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = (".png", ".jpg", ".jpeg", ".webp", ".bmp")
# CPU (cloud/sandbox): SwiftShader, ~1-3 s a frame. SYMBIOZE_GPU=1 (his laptop runner, label gpu): the real GPU through ANGLE/Direct3D.
BROWSER_ARGS = (["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] if os.environ.get("SYMBIOZE_GPU") == "1"
                else ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])

SETUP = """async()=>{ E=new Engine(cv); OPT.preload(E); await new Promise(r=>setTimeout(r,1500)); return Object.keys(OPT.CAMS); }"""
RENDER = """async([src,look,W,amount,t,ev,zoom,extra,warm])=>{
  const im=new Image(); im.src=src; await im.decode(); const H=Math.round(W*im.height/im.width/2)*2;
  const gl=E.gl, tex=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,toCanvas(im,W,H)); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false); E.params(gl.TEXTURE_2D,true);
  const kit={...OPT.flat(OPT.CAMS[look]),...extra};
  for(let k=0;k<(warm?3:1);k++){ E.w=W;E.h=H;cv.width=W;cv.height=H;E.scale=W/1080; OPT.sceneEV=ev; OPT.zoom=zoom; OPT.gain=window.__gain||1; E.freeAll();   /* reuse scratch buffers: without this every frame allocated new ones (~50 MB/frame, filled his RAM) */
    OPT.render(E,tex,kit,amount,t+k/30,null); }
  gl.deleteTexture(tex); return cv.toDataURL('image/png'); }"""


RENDER_RAW = """async([b64,W,H,look,amount,t,ev,zoom,extra,warm])=>{
  const bin=atob(b64), px=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) px[i]=bin.charCodeAt(i);
  const gl=E.gl, tex=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,px); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false); E.params(gl.TEXTURE_2D,true);
  const kit={...OPT.flat(OPT.CAMS[look]),...extra};
  for(let k=0;k<(warm?3:1);k++){ E.w=W;E.h=H;cv.width=W;cv.height=H;E.scale=W/1080; OPT.sceneEV=ev; OPT.zoom=zoom; OPT.gain=window.__gain||1; E.freeAll(); OPT.render(E,tex,kit,amount,t+k/30,null); }
  gl.deleteTexture(tex); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const out=new Uint8Array(W*H*4); gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,out);
  const row=W*4, fl=new Uint8Array(W*H*4); for(let y=0;y<H;y++) fl.set(out.subarray((H-1-y)*row,(H-y)*row),y*row);
  let s=''; for(let i=0;i<fl.length;i+=32768) s+=String.fromCharCode.apply(null,fl.subarray(i,i+32768)); return btoa(s); }"""


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    s = socketserver.TCPServer(("127.0.0.1", 0), h); threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, s.server_address[1]


def data_url(path):
    ext = os.path.splitext(path)[1].lower().strip(".").replace("jpg", "jpeg")
    return f"data:image/{ext};base64," + base64.b64encode(open(path, "rb").read()).decode()


def save_png(url, path):
    raw = base64.b64decode(url.split(",", 1)[1])
    if path.lower().endswith(".png"): open(path, "wb").write(raw); return
    from PIL import Image; import io
    Image.open(io.BytesIO(raw)).convert("RGB").save(path, quality=95)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", nargs="?"); ap.add_argument("output", nargs="?")
    ap.add_argument("--look", default="Analog goggles"); ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--amount", type=float, default=1); ap.add_argument("--night", action="store_true")
    ap.add_argument("--ev", type=float); ap.add_argument("--zoom", type=float, default=.6)
    ap.add_argument("--set", default="{}"); ap.add_argument("--fps", type=float); ap.add_argument("--gain", type=float, default=1); ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    ev = a.ev if a.ev is not None else (3 if a.night else 12)
    from playwright.sync_api import sync_playwright
    srv, port = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(args=BROWSER_ARGS); pg = b.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}/cam/"); looks = pg.evaluate(SETUP)
        if a.list or not a.input:
            print("\n".join(looks)); return
        pg.evaluate(f"window.__gain={a.gain}")   # --gain G: input exposed G times darker, as the app's meter does (bright lights recovered above white)
        if a.look not in looks: sys.exit(f"unknown look {a.look!r}; --list shows them")
        extra = json.loads(open(a.set[1:], encoding='utf-8-sig').read() if a.set.startswith('@') else a.set)   # --set @file.json: Windows PowerShell strips quotes from JSON arguments
        run = lambda src, t, warm: pg.evaluate(RENDER, [src, a.look, a.width, a.amount, t, ev, a.zoom, extra, warm])
        inp = a.input
        if os.path.isdir(inp):
            os.makedirs(a.output, exist_ok=True); first = True
            for f in sorted(os.listdir(inp)):
                if f.lower().endswith(IMG):
                    save_png(run(data_url(os.path.join(inp, f)), 1, first), os.path.join(a.output, os.path.splitext(f)[0] + ".png")); first = False
                    print("done", f)
        elif inp.lower().endswith(IMG):
            run(data_url(inp), 1, True)                       # first pass loads the look's colour tables and lens patterns
            save_png(run(data_url(inp), 1, True), a.output); print("saved", a.output)
        else:                                                  # video: frames stream through memory (no temp files: Defender scanned each PNG and pegged his CPU)
            pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate,width,height",
                                 "-of", "json", inp], capture_output=True, text=True).stdout
            st = json.loads(pr)["streams"][0]; num, den = st["r_frame_rate"].split("/")
            fps = a.fps or float(num) / float(den); W = a.width; H = int(round(W * st["height"] / st["width"] / 2)) * 2; n = W * H * 4
            dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", inp, "-vf", f"fps={fps},scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], stdout=subprocess.PIPE)
            enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{W}x{H}", "-framerate", str(fps), "-i", "-",
                                    "-i", inp, "-map", "0:v", "-map", "1:a?", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "veryfast",
                                    "-c:a", "aac", "-shortest", a.output], stdin=subprocess.PIPE)
            k = 0
            while True:
                buf = dec.stdout.read(n)
                if len(buf) < n: break
                b64 = base64.b64encode(buf).decode()
                if k == 0: pg.evaluate(RENDER_RAW, [b64, W, H, a.look, a.amount, 0, ev, a.zoom, extra, True])   # loads the look's tables first
                enc.stdin.write(base64.b64decode(pg.evaluate(RENDER_RAW, [b64, W, H, a.look, a.amount, k / fps, ev, a.zoom, extra, False])))
                if k % 25 == 0: print(f"frame {k + 1}", flush=True)
                k += 1
            enc.stdin.close(); enc.wait(); dec.wait(); print("saved", a.output, f"({k} frames)")
        if errs: print("page errors:", errs[:3], file=sys.stderr)
        b.close()


if __name__ == "__main__":
    main()
