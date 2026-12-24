import pymupdf,json,sys,re,difflib,os,unicodedata
from functools import lru_cache
S=sys.argv[1]; sys.path.insert(0,S+'/scripts'); from lex import *
sys.stdout.reconfigure(encoding='utf-8')
G=json.load(open(S+'/seg.json')); C=json.load(open(S+'/cells.json')); D=pymupdf.open(S+'/dl/ar1/book.pdf')
MK=set(V+SH+SK+'\u0653\u0654\u0655\u06e1\u06d6\u06d7\u06da\u06db\u06df\u06e2\u06e5\u06e6')
TXT={3,5,6,7,8,9,10,11,13,14,21,22,35,36,43,44,51,52,61,62,65,66,69,70,73,74,77,78,81,82,89,90,97,98,100}
@lru_cache(None)
def norm(t):
    t=unicodedata.normalize('NFKC',t); t=''.join(c for c in t if c not in MK and c!='ـ'); t=re.sub('[أإآٱا]','ا',t).replace('ى','ي').replace('ة','ه').replace('ؤ','و').replace('ئ','ي')
    return re.sub('[^\u0621-\u064a]','',t)
@lru_cache(None)
def sim(a,b):
    a,b=norm(a),norm(b)
    return difflib.SequenceMatcher(None,a,b,autojunk=False).ratio() if a and b else 0
def chars(p):
    o=[]
    for b in D[p+1].get_text('rawdict')['blocks']:
        for l in b.get('lines',[]):
            for s in l['spans']:
                for c in s['chars']:
                    if c['c'].strip(): o.append((c['c'],c['bbox'][0],c['bbox'][2],(c['bbox'][1]+c['bbox'][3])/2,s['size']))
    return o
def inbox(ch,b): return [c for c in ch if b[0]<=(c[1]+c[2])/2<=b[0]+b[2] and b[1]-1<=c[3]<=b[1]+b[3]+1]
def text(q): return ''.join(c[0] for c in sorted((c for c in q if c[0] not in MK),key=lambda c:-c[2]))
def split(ch,b,n,sentence=False):
    """decoupe une case large en n mots par les plus grands espaces blancs"""
    q=sorted((c for c in inbox(ch,b) if c[0] not in MK),key=lambda c:-c[2])
    if n==1 or len(q)<n: return [b] if n==1 else [[b[0]+b[2]*(n-1-i)/n,b[1],b[2]/n,b[3]] for i in range(n)]
    g=[]; lo=q[0][1]
    for c in q[1:]: g.append((lo-c[2],(lo+c[2])/2)); lo=min(lo,c[1])
    cut=sorted((x for _,x in sorted(g,reverse=True)[:n-1]),reverse=True); e=[b[0]+b[2]]+cut+[b[0]]
    return [[round(e[i+1],1),b[1],round(e[i]-e[i+1],1),b[3]] for i in range(n)]
L87=[((161,8),(212,6),(254,4),(301,6)),((375,5),(419,4),(461,4)),((535,6),(582,6))] # page 87 : centre et nombre de mots de chaque ligne
def cutwords(q,b,ws,page=0):
    """coupe une ligne d'apres ses lettres : chaque frontiere tombe entre la derniere lettre d'un mot et la premiere du suivant"""
    q=sorted((c for c in q if norm(c[0])),key=lambda c:-(c[1]+c[2])); seq=[(x,c) for c in q for x in norm(c[0])]
    kn=''.join(norm(w) for w in ws); m,n=len(seq),len(kn); at={}
    F=[[0]*(n+1) for _ in range(m+1)]
    for i in range(m+1):
        for j in range(n+1):
            if i or j: F[i][j]=min(([F[i-1][j-1]+(0 if seq[i-1][0]==kn[j-1] else .5 if seq[i-1][0] in 'ال' and kn[j-1] in 'ال' else 1.4)] if i and j else [])+([F[i-1][j]+1] if i else [])+([F[i][j-1]+1] if j else []))
    i,j=m,n
    while i and j:
        if F[i][j]==F[i-1][j]+1: i-=1
        elif F[i][j]==F[i][j-1]+1: j-=1
        else: at[j-1]=seq[i-1][1]; i-=1; j-=1
    e=[b[0]+b[2]]; p=0
    for w in ws[:-1]:
        p+=len(norm(w)); l=next(at[i] for i in range(p-1,-1,-1) if i in at); r=next(at[i] for i in range(p,len(kn)) if i in at); e.append((l[1]+r[2])/2)
    e.append(b[0]); assert all(x>y for x,y in zip(e,e[1:])),(ws,e)
    if page: # recalage fin sur les blancs visibles (ligature lam-alif)
        import numpy as np
        x=D[page+1].get_pixmap(matrix=pymupdf.Matrix(3,3),clip=pymupdf.Rect(b[0],b[1]+3,b[0]+b[2],b[1]+b[3]-3)); a=np.frombuffer(x.samples,np.uint8).reshape(x.height,x.width,3).astype(int)
        col=((a[:,:,1]<120)&~((a[:,:,1]>a[:,:,0]+18)&(a[:,:,1]>a[:,:,2]+5))).any(0); xs=[b[0]+i/3 for i in range(x.width) if col[i]]; gp=[(u,v) for u,v in zip(xs,xs[1:]) if v-u>1]
        for k in range(1,len(e)-1):
            z=[(min(v-u,7)-.5*abs((u+v)/2-e[k]),(u+v)/2) for u,v in gp if abs((u+v)/2-e[k])<9 and e[k-1]-4>(u+v)/2>e[k+1]+4]
            if z: e[k]=max(z)[1]
    return [[round(e[i+1],1),b[1],round(e[i]-e[i+1],1),b[3]] for i in range(len(ws))]
def wordboxes(ch,b,ws,page=0):
    D_=[(b[1]+b[3]/2,len(ws))] if b[3]<100 else next(l for l in L87 if sum(n for _,n in l)==len(ws)); ys=[y for y,_ in D_]; e=[b[1]]+[(p+q)/2 for p,q in zip(ys,ys[1:])]+[b[1]+b[3]]; r=[]; i=0
    q=[c for c in inbox(ch,b) if c[0] not in MK]
    for k,(y,n) in enumerate(D_):
        l=[c for c in q if min(range(len(ys)),key=lambda j:abs(ys[j]-c[3]))==k]; x0,x1=min(c[1] for c in l)-6,max(c[2] for c in l)+6
        r+=cutwords(l,[x0,e[k],x1-x0,round(e[k+1]-e[k],1)],ws[i:i+n],page); i+=n
    return r
def heads(ch):
    q=sorted((c for c in ch if 18<c[3]<48),key=lambda c:-c[2]); gr=[]
    for c in q:
        if gr and gr[-1][-1]-c[2]<22: gr[-1][0].append(c); gr[-1][-1]=min(gr[-1][-1],c[1])
        else: gr.append([[c],c[1]])
    o=[]
    for q,_ in gr:
        x0,x1=min(c[1] for c in q),max(c[2] for c in q); o.append((text(q),[round(x0-10,1),24,round(x1-x0+20,1),20]))
    o.sort(key=lambda h:0 if 'باب' in re.sub(r'(.)\1',r'\1',norm(h[0])) else 1); return o
IT={16:[4,4,6,4,4,4,4],17:[4]*8,18:[4]*6,19:[4,4,4,4,5,4,4]}
def items(p):
    ch=chars(p); R=C['ar1'][str(p)]; o=[]; h=heads(ch); g=0
    cont=not(R and R[0][0][3]<45)
    for t,b in h[:2]: o.append(dict(k='head',tx=t,box=b,exp=0 if cont else 1,g=-1))
    words=[x.split() for x in W[p].split('|')] if p in W else None; wi=[w for b in (words or []) for w in b]
    sents=list(SENT.get(p,[])); r16=0; g=-1; intable=False
    for row in R:
        wide=[b for b in row if b[2]>45]
        if row[0][3]<45:
            b=wide[0]; b=[b[0],b[1],b[2],b[3]]; t=text(inbox(ch,b)); lab=b[3]<30
            if len(wide)==2 and p==94: b=max(wide,key=lambda x:x[2]); t=text(inbox(ch,b)); lab=True # l'autre cadre est le symbole « ١ - س »
            elif len(wide)==2: # entete de colonnes
                for b in wide: o.append(dict(k='label',tx=text(inbox(ch,b)),box=b,exp=1,g=g))
                intable=True; continue
            if not lab or intable or g<0: g+=1; intable=False
            two='درس' in norm(t) or 'لدرس' in norm(t) or 'رسال' in norm(t)
            o.append(dict(k='label' if lab else 'title',tx=t,box=b,exp=2 if two else 1,g=g)); continue
        if g<0: g=0
        intable=True; ro=[]
        if p in SENT:
            s=sents.pop(0).split(); n=len(s); bx=wordboxes(ch,row[0],s,p)
            for i,w in enumerate(s):
                o.append(dict(k='word',tx=w,box=bx[i],exp=steps(w),g=g,sent=len(R)-len(sents)))
                if not i: continue
                sent=len(R)-len(sents); J=lambda o,e: dict(k='join',tx='',opts=o,box=None,exp=e,g=g,sent=sent)
                near=[' '.join(s[z:i+1]) for z in range(max(0,i-5),i)]; far=[' '.join(s[z:i+1]) for z in range(0,i)]
                if i<n-1: o.append(J(near,1 if n==3 or i%2 else 0)); o+= [J(far,0)] if n>5 and i>2 else []
                else:
                    if n>3: o.append(J(near,0))
                    o.append(dict(k='join',tx=' '.join(s),opts=None,box=None,exp=max(1,round(n/6)),g=g,sent=sent,whole=1))
            continue
        if p in IT:
            n=IT[p][r16]; r16+=1; bs=[row[0]]+split(ch,row[1],n-1); 
            for b in bs: o.append(dict(k='cell',tx=text(inbox(ch,b)),box=b,exp=1,g=g))
            continue
        for b in row:
            if p in W:
                n=2 if b[2]>300 else 1
                for q in split(ch,b,n):
                    w=wi.pop(0) if wi else '?'; o.append(dict(k='word',tx=w,box=q,exp=steps(w) if w!='?' else 5,g=g))
            elif p==20:
                n=1 if text(inbox(ch,b))=='ء' else 2
                for q in split(ch,b,n): o.append(dict(k='cell',tx=text(inbox(ch,q)),box=q,exp=1,g=g))
            else:
                t=text(inbox(ch,b)); e=1
                if p in (24,25,27,28,30,31): e=1+2*(len(row)-1-0) if 0 else {0:1,1:3,2:5}[row.index(b)]
                if p in (32,45,47,49,53,55,57): e=2
                if p in (33,34): e={0:2,1:4}[row.index(b)]
                o.append(dict(k='cell',tx=t,box=b,exp=e,g=g))
    if p in(75,92): # chaque mot de ces tableaux est precede du titre de sa colonne
        z=next(i for i in range(1,len(o)-1) if o[i]['k']==o[i+1]['k']=='label' and abs(o[i]['box'][1]-o[i+1]['box'][1])<3); q=4 if p==75 else 8
        lb=o[z:z+2]; wd=o[z+2:z+2+q]; o[z:z+2+q]=[y for i,w in enumerate(wd) for y in (dict(lb[i%2]),w)]
        if p==75: o[z-1]=dict(o[z-1],exp=0)
        if p==75: # second tableau : chaque exemple est relu a l'arret
            seen=[i for i,y in enumerate(o) if y['k']=='word'][4:]
            for i in seen: o[i]=dict(o[i],exp=o[i]['exp']+1)
    if wi: print('!! page',p,'mots restants',wi)
    return o
def dp(It,seg,asr):
    N,M=len(seg),len(It); gap=[seg[i+1][0]-seg[i][1] for i in range(N-1)]+[3]; dur=[b-a for a,b in seg]
    med=sorted(gap)[N//2]; INF=1e9; F=[[INF]*(N+1) for _ in range(M+1)]; B=[[0]*(N+1) for _ in range(M+1)]
    F[0][0]=0; F[0][1]=1.5; cum=0; tot=sum(i['exp'] for i in It) or 1
    for i,it in enumerate(It):
        e=it['exp']; hd=it['k'] in('head','title','label'); jn=it['k']=='join'; lo,hi=(0,3) if hd else (0,12 if it.get('whole') else 3) if jn else (1,max(e+3,int(e*1.45)+1))
        mid=cum*N/tot; cum+=e; wide=14+.06*N
        for j in range(max(0,int(mid-wide)),min(N,int(mid+wide))+1):
            if F[i][j]>=INF: continue
            for k in range(lo,hi+1):
                if j+k>N: break
                c=F[i][j]+((0 if e==0 else 1.2) if k==0 else (.6 if e==0 else 0)+(k-1)*.12 if jn else abs(k-e)*(.7 if hd else .9 if e<9 else .35))
                if k:
                    l=j+k-1; c-=min(.5,max(-.3,(gap[l]-med)*.5))
                    if e>1 and not hd and dur[l]<max(dur[j:l+1])*.8: c+=.5
                    if asr:
                        a=' '.join(asr[j:l+1]) if hd or jn else asr[l]
                        s=max(sim(a,x) for x in (it.get('opts') or [it['tx']])); c=F[i][j]+.35+(k-1)*(.12 if it.get('whole') else .55)+.9*sum(len(norm(x))<3 for x in asr[j:l+1])+2.6*(.62-s) if jn else c-s*(1.6 if hd or e>2 else .2)
                if c<F[i+1][j+k]: F[i+1][j+k]=c; B[i+1][j+k]=k
    end=min(range(max(0,N-2),N+1),key=lambda j:F[M][j]+(N-j)*1.0); ks=[]; j=end
    for i in range(M,0,-1): k=B[i][j]; ks.append(k); j-=k
    return ks[::-1],j,N-end,F[M][end]
def phrases(p,It):
    """remplace chaque en-tete par les phrases exactes que le recitateur peut lire ; chacune est facultative"""
    from titles import TITLES,BAB,NAMES,chapter
    c=chapter(p); H=['الباب '+BAB[c],NAMES[c]]; T=list(TITLES.get(p,[])); o=[]
    heads=[i for i,x in enumerate(It) if x['k']=='head']; tl=[i for i,x in enumerate(It) if x['k'] in('title','label')]; assert len(heads)==2 and len(tl)==len(T),(p,len(heads),len(tl),len(T))
    same=bool(T) and T[0].split('/')[-1]==H[1] and '/' not in T[0]   # titre identique au nom du chapitre : il va sur le titre
    for i,x in enumerate(It):
        if i in heads: o.append(dict(x,ph=H[heads.index(i)],it=i,dup=same and heads.index(i)==1))
        elif i in tl: o+=[dict(x,ph=q,it=i,dup=False) for q in T[tl.index(i)].split('/')]
        else: o.append(dict(x,it=i))
    return o
def dp2(It,seg,asr,p=0):
    """alignement sur la transcription : un titre n'est place que s'il est entendu"""
    N,M=len(seg),len(It); dur=[b-a for a,b in seg]; gap=[seg[i+1][0]-seg[i][1] for i in range(N-1)]+[3]; med=sorted(gap)[N//2]; INF=1e9
    F=[[INF]*(N+1) for _ in range(M+1)]; B=[[0]*(N+1) for _ in range(M+1)]; F[0][0]=0
    for j in range(1,3):
        if j<=N and dur[j-1]<.35: F[0][j]=F[0][j-1]+.6   # bruit avant le debut
    tot=sum(i['exp'] for i in It if 'ph' not in i) or 1; cum=0; hs=sum('ph' in i for i in It)
    for i,it in enumerate(It):
        e=it['exp']; ph=it.get('ph'); jn=it['k']=='join'; mid=cum*N/tot; cum+=0 if ph else e; w=18+hs*2+.08*N
        lo,hi=(0,1) if ph else (0,12 if it.get('whole') else 3) if jn else (1,max(e+3,int(e*1.45)+1))
        for j in range(max(0,int(mid-w)),min(N,int(mid+w))+1):
            if F[i][j]>=INF: continue
            for k in range(lo,hi+1):
                if j+k>N: break
                l=j+k-1
                if ph: c=(.0 if it['dup'] else .35) if k==0 else (.25 if it['dup'] else 0)+3.2*(.62-sim(asr[l],ph))
                elif k==0: c=0 if e==0 else 1.2
                elif jn: s=max(sim(' '.join(asr[j:l+1]),x) for x in (it.get('opts') or [it['tx']])); c=.35+(k-1)*(.12 if it.get('whole') else .55)+.9*sum(len(norm(x))<3 for x in asr[j:l+1])+2.6*(.62-s)
                else:
                    c=abs(k-e)*(5 if p==75 else 1.7 if e<9 else .7 if p<80 else .4)-min(.5,max(-.3,(gap[l]-med)*.5))+(.5 if e>1 and dur[l]<max(dur[j:l+1])*.8 else 0)-sim(asr[l],it['tx'])*(1.6 if e>2 else .2)
                    c+=1.5*sum(heading(x) for x in asr[j:l+1])
                if F[i][j]+c<F[i+1][j+k]: F[i+1][j+k]=F[i][j]+c; B[i+1][j+k]=k
    end=min(range(max(0,N-2),N+1),key=lambda j:F[M][j]+sum(.4 if dur[q]<.35 or 'نانسي' in asr[q] else 4 for q in range(j,N))); ks=[]; j=end
    for i in range(M,0,-1): k=B[i][j]; ks.append(k); j-=k
    return ks[::-1],j,N-end,F[M][end]
def heading(x): return any(w in norm(x) for w in('الباب','الدرس','امثله','اشكالال','عندالو','رسمالمصحف','قراءتها'))
def run2(p,It,seg,asr):
    Q=phrases(p,It); ks,lead,tail,c=dp2(Q,seg,asr,p); out=[0]*len(It)
    for q,k in zip(Q,ks): out[q['it']]+=k
    return out,lead,tail,c
def run(p,r,asr):
    It=items(p); sg=G[r][f'{p:03d}']['seg']
    ks,lead,tail,cost=dp(It,sg,asr); return It,ks,lead,tail,cost
if __name__=='__main__':
    P=[p for p in range(15,100) if p not in TXT and f'{p:03d}' in G['abdullah']]; bad=[]; ok=0
    for p in P:
        for r in ('abdullah',):
            if f'{p:03d}' not in G[r]: continue
            f=f'{S}/asr/{r}_{p:03d}.json'; asr=json.load(open(f,encoding='utf-8')) if os.path.exists(f) else None
            It,ks,lead,tail,cost=run(p,r,asr); d=[(i['tx'][:12],i['exp'],k) for i,k in zip(It,ks) if k!=i['exp'] and i['k']!='join' and not(i['k'] in('head','title','label') and not asr and k in(0,1,2))]
            if d or lead or tail: bad.append(p); print(p,r[:3],'asr' if asr else '-','lead',lead,'tail',tail,d[:12])
            else: ok+=1
    print('alignements parfaits',ok,'a verifier',len(bad))
