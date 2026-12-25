"""Moves the outlines used by a single page out of the dictionary of the edition, into that page.
A reader then downloads the dictionary (needed before any page shows) three times faster.
Runs after assets17.py, on public/pages. Running it again changes nothing."""
import sys,re,os,json,hashlib,collections; R=sys.argv[1]
from concurrent.futures import ProcessPoolExecutor
REF=re.compile(r' d="@(\d+)"'); HEAD=re.compile(r'^<!--paths:([0-9a-f]{12})-->\n')
fill=lambda t,a:REF.sub(lambda m:f' d="{a[int(m[1])]}"',HEAD.sub('',t))
def write(f,t): open(f,'w',encoding='utf-8',newline='\n').write(t)
def edition(l):
    d=f'{R}/public/pages/{l}'; old=[f for f in os.listdir(d) if f.startswith('paths.')]; assert len(old)==1,(l,old)
    a=json.load(open(f'{d}/{old[0]}',encoding='utf-8')); P={f:open(f'{d}/{f}',encoding='utf-8',newline='').read() for f in sorted(os.listdir(d)) if f.endswith('.svg')}
    n=collections.Counter(i for t in P.values() for i in {int(x) for x in REF.findall(t)}); keep=[i for i in range(len(a)) if n[i]>1]; at={i:k for k,i in enumerate(keep)}
    b=[a[i] for i in keep]; text=json.dumps(b,separators=(',',':')); h=hashlib.sha1(text.encode()).hexdigest()[:12]; new=f'paths.{h}.json'
    for f,t in P.items():
        assert HEAD.match(t)[1]==old[0][6:18],(l,f); u=REF.sub(lambda m:f' d="@{at[int(m[1])]}"' if int(m[1]) in at else f' d="{a[int(m[1])]}"',HEAD.sub(f'<!--paths:{h}-->\n',t))
        assert fill(u,b)==fill(t,a),(l,f); P[f]=u # the drawing is the same, character by character
    write(f'{d}/{new}',text)
    for f,u in P.items(): write(f'{d}/{f}',u)
    if new!=old[0]: os.remove(f'{d}/{old[0]}')
    return f'{l}: {len(a)} outlines, {len(b)} left in the dictionary, {len(text)//1024} KB'
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: print('\n'.join(ex.map(edition,[l for l in sorted(os.listdir(R+'/public/pages')) if l!='shared'])))
