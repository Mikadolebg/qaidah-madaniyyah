"""Chaque case de chaque edition contre la meme case en francais : plus grand trait manquant, apres recalage."""
import sys,json,numpy as np,cv2,pymupdf; S,B=sys.argv[1:3]; sys.path.insert(0,S+'/scripts')
from concurrent.futures import ProcessPoolExecutor
from ed import C,path,index
pymupdf.TOOLS.mupdf_display_errors(False); Z=2.6; book=json.load(open(B,encoding='utf-8')); docs={}
def page(c,p):
    d=docs.setdefault(c,pymupdf.open(path(S,c))); x=d[index(c,p)].get_pixmap(matrix=pymupdf.Matrix(Z,Z)); a=np.frombuffer(x.samples,np.uint8).reshape(x.height,x.width,3).astype(int)
    g=(a[:,:,1]>a[:,:,0]+14)&(a[:,:,1]>a[:,:,2]+4); return ((a[:,:,1]<140)&~g).astype(np.uint8),((a[:,:,1]<190)&~g).astype(np.uint8)
from functools import lru_cache
@lru_cache(4)
def fr(p): return page('fr',p)
def miss(s,w):
    l=s&~cv2.dilate(w,np.ones((5,5),np.uint8))&1; n,_,st,_=cv2.connectedComponentsWithStats(l,connectivity=8); return int(st[1:,4].max()) if n>1 else 0
def one(a):
    c,p=a; P=next(q for q in book['pages'] if q['n']==p); F,G=fr(p),page(c,p); H,W=F[0].shape; out=[]
    for i,u in enumerate(P['u']):
        if u['k'] not in('cell','word') or not u['b'].get('fr'): continue
        x,y,w,h=u['b']['fr'][0]; x0,x1,y0,y1=int(x*W/100)+7,int((x+w)*W/100)-7,int(y*H/100)+7,int((y+h)*H/100)-7
        fs,fw=F[0][y0:y1,x0:x1],F[1][y0:y1,x0:x1]; m=9; X0,Y0=max(0,x0-m),max(0,y0-m); z=G[0][Y0:y1+m,X0:x1+m]
        if not fs.any() or z.shape[0]<fs.shape[0] or z.shape[1]<fs.shape[1]: out.append((i,u['tx'],-1,0,0,int(fs.sum()),0)); continue
        _,_,_,(lx,ly)=cv2.minMaxLoc(cv2.matchTemplate(z.astype(np.float32),fs.astype(np.float32),cv2.TM_CCORR)); dx,dy=X0+lx-x0,Y0+ly-y0
        gs,gw=G[0][y0+dy:y1+dy,x0+dx:x1+dx],G[1][y0+dy:y1+dy,x0+dx:x1+dx]; r=max(miss(fs,gw),miss(gs,fw))
        out.append((i,u['tx'],r,dx,dy,int(fs.sum()),int(gs.sum())))
    return c,p,out
if __name__=='__main__':
    L=sys.argv[3].split(',') if len(sys.argv)>3 else [c for c in C if c!='fr']; PG=[q['n'] for q in book['pages'] if any(u['k'] in('cell','word') and u['b'].get('fr') for u in q['u'])]
    with ProcessPoolExecutor(6) as ex: R=list(ex.map(one,[(c,p) for p in PG for c in L],chunksize=len(L)))
    json.dump(R,open(f'{S}/cells17_{L[0]}.json','w'))
    for c in L:
        X=[(p,)+tuple(o) for q,p,out in R if q==c for o in out]; bad=[x for x in X if x[3]>14]; from collections import Counter
        print(c,'cases',len(X),'identiques',len(X)-len(bad),'a voir',len(bad),dict(Counter(b[0] for b in bad)),'decalage max',max(abs(x[4]) for x in X),max(abs(x[5]) for x in X))
