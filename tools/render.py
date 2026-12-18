#!/usr/bin/env python3
"""Headless renderer for the Text Effects site: same engine, same settings, no browser window.

Settings come from a share link (the #s=... part), a JSON file, or flags.

  python3 tools/render.py --link "https://pogaldock.github.io/text_effects/#s=..." --out hunger.mp4
  python3 tools/render.py --effect thermal --text "ETERNAL\\nHUNGER" --out hunger.mp4 --res 1080 --fps 30
  python3 tools/render.py --effect thermal --stills 6 --out sheet.jpg        # contact sheet of 6 moments
  python3 tools/render.py --list                                             # every effect and its controls

Outputs: .mp4 (H.264), .mov (ProRes 4444 with alpha when transparent), a folder (PNG frames), .png (one frame at --at), .jpg sheet (--stills).
Needs: playwright (pip), Chrome or Chromium, ffmpeg.
"""
import argparse, base64, json, os, shutil, subprocess, sys, tempfile, threading, functools, http.server, socketserver, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def serve():
    # Windows can map .js to text/plain from its registry, which browsers refuse to run: set the types ourselves
    http.server.SimpleHTTPRequestHandler.extensions_map.update({".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
        ".woff2": "font/woff2", ".woff": "font/woff", ".html": "text/html", ".mp4": "video/mp4", ".png": "image/png"})
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a, **k: None
    socketserver.ThreadingTCPServer.daemon_threads = True; socketserver.ThreadingTCPServer.request_queue_size = 128
    s = socketserver.ThreadingTCPServer(("127.0.0.1", 0), h)   # threaded: Windows refuses connections when a single-threaded server falls behind
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, s.server_address[1]

def chrome():
    for c in [os.environ.get("CHROME"), "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe"]:
        if c and os.path.exists(c): return c
    return None

def state_from(args):
    st = {}
    if args.link:
        frag = urllib.parse.urlparse(args.link).fragment or args.link
        b = frag.split("s=", 1)[1] if "s=" in frag else frag
        b += "=" * (-len(b) % 4)
        st = json.loads(base64.b64decode(b).decode("utf-8"))
    if args.json: st.update(json.load(open(args.json, encoding="utf-8")))
    for k in ["effect", "font", "ink", "bg", "aspect"]:
        v = getattr(args, k)
        if v is not None: st[k] = v
    if args.text is not None: st["text"] = args.text.replace("\\n", "\n")
    if args.transparent: st["transparent"] = True
    if args.params:
        p = json.loads(args.params); st.setdefault("params", {}).setdefault(st["effect"], {}).update(p)
    st["exportRes"] = args.res
    return st

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--link"); ap.add_argument("--json"); ap.add_argument("--effect"); ap.add_argument("--text")
    ap.add_argument("--font"); ap.add_argument("--ink"); ap.add_argument("--bg"); ap.add_argument("--aspect")
    ap.add_argument("--params", help='JSON of effect controls, e.g. \'{"glow":80}\''); ap.add_argument("--transparent", action="store_true")
    ap.add_argument("--res", type=int, default=1080, help="short side in pixels"); ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--loops", type=float, default=1); ap.add_argument("--seconds", type=float, help="length instead of loops")
    ap.add_argument("--at", type=float, default=None, help="time for a single PNG"); ap.add_argument("--stills", type=int, default=0)
    ap.add_argument("--out"); ap.add_argument("--list", action="store_true"); ap.add_argument("--image", help="run the effect on an image instead of text")
    ap.add_argument("--part", help="render only part i of N of the frames, e.g. 2/8 (for parallel renders); frames go to the --out folder with their global numbers")
    ap.add_argument("--count", action="store_true", help="just print the total number of frames")
    ap.add_argument("--multi", help="JSON file: [{effect, aspect, times:[s...], out:prefix}] -> PNGs prefix_i.png, all in one browser session")
    a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    srv, port = serve()
    with sync_playwright() as pw:
        gpu = os.environ.get("RENDER_GPU") == "1"     # on a machine with a real graphics card (Rowan's laptop): use it
        args = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-webgl"] if gpu else ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"]
        show = os.environ.get("RENDER_SHOW") == "1"   # open a visible window with the picture and a progress bar (Rowan's laptop)
        b = pw.chromium.launch(executable_path=chrome(), args=args + (["--window-size=900,1000", "--app=about:blank"] if show else []), headless=not show)
        pg = b.new_page(viewport={"width": 1400, "height": 900})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        pg.goto(f"http://127.0.0.1:{port}/index.html")
        try: pg.wait_for_function("window.headless && window.FX && FX.list.length>0", timeout=60000)
        except Exception: print("page didn't start:", *errs[:8], sep="\n  "); raise
        if a.list:
            print(json.dumps(pg.evaluate("headless.effects()"), indent=1)); return
        grab = lambda t: base64.b64decode(pg.evaluate("t=>{headless.frame(t);return E.cv.toDataURL('image/png').split(',')[1]}", t))
        if a.multi:
            loaded = None
            for job in json.load(open(a.multi)):
                img = job.get("image") or a.image      # run on an image (e.g. images/symbioze-logo.png) instead of text
                if img and img != loaded:
                    import mimetypes; mt = mimetypes.guess_type(img)[0] or "image/png"
                    pg.evaluate("d=>headless.loadImage(d)", f"data:{mt};base64," + base64.b64encode(open(img, "rb").read()).decode()); loaded = img
                st = {"effect": job["effect"], "aspect": job.get("aspect", "1:1"), "exportRes": job.get("res", a.res), "fin": {"on": False, "preset": "Off"}, "params": {job["effect"]: job.get("params", {})}}
                if job.get("text"): st["text"] = job["text"]
                st.update(job.get("state", {}))   # any look override: font, weight, size, leading...
                errs.clear()
                try:
                    pg.evaluate("s=>headless.load(s)", st)
                    names = job.get("names")   # optional explicit file names (flipbook frames keep their global numbers)
                    for i, t in enumerate(job["times"]): open(names[i] if names else f"{job['out']}_{i}.png", "wb").write(grab(t))
                except Exception as e: m = str(e); i = m.find("ERROR"); print(job["effect"], "FAILED:", m[i:i+300] if i >= 0 else m[:300])
                if errs: print(job["effect"], "errors:", *errs[:4], sep="\n  ")
                print("done", job["effect"], flush=True)
            return
        st = state_from(a)
        if a.image:
            import mimetypes; mt = mimetypes.guess_type(a.image)[0] or "image/png"
            pg.evaluate("d=>headless.loadImage(d)", f"data:{mt};base64," + base64.b64encode(open(a.image, "rb").read()).decode())
        info = pg.evaluate("s=>headless.load(s)", st)
        if errs: print("page errors:", *errs[:5], sep="\n  ")
        grab = lambda t: base64.b64decode(pg.evaluate("t=>{headless.frame(t);return E.cv.toDataURL('image/png').split(',')[1]}", t))
        out = a.out or f"{st['effect']}.mp4"
        if a.stills:
            from PIL import Image, ImageDraw
            D = info["duration"]; ts = [D * (i + .5) / a.stills for i in range(a.stills)]
            ims = [Image.open(__import__("io").BytesIO(grab(t))).convert("RGB") for t in ts]
            th = 480; ims = [i.resize((int(i.width * th / i.height), th)) for i in ims]
            sheet = Image.new("RGB", (sum(i.width + 6 for i in ims), th + 24), (20, 20, 20)); x = 0; d = ImageDraw.Draw(sheet)
            for t, i in zip(ts, ims): sheet.paste(i, (x, 24)); d.text((x + 4, 4), f"{st['effect']}  t={t:.2f}s", fill=(230, 230, 230)); x += i.width + 6
            sheet.save(out, quality=88); print("sheet:", out); return
        if out.endswith(".png"):
            open(out, "wb").write(grab(a.at or info["duration"] * .5)); print("png:", out); return
        n = int(round((a.seconds or info["duration"] * a.loops) * a.fps))
        if a.count: print(n); return
        tmp = out if os.path.splitext(out)[1] == "" else tempfile.mkdtemp()
        os.makedirs(tmp, exist_ok=True)
        lo, hi = 0, n
        if a.part:
            k, N = map(int, a.part.split("/")); lo, hi = n * (k - 1) // N, n * k // N
            for j in range(max(0, lo - 24), lo): grab(j / a.fps)          # warm-up so trails/feedback effects match the full render
        import time; t_start = time.time()
        for i in range(lo, hi):
            open(os.path.join(tmp, f"f{i:05d}.png"), "wb").write(grab(i / a.fps))
            if (i - lo) % 30 == 0: print(f"frame {i+1}/{n}", flush=True)
            if (i - lo) % 3 == 0:
                done = i - lo + 1; tot = hi - lo; el = time.time() - t_start; eta = el / done * (tot - done)
                pf = os.environ.get("RENDER_PROGRESS")
                if pf:
                    try: open(pf, "w").write(f"{round(done / tot * 100)}|{os.path.basename(out)}: frame {done} of {tot}, about {int(eta)+1} s left")
                    except Exception: pass
                pg.evaluate("""([p,t])=>{const b=document.getElementById('busy'); if(b) b.innerHTML=`<div class="pbar"><i style="width:${p}%"></i></div>${t}`; const m=document.getElementById('msg'); if(m) m.textContent=t;}""",
                            [round(done / tot * 100), f"Rendering for Claude: {round(done / tot * 100)}% · frame {done} of {tot} · about {int(eta)+1} s left"])
        if os.path.splitext(out)[1] == "": print("frames:", tmp); return
        ff = shutil.which("ffmpeg") or "ffmpeg"
        if out.endswith(".mov"):
            cmd = [ff, "-y", "-framerate", str(a.fps), "-i", os.path.join(tmp, "f%05d.png"), "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", out]
        else:
            cmd = [ff, "-y", "-framerate", str(a.fps), "-i", os.path.join(tmp, "f%05d.png"), "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]
        subprocess.run(cmd, check=True, capture_output=True); shutil.rmtree(tmp, ignore_errors=True); print("video:", out)
        b.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
