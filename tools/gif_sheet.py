import sys
from PIL import Image, ImageSequence, ImageDraw
gid=sys.argv[1]; n=int(sys.argv[2]) if len(sys.argv)>2 else 12; H=int(sys.argv[3]) if len(sys.argv)>3 else 300
g=Image.open(f"/home/claude/gifsrc/{gid}.gif"); fr=[f.convert("RGB") for f in ImageSequence.Iterator(g)]
du=[f.info.get("duration",40) for f in ImageSequence.Iterator(Image.open(f"/home/claude/gifsrc/{gid}.gif"))]
idx=[int(len(fr)*k/n) for k in range(n)]; w=int(g.width*H/g.height); cols=4 if w<500 else 3
rows=(n+cols-1)//cols; S=Image.new("RGB",(cols*(w+4),rows*(H+18)),(30,30,30)); d=ImageDraw.Draw(S)
for k,i in enumerate(idx):
    x=(k%cols)*(w+4); y=(k//cols)*(H+18); S.paste(fr[i].resize((w,H)),(x,y+16)); d.text((x+3,y+2),f"f{i} t={sum(du[:i])/1000:.2f}s",fill=(255,200,0))
S.save(f"/tmp/fr_{gid}.jpg",quality=88); print(len(fr),sum(du))
