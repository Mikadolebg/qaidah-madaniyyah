"""Two images only count as identical if no ink stroke of one is missing from the other."""
import sys,json,numpy as np,cv2; S=sys.argv[1]; sys.path.insert(0,S+'/scripts'); from cluster import load
from concurrent.futures import ProcessPoolExecutor
WI=1004
def ink(h):
    a,_=load(h); a=cv2.resize(a,(WI,round(a.shape[0]*WI/a.shape[1])),interpolation=cv2.INTER_AREA).astype(int); b,g,r=a[:,:,0],a[:,:,1],a[:,:,2]
    green=(g>r+18)&(g>b+5); strong=((g<140)&~green); weak=((g<185)&~green); return strong.astype(np.uint8),weak.astype(np.uint8)
def miss(A,B,k=5):
    """largest stroke of A missing from B, with 2 px of tolerance"""
    sA,_=A; _,wB=B; h=min(sA.shape[0],wB.shape[0]); left=sA[:h]&~cv2.dilate(wB[:h],np.ones((k,k),np.uint8))&1
    n,_,st,_=cv2.connectedComponentsWithStats(left,connectivity=8); return int(st[1:,4].max()) if n>1 else 0
def page(a):
    p,G=a; out=[]
    for g in G:
        reps=[]
        for m in sorted(g,key=lambda m:('fr' not in m[1],-len(m[1]))):
            I=ink(m[0]); best=None
            for r in reps:
                q=max(miss(I,r['I']),miss(r['I'],I))
                if q<=9 and (best is None or q<best[0]): best=(q,r)
            if best: best[1]['m'].append((m[0],m[1],m[2],m[3],best[0]))
            else: reps.append(dict(I=I,m=[(m[0],m[1],m[2],m[3],0)]))
        out+=[r['m'] for r in reps]
    return p,out
if __name__=='__main__':
    Q=json.load(open(S+'/clusters.json'))
    with ProcessPoolExecutor(6) as ex: R=list(ex.map(page,Q))
    json.dump(R,open(S+'/groups.json','w')); n=sum(len(g) for _,g in R); print('strict groups',n,'size',round(sum(m[0][3] for _,g in R for m in g)/1e6,1),'MB')
    from collections import Counter
    print('largest ink gap accepted',Counter(x[4] for _,g in R for m in g for x in m).most_common(12))
    for (p,g),(_,o) in zip(R,Q):
        if len(g)>len(o): print(p,len(o),'->',len(g),[','.join(sorted({c for x in m for c in x[1]})) for m in g])
