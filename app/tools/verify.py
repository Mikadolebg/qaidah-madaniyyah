"""Independent check: the word heard in the last segment of each unit against the written word."""
import json,sys,os; S,B=sys.argv[1:3]; sys.path.insert(0,S+'/scripts'); sys.stdout.reconfigure(encoding='utf-8')
from align import sim
G=json.load(open(S+'/seg_fine.json'))
book=json.load(open(B,encoding='utf-8')); tot=0; good=0; bad=[]; per={}
for P in book['pages']:
    p=P['n']
    for r in ('abdullah',) if P['sound'] else ():
        f=f'{S}/asr/{r}_{p:03d}.json'
        if not os.path.exists(f): continue
        a=json.load(open(f,encoding='utf-8')); at={round(s[0],2):x for s,x in zip(G[r][f'{p:03d}']['seg'],a)}
        for u in P['u']:
            if u['k']!='word' or not u['a'] or len(u['tx'])<5: continue
            x=at[round(u['a'][-1][0],2)]; s=sim(x,u['tx']); tot+=1; good+=s>=.55; e=per.setdefault((r[:3],p),[0,0]); e[0]+=s>=.55; e[1]+=1
            if s<.55: bad.append((p,r[:3],u['tx'],x[:24],round(s,2)))
print('words checked',tot,'recognized',good,f'{100*good/max(1,tot):.1f}%'); print({f'{k[0]}{k[1]}':f'{v[0]}/{v[1]}' for k,v in per.items()}); print(bad[:70])
