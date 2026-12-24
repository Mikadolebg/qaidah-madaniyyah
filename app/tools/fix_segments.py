"""Page 20 : deux phrases lues presque sans pause (« الألف المقصورة » puis « أشكال الألف المقصورة ») : coupees au silence le plus long."""
import json,sys,numpy as np; A,S=sys.argv[1:3]; sys.path.insert(0,S+'/scripts'); from refine import envelope,DT
P='020'; f=f'{S}/asr/abdullah_{P}.json'; a=json.load(open(f,encoding='utf-8')); i=next((k for k,x in enumerate(a) if 'المقصورة أشكال' in x),None)
if i is None: print('deja fait'); sys.exit()
e=envelope(f'{A}/{P}.mp3'); g=json.load(open(S+'/seg.json')); h=json.load(open(S+'/seg_fine.json')); s0,s1=g['abdullah'][P]['seg'][i]
k0,k1=int((s0+.5)/DT),int((s1-.5)/DT); quiet=e[k0:k1]<e[k0:k1].max()-40; best=(0,0); n=0
for j,q in enumerate(quiet): n=n+1 if q else 0; best=max(best,(n,j))
c0,c1=(k0+best[1]-best[0]+1)*DT,(k0+best[1]+1)*DT; print('coupure',round(c0,2),round(c1,2))
for d,fn in((g,'seg.json'),(h,'seg_fine.json')): x=d['abdullah'][P]['seg'][i]; d['abdullah'][P]['seg'][i:i+1]=[[x[0],round(c0,3)],[round(c1,3),x[1]]]; json.dump(d,open(f'{S}/{fn}','w'))
a[i:i+1]=['الألف المقصورة','أشكال الألف المقصورة']; json.dump(a,open(f,'w',encoding='utf-8'),ensure_ascii=False)
