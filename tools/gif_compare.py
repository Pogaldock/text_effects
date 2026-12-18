# frame-exact compare: n consecutive GIF frames (from a, every step) vs the effect at the same times
import json,subprocess,sys
from PIL import Image, ImageSequence
gid,eid,asp=sys.argv[1],sys.argv[2],sys.argv[3]; a=int(sys.argv[4]) if len(sys.argv)>4 else 0; n=int(sys.argv[5]) if len(sys.argv)>5 else 16; step=int(sys.argv[6]) if len(sys.argv)>6 else 1
H=int(sys.argv[7]) if len(sys.argv)>7 else 170
g=Image.open(f"/home/claude/gifsrc/{gid}.gif"); fr=[];du=[]
for f in ImageSequence.Iterator(g): fr.append(f.convert("RGB")); du.append(f.info.get("duration",40) or 40)
idx=[(a+k*step)%len(fr) for k in range(n)]; ts=[sum(du[:i])/1000+.002 for i in idx]
json.dump([{"effect":eid,"aspect":asp,"times":ts,"out":"/tmp/_q"}],open("/tmp/_q.json","w"))
r=subprocess.run([sys.executable,"tools/render.py","--multi","/tmp/_q.json","--res","300"],cwd="/home/claude/text_effects",capture_output=True,text=True)
if "FAIL" in r.stdout: print(r.stdout[-600:])
w=int(g.width*H/g.height); cols=min(n,max(1,1560//(w+3))); rows=(n+cols-1)//cols
S=Image.new("RGB",(cols*(w+3),rows*(2*H+10)),(40,40,40))
for k in range(n):
    x=(k%cols)*(w+3); y=(k//cols)*(2*H+10)
    S.paste(fr[idx[k]].resize((w,H)),(x,y))
    try: S.paste(Image.open(f"/tmp/_q_{k}.png").convert("RGB").resize((w,H)),(x,y+H+3))
    except Exception: pass
S.save("/tmp/q.jpg",quality=85)
