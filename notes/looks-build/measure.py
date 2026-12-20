import cv2, numpy as np, glob, json, sys
R='/home/claude/clip-fetch/refs-cam/'
def load(i):
    f=i if isinstance(i,str) else glob.glob(R+'%02d.*'%i)[0]   # a path = one of his own video frames (refs-cam/pict)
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

# Which references each look is measured from (refs-cam numbers). Rerun: python3 measure.py groups
GROUPS = {
    "Digicam movie": sorted(glob.glob(R+'pict/*.jpg')) + sorted(glob.glob(__import__('os').environ.get('PICTDAY','/nonexistent')+'/*.jpg')),   # + his 62 'cassete' PICT clips (day frames, 1 in 6, kept off the repo: people in them)   # his own PICT00xx.AVI clips (2000s digital camera, movie mode, Paris): day frames
    "HD camcorder": sorted(glob.glob(__import__('os').environ.get('HDCAM','/nonexistent')+'/*/*.jpg')),   # his Canon Legria HF200 clips (1080 AVCHD, garden/sun/hens), kept off the repo
    "Lomo fisheye": [97, 98, 99, 103],   # his fisheye picks (the full-frame ones: the round ones would count their black surround as colour)
    "Disposable": [5, 8, 12, 64, 66, 67], "35mm point & shoot": [13, 20, 50, 58, 59, 60, 61, 62], "Faded print": [10, 26, 43], "Sunlit film": [21, 28, 41],
    "Night flash": [52, 53, 54, 55, 56, 57], "Shallow focus": [16, 41], "Slow shutter": [29, 30, 20], "Dusty film": [15, 16, 49],
    "Night haze": [27, 47], "Soft focus dream": [32, 34, 4], "Star filter": [31, 44, 47], "Lens ghosts": [47, 35], "Sun glints": [2, 18, 24], "Photon hand": [38], "Photon ghost": [17, 39, 70], "Night 800T": [71, 72, 73, 74, 75, 76],
}
if __name__ == "__main__" and sys.argv[1:] == ["groups"]:
    S = json.load(open("stats.json"))
    for name, ids in GROUPS.items(): S[name] = stats([load(i) for i in ids]); print(name, [round(x) for x in S[name]["q"][::8]])
    json.dump(S, open("stats.json", "w"))
