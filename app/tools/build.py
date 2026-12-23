import json,sys,os
S,OUT=sys.argv[1:3]; sys.path.insert(0,S+'/scripts'); sys.stdout.reconfigure(encoding='utf-8')
from build_pages import CH,EMPTY
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    import build_pages
    todo=sorted((p for p in range(1,101) if p not in EMPTY),key=lambda p:-(83<=p<=87))
    with ProcessPoolExecutor(5) as ex: Z=list(ex.map(build_pages.one,todo))
    P=sorted((z[0] for z in Z),key=lambda q:q['n']); rep=sorted(z[1] for z in Z if z[1])
    book=dict(pages=P,chapters=[dict(n=n,page=pg,t=dict(ar=a,en=e,fr=f)) for n,pg,a,e,f in CH])
    json.dump(book,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
    X=[u for q in P for u in q['u'] if u['k'] in('cell','word')]
    print('pages',len(P),'cases/mots',len(X),'avec lettres suivies',sum('st' in u for u in X),'sans fr',sum('fr' not in u['b'] for u in X),'sans audio',sum(not u['a'] for u in X),'Ko',os.path.getsize(OUT)//1000)
    print('texte (retrouves/segments)',rep)
    print('titres sans cadre en/fr',[(q['n'],l) for q in P for u in q['u'] if u['k'] in('title','label') for l in('en','fr') if l not in u['b']])
