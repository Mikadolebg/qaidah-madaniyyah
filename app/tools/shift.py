import json,sys,numpy as np,cv2; S,B=sys.argv[1:3]; sys.argv=[sys.argv[0],S,B]; sys.path.insert(0,S+'/scripts'); import cells17 as K
o={}
for f in('ru','bn'):
    for c,p,out in json.load(open(f'{S}/cells17_{f}.json')):
        X=[(e[3],e[4]) for e in out if e[2]>=0]
        if X and p not in(11,98): m=np.median(np.array(X),axis=0)/K.Z; o[f'{c}/{p}']=[round(float(v),2) for v in m]
for c,p in(('zh',16),('ha',30),('ff',40)): # decalages plus grands que la fenetre de recherche
    F,G=K.fr(p)[0],K.page(c,p)[0]; y0,y1,x0,x1=[int(v*K.Z) for v in(130,600,70,415)]; m=60; z=G[y0-m:y1+m,x0-m:x1+m].astype(np.float32); _,_,_,(lx,ly)=cv2.minMaxLoc(cv2.matchTemplate(z,F[y0:y1,x0:x1].astype(np.float32),cv2.TM_CCOEFF_NORMED)); o[f'{c}/{p}']=[round((lx-m)/K.Z,2),round((ly-m)/K.Z,2)]
json.dump(o,open(S+'/shift.json','w')); print({k:v for k,v in o.items() if max(map(abs,v))>.8})
