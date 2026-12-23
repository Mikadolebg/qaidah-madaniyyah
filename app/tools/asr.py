import os,sys,json,time,glob
os.add_dll_directory(r'C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA\v12.6\bin')
os.environ['PATH']=r'C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA\v12.6\bin;'+os.environ['PATH']
os.environ['HF_HUB_OFFLINE']='1'
from faster_whisper import WhisperModel,BatchedInferencePipeline
import subprocess,numpy as np
def decode_audio(f,sampling_rate=16000):
    b=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(sampling_rate),'-f','s16le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(b,np.int16).astype(np.float32)/32768
sys.stdout.reconfigure(encoding='utf-8')
S,A,budget=sys.argv[1],sys.argv[2],float(sys.argv[3]); jobs=[j.split('/') for j in sys.argv[4:]]
TXT=set('003 005 006 007 008 009 010 011 013 014 021 022 035 036 043 044 051 052 061 062 065 066 069 070 073 074 077 078 081 082 089 090 097 098 100'.split())
t0=time.time(); G=json.load(open(S+'/seg.json')); os.makedirs(S+'/asr',exist_ok=True)
m=glob.glob(os.path.expanduser('~/.cache/huggingface/hub/models--deepdml--faster-whisper-large-v3-turbo-ct2/snapshots/*'))[0]
P=BatchedInferencePipeline(WhisperModel(m,device='cuda',compute_type='int8_float16')); print('modele',round(time.time()-t0,1),'s')
done=0
for r,p in jobs:
    o=f'{S}/asr/{r}_{p}.json'
    if os.path.exists(o): done+=1; continue
    if time.time()-t0>budget: break
    t=time.time(); y=decode_audio(f'{A}/{r}/{p}.mp3',sampling_rate=16000); sg=G[r][p]['seg']
    clips=[{'start':max(0,a-.12),'end':min(len(y)/16000,b+.15)} for a,b in sg]
    it,_=P.transcribe(y,language='ar',batch_size=16,clip_timestamps=clips,without_timestamps=True,beam_size=1,condition_on_previous_text=False,temperature=0.0,max_new_tokens=(110 if p in TXT else 22))
    R=[[s.start,s.text.strip()] for s in it]
    out=[' '.join(x for st,x in R if abs(st-c['start'])<.02) for c in clips]
    json.dump(out,open(o,'w',encoding='utf-8'),ensure_ascii=False); done+=1
    print(r,p,len(sg),'seg',round(time.time()-t,1),'s',' / '.join(out[:14]) if len(jobs)<4 else '',flush=True)
print('fait',done,'/',len(jobs))
