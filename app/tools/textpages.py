"""Pages de texte : chaque segment lu est retrouve dans le texte arabe de la page, puis dessine ligne par ligne."""
import difflib,re,unicodedata
from align import chars,norm,sim,MK
def lines(p):
    L=[]
    for c in sorted((c for c in chars(p) if c[0] not in MK and 18<c[3]<634),key=lambda c:c[3]):
        if L and abs(c[3]-L[-1][-1][3])<6.5: L[-1].append(c)
        else: L.append([c])
    return [sorted(l,key=lambda c:-c[2]) for l in L]
U='صفر واحد اثنان ثلاثة اربعة خمسة ستة سبعة ثمانية تسعة عشرة'.split(); DZ=' عشر عشرون ثلاثون اربعون خمسون ستون سبعون ثمانون تسعون'.split(' ')
def number(n):
    if n<=10: return U[n]
    if n<20: return {11:'احد عشر',12:'اثنا عشر'}.get(n,f'{U[n-10]} عشر')
    if n==100: return 'مئة'
    d,u=divmod(n,10); return DZ[d] if not u else f'{U[u]} و{DZ[d]}'
DIG='٠١٢٣٤٥٦٧٨٩'
def spoken(t): return re.sub(r'\d+',lambda m:' '+number(int(m[0]))+' ' if int(m[0])<=100 else m[0],t)
def tokens(l):
    """caracteres d'une ligne, de droite a gauche ; les nombres deviennent leur lecture, « ص » devant un nombre devient « صفحة »"""
    o=[]; i=0
    while i<len(l):
        ch=unicodedata.normalize('NFKC',l[i][0])
        if ch in DIG or ch.isdigit():
            j=i
            while j+1<len(l) and unicodedata.normalize('NFKC',l[j+1][0]).isdigit() and l[j][1]-l[j+1][2]<4: j+=1
            run=sorted(l[i:j+1],key=lambda c:c[1]); n=int(''.join(str(int(unicodedata.normalize('NFKC',c[0]))) for c in run)); x0,x1=min(c[1] for c in run),max(c[2] for c in run)
            if o and o[-1][0]=='ص' and o[-1][1]-x1<12: s=o.pop(); o+=[(x,s[1],s[2]) for x in norm('صفحة')]
            o+=[(x,x0,x1) for x in norm(number(n))] if n<=100 else []; i=j+1; continue
        o+=[(x,l[i][1],l[i][2]) for x in norm(l[i][0])]; i+=1
    return o
def teacher(LN,asr):
    """titre encadre « للمعلم » : traite a part, il est dessine en lettres espacees"""
    l=next((l for l in LN if l[0][3]<85 and sim(''.join(c[0] for c in l),'للمعلم')>.8),None); i=next((i for i,t in enumerate(asr[:4]) if sim(t,'للمعلم')>.8),None)
    return (None,None) if l is None or i is None else (l,i)
def groups(doc,lo,hi):
    """signes isoles entre deux morceaux reconnus, coupes la ou l'espace est visible"""
    g=[[lo,lo]]
    for z in range(lo+1,hi+1):
        if doc[z][1]==doc[z-1][1] and doc[z-1][2]-doc[z][3]<2.5: g[-1][1]=z
        else: g.append([z,z])
    return g
def fill(rng,doc,seg,first):
    """prolonge chaque morceau : jusqu'au bout du mot, puis sur le texte voisin que sa duree justifie"""
    N=len(rng); joined=lambda z:doc[z][1]==doc[z-1][1] and doc[z-1][2]-doc[z][3]<1.6; used=set()
    for r in rng:
        if r: used|=set(range(r[0],r[1]+1))
    rng=[list(r) if r else None for r in rng]
    for i in range(first,N):
        if not rng[i]: continue
        while rng[i][1]+1<len(doc) and rng[i][1]+1 not in used and joined(rng[i][1]+1): rng[i][1]+=1; used.add(rng[i][1])
        while rng[i][0]>0 and rng[i][0]-1 not in used and joined(rng[i][0]): rng[i][0]-=1; used.add(rng[i][0])
    L=[seg[i][1]-seg[i][0] for i in range(N)]; n=lambda i:rng[i][1]-rng[i][0]+1; Z=sorted(L[i]/n(i) for i in range(first,N) if rng[i] and n(i)>12); rate=Z[len(Z)//2] if Z else .09
    for i in range(first,N):
        if not rng[i]: continue
        j=next((j for j in range(i+1,N) if rng[j] and rng[j][0]>rng[i][1]),None); a,b=rng[i][1]+1,(rng[j][0]-1 if j else len(doc)-1)
        while j and b>=a and doc[b][1]==doc[rng[j][0]][1]!=doc[rng[i][1]][1] and rng[j][0]-b<=8: b-=1   # numero ou puce en tete de la ligne suivante
        g=b-a+1
        if g<1 or (g<4 and doc[a][1]!=doc[rng[i][1]][1]) or any(z in used for z in range(a,b+1)): continue
        if L[i]/rate-n(i)>.55*g: rng[i][1]=b
        elif j and L[j]/rate-n(j)>.55*g: rng[j][0]=a
        else: continue
        used|=set(range(a,b+1))
    return [tuple(r) if r else None for r in rng]
def align(p,seg,asr):
    asr=[spoken(x) for x in asr]; LN=lines(p); doc=[]
    if p>=13 and p!=100: LN=[[c for c in l if c[3]>=48] for l in LN]; LN=[l for l in LN if l]   # l'en-tete est traite a part
    TL,ti=teacher(LN,asr) if p>=13 and p!=100 else (None,None); first=0 if ti is None else ti+1
    if TL is not None: LN=[l for l in LN if l is not TL]
    for k,l in enumerate(LN):
        for x,x0,x1 in tokens(l): doc.append((x,k,x0,x1))
    D=''.join(d[0] for d in doc); A=[];
    for i,t in enumerate(asr): A+=[(x,i) for x in norm(t)] if i>=first else []
    sm=difflib.SequenceMatcher(None,D,''.join(a[0] for a in A),autojunk=False); hit={}
    for a,b,n in sm.get_matching_blocks():
        if n<2: continue
        for z in range(n): hit.setdefault(A[b+z][1],[]).append(a+z)
    rng=[None]*len(seg); q=[0]*len(seg)
    for i in range(len(seg)):
        h=hit.get(i,[]); m=len(norm(asr[i]))
        if len(h)<max(2,.35*m): continue
        a,b=min(h),max(h)
        if b-a>1.7*m+12: h=sorted(h); mid=h[len(h)//2]; h=[x for x in h if abs(x-mid)<=m*.8+3]; a,b=min(h),max(h)
        rng[i]=(a,b); q[i]=round(len(h)/max(1,m),2)
    # morceaux non reconnus (lettres isolees, mots tres courts) : places entre leurs voisins, dans l'ordre du texte
    i=first
    while i<len(seg):
        if rng[i]: i+=1; continue
        j=i
        while j<len(seg) and not rng[j]: j+=1
        lo=rng[i-1][1]+1 if i>first else 0; hi=rng[j][0]-1 if j<len(seg) else len(D)-1; w=[max(1,len(norm(asr[k]))) for k in range(i,j)]; n=hi-lo+1
        g=groups(doc,lo,hi) if n>=1 else []
        if j<len(seg) and i and len(g)==j-i and n<=4*sum(w)+20:
            for k,q_ in zip(range(i,j),g): rng[k]=tuple(q_)
        elif i and j<len(seg) and 1<=n<=4*sum(w)+20:
            c=0
            for k,x in zip(range(i,j),w): s0=lo+int(c*n/sum(w)); c+=x; s1=lo+max(int(c*n/sum(w))-1,s0-lo); rng[k]=(min(s0,hi),min(max(s0,s1),hi))
        elif j==len(seg) and i and j-i<=1: rng[i]=rng[i-1]
        elif j<len(seg): # aucun texte libre entre les voisins : le morceau accompagne le suivant
            for k in range(i,j): rng[k]=rng[j]
        i=j
    rng=fill(rng,doc,seg,first); out=[]
    for i,s in enumerate(seg):
        if i==ti: x0,x1=min(c[1] for c in TL),max(c[2] for c in TL); y=sum(c[3] for c in TL)/len(TL); h=TL[0][4]*1.55; out.append([[s],[[round(x0-4,1),round(y-h/2,1),round(x1-x0+8,1),round(h,1)]],asr[i],1,'للمعلم']); continue
        if not rng[i]: out.append([[s],[],asr[i],0]); continue
        a,b=rng[i]; bx=[]
        for k in sorted({doc[z][1] for z in range(a,b+1)}):
            g=[doc[z] for z in range(a,b+1) if doc[z][1]==k]; x0,x1=min(c[2] for c in g),max(c[3] for c in g)
            y=[c[3] for c in LN[k]]; yy=sum(y)/len(y); sz=max(c[4] for c in LN[k]); hh=max(17,min(34,sz*1.55))
            bx.append([round(x0-2,1),round(yy-hh/2,1),round(x1-x0+4,1),round(hh,1)])
        out.append([[s],bx,asr[i],q[i],D[a:b+1]])
    return out
