import json,re
d=json.load(open('out_AMall.json'))
L='Die Schülerinnen und Schüler können '
for e in d:
    area=e['source'].rsplit(', ',1)[1] if ', Bereich ' in e['source'] else None
    x=e['description']
    if area:
        if x.startswith(L+'im '+area+' '): pass
        elif x.startswith(L+'im '): x=L+'im '+area+' '+x[len(L)+3:]
        else: assert x.startswith(L); x=L+'im '+area+' '+x[len(L):]
    elif x.endswith(' und im.'): x=x[:-8]+'.'
    e['description']=x
d.append({"name":"Relevante mathematische Methoden des Fachgebiets (Ergänzung Informatik)","description":"Die Schülerinnen und Schüler können die für das Fachgebiet relevanten mathematischen Methoden anwenden.","subjectMatter":"Relevante mathematische Methoden:\nFachbezogene Anwendungen.","source":"Anlage 1.10, BGBl. II Nr. 262/2015 idF BGBl. II Nr. 383/2021, Angewandte Mathematik, V. Jahrgang - Kompetenzmodul 9, 10. Semester","grade":5,"semester":"second"})
o={'year':0,'first':1,'second':2}
d.sort(key=lambda e:(e['grade'],o[e['semester']]))
names=[e['name'] for e in d]; assert len(set(names))==len(names) and all(len(n)<=80 for n in names)
for e in d:
    x=e['description']; assert len(x)<=1000 and not re.search(r'können im (?!Bereich)',x) and not x.endswith('im.') and 'Bereich' in x or ', Bereich' not in e['source'], x
    assert (', Bereich ' in e['source'])==('können im Bereich' in x), x
per={}
for e in d: per[e['grade']]=per.get(e['grade'],0)+1
print(per,len(d))
json.dump(d,open('out_AMall_fixed.json','w'),ensure_ascii=False)
for i,e in enumerate(d):
    if e['grade']>=4: print(i,e['semester'],e['name'],'|',e['description'][:75])
