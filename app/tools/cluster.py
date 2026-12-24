import sys,json,base64,io,numpy as np,cv2; S=sys.argv[1]
from concurrent.futures import ProcessPoolExecutor
from collections import defaultdict
W,H=753,1063
def load(h):
    b=base64.b64decode(open(f'{S}/svg17/img/{h}').read().split(',',1)[1]); a=cv2.imdecode(np.frombuffer(b,np.uint8),cv2.IMREAD_UNCHANGED)
    if a.ndim==3 and a.shape[2]==4: al=a[:,:,3:]/255.; a=(a[:,:,:3]*al+255*(1-al)).astype(np.uint8)
    if a.ndim==2: a=cv2.cvtColor(a,cv2.COLOR_GRAY2BGR)
    return a,len(b)
def prep(a): return cv2.GaussianBlur(cv2.resize(a,(W,H),interpolation=cv2.INTER_AREA),(5,5),0).astype(np.int16)
def dist(x,y):
    d=np.abs(x-y).max(2).astype(np.float32); return float(d.mean()),float(cv2.blur(d,(13,13)).max())
def page(a):
    p,L=a; reps=[]; out={}
    for h,cs in L:
        i,n=load(h); q=prep(i); best=None
        for k,r in enumerate(reps):
            if abs(i.shape[1]/i.shape[0]-r['ar'])>.012: continue
            m,b=dist(q,r['q'])
            if b<42 and m<5 and (best is None or b<best[0]): best=(b,k,m)
        if best: reps[best[1]]['m'].append((h,cs,i.shape[1],n,round(best[0]),round(best[2],1)))
        else: reps.append(dict(q=q,ar=i.shape[1]/i.shape[0],m=[(h,cs,i.shape[1],n,0,0)]))
    return p,[r['m'] for r in reps]
if __name__=='__main__':
    R=json.load(open(S+'/svg17.json')); P=defaultdict(lambda:defaultdict(set))
    for c,p,n,im in R:
        for h,z,k in im:
            if z>12000: P[p][h].add(c)
    J=[(p,sorted(((h,sorted(cs)) for h,cs in x.items()),key=lambda q:('fr' not in q[1],-len(q[1])))) for p,x in sorted(P.items())]
    with ProcessPoolExecutor(6) as ex: Q=list(ex.map(page,J))
    json.dump(Q,open(S+'/clusters.json','w')); tot=sum(len(x) for _,x in J); cl=sum(len(q) for _,q in Q); print('grandes images',tot,'-> groupes',cl)
    s=0
    for p,q in Q:
        s+=sum(m[0][3] for m in q); print(p,' | '.join(f"{','.join(sorted({c for m in g for c in m[1]}))} [{g[0][2]}px {sum(1 for _ in g)}v max{max(m[4] for m in g)}]" for g in sorted(q,key=lambda g:-len(g))) if len(q)>1 else f"commun a {len({c for m in q[0] for c in m[1]})} (ecart max {max(m[4] for m in q[0])})")
    print('poids jpg si un par groupe',round(s/1e6,1),'Mo')
