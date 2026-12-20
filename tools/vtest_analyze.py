#!/usr/bin/env python3
"""Analyse a SYMBIOZE cam video test.

Usage: python3 tools/vtest_analyze.py VIDEO.mp4 summary.json OUTDIR

summary.json comes from the "Video test" buttons (zip in Downloads > SYMBIOZE tests). Each look was recorded for
perLook seconds: first half held still on a light, second half a slow pan.

For the still half of every look it measures, on a 360 px wide copy:
  flicker  - 95th percentile of the frame-to-frame brightness change (0-255) inside the bright/glow areas.
             A steady effect stays near the camera's own noise; a flickering one jumps.
  pops     - how often the number of bright blobs changes between consecutive frames (per second).
             Stars switching on/off or jumping lamps show up here.
  size     - spread (max/min) of the glow + ray area over the still half; a size that pulses or jumps scores high.
It also writes a contact sheet per look (12 consecutive frames from the still half) so the numbers can be checked by eye.
"""
import json, os, sys
import cv2, numpy as np


def frames(cap, t0, t1, fps):
    cap.set(cv2.CAP_PROP_POS_MSEC, t0 * 1000)
    out = []
    while True:
        ok, f = cap.read()
        if not ok or cap.get(cv2.CAP_PROP_POS_MSEC) / 1000 > t1:
            break
        h, w = f.shape[:2]
        out.append(cv2.resize(f, (360, int(360 * h / w)), interpolation=cv2.INTER_AREA))
    return out


def measure(fr, fps):
    g = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.int16) for f in fr]
    if len(g) < 4:
        return None
    bright = [(x > 200).astype(np.uint8) for x in g]
    glow = np.maximum.reduce([(x > 150) for x in g])          # anywhere the light/glow/rays reach during the still half
    d = [np.abs(g[i + 1] - g[i])[glow] for i in range(len(g) - 1)]
    flick = float(np.percentile(np.concatenate(d), 95)) if glow.any() else 0.0
    counts = [cv2.connectedComponents(b)[0] - 1 for b in bright]
    pops = sum(1 for i in range(len(counts) - 1) if counts[i + 1] != counts[i]) / (len(counts) / fps)
    area = np.array([(x > 150).sum() for x in g], float)
    size = float(area.max() / max(area.min(), 1.0)) if area.max() > 0 else 1.0
    return {"flicker": round(flick, 1), "pops_per_s": round(pops, 2), "size_spread": round(size, 2), "frames": len(g)}


def main():
    vid, summ, outd = sys.argv[1:4]
    os.makedirs(outd, exist_ok=True)
    S = json.load(open(summ))
    cap = cv2.VideoCapture(vid)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    rows = []
    for s in S["segments"]:
        mid = (s["t0"] + s["t1"]) / 2
        fr = frames(cap, s["t0"] + .4, mid, fps)                 # skip the switch-over moment
        m = measure(fr, fps)
        if m is None:
            continue
        rows.append({"look": s["look"], **m, "phone_fps": s.get("fps"), "ms": s.get("ms")})
        pick = fr[:12]
        sheet = np.hstack(pick) if pick else None
        if sheet is not None:
            cv2.imwrite(os.path.join(outd, s["look"].replace("/", "-").replace(" ", "_") + ".jpg"), sheet, [cv2.IMWRITE_JPEG_QUALITY, 85])
    rows.sort(key=lambda r: -r["flicker"])
    json.dump(rows, open(os.path.join(outd, "metrics.json"), "w"), indent=1)
    for r in rows:
        print(f'{r["look"]:<22} flicker {r["flicker"]:>5}  pops/s {r["pops_per_s"]:>5}  size x{r["size_spread"]:<5} frames {r["frames"]}')


if __name__ == "__main__":
    main()
