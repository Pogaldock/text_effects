#!/usr/bin/env python3
"""Catches the mistakes that keep recurring in effects code. Exit 1 on any finding.
  - a // comment followed by more code on the same line inside a shader template (silently deletes that code)
  - redeclaring a header uniform (uP, uA, uB, uC, uSeed, ...) in an effect shader (compile error -> blank effect)"""
import re, glob, sys
HEADER = {"uRes","uTime","uP","uSeed","uTransparent","uWordCount","uScale","uInk","uBg","uText","uSDF","uPrev","uA","uB","uC","uWords","uBox"}
bad = 0
for f in sorted(glob.glob("effects/*.js")) + ["fxkit.js", "fxlib.js", "finish.js"]:
    s = open(f, encoding="utf-8").read(); inside = False
    for n, line in enumerate(s.split("\n"), 1):
        # shader text sits between backticks: track whether this line is inside one
        ticks = line.count("`")
        seg = line
        if inside or ticks:
            m = re.search(r"(?<![:\"'])//[^`\n]*?;\s*\S", seg.split("`")[-1] if not inside else seg)
            if (inside or ticks % 2 == 1 or ticks >= 2) and re.search(r"//.*\b(float|vec[234]|o=|uniform|return|if\(|for\(|u[A-Z]\w*:)", seg.split("//", 1)[1] if "//" in seg and "://" not in seg else ""):
                code_after = seg.split("//", 1)[1]
                if re.search(r";\s*(float|vec[234]|o=|o =|if\(|for\(|return)\b|\bu[A-Z]\w*:\s", code_after):
                    print(f"{f}:{n}: code after a // comment on the same line (it is commented out): {line.strip()[:110]}"); bad += 1
        if ticks % 2 == 1: inside = not inside
        if "precision" in line or "out vec2 vT" in line: continue   # standalone programs have their own header
        for m in re.finditer(r"uniform\s+(?:float|vec[234]|sampler2D|int)\s+([^;]+);", line):
            for name in re.split(r"[\s,]+", m.group(1)):
                name = name.split("[")[0]
                if name in HEADER: print(f"{f}:{n}: redeclares header uniform {name}"); bad += 1
for f in sorted(glob.glob("effects/*.js")) + ["fxkit.js", "fxlib.js", "finish.js", "app.js", "engine.js"]:
    for n, line in enumerate(open(f, encoding="utf-8").read().split("\n"), 1):
        if "//" not in line or "://" in line: continue
        tail = line.split("//", 1)[1]
        if line.lstrip().startswith("//"): continue
        if re.search(r"(\}\s*\)\s*;|\}\s*\}\s*\)\s*;?|\}\s*\)\s*\)\s*;)\s*$", tail):
            print(f"{f}:{n}: code after a // comment (commented out): {line.strip()[:110]}"); bad += 1
print("lint:", "OK" if not bad else f"{bad} problem(s)"); sys.exit(1 if bad else 0)
