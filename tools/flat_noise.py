import cv2, numpy as np, glob, sys
def flat_noise(a):
    g=a.astype(np.float32); hp=g-cv2.GaussianBlur(g,(0,0),2)
    grad=cv2.GaussianBlur(np.abs(cv2.Sobel(cv2.GaussianBlur(g,(0,0),3),cv2.CV_32F,1,0))+np.abs(cv2.Sobel(cv2.GaussianBlur(g,(0,0),3),cv2.CV_32F,0,1)),(0,0),3)
    m=grad<np.percentile(grad,25); return hp[m].std()
def sat(c): return cv2.cvtColor(c,cv2.COLOR_BGR2HSV)[...,1].mean()
R=[]
for f in sorted(glob.glob('/tmp/pictday/*.jpg'))[::8]:
    c=cv2.imread(f)[:, 208:512]; R.append((flat_noise(cv2.cvtColor(c,cv2.COLOR_BGR2GRAY)), sat(c)))
print('real flat-noise %.2f sat %.1f'%tuple(np.median(np.array(R),0)))
for f in sys.argv[1:]:
    c=cv2.resize(cv2.imread(f),(304,480),interpolation=cv2.INTER_AREA); print(f,'flat-noise %.2f sat %.1f'%(flat_noise(cv2.cvtColor(c,cv2.COLOR_BGR2GRAY)),sat(c)))
