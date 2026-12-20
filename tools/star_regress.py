"""Star / highlight regression check (replaces eyeballing single frames).
For each look and test frame: render with the look, render again with stars + HDR recovery off,
and measure how much the stars/boost changed (a) the screen area of his desk frames: must stay ~0,
(b) a ring round real street lamps: must be clearly > 0. Prints one line per look and a PASS/FAIL.
Usage: python3 tools/star_regress.py SET_JSON [looks...]   (SET_JSON = extra settings, e.g. '{}' or '{"hdrArea":.2}')"""
import json, subprocess, sys, os, cv2, numpy as np
FR = [("desk", "/tmp/st/desk5.png", 2, 0), ("desk", "/tmp/st/desk3.png", 2, 0), ("desk", "/tmp/st/desk7.png", 2, 0), ("night", "/tmp/st/lamps.png", 4, 3)]
OFF = {"hdr": 0, "star": None, "starEnergy": 0, "psfGain": 0}
def render(img, look, g, ev, st, out):
    subprocess.run(["python3", "tools/apply_look.py", img, out, "--look", look, "--width", "540", "--gain", str(g), "--ev", str(ev), "--set", json.dumps(st)], capture_output=True)
    return cv2.imread(out, 0).astype(np.float32)
def masks(img, kind, shape):
    a = cv2.resize(cv2.imread(img), (shape[1], shape[0]))
    if kind == "desk":   # the monitor: the big bright-ish rectangle in the middle band
        m = np.zeros(shape, np.uint8); h, w = shape; m[int(.34 * h):int(.67 * h), int(.05 * w):int(.95 * w)] = 1; return m
    Y = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY); n, lab, st, _ = cv2.connectedComponentsWithStats((Y >= 240).astype(np.uint8))
    core = np.zeros(shape, np.uint8)
    for i in range(1, n):
        if 30 <= st[i, 4] <= 600 and st[i, 3] < 80: core[lab == i] = 1
    ring = cv2.dilate(core, np.ones((61, 61), np.uint8)) - cv2.dilate(core, np.ones((9, 9), np.uint8))
    return ring
def run(st, looks):
    res = {}
    for look in looks:
        r = {"desk": [], "night": []}
        for kind, img, g, ev in FR:
            on = render(img, look, g, ev, st, "/tmp/sr_on.png"); off = render(img, look, g, ev, {**st, **OFF}, "/tmp/sr_off.png")
            m = masks(img, kind, on.shape).astype(bool)
            r[kind].append(float(np.percentile(np.abs(on - off)[m], 99.5)))
        res[look] = {"screen": max(r["desk"]), "lamps": max(r["night"])}
        ok = res[look]["screen"] < 25 and res[look]["lamps"] > 40
        print(f"{look:20s} screen {res[look]['screen']:6.1f}  lamps {res[look]['lamps']:6.1f}  {'PASS' if ok else 'FAIL'}", flush=True)
    return res
if __name__ == "__main__":
    st = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}
    looks = sys.argv[2:] or ["Star filter", "Night haze", "Lens ghosts", "Soft focus dream", "Sun glints", "HD camcorder", "Digicam movie"]
    run(st, looks)
