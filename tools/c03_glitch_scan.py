"""Every frame of his C03 DVR clips: sparkle streaks (short bright/dark horizontal bursts) and frame breakups.
Writes per-frame scores (CSV) and zoomed frame-by-frame strips around the strongest moments of each kind."""
import cv2, numpy as np, glob, os, sys, csv
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/gl'
rows = []
for f in sorted(glob.glob('/mnt/user-data/uploads/VIDE*.AVI')):
    cap = cv2.VideoCapture(f); name = os.path.basename(f)[:-4]; prev = None; k = 0
    while True:
        ok, a = cap.read()
        if not ok: break
        Y = cv2.cvtColor(cv2.resize(a, (640, 480)), cv2.COLOR_BGR2GRAY).astype(np.int16)
        med = cv2.medianBlur(Y.astype(np.uint8), 5).astype(np.int16)
        d = np.abs(Y - med); sp = (d > 45)
        # a sparkle streak: >=3 flagged pixels in a row on one line
        run = sp[:, :-2] & sp[:, 1:-1] & sp[:, 2:]
        nsp = int(run.sum()); lines = int((run.sum(1) > 0).sum())
        brk = float(np.abs(Y - prev).mean()) if prev is not None else 0.
        rows.append((name, k, nsp, lines, brk)); prev = Y; k += 1
with open(OUT + '/scores.csv', 'w', newline='') as fh: csv.writer(fh).writerows([('clip', 'frame', 'sparkle_px', 'sparkle_lines', 'frame_diff')] + rows)
import collections
by = collections.defaultdict(list)
for r in rows: by[r[0]].append(r)
for c, rs in by.items():
    s = np.array([r[2] for r in rs]); l = np.array([r[3] for r in rs]); b = np.array([r[4] for r in rs])
    print('%-12s frames %5d  sparkle px/frame median %5.0f p90 %5.0f  lines/frame median %4.0f  frames with >=1 streak %3.0f%%  big jumps (diff>3x median) %d'
          % (c, len(rs), np.median(s), np.percentile(s, 90), np.median(l), (s > 0).mean() * 100, (b > 3 * np.median(b) + 4).sum()))
