"""Pages des 19 editions : images communes stockees une fois, traces longs dans un dictionnaire par edition."""
import sys,re,os,json,hashlib,base64,io,shutil,pymupdf; S,R=sys.argv[1:3]; sys.path.insert(0,S+'/scripts')
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageChops
from ed import C,path
EMPTY={12,60,68,72,76,88,96}; num=re.compile(r'(\d*\.\d{4})\d+'); LONG=re.compile(r' d="([^"]{120,})"'); IMG=re.compile(r'xlink:href="shared:(\w+)"')
def raw(l,p):
    if l in C: return open(f'{S}/svg17/{l}/{p:03d}.svg',encoding='utf-8').read()
    o=[]; s=open(f'{S}/svg/{l}/{p+2:03d}.svg',encoding='utf-8').read()
    for i,x in enumerate(re.split(r'(xlink:href="data:[^"]+")',s)):
        if i%2:
            u=re.sub(r'\\n|\s+','',x[12:-1]); h=hashlib.sha1(u.encode()).hexdigest()[:12]; f=f'{S}/svg17/img/{h}'
            if not os.path.exists(f): open(f,'w').write(u)
            o.append(f'xlink:href="shared:{h}"')
        else: o.append(re.sub(r' data-text="[^"]*"','',num.sub(r'\1',x)))
    return ''.join(o)
def seal(a):
    """le nom du dictionnaire est son empreinte, inscrite en tete de chaque page : un melange de versions est impossible"""
    out,text,names=a; h=hashlib.sha1(text.encode()).hexdigest()[:12]; open(f'{out}/paths.{h}.json','w',encoding='utf-8',newline='\n').write(text)
    for f in os.listdir(out):
        if f.endswith('.svg'): t=open(f'{out}/{f}',encoding='utf-8').read(); open(f'{out}/{f}','w',encoding='utf-8',newline='\n').write(f'<!--paths:{h}-->\n'+re.sub(r'"@([0-9a-f]{12})"',lambda m:f'"@{names[m[1]]}"',t))
def edition(l):
    rep=REP; D={}; used=set(); out=f'{R}/public/pages/{l}'; shutil.rmtree(out,ignore_errors=True); os.makedirs(out)
    for p in range(1,101):
        if p in EMPTY: continue
        t=raw(l,p); t=IMG.sub(lambda m:(used.add(rep.get(m[1],m[1])),f'xlink:href="@{rep.get(m[1],m[1])}" preserveAspectRatio="none"')[1],t)
        t=LONG.sub(lambda m:f' d="@{D.setdefault(m[1],len(D))}"',t); t=re.sub(r'\n+','\n',t); open(f'{out}/{p:03d}.svg','w',encoding='utf-8',newline='\n').write(t)
    d=pymupdf.open(path(S,l) if l in C else f"{S}/dl/{'ar1' if l=='ar' else 'en'}/book.pdf"); x=d[0].get_pixmap(matrix=pymupdf.Matrix(2.2,2.2)); Image.frombytes('RGB',(x.width,x.height),x.samples).save(f'{out}/cover.webp',quality=80,method=6)
    return l,used,json.dumps(list(D),separators=(',',':'))
def decode(h):
    """decodage par le moteur PDF : gere le CMJN et les profils comme le livre d'origine"""
    u=open(f'{S}/svg17/img/{h}').read(); k,b=u.split(',',1); b=base64.b64decode(b); im=Image.open(io.BytesIO(b))
    if im.mode=='CMYK': # JPEG d'imprimerie Adobe : encres stockees en negatif
        neg=ImageChops.invert(im) if im.info.get('adobe') else im; p=pymupdf.Pixmap(pymupdf.csRGB,pymupdf.Pixmap(pymupdf.csCMYK,*im.size,neg.tobytes(),False)); im=Image.frombytes('RGB',(p.width,p.height),p.samples)
    elif im.mode not in('RGB','RGBA'): im=im.convert('RGBA' if 'A' in im.mode or 'transparency' in im.info else 'RGB')
    return 'png' in k,im
def picture(h):
    png,im=decode(h); o=io.BytesIO(); im.save(o,'WEBP',lossless=True,quality=80,method=5) if png else im.save(o,'WEBP',quality=86,method=6)
    n=hashlib.sha1(o.getvalue()).hexdigest()[:12]; f=f'{R}/public/pages/shared/{n}.webp'; open(f,'wb').write(o.getvalue()) # nom = empreinte du contenu
    a,q=(list(x.convert('L').resize((64,64)).getdata()) for x in (Image.open(f),im)); d=sum(abs(x-y) for x,y in zip(a,q))/4096; assert (png and im.mode=='RGBA') or d<4,(h,d)
    return h,n
REP={m[0]:g[0][0] for _,G in json.load(open(S+'/groups.json')) for g in G for m in g}
if __name__=='__main__':
    pymupdf.TOOLS.mupdf_display_errors(False); L=['ar','en']+C; shutil.rmtree(R+'/public/pages/shared',ignore_errors=True); os.makedirs(R+'/public/pages/shared')
    with ProcessPoolExecutor(6) as ex:
        U=list(ex.map(edition,L)); H=sorted(set().union(*(u[1] for u in U))); N=dict(ex.map(picture,H,chunksize=8)); list(ex.map(seal,[(f'{R}/public/pages/{l}',x,N) for l,_,x in U]))
    import zlib
    for l in L:
        q=f'{R}/public/pages/{l}'; b=[open(f'{q}/{f}','rb').read() for f in os.listdir(q) if not f.endswith('.webp')]; print(l,f'brut {sum(map(len,b))/1e6:.1f} zip {sum(len(zlib.compress(x)) for x in b)/1e6:.2f} couverture {os.path.getsize(q+"/cover.webp")//1000} Ko',end=' | ')
    q=R+'/public/pages/shared'; print('\nimages communes',len(os.listdir(q)),round(sum(os.path.getsize(f'{q}/{f}') for f in os.listdir(q))/1e6,1),'Mo')
