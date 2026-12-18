#!/usr/bin/env python3
"""Kinetic flipbook with transitions: mode "morph" (optical-flow morph + liquid dissolve) or "channel" (TV channel change: roll,
tear, a short burst of analog static, next picture rolls in). Morphing, kinetic flipbook (Rowan: "too flashy, more smooth, clean, kinetic, playful, morph between them").
Each effect holds for `hold` frames, then MORPHS into the next over `transition` frames: optical flow between the two frames pulls
the shapes of one into the other while a liquid noise mask dissolves between them. On top, the whole frame moves like a sprung
object: a zoom punch + tilt + squash at each morph that settles with an overshoot, and a slow float the rest of the time.
Everything is periodic, so the edit loops seamlessly.
  python3 tools/flipmorph.py jobs seq.json part total frames/   -> render jobs (each effect: frames e{seg}_{k}.png, k = local frame + T)
  python3 tools/flipmorph.py compose seq.json frames/ out/       -> out/f00000.png ... composited, kinetic
  (FX_LIST env = output of render.py --list, for durations)"""
import json, sys, os, math
cmd, path = sys.argv[1], sys.argv[2]; seq = json.load(open(path))
fps, H, T = seq.get("fps", 30), seq["hold"], seq["transition"]; P = H + T; steps = seq["steps"]; n = len(steps); N = n * P
def plan():   # every (segment, local frame) that has to be rendered
    need = []
    for i, st in enumerate(steps):
        for j in range(-T, P): need.append((i, j))
    return need
if cmd == "jobs":
    part, total, out = int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]; os.makedirs(out, exist_ok=True)
    mine = [x for k, x in enumerate(plan()) if k % total == part - 1]; by = {}
    for i, j in mine: by.setdefault(i, []).append(j)
    jobs = [{"effect": steps[i][0], "aspect": seq.get("aspect", "9:16"), "res": seq.get("res", 1080), "image": seq.get("image"),
             "state": {"fin": seq.get("fin", {"on": True, "preset": "Soft colour grain"})},
             "times": [steps[i][2] + j / fps + 1e-4 for j in js], "names": [os.path.join(out, f"e{i:02d}_{j + T:03d}.png") for j in js], "out": out}
            for i, js in by.items()]
    json.dump(jobs, sys.stdout); sys.exit()
import numpy as np, cv2
src, out = sys.argv[3], sys.argv[4]; os.makedirs(out, exist_ok=True)
K = seq.get("kinetic", {}); punch, tilt, squash, flt, over = K.get("punch", .05), K.get("tilt", 1.6), K.get("squash", .035), K.get("float", .012), K.get("overscan", 1.07)
rd = lambda i, j: cv2.imread(os.path.join(src, f"e{i % n:02d}_{j + T:03d}.png"), cv2.IMREAD_COLOR)
first = rd(0, 0); h, w = first.shape[:2]; s = 540 / w                      # flow is measured on a small copy, then scaled up
gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
def flow(a, b):
    A = cv2.cvtColor(cv2.resize(a, None, fx=s, fy=s, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    B = cv2.cvtColor(cv2.resize(b, None, fx=s, fy=s, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    f = cv2.calcOpticalFlowFarneback(A, B, None, .5, 4, 25, 4, 7, 1.5, 0)
    return cv2.resize(f, (w, h), interpolation=cv2.INTER_LINEAR) / s
def liquid(seed):   # smooth blobby noise field 0..1 (the shape of the dissolve)
    rng = np.random.default_rng(seed); lo = rng.random((14, 8)).astype(np.float32)
    f = cv2.resize(lo, (w, h), interpolation=cv2.INTER_CUBIC); f = cv2.GaussianBlur(f, (0, 0), w / 40)
    return (f - f.min()) / (f.max() - f.min() + 1e-6)
ss = lambda x: x * x * (3 - 2 * x)
cache = {}
def kinetic(k):   # global sprung motion, periodic over the whole edit
    # time since the most recent morph started (wraps around the loop) -> damped spring
    last = max([i * P + H for i in range(n) if (i * P + H) <= k] or [(n - 1) * P + H - N]); u = (k - last) / fps
    seg = ((k - H) // P) % n; d = 1 if seg % 2 == 0 else -1
    b = math.exp(-u * 5.5) * math.sin(u * 15) if u >= 0 else 0
    fl = math.sin(2 * math.pi * k / N * 2)                                   # slow float, twice per loop
    z = over * (1 + punch * b); ang = tilt * b * d + 1.2 * fl; sx = 1 + squash * b; sy = 1 - squash * b
    dy = flt * h * math.sin(2 * math.pi * k / N * 3); dx = flt * .5 * w * math.cos(2 * math.pi * k / N * 2)
    M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, 1.0); M[:, :2] = M[:, :2] @ np.diag([z * sx, z * sy]); M[:, 2] += [dx, dy]
    M[:, 2] += (np.array([w / 2, h / 2]) - (M[:, :2] @ np.array([w / 2, h / 2])) - M[:, 2] + [dx, dy]) * 0 + 0
    c = np.array([w / 2, h / 2]); M[:, 2] = c - M[:, :2] @ c + [dx, dy]
    return M
for k in range(N):
    i, m = divmod(k, P)
    A = rd(i, m)
    if m < H: img = A
    elif seq.get("mode") == "channel":
        # TV CHANNEL CHANGE: old picture rolls and tears, a short burst of static, the new picture rolls in and settles
        p = (m - H + .5) / T; rng = np.random.default_rng(k * 977 + 13); yy = np.arange(h, dtype=np.float32)[:, None]
        src_img = A if p < .5 else rd(i + 1, m - P)
        q = p * 2 if p < .5 else (1 - p) * 2                                    # 0 -> 1 (peak static) -> 0
        roll = (q ** 2) * h * .35 * (1 if p < .5 else -1)                        # vertical roll away / back in
        tear = (q * w * .04) * np.sin(yy / h * 23 + k * 1.7) * (rng.random((h, 1)) > .4)   # line tearing
        img0 = cv2.remap(src_img, (gx + tear).astype(np.float32), ((gy + roll) % h).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        sw, sh = max(2, w // 3), max(2, h // 3)                                  # analog snow: coarse grain, streaky rows
        snow = rng.random((sh, sw)).astype(np.float32); snow = (snow * .8 + rng.random((sh, 1)).astype(np.float32) * .35)
        snow = cv2.resize(snow, (w, h), interpolation=cv2.INTER_NEAREST)
        snow = np.dstack([snow * (.95 + .1 * rng.random()), snow, snow * (1.05 - .1 * rng.random())]) * 255
        scan = (1 - .35 * ((np.arange(h) // max(1, h // 480)) % 2))[:, None, None]   # scanlines
        amt = min(1, q * 1.35) ** 1.5
        img = np.clip((img0.astype(np.float32) * (1 - amt) + snow * amt) * scan * (1 + .25 * q), 0, 255).astype(np.uint8)
    else:
        p = (m - H + 1) / (T + 1); B = rd(i + 1, m - P)
        if i not in cache: cache.clear(); cache[i] = (flow(rd(i, H), rd(i + 1, -1)), liquid(i * 7 + 3))
        F, L = cache[i]; e = ss(p)
        swirl = math.sin(math.pi * p) * 0.0                                    # (flow already moves the shapes)
        Aw = cv2.remap(A, gx + F[..., 0] * e, gy + F[..., 1] * e, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        Bw = cv2.remap(B, gx - F[..., 0] * (1 - e), gy - F[..., 1] * (1 - e), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        edge = .18; mask = np.clip((e * (1 + 2 * edge) - edge - L) / edge * .5 + .5, 0, 1); mask = ss(mask)[..., None]
        img = (Aw.astype(np.float32) * (1 - mask) + Bw.astype(np.float32) * mask).astype(np.uint8)
    img = cv2.warpAffine(img, kinetic(k), (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    cv2.imwrite(os.path.join(out, f"f{k:05d}.png"), img)
    if k % 20 == 0: print("composited", k, "/", N, flush=True)
