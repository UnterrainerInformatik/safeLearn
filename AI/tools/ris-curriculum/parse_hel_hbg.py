import json,re,sys; sys.path.insert(0,"/tmp/claude-1000/s/393573319692/scratchpad/work")
from parse import parse, section
R='/tmp/claude-1000/s/393573319692/scratchpad/ris/'
cfg={'hel':('a105.md',[('AM+',r'^7\. ANGEWANDTE MATHEMATIK',r'^B\. Fachtheorie'),('HWE',r'1\. HARDWAREENTWICKLUNG',r'^2\. MESSTECHNIK'),('MTRS',r'^2\. MESSTECHNIK',r'^3\. DIGITALE'),('DIC',r'^3\. DIGITALE',r'^4\. KOMMUNIKATIONS'),('KSN',r'^4\. KOMMUNIKATIONS',r'^5\. FACHSPEZIFISCHE'),('FSST',r'^5\. FACHSPEZIFISCHE',r'^6\. LABORATORIUM'),('LAB',r'^6\. LABORATORIUM',r'^7\. PROTOTYPENBAU'),('PB',r'^7\. PROTOTYPENBAU',r'^C\. Verbindliche')],122),
     'hbg':('a103.md',[('AM+',r'^6\. ANGEWANDTE MATHEMATIK',r'^B\. Fachtheorie'),('BMG',r'1\. BIOLOGIE, MEDIZIN',r'^2\. WIRTSCHAFT'),('BSV',r'^3\. BIOMEDIZINISCHE',r'^4\. MEDIZINISCHE GER'),('MGT',r'^4\. MEDIZINISCHE GER',r'^5\. GESUNDHEITSMECH'),('GMT',r'^5\. GESUNDHEITSMECH',r'^6\. MEDIZIN- UND'),('MGIN',r'^6\. MEDIZIN- UND',r'^7\. LABORATORIUM'),('LAB',r'^7\. LABORATORIUM',r'^8\. PROTOTYPENBAU'),('PB',r'^8\. PROTOTYPENBAU',r'^C\. Verbindliche')],162)}
for prog,(f,subs,af) in cfg.items():
    a=open(R+f).read().split('\n'); res={}
    for k,sp,ep in subs:
        s,e=section(a,sp,ep,af); res[k]=parse(a[s:e]); res[k+'_range']=(s,e)
    json.dump(res,open(f'parsed_{prog}.json','w'),ensure_ascii=False,indent=1)
    for k,v in res.items():
        if k.endswith('_range'): continue
        per={}
        for m in v: per[m['grade']]=per.get(m['grade'],0)+len(m['bullets'])
        semnone=[(m['grade']) for m in v if m['sem'] is None and m['grade'] not in (1,None)]
        print(prog,k,res[k+'_range'],'mods',len(v),per,'maxlen',max([len(x['lead'])+len(x['text'])+len(x['area'] or '') for m in v for x in m['bullets']] or [0]),'semNone',semnone)
