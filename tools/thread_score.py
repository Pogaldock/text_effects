# score: per-thread centre+thickness error through letter columns at peak frames (theirs vs mine). lower = better
import json,subprocess,sys,itertools,numpy as np
from PIL import Image

def lines(a,x):
    col=a[:,x-1:x+2].mean(1)<128; out=[]; y=0; H=len(col)
    while y<H:
        if col[y]:
            y0=y
            while y<H and col[y]: y+=1
            out.append(((y0+y-1)/2,y-y0))
        y+=1
    return out
g=Image.open('/home/claude/gifsrc/0153.gif'); PK=[2,27,52,77,102,127,152]; G={}
for f in PK: g.seek(f); G[f]=np.asarray(g.convert('L'),float)
sets=json.load(open(sys.argv[1])); jobs=[]
for k,p in enumerate(sets):
    jobs.append({"effect":"line-press","aspect":"4:3","times":[f*.03+.002 for f in PK],"out":f"/tmp/ps{k}","params":p})
json.dump(jobs,open('/tmp/psj.json','w')); subprocess.run([sys.executable,'tools/render.py','--multi','/tmp/psj.json','--res','720'],capture_output=True)
res=[]
for k,p in enumerate(sets):
    err=0;n=0
    for m,f in enumerate(PK):
        B=np.asarray(Image.open(f"/tmp/ps{k}_{m}.png").convert('L').resize((480,360)),float)
        for x in range(120,361,20):
            la=lines(G[f],x); lb=lines(B,x)
            if len(la)!=len(lb): err+=60*abs(len(la)-len(lb)); n+=1; continue
            err+=sum(abs(a[0]-b[0])+2*abs(a[1]-b[1]) for a,b in zip(la,lb))/len(la); n+=1
    res.append((err/n,p))
for e,p in sorted(res,key=lambda r:r[0])[:4]: print(round(e,2),json.dumps(p))
