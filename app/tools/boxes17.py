"""Cadres propres a chacune des 16 nouvelles editions : seulement ce qui differe du francais."""
import sys,json,numpy as np,cv2,pymupdf; S,B=sys.argv[1:3]; sys.path.insert(0,S+'/scripts')
from concurrent.futures import ProcessPoolExecutor
from ed import C,path,index
pymupdf.TOOLS.mupdf_display_errors(False); docs={}; W,H=481.89,680.315
pc=lambda b:[round(100*b[0]/W,2),round(100*b[1]/H,2),round(100*b[2]/W,2),round(100*b[3]/H,2)]
un=lambda b:[b[0]*W/100,b[1]*H/100,b[2]*W/100,b[3]*H/100]
RIGHT_SHAPE={'ur','hi','fa','sq','sw','ff','zh'}; RIGHT_FIRST={'ur','hi','fa','sw'}   # page 11 : colonne « forme » a droite ; bloc des lettres 1-14 a droite
# lignes trop pales pour etre detectees : bords des 14 lignes, bloc gauche puis bloc droit
ROWS11={'fa':[[166,190,212,236,258,282,304,329,350,375,397,421,443,467,490]]*2,'ml':[[174,202,222,245,265,288,309,331,352,375,395,418,438,461,482],[174,196,215,237,264,290,309,339,358,380,399,421,440,462,482]],'zh':[[182,202,220,241,258,279,296,317,335,355,373,393,411,431,450],[179,200,218,238,256,276,294,314,332,352,370,390,408,428,447]]}
COLS11={'fa':[64,122,173,237,250,308,360,424]}
SENT={83,84,85,86,87}
def doc(c): return docs.setdefault(c,pymupdf.open(path(S,c)))
def rects(c,p): return [[g['rect'].x0,g['rect'].y0,g['rect'].width,g['rect'].height] for g in doc(c)[index(c,p)].get_drawings() if g['rect'].x0>=0 and g['rect'].x1<=W and g['rect'].y0>=0]
def uniq(X):
    o=[]
    for b in sorted(X,key=lambda b:(b[1],-b[2])):
        if not o or b[1]-o[-1][1]>14: o.append(b)
    return o
def titles(c,p):
    q=[b for b in rects(c,p) if b[1]>55 and 60<b[2]<400]
    T=[[b[0]-13,b[1]-2,b[2]+26,b[3]+4] for b in uniq([b for b in q if 28<=b[3]<=50 and b[1]<560])]
    r=sorted([[b[0],24,b[2],19] for b in rects(c,p) if b[1]+b[3]<50 and 55<b[2]<200 and b[3]<34],key=lambda b:b[2])
    return T,uniq([b for b in q if 17<=b[3]<28]),((r[0],r[-1]) if r else None)
def ink(c,p,z=3):
    x=doc(c)[index(c,p)].get_pixmap(matrix=pymupdf.Matrix(z,z)); a=np.frombuffer(x.samples,np.uint8).reshape(x.height,x.width,3).astype(int); return a,((a[:,:,1]<120)&~((a[:,:,1]>a[:,:,0]+18)&(a[:,:,1]>a[:,:,2]+5)))
def snap(I,bs):
    y0,h=bs[0][1],bs[0][3]; col=I[int(3*(y0+3)):int(3*(y0+h-3))].any(0); lo,hi=min(b[0] for b in bs),max(b[0]+b[2] for b in bs)
    xs=[i/3 for i in range(int(3*max(60,lo-14)),int(3*min(424,hi+14))) if col[i]]; g=[(u+v)/2 for u,v in zip(xs,xs[1:]) if v-u>1.2]; wd={(u+v)/2:v-u for u,v in zip(xs,xs[1:]) if v-u>1.2}; e=[max(xs)+5]
    for b in bs[:-1]:
        k=b[0]; n=[(min(wd[m],8)-.45*abs(m-k),m) for m in g if abs(m-k)<13 and m<e[-1]-4]; e.append(max(n)[1] if n else k)
    e.append(min(xs)-5); return [[e[i+1],y0,max(6,e[i]-e[i+1]),h] for i in range(len(bs))]
def runs(a,gap):
    i=np.nonzero(a)[0]; return [] if not len(i) else [float(r.mean()) for r in np.split(i,np.nonzero(np.diff(i)>gap)[0]+1)]
def table11(c):
    a,_=ink(c,11); m=((a[:,:,1]>a[:,:,0]+8)&(a[:,:,1]>a[:,:,2]+3)&(a[:,:,1]<238)).astype(np.uint8)|((a.max(2)-a.min(2)<16)&(a[:,:,1]<200)).astype(np.uint8)
    vt=cv2.morphologyEx(cv2.dilate(m,np.ones((1,3),np.uint8)),cv2.MORPH_OPEN,np.ones((70,1),np.uint8)); hz=cv2.morphologyEx(cv2.dilate(m,np.ones((3,1),np.uint8)),cv2.MORPH_OPEN,np.ones((1,100),np.uint8))
    top,bot=int(3*120),int(3*560); xs=[x/3 for x in runs(vt[top:bot].sum(0)>.42*max(vt[top:bot].sum(0)),7)]; ys=[y/3+0 for y in runs(hz.sum(1)>.55*max(hz[top:bot].sum(1)),7) if 120<y/3<560]
    return xs,ys
def one(a):
    c,p=a; P=next(q for q in book['pages'] if q['n']==p); out={}; T,L,hd=titles(c,p); FT,FL,Fh=titles('fr',p); it=il=ih=0; info=[]
    sh=SHIFT.get(f'{c}/{p}',[0,0])
    if p in SENT:
        _,I=ink(c,p); rows={}
        for i,u in enumerate(P['u']):
            if u['k']=='word' and u['b'].get('fr'): b=un(u['b']['fr'][0]); rows.setdefault(round(b[1]),[]).append((i,b))
        for q in rows.values():
            for (i,_),b in zip(q,snap(I,[b for _,b in q])): out[i]=[pc(b)]
    if p==11:
        xs,ys=table11(c); xs=COLS11.get(c,xs); Y=ROWS11.get(c) or [ys[-15:]]*2; info=[len(xs),len(ys),[round(x) for x in xs],[round(y) for y in ys]]
        if len(Y[0])==15 and len(xs)>=8:
            d=[(xs[i+1]-xs[i],i) for i in range(2,len(xs)-3)]; g=min((q for q in d if q[0]<17),default=None,key=lambda q:abs((xs[q[1]]+xs[q[1]+1])/2-W/2))
            cut=g[1] if g else min(range(3,len(xs)-3),key=lambda i:abs(xs[i]-W/2)); bl=[xs[:cut+1],xs[cut+1:] if g else xs[cut:]]
            if c in RIGHT_FIRST: bl=bl[::-1]; Y=Y[::-1]
            info.append([len(b)-1 for b in bl]); k=0; units=[i for i,u in enumerate(P['u']) if u['k']=='cell']
            for n in range(28):
                h,r=divmod(n,14); e=bl[h][::-1] if c in RIGHT_SHAPE else bl[h]; m=len(e)-1; s={3:(1,2),4:(1,3),5:(1,3)}.get(m)
                if not s: info.append('colonnes?'); break
                for x0,x1 in((e[0],e[s[0]]),(e[s[0]],e[s[1]]),(e[s[1]],e[-1])): out[units[k]]=[pc([min(x0,x1),Y[h][r],abs(x1-x0),Y[h][r+1]-Y[h][r]])]; k+=1
    for i,u in enumerate(P['u']):
        f=u['b'].get('fr')
        if u['k']=='head':
            if hd and f: cx=un(f[0]); out[i]=[pc(min(hd,key=lambda r:abs(r[0]+r[2]/2-cx[0]-cx[2]/2)))]
        elif u['k'] in('title','label'):
            if not f or (u['k']=='label' and p in(75,92) and f[0][3]>3.6): continue
            r=un(f[0]); cy=lambda q:q[1]+q[3]/2; near=[q for q in (T if u['k']=='title' else L) if abs(cy(q)-cy(r))<(22 if u['k']=='title' else 12)]
            if near: out[i]=[pc(min(near,key=lambda q:abs(cy(q)-cy(r))*3+abs(q[0]-r[0])*.05))]
            else: info.append((u['k'],i,'herite'))
        elif f and i not in out and max(map(abs,sh))>.8: b=un(f[0]); out[i]=[pc([b[0]+sh[0],b[1]+sh[1],b[2],b[3]])]
    return c,p,out,info
if __name__=='__main__' or True:
    book=json.load(open(B,encoding='utf-8')); SHIFT=json.load(open(S+'/shift.json'))
if __name__=='__main__':
    PG=[q['n'] for q in book['pages'] if any(u['k']!='text' and u['b'].get('fr') for u in q['u'])]; J=[(c,p) for p in PG for c in C if c!='fr']
    with ProcessPoolExecutor(6) as ex: R=list(ex.map(one,J,chunksize=16))
    json.dump([(c,p,{str(k):v for k,v in o.items()}) for c,p,o,_ in R],open(S+'/boxes17.json','w'))
    for c,p,o,i in R:
        if p==11: print(c,'p11',i)
    print('titres absents',[(c,p,i) for c,p,o,i in R if i and p!=11][:40])
