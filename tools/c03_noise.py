"""Speckle in flat areas, real C03 DVR frames vs our renders, both seen as a 270x480 portrait crop.
Luma = brightness grain, chroma = colour speckle (Cb/Cr), each the high-pass std over the flattest 25% of the frame."""
import cv2, numpy as np, glob, sys
def flat(ch, guide):
    g=ch.astype(np.float32); hp=g-cv2.GaussianBlur(g,(0,0),2)
    s=cv2.GaussianBlur(guide.astype(np.float32),(0,0),3)
    grad=cv2.GaussianBlur(np.abs(cv2.Sobel(s,cv2.CV_32F,1,0))+np.abs(cv2.Sobel(s,cv2.CV_32F,0,1)),(0,0),3)
    return hp[grad<np.percentile(grad,25)].std()
def meas(a):
    y=cv2.cvtColor(a,cv2.COLOR_BGR2YCrCb); Y=y[...,0]
    return flat(Y,Y), (flat(y[...,1],Y)+flat(y[...,2],Y))/2, Y.mean()
def crop(a):
    a=cv2.resize(a,(640,480)); x=(640-270)//2; return a[:,x:x+270]
R=[]
import os
if os.environ.get("OURS"): sys.argv=sys.argv; R=None
for f in ([] if R is None else sorted(glob.glob('/mnt/user-data/uploads/VIDE*.AVI'))):
    cap=cv2.VideoCapture(f); n=int(cap.get(7)); rr=[]
    for k in np.linspace(5,n-5,30).astype(int):
        cap.set(1,k); ok,a=cap.read()
        if ok: rr.append(meas(crop(a)))
    rr=[r for r in rr if np.isfinite(r).all()]
    m=np.median(np.array(rr),0); R.append(m); print('real %-14s luma %.2f chroma %.2f mean %.0f'%(f.split('/')[-1],*m))
if R: print('REAL median luma %.2f chroma %.2f'%tuple(np.median(np.array(R),0)[:2]))
for f in sys.argv[1:]:
    a=cv2.resize(cv2.imread(f),(270,480),interpolation=cv2.INTER_AREA); print('ours %-14s luma %.2f chroma %.2f mean %.0f'%(f.split('/')[-1],*meas(a)))
