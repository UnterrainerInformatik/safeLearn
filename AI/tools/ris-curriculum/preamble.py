import json,re,sys
R='/tmp/claude-1000/s/393573319692/scratchpad/ris/'
def pre(f,pat):
    L=[l.strip() for l in open(R+f).read().split('\n')]
    s=next(i for i,l in enumerate(L) if re.search(pat,l) and 'aller Bereiche' in l)
    b=[];ls=[];mode='b';pend=False
    for l in L[s+1:]:
        if not l: continue
        if re.match(r'^(I|II|III|IV|V)\. Jahrgang',l): break
        if l.startswith('Lehrstoff aller Bereiche'): mode='l'; continue
        if l in ('–','-'): pend=True; continue
        if mode=='b':
            if pend: b.append(l); pend=False
            else: lead=l
        else: ls.append(l)
    return lead,b,ls
NA=["Mathematisches Modellieren quantitativer Aufgabenstellungen","Modellieren fachlicher Aufgabenstellungen durch Gleichungen und Funktionen"]
NW=["Werk- und Hilfsstoffe und Arbeitsmethoden nach den Regelwerken","Sicherheitsunterweisung und Einschulung"]
C={9:('a1.md','^ANGEWANDTE MATHEMATIK',NA),19:('a1.md','^ANGEWANDTE MATHEMATIK',NA),28:('a1.md','^ANGEWANDTE MATHEMATIK',NA),37:('a1.md','^ANGEWANDTE MATHEMATIK',NA),
   27:('a111.md','COMPUTERPRAKTIKUM',NW),34:('a105.md','LABORATORIUM',NW),43:('a103.md','LABORATORIUM',NW),35:('a105.md','PROTOTYPENBAU',NW),44:('a103.md','PROTOTYPENBAU',NW)}
for cid,(f,pat,names) in C.items():
    cur=json.load(open(f'cur_{cid}.json')); lead,b,ls=pre(f,pat); assert len(b)==2 and ls,(cid,b,ls)
    g=min(e['grade'] for e in cur)
    want='Anlage 1,' if f=='a1.md' else None
    ref=next(e for e in cur if e['grade']==g and (want is None or e['source'].startswith(want)))
    m=re.match(r'^(.*?), (I|II|III|IV|V)\. Jahrgang',ref['source']); base=m.group(1)
    new=[]
    for n,t in zip(names,b):
        assert n not in {e['name'] for e in cur} and len(n)<=80
        new.append({'name':n,'description':lead+' '+re.sub(r'[;,.]$','',t)+'.','subjectMatter':'\n'.join(ls),'source':base+', Bildungs- und Lehraufgabe aller Bereiche','grade':g,'semester':'year'})
    json.dump(new,open(f'new_{cid}.json','w'),ensure_ascii=False,indent=1)
    print(cid,'grade',g,'in grade',sum(e['grade']==g for e in cur),'|',new[0]['source']); 
    if cid in (9,27,35): print(json.dumps(new,ensure_ascii=False,indent=1))
