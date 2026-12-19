import json, numpy as np, cv2
S=json.load(open('stats.json')); N=S['neutral']
def fill(v):
    v=np.array(v,float); idx=np.arange(len(v)); ok=~np.isnan(v); return np.interp(idx,idx[ok],v[ok])
def lut(name, tone=.85, shift=1.0, satmax=2.6):   # full strength: at .35/.55 every look collapsed into the same mild tint
    R=S[name]; g=np.linspace(0,1,32)
    r,gg,b=np.meshgrid(g,g,g,indexing='ij')              # r,g,b index
    rgb=np.stack([b,gg,r],-1).astype(np.float32)         # BGR for OpenCV
    lab=cv2.cvtColor(rgb.reshape(-1,1,3),cv2.COLOR_BGR2Lab).reshape(-1,3)
    L,A,B=lab[:,0],lab[:,1],lab[:,2]
    Lr=np.interp(L,N['q'],R['q']); L2=L+(Lr-L)*tone*np.clip(1-(L-55)/40,.25,1)   # tone curve: phone -> refs'; whites keep most of their brightness (prints have paper white; some ref scans never reach it)
    centers=np.linspace(6.25,93.75,8)
    ra,rb,rs=fill(R['a']),fill(R['b']),fill(R['sd']); na,nb,ns=fill(N['a']),fill(N['b']),fill(N['sd'])
    sat=np.clip(np.interp(L2,centers,rs)/np.maximum(np.interp(L2,centers,ns),1),.7,satmax)
    sa=np.interp(L2,centers,ra-na)*shift; sb=np.interp(L2,centers,rb-nb)*shift
    sat=1+(sat-1)*np.clip((88-L2)/30,0,1)       # highlights (sky) keep their colour: no blotches
    # film compresses strong colours instead of stretching them (no neon), and skin keeps its range (no red hands):
    # the boost fades as a colour gets stronger, and skin hues (warm, moderate chroma) are capped at a gentle boost
    Ch=np.hypot(A,B); hue=np.degrees(np.arctan2(B,A))
    sat=1+(sat-1)*np.clip(1-Ch/55,.15,1)
    skin=np.clip(1-np.abs(hue-55)/30,0,1)*np.clip(1-(Ch-15)/35,0,1)*(L2>20)
    sat=sat*(1-skin)+np.minimum(sat,1.2)*skin
    A2=A*sat+sa*np.clip((82-L2)/27,0,1); B2=B*sat+sb*np.clip((82-L2)/27,0,1)   # the colour cast fades out before the whites (no dirty yellow whites)
    out=cv2.cvtColor(np.stack([L2,A2,B2],-1).astype(np.float32).reshape(-1,1,3),cv2.COLOR_Lab2BGR).reshape(32,32,32,3)  # [r][g][b]
    out=np.clip(out,0,1)
    img=np.zeros((32,1024,3),np.uint8)
    for bi in range(32): img[:,bi*32:(bi+1)*32]=(out[:,:,bi][...,::-1].transpose(1,0,2)*255+.5).astype(np.uint8)  # rows g, cols r, RGB
    return img
import sys
import re
slug=lambda n: "ref_" + re.sub(r"[^a-z0-9]+", "_", n.lower()).strip("_")
names={"Water glints":"ref_water","Sprinkler sun":"ref_sprinkler","Match light":"ref_match","2004 snapshot":"ref_2004","Blossom haze":"ref_blossom","Blue run":"ref_bluerun","Old print":"ref_print"}
for n in ["Photon hand","Photon ghost","Disposable","35mm point & shoot","Faded print","Sunlit film","Night flash","Shallow focus","Slow shutter","Dusty film","Night haze","Soft focus dream","Star filter","Lens ghosts","Sun glints"]: names[n]=slug(n)
# References dominated by one subject colour (green foliage, pink flowers, green smoke) would tint every photo with that
# subject: for those, keep the tone and saturation, take only a little of the colour shift.
SHIFT = {"Photon hand": .25, "Night flash": .3, "Star filter": .15, "Lens ghosts": .15, "Sun glints": .2, "Soft focus dream": .2, "Night haze": .2, "Shallow focus": .3, "Dusty film": .3, "Sunlit film": .5, "Blossom haze": .6}
for k,v in names.items():
    im=lut(k, shift=SHIFT.get(k, 1.0)); cv2.imwrite(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'../../cam/optics/%s.png'%v), im[...,::-1])
    print(v, im[0,0], im[16,16*32+16], im[31,31*32+31])
