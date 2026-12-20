import cv2, numpy as np, glob, sys
def met(a):  # a: native-res gray float
    lap=np.abs(cv2.Laplacian(a,cv2.CV_32F)).mean()
    gx=np.abs(np.diff(a,axis=1)); cols=np.arange(gx.shape[1])
    edge=gx[:,(cols%8)==7].mean(); inner=gx[:,(cols%8)!=7].mean()
    return lap, edge/max(inner,1e-3)
def native_from_real(f):
    r=cv2.imread(f,0).astype(np.float32); h,w=r.shape; cw=int(h*(1080/1920)*(720/480)/(4/3)*(4/3)); 
    cw=304; x=(w-cw)//2; return r[:,x:x+cw]
def native_from_ours(f):
    o=cv2.imread(f,0).astype(np.float32); return cv2.resize(o,(304,480),interpolation=cv2.INTER_AREA)
R=[met(native_from_real(f)) for f in sorted(glob.glob('/tmp/pictday/*.jpg'))[::10]]
print('real  lap %.2f  block %.2f'%tuple(np.median(np.array(R),0)))
for f in sys.argv[1:]:
    print(f,'lap %.2f  block %.2f'%met(native_from_ours(f)))
