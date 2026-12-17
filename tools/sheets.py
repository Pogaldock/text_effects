#!/usr/bin/env python3
"""Render a contact sheet of every effect (or the ones named) into one folder: python3 tools/sheets.py out/ [ids...]"""
import json,subprocess,sys,os
out=sys.argv[1]; ids=sys.argv[2:]
os.makedirs(out,exist_ok=True)
if not ids:
    ids=[e["id"] for e in json.loads(subprocess.run([sys.executable,"tools/render.py","--list"],capture_output=True,text=True).stdout)]
for i in ids:
    r=subprocess.run([sys.executable,"tools/render.py","--effect",i,"--stills","6","--res","540","--out",f"{out}/{i}.jpg"],capture_output=True,text=True)
    print(i, (r.stdout.strip().splitlines() or [""])[-1], r.stderr[-300:] if r.returncode else "")
