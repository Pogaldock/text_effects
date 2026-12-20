import cv2, numpy as np, glob, sys
exec(open('/tmp/spec.py').read().split('def real_set')[0])
def chroma_noise(a):
    ycc=cv2.cvtColor(a,cv2.COLOR_BGR2YCrCb).astype(np.float32); hp=[c-cv2.GaussianBlur(c,(0,0),3) for c in (ycc[...,1],ycc[...,2])]; return np.mean([h.std() for h in hp])
def vstreak(g):   # vertical-streak energy: horizontal high-freq vs vertical high-freq
    g=g.astype(np.float32); return np.abs(np.diff(g,axis=1)).mean()/max(np.abs(np.diff(g,axis=0)).mean(),1e-3)
R=[];RC=[];RV=[]
for f in sorted(glob.glob('/tmp/dvr/*.jpg'))[::12]:
    a=cv2.imread(f); x=(640-270)//2; a=a[:,x:x+270]; g=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY)
    R.append(np.log10(spec(g)+1e-9)); RC.append(chroma_noise(a)); RV.append(vstreak(g))
O=[];OC=[];OV=[]
for f in sys.argv[1:]:
    a=cv2.resize(cv2.imread(f),(270,480),interpolation=cv2.INTER_AREA); g=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY)
    O.append(np.log10(spec(g)+1e-9)); OC.append(chroma_noise(a)); OV.append(vstreak(g))
print('ours-real dB ' + ' '.join('%+5.1f'%(10*(a-b)) for a,b in zip(np.mean(O,0),np.mean(R,0))))
print('chroma noise real %.2f ours %.2f | streak ratio real %.2f ours %.2f'%(np.median(RC),np.median(OC),np.median(RV),np.median(OV)))
