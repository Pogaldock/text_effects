# Lens point-spread function from a dirty-aperture model, following Wu et al. 2021 ("How to Train Neural Networks for
# Flare Removal", arXiv 2011.12485, Sec. 4.1 + App. A) and Flare7K (arXiv 2210.06570):
#   pupil P = A(u,v) * exp(i*phi), A = clear disc x dust dots x polyline scratches (random width, opacity, 1-16 bends),
#   phi = defocus k*(u^2+v^2)/2*Wm (Wm ~ N(0, (5/k550)^2)), PSF_lambda = |FFT(P)|^2, sampled over the lamp's spectrum
#   (HPS sodium 560-630 nm, or white LED broadband) and mapped to RGB with Gaussian channel responses.
# Output: log-encoded RGB PSF (cam/optics/psf_<name>.png) the camera page stamps on every light.
import numpy as np, cv2, sys
name=sys.argv[1]; seed=int(sys.argv[2]); spectrum=sys.argv[3]; dirt_k=float(sys.argv[4]) if len(sys.argv)>4 else 1.   # e.g. dirty 7 led 0.35 (dirt_k scales the paper's scratch/dust counts: a cleaner or dirtier lens)
N=1024; rng=np.random.default_rng(seed); R=.2
y,x=np.mgrid[-1:1:N*1j,-1:1:N*1j]; A=(x*x+y*y<R*R).astype(np.float32)
if name.startswith('oct'):   # a camcorder iris with 8 straight blades -> 8 spikes (4 lines through the sun, his Legria HF200 clips)
    phi=np.radians(0.); ang=np.arctan2(y,x)-phi; sec=np.pi/4
    rr=np.hypot(x,y)*np.cos((ang % sec)-sec/2)
    A=(rr<R*np.cos(sec/2)).astype(np.float32)
if name.startswith('hex'):   # a cheap camera's iris: 6 straight blades -> thin spikes along the edge normals (fixed angles)
    phi=np.radians(10.); ang=np.arctan2(y,x)-phi; sec=np.pi/3
    rr=np.hypot(x,y)*np.cos((ang % sec)-sec/2)   # distance measured along the nearest edge normal
    A=(rr<R*np.cos(sec/2)).astype(np.float32)
def seg_mask(p0,p1,w):
    d=p1-p0; L=np.hypot(*d)+1e-9; t=np.clip(((x-p0[0])*d[0]+(y-p0[1])*d[1])/L**2,0,1)
    return np.hypot(x-(p0[0]+t*d[0]), y-(p0[1]+t*d[1]))<w
S=R/3000.                                                        # paper units: aperture radius 3000 px
dirt=np.ones_like(A)
for _ in range(max(1,int(rng.normal(30,5)*dirt_k))):                     # dust: n ~ N(30,5^2), radius U(0, r_max), r_max ~ N(100,50^2)
    rm=abs(rng.normal(100,50))*S; r=rng.uniform(0,rm); c=rng.uniform(-R,R,2); op=rng.uniform(0,1)
    dirt*=1-op*(((x-c[0])**2+(y-c[1])**2)<r*r)
for _ in range(max(1,int(rng.normal(30,5)*dirt_k))):                     # scratches: polylines, U(1,16) segments, width U(0,w_max), w_max ~ N(20,5^2)
    nseg=rng.integers(1,17); wm=abs(rng.normal(20,5))*S; w=rng.uniform(0,wm); op=rng.uniform(0,1)
    p=rng.uniform(-R,R,2); a=rng.uniform(0,2*np.pi); m=np.zeros_like(A,bool)
    for _ in range(nseg):
        a+=rng.normal(0,.35); L=rng.uniform(.02,.12)*R*4; q=p+L*np.array([np.cos(a),np.sin(a)])
        m|=seg_mask(p,q,max(w,1.5/N)); p=q
    dirt*=1-op*m
A=A*dirt
if name.startswith('starfilter'):                                  # star filter: etched glass, parallel grooves in 2 (cross) or 3 (6-point) directions
    sets=3 if '6' in name else 2; per=.012
    for kset in range(sets):
        a=kset*np.pi/sets+.3; u=x*np.cos(a)+y*np.sin(a)
        g=np.random.default_rng(seed*10+kset); pos=np.sort(g.uniform(-R,R,int(2*R/.012)))   # engraved lines at random places: no grating order, a continuous white streak
        w=g.uniform(.002,.005,len(pos)); dep=g.uniform(.04,.12,len(pos))
        line=np.zeros_like(A)
        for p0,w0,d0 in zip(pos,w,dep): line=np.maximum(line,d0*(np.abs(u-p0)<w0))
        A=A*(1-line)
k550=2*np.pi/550e-9; Wm=rng.normal(0,5/k550)
lam=np.arange(380,741,5)
if spectrum=="hps": spd=np.exp(-((lam-590)/22)**2)+.15*np.exp(-((lam-500)/30)**2)   # sodium: narrow orange band (+ weak blue-green)
else: spd=np.exp(-((lam-455)/12)**2)*.8+np.exp(-((lam-570)/70)**2)                 # white LED: blue pump + broad phosphor
SRF={c:np.exp(-((lam-mu)/55)**2) for c,mu in (("r",630),("g",550),("b",470))}
P=np.zeros((N,N,3)); rr=(x*x+y*y)/(R*R)
for i,l in enumerate(lam):
    if spd[i]<.02: continue
    k=2*np.pi/(l*1e-9); phase=k*Wm*rr*.5                          # defocus
    F=np.abs(np.fft.fftshift(np.fft.fft2(A*np.exp(1j*phase))))**2
    s=550/l; F=cv2.resize(F,None,fx=1/s,fy=1/s,interpolation=cv2.INTER_LINEAR)  # PSF scale grows with wavelength
    h=(F.shape[0]-N)//2
    F=F[h:h+N,h:h+N] if h>=0 else cv2.copyMakeBorder(F,-h,N-F.shape[0]+h,-h,N-F.shape[1]+h,cv2.BORDER_CONSTANT,0)
    for j,c in enumerate("bgr"): P[...,j]+=F*spd[i]*SRF[c][i]
P=cv2.GaussianBlur(P,(0,0),1.6)                                   # finite lamp size averages residual speckle
c=N//2; P=P[c-256:c+256,c-256:c+256]; P=P/P.reshape(-1,3).sum(0)*P.reshape(-1,3).sum(0).mean(); P=P/P[256,256].max()   # neutral: the lamp's own colour is applied in the app
Lg=np.clip((np.log10(np.maximum(P,1e-7))+7)/7,0,1)
cv2.imwrite(f'psf_{name}.png',(Lg*255).astype(np.uint8)); cv2.imwrite(f'pupil_{name}.png',(A*255).astype(np.uint8))
print('ok',name,'Wm',Wm)
