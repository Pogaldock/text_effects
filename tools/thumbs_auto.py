#!/usr/bin/env python3
"""Which effects need a new thumbnail: missing thumbs/<id>.mp4, or the effect's code changed since its thumb was made.
  python3 tools/thumbs_auto.py stale [part total]   -> prints ids (one machine's share)
  python3 tools/thumbs_auto.py mark                 -> records current code hashes for every effect that has a thumb
Hashes live in thumbs/manifest.json, so editing an effect re-renders its thumbnail automatically (GitHub workflow thumbs.yml)."""
import hashlib, json, os, re, sys, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAN = os.path.join(ROOT, "thumbs", "manifest.json")
def blocks():
    out = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "effects", "*.js"))):
        s = open(f, encoding="utf-8").read()
        starts = [m.start() for m in re.finditer(r"FX\.register\(\{\s*id:\s*\"", s)] + [len(s)]
        for a, b in zip(starts, starts[1:]):
            m = re.match(r"FX\.register\(\{\s*id:\s*\"([^\"]+)\"", s[a:]); out[m.group(1)] = hashlib.sha1(s[a:b].encode()).hexdigest()[:12]
    return out
cur = blocks(); man = json.load(open(MAN)) if os.path.exists(MAN) else {}
if sys.argv[1] == "stale":
    ids = sorted(i for i, h in cur.items() if man.get(i) != h or not os.path.exists(os.path.join(ROOT, "thumbs", f"{i}.mp4")))
    if len(sys.argv) > 3: p, n = int(sys.argv[2]), int(sys.argv[3]); ids = ids[p - 1::n]
    print(" ".join(ids))
elif sys.argv[1] == "mark":
    for i, h in cur.items():
        if os.path.exists(os.path.join(ROOT, "thumbs", f"{i}.mp4")): man[i] = h
    json.dump(man, open(MAN, "w"), indent=0, sort_keys=True); print(len(man), "thumbs up to date")
