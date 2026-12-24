"""Pages de texte : le texte imprime dans le cadre allume doit etre celui que l'on entend."""
import json,sys,re; S,B=sys.argv[1:3]; sys.path.insert(0,S+'/scripts'); sys.stdout.reconfigure(encoding='utf-8')
from align import TXT,chars,MK,sim,norm; import textpages as TP
book=json.load(open(B,encoding='utf-8')); F=json.load(open(S+'/seg_fine.json'))['abdullah']; W_,H_=481.89,680.315; tot=ok=0
def printed(ch,boxes):
    o=[]
    for x,y,w,h in boxes:
        x,y,w,h=x*W_/100,y*H_/100,w*W_/100,h*H_/100; q=[c for c in ch if x-.5<=(c[1]+c[2])/2<=x+w+.5 and y<=c[3]<=y+h and c[0] not in MK]
        rows=[]
        for c in sorted(q,key=lambda c:c[3]):
            if rows and abs(rows[-1][0][3]-c[3])<7: rows[-1].append(c)
            else: rows.append([c])
        o.append(' '.join(''.join(c[0] for c in sorted(r,key=lambda c:-c[2])) for r in rows))
    return ' '.join(o)
def words(t):
    try: return ''.join(TP.tokens(t)) if hasattr(TP,'tokens') else norm(t)
    except Exception: return norm(t)
for P in book['pages']:
    p=P['n']
    if p not in TXT or not P['sound'] or p in(3,5): continue
    a=json.load(open(f'{S}/asr/abdullah_{p:03d}.json',encoding='utf-8')); at={round(s[0],2):i for i,s in enumerate(F[f'{p:03d}']['seg'])}; ch=chars(p); bad=[]
    for u in P['u']:
        if u['k']!='text' or not u['a']: continue
        ids=[at[round(s[0],2)] for s in u['a']]; heard=' '.join(a[i] for i in ids); t=printed(ch,u['b'].get('ar',[])); tot+=1
        s=max(sim(heard,t),sim(heard,words(t)) if t else 0)
        if s>=.55: ok+=1
        else: bad.append((ids[0],heard[:44],t[:44],round(s,2)))
    if bad: print(p,*bad,sep='\n   ')
print('morceaux de texte',tot,'conformes',ok)
