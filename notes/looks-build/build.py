import json, numpy as np, cv2
S=json.load(open('stats.json')); N=S['neutral']
def fill(v):
    v=np.array(v,float); idx=np.arange(len(v)); ok=~np.isnan(v); return np.interp(idx,idx[ok],v[ok])
def lut(name, tone=.85, shift=1.0, satmax=1.5):   # full strength: at .35/.55 every look collapsed into the same mild tint
    R=S[name]; g=np.linspace(0,1,32)
    r,gg,b=np.meshgrid(g,g,g,indexing='ij')              # r,g,b index
    rgb=np.stack([b,gg,r],-1).astype(np.float32)         # BGR for OpenCV
    lab=cv2.cvtColor(rgb.reshape(-1,1,3),cv2.COLOR_BGR2Lab).reshape(-1,3)
    L,A,B=lab[:,0],lab[:,1],lab[:,2]
    Lg=np.linspace(0,100,401); Lr=np.interp(Lg,N['q'],R['q']); T=Lg+(Lr-Lg)*tone*np.clip(1-(Lg-55)/40,.25,1)   # tone curve: phone -> refs'; whites keep most of their brightness
    # film's curve is smooth and never steeper than ~1.8: a steep step turns a gentle wall gradient into a hard bright disc
    hi=np.clip((Lg-50)/30,0,1); sl=np.clip(np.gradient(T,Lg),.25+.3*hi,1.8-.5*hi); Tn=T[0]+np.concatenate([[0],np.cumsum((sl[1:]+sl[:-1])/2*np.diff(Lg))])
    # highlights: a gentle shoulder that keeps the gradient (a flat top with steep sides reads as a spotlight)
    Tn=Tn+(T[-1]-Tn[-1])*Lg/100; k=np.exp(-.5*(np.arange(-40,41)*.25/4)**2); k/=k.sum()
    Tp=np.pad(Tn,40,mode='edge'); Tn=np.convolve(Tp,k,'valid'); L2=np.interp(L,Lg,Tn)
    centers=np.linspace(6.25,93.75,8)
    ra,rb,rs=fill(R['a']),fill(R['b']),fill(R['sd']); na,nb,ns=fill(N['a']),fill(N['b']),fill(N['sd'])
    sat=np.clip(np.interp(L2,centers,rs)/np.maximum(np.interp(L2,centers,ns),1),.7,satmax)
    # a film stock's cast barely changes with brightness: per-level differences in the refs come from what was photographed
    # (a yellow wall in the mids, a blue sky in the highlights), so keep mostly the overall cast and cap its strength
    da,db=ra-na,rb-nb; da=.3*da+.7*np.nanmean(da); db=.3*db+.7*np.nanmean(db); m=np.hypot(da,db); f=np.minimum(1,12/np.maximum(m,1e-6)); da,db=da*f,db*f
    sa=np.interp(L2,centers,da)*shift; sb=np.interp(L2,centers,db)*shift
    sat=1+(sat-1)*np.clip((97-L2)/37,0,1)       # highlights (sky) keep their colour: no blotches
    # film compresses strong colours instead of stretching them (no neon), and skin keeps its range (no red hands):
    # the boost fades as a colour gets stronger, and skin hues (warm, moderate chroma) are capped at a gentle boost
    Ch=np.hypot(A,B); hue=np.degrees(np.arctan2(B,A))
    sat=1+(sat-1)*np.clip(1-Ch/55,.15,1)
    skin=np.clip(1-np.abs(hue-55)/30,0,1)*np.clip(1-(Ch-15)/35,0,1)*(L2>20)
    sat=sat*(1-skin)+np.minimum(sat,1.2)*skin
    cw=np.clip((99-L2)/34,0,1); cw=cw*cw*(3-2*cw); A2=A*sat+sa*cw; B2=B*sat+sb*cw   # the colour cast fades out before the whites (no dirty yellow whites)
    out=cv2.cvtColor(np.stack([L2,A2,B2],-1).astype(np.float32).reshape(-1,1,3),cv2.COLOR_Lab2BGR).reshape(32,32,32,3)  # [r][g][b]
    out=np.clip(out,0,1)
    img=np.zeros((32,1024,3),np.uint8)
    for bi in range(32): img[:,bi*32:(bi+1)*32]=(out[:,:,bi][...,::-1].transpose(1,0,2)*255+.5).astype(np.uint8)  # rows g, cols r, RGB
    return img
import sys
import re
slug=lambda n: "ref_" + re.sub(r"[^a-z0-9]+", "_", n.lower()).strip("_")
names={"Water glints":"ref_water","Sprinkler sun":"ref_sprinkler","Match light":"ref_match","2004 snapshot":"ref_2004","Blossom haze":"ref_blossom","Blue run":"ref_bluerun","Old print":"ref_print"}
for n in ["Photon hand","Photon ghost","Disposable","35mm point & shoot","Faded print","Sunlit film","Night flash","Shallow focus","Slow shutter","Dusty film","Night haze","Soft focus dream","Star filter","Lens ghosts","Sun glints","Night 800T"]: names[n]=slug(n)
# References dominated by one subject colour (green foliage, pink flowers, green smoke) would tint every photo with that
# subject: for those, keep the tone and saturation, take only a little of the colour shift.
SHIFT = {"Photon hand": .25, "Night flash": .3, "Star filter": .15, "Lens ghosts": .15, "Sun glints": .2, "Soft focus dream": .2, "Night haze": .2, "Shallow focus": .3, "Dusty film": .3, "Sunlit film": .5, "Blossom haze": .6, "Night 800T": .6}
names['Lomo fisheye']='ref_lomo_fisheye'; SHIFT['Lomo fisheye']=.5
names['Analog C03']='ref_c03'   # measured from 516 clean C03 DVR frames: full tone, a little of the colour shift
TONE={'Analog C03':1.0}; SATMAX={}; SHIFT['Analog C03']=.4
names['HD camcorder']='ref_hdcam'; TONE['HD camcorder']=1.0; SHIFT['HD camcorder']=.8   # his Legria HF200: full video tone curve, punchy colour
names['Digicam movie']='ref_digicam'; TONE['Digicam movie']=1.0; SHIFT['Digicam movie']=.6   # his PICT clips: full tone curve, most of the colour
for k,v in names.items():
    im=lut(k, tone=TONE.get(k,.85), shift=SHIFT.get(k, 1.0), satmax=SATMAX.get(k,1.5)); cv2.imwrite(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'../../cam/optics/%s.png'%v), im[...,::-1])
    print(v, im[0,0], im[16,16*32+16], im[31,31*32+31])
