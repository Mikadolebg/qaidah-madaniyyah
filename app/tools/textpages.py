"""Pages de texte : chaque segment lu est retrouve dans le texte arabe de la page, puis dessine ligne par ligne."""
import difflib
from align import chars,norm,MK
def lines(p):
    L=[]
    for c in sorted((c for c in chars(p) if c[0] not in MK and 18<c[3]<655),key=lambda c:c[3]):
        if L and abs(c[3]-L[-1][-1][3])<6.5: L[-1].append(c)
        else: L.append([c])
    return [sorted(l,key=lambda c:-c[2]) for l in L]
def align(p,seg,asr):
    LN=lines(p); doc=[]
    for k,l in enumerate(LN):
        for c in l:
            for x in norm(c[0]): doc.append((x,k,c[1],c[2]))
    D=''.join(d[0] for d in doc); A=[];
    for i,t in enumerate(asr): A+=[(x,i) for x in norm(t)]
    sm=difflib.SequenceMatcher(None,D,''.join(a[0] for a in A),autojunk=False); hit={}
    for a,b,n in sm.get_matching_blocks():
        if n<2: continue
        for z in range(n): hit.setdefault(A[b+z][1],[]).append(a+z)
    out=[]
    for i,s in enumerate(seg):
        h=hit.get(i,[]); m=len(norm(asr[i]))
        if len(h)<max(2,.35*m): out.append([[s],[],asr[i],0]); continue
        a,b=min(h),max(h)
        if b-a>1.7*m+12: h=sorted(h); mid=h[len(h)//2]; h=[x for x in h if abs(x-mid)<=m*.8+3]; a,b=min(h),max(h)
        bx=[]
        for k in sorted({doc[z][1] for z in range(a,b+1)}):
            q=[doc[z] for z in range(a,b+1) if doc[z][1]==k]; x0,x1=min(c[2] for c in q),max(c[3] for c in q)
            y=[c[3] for c in LN[k]]; yy=sum(y)/len(y); sz=max(c[4] for c in LN[k]); hh=max(17,min(34,sz*1.55))
            bx.append([round(x0-2,1),round(yy-hh/2,1),round(x1-x0+4,1),round(hh,1)])
        out.append([[s],bx,asr[i],round(len(h)/max(1,m),2)])
    return out
