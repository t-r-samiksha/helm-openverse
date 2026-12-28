"""Turns the AMI Meeting Corpus (real people, CC BY 4.0) into transcripts with its human-written action lists.

Download https://groups.inf.ed.ac.uk/ami/AMICorpusAnnotations/ami_public_manual_1.6.2.zip,
unzip it into data/ami, then run this from the verifier folder.
"""
import re,glob,os,json,html
R={'PM':'Project Manager','ME':'Marketing Expert','UI':'Interface Designer','ID':'Industrial Designer'}
mx=open('data/ami/corpusResources/meetings.xml',encoding='latin-1').read()
out=[]
for f in glob.glob('data/ami/abstractive/*.xml'):
    n=os.path.basename(f).split('.')[0]; t=open(f,encoding='latin-1').read()
    a=re.search(r'<actions.*?</actions>',t,re.S)
    acts=[html.unescape(x.strip()) for x in re.findall(r'<sentence[^>]*>(.*?)</sentence>',a[0],re.S)] if a else []
    acts=[x for x in acts if 'NA' not in x[:4]]
    b=re.search(r'<meeting [^>]*observation="%s".*?</meeting>'%n,mx,re.S)
    who={}
    for s in re.findall(r'<speaker [^>]*>',b[0]) if b else []:
        g=re.search(r'nxt_agent="(\w)"',s); r=re.search(r'role="(\w+)"',s)
        if g: who[g[1]]=R.get(r[1] if r else '', 'Speaker '+g[1])
    w=[]
    for wf in glob.glob(f'data/ami/words/{n}.*.words.xml'):
        s=wf.split('.')[-3]
        for at,tx in re.findall(r'<w ([^>]*)>([^<]*)</w>',open(wf,encoding='latin-1').read()):
            m=re.search(r'starttime="([\d.]+)"',at)
            if m: w.append((float(m[1]),s,html.unescape(tx),'punc=' in at))
    w.sort(key=lambda x:x[0])
    # one line per speaker until they pause 1.5s, so talk-over does not shred lines
    cur={};L=[]
    for st,s,tx,p in w:
        c=cur.get(s)
        if not c or (st-c[2]>1.5 and not p): c=cur[s]=[st,'',st,s]; L.append(c)
        c[1]+=('' if p or not c[1] else ' ')+tx; c[2]=st
    L.sort(key=lambda c:c[0])
    tr='\n'.join(f"[{int(c[0]//60):02d}:{int(c[0]%60):02d}] {who.get(c[3],'Speaker '+c[3])}: {c[1]}" for c in L if len(c[1].split())>2)
    out.append(dict(id=n,transcript=tr,actions=acts,words=len(tr.split()),minutes=round(w[-1][0]/60) if w else 0))
json.dump(out,open('data/ami-meetings.json','w',encoding='utf-8'))
