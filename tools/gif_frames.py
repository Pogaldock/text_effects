import sys
from PIL import Image, ImageSequence, ImageDraw
gid=sys.argv[1]; a=int(sys.argv[2]); b=int(sys.argv[3]); H=int(sys.argv[4]) if len(sys.argv)>4 else 150; step=int(sys.argv[5]) if len(sys.argv)>5 else 1
g=Image.open(f"/home/claude/gifsrc/{gid}.gif"); fr=[f.convert("RGB") for f in ImageSequence.Iterator(g)]
idx=list(range(a,min(b,len(fr)),step)); w=int(g.width*H/g.height); cols=max(1,1500//(w+3)); rows=(len(idx)+cols-1)//cols
S=Image.new("RGB",(cols*(w+3),rows*(H+14)),(30,30,30)); d=ImageDraw.Draw(S)
for k,i in enumerate(idx):
    x=(k%cols)*(w+3); y=(k//cols)*(H+14); S.paste(fr[i].resize((w,H)),(x,y+12)); d.text((x+2,y),f"{i}",fill=(255,200,0))
S.save(f"/tmp/sq_{gid}.jpg",quality=85)
