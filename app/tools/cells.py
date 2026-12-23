import pymupdf,cv2,numpy as np,json,sys
from concurrent.futures import ProcessPoolExecutor
Z=3
OFF={'ar1':2,'en':2,'fr':1}
def one(a):
    path,lang,pr=a; d=pymupdf.open(path); i=pr+OFF[lang]-1
    if i>=len(d): return lang,pr,[]
    x=d[i].get_pixmap(matrix=pymupdf.Matrix(Z,Z)); im=np.frombuffer(x.samples,np.uint8).reshape(x.height,x.width,3)
    h,s,v=cv2.split(cv2.cvtColor(im,cv2.COLOR_RGB2HSV))
    line=((((h>38)&(h<95)&(s>27)&(v<232)&(v>60)) if lang=='fr' else ((h>38)&(h<85)&(s>60)&(v>60)))).astype(np.uint8)
    line=cv2.dilate(line,np.ones((2,2),np.uint8))
    n,_,st,_=cv2.connectedComponentsWithStats(1-line,connectivity=4)
    W,H=x.width,x.height; out=[]
    for k in range(1,n):
        l,t,w,hh,ar=st[k]
        if t<H*.07 or t+hh>H*.935 or w<W*.06 or hh<H*.025 or w>W*.86 or hh>H*.36: continue
        if ar<.45*w*hh: continue
        out.append([round(q/Z,1) for q in (l,t,w,hh)])
    # drop boxes nested in another
    out=[b for b in out if not any(c is not b and c[0]<=b[0] and c[1]<=b[1] and c[0]+c[2]>=b[0]+b[2] and c[1]+c[3]>=b[1]+b[3] for c in out)]
    rows=[]
    for b in sorted(out,key=lambda b:b[1]+b[3]/2):
        if rows and abs((rows[-1][0][1]+rows[-1][0][3]/2)-(b[1]+b[3]/2))<8: rows[-1].append(b)
        else: rows.append([b])
    return lang,pr,[sorted(r,key=lambda b:-b[0]) for r in rows]
if __name__=='__main__':
    S=sys.argv[1]; J=[(f'{S}/dl/{l}/book.pdf',l,p) for l in OFF for p in range(5,101)]
    with ProcessPoolExecutor(6) as ex: R=list(ex.map(one,J,chunksize=8))
    json.dump({l:{p:r for L,p,r in R if L==l} for l in OFF},open(S+'/cells.json','w'))
    C={l:{p:[len(q) for q in r] for L,p,r in R if L==l} for l in OFF}
    for p in range(11,101):
        a,e,f=(C[l][p] for l in OFF)
        if a or e or f: print(p,a,'' if e==a else f'EN{e}','' if f==a else f'FR{f}')
