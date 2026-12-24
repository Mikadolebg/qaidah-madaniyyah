import json,sys,pymupdf
S=sys.argv[1]; C=json.load(open(S+'/cells.json')); FRD=pymupdf.open(S+'/dl/fr/book.pdf'); END=pymupdf.open(S+'/dl/en/book.pdf')
# tableaux arrondis du PDF francais (image sans lignes interieures) : x0,x1,y0,y1,lignes
FRB={67:[(57,426,149,269,2),(57,426,310,439,2),(57,426,482,614,2)],91:[(52,431,148,279,2),(49,428,457,590,2)],93:[(46,432,155,279,2),(46,432,317,439,2),(46,432,477,605,2)],
94:[(48,427,159,280,2),(54,433,464,588,2)],95:[(49,428,155,276,2)]}
def cellrows(l,p): return [r for r in C[l][str(p)] if r[0][3]>=45]
def frrows(p):
    if p in FRB: return [[[x0+(x1-x0)*(2-i)/3,y0+(y1-y0)*k/n,(x1-x0)/3,(y1-y0)/n] for i in range(3)] for x0,x1,y0,y1,n in FRB[p] for k in range(n)]
    r=[q for q in C['fr'][str(p)] if q[0][3]>=44]
    if p==20: r=r[:2]+[[[57,397,368,50]],[[57,568,368,51]]]
    if p==87: r=[[[57,125,370,215]]]+r[-2:]
    if p==99: r=r+[[[302,604,122,1],[180,604,122,1],[57,604,122,1]]]
    if p==92: r=[[[51+127.3*(2-i),140+60.5*k,127.3,60.5] for i in range(3)] for k in range(2)]+r[-4:]
    return r
def frbox(p,b):
    """cadre d'un element arabe -> meme element dans l'edition francaise"""
    A=cellrows('ar1',p); F=frrows(p)
    k=next((i for i,r in enumerate(A) if r[0][1]-3<=b[1]+b[3]/2<=r[0][1]+r[0][3]+3),None)
    if k is None or len(F)!=len(A): return None
    a,f=A[k],F[k]; cx=b[0]+b[2]/2
    if len(a)==len(f):
        j=next((i for i,c in enumerate(a) if c[0]-2<=cx<=c[0]+c[2]+2),0); s,t=a[j],f[j]
    else:
        s=[min(c[0] for c in a),0,max(c[0]+c[2] for c in a)-min(c[0] for c in a)]; t=[min(c[0] for c in f),0,max(c[0]+c[2] for c in f)-min(c[0] for c in f)]
    kx=t[2]/s[2]; ky=f[0][3]/a[0][3]
    return [round(t[0]+(b[0]-s[0])*kx,1),round(f[0][1]+(b[1]-a[0][1])*ky,1),round(b[2]*kx,1),round(b[3]*ky,1)]

def enbox(p,b):
    dy={15:32}.get(p,0)
    if p==20: dy=10 if b[1]<280 else -8 if b[1]>560 else 0
    return [b[0],round(b[1]+dy,1),b[2],b[3]]
def titles(l,p):
    """cadres de titres et d'etiquettes propres a chaque edition, de haut en bas"""
    if l=='en':
        T=[r[0] for r in C['en'][str(p)] if len(r)==1 and 30<r[0][3]<60 and r[0][2]<356 and r[0][0]>62]
        A={round(r[0][1]) for r in cellrows('ar1',p)}
        return [b for b in T if round(b[1]) not in A],[max(r,key=lambda b:b[2]) for r in C['en'][str(p)] if 24<=r[0][3]<=29 and r[0][1]>100]
    q=[[round(v,1) for v in (r.x0,r.y0,r.width,r.height)] for r in (g['rect'] for g in FRD[p].get_drawings()) if r.y0>55 and 60<r.width<400]
    def uniq(X):
        o=[]
        for b in sorted(X,key=lambda b:(b[1],-b[2])):
            if not o or b[1]-o[-1][1]>14: o.append(b)
        return o
    big=lambda b:[b[0]-13,b[1]-2,b[2]+26,b[3]+4]
    T=[big(b) for b in uniq([b for b in q if 28<=b[3]<=50 and b[1]<560])]
    if p==94: T=[[50.1,70.8,378.3,38.8]]+T   # premier titre dessine plus petit que les autres
    inside=lambda b:b[1]<90 or any(t[1]<b[1]+b[3]/2<t[1]+t[3] for t in T)   # un cadre interieur au titre n'est pas une etiquette
    return T,[b for b in uniq([b for b in q if 17<=b[3]<28]) if not inside(b)]
def heads(l,p):
    if l=='fr':
        r=sorted([[g['rect'].x0,24,g['rect'].width,19] for g in FRD[p].get_drawings() if g['rect'].y1<46 and g['rect'].width>60],key=lambda b:b[2]); return (r[0],r[-1]) if r else (None,None)
    w=[q for q in END[p+1].get_text('words') if 18<(q[1]+q[3])/2<48]
    return [min(q[0] for q in w)-8,22,max(q[2] for q in w)-min(q[0] for q in w)+16,22] if w else None

_ink={}
def snap(p,bs):
    """phrases francaises : les coupes entre mots sont recalees sur les blancs reels de l'image"""
    import numpy as np
    if p not in _ink:
        x=FRD[p].get_pixmap(matrix=pymupdf.Matrix(3,3)); a=np.frombuffer(x.samples,np.uint8).reshape(x.height,x.width,3).astype(int)
        _ink[p]=(a[:,:,1]<120)&~((a[:,:,1]>a[:,:,0]+18)&(a[:,:,1]>a[:,:,2]+5))
    y0,h=bs[0][1],bs[0][3]; col=_ink[p][int(3*(y0+3)):int(3*(y0+h-3))].any(0); lo,hi=min(b[0] for b in bs),max(b[0]+b[2] for b in bs)
    xs=[i/3 for i in range(int(3*max(60,lo-14)),int(3*min(424,hi+14))) if col[i]]; g=[(a,b) for a,b in zip(xs,xs[1:]) if b-a>1.2]
    e=[max(xs)+5]
    for b in bs[:-1]:
        c=b[0]; near=[(u+v)/2 for u,v in sorted(g,key=lambda q:-(min(q[1]-q[0],8)-.45*abs((q[0]+q[1])/2-c)))[:1]]; e.append(near[0] if near and abs(near[0]-c)<13 else c)
    e.append(min(xs)-5); return [[round(e[i+1],1),y0,round(max(6,e[i]-e[i+1]),1),h] for i in range(len(bs))]
