import urllib.request,re,json,sys
from concurrent.futures import ThreadPoolExecutor
b='https://a-alqasim.com/sounds-explain/alqaaidahalmadaniyahalqiraaah_%03d/'
def get(n):
    for k in range(2):
        try:
            with urllib.request.urlopen(urllib.request.Request(b%n,headers={'User-Agent':'Mozilla/5.0'}),timeout=20) as r:
                t=r.read().decode('utf-8','replace').replace('\\/','/'); f=r.geturl()
            return n,f,sorted(set(re.findall(r'https://files\.a-alqasim\.com/audio/[^"\'\s<>]+?\.mp3',t)))
        except Exception as e: err=str(e)
    return n,err,[]
with ThreadPoolExecutor(6) as ex: r=list(ex.map(get,range(1,101)))
U={}
for n,f,l in r:
    for u in l:
        m=re.search(r'_(\d{3})_(\w+)\.mp3',u); U.setdefault(m.group(2) if m else '?',{})[m.group(1) if m else u]=u
json.dump(U,open(sys.argv[1]+'/audio.json','w'),indent=1)
for k,v in U.items(): print(k,len(v),sorted(v))
print('without their own page:',[n for n,f,l in r if f'_{n:03d}/' not in f],'| without audio:',[n for n,f,l in r if not l])
