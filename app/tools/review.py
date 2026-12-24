"""Revue complete : chaque segment joue doit correspondre au texte sous son selecteur, et aucun decalage ne doit mieux convenir."""
import json,sys,os,re; S,B=sys.argv[1:3]; sys.path.insert(0,S+'/scripts'); sys.stdout.reconfigure(encoding='utf-8')
from align import norm,sim; from lex import plan,parts; from build_pages import CELLPLAN; from titles import *
F=json.load(open(S+'/seg_fine.json'))['abdullah']; book=json.load(open(B,encoding='utf-8'))
G={}
for i,g in enumerate(['اءأإآعهىح','بفم','تطدثض','ثسصشزذ','جشز','حخهغعك','دضطذظت','ذزظدض','رغلن','قكخغ','لنر','منبي','وفبا','يياىن']):
    for c in g: G.setdefault(c,set()).add(i)
NAME=dict(zip('ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ة'.split(),'الف باء تاء ثاء جيم حاء خاء دال ذال راء زاي سين شين صاد ضاد طاء ظاء عين غين فاء قاف كاف لام ميم نون هاء واو ياء تاء'.split()))
def like(heard,want):
    h,w=norm(heard),norm(want)
    if not h: return .5
    if len(w)<=2: return 1. if G.get(h[0],set())&G.get(w[0],set()) or (len(h)>1 and h[1]==w[0]) else 0.
    return max(sim(h,w),.9 if w in h else 0)
def expected(p,u):
    k=len(u['a']); t=u['tx']
    if 15<=p<=19: return [NAME.get(norm(t)[:1] or t[:1],t)]*k
    if p==20: return ['الف مقصورة' if t.strip() in('ى','ـى') else 'همزة ممدودة' if 'آ' in t else 'همزة']*k
    if p in(98,99): return None
    if u['k']=='word':
        pl=plan(t); n=parts(t)[1]; L=[c for c in t if '\u0621'<=c<='\u064a']
        if len(pl)==k: return [''.join(L[a:b+1]) for a,b in pl]
        return [None]*(k-1)+[t]
    L=[c for c in norm(t)] if u['k']=='cell' else []; pl=CELLPLAN.get(k)
    return [''.join(L[a:b+1]) for a,b in pl] if pl and 1+max(r[1] for r in pl)==len(L) else [None]*(k-1)+[t]
tot=ok=0; worst=[]; shift=[]; heads=[]
for P in book['pages']:
    p=P['n']; f=f'{S}/asr/abdullah_{p:03d}.json'
    if not P['sound']: continue
    if not os.path.exists(f): print('non transcrite',p); continue
    a=json.load(open(f,encoding='utf-8')); at={round(s[0],2):i for i,s in enumerate(F[f'{p:03d}']['seg'])}; E={}; own={}; c=chapter(p) if p>=13 else 0; T=[x for x in TITLES.get(p,[])]; H=['الباب '+BAB[c],NAMES[c]]; ih=it=0
    for n,u in enumerate(P['u']):
        ids=[at[round(s[0],2)] for s in u['a']]
        if u['k']=='head': want=[H[ih]]*len(ids); ih+=1
        elif u['k'] in('title','label'): q=T[it].split('/') if it<len(T) else ['?']; it+=1; want=q[-len(ids):] if ids else []
        elif u['k'] in('cell','word') and p!=11: want=expected(p,u)
        else: want=None
        if u['k'] in('head','title','label'): heads+=[(p,u['k'],a[i][:24],w) for i,w in zip(ids,want) if like(a[i],w)<.5]
        for i,w in zip(ids,want or []):
            if w: E[i]=w; own[i]=n
    if not E: continue
    sc=lambda d:sum(like(a[i+d],w) for i,w in E.items() if 0<=i+d<len(a))/len(E); s0=sc(0); alt=max((sc(d),d) for d in(-3,-2,-1,1,2,3)); tot+=len(E); ok+=sum(like(a[i],w)>=.5 for i,w in E.items())
    if alt[0]>s0-.08: shift.append((p,round(s0,2),alt))
    # decalage local : fenetre glissante
    I=sorted(E)
    for z in range(0,len(I)-8,4):
        W=I[z:z+9]; l0=sum(like(a[i],E[i]) for i in W); l1=max((sum(like(a[i+d],E[i]) for i in W if 0<=i+d<len(a)),d) for d in(-1,1))
        if l1[0]>l0+1.5: worst.append((p,W[0],round(l0,1),l1))
print('sons controles',tot,'conformes',ok,f'{100*ok/max(1,tot):.1f}%'); print('en-tetes douteux',len(heads),heads[:20]); print('pages ou un decalage conviendrait aussi bien',shift); print('zones suspectes',worst[:20])
