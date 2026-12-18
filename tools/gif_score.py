#!/usr/bin/env python3
"""Score an effect against its GIF: renders the effect at the GIF's own frame times and size, compares ink masks (IoU) per frame.
python3 tools/gif_score.py <gif> <effect> <aspect> [frames e.g. 0:120:1] [params-json-list-file]
With a params list file (JSON list of dicts), scores every set in ONE browser session and prints them ranked."""
import sys,json,subprocess,os
import numpy as np
from PIL import Image, ImageSequence
gif,eid,asp=sys.argv[1],sys.argv[2],sys.argv[3]; rng=sys.argv[4] if len(sys.argv)>4 else "0:9999:1"
sets=json.load(open(sys.argv[5])) if len(sys.argv)>5 else [{}]
g=Image.open(gif); fr=[];du=[]
for f in ImageSequence.Iterator(g): fr.append(np.asarray(f.convert("L"),dtype=float)/255); du.append(f.info.get("duration",40) or 40)
a,b,st=map(int,rng.split(":")); idx=list(range(a,min(b,len(fr)),st)); ts=[sum(du[:i])/1000+.002 for i in idx]
short=min(g.width,g.height)
jobs=[{"effect":eid,"aspect":asp,"times":ts,"out":f"/tmp/_s{k}","params":p,"res":short} for k,p in enumerate(sets)]
json.dump(jobs,open("/tmp/_s.json","w"))
r=subprocess.run([sys.executable,"tools/render.py","--multi","/tmp/_s.json"],capture_output=True,text=True,cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if "FAIL" in r.stdout: print(r.stdout[-800:])
def mask(a):
    bgw=a.mean()>.5; return (a<.5) if bgw else (a>.5)
res=[]
for k,p in enumerate(sets):
    ious=[]
    for j,i in enumerate(idx):
        im=np.asarray(Image.open(f"/tmp/_s{k}_{j}.png").convert("L").resize((g.width,g.height)),dtype=float)/255
        A=mask(fr[i]); B=mask(im); u=(A|B).sum(); ious.append((A&B).sum()/u if u else 1)
    res.append((float(np.mean(ious)),p,[round(x,2) for x in ious]))
res.sort(key=lambda x:-x[0])
for s,p,ious in res[:8]: print(round(s,4),json.dumps(p))
if len(sets)==1: print("per frame:",res[0][2])
