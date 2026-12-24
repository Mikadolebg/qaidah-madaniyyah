"""Ecrit seg_fine.json : memes segments que seg.json (l'alignement ne bouge pas), mais complets.
   Rattache a chaque segment les bruits de voix tres courts laisses de cote par le decoupage (attaque ou fin de lettre)."""
import json,sys,subprocess,numpy as np
from concurrent.futures import ThreadPoolExecutor
SR=16000; H=80; DT=H/SR; LEAD,TAIL=.06,.12; NEAR=.6; CLICK=.02; ABOVE_PEAK=45
def envelope(path):
    b=subprocess.run(['ffmpeg','-v','error','-i',path,'-ac','1','-ar',str(SR),'-f','s16le','-'],capture_output=True,check=True).stdout
    y=np.frombuffer(b,np.int16).astype(np.float32)/32768; m=len(y)//H; return 20*np.log10(np.sqrt((y[:m*H].reshape(m,H)**2).mean(1))+1e-7)
def refine(seg,e):
    """rend (segments elargis, liste des ajouts)"""
    out=[list(s) for s in seg]; log=[]; floor=np.percentile(e,8)
    pk=[e[int(a/DT):max(int(b/DT),int(a/DT)+1)].max() for a,b in seg]
    for i in range(len(seg)-1):
        lo,hi=seg[i][1],seg[i+1][0]; k0=int(lo/DT); w=e[k0:int(hi/DT)]
        on=np.nonzero(w>max(floor+12,min(pk[i],pk[i+1])-ABOVE_PEAK))[0]
        if not len(on): continue
        runs=np.split(on,np.nonzero(np.diff(on)>4)[0]+1)
        for r in runs:
            a,b=lo+r[0]*DT,lo+(r[-1]+1)*DT; da,db=a-lo,hi-b
            if b-a<CLICK and min(da,db)>.03: continue # clic isole, pas de la voix
            if da<=db and da<NEAR: 
                if b>out[i][1]: out[i][1]=round(b,3); 
                if b>lo+TAIL: log.append(('fin',i,round(da,2),round(b-a,3)))
            elif db<NEAR:
                if a<out[i+1][0]: out[i+1][0]=round(a,3)
                if a<hi-LEAD: log.append(('debut',i+1,round(db,2),round(b-a,3)))
    return out,log
if __name__=='__main__':
    A,S=sys.argv[1:3]; G=json.load(open(S+'/seg.json')); T=G['abdullah']
    with ThreadPoolExecutor(6) as ex: E=dict(ex.map(lambda p:(p,envelope(f'{A}/{p}.mp3')),T))
    new={}; L=[]
    for p,x in T.items(): s,l=refine(x['seg'],E[p]); assert len(s)==len(x['seg']) and all(a[1]<=b[0] for a,b in zip(s,s[1:])),p; new[p]=dict(dur=x['dur'],seg=s); L+=[(p,)+q for q in l]
    json.dump({'abdullah':new},open(S+'/seg_fine.json','w'))
    print('debuts ou fins completes',len(L),[(q[0],q[1],float(q[4])) for q in sorted(L,key=lambda q:-q[4])[:12]])
    d=[(b2-b1)+(a1-a2) for p in T for (a1,b1),(a2,b2) in zip(T[p]['seg'],new[p]['seg'])]; print('segments modifies',sum(x>.004 for x in d),'/',len(d),'allongement max',round(max(d),2))
