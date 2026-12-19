import cv2, numpy as np, glob, json, sys
R='/home/claude/clip-fetch/refs-cam/'
def load(i):
    f=glob.glob(R+'%02d.*'%i)[0]
    if f.endswith('gif'):
        cap=cv2.VideoCapture(f); ok,im=cap.read()
    else: im=cv2.imread(f, cv2.IMREAD_COLOR)
    h,w=im.shape[:2]; m=int(min(h,w)*.06); im=im[m:h-m,m:w-m]
    s=512/max(im.shape[:2]); return cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
def stats(ims):
    L=[];A=[];B=[]
    for im in ims:
        lab=cv2.cvtColor(im.astype(np.float32)/255,cv2.COLOR_BGR2Lab).reshape(-1,3)
        L.append(lab[:,0]);A.append(lab[:,1]);B.append(lab[:,2])
    L=np.concatenate(L);A=np.concatenate(A);B=np.concatenate(B)
    q=np.percentile(L,np.linspace(0,100,33))
    bands=np.linspace(0,100,9); ma=[];mb=[];sd=[]
    for i in range(8):
        k=(L>=bands[i])&(L<bands[i+1]+(i==7))
        if k.sum()<50: ma.append(np.nan);mb.append(np.nan);sd.append(np.nan); continue
        ma.append(float(A[k].mean()));mb.append(float(B[k].mean()));sd.append(float(np.hypot(A[k]-A[k].mean(),B[k]-B[k].mean()).mean()))
    return dict(q=q.tolist(),a=ma,b=mb,sd=sd)
