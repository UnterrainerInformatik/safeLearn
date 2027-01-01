import json,sys,re
res=json.load(open(__import__('os').environ.get('PARSED','parsed.json'))); names=json.load(open(sys.argv[2] if len(sys.argv)>2 else 'names.json'))
ROMS=['','I','II','III','IV','V']
def src(full,m,base):
    g=m['grade']; s=m['sem']
    if g==1 or s is None: t=f"{ROMS[g]}. Jahrgang" + (" (1. und 2. Semester)" if g==1 else "")
    elif g==5: t=f"V. Jahrgang - Kompetenzmodul 9, {s}. Semester"
    else: t=f"{ROMS[g]}. Jahrgang, {s}. Semester - Kompetenzmodul {s}"
    return f"{base}, {full}, {t}"

def sent(b):
    t=b['text'].strip()
    t=re.sub(r'[;,]$','.',t)
    if not t.endswith('.'): t+='.'
    lead=b['lead'].strip()
    if b.get('area') and lead.endswith(' im'): lead+=' '+b['area']
    if b.get('note'): lead+=' '+b['note']
    return (lead+' '+t).strip()
def build(k, keep=None):
    spec=names[k]; out=[]; seen=set()
    base=spec.get('base','Anlage 1.10, BGBl. II Nr. 262/2015 idF BGBl. II Nr. 383/2021')
    for i,m in enumerate(res[spec.get('key',k)]):
        ms=spec['mods'].get(str(i))
        if ms is None:
            if keep and m['grade'] in keep: out+=keep[m['grade']]; keep[m['grade']]=[]
            continue
        n=ms['n']; assert len(n)==len(m['bullets']),(k,i,len(n),len(m['bullets']))
        mp=ms.get('map')
        if mp is None:
            areas=[b['area'] for b in m['bullets']]
            if any(areas):
                mp=[]
                for j,b in enumerate(m['bullets']):
                    same=[x for x,bb in enumerate(m['bullets']) if bb['area']==b['area']]
                    ls=[x for x,l in enumerate(m['lehrstoff']) if l['area']==b['area']]
                    if len(same)==len(ls): mp.append([ls[same.index(j)]])
                    else: mp.append(ls)
            else:
                assert len(m['lehrstoff'])==len(n),(k,i,'map needed')
                mp=[[j] for j in range(len(n))]
        used=set(x for a in mp for x in a)
        miss=set(range(len(m['lehrstoff'])))-used
        if miss: print('WARN unused lehrstoff',k,i,miss,file=sys.stderr)
        for j,b in enumerate(m['bullets']):
            assert n[j] not in seen and len(n[j])<=80,(k,n[j]); seen.add(n[j])
            d=sent(b); sm='\n'.join(m['lehrstoff'][x]['text'] for x in mp[j])
            if b.get('area'): pass
            assert len(d)<=1000 and len(sm)<=1000,(k,i,j,len(d),len(sm))
            sem='year' if (m['sem'] is None) else ('first' if m['sem']%2 else 'second')
            out.append({'name':n[j],'description':d,'subjectMatter':sm,'source':src(spec['full'],m,base)+(', '+b['area'] if b.get('area') else ''),'grade':m['grade'],'semester':sem})
    for gr,lst in spec.get('existing',{}).items():
        for e in lst: out.append({'id':e['id'],'name':e['name'],'_g':int(gr)})
    out.sort(key=lambda e:e.get('grade',e.get('_g')))
    for e in out: e.pop('_g',None)
    return out
if __name__=='__main__':
    k=sys.argv[1]; out=build(k)
    per={}
    for e in out: per[e.get('grade','kept')]=per.get(e.get('grade','kept'),0)+1
    print(per,len(out),file=sys.stderr)
    print(json.dumps(out,ensure_ascii=False))
