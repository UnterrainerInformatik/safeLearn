import json,re
import sys; sys.path.insert(0,"/tmp/claude-1000/s/393573319692/scratchpad/work")
from parse import parse, section
R='/tmp/claude-1000/s/393573319692/scratchpad/ris/'
a=open(R+'a111.md').read().split('\n'); b=open(R+'a1.md').read().split('\n')
subs=[('AM+',r'^7\. ANGEWANDTE MATHEMATIK',r'^B\. Fachtheorie',236),('SEW',r'1\. SOFTWAREENTWICKLUNG$',r'^2\. INFORMATIONSTECHNISCHE',236),('ITP',r'^2\. INFORMATIONSTECHNISCHE',r'^3\. INFORMATIONSSYSTEME',236),('INSY',r'^3\. INFORMATIONSSYSTEME',r'^4\. SYSTEMTECHNIK',236),('SYT',r'^4\. SYSTEMTECHNIK',r'^5\.1\. ',236),('MEDT',r'^6\. MEDIENTECHNIK',r'^7\. NETZWERKTECHNIK',236),('NWT',r'^7\. NETZWERKTECHNIK',r'^8\. IT-SICHERHEIT',236),('ITSI',r'^8\. IT-SICHERHEIT',r'^9\.? ?COMPUTERPRAKTIKUM',236),('CPR',r'^9\.? ?COMPUTERPRAKTIKUM',r'^C\. Verbindliche',236),('MEDT+',r'^2\.5 MEDIENTECHNIK',r'^2\.6\.1 ',2000),('WEBAPP',r'^2\.6\.1 ',r'^2\.6\.2 ',2000),('VWS',r'^2\.6\.2 ',r'^2\.6\.3 ',2000),('MDMP',r'^2\.6\.3 ',r'^2\.7 ',2000)]
res={}
for k,sp,ep,af in subs:
    s,e=section(a,sp,ep,af); res[k]=parse(a[s:e]); res[k+'_range']=(s,e)
s,e=section(b,r'^WIRTSCHAFT UND RECHT$',r'^BEWEGUNG UND SPORT$',900); res['WIR']=parse(b[s:e]); res['WIR_range']=(s,e)
def only(mods,rule):
    out=[]
    for m in mods:
        keep=rule(m)
        if keep is None: out.append(m); continue
        keep=['Bereich '+k for k in keep]
        mm=dict(m,bullets=[x for x in m['bullets'] if x['area'] in keep],lehrstoff=[x for x in m['lehrstoff'] if x['area'] in keep])
        if mm['bullets']: out.append(mm)
    return out
# Ausbildungsschwerpunkt B.2 Medientechnik: 2.3 and 2.4 take only named areas of the common subject
INSY={5:None,6:None,7:['Abfragesprachen','Administration von Datenbanksystemen'],8:['Datenbankanwendungen','Informationssysteme'],9:['Eigenschaften und Architekturen von Datenbanksystemen','Datenmodelle'],10:['Integration von Informationssystemen']}

for m in res['INSY']:
    if m['grade']==5 and m['sem'] is None: m['sem']=9  # the regulation lacks the heading '9. Semester:' here
res['INSY_all']=res['INSY']; res['INSY']=only(res['INSY'],lambda m:INSY[m['sem']] if m['sem'] else [])
res['SYT_all']=res['SYT']; res['SYT']=only(res['SYT'],lambda m:['Elektrotechnik und Elektronik für Informationstechnologie','Grundlagen der Informatik','Betriebssysteme'])
res['INSY_all_range']=res['SYT_all_range']=(0,0)
json.dump(res,open('parsed_hitm.json','w'),ensure_ascii=False,indent=1)
for k,v in res.items():
    if k.endswith('_range'): continue
    per={}; ar={}
    for m in v:
        per[m['grade']]=per.get(m['grade'],0)+len(m['bullets'])
    print(k,res[k+'_range'],'modules',len(v),'bullets/grade',per,'maxlen',max([len(x['lead'])+len(x['text']) for m in v for x in m['bullets']] or [0]),'areas',sorted({x['area'] for m in v for x in m['bullets'] if x['area']})[:12] if k in('INSY','SYT') else '')
