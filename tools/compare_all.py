#!/usr/bin/env python3
"""Compare many effects against their GIFs in ONE browser session.
python3 tools/compare_all.py outdir effect=gifpath [effect=gifpath ...]  -> outdir/<effect>.jpg (GIF frames top, effect bottom)"""
import sys,subprocess,json,os
from PIL import Image, ImageSequence, ImageDraw
outdir=sys.argv[1]; os.makedirs(outdir,exist_ok=True); pairs=[a.split("=",1) for a in sys.argv[2:]]; n=8; jobs=[]; meta={}
AS={"9:16":9/16,"1:1":1,"4:5":.8,"4:3":4/3,"16:9":16/9}
for eid,gif in pairs:
    g=Image.open(gif); fr=[];du=[]
    for f in ImageSequence.Iterator(g): fr.append(f.convert("RGB")); du.append(f.info.get("duration",40) or 40)
    T=sum(du); ts=[T*(i+.5)/n for i in range(n)]
    def at(t,fr=fr,du=du):
        acc=0
        for f,d in zip(fr,du):
            acc+=d
            if acc>=t: return f
        return fr[-1]
    r=g.width/g.height; asp=min(AS.items(),key=lambda kv:abs(kv[1]-r))[0]
    meta[eid]=([at(t) for t in ts],ts)
    jobs.append({"effect":eid,"aspect":asp,"times":[t/1000 for t in ts],"out":f"/tmp/_ca_{eid}"})
json.dump(jobs,open("/tmp/_ca.json","w"))
p=subprocess.run([sys.executable,"tools/render.py","--multi","/tmp/_ca.json","--res","360"],capture_output=True,text=True); print(p.stdout[-3000:],p.stderr[-2000:])
for eid,(top,ts) in meta.items():
    H=240; top=[x.resize((max(1,int(x.width*H/x.height)),H)) for x in top]; bot=[]
    for i in range(n):
        f=f"/tmp/_ca_{eid}_{i}.png"; bot.append(Image.open(f).convert("RGB").resize((top[0].width,H)) if os.path.exists(f) and os.path.getsize(f)>0 else Image.new("RGB",(top[0].width,H),(80,0,0)))
    W=sum(x.width+4 for x in top); S=Image.new("RGB",(W,2*H+24),(25,25,25)); d=ImageDraw.Draw(S); x=0
    for a,b,t in zip(top,bot,ts): S.paste(a,(x,0)); S.paste(b,(x,H+24)); d.text((x+4,H+6),f"{eid} {t/1000:.2f}s",fill=(255,80,80)); x+=a.width+4
    S.thumbnail((1800,1800)); S.save(f"{outdir}/{eid}.jpg",quality=84)
