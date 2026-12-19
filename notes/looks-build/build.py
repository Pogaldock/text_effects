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
    Lr=np.interp(L,N['q'],R['q']); L2=L+(Lr-L)*tone        # tone curve: neutral phone distribution -> the refs'
    centers=np.linspace(6.25,93.75,8)
    ra,rb,rs=fill(R['a']),fill(R['b']),fill(R['sd']); na,nb,ns=fill(N['a']),fill(N['b']),fill(N['sd'])
    sat=np.clip(np.interp(L2,centers,rs)/np.maximum(np.interp(L2,centers,ns),1),.7,satmax)
    sa=np.interp(L2,centers,ra-na)*shift; sb=np.interp(L2,centers,rb-nb)*shift
    sat=1+(sat-1)*np.clip((88-L2)/30,0,1)       # highlights (sky) keep their colour: no blotches
    A2=A*sat+sa*np.clip((95-L2)/25,0,1); B2=B*sat+sb*np.clip((95-L2)/25,0,1)
    out=cv2.cvtColor(np.stack([L2,A2,B2],-1).astype(np.float32).reshape(-1,1,3),cv2.COLOR_Lab2BGR).reshape(32,32,32,3)  # [r][g][b]
    out=np.clip(out,0,1)
    img=np.zeros((32,1024,3),np.uint8)
    for bi in range(32): img[:,bi*32:(bi+1)*32]=(out[:,:,bi][...,::-1].transpose(1,0,2)*255+.5).astype(np.uint8)  # rows g, cols r, RGB
    return img
import sys
names={"Water glints":"ref_water","Sprinkler sun":"ref_sprinkler","Match light":"ref_match","2004 snapshot":"ref_2004","Blossom haze":"ref_blossom","Blue run":"ref_bluerun","Old print":"ref_print"}
for k,v in names.items():
    im=lut(k); cv2.imwrite('/home/claude/text_effects/cam/optics/%s.png'%v, im[...,::-1])
    print(v, im[0,0], im[16,16*32+16], im[31,31*32+31])
