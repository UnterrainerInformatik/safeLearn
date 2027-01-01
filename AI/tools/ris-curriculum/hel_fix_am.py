import json,re
d=json.load(open('hel_out_AM.json'))+json.load(open('hel_out_AMplus.json'))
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
# two sentences of Anlage 1.5 written inline without a dash, taken from the source file
src=open('../ris/a105.md',encoding='utf-8').read().split('\n')
a=next(k for k,l in enumerate(src) if l.startswith('7. ANGEWANDTE MATHEMATIK'))
z=next(k for k in range(a,len(src)) if src[k].startswith('B. Fachtheorie'))
BASE='Anlage 1.5, BGBl. II Nr. 262/2015 (konsolidierte Fassung vom 01.01.2027), Angewandte Mathematik, '
s3=next(k for k in range(a,z) if src[k].startswith('3. Semester'))
assert src[s3+1]=='Bildungs- und Lehraufgabe:' and src[s3+4].strip()=='die' and src[s3+6]=='Lehrstoff:' and src[s3+9].startswith('4. Semester'),src[s3:s3+10]
area=src[s3+3].strip()
d.append({"name":"Komplexe Zahlen und ihre Darstellungen für elektrische Netzwerke","description":' '.join(x.strip() for x in src[s3+2:s3+6]),"subjectMatter":'\n'.join(x.strip() for x in src[s3+7:s3+9]),"source":BASE+"II. Jahrgang, 3. Semester - Kompetenzmodul 3, "+area,"grade":2,"semester":"first"})
s10=next(k for k in range(a,z) if src[k].startswith('10. Semester'))
assert src[s10+1]=='Bildungs- und Lehraufgabe:' and src[s10+3]=='Lehrstoff:' and s10+5==z,src[s10:s10+6]
d.append({"name":"Relevante mathematische Methoden des Fachgebiets (Ergänzung Elektronik)","description":src[s10+2].strip(),"subjectMatter":src[s10+4].strip(),"source":BASE+"V. Jahrgang - Kompetenzmodul 9, 10. Semester","grade":5,"semester":"second"})
o={'year':0,'first':1,'second':2}
d.sort(key=lambda e:(e['grade'],o[e['semester']]))
names=[e['name'] for e in d]; assert len(set(names))==len(names) and all(len(n)<=80 for n in names)
for e in d:
    x=e['description']; assert len(x)<=1000 and not re.search(r'können im (?!Bereich)',x) and not x.endswith('im.') and x.startswith(L) and x.endswith('.'), x
    assert (', Bereich ' in e['source'])==('können im Bereich' in x), x
    assert e['subjectMatter'].strip() and len(e['subjectMatter'])<=1000 and len(e['source'])<=300
per={}
for e in d: per[e['grade']]=per.get(e['grade'],0)+1
assert max(per.values())<=24
print(per,len(d))
json.dump(d,open('hel_out_AMall_fixed.json','w'),ensure_ascii=False)
