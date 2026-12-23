import pymupdf,sys,re
from PIL import Image,ImageFilter,ImageDraw
sys.stdout.reconfigure(encoding='utf-8'); S,R=sys.argv[1:3]
d=pymupdf.open(S+'/dl/ar1/book.pdf'); clip=pymupdf.Rect(131,366,341,496); x=d[0].get_pixmap(matrix=pymupdf.Matrix(5,5),clip=clip)
im=Image.frombytes('RGB',(x.width,x.height),x.samples); bg=(213,222,204)
Z=1024; w=int(Z*.84); t=im.resize((w,int(im.height*w/im.width)),Image.LANCZOS)
m=Image.new('L',t.size,0); e=26; ImageDraw.Draw(m).rounded_rectangle([e,e,t.width-e,t.height-e],60,fill=255); m=m.filter(ImageFilter.GaussianBlur(13))
c=Image.new('RGB',(Z,Z),im.getpixel((3,3))); c.paste(t,((Z-w)//2,(Z-t.height)//2),m)
for z in (192,512,1024): c.resize((z,z),Image.LANCZOS).save(f'{R}/public/icons/icon-{z}.png')
for l,o in (('en',2),('fr',1)):
    P=open(f'{S}/dl/{l}/t.txt',encoding='utf-8').read().split('\f')
    for p in (13,21,35,43,51,61,65,69,73,77,81,89,97,15): print(l,p,re.sub(r'\s+',' ',P[p+o-1])[:120])
