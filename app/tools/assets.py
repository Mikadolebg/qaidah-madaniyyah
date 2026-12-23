import pymupdf,re,sys,os
from concurrent.futures import ProcessPoolExecutor
S,R=sys.argv[1:3]; OFF={'ar':2,'en':2,'fr':1}; K={'ar':'ar1','en':'en','fr':'fr'}
num=re.compile(r'(\d*\.\d{4})\d+')
def one(a):
    l,p=a; s=open(f'{S}/svg/{l}/{p+OFF[l]:03d}.svg',encoding='utf-8').read()
    parts=re.split(r'(xlink:href="data:[^"]+")',s)
    s=''.join(re.sub(r'\\n|\s+','',x).replace('xlink:href','xlink:href') if i%2 else re.sub(r' data-text="[^"]*"','',num.sub(r'\1',x)) for i,x in enumerate(parts))
    open(f'{R}/public/pages/{l}/{p:03d}.svg','w',encoding='utf-8').write(s); return len(s)
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: n=list(ex.map(one,[(l,p) for l in OFF for p in range(1,101)],chunksize=10))
    from PIL import Image
    for l in OFF:
        d=pymupdf.open(f'{S}/dl/{K[l]}/book.pdf')
        for nm,i in (('cover',0),('back',len(d)-1)):
            x=d[i].get_pixmap(matrix=pymupdf.Matrix(2.6,2.6)); Image.frombytes('RGB',(x.width,x.height),x.samples).save(f'{R}/public/pages/{l}/{nm}.webp',quality=88,method=5)
    d=pymupdf.open(f'{S}/dl/ar1/book.pdf'); r=pymupdf.Rect(130,365,350,585-0); r=pymupdf.Rect(125,350,355,580-0)
    x=d[0].get_pixmap(matrix=pymupdf.Matrix(4,4),clip=pymupdf.Rect(131,366,341,496)); im=Image.frombytes('RGB',(x.width,x.height),x.samples)
    bg=im.getpixel((4,4)); q=max(im.size); 
    for z in (192,512,1024):
        c=Image.new('RGB',(z,z),bg); w=int(z*.8); t=im.resize((w,int(im.height*w/im.width)),Image.LANCZOS); c.paste(t,((z-w)//2,(z-t.height)//2)); c.save(f'{R}/public/icons/icon-{z}.png')
    print('SVG total Mo',round(sum(n)/1e6,1))
