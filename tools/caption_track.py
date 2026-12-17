#!/usr/bin/env python3
"""Caption layer for Reel Studio renders, drawn by the Text Effects engine (same as the studio preview).

Reads a Reel Studio edit.json whose look.capfx holds a Text Effects design, and writes one transparent PNG per OUTPUT frame
that shows a caption (frames under a takeover or without a caption are skipped): <out>/f00000.png ...
Frame numbering and the --part slice match pipeline/compositor/reel.py, so each render machine draws only its own frames.

  python3 tools/caption_track.py --edit reels/x/edit.json --out capframes --part 2/8 [--w 1080 --fps 30]
"""
import argparse, base64, json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render import serve, chrome

ap = argparse.ArgumentParser()
ap.add_argument("--edit", required=True); ap.add_argument("--out", required=True); ap.add_argument("--part")
ap.add_argument("--w", type=int, default=1080); ap.add_argument("--fps", type=float, default=30)
A = ap.parse_args()
ED = json.load(open(A.edit, encoding="utf-8")); FX = ED["look"].get("capfx")
os.makedirs(A.out, exist_ok=True)
if not FX: print("no capfx in edit.json: nothing to draw"); sys.exit(0)

KEEP = ED["keep"]; OUT_LEN = sum(e - s for s, e in KEEP); NF = int(OUT_LEN * A.fps)
def src_t(t):
    for s, e in KEEP:
        if t < e - s: return s + t
        t -= e - s
    return KEEP[-1][1]
a, b = 0, NF
if A.part: i, n = map(int, A.part.split("/")); L = math.ceil(NF / n); a, b = i * L, min(NF, (i + 1) * L)
CAPS, TKS = ED["captions"], ED["takeovers"]
def job(fi):
    t = src_t(fi / A.fps)
    if any(x["s"] <= t < x["s"] + x["dur"] for x in TKS): return None
    c = next((c for c in CAPS if c["s"] <= t < c["e"]), None)
    if not c: return None
    txt = "".join(ch for ch in c["text"] if ch not in ",.?!:;“”\"").strip("'") or " "
    age = t - c["s"]
    if FX.get("freeze", 0) > 0: age = min(age, FX["freeze"])
    return txt, age + FX.get("start", 0)
todo = [(fi, j) for fi in range(a, b) if (j := job(fi))]
print(f"caption frames to draw: {len(todo)} of {b - a}", flush=True)
if not todo: sys.exit(0)

from playwright.sync_api import sync_playwright
srv, port = serve()
with sync_playwright() as pw:
    gpu = os.environ.get("RENDER_GPU") == "1"
    args = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-webgl"] if gpu else ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"]
    br = pw.chromium.launch(executable_path=chrome(), args=args); pg = br.new_page(viewport={"width": 1200, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{port}/index.html#view=1")
    pg.wait_for_function("window.headless && window.FX && FX.list.length>0", timeout=60000)
    st = {k: v for k, v in FX.items() if k not in ("start", "freeze")}
    st.update(text="WORD", transparent=True, exportRes=A.w, aspect="9:16")
    if st.get("fin", {}).get("preset"):
        st["fin"] = {**pg.evaluate("p => FINISH_PRESETS[p] || {}", st["fin"]["preset"]), **st["fin"], "on": True}
    pg.evaluate("s => headless.load(s)", st)
    if errs: print("page errors:", errs[:3])
    t0 = time.time(); last = None
    for k, (fi, (txt, age)) in enumerate(todo):
        if txt != last: pg.evaluate("t => headless.setText(t)", txt); last = txt
        png = base64.b64decode(pg.evaluate("a => { headless.frame(a); return E.cv.toDataURL('image/png').split(',')[1]; }", age))
        open(os.path.join(A.out, f"f{fi:05d}.png"), "wb").write(png)
        if k % 60 == 0: print(f"captions {k}/{len(todo)}  {(k + 1) / (time.time() - t0 + 1e-6):.1f} fps", flush=True)
    br.close()
print("caption frames done:", len(todo))
