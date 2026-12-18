#!/usr/bin/env python3
"""Flipbook edit: one image (or text) cutting between effects like flipbook pages, frame-exact and seamlessly looping.
A sequence file (JSON) lists [effect, frames, start] steps. start = where in that effect's own animation the step begins (seconds;
default "best" = the effect's strongest-looking moment from flipbooks/best.json, else 40% in). Frames within a step advance in real time.
  python3 tools/flipbook.py plan  seq.json                   -> prints frames / seconds per effect
  python3 tools/flipbook.py jobs  seq.json part total out/   -> render jobs for one machine's share (grouped by effect: each
                                                                effect loads once), frames written as out/f00000.png ...
Sequence file: {"fps":30, "aspect":"9:16", "res":2160, "image":"images/symbioze-logo.png", "fin":{"on":true,"preset":"Soft colour grain"},
                "steps":[["heat-glow",7],["retro-titles",2],...]}"""
import json, sys, os
def frames(seq, dur=None, best=None):
    """list of (effect, time in that effect) per output frame"""
    out, fps = [], seq.get("fps", 30)
    for st in seq["steps"]:
        eid, n = st[0], int(st[1]); s0 = st[2] if len(st) > 2 and st[2] is not None else None
        if s0 is None: s0 = (best or {}).get(eid, .4) * (dur or {}).get(eid, 2)
        out += [(eid, s0 + j / fps) for j in range(n)]
    return out
cmd, path = sys.argv[1], sys.argv[2]; seq = json.load(open(path)); fps = seq.get("fps", 30)
here = os.path.dirname(os.path.abspath(__file__))
best = json.load(open(os.path.join(here, "..", "flipbooks", "best.json"))) if os.path.exists(os.path.join(here, "..", "flipbooks", "best.json")) else {}
dur = {e["id"]: e["duration"] for e in json.load(open(os.environ["FX_LIST"]))} if os.environ.get("FX_LIST") else {}
F = frames(seq, dur, best)
if cmd == "plan":
    print(f"{len(F)} frames = {len(F)/fps:.2f} s at {fps} fps, {len(set(e for e, _ in F))} effects")
elif cmd == "jobs":
    part, total, out = int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]; os.makedirs(out, exist_ok=True)
    mine = [k for k in range(len(F)) if k % total == part - 1]
    by = {}
    for k in mine: by.setdefault(F[k][0], []).append(k)
    jobs = [{"effect": e, "aspect": seq.get("aspect", "9:16"), "res": seq.get("res", 1080), "image": seq.get("image"),
             "state": {"fin": seq.get("fin", {"on": True, "preset": "Soft colour grain"}), **({"text": seq["text"]} if seq.get("text") else {})},
             "times": [F[k][1] + 1e-4 for k in ks], "names": [os.path.join(out, f"f{k:05d}.png") for k in ks], "out": out} for e, ks in by.items()]
    json.dump(jobs, sys.stdout)
