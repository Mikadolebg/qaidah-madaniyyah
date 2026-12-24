import json,sys,os,re,unicodedata; S=sys.argv[1]; sys.path.insert(0,S+'/scripts'); sys.stdout.reconfigure(encoding='utf-8')
import align as AL,boxes as BX,textpages as TP; from lex import *
FINE=json.load(open(S+'/seg_fine.json')) # bornes completes, utilisees seulement a la sortie
from align import G,TXT,items,dp,chars,inbox,MK
W_,H_=481.89,680.315
pc=lambda b:[round(100*b[0]/W_,2),round(100*b[1]/H_,2),round(100*b[2]/W_,2),round(100*b[3]/H_,2)]
CH=[(1,13,'الحروف الهجائية','The Alphabet','Les lettres de l’alphabet'),(2,21,'الحروف مع الحركات والسكون','Letters with Ḥarakāt and Sukūn','Les lettres avec les voyelles et la Soukoûn'),(3,35,'الحروف مع التنوين','Letters with Tanwīn','Les lettres avec le Tanwîn'),(4,43,'الحروف مع الشدة والحركات','Letters with Shaddah and Ḥarakāt','Les lettres avec la Chaddah et les voyelles'),(5,51,'الحروف مع الشدة والتنوين','Letters with Shaddah and Tanwīn','Les lettres avec la Chaddah et le Tanwîn'),(6,61,'همزة القطع وهمزة الوصل','Hamzat Al-Qaṭ‘ and Hamzat Al-Waṣl','La Hamzatou-l-Qat‘ et la Hamzatou-l-Wasl'),(7,65,'المد الطبيعي','Al-Madd Aṭ-Ṭabī‘ī','La prolongation naturelle'),(8,69,'الألف بعد واو الجماعة','Alif after Wāw Al-Jamā‘ah','Le Alif après le Wâw Al-Jamâ‘ah'),(9,73,'التاء المربوطة','At-Tā’ Al-Marbūṭah','Le Tâ Marboûtah'),(10,77,'اللام القمرية واللام الشمسية','Al-Lām Al-Qamariyyah and Al-Lām Ash-Shamsiyyah','Le Lâm lunaire et le Lâm Solaire'),(11,81,'قراءة الكلمات','Reading Words','La lecture'),(12,89,'مصطلحات رسم المصحف','Terms of the Qur’ānic Script','Les écritures spécifiques au Moushaf'),(13,97,'الأرقام','Numbers','Les nombres')]
EMPTY={12,60,68,72,76,88,96}
# mots differents du livre arabe (donc de l'enregistrement) dans les editions traduites
DIFF={(92,'الشِّتَاءِ'):['en','fr'],(91,'وَالشَّجَرُ'):['fr'],(91,'وَالصَّيْفِ'):['fr'],(91,'وَالنَّاسِ'):['fr']}
CELLPLAN={1:[[0,0]],2:[[0,0],[0,1]],3:[[0,0],[1,1],[0,1]],4:[[0,0],[0,1],[2,2],[0,2]],5:[[0,0],[1,1],[0,1],[2,2],[0,2]]}
def letters(ch,it,k):
    b=it['box']; q=sorted((c for c in inbox(ch,b) if c[0] not in MK and c[0]!='ـ'),key=lambda c:-c[2])
    if it['k']=='word': pl=plan(it['tx']); n=parts(it['tx'])[1]
    else: pl=CELLPLAN.get(k); n=None if pl is None else 1+max(r[1] for r in pl)
    if not pl or len(pl)!=k or k<2 or len(q)!=n: return None
    o=[]
    for a,z in pl: x0=min(c[1] for c in q[a:z+1]); x1=max(c[2] for c in q[a:z+1]); o.append([round(100*(x0-b[0])/b[2],1),round(100*(x1-x0)/b[2],1)])
    return o
def asr(r,p):
    f=f'{S}/asr/{r}_{p:03d}.json'; return json.load(open(f,encoding='utf-8')) if os.path.exists(f) else None
def quizkey(p,it,row,rowlen,col):
    if p in(20,): return None
    if 16<=p<=19: return f'l{row}'
    if p in(24,25,27,28,30,31,33,34): return it['tx'] if col==rowlen-1 else None
    return unicodedata.normalize('NFC',it['tx']).replace('ءَا','آ') # page 92 : deux graphies du meme son
def exercise(p):
    It=items(p); ch=chars(p); K={}
    for r in('abdullah',):
        if f'{p:03d}' not in G[r]: continue
        sg=G[r][f'{p:03d}']['seg']; a=asr(r,p)
        J=It
        ks,lead,tail,_=AL.run2(p,It,sg,a) if a else dp(J,sg,a); K[r]=(ks,lead,sg,a)
    T={l:BX.titles(l,p) for l in('en','fr')}; hf=BX.heads('fr',p); he=BX.heads('en',p); U=[]; nt=nl=nh=0; row=-1; ly=None; col=0; words=[]; rs=[]
    cells=[i for i in It if i['k'] in('cell','word')]; ry=lambda i:round(i['box'][1])
    for n,it in enumerate(It):
        k,b=it['k'],it['box']; u=dict(k=k,tx=it['tx'],g=it['g'],b={},a=[])
        for r,(ks,lead,sg,a) in K.items():
            s=lead+sum(ks[:n]); 
            if ks[n]: u['a']=FINE[r][f'{p:03d}']['seg'][s:s+ks[n]]
        if k=='head':
            u['b']['ar']=[pc(b)]; u['tx']=''
            if he: u['b']['en']=[pc(he)]
            if hf[0]: u['b']['fr']=[pc(hf[0] if nh==0 else hf[1])]
            nh+=1
        elif k in('title','label'):
            u['b']['ar']=[pc(b)]; i=nt if k=='title' else nl
            for l in('en','fr'):
                X=T[l][0 if k=='title' else 1]
                if p==75 and k=='label': u['b'][l]=[pc(b if l=='en' else [b[0],b[1],b[2],b[3]])]
                elif p==92 and b[3]>30: u['b'][l]=[pc(b)]
                elif i<len(X): u['b'][l]=[pc(X[i])]
            if k=='title': nt+=1
            elif not(p==75 or (p==92 and b[3]>30)): nl+=1
            u['tx']=''
        elif k=='join':
            R=[(r,' '.join(a[lead+sum(ks[:n]):lead+sum(ks[:n])+ks[n]])) for r,(ks,lead,sg,a) in K.items() if ks[n] and a]; W0=words[:]
            if it['opts'] and R: spans=list(range(len(W0)-len(it['opts']),len(W0))); 
            if it['opts']:
                m=len(it['opts']); st=[max(0,len(W0)-1-m)+j for j in range(m)]; best=st[-1]
                if R: best=st[max(range(m),key=lambda j:AL.sim(R[0][1],it['opts'][j]))]
                u['of']=W0[best:]
            else: u['of']=W0[:]
            u['tx']=''
        else:
            if ly is None or it.get('sent')!=ly[1] or (not it.get('sent') and abs(ry(it)-ly[0])>8): row+=1; col=0; words=[]
            ly=(ry(it),it.get('sent')); mates=[c for c in cells if abs(ry(c)-ry(it))<=8]
            u['b']={'ar':[pc(b)],'en':[pc(BX.enbox(p,b))]}; f=BX.frbox(p,b); no=DIFF.get((p,it['tx']),[])
            if f and f[3]>10: u['b']['fr']=[pc(f)]
            for l in no: u['b'].pop(l,None)
            ks=K['abdullah'][0][n]; st=letters(ch,it,ks)
            if st: u['st']=st
            q=quizkey(p,it,row,len(mates),col)
            if q: u['q']=q
            words.append(len(U)); col+=1
            if not it['tx'].strip() or p in(15,16,17,18,19,20,23,26,29,32,37,39,41,45,47,49,53,55,57): u['tx']=unicodedata.normalize('NFKC',it['tx']).replace('ـ','')
        U.append(u)
    if p in SENT: # recalage ligne par ligne dans l'edition francaise
        F={}
        for n,it in enumerate(It):
            if it['k']=='word': f=BX.frbox(p,it['box']); F.setdefault(f[1],[]).append((n,f))
        for q in F.values():
            for (n,_),b in zip(q,BX.snap(p,[f for _,f in q])): U[n]['b']['fr']=[pc(b)]
    return U,list(K)
LET='ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي'.split()
ab=lambda s:s
def table11(sg,a):
    """page 11 : 4 segments d'introduction, puis 5 par lettre (la lettre ; son nom ; son son), puis les notes"""
    names=[i for i,x in enumerate(a) if 'اسمه' in x]; assert names==[5+5*i for i in range(28)],names
    ya=[r[0][1] for r in BX.C['ar1']['11'][3:]]; ye=[r[0][1] for r in BX.C['en']['11'][3:]]
    XA=[((366,58),(307,58),(247,58)),((176,58),(116,58),(58,57))]; XE=[((55,44),(99,68),(167,69)),((245,43),(288,68),(356,68))]; XF=[((173,65),(80,93),(20,60)),((398,65),(305,93),(246,59))]
    U=[]
    for i,l in enumerate(LET):
        h,r=divmod(i,14); s=4+5*i
        for c,(p0,p1) in enumerate(((s,s+1),(s+1,s+3),(s+3,s+5))):
            u=dict(k='cell',tx=l,g=0,b=dict(ar=[pc([XA[h][c][0],ya[r],XA[h][c][1],26])],en=[pc([XE[h][c][0],ye[r],XE[h][c][1],25])],fr=[pc([XF[h][c][0],174+20.55*r,XF[h][c][1],20.5])]),a=ab(sg[p0:p1]))
            if c==0: u['q']=l
            U.append(u)
    return U
STAIRS=[(1052,1104,445,468,470),(804,896,413,441,428),(1049,1105,374,399,393),(806,894,347,375,361),(1036,1120,306,341,331),(810,890,289,316,301),(1056,1100,259,285,273),(814,898,235,261,248),(1055,1102,212,238,224),(806,894,189,216,202),(1047,1109,172,196,183),(809,892,153,179,163),(1047,1108,135,159,144)]
FRY=[588,534,491,452,414,377,343,310,280,252,230,204,181]
def stairs(sg):
    """page 10 : titre, puis (chapitre, nom) pour chacun des 13 etages, de bas en haut"""
    q=lambda x0,x1,y0,y1:pc([(x0-772)/.8,y0/.8,(x1-x0)/.8,(y1-y0)/.8])
    U=[dict(k='text',tx='',g=0,b=dict(ar=[q(910,1016,45,70)]),a=ab(sg[:1]))]
    for i,(x0,x1,y0,y1,y) in enumerate(STAIRS):
        w=24+45*(1-i/12)**1.15; U.append(dict(k='text',tx=str(i+1),g=0,b=dict(ar=[q(x0-3,x1+3,y0-2,y1+2),q(967-w,967+w,y-9,y+9)],**{l:[pc([240-84+53*i/12,FRY[i]-11,168-106*i/12,22])] for l in('fr','en')}),a=ab(sg[1+2*i:3+2*i])))
    return U
text=AL.text
def textpage(p):
    a=asr('abdullah',p); sg=FINE['abdullah'][f'{p:03d}']['seg']; U=[]
    if p==10: assert len(sg)==27; return stairs(sg),['abdullah'],27,27
    al=TP.align(p,sg,a) if a else [[[s],[],'',0] for s in sg]
    if p>=13 and p!=100 and a: # « الباب ... » et le nom du chapitre : cadres de l'en-tete
        from titles import BAB,NAMES,chapter
        hd=AL.heads(chars(p)); H=['الباب '+BAB[chapter(p)],NAMES[chapter(p)]]
        if len(hd)>=2:
            for i in range(2):
                for w in range(2):
                    if AL.sim(a[i],H[w])>.6 and (i==0 or not al[i][1] or p not in OPENERS): al[i][1]=[hd[w][1]]; break
    for i,b in HAND.get(p,{}).items(): al[i][1]=[b]
    if p==100: # « صفحة » s'allume sur le numero qui suit
        for i in(8,21,49,57): al[i][1]=al[i+1][1]
    mid=[]
    if p==11 and a: mid=table11(sg,a)
    if p==98 and a and len(sg)>=25 and N98 is not None:
        for i in range(24):
            r,c=divmod(i,3); mid.append(dict(k='cell',tx=str(i),g=0,q=str(i),b=dict(ar=[pc([[305,180,54][c],139+43.1*r,118,33])],en=[pc([[305,180,54][c],147+54.9*r,118,34])],**(dict(fr=[pc([[309,182,53][c],174+41.7*r,118,34])]) if i<21 else {})),a=ab([sg[N98+i]])))
    used=(4,144) if p==11 and mid else (N98,N98+24) if p==98 and mid else (0,0)
    T=[(i,dict(k='text',tx='',g=0,b={'ar':[pc(b) for b in x[1]]} if x[1] else {},a=ab(x[0]))) for i,x in enumerate(al)]
    U=[u for i,u in T if i<used[0]]+mid+[u for i,u in T if i>=used[1]] if mid else [u for _,u in T]
    return U,['abdullah'],sum(1 for x in al if x[1]),len(al)
OPENERS={13,21,35,43,51,61,65,69,73,77,81,89,97}
NUM8={**{2*i+1:[404 if i<9 else 396,129.7+27*i,22 if i<9 else 30,24.8] for i in range(10)},18:[74.3,345.7,324.4,24.8],22:[396,399.7,30,24.8]} # page 8 : les chiffres sont decales dans le texte du PDF
HAND={3:{0:[105,122,274,92],1:[128,224,232,42],2:[122,292,242,62],3:[225,484,36,22],4:[172,504,158,40],5:[176,542,128,20]},5:{0:[160,64,165,28],7:[226,262,112,22],22:[211,516,19,26],23:[94,512,116,34],24:[100,546,112,16]},8:NUM8,14:{73:[106,601.2,9,20.9]},22:{8:[278,130.9,113,20.9],9:[212,111.4,29,20.9],10:[112,111.4,98,20.9]},36:{17:[225,246.9,10,21.7],18:[212.5,246.9,8,21.7],19:[200,246.9,8,21.7],24:[138,295.7,55,21.7],25:[414.9,318.7,11,21.7]},100:{72:[276,580,129,16],**{i:[305,594,71,12] for i in range(73,79)},79:[144,580,50,16],80:[91,580,52,16]}} # textes calligraphies, absents du texte du PDF
N98=4 # page 98 : quatre phrases, puis les 24 nombres
def one(p):
    c=max([n for n,pg,*_ in CH if pg<=p] or [0])
    if f'{p:03d}' not in G['abdullah']: return dict(n=p,ch=c,sound=False,u=[]),None
    if p in TXT: U,R,ok,n=textpage(p); return dict(n=p,ch=c,sound=True,u=U),(p,ok,n)
    U,R=exercise(p); return dict(n=p,ch=c,sound=True,u=U),None
