import sys,os
from PIL import Image,ImageDraw
R=sys.argv[1]; res=R+'/android/app/src/main/res'; ic=Image.open(R+'/public/icons/icon-1024.png').convert('RGB'); bg=ic.getpixel((3,3))
for d,z in (('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)):
    p=f'{res}/mipmap-{d}'; ic.resize((z,z),Image.LANCZOS).save(p+'/ic_launcher.png')
    m=Image.new('L',(z*4,z*4),0); ImageDraw.Draw(m).ellipse([0,0,z*4-1,z*4-1],fill=255); r=ic.resize((z,z),Image.LANCZOS).convert('RGBA'); r.putalpha(m.resize((z,z),Image.LANCZOS)); r.save(p+'/ic_launcher_round.png')
    f=int(z*108/48); c=Image.new('RGB',(f,f),bg); q=int(f*.70); c.paste(ic.resize((q,q),Image.LANCZOS),((f-q)//2,)*2); c.save(p+'/ic_launcher_foreground.png')
open(res+'/values/ic_launcher_background.xml','w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#%02x%02x%02x</color>\n</resources>\n'%bg)
for root,_,fs in os.walk(res):
    for n in fs:
        if n=='splash.png':
            f=os.path.join(root,n); w,h=Image.open(f).size; c=Image.new('RGB',(w,h),bg); q=int(min(w,h)*.5); c.paste(ic.resize((q,q),Image.LANCZOS),((w-q)//2,(h-q)//2)); c.save(f)
