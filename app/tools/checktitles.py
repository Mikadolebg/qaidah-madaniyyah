"""Dans chaque edition, titres et etiquettes : a la meme hauteur que dans le livre arabe, et jamais l'un sur l'autre."""
import json,sys; sys.stdout.reconfigure(encoding='utf-8'); b=json.load(open(sys.argv[1],encoding='utf-8'))
L='en fr ur id ms bn hi fa ru es it pt sq ha sw ff ml zh'.split(); n=0; bad=[]
for P in b['pages']:
    for l in L:
        o=[]
        for i,u in enumerate(P['u']):
            if u['k'] not in('head','title','label'): continue
            n+=1; x=u['b'].get(l) or (u['b'].get('fr') if l!='en' else None); a=u['b']['ar'][0]
            if not x: bad.append((P['n'],l,i,u['k'],'absent')); continue
            x=x[0]; d=x[1]+x[3]/2-a[1]-a[3]/2
            if abs(d)>4: bad.append((P['n'],l,i,u['k'],'hauteur',round(d,1)))
            if u['k']!='head' and x[2]<.45*a[2]: bad.append((P['n'],l,i,u['k'],'etroit',round(x[2]),round(a[2])))
            for j,y in o:
                w=min(x[0]+x[2],y[0]+y[2])-max(x[0],y[0]); h=min(x[1]+x[3],y[1]+y[3])-max(x[1],y[1])
                if w>2 and h>1 and not(l=='en' and u['k']=='head'): bad.append((P['n'],l,i,u['k'],'sur',j))
            o.append((i,x))
print('cadres de titres controles',n,'douteux',len(bad))
from collections import defaultdict; g=defaultdict(list)
for q in bad: g[(q[0],)+q[2:]].append(q[1])
for k,v in sorted(g.items(),key=str): print('  ',k,' '.join(v))
