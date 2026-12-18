#!/usr/bin/env python3
"""Frame-time benchmark of every effect at preview size: total ms (GPU forced to finish) and the JavaScript part alone.
  python3 tools/bench.py [ids...]      -> sorted table, slowest first. Software GPU here, so compare effects RELATIVELY."""
import sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = [sys.argv[0]] + sys.argv[1:]
import render
from playwright.sync_api import sync_playwright
ids = sys.argv[1:]
srv, port = render.serve()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=render.chrome(), args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"])
    pg = b.new_page(); pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_function("window.headless && window.FX && FX.list.length>0", timeout=60000)
    ids = ids or [e["id"] for e in pg.evaluate("headless.effects()")]
    res = []
    for i in ids:
        try:
            pg.evaluate("s=>headless.load(s)", {"effect": i, "exportRes": 360, "fin": {"on": False, "preset": "Off"}, "params": {}})
            r = pg.evaluate("""()=>{ const gl=E.gl, px=new Uint8Array(4); const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
              headless.frame(.01); sync(); let js=0, tot=0; const N=12;
              for(let k=0;k<N;k++){ const t=.05+k*.137; const a=performance.now(); headless.frame(t); const b=performance.now(); sync(); const c=performance.now(); js+=b-a; tot+=c-a; }
              return [tot/N, js/N]; }""")
            res.append((r[0], r[1], i)); print(f"{i:22s} {r[0]:7.1f} ms  (js {r[1]:6.1f})", flush=True)
        except Exception as e: print(i, "FAIL", str(e)[:120], flush=True)
    b.close()
print("\nslowest:"); [print(f"{i:22s} {t:7.1f} ms  js {j:6.1f}") for t, j, i in sorted(res, reverse=True)[:25]]
