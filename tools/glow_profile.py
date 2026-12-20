import cv2, numpy as np, glob, sys
THR=240
R=np.array([2,4,6,9,13,18,25,35])   # radius in native px (480-line frame)
def profs(g):
    out=[]; g=g.astype(np.float32); bl=cv2.GaussianBlur(g,(0,0),1.5)
    for _ in range(4):
        y,x=np.unravel_index(np.argmax(bl),bl.shape)
        if bl[y,x]<(int(sys.argv[0:1] and 0) or THR): break
        if 40<y<g.shape[0]-40 and 40<x<g.shape[1]-40:
            yy,xx=np.mgrid[-40:41,-40:41]; d=np.hypot(yy,xx); p=g[y-40:y+41,x-40:x+41]
            bg=np.percentile(g,20); out.append([ (p[(d>=r-1)&(d<r+1)].mean()-bg)/(255-bg) for r in R])
        bl[max(0,y-30):y+30,max(0,x-30):x+30]=0
    return out
P=[]
for f in sorted(glob.glob('/tmp/pictnight/*.jpg')): P+=profs(cv2.imread(f,0)[:,208:512])
print('real n=%d'%len(P), ' '.join('%.2f'%v for v in np.median(P,0)))
THR=215
for f in sys.argv[1:]:
    Q=profs(cv2.resize(cv2.imread(f,0),(304,480),interpolation=cv2.INTER_AREA))
    if Q: print(f,'n=%d'%len(Q),' '.join('%.2f'%v for v in np.median(Q,0)))
print('radii', R)
