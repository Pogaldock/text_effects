# Point-spread function of a lens from a model of its aperture + front-glass contamination (Fourier optics):
# PSF(lambda) = |FFT(pupil)|^2, scaled with wavelength (red spreads wider than blue). Dirt = multiplicative mask on the
# clear pupil (Flare7K; Wu et al. 2021). Scratches = thin opaque lines -> streaks perpendicular to them; grease = smeared
# low-transmission patches with fine ridges -> soft fans; dust = small dots -> faint fine speckle. Output: a log-scaled RGB
# PSF texture the camera page applies to every light source.
import numpy as np, cv2, json, sys
N=1024; rng=np.random.default_rng(int(sys.argv[2]) if len(sys.argv)>2 else 7)
def pupil(kind):
    y,x=np.mgrid[-1:1:N*1j,-1:1:N*1j]; R=.22                   # pupil radius in the FFT field (sets the PSF scale)
    A=(x*x+y*y<R*R).astype(np.float32)
    if kind=="dirty":
        m=np.ones_like(A)
        for _ in range(9):                                     # scratches: thin straight-ish lines at random angles, random length
            a=rng.uniform(0,np.pi); c=rng.uniform(-R,R,2); L=rng.uniform(.3,1.)*R; w=rng.uniform(.0015,.004)
            d=np.abs((x-c[0])*np.sin(a)-(y-c[1])*np.cos(a)); t=(x-c[0])*np.cos(a)+(y-c[1])*np.sin(a)
            m*=1-.85*((d<w)&(np.abs(t)<L))
        for _ in range(4):                                     # grease smears: soft patches with fine parallel ridges (fans)
            a=rng.uniform(0,np.pi); c=rng.uniform(-R*.7,R*.7,2); s=rng.uniform(.04,.1)
            g=np.exp(-((x-c[0])**2+(y-c[1])**2)/(2*s*s)); u=(x-c[0])*np.cos(a)+(y-c[1])*np.sin(a); ridge=cv2.GaussianBlur((rng.random((N,N))>.5).astype(np.float32),(0,0),1.5)   # irregular fine ridges (fingerprint), not a grating
            m*=1-.35*g*ridge
        for _ in range(60):                                    # dust
            c=rng.uniform(-R,R,2); r=rng.uniform(.002,.006); m*=1-.9*(((x-c[0])**2+(y-c[1])**2)<r*r)
        A=A*m
    return A
def psf(A,scale):
    P=np.abs(np.fft.fftshift(np.fft.fft2(A)))**2
    if scale!=1: P=cv2.resize(P,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA); h=(P.shape[0]-N)//2
    if scale>1: P=P[h:h+N,h:h+N]
    elif scale<1: P=cv2.copyMakeBorder(P,(N-P.shape[0])//2,N-P.shape[0]-(N-P.shape[0])//2,(N-P.shape[1])//2,N-P.shape[1]-(N-P.shape[1])//2,cv2.BORDER_CONSTANT,0)
    return P
kind=sys.argv[1] if len(sys.argv)>1 else "dirty"
A=pupil(kind)
# broadband light: average 15 wavelengths (450-650 nm) into R, G, B with rough sensor sensitivities -> speckle averages out
lams=np.linspace(.82,1.18,15); P=np.zeros((N,N,3))
for l in lams:
    q=psf(A,l); wl=450+(l-.82)/.36*200
    w=np.array([np.exp(-((wl-460)/40)**2), np.exp(-((wl-540)/45)**2), np.exp(-((wl-610)/45)**2)])   # B G R
    P+=q[...,None]*w
P=cv2.GaussianBlur(P,(0,0),2.2)                                # a real lamp has size: blurs the fine fringes
c=N//2; P=P[c-256:c+256,c-256:c+256]; P=P/P[256,256].max()
# store the halo/ray part only (the core is the lamp itself): log scale so faint rays survive 8 bits
L=np.log10(np.maximum(P,1e-7))+7; L=np.clip(L/7,0,1)
cv2.imwrite(f'psf_{kind}.png',(L*255).astype(np.uint8)); cv2.imwrite(f'pupil_{kind}.png',(A*255).astype(np.uint8))
print('ok',kind)
