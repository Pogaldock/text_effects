#!/usr/bin/env python3
"""Small looping preview of every effect for the effect list: thumbs/<id>.mp4 (square, centre of the frame).
  python3 tools/thumbs.py            # all effects
  python3 tools/thumbs.py ember-streak drip-melt   # just these"""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = os.path.join(ROOT, "tools", "render.py")
done = {"stretch-echo", "liquid-pulse", "ember-streak"} if "--resume" in sys.argv else set()
ids = [a for a in sys.argv[1:] if a != "--resume"] or [e["id"] for e in json.loads(subprocess.run([sys.executable, R, "--list"], capture_output=True, text=True).stdout)]
for i in [x for x in ids if x not in done]:
    tmp = f"/tmp/_thumb_{i}.mp4"; out = os.path.join(ROOT, "thumbs", f"{i}.mp4")
    r = subprocess.run([sys.executable, R, "--effect", i, "--res", "288", "--fps", "12", "--seconds", "3", "--out", tmp], capture_output=True, text=True)
    if r.returncode or not os.path.exists(tmp): print("FAIL", i, r.stderr[-300:]); continue
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-t", "6", "-vf", "crop='min(iw,ih)*0.7':'min(iw,ih)*0.7',scale=220:220:flags=lanczos", "-an", "-c:v", "libx264", "-preset", "veryfast",
                    "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], check=True)
    os.remove(tmp); print("ok", i, os.path.getsize(out) // 1024, "KB", flush=True)
