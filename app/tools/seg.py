import numpy as np,subprocess,json,sys,os
from concurrent.futures import ThreadPoolExecutor
S,A=sys.argv[1:3]; SR=16000; H=160
def an(x):
    r,n=x
    b=subprocess.run(['ffmpeg','-v','error','-i',f'{A}/{r}/{n}.mp3','-ac','1','-ar',str(SR),'-f','s16le','-'],capture_output=True).stdout
    y=np.frombuffer(b,np.int16).astype(np.float32)/32768; m=len(y)//H
    e=20*np.log10(np.sqrt((y[:m*H].reshape(m,H)**2).mean(1))+1e-6)
    e=np.convolve(e,np.ones(3)/3,'same'); fl,pk=np.percentile(e,5),np.percentile(e,95); th=max(fl+8,pk-38); on=e>th
    seg=[];i=0
    while i<m:
        if on[i]:
            j=i
            while j<m and on[j]: j+=1
            seg.append([i,j]); i=j
        else: i+=1
    out=[]
    for s in seg:
        if out and s[0]-out[-1][1]<30: out[-1][1]=s[1]
        else: out.append(s[:])
    out=[s for s in out if s[1]-s[0]>=9]
    return r,n,round(m/100,2),round(float(fl)),round(float(pk)),[[round(a/100,2),round(b/100,2)] for a,b in out]
L=[(r,f[:3]) for r in ('abdullah',) for f in sorted(os.listdir(f'{A}/{r}'))]
with ThreadPoolExecutor(4) as ex: R=list(ex.map(an,L))
json.dump({r:{x[1]:{'dur':x[2],'seg':x[5]} for x in R if x[0]==r} for r in ('abdullah',)},open(S+'/seg.json','w'))
print('segments',sum(len(x[5]) for x in R),'over',len(R),'pages')
