"""Ajoute a book.json les cadres propres aux 16 editions ; tout le reste est herite du francais."""
import json,sys; S,B=sys.argv[1:3]; b=json.load(open(B,encoding='utf-8')); P={p['n']:p for p in b['pages']}; n=0
from importlib import import_module; sys.path.insert(0,S+'/scripts'); from ed import C
for p in b['pages']:
    for u in p['u']:
        for c in C:
            if c!='fr': u['b'].pop(c,None)
HINDI={20:[[13.4,18.2,19.2,4],[13.4,55,28.3,3.7],[13.4,80.3,28.3,3.6]],67:[[14.5,19.1,35.3,3.3],[14.5,42.9,35.3,3.3],[14.5,68.2,35.3,3.3]],91:[[11,18.9,29.8,3.5],None],93:[None,None,[9.7,66.9,29.2,3.4]],94:[[11.5,19.6,41,3.5],[12,64.9,30.3,3.4]],95:[[10.4,19.3,29,3.6]]}
TITRE_FR={99:[39.5,10.3,21.5,5.9]} # titre sans cadre dans les PDF traduits
for p,x in TITRE_FR.items(): next(u for u in P[p]['u'] if u['k']=='title')['b']['fr']=[x]
for c,p,o in json.load(open(S+'/boxes17.json')):
    if c=='hi' and p in HINDI: # etiquettes a gauche dans l'edition hindi
        o.update({str(i):[x] for i,x in zip([i for i,u in enumerate(P[p]['u']) if u['k']=='label'],HINDI[p]) if x})
    H=[str(i) for i,u in enumerate(P[p]['u']) if u['k']=='head']
    if len(H)==2 and o.get(H[0]) and o.get(H[0])==o.get(H[1]): o.pop(H[0]) # petit cadre du chapitre non detecte
    for i,x in o.items():
        u=P[p]['u'][int(i)]
        if x and u['k']=='title' and x[0][2]<.5*u['b']['ar'][0][2]: continue # morceau de titre : celui du francais convient
        if x and x!=u['b'].get('fr'): u['b'][c]=x; n+=1
json.dump(b,open(B,'w',encoding='utf-8',newline='\n'),ensure_ascii=False,separators=(',',':'))
import os; print('cadres propres',n,'book.json',os.path.getsize(B)//1000,'Ko')
