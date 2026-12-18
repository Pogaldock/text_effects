#!/usr/bin/env python3
"""Side by side: source GIF frames (top) vs the effect (bottom) at the same moments of the loop.
python3 tools/compare.py <effect-id> <gif-path> [out.jpg] [n]"""
import sys,subprocess,io,json,os
from PIL import Image, ImageSequence, ImageDraw
eid,gif=sys.argv[1],sys.argv[2]; out=sys.argv[3] if len(sys.argv)>3 else f"/tmp/cmp_{eid}.jpg"; n=int(sys.argv[4]) if len(sys.argv)>4 else 8
g=Image.open(gif); fr=[];du=[]
for f in ImageSequence.Iterator(g): fr.append(f.convert("RGB")); du.append(f.info.get("duration",40) or 40)
T=sum(du); ts=[T*(i+.5)/n for i in range(n)]
def at(t):
    acc=0
    for f,d in zip(fr,du):
        acc+=d
        if acc>=t: return f
    return fr[-1]
H=300; top=[at(t).resize((int(g.width*H/g.height),H)) for t in ts]
r=g.width/g.height; aspect=min({"9:16":9/16,"1:1":1,"4:5":.8,"4:3":4/3,"16:9":16/9}.items(),key=lambda kv:abs(kv[1]-r))[0]
tmp="/tmp/_cmpdir"; import shutil; shutil.rmtree(tmp,ignore_errors=True); os.makedirs(tmp,exist_ok=True)
bot=[]
for i,t in enumerate(ts):
    p=f"{tmp}/{i}.png"
    subprocess.run([sys.executable,"tools/render.py","--effect",eid,"--aspect",aspect,"--res","480","--at",str(t/1000*1.0),"--out",p],capture_output=True)
    bot.append(Image.open(p).convert("RGB").resize((top[0].width,H)) if os.path.exists(p) else Image.new("RGB",(top[0].width,H)))
W=sum(x.width+4 for x in top); S=Image.new("RGB",(W,2*H+30),(25,25,25)); d=ImageDraw.Draw(S); x=0
for a,b,t in zip(top,bot,ts): S.paste(a,(x,0)); S.paste(b,(x,H+30)); d.text((x+4,H+8),f"{t/1000:.2f}s",fill=(255,80,80)); x+=a.width+4
S.thumbnail((2000,2000)); S.save(out,quality=86); print(out)
