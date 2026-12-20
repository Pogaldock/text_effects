"""Sparkle statistics from his C03 DVR clips, every frame. A sparkle = pixels that differ from the frames before and after
AND from their spatial neighbours (so the OSD and real edges, which persist, are excluded). For each connected streak:
length along x, height in lines, sign (white/dark), position. Per frame: count. Writes stats JSON + example crops."""
import cv2, numpy as np, glob, os, json, sys
OUT = sys.argv[1]; S = {}; ex = []
for f in (sys.argv[2:] or sorted(glob.glob('/mnt/user-data/uploads/VIDE*.AVI'))):
    cap = cv2.VideoCapture(f); name = os.path.basename(f)[:-4]; buf = []; counts = []; L = []; H = []; sg = []; ys = []; lum = []
    k = 0
    while True:
        ok, a = cap.read()
        if not ok: break
        buf.append(cv2.cvtColor(cv2.resize(a, (640, 480)), cv2.COLOR_BGR2GRAY).astype(np.int16)); k += 1
        if len(buf) < 3: continue
        if len(buf) > 3: buf.pop(0)
        p, c, n = buf
        t = c - (p + n) // 2; s = c - cv2.medianBlur(c.astype(np.uint8), 5).astype(np.int16)
        m = ((np.abs(t) > 35) & (np.abs(s) > 35) & (np.sign(t) == np.sign(s)) & (np.abs(p - n) < 25)).astype(np.uint8)
        nl, lab, st, cen = cv2.connectedComponentsWithStats(m, 8)
        st = st[1:]; cen = cen[1:]; ok2 = st[:, 4] >= 2; st = st[ok2]; cen = cen[ok2].astype(int)
        if len(st):
            bl = cv2.blur(c.astype(np.uint8), (15, 15)); cy = np.clip(cen[:, 1], 0, 479); cx = np.clip(cen[:, 0], 0, 639)
            L += st[:, 2].tolist(); H += st[:, 3].tolist(); ys += st[:, 1].tolist()
            sg += np.sign(s[st[:, 1], st[:, 0]]).astype(int).tolist(); lum += bl[cy, cx].astype(int).tolist()
            if len(ex) < 60 and k % 97 == 0: ex.append((name, k - 2, int(st[0, 0]), int(st[0, 1])))
        counts.append(len(st))
    cnt = np.array(counts); L = np.array(L); H = np.array(H); sg = np.array(sg); lum = np.array(lum)
    # burstiness: variance/mean of per-frame counts (Poisson = 1); lag-1 autocorrelation of counts
    ac = float(np.corrcoef(cnt[:-1], cnt[1:])[0, 1]) if cnt.std() > 0 else 0.
    S[name] = dict(frames=len(cnt), per_frame_median=float(np.median(cnt)), per_frame_mean=float(cnt.mean()), p90=float(np.percentile(cnt, 90)),
                   dispersion=float(cnt.var() / max(cnt.mean(), 1e-6)), lag1_autocorr=ac,
                   length_px_quartiles=[float(q) for q in np.percentile(L, [25, 50, 75, 95])] if len(L) else [],
                   height_lines_median=float(np.median(H)) if len(H) else 0, white_fraction=float((sg > 0).mean()) if len(sg) else 0,
                   on_dark_fraction=float((lum < 80).mean()) if len(lum) else 0)
    print(name, json.dumps(S[name]))
json.dump(dict(stats=S, examples=ex), open(OUT + '/sparkles_%d.json' % os.getpid(), 'w'), indent=1)
