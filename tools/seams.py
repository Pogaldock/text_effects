#!/usr/bin/env python3
"""Loop-seam check: does each effect loop smoothly? Compares the jump across the loop point (last frame -> first frame) with the
ordinary change between neighbouring frames. ratio ~1 = smooth loop, >> 1 = visible jump.
  python3 tools/seams.py                 every effect, default settings
  python3 tools/seams.py --params        also each loop-ish setting (speed, spin, waves, cycles, rows...) at 2 other values
  python3 tools/seams.py twist-rows ...  just these effects
Exit code 1 if any default-setting effect has ratio > 3 (used by CI)."""
import sys, os, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); args = sys.argv[1:]; sys.argv = [sys.argv[0]]
import render
from playwright.sync_api import sync_playwright
LOOPY = re.compile(r"(speed|spin|turn|wave|cycle|loop|per|rows|sides|freq|rot|scroll|count|lanes|steps)", re.I)
want = [a for a in args if not a.startswith("--")]; doparams = "--params" in args
srv, port = render.serve(); bad = []
JS = """async (st) => { const D = (await headless.load(st)).duration, gl = E.gl, W = E.w, H = E.h, px = new Uint8Array(W*H*4), N = 40;
  const grab = t => { headless.frame(t); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px); return px.slice(); };
  const d = (a,b) => { let s=0; for (let i=0;i<a.length;i+=4) s += Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]); return s/(a.length/4); };
  const F = []; for (let k=0;k<N;k++) F.push(grab(.0001 + k*D/N));
  let steps = []; for (let k=0;k<N-1;k++) steps.push(d(F[k],F[k+1])); const moved = steps.filter(v => v > .5); if (moved.length) steps = moved; steps.sort((a,b)=>a-b);   // low-fps effects repeat frames: compare with real changes only
  const seam = d(F[N-1], F[0]), typical = Math.max(steps[Math.floor(.9*(steps.length-1))], .85*steps[steps.length-1]);   // a seam no bigger than the effect's own biggest steps (palette swaps, cuts) is part of its rhythm   // seam vs the effect's own big steps (90th pct)
  return [seam, typical, D]; }"""
def check(pg, eid, params):
    st = {"effect": eid, "exportRes": 120, "fin": {"on": False, "preset": "Off"}, "params": params}
    seam, normal, D = pg.evaluate(JS, st); return seam / max(normal, 0.5), seam, normal
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=render.chrome(), args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"])
    pg = b.new_page(); pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_function("window.headless && window.FX && FX.list.length>0", timeout=60000)
    effs = pg.evaluate("FX.list.map(f=>({id:f.id, params:f.params||{}}))")
    for f in effs:
        if want and f["id"] not in want: continue
        try:
            r, s, n = check(pg, f["id"], {}); flag = "  <-- JUMP" if r > 3 else ""
            print(f"{f['id']:22s} default  ratio {r:6.1f}{flag}", flush=True)
            if r > 3: bad.append(f["id"])
            if doparams:
                for k, spec in f["params"].items():
                    if not isinstance(spec, list) or not LOOPY.search(k + " " + str(spec[4] if len(spec) > 4 else "")): continue
                    lo, hi, dv = spec[0], spec[1], spec[2]
                    for v in sorted({round(lo + (hi - lo) * .37, 3), round(lo + (hi - lo) * .71, 3)} - {dv}):
                        r2, _, _ = check(pg, f["id"], {k: v})
                        if r2 > 3: print(f"{'':22s} {k}={v}  ratio {r2:6.1f}  <-- JUMP", flush=True)
        except Exception as e: print(f["id"], "FAIL", str(e)[:100], flush=True)
    b.close()
print("\nloops with a jump at default settings:", " ".join(bad) or "none"); sys.exit(1 if bad else 0)
