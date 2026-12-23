import sys,json,numpy as np,cv2,pymupdf; S=sys.argv[1]; sys.path.insert(0,S+'/scripts')
from concurrent.futures import ProcessPoolExecutor
Z=2.5
def ink(d,i,b):
    m=2.2; x=d[i].get_pixmap(matrix=pymupdf.Matrix(Z,Z),clip=pymupdf.Rect(b[0]+m,b[1]+m,b[0]+b[2]-m,b[1]+b[3]-m)); a=np.frombuffer(x.samples,np.uint8).reshape(x.height,x.width,3).astype(int)
    k=(((a[:,:,1]<130)&~((a[:,:,1]>a[:,:,0]+18)&(a[:,:,1]>a[:,:,2]+5)))).astype(np.uint8); k[:2]=k[-2:]=0
    ys,xs=np.nonzero(k)
    if len(xs)<12: return None,None
    return k[ys.min():ys.max()+1,xs.min():xs.max()+1],(a.astype(np.uint8),(xs.max()-xs.min())/max(1,ys.max()-ys.min()))
def score(a,b):
    w=int(48*np.clip(a.shape[1]/a.shape[0],.4,4)); A,B=(cv2.GaussianBlur(cv2.resize(q*255,(w,48),interpolation=cv2.INTER_AREA),(5,5),0).astype(float) for q in (a,b))
    best=0
    for dx in range(-3,4):
        for dy in (-2,0,2):
            T=np.roll(np.roll(B,dx,1),dy,0); best=max(best,(A*T).sum()/np.sqrt((A*A).sum()*(T*T).sum()))
    return best
def one(p):
    import align,boxes
    da=pymupdf.open(S+'/dl/ar1/book.pdf'); dd={'en':(pymupdf.open(S+'/dl/en/book.pdf'),p+1),'fr':(pymupdf.open(S+'/dl/fr/book.pdf'),p)}; out=[]
    for n,it in enumerate(align.items(p)):
        if it['k'] not in('cell','word'): continue
        a,_=ink(da,p+1,it['box'])
        for l,(d,i) in dd.items():
            b=it['box'] if l=='en' else boxes.frbox(p,it['box'])
            if b is None: out.append((p,n,l,it['tx'],-1,None)); continue
            q,_=ink(d,i,b); s=-2 if q is None or a is None else score(a,q)
            if q is not None and a is not None: s-=abs(np.log((q.shape[1]/q.shape[0])/(a.shape[1]/a.shape[0])))*.35
            out.append((p,n,l,it['tx'],round(float(s),2),b))
    return out
if __name__=='__main__':
    P=[p for p in range(15,100) if __import__('align').__dict__['TXT'].isdisjoint({p}) and p not in (12,60,68,72,76,88,96)]
    with ProcessPoolExecutor(5) as ex: R=[x for r in ex.map(one,P) for x in r]
    json.dump(R,open(S+'/compare.json','w'))
    for l in ('en','fr'):
        X=[r for r in R if r[2]==l]; print(l,'cases',len(X),'mediane',np.median([r[4] for r in X]),'non placees',[ (r[0]) for r in X if r[4]==-1][:10],'<.8:',sum(r[4]<.8 for r in X))
        print('  ',[(r[0],r[3],r[4]) for r in sorted(X,key=lambda r:r[4])[:60]])
