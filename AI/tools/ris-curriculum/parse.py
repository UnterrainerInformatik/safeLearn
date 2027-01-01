import re, json, sys
ROM = {'I':1,'II':2,'III':3,'IV':4,'V':5}
def parse(lines):
    """Yield dicts: grade, sem (1..10 or None), area, bullets[], lehrstoff[] per module."""
    out=[]; grade=None; sem=None; mode=None; cur=None; area=None; lead=''; note=''
    def flush():
        nonlocal cur
        if cur and (cur['bullets'] or cur['lehrstoff']): out.append(cur)
        cur=None
    def start():
        nonlocal cur
        flush(); cur={'grade':grade,'sem':sem,'bullets':[],'lehrstoff':[]}
    pend=False
    for raw in lines:
        l=raw.strip()
        if not l: continue
        m=re.match(r'^(I|II|III|IV|V)\. Jahrgang',l)
        if m and len(l)<60:
            grade=ROM[m.group(1)]; sem=None; mode=None; flush()
            m2=re.search(r'(\d+)\. Semester',l)
            continue
        m=re.match(r'^(\d+)\. Semester',l)
        if m and len(l)<50:
            sem=int(m.group(1)); mode=None; flush(); continue
        if l.startswith('Bildungs- und Lehraufgabe'):
            start(); mode='b'; area=None; lead=''; note=''; continue
        if l.startswith('Lehrstoff'):
            mode='l'; area=None
            if cur is None: start()
            continue
        if l.startswith('Schularbeiten') and len(l)<40: mode=None; flush(); continue
        if mode is None or cur is None: continue
        if l in ('–','-','—'): pend=True; continue
        if mode=='b':
            if pend: cur['bullets'].append({'area':area,'note':note,'lead':lead,'text':l}); pend=False
            elif l.startswith('Bereich') or l.startswith('Kompetenzbereich'): area=l.rstrip(':'); note=''
            elif l.startswith('(') and area: note=l
            else: lead=l
        else:
            pend=False
            if (l.startswith('Bereich') or l.startswith('Kompetenzbereich')) and len(l)<90: area=l.rstrip(':'); continue
            cur['lehrstoff'].append({'area':area,'text':l})
    flush(); return out
def section(lines, start_pat, stop_pat, after=0):
    s=next(i for i,l in enumerate(lines) if i>=after and re.search(start_pat,l))
    e=next(i for i,l in enumerate(lines) if i>s and re.search(stop_pat,l))
    return s,e
if __name__=='__main__':
    R='/tmp/claude-1000/s/393573319692/scratchpad/ris/'
    a=open(R+'a110.md').read().split('\n')
    subs=[('AM+',r'^6\. ANGEWANDTE MATHEMATIK',r'^B\. Fachtheorie'),('CABS',r'COMPUTERARCHITEKTUR UND BETRIEBSSYSTEME$',r'^2\. PROGRAMMIEREN'),('POSE',r'^2\. PROGRAMMIEREN',r'^3\. DATENBANKEN'),('DBI',r'^3\. DATENBANKEN',r'^4\. NETZWERK'),('NSCS',r'^4\. NETZWERK',r'^5\. WEBPROG'),('WMC',r'^5\. WEBPROG',r'^6\. DATA SCIENCE'),('DSAI',r'^6\. DATA SCIENCE',r'^7\. BETRIEBSW'),('BWM',r'^7\. BETRIEBSW',r'^6\. SYSTEMPLANUNG'),('SYP',r'^6\. SYSTEMPLANUNG',r'^C\. Verbindliche')]
    res={}
    for k,sp,ep in subs:
        s,e=section(a,sp,ep,120); res[k]=parse(a[s:e])
    b=open(R+'a1.md').read().split('\n')
    subs=[('D',r'^DEUTSCH$',r'^ENGLISCH$',300),('E',r'^ENGLISCH$',r'^GEOGRAFIE, GESCHICHTE',580),('GGP',r'^GEOGRAFIE, GESCHICHTE',r'^WIRTSCHAFT UND RECHT$',800),('AM',r'^I\. Jahrgang',r'^NATURWISSENSCHAFTEN$',1125),('NW',r'^NATURWISSENSCHAFTEN$',r'^ANGEWANDTE INFORMATIK$',1300),('SOPK',r'SOZIALE UND PERSONALE KOMPETENZ$',r'^ZWEITE LEBENDE|Freigegenst',1560)]
    for k,sp,ep,af in subs:
        s,e=section(b,sp,ep,af); res[k]=parse(b[s:e]); res[k+'_range']=(s,e)
    json.dump(res,open('parsed.json','w'),ensure_ascii=False,indent=1)
    for k,v in res.items():
        if k.endswith('_range'): print(k,v); continue
        per={}
        for m in v: per[m['grade']]=per.get(m['grade'],0)+len(m['bullets'])
        print(k, 'modules',len(v),'bullets/grade',per,'maxlen',max([len(x['lead'])+len(x['text']) for m in v for x in m['bullets']] or [0]), 'areas', sum(1 for m in v for x in m['bullets'] if x['area']))
