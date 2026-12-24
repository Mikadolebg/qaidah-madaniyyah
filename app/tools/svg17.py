import pymupdf,sys,re,hashlib,base64,json,os; S=sys.argv[1]; sys.path.insert(0,S+'/scripts')
from concurrent.futures import ProcessPoolExecutor
from ed import C,path,index
pymupdf.TOOLS.mupdf_display_errors(False); num=re.compile(r'(\d*\.\d{4})\d+'); docs={}
def one(a):
    c,p=a; d=docs.setdefault(c,pymupdf.open(path(S,c))); s=d[index(c,p)].get_svg_image(text_as_path=True); im=[]
    parts=re.split(r'(xlink:href="data:[^"]+")',s); o=[]
    for i,x in enumerate(parts):
        if i%2:
            u=re.sub(r'\\n|\s+','',x[len('xlink:href="'):-1]); h=hashlib.sha1(u.encode()).hexdigest()[:12]; im.append((h,len(u),u[:22])); f=f'{S}/svg17/img/{h}'
            if not os.path.exists(f): open(f,'w').write(u)
            o.append(f'xlink:href="shared:{h}"')
        else: o.append(re.sub(r' data-text="[^"]*"','',num.sub(r'\1',x)))
    t=''.join(o); open(f'{S}/svg17/{c}/{p:03d}.svg','w',encoding='utf-8').write(t); return c,p,len(t),im
if __name__=='__main__':
    os.makedirs(S+'/svg17/img',exist_ok=True)
    with ProcessPoolExecutor(6) as ex: R=list(ex.map(one,[(c,p) for c in C for p in range(1,101)],chunksize=20))
    json.dump(R,open(S+'/svg17.json','w')); H={}; use={}
    for c,p,n,im in R:
        for h,z,k in im: H[h]=(z,k); use.setdefault(h,set()).add(c)
    for c in C: print(c,'svg sans images',round(sum(r[2] for r in R if r[0]==c)/1e6,1),'Mo; images',round(sum(z for r in R if r[0]==c for _,z,_ in r[3])/1e6*.75,1),'Mo')
    print('images distinctes',len(H),round(sum(z for z,_ in H.values())*.75/1e6,1),'Mo; communes a >=2 editions',sum(len(u)>1 for u in use.values()),'; propres a une seule',sum(len(u)==1 for u in use.values()),round(sum(H[h][0] for h in H if len(use[h])==1)*.75/1e6,1),'Mo')
    from collections import Counter; print(Counter(k[:16] for _,k in H.values()))
