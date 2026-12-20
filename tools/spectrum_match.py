import cv2, numpy as np, glob, sys, json
B=np.linspace(0,.5,13)
def spec(g):
    g=g.astype(np.float32); g-=g.mean(); h,w=g.shape
    win=np.outer(np.hanning(h),np.hanning(w)); F=np.abs(np.fft.fftshift(np.fft.fft2(g*win)))**2
    fy=np.fft.fftshift(np.fft.fftfreq(h)); fx=np.fft.fftshift(np.fft.fftfreq(w)); R=np.hypot(*np.meshgrid(fx,fy))
    return np.array([F[(R>=B[i])&(R<B[i+1])].mean() for i in range(len(B)-1)])
def real_set():
    S=[]
    for f in sorted(glob.glob('/tmp/pictday/*.jpg'))[::4]:
        a=cv2.imread(f,0)[:,208:512]; S.append(np.log10(spec(a)+1e-9))
    return np.mean(S,0)
def ours_set(files):
    S=[]
    for f in files:
        a=cv2.resize(cv2.imread(f,0),(304,480),interpolation=cv2.INTER_AREA); S.append(np.log10(spec(a)+1e-9))
    return np.mean(S,0)
r=real_set(); o=ours_set(sys.argv[1:])
mid=(B[:-1]+B[1:])/2
print('band(cyc/px) ' + ' '.join('%.2f'%m for m in mid))
print('ours-real dB ' + ' '.join('%+5.1f'%(10*(a-b)) for a,b in zip(o,r)))
