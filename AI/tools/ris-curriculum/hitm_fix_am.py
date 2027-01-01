import json,re
d=json.load(open('hitm_out_AMall.json'))
L='Die Schülerinnen und Schüler können '
for e in d:
    area=e['source'].rsplit(', ',1)[1] if ', Bereich ' in e['source'] else None
    x=e['description']
    if area:
        if x.startswith(L+'im '+area+' '): pass
        elif x.startswith(L+'im '): x=L+'im '+area+' '+x[len(L)+3:]
        else: assert x.startswith(L); x=L+'im '+area+' '+x[len(L):]
    elif x.endswith(' und im.'): x=x[:-8]+'.'
    if x!=e['description']: print('REPAIRED',e['name'],'\n   ',e['description'],'\n ->',x)
    e['description']=x
# inline sentence of Anlage 1.11, 10. Semester (a111.md lines 338-343), written without a dash
d.append({"name":"Mathematische Methoden des Fachgebiets (Ergänzung Informationstechnologie)","description":"Die Schülerinnen und Schüler können die für das Fachgebiet relevanten mathematischen Methoden anwenden.","subjectMatter":"Relevante mathematische Methoden:\nFachbezogene Anwendungen.","source":"Anlage 1.11, BGBl. II Nr. 262/2015 idF BGBl. II Nr. 2/2023, Angewandte Mathematik, V. Jahrgang - Kompetenzmodul 9, 10. Semester","grade":5,"semester":"second"})
o={'year':0,'first':1,'second':2}
d.sort(key=lambda e:(e['grade'],o[e['semester']]))
names=[e['name'] for e in d]; assert len(set(names))==len(names) and all(len(n)<=80 for n in names)
for e in d:
    x=e['description']; assert len(x)<=1000 and not re.search(r'können im (?!Bereich)',x) and not x.endswith('im.'), x
    assert (', Bereich ' in e['source'])==('können im Bereich' in x), x
    assert e['subjectMatter'].strip()
per={}
for e in d: per[e['grade']]=per.get(e['grade'],0)+1
assert max(per.values())<=24
print(per,len(d))
json.dump(d,open('hitm_out_AMall_fixed.json','w'),ensure_ascii=False)
