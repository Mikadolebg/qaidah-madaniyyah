import pymupdf,cv2,numpy as np,json,sys
from concurrent.futures import ProcessPoolExecutor
Z=3
def runs(a,m):
    out=[];i=0
    while i<len(a):
        if a[i]:
            j=i
            while j<len(a) and a[j]: j+=1
            out.append((i+j)/2); i=j
        else: i+=1
    r=[]
    for x in out:
        if r and x-r[-1]<m: r[-1]=(r[-1]+x)/2
        else: r.append(x)
    return r
def one(a):
    path,pr=a; d=pymupdf.open(path); x=d[pr].get_pixmap(matrix=pymupdf.Matrix(Z,Z))
    im=np.frombuffer(x.samples,np.uint8).reshape(x.height,x.width,3); h,s,v=cv2.split(cv2.cvtColor(im,cv2.COLOR_RGB2HSV))
    m=((h>35)&(h<98)&(s>16)&(v<236)&(v>50)).astype(np.uint8)
    H,W=m.shape; T,B=int(H*.08),int(H*.93)
    hz=cv2.morphologyEx(cv2.dilate(m,np.ones((3,1),np.uint8)),cv2.MORPH_OPEN,np.ones((1,45),np.uint8))
    vt=cv2.morphologyEx(cv2.dilate(m,np.ones((1,3),np.uint8)),cv2.MORPH_OPEN,np.ones((40,1),np.uint8))
    ys=[y for y in runs(hz[:,:].sum(1)>W*.45,12) if T<y<B]
    rows=[]
    for y0,y1 in zip(ys,ys[1:]):
        if not 28*Z<y1-y0<200*Z: continue
        band=vt[int(y0+8):int(y1-8)]; xs=runs(band.sum(0)>.55*band.shape[0],12)
        if len(xs)<2: continue
        c=[[round(q/Z,1) for q in (l,y0,r-l,y1-y0)] for l,r in zip(xs,xs[1:]) if r-l>25*Z]
        if c: rows.append(c[::-1])
    return pr,rows
if __name__=='__main__':
    S=sys.argv[1]
    with ProcessPoolExecutor(5) as ex: R=dict(ex.map(one,[(S+'/dl/fr/book.pdf',p) for p in range(11,101)],chunksize=6))
    C=json.load(open(S+'/cells.json')); C['fr']={str(k):v for k,v in R.items()}; json.dump(C,open(S+'/cells.json','w'))
    bad=0
    for p in range(11,101):
        a=[len(r) for r in C['ar1'][str(p)] if r[0][3]>28 and r[0][2]<W0 if True] if (W0:=9999) else 0
        f=[len(r) for r in R[p]]
        if a and f!=a[-len(f):] or (len(a)>2 and not f): bad+=1; print(p,'AR',a,'FR',f)
    print('pages that differ',bad)
